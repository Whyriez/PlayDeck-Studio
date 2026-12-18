"""AI deck analysis (SSE), deck/slide editing, reordering, copy regeneration, and translation."""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator
from uuid import uuid4

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.deck import Deck, GeneratedAsset, Slide
from app.models.project import Project, Screenshot
from app.schemas.ai import AISlideCopyAlternatives
from app.schemas.deck import (
    AnalyzeDeckRequest,
    ASOCopy,
    DeckRead,
    DeckTheme,
    DeckUpdate,
    FeatureGraphicConfig,
    ReorderSlidesRequest,
    SlideConfig,
    SlideCreate,
    SlideRead,
    SlideUpdate,
    TranslateDeckRequest,
    resolve_backdrop_dimensions,
)
from app.schemas.project import ScreenshotRead
from app.services.backdrop_service import generate_backdrop_asset
from app.services.gemini_service import (
    GeminiServiceError,
    analyze_project_for_deck,
    calibrate_screenshot_bars,
    regenerate_slide_copy,
    translate_deck_copy,
)
from app.services.serializers import (
    normalize_locale_key,
    resolve_screenshot_file_for_locale,
    serialize_deck,
    serialize_screenshot,
    serialize_slide,
)
from app.services.settings_service import get_effective_provider_config
from app.services.storage import (
    extract_dominant_palette,
    has_transparent_corners,
    inspect_screenshot_edges,
)

router = APIRouter(tags=["decks"])


