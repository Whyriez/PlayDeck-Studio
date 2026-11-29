"""Project and screenshot CRUD, duplicate, and Redesign Refresh endpoints."""

from __future__ import annotations

import asyncio
import json
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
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
    normalize_locale_key,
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


def _parse_loc_json(shot: Screenshot) -> dict[str, dict[str, object]]:
    raw = (getattr(shot, "localized_files_json", "") or "").strip()
    if not raw or raw == "{}":
        return {}
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            return {
                normalize_locale_key(str(k)): v
                for k, v in data.items()
                if normalize_locale_key(str(k)) and isinstance(v, dict)
            }
    except Exception:
        pass
    return {}


def _all_shot_paths(shot: Screenshot) -> set[str]:
    paths: set[str] = {shot.file_path} if shot.file_path else set()
    for entry in _parse_loc_json(shot).values():
        fp = entry.get("file_path")
        if isinstance(fp, str) and fp:
            paths.add(fp)
    return paths


def _pin_base_locale_if_needed(
    project: Project,
    shot: Screenshot,
    target_locale: str,
) -> dict[str, dict[str, object]]:
    """Preserve existing base screenshot under the project's primary deck locale before adding another locale."""
    loc_map = _parse_loc_json(shot)
    if loc_map:
        return loc_map

    decks_sorted = sorted(project.decks, key=lambda d: d.created_at) if project.decks else []
    base_lang = normalize_locale_key(decks_sorted[0].language) if decks_sorted else ""
    if base_lang and base_lang != target_locale and shot.file_path:
        try:
            base_edge = json.loads(shot.edge_profile_json) if shot.edge_profile_json else {}
        except Exception:
            base_edge = {}
        if not (isinstance(base_edge, dict) and "top_bg_hex" in base_edge):
            base_edge = inspect_screenshot_edges(shot.file_path)
        loc_map[base_lang] = {
            "file_path": shot.file_path,
            "original_filename": shot.original_filename,
            "width": shot.width,
            "height": shot.height,
            "edge_profile": base_edge,
            "version": shot.version,
        }
    return loc_map


def _apply_localized_upload_to_slot(
    project: Project,
    shot: Screenshot,
    norm_locale: str,
    rel_path: str,
    orig_name: str,
    width: int,
    height: int,
    background_tasks: BackgroundTasks,
) -> None:
    """Assign an uploaded file to `norm_locale` on `shot`, keeping base/other locales intact."""
    before_paths = _all_shot_paths(shot)
    loc_map = _pin_base_locale_if_needed(project, shot, norm_locale)
    prev_variant = loc_map.get(norm_locale) or {}
    next_variant_ver = int(prev_variant.get("version") or shot.version or 1) + 1  # type: ignore[arg-type]
    edge_profile = inspect_screenshot_edges(rel_path)

    loc_map[norm_locale] = {
        "file_path": rel_path,
        "original_filename": orig_name,
        "width": width,
        "height": height,
        "edge_profile": edge_profile,
        "version": next_variant_ver,
    }

    if len(loc_map) <= 1:
        shot.file_path = rel_path
        shot.original_filename = orig_name
        shot.width = width
        shot.height = height
        shot.edge_profile_json = json.dumps(edge_profile)

    shot.localized_files_json = json.dumps(loc_map)
    shot.version += 1

    after_paths = _all_shot_paths(shot)
    for orphan in before_paths - after_paths:
        background_tasks.add_task(delete_storage_file, orphan)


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
        src_loc_map = _parse_loc_json(shot)
        copied_loc_map: dict[str, dict[str, object]] = {}
        copied_path_cache: dict[str, str] = {shot.file_path: new_rel_path}
        for loc_key, entry in src_loc_map.items():
            src_fp = str(entry.get("file_path") or "")
            if not src_fp:
                continue
            if src_fp not in copied_path_cache:
                copied_path_cache[src_fp] = copy_storage_file(
                    src_fp, new_project_id, "screenshots", f"{new_shot_id}_{loc_key}"
                )
            copied_loc_map[loc_key] = {
                **entry,
                "file_path": copied_path_cache[src_fp],
                "version": 1,
            }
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
                localized_files_json=json.dumps(copied_loc_map),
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
    locale: Optional[str] = Form(default=None),
    db: AsyncSession = Depends(get_db),
) -> ScreenshotUploadResponse:
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    norm_locale = normalize_locale_key(locale)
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
        loc_payload: dict[str, dict[str, object]] = {}
        if norm_locale:
            loc_payload[norm_locale] = {
                "file_path": rel_path,
                "original_filename": orig_name,
                "width": width,
                "height": height,
                "edge_profile": edge_profile,
                "version": 1,
            }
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
            localized_files_json=json.dumps(loc_payload),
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


