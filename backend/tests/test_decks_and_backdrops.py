"""Tests for SSE /analyze pipeline, deck translate, and Cloudflare->Aurora Glow fallback."""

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
            new=AsyncMock(return_value=(None, "Cloudflare daily neuron quota exhausted")),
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
    # Gracefully fell back to aurora_waves when AI backdrop provider was unavailable
    assert deck_data["theme"]["background_mode"] == "aurora_waves"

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


def test_deck_auto_name_rename_delete_and_legacy_sqlite_migration(
    client: TestClient, tmp_path
) -> None:
    import sqlite3

    from app.database import _ensure_sqlite_columns

    # Verify idempotent SQLite migration adds `name` column to legacy `decks` table
    legacy_db = tmp_path / "legacy.db"
    conn = sqlite3.connect(legacy_db)
    try:
        conn.execute(
            "CREATE TABLE decks (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36) NOT NULL, language VARCHAR(16) NOT NULL)"
        )
        conn.execute("INSERT INTO decks (id, project_id, language) VALUES ('d1', 'p1', 'id')")
        conn.commit()
    finally:
        conn.close()

    from sqlalchemy import create_engine

    sync_eng = create_engine(f"sqlite:///{legacy_db.as_posix()}")
    with sync_eng.begin() as sconn:
        _ensure_sqlite_columns(sconn)
        _ensure_sqlite_columns(sconn)  # safe on repeat call
        cols = {row[1] for row in sconn.exec_driver_sql("PRAGMA table_info(decks)").fetchall()}
        assert "name" in cols
    sync_eng.dispose()

    # Verify sequential auto-naming, rename via PATCH, and delete while preserving screenshots
    proj = client.post("/api/projects", json={"name": "DeckMgmtApp", "pitch": "Deck test"}).json()
    pid = proj["id"]
    client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("s1.png", make_png_bytes(), "image/png")),
            ("files", ("s2.png", make_png_bytes(), "image/png")),
        ],
    )

    with patch("app.routers.decks.analyze_project_for_deck", new=AsyncMock(return_value=_mock_blueprint())):
        r1 = client.post(f"/api/projects/{pid}/analyze", json={"language": "id", "background_mode": "soft_mesh"})
        r2 = client.post(f"/api/projects/{pid}/analyze", json={"language": "id", "background_mode": "soft_mesh"})

    d1 = json.loads([l for l in r1.text.splitlines() if l.startswith("data: ") and '"deck"' in l][0].removeprefix("data: "))["deck"]
    d2 = json.loads([l for l in r2.text.splitlines() if l.startswith("data: ") and '"deck"' in l][0].removeprefix("data: "))["deck"]
    assert d1["name"] == "Deck 1 · ID"
    assert d2["name"] == "Deck 2 · ID"

    patched = client.patch(f"/api/decks/{d2['id']}", json={"name": "Play Store Dark"})
    assert patched.status_code == 200
    assert patched.json()["name"] == "Play Store Dark"

    deleted = client.delete(f"/api/decks/{d1['id']}")
    assert deleted.status_code == 204

    detail = client.get(f"/api/projects/{pid}").json()
    assert len(detail["decks"]) == 1
    assert detail["decks"][0]["id"] == d2["id"]
    assert detail["decks"][0]["name"] == "Play Store Dark"
    assert len(detail["screenshots"]) == 2


