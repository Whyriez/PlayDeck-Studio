"""ORM-to-Pydantic serialization helpers."""

from __future__ import annotations

import json
import re
from typing import cast

from app.models.deck import Deck, GeneratedAsset, Slide
from app.models.project import Project, Screenshot
from app.schemas.ai import LayoutVariant
from app.schemas.deck import (
    ASOCopy,
    CanvasPreset,
    DeckRead,
    DeckSummary,
    DeckTheme,
    FeatureGraphicConfig,
    GeneratedAssetRead,
    SlideConfig,
    SlideRead,
)
from app.schemas.project import (
    LocalizedScreenshotVariant,
    ProjectDetail,
    ProjectListItem,
    ProjectPreviewThumb,
    ScreenshotEdgeProfile,
    ScreenshotRead,
)
from app.services.storage import inspect_screenshot_edges


def normalize_locale_key(raw: str | None) -> str:
    cleaned = re.sub(r"[^a-z0-9_-]", "", (raw or "").strip().lower())
    return cleaned[:16]


def _parse_edge_profile(item: Screenshot) -> ScreenshotEdgeProfile:
    raw = (getattr(item, "edge_profile_json", "") or "").strip()
    if raw and raw != "{}":
        try:
            data = json.loads(raw)
            if isinstance(data, dict) and "top_bg_hex" in data and "action_bar_crop_pct" in data:
                return ScreenshotEdgeProfile.model_validate(data)
        except Exception:
            pass
    try:
        computed = inspect_screenshot_edges(item.file_path)
        return ScreenshotEdgeProfile.model_validate(computed)
    except Exception:
        return ScreenshotEdgeProfile()


def parse_localized_files_map(item: Screenshot) -> dict[str, LocalizedScreenshotVariant]:
    raw = (getattr(item, "localized_files_json", "") or "").strip()
    if not raw or raw == "{}":
        return {}
    try:
        parsed = json.loads(raw)
    except Exception:
        return {}
    if not isinstance(parsed, dict):
        return {}

    result: dict[str, LocalizedScreenshotVariant] = {}
    for locale_key, entry in parsed.items():
        norm_key = normalize_locale_key(str(locale_key))
        if not norm_key or not isinstance(entry, dict) or not entry.get("file_path"):
            continue
        edge_raw = entry.get("edge_profile")
        if not (isinstance(edge_raw, dict) and "top_bg_hex" in edge_raw and "action_bar_crop_pct" in edge_raw):
            try:
                edge_raw = inspect_screenshot_edges(str(entry["file_path"]))
            except Exception:
                edge_raw = {}
        try:
            variant = LocalizedScreenshotVariant.model_validate(
                {
                    "file_path": str(entry["file_path"]),
                    "original_filename": str(entry.get("original_filename") or item.original_filename),
                    "width": int(entry.get("width") or item.width),
                    "height": int(entry.get("height") or item.height),
                    "edge_profile": edge_raw,
                    "version": int(entry.get("version") or item.version or 1),
                }
            )
            result[norm_key] = variant
        except Exception:
            continue
    return result


def resolve_screenshot_file_for_locale(item: Screenshot, locale: str | None) -> tuple[str, int, int, bool]:
    """Return (file_path, width, height, is_localized) for the requested deck language."""
    norm_locale = normalize_locale_key(locale)
    if norm_locale:
        variants = parse_localized_files_map(item)
        variant = variants.get(norm_locale)
        if variant is not None:
            return variant.file_path, variant.width, variant.height, True
    return item.file_path, item.width, item.height, False


def serialize_screenshot(item: Screenshot) -> ScreenshotRead:
    return ScreenshotRead(
        id=item.id,
        project_id=item.project_id,
        file_path=item.file_path,
        original_filename=item.original_filename,
        width=item.width,
        height=item.height,
        sort_order=item.sort_order,
        user_hint=item.user_hint,
        edge_profile=_parse_edge_profile(item),
        localized_files=parse_localized_files_map(item),
        version=item.version,
        created_at=item.created_at,
    )


def serialize_slide(slide: Slide) -> SlideRead:
    config_data = json.loads(slide.config_json) if slide.config_json else {}
    return SlideRead(
        id=slide.id,
        deck_id=slide.deck_id,
        sort_order=slide.sort_order,
        screenshot_id=slide.screenshot_id,
        secondary_screenshot_id=slide.secondary_screenshot_id,
        layout_variant=cast(LayoutVariant, slide.layout_variant),
        badge_text=slide.badge_text,
        headline=slide.headline,
        subheadline=slide.subheadline,
        config=SlideConfig.model_validate(config_data),
        created_at=slide.created_at,
        updated_at=slide.updated_at,
    )


