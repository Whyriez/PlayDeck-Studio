"""Tests for per-language screenshot variants, batch localization, locale reset, and duplication."""

from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import make_png_bytes


def test_multilanguage_screenshot_localization_and_isolation(client: TestClient) -> None:
    proj_resp = client.post(
        "/api/projects",
        json={"name": "BilingualApp", "pitch": "Global finance companion", "category": "Finance"},
    )
    assert proj_resp.status_code == 201
    proj_id = proj_resp.json()["id"]

    # 1. Upload initial 2 screenshots tagged for English ('en')
    en_png_1 = make_png_bytes(108, 234, color=(15, 23, 42))
    en_png_2 = make_png_bytes(108, 234, color=(30, 41, 59))
    up_resp = client.post(
        f"/api/projects/{proj_id}/screenshots",
        data={"locale": "en"},
        files=[
            ("files", ("en_home.png", en_png_1, "image/png")),
            ("files", ("en_stats.png", en_png_2, "image/png")),
        ],
    )
    assert up_resp.status_code == 200
    shots = up_resp.json()["screenshots"]
    assert len(shots) == 2
    shot1_id = shots[0]["id"]
    shot2_id = shots[1]["id"]
    en_path_1 = shots[0]["file_path"]
    assert shots[0]["localized_files"]["en"]["file_path"] == en_path_1

    # 2. Batch upload Indonesian ('id') screenshots into slots #1..#2
    id_png_1 = make_png_bytes(120, 260, color=(220, 38, 38))
    id_png_2 = make_png_bytes(120, 260, color=(20, 20, 19))
    loc_resp = client.post(
        f"/api/projects/{proj_id}/screenshots/localize",
        data={"locale": "id"},
        files=[
            ("files", ("id_beranda.png", id_png_1, "image/png")),
            ("files", ("id_statistik.png", id_png_2, "image/png")),
        ],
    )
    assert loc_resp.status_code == 200
    localized_shots = loc_resp.json()["screenshots"]
    assert len(localized_shots) == 2

    # Verify EN stayed intact while ID got distinct files & dimensions
    assert localized_shots[0]["localized_files"]["en"]["file_path"] == en_path_1
    assert localized_shots[0]["localized_files"]["en"]["width"] == 108
    id_path_1 = localized_shots[0]["localized_files"]["id"]["file_path"]
    assert id_path_1 != en_path_1
    assert localized_shots[0]["localized_files"]["id"]["width"] == 120
    assert localized_shots[1]["localized_files"]["id"]["original_filename"] == "id_statistik.png"

    # Both EN and ID files stream cleanly
    assert client.get(f"/api/assets/{en_path_1}").status_code == 200
    assert client.get(f"/api/assets/{id_path_1}").status_code == 200

    # 3. Single-slot localized replacement (?locale=id) updates only ID on slot 1
    id_png_1_v2 = make_png_bytes(140, 280, color=(239, 68, 68))
    rep_resp = client.put(
        f"/api/projects/{proj_id}/screenshots/{shot1_id}/replace?locale=id",
        files={"file": ("id_beranda_v2.png", id_png_1_v2, "image/png")},
    )
    assert rep_resp.status_code == 200
    rep_shot = rep_resp.json()["screenshots"][0]
    assert rep_shot["localized_files"]["en"]["file_path"] == en_path_1
    assert rep_shot["localized_files"]["id"]["width"] == 140
    assert rep_shot["localized_files"]["id"]["file_path"] != id_path_1

    # 4. Resetting 'id' on slot 2 deletes only 'id' variant and preserves 'en'
    reset_resp = client.delete(f"/api/projects/{proj_id}/screenshots/{shot2_id}/locale/id")
    assert reset_resp.status_code == 200
    reset_data = reset_resp.json()
    assert "id" not in reset_data["localized_files"]
    assert "en" in reset_data["localized_files"]
    assert client.get(f"/api/assets/{reset_data['localized_files']['en']['file_path']}").status_code == 200

    # 5. Project duplication preserves localized variants
    dup_resp = client.post(f"/api/projects/{proj_id}/duplicate")
    assert dup_resp.status_code == 201
    dup_shots = dup_resp.json()["screenshots"]
    assert len(dup_shots) == 2
    assert "en" in dup_shots[0]["localized_files"]
    assert "id" in dup_shots[0]["localized_files"]
    assert dup_shots[0]["localized_files"]["id"]["file_path"] != rep_shot["localized_files"]["id"]["file_path"]