@router.post("/{project_id}/screenshots/localize", response_model=ScreenshotUploadResponse)
async def batch_localize_screenshots(
    project_id: str,
    background_tasks: BackgroundTasks,
    locale: str = Form(...),
    files: list[UploadFile] = File(...),
    db: AsyncSession = Depends(get_db),
) -> ScreenshotUploadResponse:
    """Batch upload screenshots for a specific deck language, matching screen slots #1..N in order."""
    norm_locale = normalize_locale_key(locale)
    if not norm_locale:
        raise HTTPException(status_code=400, detail="A valid target language code is required.")

    project = (
        await db.execute(
            select(Project)
            .where(Project.id == project_id)
            .options(selectinload(Project.screenshots), selectinload(Project.decks))
        )
    ).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    existing = sorted(project.screenshots, key=lambda s: s.sort_order)
    next_order = (existing[-1].sort_order + 1) if existing else 0
    created_new = False

    for idx, upload in enumerate(files):
        try:
            rel_path, orig_name, width, height = await save_uploaded_image(upload, project_id, "screenshots")
        except StorageError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

        if idx < len(existing):
            _apply_localized_upload_to_slot(
                project=project,
                shot=existing[idx],
                norm_locale=norm_locale,
                rel_path=rel_path,
                orig_name=orig_name,
                width=width,
                height=height,
                background_tasks=background_tasks,
            )
        else:
            edge_profile = inspect_screenshot_edges(rel_path)
            loc_payload = {
                norm_locale: {
                    "file_path": rel_path,
                    "original_filename": orig_name,
                    "width": width,
                    "height": height,
                    "edge_profile": edge_profile,
                    "version": 1,
                }
            }
            shot = Screenshot(
                id=str(uuid4()),
                project_id=project_id,
                file_path=rel_path,
                original_filename=orig_name,
                width=width,
                height=height,
                sort_order=next_order + (idx - len(existing)),
                user_hint="",
                edge_profile_json=json.dumps(edge_profile),
                localized_files_json=json.dumps(loc_payload),
                version=1,
            )
            db.add(shot)
            existing.append(shot)
            created_new = True

    await db.flush()
    if created_new:
        palette = await _refresh_project_palette(db, project)
    else:
        palette = json.loads(project.extracted_palette_json) if project.extracted_palette_json else []
    await db.commit()

    refreshed = (
        await db.execute(
            select(Screenshot).where(Screenshot.project_id == project_id).order_by(Screenshot.sort_order)
        )
    ).scalars().all()
    return ScreenshotUploadResponse(
        screenshots=[serialize_screenshot(s) for s in refreshed],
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
    locale: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> ScreenshotUploadResponse:
    """Replace base screenshot or a specific language variant (`?locale=id`) in place."""
    project = (
        await db.execute(
            select(Project).where(Project.id == project_id).options(selectinload(Project.decks))
        )
    ).scalar_one_or_none()
    shot = await db.get(Screenshot, screenshot_id)
    if project is None or shot is None or shot.project_id != project_id:
        raise HTTPException(status_code=404, detail="Screenshot not found.")

    norm_locale = normalize_locale_key(locale)
    try:
        rel_path, orig_name, width, height = await save_uploaded_image(file, project_id, "screenshots")
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if norm_locale:
        _apply_localized_upload_to_slot(
            project=project,
            shot=shot,
            norm_locale=norm_locale,
            rel_path=rel_path,
            orig_name=orig_name,
            width=width,
            height=height,
            background_tasks=background_tasks,
        )
        await db.flush()
        palette = json.loads(project.extracted_palette_json) if project.extracted_palette_json else []
    else:
        before_paths = _all_shot_paths(shot)
        shot.file_path = rel_path
        shot.original_filename = orig_name
        shot.width = width
        shot.height = height
        shot.edge_profile_json = json.dumps(inspect_screenshot_edges(rel_path))
        shot.version += 1
        after_paths = _all_shot_paths(shot)
        for orphan in before_paths - after_paths:
            background_tasks.add_task(delete_storage_file, orphan)
        await db.flush()
        palette = await _refresh_project_palette(db, project)

    await db.commit()
    await db.refresh(shot)

    return ScreenshotUploadResponse(
        screenshots=[serialize_screenshot(shot)],
        extracted_palette=palette,
    )


@router.delete("/{project_id}/screenshots/{screenshot_id}/locale/{locale}", response_model=ScreenshotRead)
async def delete_screenshot_locale_variant(
    project_id: str,
    screenshot_id: str,
    locale: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> ScreenshotRead:
    """Remove a localized screenshot variant so the screen slot falls back to its base image."""
    norm_locale = normalize_locale_key(locale)
    shot = await db.get(Screenshot, screenshot_id)
    if shot is None or shot.project_id != project_id:
        raise HTTPException(status_code=404, detail="Screenshot not found.")

    before_paths = _all_shot_paths(shot)
    loc_map = _parse_loc_json(shot)
    if norm_locale in loc_map:
        loc_map.pop(norm_locale, None)
        shot.localized_files_json = json.dumps(loc_map)
        shot.version += 1
        after_paths = _all_shot_paths(shot)
        for orphan in before_paths - after_paths:
            background_tasks.add_task(delete_storage_file, orphan)
        await db.commit()
        await db.refresh(shot)

    return serialize_screenshot(shot)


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

    paths_to_delete = _all_shot_paths(shot)
    await db.delete(shot)
    await db.flush()
    await _refresh_project_palette(db, project)
    await db.commit()
    for path in paths_to_delete:
        background_tasks.add_task(delete_storage_file, path)