def _sse_event(event_name: str, data: dict[str, object]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def _load_deck(db: AsyncSession, deck_id: str) -> Deck:
    stmt = select(Deck).where(Deck.id == deck_id).options(selectinload(Deck.slides))
    deck = (await db.execute(stmt)).scalar_one_or_none()
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")
    return deck


@router.post("/api/projects/{project_id}/analyze")
async def analyze_project(
    project_id: str,
    payload: AnalyzeDeckRequest,
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    project = (
        await db.execute(
            select(Project).where(Project.id == project_id).options(selectinload(Project.screenshots))
        )
    ).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    all_shots = sorted(project.screenshots, key=lambda s: s.sort_order)
    if not all_shots:
        raise HTTPException(
            status_code=400, detail="Upload at least 1 screenshot before running AI analysis."
        )

    if payload.screenshot_ids is not None:
        requested_ids = list(dict.fromkeys(payload.screenshot_ids))
        if not requested_ids:
            raise HTTPException(
                status_code=400, detail="Select at least 1 screenshot before running AI analysis."
            )
        shot_by_id = {s.id: s for s in all_shots}
        missing = [sid for sid in requested_ids if sid not in shot_by_id]
        if missing:
            raise HTTPException(
                status_code=400, detail="One or more selected screenshots were not found in this project."
            )
        shots = [shot_by_id[sid] for sid in requested_ids]
    else:
        shots = all_shots

    async def event_stream() -> AsyncGenerator[str, None]:
        try:
            yield _sse_event(
                "progress",
                {
                    "step": 1,
                    "total_steps": 5,
                    "message": "Preparing screenshots & extracting color palette...",
                },
            )
            palette = json.loads(project.extracted_palette_json) if project.extracted_palette_json else []
            if not palette:
                palette = extract_dominant_palette([s.file_path for s in shots])
                project.extracted_palette_json = json.dumps(palette)
                await db.flush()

            cfg = await get_effective_provider_config(db)

            yield _sse_event(
                "progress",
                {
                    "step": 2,
                    "total_steps": 5,
                    "message": "Analyzing UI screens & crafting ASO story arc (Gemini Vision)...",
                },
            )
            blueprint = await analyze_project_for_deck(
                api_keys=cfg.gemini_api_keys,
                model_name=cfg.gemini_model,
                project=project,
                screenshots=shots,
                language=payload.language,
                canvas_preset=payload.canvas_preset,
                tone=payload.tone,
                visual_style=payload.visual_style,
                extracted_palette=palette,
                custom_brand_hex=payload.custom_brand_hex,
            )

            yield _sse_event(
                "progress",
                {
                    "step": 3,
                    "total_steps": 5,
                    "message": "Mapping layouts & device compositions...",
                },
            )

            preframed_count = sum(
                1
                for s in shots
                if has_transparent_corners(resolve_screenshot_file_for_locale(s, payload.language)[0])
            )
            resolved_device_frame = (
                payload.device_frame_override
                if payload.device_frame_override is not None
                else (
                    "none"
                    if preframed_count >= max(1, (len(shots) + 1) // 2)
                    else blueprint.theme.device_frame
                )
            )

            # Update each screenshot's OS bar & seam color profile using Gemini Vision + Pillow boundary sampling
            bar_map = {b.screenshot_index: b for b in blueprint.screen_bars}
            norm_lang = normalize_locale_key(payload.language)
            for idx, shot in enumerate(shots):
                ai_bar = bar_map.get(idx)
                shot_path, _w, _h, is_localized = resolve_screenshot_file_for_locale(shot, norm_lang)
                edge_profile = inspect_screenshot_edges(
                    shot_path,
                    ai_top_crop_pct=ai_bar.top_crop_pct if ai_bar is not None else None,
                    ai_bottom_crop_pct=ai_bar.bottom_crop_pct if ai_bar is not None else None,
                    ai_action_bar_crop_pct=ai_bar.action_bar_crop_pct if ai_bar is not None else None,
                    ai_action_bar_title=ai_bar.action_bar_title if ai_bar is not None else "",
                    ai_action_bar_has_back=ai_bar.action_bar_has_back if ai_bar is not None else False,
                )
                if is_localized and norm_lang:
                    try:
                        loc_map = json.loads(shot.localized_files_json) if shot.localized_files_json else {}
                        if isinstance(loc_map, dict) and isinstance(loc_map.get(norm_lang), dict):
                            loc_map[norm_lang]["edge_profile"] = edge_profile
                            shot.localized_files_json = json.dumps(loc_map)
                    except Exception:
                        pass
                else:
                    shot.edge_profile_json = json.dumps(edge_profile)

            theme = DeckTheme(
                bg_primary=blueprint.theme.bg_primary,
                bg_secondary=blueprint.theme.bg_secondary,
                accent_color=blueprint.theme.accent_color,
                headline_color=blueprint.theme.headline_color,
                subheadline_color=blueprint.theme.subheadline_color,
                badge_bg_color=blueprint.theme.badge_bg_color,
                badge_text_color=blueprint.theme.badge_text_color,
                font_pairing=blueprint.theme.font_pairing,
                device_frame=resolved_device_frame,
                background_mode=payload.background_mode,
                decor_style=blueprint.theme.decor_style,
                pattern_opacity=0.14,
                smart_frame_fit=payload.smart_frame_fit,
            )

            fg_plan = blueprint.feature_graphic
            fg_primary_id = shots[fg_plan.primary_screenshot_index].id
            fg_secondary_id = (
                shots[fg_plan.secondary_screenshot_index].id
                if fg_plan.secondary_screenshot_index is not None
                else None
            )

            slide_bg_asset_ids: dict[int, str] = {}
            fg_bg_asset_id: str | None = None
            degraded_to_mesh = False

            effective_include_fg = payload.include_feature_graphic and not payload.canvas_preset.startswith("social_")

            if payload.background_mode == "ai_backdrop":
                yield _sse_event(
                    "progress",
                    {
                        "step": 4,
                        "total_steps": 5,
                        "message": "Generating background layers...",
                    },
                )
                bg_w, bg_h = resolve_backdrop_dimensions(payload.canvas_preset)

                for idx, slide_plan in enumerate(blueprint.slides):
                    res, warn = await generate_backdrop_asset(
                        cfg=cfg,
                        project_id=project.id,
                        raw_prompt=slide_plan.bg_prompt,
                        bg_hex=theme.bg_primary,
                        accent_hex=theme.accent_color,
                        provider="auto",
                        width=bg_w,
                        height=bg_h,
                    )
                    if res is not None:
                        db.add(
                            GeneratedAsset(
                                id=res.asset_id,
                                project_id=project.id,
                                provider=res.provider,
                                prompt=res.prompt,
                                file_path=res.file_path,
                                width=res.width,
                                height=res.height,
                            )
                        )
                        slide_bg_asset_ids[idx] = res.asset_id
                    elif warn and not degraded_to_mesh:
                        degraded_to_mesh = True
                        yield _sse_event(
                            "warning",
                            {
                                "message": f"AI Backdrop unavailable ({warn}). Fell back gracefully to Aurora Glow."
                            },
                        )

                if effective_include_fg and not degraded_to_mesh:
                    fg_res, _ = await generate_backdrop_asset(
                        cfg=cfg,
                        project_id=project.id,
                        raw_prompt=fg_plan.bg_prompt,
                        bg_hex=theme.bg_primary,
                        accent_hex=theme.accent_color,
                        provider="cloudflare",
                        width=1024,
                        height=512,
                    )
                    if fg_res is not None:
                        db.add(
                            GeneratedAsset(
                                id=fg_res.asset_id,
                                project_id=project.id,
                                provider=fg_res.provider,
                                prompt=fg_res.prompt,
                                file_path=fg_res.file_path,
                                width=fg_res.width,
                                height=fg_res.height,
                            )
                        )
                        fg_bg_asset_id = fg_res.asset_id

                if degraded_to_mesh and not slide_bg_asset_ids:
                    theme.background_mode = "aurora_waves"
            else:
                yield _sse_event(
                    "progress",
                    {
                        "step": 4,
                        "total_steps": 5,
                        "message": "Skipping AI image generation (procedural backdrop selected)...",
                    },
                )

            yield _sse_event(
                "progress",
                {
                    "step": 5,
                    "total_steps": 5,
                    "message": "Finalizing studio workspace...",
                },
            )

            fg_config = FeatureGraphicConfig(
                enabled=effective_include_fg,
                layout_variant=fg_plan.layout_variant,
                headline=fg_plan.headline,
                highlight_word=fg_plan.highlight_word,
                tagline=fg_plan.tagline,
                chips=fg_plan.chips,
                primary_screenshot_id=fg_primary_id,
                secondary_screenshot_id=fg_secondary_id,
                bg_asset_id=fg_bg_asset_id,
                bg_prompt=fg_plan.bg_prompt,
            )

            aso_copy = ASOCopy(
                short_description=blueprint.aso_copy.short_description,
                highlights=blueprint.aso_copy.highlights,
            )

            existing_count = (
                await db.execute(
                    select(func.count()).select_from(Deck).where(Deck.project_id == project.id)
                )
            ).scalar_one()
            deck_name = (payload.name or "").strip() or (
                f"Deck {existing_count + 1} · {payload.language.strip().upper()}"
            )

            deck_id = str(uuid4())
            deck = Deck(
                id=deck_id,
                project_id=project.id,
                name=deck_name,
                language=payload.language,
                canvas_preset=payload.canvas_preset,
                tone=payload.tone,
                visual_style=payload.visual_style,
                theme_json=theme.model_dump_json(),
                feature_graphic_json=fg_config.model_dump_json(),
                aso_copy_json=aso_copy.model_dump_json(),
            )
            db.add(deck)
            await db.flush()

            for idx, slide_plan in enumerate(blueprint.slides):
                primary_shot_id = shots[slide_plan.screenshot_index].id
                secondary_shot_id = (
                    shots[slide_plan.secondary_screenshot_index].id
                    if slide_plan.secondary_screenshot_index is not None
                    else None
                )
                slide_cfg = SlideConfig(
                    show_badge=bool(slide_plan.badge_text.strip()),
                    text_align="left"
                    if slide_plan.layout_variant
                    in ("angled_right", "split_card_editorial", "panoramic_bridge")
                    else "center",
                    highlight_word=slide_plan.highlight_word,
                    show_chips=bool(slide_plan.callout_chips),
                    floating_chips=slide_plan.callout_chips,
                    show_slide_number=True,
                    bg_asset_id=slide_bg_asset_ids.get(idx),
                    bg_prompt=slide_plan.bg_prompt,
                    bg_mode_override="ai_backdrop" if idx in slide_bg_asset_ids else None,
                )
                db.add(
                    Slide(
                        id=str(uuid4()),
                        deck_id=deck_id,
                        sort_order=idx,
                        screenshot_id=primary_shot_id,
                        secondary_screenshot_id=secondary_shot_id,
                        layout_variant=slide_plan.layout_variant,
                        badge_text=slide_plan.badge_text,
                        headline=slide_plan.headline,
                        subheadline=slide_plan.subheadline,
                        config_json=slide_cfg.model_dump_json(),
                    )
                )

            await db.commit()
            saved_deck = await _load_deck(db, deck_id)
            deck_payload = serialize_deck(saved_deck).model_dump(mode="json")
            yield _sse_event("completed", {"deck": deck_payload})
        except GeminiServiceError as exc:
            await db.rollback()
            yield _sse_event("error", {"code": "GEMINI_ERROR", "message": str(exc)})
        except Exception as exc:
            await db.rollback()
            yield _sse_event("error", {"code": "ANALYSIS_FAILED", "message": str(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.patch("/api/decks/{deck_id}", response_model=DeckRead)
async def update_deck(
    deck_id: str,
    payload: DeckUpdate,
    db: AsyncSession = Depends(get_db),
) -> DeckRead:
    deck = await _load_deck(db, deck_id)
    if payload.name is not None:
        deck.name = payload.name.strip()
    if payload.language is not None:
        deck.language = payload.language.strip()
    if payload.canvas_preset is not None:
        deck.canvas_preset = payload.canvas_preset
    if payload.tone is not None:
        deck.tone = payload.tone
    if payload.visual_style is not None:
        deck.visual_style = payload.visual_style
    if payload.theme is not None:
        deck.theme_json = payload.theme.model_dump_json()
    if payload.feature_graphic is not None:
        deck.feature_graphic_json = payload.feature_graphic.model_dump_json()
    if payload.aso_copy is not None:
        deck.aso_copy_json = payload.aso_copy.model_dump_json()
    await db.commit()
    refreshed = await _load_deck(db, deck_id)
    return serialize_deck(refreshed)


@router.delete("/api/decks/{deck_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_deck(deck_id: str, db: AsyncSession = Depends(get_db)) -> None:
    deck = await db.get(Deck, deck_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")
    await db.delete(deck)
    await db.commit()


@router.post("/api/decks/{deck_id}/reorder", response_model=DeckRead)
async def reorder_slides(
    deck_id: str,
    payload: ReorderSlidesRequest,
    db: AsyncSession = Depends(get_db),
) -> DeckRead:
    deck = await _load_deck(db, deck_id)
    slide_map = {s.id: s for s in deck.slides}
    order_index = 0
    for sid in payload.slide_ids:
        if sid in slide_map:
            slide_map[sid].sort_order = order_index
            order_index += 1
    for s in deck.slides:
        if s.id not in payload.slide_ids:
            s.sort_order = order_index
            order_index += 1
    await db.commit()
    refreshed = await _load_deck(db, deck_id)
    return serialize_deck(refreshed)


@router.post("/api/decks/{deck_id}/slides", response_model=SlideRead, status_code=status.HTTP_201_CREATED)
async def add_slide(
    deck_id: str,
    payload: SlideCreate,
    db: AsyncSession = Depends(get_db),
) -> SlideRead:
    deck = await _load_deck(db, deck_id)
    next_order = max((s.sort_order for s in deck.slides), default=-1) + 1

    if payload.duplicate_slide_id:
        source = next((s for s in deck.slides if s.id == payload.duplicate_slide_id), None)
        if source is None:
            raise HTTPException(status_code=404, detail="Source slide to duplicate not found.")
        slide = Slide(
            id=str(uuid4()),
            deck_id=deck_id,
            sort_order=next_order,
            screenshot_id=source.screenshot_id,
            secondary_screenshot_id=source.secondary_screenshot_id,
            layout_variant=source.layout_variant,
            badge_text=source.badge_text,
            headline=source.headline,
            subheadline=source.subheadline,
            config_json=source.config_json,
        )
    else:
        slide = Slide(
            id=str(uuid4()),
            deck_id=deck_id,
            sort_order=next_order,
            screenshot_id=payload.screenshot_id,
            layout_variant=payload.layout_variant,
            badge_text=payload.badge_text,
            headline=payload.headline,
            subheadline=payload.subheadline,
            config_json=SlideConfig().model_dump_json(),
        )
    db.add(slide)
    await db.commit()
    await db.refresh(slide)
    return serialize_slide(slide)


@router.patch("/api/slides/{slide_id}", response_model=SlideRead)
async def update_slide(
    slide_id: str,
    payload: SlideUpdate,
    db: AsyncSession = Depends(get_db),
) -> SlideRead:
    slide = await db.get(Slide, slide_id)
    if slide is None:
        raise HTTPException(status_code=404, detail="Slide not found.")

    if payload.screenshot_id is not None:
        slide.screenshot_id = payload.screenshot_id
    if payload.clear_secondary_screenshot:
        slide.secondary_screenshot_id = None
    elif payload.secondary_screenshot_id is not None:
        slide.secondary_screenshot_id = payload.secondary_screenshot_id
    if payload.layout_variant is not None:
        slide.layout_variant = payload.layout_variant
    if payload.badge_text is not None:
        slide.badge_text = payload.badge_text
    if payload.headline is not None:
        slide.headline = payload.headline
    if payload.subheadline is not None:
        slide.subheadline = payload.subheadline
    if payload.config is not None:
        slide.config_json = payload.config.model_dump_json()

    await db.commit()
    await db.refresh(slide)
    return serialize_slide(slide)


@router.delete("/api/slides/{slide_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_slide(slide_id: str, db: AsyncSession = Depends(get_db)) -> None:
    slide = await db.get(Slide, slide_id)
    if slide is None:
        raise HTTPException(status_code=404, detail="Slide not found.")
    deck_id = slide.deck_id
    await db.delete(slide)
    await db.flush()

    remaining = (
        await db.execute(select(Slide).where(Slide.deck_id == deck_id).order_by(Slide.sort_order))
    ).scalars().all()
    for idx, item in enumerate(remaining):
        item.sort_order = idx
    await db.commit()


@router.post("/api/slides/{slide_id}/regenerate-copy", response_model=AISlideCopyAlternatives)
async def post_regenerate_slide_copy(
    slide_id: str,
    db: AsyncSession = Depends(get_db),
) -> AISlideCopyAlternatives:
    slide = await db.get(Slide, slide_id)
    if slide is None:
        raise HTTPException(status_code=404, detail="Slide not found.")
    deck = await db.get(Deck, slide.deck_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")
    project = await db.get(Project, deck.project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    screenshot = (
        await db.get(Screenshot, slide.screenshot_id) if slide.screenshot_id else None
    )
    cfg = await get_effective_provider_config(db)
    try:
        return await regenerate_slide_copy(
            api_keys=cfg.gemini_api_keys,
            model_name=cfg.gemini_model,
            project=project,
            deck=deck,
            slide=slide,
            screenshot=screenshot,
        )
    except GeminiServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/api/decks/{deck_id}/translate", response_model=DeckRead, status_code=status.HTTP_201_CREATED)
async def post_translate_deck(
    deck_id: str,
    payload: TranslateDeckRequest,
    db: AsyncSession = Depends(get_db),
) -> DeckRead:
    source_deck = await _load_deck(db, deck_id)
    project = await db.get(Project, source_deck.project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    cfg = await get_effective_provider_config(db)
    try:
        translated = await translate_deck_copy(
            api_keys=cfg.gemini_api_keys,
            model_name=cfg.gemini_model,
            project=project,
            deck=source_deck,
            slides=source_deck.slides,
            target_language=payload.target_language,
        )
    except GeminiServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    fg_data = json.loads(source_deck.feature_graphic_json) if source_deck.feature_graphic_json else {}
    fg_data["headline"] = translated.feature_graphic.headline
    fg_data["highlight_word"] = translated.feature_graphic.highlight_word
    fg_data["tagline"] = translated.feature_graphic.tagline
    if translated.feature_graphic.chips:
        fg_data["chips"] = [c.model_dump() for c in translated.feature_graphic.chips]

    new_deck_id = str(uuid4())
    base_label = (source_deck.name or "Deck").split("·")[0].strip() or "Deck"
    target_lang = payload.target_language.strip()
    cloned_deck = Deck(
        id=new_deck_id,
        project_id=source_deck.project_id,
        name=f"{base_label} · {target_lang.upper()}",
        language=target_lang.lower(),
        canvas_preset=source_deck.canvas_preset,
        tone=source_deck.tone,
        visual_style=source_deck.visual_style,
        theme_json=source_deck.theme_json,
        feature_graphic_json=json.dumps(fg_data),
        aso_copy_json=translated.aso_copy.model_dump_json(),
    )
    db.add(cloned_deck)
    await db.flush()

    translated_map = {item.slide_id: item for item in translated.slides}
    for src_slide in sorted(source_deck.slides, key=lambda s: s.sort_order):
        tr = translated_map.get(src_slide.id)
        cfg_dict = json.loads(src_slide.config_json) if src_slide.config_json else {}
        if tr:
            cfg_dict["highlight_word"] = tr.highlight_word
            if tr.callout_chips:
                cfg_dict["floating_chips"] = [c.model_dump() for c in tr.callout_chips]
        db.add(
            Slide(
                id=str(uuid4()),
                deck_id=new_deck_id,
                sort_order=src_slide.sort_order,
                screenshot_id=src_slide.screenshot_id,
                secondary_screenshot_id=src_slide.secondary_screenshot_id,
                layout_variant=src_slide.layout_variant,
                badge_text=tr.badge_text if tr else src_slide.badge_text,
                headline=tr.headline if tr else src_slide.headline,
                subheadline=tr.subheadline if tr else src_slide.subheadline,
                config_json=json.dumps(cfg_dict),
            )
        )

    await db.commit()
    created = await _load_deck(db, new_deck_id)
    return serialize_deck(created)


@router.post("/api/projects/{project_id}/smart-frame-fit", response_model=list[ScreenshotRead])
async def post_calibrate_smart_frame_fit(
    project_id: str,
    locale: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[ScreenshotRead]:
    """Run hybrid Gemini Vision + Pillow edge profiling to fit screenshots cleanly into OS device frames."""
    project = (
        await db.execute(
            select(Project).where(Project.id == project_id).options(selectinload(Project.screenshots))
        )
    ).scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    shots = sorted(project.screenshots, key=lambda s: s.sort_order)
    if not shots:
        return []

    norm_locale = normalize_locale_key(locale)
    cfg = await get_effective_provider_config(db)
    bar_map: dict[int, object] = {}
    if cfg.gemini_api_keys:
        try:
            ai_bars = await calibrate_screenshot_bars(
                api_keys=cfg.gemini_api_keys,
                model_name=cfg.gemini_model,
                screenshots=shots,
                locale=norm_locale or None,
            )
            bar_map = {b.screenshot_index: b for b in ai_bars}
        except GeminiServiceError:
            # Fall back cleanly to deterministic Pillow scanline analysis when Gemini fails
            bar_map = {}

    for idx, shot in enumerate(shots):
        ai_bar = bar_map.get(idx)
        shot_path, _w, _h, is_localized = resolve_screenshot_file_for_locale(shot, norm_locale)
        edge_profile = inspect_screenshot_edges(
            shot_path,
            ai_top_crop_pct=getattr(ai_bar, "top_crop_pct", None) if ai_bar is not None else None,
            ai_bottom_crop_pct=getattr(ai_bar, "bottom_crop_pct", None) if ai_bar is not None else None,
            ai_action_bar_crop_pct=getattr(ai_bar, "action_bar_crop_pct", None) if ai_bar is not None else None,
            ai_action_bar_title=getattr(ai_bar, "action_bar_title", "") if ai_bar is not None else "",
            ai_action_bar_has_back=bool(getattr(ai_bar, "action_bar_has_back", False)) if ai_bar is not None else False,
        )
        if is_localized and norm_locale:
            try:
                loc_map = json.loads(shot.localized_files_json) if shot.localized_files_json else {}
                if isinstance(loc_map, dict) and isinstance(loc_map.get(norm_locale), dict):
                    loc_map[norm_locale]["edge_profile"] = edge_profile
                    shot.localized_files_json = json.dumps(loc_map)
            except Exception:
                pass
        else:
            shot.edge_profile_json = json.dumps(edge_profile)

    await db.commit()
    for s in shots:
        await db.refresh(s)
    return [serialize_screenshot(s) for s in shots]