def test_smart_frame_fit_edge_profiler_and_ios_frame(client: TestClient) -> None:
    import io

    from PIL import Image, ImageDraw

    from app.schemas.ai import AIScreenBarDetection

    def make_android_raw_png() -> bytes:
        # 360x800 portrait screenshot:
        # Top 4% (y=0..31): dark status bar (#1E1B4B) with tiny white clock/battery marks
        # Action bar (y=32..110): crisp white (#FFFFFF)
        # Body (y=111..763): light slate (#F8FAFC)
        # Bottom 4.5% (y=764..799): solid black Android nav bar (#000000)
        im = Image.new("RGB", (360, 800), (248, 250, 252))
        draw = ImageDraw.Draw(im)
        draw.rectangle([(0, 0), (359, 31)], fill=(30, 27, 75))
        draw.rectangle([(60, 12), (96, 18)], fill=(255, 255, 255))
        draw.rectangle([(270, 12), (305, 18)], fill=(255, 255, 255))
        draw.rectangle([(0, 32), (359, 110)], fill=(255, 255, 255))
        draw.rectangle([(0, 764), (359, 799)], fill=(0, 0, 0))
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        return buf.getvalue()

    def make_same_color_edge_to_edge_android_png() -> bytes:
        # 360x800 portrait screenshot with same-color white status bar + white Action Bar:
        # Clock sits at x=5..12% and battery sits at x=88..95% (rows y=10..22)
        im = Image.new("RGB", (360, 800), (255, 255, 255))
        draw = ImageDraw.Draw(im)
        draw.rectangle([(18, 10), (44, 22)], fill=(15, 23, 42))
        draw.rectangle([(316, 10), (344, 22)], fill=(15, 23, 42))
        draw.rectangle([(0, 110), (359, 760)], fill=(248, 250, 252))
        buf = io.BytesIO()
        im.save(buf, format="PNG")
        return buf.getvalue()

    proj = client.post("/api/projects", json={"name": "AndroidToiOS", "pitch": "Smart Frame Test"}).json()
    pid = proj["id"]
    up = client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("android.png", make_android_raw_png(), "image/png")),
            ("files", ("android_white_edge.png", make_same_color_edge_to_edge_android_png(), "image/png")),
        ],
    )
    assert up.status_code == 200
    shots = up.json()["screenshots"]
    profile = shots[0]["edge_profile"]
    edge_profile_2 = shots[1]["edge_profile"]
    assert profile["is_preframed"] is False
    assert profile["top_status_crop_pct"] >= 3.0
    assert profile["bottom_nav_crop_pct"] >= 3.0
    # Same-color edge-to-edge Android clock/battery (far left & far right) must also be detected!
    assert edge_profile_2["top_status_crop_pct"] >= 2.8
    # Seam color must sample the white Action Bar right below the cropped status bar
    assert profile["top_bg_hex"] == "#FFFFFF"

    # Analyze with explicit ios_titanium frame + blueprint OS bar & Action Bar detection
    mock_bp = _mock_blueprint()
    mock_bp.screen_bars = [
        AIScreenBarDetection(
            screenshot_index=0,
            has_top_status_bar=True,
            top_crop_pct=4.0,
            has_bottom_nav_bar=True,
            bottom_crop_pct=4.5,
            action_bar_crop_pct=10.8,
            action_bar_title="Secrely",
            action_bar_has_back=True,
        )
    ]
    with patch("app.routers.decks.analyze_project_for_deck", new=AsyncMock(return_value=mock_bp)):
        res = client.post(
            f"/api/projects/{pid}/analyze",
            json={
                "language": "id",
                "background_mode": "soft_mesh",
                "device_frame_override": "ios_titanium",
                "smart_frame_fit": True,
            },
        )
    assert res.status_code == 200
    completed = [l for l in res.text.splitlines() if l.startswith("data: ") and '"deck"' in l][0]
    deck_data = json.loads(completed.removeprefix("data: "))["deck"]
    assert deck_data["theme"]["device_frame"] == "ios_titanium"
    assert deck_data["theme"]["smart_frame_fit"] is True

    proj_after = client.get(f"/api/projects/{pid}").json()
    first_edge = proj_after["screenshots"][0]["edge_profile"]
    assert first_edge["action_bar_crop_pct"] == 10.8
    assert first_edge["action_bar_title"] == "Secrely"
    assert first_edge["action_bar_has_back"] is True

    # Verify /smart-frame-fit endpoint calibrates & persists profiles cleanly
    cal_res = client.post(f"/api/projects/{pid}/smart-frame-fit")
    assert cal_res.status_code == 200
    calibrated = cal_res.json()
    assert len(calibrated) == 2
    assert calibrated[0]["edge_profile"]["top_bg_hex"] == "#FFFFFF"


def test_multi_resolution_and_aspect_ratio_presets(client: TestClient) -> None:
    from app.schemas.deck import resolve_backdrop_dimensions

    assert resolve_backdrop_dimensions("phone_1080x1920") == (768, 1344)
    assert resolve_backdrop_dimensions("social_1080x1350") == (896, 1152)
    assert resolve_backdrop_dimensions("social_1080x1440") == (896, 1152)
    assert resolve_backdrop_dimensions("social_1080x1080") == (1024, 1024)
    assert resolve_backdrop_dimensions("landscape_1440x1080") == (1152, 896)
    assert resolve_backdrop_dimensions("landscape_1920x1080") == (1344, 768)
    assert resolve_backdrop_dimensions("tablet_1920x1200") == (1344, 768)

    proj = client.post("/api/projects", json={"name": "MultiRatio", "pitch": "IG + Landscape"}).json()
    pid = proj["id"]
    client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("screen1.png", make_png_bytes(108, 234), "image/png")),
            ("files", ("screen2.png", make_png_bytes(108, 234), "image/png")),
        ],
    )

    with patch("app.routers.decks.analyze_project_for_deck", new=AsyncMock(return_value=_mock_blueprint())):
        res = client.post(
            f"/api/projects/{pid}/analyze",
            json={
                "language": "id",
                "canvas_preset": "social_1080x1350",
                "background_mode": "soft_mesh",
            },
        )
    assert res.status_code == 200
    completed = [l for l in res.text.splitlines() if l.startswith("data: ") and '"deck"' in l][0]
    deck_data = json.loads(completed.removeprefix("data: "))["deck"]
    assert deck_data["canvas_preset"] == "social_1080x1350"
    assert deck_data["feature_graphic"]["enabled"] is False

    for next_preset in ("social_1080x1080", "social_1080x1440", "landscape_1440x1080", "landscape_1920x1080"):
        patched = client.patch(f"/api/decks/{deck_data['id']}", json={"canvas_preset": next_preset})
        assert patched.status_code == 200
        assert patched.json()["canvas_preset"] == next_preset


