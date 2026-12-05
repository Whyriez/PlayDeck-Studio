"""AI background generation and custom background upload endpoints."""

from __future__ import annotations

import json
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.deck import Deck, GeneratedAsset, Slide
from app.models.project import Project
from app.schemas.deck import (
    DeckRead,
    DeckTheme,
    FeatureGraphicConfig,
    GenerateBackgroundRequest,
    GeneratedAssetRead,
    SlideConfig,
    SlideRead,
    resolve_backdrop_dimensions,
)
from app.services.backdrop_service import generate_backdrop_asset
from app.services.serializers import serialize_asset, serialize_deck, serialize_slide
from app.services.settings_service import get_effective_provider_config
from app.services.storage import StorageError, save_uploaded_image

router = APIRouter(tags=["backgrounds"])


@router.post("/api/slides/{slide_id}/generate-bg")
async def generate_slide_background(
    slide_id: str,
    payload: GenerateBackgroundRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    slide = await db.get(Slide, slide_id)
    if slide is None:
        raise HTTPException(status_code=404, detail="Slide not found.")
    deck = await db.get(Deck, slide.deck_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")

    theme = DeckTheme.model_validate(json.loads(deck.theme_json))
    slide_cfg = SlideConfig.model_validate(json.loads(slide.config_json))
    effective_theme = slide_cfg.theme_override or theme

    default_w, default_h = resolve_backdrop_dimensions(deck.canvas_preset)
    width = payload.width or default_w
    height = payload.height or default_h

    provider_cfg = await get_effective_provider_config(db)
    res, warn = await generate_backdrop_asset(
        cfg=provider_cfg,
        project_id=deck.project_id,
        raw_prompt=payload.prompt,
        bg_hex=effective_theme.bg_primary,
        accent_hex=effective_theme.accent_color,
        provider=payload.provider,
        width=width,
        height=height,
    )
    if res is None:
        raise HTTPException(status_code=502, detail=warn or "AI backdrop generation failed.")

    asset = GeneratedAsset(
        id=res.asset_id,
        project_id=deck.project_id,
        provider=res.provider,
        prompt=res.prompt,
        file_path=res.file_path,
        width=res.width,
        height=res.height,
    )
    db.add(asset)

    slide_cfg.bg_asset_id = asset.id
    slide_cfg.bg_prompt = payload.prompt
    slide_cfg.bg_mode_override = "ai_backdrop"
    slide.config_json = slide_cfg.model_dump_json()

    await db.commit()
    await db.refresh(asset)
    await db.refresh(slide)

    return {
        "asset": serialize_asset(asset).model_dump(mode="json"),
        "slide": SlideRead.model_validate(serialize_slide(slide)).model_dump(mode="json"),
    }


@router.post("/api/decks/{deck_id}/generate-feature-bg")
async def generate_feature_background(
    deck_id: str,
    payload: GenerateBackgroundRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    deck = await db.get(Deck, deck_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")

    theme = DeckTheme.model_validate(json.loads(deck.theme_json))
    fg_cfg = FeatureGraphicConfig.model_validate(json.loads(deck.feature_graphic_json))

    provider_cfg = await get_effective_provider_config(db)
    res, warn = await generate_backdrop_asset(
        cfg=provider_cfg,
        project_id=deck.project_id,
        raw_prompt=payload.prompt,
        bg_hex=theme.bg_primary,
        accent_hex=theme.accent_color,
        provider=payload.provider,
        width=payload.width or 1024,
        height=payload.height or 512,
    )
    if res is None:
        raise HTTPException(status_code=502, detail=warn or "Feature graphic backdrop generation failed.")

    asset = GeneratedAsset(
        id=res.asset_id,
        project_id=deck.project_id,
        provider=res.provider,
        prompt=res.prompt,
        file_path=res.file_path,
        width=res.width,
        height=res.height,
    )
    db.add(asset)

    fg_cfg.bg_asset_id = asset.id
    fg_cfg.bg_prompt = payload.prompt
    deck.feature_graphic_json = fg_cfg.model_dump_json()

    await db.commit()
    await db.refresh(asset)
    await db.refresh(deck)

    from sqlalchemy import select
    from sqlalchemy.orm import selectinload

    full_deck = (
        await db.execute(select(Deck).where(Deck.id == deck_id).options(selectinload(Deck.slides)))
    ).scalar_one()

    return {
        "asset": serialize_asset(asset).model_dump(mode="json"),
        "deck": DeckRead.model_validate(serialize_deck(full_deck)).model_dump(mode="json"),
    }


@router.post("/api/projects/{project_id}/backgrounds/upload", response_model=GeneratedAssetRead)
async def upload_custom_background(
    project_id: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
) -> GeneratedAssetRead:
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    asset_id = str(uuid4())
    try:
        rel_path, _orig, width, height = await save_uploaded_image(
            file, project_id, subfolder="backgrounds", target_filename=asset_id
        )
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    asset = GeneratedAsset(
        id=asset_id,
        project_id=project_id,
        provider="uploaded",
        prompt=file.filename or "Custom uploaded background",
        file_path=rel_path,
        width=width,
        height=height,
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return serialize_asset(asset)
