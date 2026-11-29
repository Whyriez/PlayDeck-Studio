"""Strict Pydantic schemas for Google Gemini Structured Outputs."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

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


class FloatingChip(BaseModel):
    text: str = Field(description="Ultra-concise floating UI pill text, 2 to 4 words (max 28 chars)")
    icon: ChipIcon = "sparkles"


class AIThemePlan(BaseModel):
    bg_primary: str = Field(description="Hex color e.g. #0F172A harmonized with the app UI")
    bg_secondary: str = Field(description="Complementary hex color for subtle gradient/mesh")
    accent_color: str = Field(description="High-contrast brand accent hex color")
    headline_color: str = Field(
        description="High-contrast ink hex color for headlines (WCAG AA+ against bg_primary)"
    )
    subheadline_color: str = Field(description="Slightly muted readable hex color for subheadlines")
    badge_bg_color: str = Field(description="CSS rgba or hex color for pill badge background")
    badge_text_color: str = Field(description="High-contrast hex color for pill badge text")
    font_pairing: FontPairing
    device_frame: DeviceFrame
    decor_style: DecorStyle = Field(
        default="editorial_glow",
        description="Visual ornament style behind device frames: 'editorial_glow', 'architectural_rings', or 'bento_glass'",
    )


class AISlidePlan(BaseModel):
    slide_order: int = Field(ge=0)
    screenshot_index: int = Field(ge=0, description="0-based index of the primary uploaded screenshot")
    secondary_screenshot_index: Optional[int] = Field(
        default=None,
        description="Only set if layout_variant is 'dual_overlap' and >= 2 screenshots exist",
    )
    layout_variant: LayoutVariant
    badge_text: str = Field(description="Short 1-3 word uppercase/title category tag (max 24 chars)")
    headline: str = Field(description="Punchy ASO headline, 3 to 6 words max (max 42 chars)")
    highlight_word: str = Field(
        default="",
        description="1-2 high-impact words copied verbatim from headline to emphasize in accent_color",
    )
    subheadline: str = Field(description="Concise 1-sentence value benefit (max 85 chars)")
    callout_chips: list[FloatingChip] = Field(
        default_factory=list,
        description="1 to 2 floating tactile feature callout pills framing the phone screen",
    )
    bg_prompt: str = Field(
        description="English prompt for an EMPTY abstract/editorial background matching the theme. NO phones, NO text, NO UI."
    )


class AIFeatureGraphicPlan(BaseModel):
    layout_variant: FeatureGraphicLayout
    headline: str = Field(description="Crisp banner headline, 2 to 5 words (max 36 chars)")
    highlight_word: str = Field(
        default="",
        description="1-2 key words copied verbatim from headline to highlight in accent_color",
    )
    tagline: str = Field(description="Supporting tagline (max 70 chars)")
    chips: list[FloatingChip] = Field(
        default_factory=list,
        description="1 to 2 short feature pills shown on the Feature Graphic",
    )
    primary_screenshot_index: int = Field(ge=0)
    secondary_screenshot_index: Optional[int] = None
    bg_prompt: str = Field(description="English wide-aspect abstract background prompt. NO text, NO devices.")


class AIASOCopyPlan(BaseModel):
    short_description: str = Field(
        description="Google Play Store Short Description (strictly <= 80 chars)"
    )
    highlights: list[str] = Field(description="3 to 5 key feature bullet points")


class DeckBlueprintSchema(BaseModel):
    theme: AIThemePlan
    slides: list[AISlidePlan] = Field(min_length=1, max_length=10)
    feature_graphic: AIFeatureGraphicPlan
    aso_copy: AIASOCopyPlan


class AISlideCopyOption(BaseModel):
    badge_text: str = Field(description="Short 1-3 word tag (max 24 chars)")
    headline: str = Field(description="Punchy headline (max 42 chars)")
    highlight_word: str = Field(default="", description="1-2 verbatim words from headline to accent")
    subheadline: str = Field(description="Concise 1-sentence benefit (max 85 chars)")
    callout_chips: list[FloatingChip] = Field(default_factory=list)


class AISlideCopyAlternatives(BaseModel):
    options: list[AISlideCopyOption] = Field(min_length=1, max_length=5)


class AITranslatedSlide(BaseModel):
    slide_id: str
    badge_text: str = Field(description="Max 24 chars")
    headline: str = Field(description="Max 42 chars")
    highlight_word: str = Field(default="", description="1-2 verbatim words from translated headline")
    subheadline: str = Field(description="Max 85 chars")
    callout_chips: list[FloatingChip] = Field(default_factory=list)


class AITranslatedFeatureGraphic(BaseModel):
    headline: str = Field(description="Max 36 chars")
    highlight_word: str = Field(default="", description="1-2 verbatim words from translated headline")
    tagline: str = Field(description="Max 70 chars")
    chips: list[FloatingChip] = Field(default_factory=list)


class AITranslatedDeckSchema(BaseModel):
    slides: list[AITranslatedSlide]
    feature_graphic: AITranslatedFeatureGraphic
    aso_copy: AIASOCopyPlan
