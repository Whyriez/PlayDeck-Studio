"""Unit tests for AI schemas, WCAG contrast auto-fix, index clamping, and truncation."""

from __future__ import annotations

import json

from app.schemas.ai import (
    AIASOCopyPlan,
    AIFeatureGraphicPlan,
    AISlidePlan,
    AIThemePlan,
    DeckBlueprintSchema,
    FloatingChip,
)
from app.services.gemini_service import contrast_ratio, sanitize_blueprint


def test_sanitize_blueprint_fixes_contrast_indices_and_monotony() -> None:
    raw = DeckBlueprintSchema(
        theme=AIThemePlan(
            bg_primary="#111110",
            bg_secondary="#191918",
            accent_color="#0D9488",
            headline_color="#1A1A1A",  # Deliberately bad contrast against #111110
            subheadline_color="#222222",
            badge_bg_color="#0D9488",
            badge_text_color="#FFFFFF",
            font_pairing="modern_tech",
            device_frame="minimal_bezel",
        ),
        slides=[
            AISlidePlan(
                slide_order=0,
                screenshot_index=0,
                secondary_screenshot_index=None,
                layout_variant="hero_center",
                badge_text="PRIVACY",
                headline="Private Chats Always Encrypted",
                subheadline="Keep conversations safe with instant end-to-end encryption.",
                bg_prompt="minimal dark slate studio light",
            ),
            AISlidePlan(
                slide_order=1,
                screenshot_index=99,  # Out of range -> clamped to 1
                secondary_screenshot_index=None,
                layout_variant="hero_center",  # Duplicate consecutive layout -> swapped
                badge_text="SPEED",
                headline="Instant Sync Everywhere",
                subheadline="Zero lag across devices.",
                bg_prompt="clean dark tonal mesh",
            ),
        ],
        feature_graphic=AIFeatureGraphicPlan(
            layout_variant="left_copy_right_angled_phone",
            headline="Secrely Private Chat",
            tagline="Encrypted messaging without phone numbers.",
            primary_screenshot_index=5,  # Out of range -> clamped to 1
            secondary_screenshot_index=None,
            bg_prompt="minimal dark emerald studio waves",
        ),
        aso_copy=AIASOCopyPlan(
            short_description="Anonymous encrypted messaging built for privacy-first mobile conversations and daily teams everywhere.",
            highlights=["End-to-end encrypted", "Zero phone number required", "Fast dark mode UI"],
        ),
    )

    sanitized = sanitize_blueprint(raw, num_screenshots=2)
    assert contrast_ratio(sanitized.theme.bg_primary, sanitized.theme.headline_color) >= 4.5
    assert sanitized.slides[1].screenshot_index == 1
    assert sanitized.slides[1].layout_variant != sanitized.slides[0].layout_variant
    assert sanitized.feature_graphic.primary_screenshot_index == 1
    assert len(sanitized.aso_copy.short_description) <= 80


def test_chip_icon_normalization_and_dfa_safe_schema() -> None:
    chip = FloatingChip(text="Fast Sync", icon="invalid_icon_name")
    assert chip.icon == "sparkles"
    chip_valid = FloatingChip(text="Encrypted", icon="SHIELD")
    assert chip_valid.icon == "shield"

    schema_json = json.dumps(DeckBlueprintSchema.model_json_schema())
    assert '"minItems"' not in schema_json
    assert '"maxItems"' not in schema_json
    assert '"minimum"' not in schema_json
