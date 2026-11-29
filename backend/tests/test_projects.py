"""API integration tests for health, project CRUD, upload, Redesign Replace, duplicate, and settings."""

from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import make_png_bytes


def test_health_and_provider_settings(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    providers = client.get("/api/settings/providers")
    assert providers.status_code == 200
    assert providers.json()["gemini"]["configured"] is False

    upd = client.put(
        "/api/settings/providers",
        json={"gemini_api_key": "AIzaTestSecret12345", "gemini_model": "gemini-2.5-flash"},
    )
    assert upd.status_code == 200
    body = upd.json()
    assert body["gemini"]["configured"] is True
    assert body["gemini"]["source"] == "db"
    assert body["gemini"]["masked_hint"] == "AIza...345"
    assert "AIzaTestSecret12345" not in str(body)


def test_project_lifecycle_upload_replace_and_duplicate(client: TestClient) -> None:
    create_res = client.post(
        "/api/projects",
        json={"name": "Secrely Messenger", "pitch": "Encrypted chat", "category": "Communication"},
    )
    assert create_res.status_code == 201
    project = create_res.json()
    pid = project["id"]
    assert project["slug"] == "secrely-messenger"

    png1 = make_png_bytes(108, 192, (15, 23, 42))
    png2 = make_png_bytes(108, 192, (16, 185, 129))
    upload_res = client.post(
        f"/api/projects/{pid}/screenshots",
        files=[
            ("files", ("home.png", png1, "image/png")),
            ("files", ("chat.png", png2, "image/png")),
        ],
        data={"hints": ["Home screen", "Chat screen"]},
    )
    assert upload_res.status_code == 200
    up_body = upload_res.json()
    assert len(up_body["screenshots"]) == 2
    assert len(up_body["extracted_palette"]) >= 1
    shot_id = up_body["screenshots"][0]["id"]
    file_path = up_body["screenshots"][0]["file_path"]

    # Stream asset via /api/assets
    asset_res = client.get(f"/api/assets/{file_path}")
    assert asset_res.status_code == 200
    assert asset_res.headers["content-type"] == "image/png"

    # Redesign Refresh Mode: replace file in-place -> version bumps from 1 to 2
    png_new = make_png_bytes(144, 256, (245, 158, 11))
    rep_res = client.put(
        f"/api/projects/{pid}/screenshots/{shot_id}/replace",
        files={"file": ("home_v2.png", png_new, "image/png")},
    )
    assert rep_res.status_code == 200
    replaced = rep_res.json()["screenshots"][0]
    assert replaced["version"] == 2
    assert replaced["width"] == 144
    assert replaced["height"] == 256

    # Duplicate project
    dup_res = client.post(f"/api/projects/{pid}/duplicate")
    assert dup_res.status_code == 201
    dup_proj = dup_res.json()
    assert dup_proj["id"] != pid
    assert len(dup_proj["screenshots"]) == 2
    assert dup_proj["screenshots"][0]["id"] != shot_id

    # Delete project
    del_res = client.delete(f"/api/projects/{pid}")
    assert del_res.status_code == 204
    assert client.get(f"/api/projects/{pid}").status_code == 404


def test_long_pitch_over_1000_chars_is_accepted(client: TestClient) -> None:
    long_pitch = "Fitur lengkap aplikasi produktivitas modern. " * 120  # ~5400 chars
    create_res = client.post(
        "/api/projects",
        json={"name": "LongDescApp", "pitch": long_pitch},
    )
    assert create_res.status_code == 201
    pid = create_res.json()["id"]
    assert len(create_res.json()["pitch"]) > 5000

    patch_res = client.patch(f"/api/projects/{pid}", json={"pitch": long_pitch + " v2"})
    assert patch_res.status_code == 200
    assert patch_res.json()["pitch"].endswith("v2")
