"""Tests for remote-hosted static frontend connecting to local backend (CORS, PNA, CORP)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import make_png_bytes


REMOTE_ORIGIN = "https://shared-domain.example.com"


def test_cors_and_private_network_preflight_on_health(client: TestClient) -> None:
    preflight = client.options(
        "/api/health",
        headers={
            "Origin": REMOTE_ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Private-Network": "true",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "*"
    assert preflight.headers.get("access-control-allow-private-network") == "true"

    health = client.get("/api/health", headers={"Origin": REMOTE_ORIGIN})
    assert health.status_code == 200
    assert health.headers.get("access-control-allow-origin") == "*"
    body = health.json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"


def test_asset_endpoint_allows_cross_origin_canvas_export(client: TestClient) -> None:
    proj = client.post("/api/projects", json={"name": "Remote CORS App"}).json()
    proj_id = proj["id"]

    upload = client.post(
        f"/api/projects/{proj_id}/screenshots",
        files={"files": ("screen1.png", make_png_bytes(), "image/png")},
    )
    assert upload.status_code == 200
    shot = upload.json()["screenshots"][0]

    asset_resp = client.get(
        f"/api/assets/{shot['file_path']}",
        headers={"Origin": REMOTE_ORIGIN},
    )
    assert asset_resp.status_code == 200
    assert asset_resp.headers.get("access-control-allow-origin") == "*"
    assert asset_resp.headers.get("cross-origin-resource-policy") == "cross-origin"