def test_sse_analyze_with_selected_screenshot_subset_and_name(client: TestClient) -> None:
    proj = client.post("/api/projects", json={"name": "IGSeries", "pitch": "Multi-part feed"}).json()
    pid = proj["id"]
    up = client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("s1.png", make_png_bytes(108, 192, (10, 10, 10)), "image/png")),
            ("files", ("s2.png", make_png_bytes(108, 192, (20, 20, 20)), "image/png")),
            ("files", ("s3.png", make_png_bytes(108, 192, (30, 30, 30)), "image/png")),
            ("files", ("s4.png", make_png_bytes(108, 192, (40, 40, 40)), "image/png")),
        ],
    )
    assert up.status_code == 200
    uploaded_shots = up.json()["screenshots"]
    assert len(uploaded_shots) == 4
    s2_id = uploaded_shots[1]["id"]
    s4_id = uploaded_shots[3]["id"]

    # Empty list and unknown ID should return HTTP 400
    empty_res = client.post(
        f"/api/projects/{pid}/analyze",
        json={"language": "id", "background_mode": "soft_mesh", "screenshot_ids": []},
    )
    assert empty_res.status_code == 400

    missing_res = client.post(
        f"/api/projects/{pid}/analyze",
        json={"language": "id", "background_mode": "soft_mesh", "screenshot_ids": ["missing-id"]},
    )
    assert missing_res.status_code == 400

    captured_shot_ids: list[str] = []

    async def fake_analyze(*args, **kwargs):
        captured_shot_ids.extend([s.id for s in kwargs["screenshots"]])
        return _mock_blueprint()

    with patch("app.routers.decks.analyze_project_for_deck", side_effect=fake_analyze):
        res = client.post(
            f"/api/projects/{pid}/analyze",
            json={
                "name": "IG Part 2",
                "screenshot_ids": [s2_id, s4_id],
                "language": "id",
                "canvas_preset": "social_1080x1350",
                "background_mode": "soft_mesh",
            },
        )
    assert res.status_code == 200
    assert captured_shot_ids == [s2_id, s4_id]

    completed = [l for l in res.text.splitlines() if l.startswith("data: ") and '"deck"' in l][0]
    deck_data = json.loads(completed.removeprefix("data: "))["deck"]
    assert deck_data["name"] == "IG Part 2"
    assert len(deck_data["slides"]) == 2
    assert deck_data["slides"][0]["screenshot_id"] == s2_id
    assert deck_data["slides"][1]["screenshot_id"] == s4_id
    assert deck_data["slides"][1]["secondary_screenshot_id"] == s2_id
    assert deck_data["feature_graphic"]["primary_screenshot_id"] == s2_id
    assert deck_data["feature_graphic"]["secondary_screenshot_id"] == s4_id

    # Verify canvas direct-manipulation transform fields persist via PATCH /api/slides/{id}
    first_slide = deck_data["slides"][0]
    updated_cfg = {
        **first_slide["config"],
        "device_offset_x": -48,
        "device_offset_y": 32,
        "device_rotation": -6.5,
        "device_scale": 1.35,
        "copy_offset_x": 16,
        "copy_offset_y": -20,
        "copy_width_pct": 85,
        "chip_transforms": {
            "chip_0": {"offset_x": 40, "offset_y": -15, "scale": 1.25},
        },
    }
    patch_res = client.patch(f"/api/slides/{first_slide['id']}", json={"config": updated_cfg})
    assert patch_res.status_code == 200
    saved_cfg = patch_res.json()["config"]
    assert saved_cfg["device_offset_x"] == -48
    assert saved_cfg["device_offset_y"] == 32
    assert saved_cfg["device_rotation"] == -6.5
    assert saved_cfg["device_scale"] == 1.35
    assert saved_cfg["copy_offset_x"] == 16
    assert saved_cfg["copy_offset_y"] == -20
    assert saved_cfg["copy_width_pct"] == 85
    assert saved_cfg["chip_transforms"]["chip_0"] == {"offset_x": 40, "offset_y": -15, "scale": 1.25}
