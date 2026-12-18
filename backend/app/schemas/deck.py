"""Deck, Slide, Theme, Feature Graphic, and GeneratedAsset Pydantic schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.ai import (
    BackgroundMode,
    DecorStyle,
    DeviceFrame,
    FeatureGraphicLayout,
    FloatingChip,
    FontPairing,
    LayoutVariant,
)

CanvasPreset = Literal[
    "phone_1080x1920",
    "phone_1080x2160",
    "social_1080x1350",
    "social_1080x1440",
    "social_1080x1080",
    "landscape_1440x1080",
    "landscape_1920x1080",
    "tablet_1920x1200",
]
TextAlign = Literal["left", "center", "right"]
StatusBarStyle = Literal["auto", "ios", "android", "none"]

BACKDROP_DIMENSIONS_BY_PRESET: dict[str, tuple[int, int]] = {
    "phone_1080x1920": (768, 1344),
    "phone_1080x2160": (768, 1344),
    "social_1080x1350": (896, 1152),
    "social_1080x1440": (896, 1152),
    "social_1080x1080": (1024, 1024),
    "landscape_1440x1080": (1152, 896),
    "landscape_1920x1080": (1344, 768),
    "tablet_1920x1200": (1344, 768),
}


def resolve_backdrop_dimensions(canvas_preset: str) -> tuple[int, int]:
    """Return Flux-friendly (width, height) dimensions matching the target canvas aspect ratio."""
    return BACKDROP_DIMENSIONS_BY_PRESET.get(canvas_preset, (768, 1344))


class DeckTheme(BaseModel):
    bg_primary: str = "#0F172A"
    bg_secondary: str = "#1E293B"
    accent_color: str = "#10B981"
    headline_color: str = "#F8FAFC"
    subheadline_color: str = "#CBD5E1"
    badge_bg_color: str = "rgba(16, 185, 129, 0.16)"
    badge_text_color: str = "#34D399"
    font_pairing: FontPairing = "modern_tech"
    device_frame: DeviceFrame = "minimal_bezel"
    background_mode: BackgroundMode = "aurora_waves"
    decor_style: DecorStyle = "editorial_glow"
    pattern_opacity: float = Field(default=0.14, ge=0.0, le=1.0)
    smart_frame_fit: bool = True
    status_bar_style: StatusBarStyle = "auto"
    ios_navbar_adapt: bool = False
    extra_top_pad_pct: float = Field(default=0.0, ge=0.0, le=6.0)
    top_crop_adjust_pct: float = Field(default=0.0, ge=-5.0, le=8.0)
    bottom_crop_adjust_pct: float = Field(default=0.0, ge=-5.0, le=8.0)


class ChipTransform(BaseModel):
    offset_x: int = Field(default=0, ge=-1400, le=1400)
    offset_y: int = Field(default=0, ge=-1400, le=1400)
    scale: float = Field(default=1.0, ge=0.5, le=2.2)


class SlideConfig(BaseModel):
    show_badge: bool = True
    text_align: TextAlign = "center"
    headline_scale: float = Field(default=1.0, ge=0.45, le=2.2)
    device_scale: float = Field(default=1.0, ge=0.35, le=2.4)
    device_offset_x: int = Field(default=0, ge=-1200, le=1200)
    device_offset_y: int = Field(default=0, ge=-1200, le=1200)
    device_rotation: float = Field(default=0.0, ge=-45.0, le=45.0)
    secondary_offset_x: int = Field(default=0, ge=-1200, le=1200)
    secondary_offset_y: int = Field(default=0, ge=-1200, le=1200)
    secondary_scale: float = Field(default=1.0, ge=0.35, le=2.4)
    copy_offset_x: int = Field(default=0, ge=-1200, le=1200)
    copy_offset_y: int = Field(default=0, ge=-1200, le=1200)
    copy_width_pct: Optional[int] = Field(default=None, ge=35, le=100)
    chip_transforms: dict[str, ChipTransform] = Field(default_factory=dict)
    show_shadow: bool = True
    highlight_word: str = ""
    show_chips: bool = True
    floating_chips: list[FloatingChip] = Field(default_factory=list)
    show_slide_number: bool = True
    bg_mode_override: Optional[BackgroundMode] = None
    bg_asset_id: Optional[str] = None
    bg_prompt: str = ""
    bg_scrim_opacity: float = Field(default=0.35, ge=0.0, le=0.9)
    bg_blur_px: int = Field(default=0, ge=0, le=32)
    theme_override: Optional[DeckTheme] = None
    ios_nav_title: str = ""
    ios_nav_has_back: Optional[bool] = None
    ios_nav_crop_pct: Optional[float] = Field(default=None, ge=0.0, le=18.0)


class FeatureGraphicConfig(BaseModel):
    enabled: bool = True
    layout_variant: FeatureGraphicLayout = "left_copy_right_angled_phone"
    headline: str = ""
    highlight_word: str = ""
    tagline: str = ""
    chips: list[FloatingChip] = Field(default_factory=list)
    primary_screenshot_id: Optional[str] = None
    secondary_screenshot_id: Optional[str] = None
    bg_asset_id: Optional[str] = None
    bg_prompt: str = ""
    bg_scrim_opacity: float = Field(default=0.35, ge=0.0, le=0.9)
    bg_blur_px: int = Field(default=0, ge=0, le=32)


class ASOCopy(BaseModel):
    short_description: str = ""
    highlights: list[str] = Field(default_factory=list)


class SlideRead(BaseModel):
    id: str
    deck_id: str
    sort_order: int
    screenshot_id: Optional[str] = None
    secondary_screenshot_id: Optional[str] = None
    layout_variant: LayoutVariant
    badge_text: str
    headline: str
    subheadline: str
    config: SlideConfig
    created_at: datetime
    updated_at: datetime


class SlideCreate(BaseModel):
    duplicate_slide_id: Optional[str] = None
    screenshot_id: Optional[str] = None
    layout_variant: LayoutVariant = "hero_center"
    badge_text: str = "NEW"
    headline: str = "Highlight Key Feature"
    subheadline: str = "Describe what users accomplish on this screen."


class SlideUpdate(BaseModel):
    screenshot_id: Optional[str] = None
    secondary_screenshot_id: Optional[str] = None
    layout_variant: Optional[LayoutVariant] = None
    badge_text: Optional[str] = None
    headline: Optional[str] = None
    subheadline: Optional[str] = None
    config: Optional[SlideConfig] = None
    clear_secondary_screenshot: bool = False


class DeckRead(BaseModel):
    id: str
    project_id: str
    name: str = ""
    language: str
    canvas_preset: CanvasPreset
    tone: str
    visual_style: str
    theme: DeckTheme
    feature_graphic: FeatureGraphicConfig
    aso_copy: ASOCopy
    slides: list[SlideRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class DeckSummary(BaseModel):
    id: str
    name: str = ""
    language: str
    canvas_preset: CanvasPreset
    slide_count: int
    feature_graphic_enabled: bool
    updated_at: datetime


class DeckUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    language: Optional[str] = None
    canvas_preset: Optional[CanvasPreset] = None
    tone: Optional[str] = None
    visual_style: Optional[str] = None
    theme: Optional[DeckTheme] = None
    feature_graphic: Optional[FeatureGraphicConfig] = None
    aso_copy: Optional[ASOCopy] = None


class ReorderSlidesRequest(BaseModel):
    slide_ids: list[str]


class AnalyzeDeckRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    screenshot_ids: Optional[list[str]] = None
    language: str = "id"
    canvas_preset: CanvasPreset = "phone_1080x1920"
    tone: str = "clean_professional"
    visual_style: str = "auto"
    background_mode: BackgroundMode = "soft_mesh"
    include_feature_graphic: bool = True
    custom_brand_hex: Optional[str] = None
    device_frame_override: Optional[DeviceFrame] = None
    smart_frame_fit: bool = True


class TranslateDeckRequest(BaseModel):
    target_language: str = Field(min_length=2, max_length=32)


class GenerateBackgroundRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=4000)
    provider: Literal["auto", "cloudflare"] = "cloudflare"
    width: Optional[int] = Field(default=None, ge=256, le=2048)
    height: Optional[int] = Field(default=None, ge=256, le=2048)


class GeneratedAssetRead(BaseModel):
    id: str
    project_id: str
    provider: str
    prompt: str
    file_path: str
    width: int
    height: int
    created_at: datetime