def serialize_deck(deck: Deck) -> DeckRead:
    theme_data = json.loads(deck.theme_json) if deck.theme_json else {}
    fg_data = json.loads(deck.feature_graphic_json) if deck.feature_graphic_json else {}
    aso_data = json.loads(deck.aso_copy_json) if deck.aso_copy_json else {}
    sorted_slides = sorted(deck.slides, key=lambda s: s.sort_order)
    return DeckRead(
        id=deck.id,
        project_id=deck.project_id,
        name=deck.name or "",
        language=deck.language,
        canvas_preset=cast(CanvasPreset, deck.canvas_preset),
        tone=deck.tone,
        visual_style=deck.visual_style,
        theme=DeckTheme.model_validate(theme_data),
        feature_graphic=FeatureGraphicConfig.model_validate(fg_data),
        aso_copy=ASOCopy.model_validate(aso_data),
        slides=[serialize_slide(s) for s in sorted_slides],
        created_at=deck.created_at,
        updated_at=deck.updated_at,
    )


def serialize_asset(asset: GeneratedAsset) -> GeneratedAssetRead:
    return GeneratedAssetRead(
        id=asset.id,
        project_id=asset.project_id,
        provider=asset.provider,
        prompt=asset.prompt,
        file_path=asset.file_path,
        width=asset.width,
        height=asset.height,
        created_at=asset.created_at,
    )


def serialize_project_detail(project: Project) -> ProjectDetail:
    palette = json.loads(project.extracted_palette_json) if project.extracted_palette_json else []
    screenshots = sorted(project.screenshots, key=lambda s: s.sort_order)
    decks = sorted(project.decks, key=lambda d: d.created_at)
    assets = sorted(project.generated_assets, key=lambda a: a.created_at, reverse=True)
    return ProjectDetail(
        id=project.id,
        name=project.name,
        slug=project.slug,
        pitch=project.pitch,
        category=project.category,
        extracted_palette=palette,
        screenshots=[serialize_screenshot(s) for s in screenshots],
        decks=[serialize_deck(d) for d in decks],
        generated_assets=[serialize_asset(a) for a in assets],
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def serialize_project_list_item(project: Project) -> ProjectListItem:
    palette = json.loads(project.extracted_palette_json) if project.extracted_palette_json else []
    screenshots = sorted(project.screenshots, key=lambda s: s.sort_order)
    shot_map = {s.id: s for s in screenshots}
    decks = sorted(project.decks, key=lambda d: d.created_at)

    deck_summaries: list[DeckSummary] = []
    preview_thumbs: list[ProjectPreviewThumb] = []

    for deck in decks:
        fg_data = json.loads(deck.feature_graphic_json) if deck.feature_graphic_json else {}
        deck_summaries.append(
            DeckSummary(
                id=deck.id,
                name=deck.name or "",
                language=deck.language,
                canvas_preset=cast(CanvasPreset, deck.canvas_preset),
                slide_count=len(deck.slides),
                feature_graphic_enabled=bool(fg_data.get("enabled", True)),
                updated_at=deck.updated_at,
            )
        )

    if decks and decks[0].slides:
        first_lang = decks[0].language
        for slide in sorted(decks[0].slides, key=lambda s: s.sort_order)[:3]:
            if slide.screenshot_id and slide.screenshot_id in shot_map:
                shot = shot_map[slide.screenshot_id]
                file_path, _w, _h, is_loc = resolve_screenshot_file_for_locale(shot, first_lang)
                loc_variant = parse_localized_files_map(shot).get(normalize_locale_key(first_lang)) if is_loc else None
                ver = loc_variant.version if loc_variant is not None else shot.version
                preview_thumbs.append(ProjectPreviewThumb(file_path=file_path, version=ver))

    if not preview_thumbs:
        for shot in screenshots[:3]:
            preview_thumbs.append(ProjectPreviewThumb(file_path=shot.file_path, version=shot.version))

    return ProjectListItem(
        id=project.id,
        name=project.name,
        slug=project.slug,
        pitch=project.pitch,
        category=project.category,
        extracted_palette=palette,
        screenshot_count=len(screenshots),
        decks=deck_summaries,
        preview_thumbs=preview_thumbs,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )
