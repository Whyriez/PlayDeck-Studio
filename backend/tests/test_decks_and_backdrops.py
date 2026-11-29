"""Tests for SSE /analyze pipeline, deck translate, and Cloudflare->Pollinations->Mesh fallback."""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.schemas.ai import (
    AIASOCopyPlan,
    AIFeatureGraphicPlan,
    AISlidePlan,
    AIThemePlan,
    AITranslatedDeckSchema,
    AITranslatedFeatureGraphic,
    AITranslatedSlide,
    DeckBlueprintSchema,
    FloatingChip,
)
from tests.conftest import make_png_bytes


def _mock_blueprint() -> DeckBlueprintSchema:
    return DeckBlueprintSchema(
        theme=AIThemePlan(
            bg_primary="#0F172A",
            bg_secondary="#1E293B",
            accent_color="#10B981",
            headline_color="#F8FAFC",
            subheadline_color="#CBD5E1",
            badge_bg_color="rgba(16, 185, 129, 0.16)",
            badge_text_color="#34D399",
            font_pairing="modern_tech",
            device_frame="minimal_bezel",
            decor_style="architectural_rings",
        ),
        slides=[
            AISlidePlan(
                slide_order=0,
                screenshot_index=0,
                secondary_screenshot_index=None,
                layout_variant="hero_center",
                badge_text="PRIVACY",
                headline="Pesan Anonim Tanpa Jejak",
                highlight_word="Tanpa Jejak",
                subheadline="Kirim pesan terenkripsi langsung tanpa registrasi.",
                callout_chips=[
                    FloatingChip(text="Enkripsi Penuh", icon="shield"),
                    FloatingChip(text="Tanpa Login", icon="zap"),
                ],
                bg_prompt="clean dark emerald studio light",
            ),
            AISlidePlan(
                slide_order=1,
                screenshot_index=1,
                secondary_screenshot_index=0,
                layout_variant="dual_overlap",
                badge_text="DARK UI",
                headline="Mode Gelap Nyaman",
                subheadline="Tampilan bersih yang mudah dibaca kapan saja.",
                bg_prompt="subtle matte slate editorial gradient",
            ),
        ],
        feature_graphic=AIFeatureGraphicPlan(
            layout_variant="left_copy_right_angled_phone",
            headline="Privasi Penuh",
            tagline="Obrolan aman dalam genggaman.",
            primary_screenshot_index=0,
            secondary_screenshot_index=1,
            bg_prompt="wide dark slate studio gradient",
        ),
        aso_copy=AIASOCopyPlan(
            short_description="Chat anonim terenkripsi untuk privasi maksimal setiap hari.",
            highlights=["Enkripsi penuh", "Tanpa nomor telepon", "Antarmuka ringkas"],
        ),
    )


def test_sse_analyze_with_ai_backdrop_graceful_fallback_and_translate(client: TestClient) -> None:
    proj = client.post("/api/projects", json={"name": "Secrely", "pitch": "Anon chat"}).json()
    pid = proj["id"]
    client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("s1.png", make_png_bytes(108, 192, (15, 23, 42)), "image/png")),
            ("files", ("s2.png", make_png_bytes(108, 192, (16, 185, 129)), "image/png")),
        ],
    )

    with (
        patch(
            "app.routers.decks.analyze_project_for_deck",
            new=AsyncMock(return_value=_mock_blueprint()),
        ),
        patch(
            "app.routers.decks.generate_backdrop_asset",
            new=AsyncMock(return_value=(None, "Cloudflare & Pollinations rate limited")),
        ),
    ):
        resp = client.post(
            f"/api/projects/{pid}/analyze",
            json={
                "language": "id",
                "canvas_preset": "phone_1080x1920",
                "tone": "clean_professional",
                "visual_style": "auto",
                "background_mode": "ai_backdrop",
                "include_feature_graphic": True,
            },
        )
    assert resp.status_code == 200
    assert "event: warning" in resp.text
    assert "event: completed" in resp.text

    completed_line = [
        line for line in resp.text.splitlines() if line.startswith("data: ") and '"deck"' in line
    ][0]
    deck_data = json.loads(completed_line.removeprefix("data: "))["deck"]
    assert len(deck_data["slides"]) == 2
    assert deck_data["theme"]["decor_style"] == "architectural_rings"
    assert deck_data["slides"][0]["config"]["highlight_word"] == "Tanpa Jejak"
    assert len(deck_data["slides"][0]["config"]["floating_chips"]) == 2
    assert deck_data["theme"]["decor_style"] == "architectural_rings"
    assert deck_data["slides"][0]["config"]["highlight_word"] == "Tanpa Jejak"
    assert len(deck_data["slides"][0]["config"]["floating_chips"]) == 2
    # Gracefully fell back to soft_mesh when AI backdrop providers were unavailable
    assert deck_data["theme"]["background_mode"] == "soft_mesh"

    deck_id = deck_data["id"]
    slide_ids = [s["id"] for s in deck_data["slides"]]

    # Reorder slides
    reordered = client.post(f"/api/decks/{deck_id}/reorder", json={"slide_ids": list(reversed(slide_ids))})
    assert reordered.status_code == 200
    assert [s["id"] for s in reordered.json()["slides"]] == list(reversed(slide_ids))

    # Translate deck
    tr_payload = AITranslatedDeckSchema(
        slides=[
            AITranslatedSlide(
                slide_id=slide_ids[0],
                badge_text="PRIVACY",
                headline="Truly Private Messaging",
                subheadline="Send encrypted messages with zero sign-up.",
            ),
            AITranslatedSlide(
                slide_id=slide_ids[1],
                badge_text="DARK UI",
                headline="Crafted For Focus",
                subheadline="Clean typography and effortless readability.",
            ),
        ],
        feature_graphic=AITranslatedFeatureGraphic(
            headline="Total Privacy",
            tagline="Encrypted messaging in your pocket.",
        ),
        aso_copy=AIASOCopyPlan(
            short_description="Anonymous encrypted messaging built for everyday privacy.",
            highlights=["End-to-end encrypted", "No phone number", "Clean UI"],
        ),
    )
    with patch("app.routers.decks.translate_deck_copy", new=AsyncMock(return_value=tr_payload)):
        tr_res = client.post(f"/api/decks/{deck_id}/translate", json={"target_language": "en"})
    assert tr_res.status_code == 201
    en_deck = tr_res.json()
    assert en_deck["language"] == "en"
    assert len(en_deck["slides"]) == 2


def test_auto_detect_preframed_transparent_screenshots_and_override(client: TestClient) -> None:
    import io

    from PIL import Image, ImageDraw

    def make_preframed_png() -> bytes:
        im = Image.new("RGBA", (108, 192), (0, 0, 0, 0))
        ImageDraw.Draw(im).rounded_rectangle([(8, 8), (100, 184)], radius=18, fill=(24, 24, 27, 255))
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        return buf.getvalue()

    proj = client.post("/api/projects", json={"name": "PreFramedApp", "pitch": "Mockup"}).json()
    pid = proj["id"]
    client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("f1.png", make_preframed_png(), "image/png")),
            ("files", ("f2.png", make_preframed_png(), "image/png")),
        ],
    )

    with patch("app.routers.decks.analyze_project_for_deck", new=AsyncMock(return_value=_mock_blueprint())):
        resp = client.post(
            f"/api/projects/{pid}/analyze",
            json={"language": "id", "background_mode": "soft_mesh"},
        )
    assert resp.status_code == 200
    completed = [line for line in resp.text.splitlines() if line.startswith("data: ") and '"deck"' in line][0]
    deck_data = json.loads(completed.removeprefix("data: "))["deck"]
    assert deck_data["theme"]["device_frame"] == "none"

    # Explicit override should take precedence
    with patch("app.routers.decks.analyze_project_for_deck", new=AsyncMock(return_value=_mock_blueprint())):
        resp2 = client.post(
            f"/api/projects/{pid}/analyze",
            json={"language": "en", "background_mode": "soft_mesh", "device_frame_override": "clay_light"},
        )
    completed2 = [line for line in resp2.text.splitlines() if line.startswith("data: ") and '"deck"' in line][0]
    assert json.loads(completed2.removeprefix("data: "))["deck"]["theme"]["device_frame"] == "clay_light"
