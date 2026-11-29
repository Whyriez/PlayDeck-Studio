"""Project and screenshot CRUD, duplicate, and Redesign Refresh endpoints."""

from __future__ import annotations

import asyncio
import json
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.deck import Deck, GeneratedAsset, Slide
from app.models.project import Project, Screenshot
from app.models.user import User
from app.schemas.project import (
    ProjectCreate,
    ProjectDetail,
    ProjectListItem,
    ProjectUpdate,
    ScreenshotRead,
    ScreenshotUpdate,
    ScreenshotUploadResponse,
)
from app.services.auth_service import require_current_user
from app.services.serializers import (
    serialize_project_detail,
    serialize_project_list_item,
    serialize_screenshot,
)
from app.services.storage import (
    StorageError,
    copy_storage_file,
    delete_project_storage,
    delete_storage_file,
    extract_dominant_palette,
    inspect_screenshot_edges,
    save_uploaded_image,
    slugify,
)

router = APIRouter(prefix="/api/projects", tags=["projects"])


async def _load_full_project(db: AsyncSession, project_id: str, owner_id: str | None = None) -> Project:
    stmt = (
        select(Project)
        .where(Project.id == project_id)
        .options(
            selectinload(Project.screenshots),
            selectinload(Project.decks).selectinload(Deck.slides),
            selectinload(Project.generated_assets),
        )
    )
    if owner_id is not None:
        stmt = stmt.where((Project.owner_id == owner_id) | (Project.owner_id.is_(None)))
    project = (await db.execute(stmt)).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


async def _refresh_project_palette(db: AsyncSession, project: Project) -> list[str]:
    shots = (
        await db.execute(
            select(Screenshot).where(Screenshot.project_id == project.id).order_by(Screenshot.sort_order)
        )
    ).scalars().all()
    palette = await asyncio.to_thread(extract_dominant_palette, [s.file_path for s in shots])
    project.extracted_palette_json = json.dumps(palette)
    return palette


