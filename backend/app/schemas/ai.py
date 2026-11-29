"""Strict Pydantic schemas for Google Gemini Structured Outputs."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

LayoutVariant = Literal[
    "hero_center",
    "hero_bottom_text",
    "angled_right",
    "angled_left",
    "floating_full",
    "top_zoom_callout",
    "bottom_zoom_callout",
    "dual_overlap",
    "split_card_editorial",
    "panoramic_bridge",
]

FeatureGraphicLayout = Literal[
    "left_copy_right_angled_phone",
    "center_app_badge_dual_peek",
    "minimal_editorial_banner",
]

FontPairing = Literal[
    "modern_tech",
    "editorial_bold",
    "consumer_clean",
    "expressive",
    "luxury_serif",
]

DeviceFrame = Literal[
    "none",
    "ios_titanium",
    "ios_light",
    "minimal_bezel",
    "pixel_modern",
    "clay_light",
    "clay_dark",
    "frameless_glass",
]

BackgroundMode = Literal[
    "solid",
    "soft_mesh",
    "aurora_waves",
    "spotlight_stage",
    "editorial_dots",
    "editorial_grid",
    "ai_backdrop",
]

DecorStyle = Literal[
    "minimal",
    "editorial_glow",
    "architectural_rings",
    "bento_glass",
]

AIDecorStyle = Literal[
    "editorial_glow",
    "architectural_rings",
    "bento_glass",
]

ChipIcon = Literal[
    "sparkles",
    "shield",
    "zap",
    "check",
    "star",
    "trending",
    "lock",
    "bell",
    "globe",
    "layers",
    "heart",
    "clock",
]

VALID_CHIP_ICONS: set[str] = {
    "sparkles",
    "shield",
    "zap",
    "check",
    "star",
    "trending",
    "lock",
    "bell",
    "globe",
    "layers",
    "heart",
    "clock",
}


class FloatingChip(BaseModel):
    text: str
    icon: str = "sparkles"

    @field_validator("icon", mode="before")
    @classmethod
    def normalize_icon(cls, value: object) -> str:
        if isinstance(value, str):
            cleaned = value.strip().lower()
            if cleaned in VALID_CHIP_ICONS:
                return cleaned
        return "sparkles"


class AIThemePlan(BaseModel):
    bg_primary: str
    bg_secondary: str
    accent_color: str
    headline_color: str
    subheadline_color: str
    badge_bg_color: str
    badge_text_color: str
    font_pairing: FontPairing
    device_frame: DeviceFrame
    decor_style: AIDecorStyle = "editorial_glow"


class AISlidePlan(BaseModel):
    slide_order: int
    screenshot_index: int
    secondary_screenshot_index: Optional[int] = None
    layout_variant: LayoutVariant
    badge_text: str
    headline: str
    highlight_word: str = ""
    subheadline: str
    callout_chips: list[FloatingChip] = Field(default_factory=list)
    bg_prompt: str


class AIFeatureGraphicPlan(BaseModel):
    layout_variant: FeatureGraphicLayout
    headline: str
    highlight_word: str = ""
    tagline: str
    chips: list[FloatingChip] = Field(default_factory=list)
    primary_screenshot_index: int
    secondary_screenshot_index: Optional[int] = None
    bg_prompt: str


class AIASOCopyPlan(BaseModel):
    short_description: str
    highlights: list[str]


class AIScreenBarDetection(BaseModel):
    screenshot_index: int
    has_top_status_bar: bool = False
    top_crop_pct: float = 0.0
    has_bottom_nav_bar: bool = False
    bottom_crop_pct: float = 0.0
    action_bar_crop_pct: float = 0.0
    action_bar_title: str = ""
    action_bar_has_back: bool = False


class AIScreenBarListSchema(BaseModel):
    screen_bars: list[AIScreenBarDetection] = Field(default_factory=list)


class DeckBlueprintSchema(BaseModel):
    theme: AIThemePlan
    slides: list[AISlidePlan]
    feature_graphic: AIFeatureGraphicPlan
    aso_copy: AIASOCopyPlan
    screen_bars: list[AIScreenBarDetection] = Field(default_factory=list)


class AISlideCopyOption(BaseModel):
    badge_text: str
    headline: str
    highlight_word: str = ""
    subheadline: str
    callout_chips: list[FloatingChip] = Field(default_factory=list)


class AISlideCopyAlternatives(BaseModel):
    options: list[AISlideCopyOption]


class AITranslatedSlide(BaseModel):
    slide_id: str
    badge_text: str
    headline: str
    highlight_word: str = ""
    subheadline: str
    callout_chips: list[FloatingChip] = Field(default_factory=list)


class AITranslatedFeatureGraphic(BaseModel):
    headline: str
    highlight_word: str = ""
    tagline: str
    chips: list[FloatingChip] = Field(default_factory=list)


class AITranslatedDeckSchema(BaseModel):
    slides: list[AITranslatedSlide]
    feature_graphic: AITranslatedFeatureGraphic
    aso_copy: AIASOCopyPlan