@router.get("", response_model=list[ProjectListItem])
async def list_projects(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> list[ProjectListItem]:
    stmt = (
        select(Project)
        .where((Project.owner_id == current_user.id) | (Project.owner_id.is_(None)))
        .options(
            selectinload(Project.screenshots),
            selectinload(Project.decks).selectinload(Deck.slides),
        )
        .order_by(Project.updated_at.desc())
    )
    projects = (await db.execute(stmt)).scalars().all()
    return [serialize_project_list_item(p) for p in projects]


@router.post("", response_model=ProjectDetail, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> ProjectDetail:
    project = Project(
        id=str(uuid4()),
        owner_id=current_user.id,
        name=payload.name.strip(),
        slug=slugify(payload.name),
        pitch=payload.pitch.strip(),
        category=payload.category.strip() or "Productivity",
        extracted_palette_json="[]",
    )
    db.add(project)
    await db.commit()
    full = await _load_full_project(db, project.id, current_user.id)
    return serialize_project_detail(full)


@router.get("/{project_id}", response_model=ProjectDetail)
async def get_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> ProjectDetail:
    full = await _load_full_project(db, project_id, current_user.id)
    return serialize_project_detail(full)


@router.patch("/{project_id}", response_model=ProjectDetail)
async def update_project(
    project_id: str,
    payload: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> ProjectDetail:
    project = await _load_full_project(db, project_id, current_user.id)
    if payload.name is not None:
        project.name = payload.name.strip()
        project.slug = slugify(project.name)
    if payload.pitch is not None:
        project.pitch = payload.pitch.strip()
    if payload.category is not None:
        project.category = payload.category.strip() or "Productivity"
    await db.commit()
    refreshed = await _load_full_project(db, project_id, current_user.id)
    return serialize_project_detail(refreshed)


@router.post("/{project_id}/duplicate", response_model=ProjectDetail, status_code=status.HTTP_201_CREATED)
async def duplicate_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> ProjectDetail:
    src = await _load_full_project(db, project_id, current_user.id)
    new_project_id = str(uuid4())
    new_name = f"{src.name} (Copy)"
    cloned = Project(
        id=new_project_id,
        owner_id=current_user.id,
        name=new_name,
        slug=slugify(new_name),
        pitch=src.pitch,
        category=src.category,
        extracted_palette_json=src.extracted_palette_json,
    )
    db.add(cloned)
    await db.flush()

    shot_id_map: dict[str, str] = {}
    for shot in src.screenshots:
        new_shot_id = str(uuid4())
        shot_id_map[shot.id] = new_shot_id
        new_rel_path = copy_storage_file(shot.file_path, new_project_id, "screenshots", new_shot_id)
        db.add(
            Screenshot(
                id=new_shot_id,
                project_id=new_project_id,
                file_path=new_rel_path,
                original_filename=shot.original_filename,
                width=shot.width,
                height=shot.height,
                sort_order=shot.sort_order,
                user_hint=shot.user_hint,
                edge_profile_json=shot.edge_profile_json or json.dumps(inspect_screenshot_edges(new_rel_path)),
                version=1,
            )
        )

    asset_id_map: dict[str, str] = {}
    for asset in src.generated_assets:
        new_asset_id = str(uuid4())
        asset_id_map[asset.id] = new_asset_id
        new_rel_path = copy_storage_file(asset.file_path, new_project_id, "backgrounds", new_asset_id)
        db.add(
            GeneratedAsset(
                id=new_asset_id,
                project_id=new_project_id,
                provider=asset.provider,
                prompt=asset.prompt,
                file_path=new_rel_path,
                width=asset.width,
                height=asset.height,
            )
        )

    await db.flush()

    for deck in src.decks:
        new_deck_id = str(uuid4())
        fg_data = json.loads(deck.feature_graphic_json) if deck.feature_graphic_json else {}
        if fg_data.get("primary_screenshot_id") in shot_id_map:
            fg_data["primary_screenshot_id"] = shot_id_map[fg_data["primary_screenshot_id"]]
        if fg_data.get("secondary_screenshot_id") in shot_id_map:
            fg_data["secondary_screenshot_id"] = shot_id_map[fg_data["secondary_screenshot_id"]]
        if fg_data.get("bg_asset_id") in asset_id_map:
            fg_data["bg_asset_id"] = asset_id_map[fg_data["bg_asset_id"]]

        db.add(
            Deck(
                id=new_deck_id,
                project_id=new_project_id,
                name=deck.name,
                language=deck.language,
                canvas_preset=deck.canvas_preset,
                tone=deck.tone,
                visual_style=deck.visual_style,
                theme_json=deck.theme_json,
                feature_graphic_json=json.dumps(fg_data),
                aso_copy_json=deck.aso_copy_json,
            )
        )
        await db.flush()

        for slide in deck.slides:
            cfg = json.loads(slide.config_json) if slide.config_json else {}
            if cfg.get("bg_asset_id") in asset_id_map:
                cfg["bg_asset_id"] = asset_id_map[cfg["bg_asset_id"]]

            db.add(
                Slide(
                    id=str(uuid4()),
                    deck_id=new_deck_id,
                    sort_order=slide.sort_order,
                    screenshot_id=shot_id_map.get(slide.screenshot_id) if slide.screenshot_id else None,
                    secondary_screenshot_id=(
                        shot_id_map.get(slide.secondary_screenshot_id)
                        if slide.secondary_screenshot_id
                        else None
                    ),
                    layout_variant=slide.layout_variant,
                    badge_text=slide.badge_text,
                    headline=slide.headline,
                    subheadline=slide.subheadline,
                    config_json=json.dumps(cfg),
                )
            )

    await db.commit()
    full = await _load_full_project(db, new_project_id)
    return serialize_project_detail(full)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> None:
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    await db.delete(project)
    await db.commit()
    background_tasks.add_task(delete_project_storage, project_id)


@router.post("/{project_id}/screenshots", response_model=ScreenshotUploadResponse)
async def upload_screenshots(
    project_id: str,
    files: list[UploadFile] = File(...),
    hints: Optional[list[str]] = Form(default=None),
    db: AsyncSession = Depends(get_db),
) -> ScreenshotUploadResponse:
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    existing = (
        await db.execute(
            select(Screenshot).where(Screenshot.project_id == project_id).order_by(Screenshot.sort_order)
        )
    ).scalars().all()
    next_order = (existing[-1].sort_order + 1) if existing else 0

    created: list[Screenshot] = []
    for idx, upload in enumerate(files):
        try:
            rel_path, orig_name, width, height = await save_uploaded_image(upload, project_id, "screenshots")
        except StorageError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

        hint_val = hints[idx].strip() if hints and idx < len(hints) else ""
        edge_profile = inspect_screenshot_edges(rel_path)
        shot = Screenshot(
            id=str(uuid4()),
            project_id=project_id,
            file_path=rel_path,
            original_filename=orig_name,
            width=width,
            height=height,
            sort_order=next_order + idx,
            user_hint=hint_val,
            edge_profile_json=json.dumps(edge_profile),
            version=1,
        )
        db.add(shot)
        created.append(shot)

    await db.flush()
    palette = await _refresh_project_palette(db, project)
    await db.commit()

    for s in created:
        await db.refresh(s)

    return ScreenshotUploadResponse(
        screenshots=[serialize_screenshot(s) for s in created],
        extracted_palette=palette,
    )


@router.patch("/{project_id}/screenshots/{screenshot_id}", response_model=ScreenshotRead)
async def update_screenshot(
    project_id: str,
    screenshot_id: str,
    payload: ScreenshotUpdate,
    db: AsyncSession = Depends(get_db),
) -> ScreenshotRead:
    shot = await db.get(Screenshot, screenshot_id)
    if shot is None or shot.project_id != project_id:
        raise HTTPException(status_code=404, detail="Screenshot not found.")
    if payload.user_hint is not None:
        shot.user_hint = payload.user_hint.strip()
    if payload.sort_order is not None:
        shot.sort_order = payload.sort_order
    await db.commit()
    await db.refresh(shot)
    return serialize_screenshot(shot)


@router.put("/{project_id}/screenshots/{screenshot_id}/replace", response_model=ScreenshotUploadResponse)
async def replace_screenshot(
    project_id: str,
    screenshot_id: str,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> ScreenshotUploadResponse:
    """Redesign Refresh Mode: replace file bytes in place & bump version for cache-busting."""
    project = await db.get(Project, project_id)
    shot = await db.get(Screenshot, screenshot_id)
    if project is None or shot is None or shot.project_id != project_id:
        raise HTTPException(status_code=404, detail="Screenshot not found.")

    old_path = shot.file_path
    try:
        rel_path, orig_name, width, height = await save_uploaded_image(file, project_id, "screenshots")
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    shot.file_path = rel_path
    shot.original_filename = orig_name
    shot.width = width
    shot.height = height
    shot.edge_profile_json = json.dumps(inspect_screenshot_edges(rel_path))
    shot.version += 1

    await db.flush()
    palette = await _refresh_project_palette(db, project)
    await db.commit()
    await db.refresh(shot)

    if old_path != rel_path:
        background_tasks.add_task(delete_storage_file, old_path)

    return ScreenshotUploadResponse(
        screenshots=[serialize_screenshot(shot)],
        extracted_palette=palette,
    )


@router.delete("/{project_id}/screenshots/{screenshot_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_screenshot(
    project_id: str,
    screenshot_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> None:
    project = await db.get(Project, project_id)
    shot = await db.get(Screenshot, screenshot_id)
    if project is None or shot is None or shot.project_id != project_id:
        raise HTTPException(status_code=404, detail="Screenshot not found.")

    old_path = shot.file_path
    await db.delete(shot)
    await db.flush()
    await _refresh_project_palette(db, project)
    await db.commit()
    background_tasks.add_task(delete_storage_file, old_path)
