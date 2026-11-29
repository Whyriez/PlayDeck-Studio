"""Tests for first-time setup auth, password reset (UI API & CLI), and Local vs S3 storage switching."""

from __future__ import annotations

import asyncio
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient

from app.cli import create_or_update_admin, reset_user_password
from app.config import get_settings
from app.services.s3_client import set_s3_mock_transport
from tests.conftest import make_png_bytes
from tests.test_s3_storage import InMemoryS3Mock


def test_first_time_setup_auth_flow_and_claim_legacy_projects(unauth_client: TestClient) -> None:
    # Fresh instance requires setup and blocks protected endpoints
    status_resp = unauth_client.get("/api/auth/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["setup_required"] is True
    assert status_resp.json()["authenticated"] is False

    assert unauth_client.get("/api/projects").status_code == 401

    # Simulate an existing legacy project (owner_id IS NULL) in SQLite before first login
    db_path = get_settings().db_path
    with sqlite3.connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO projects (id, name, slug, pitch, category, extracted_palette_json, created_at, updated_at)
            VALUES ('legacy-proj-1', 'Legacy App', 'legacy-app', 'Old pitch', 'Utilities', '[]', datetime('now'), datetime('now'))
            """
        )
        conn.commit()

    # Complete first-time owner setup
    setup_resp = unauth_client.post(
        "/api/auth/setup",
        json={"username": "admin", "password": "initialpassword"},
    )
    assert setup_resp.status_code == 201
    token = setup_resp.json()["token"]
    assert setup_resp.json()["user"]["username"] == "admin"

    # Second setup attempt is blocked
    second_setup = unauth_client.post(
        "/api/auth/setup",
        json={"username": "other", "password": "otherpassword"},
    )
    assert second_setup.status_code == 409

    # Authenticated user sees the claimed legacy project
    headers = {"Authorization": f"Bearer {token}"}
    projs = unauth_client.get("/api/projects", headers=headers)
    assert projs.status_code == 200
    assert [p["id"] for p in projs.json()] == ["legacy-proj-1"]

    # Change password from in-app API
    bad_change = unauth_client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "wrong", "new_password": "newpassword123"},
    )
    assert bad_change.status_code == 400

    ok_change = unauth_client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "initialpassword", "new_password": "newpassword123"},
    )
    assert ok_change.status_code == 200

    # Logout invalidates active token
    assert unauth_client.post("/api/auth/logout", headers=headers).status_code == 204
    assert unauth_client.get("/api/projects", headers=headers).status_code == 401

    # Login succeeds with the new password
    login_resp = unauth_client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "newpassword123"},
    )
    assert login_resp.status_code == 200
    new_token = login_resp.json()["token"]
    assert new_token != token


def test_cli_reset_password_updates_credentials_and_revokes_sessions(unauth_client: TestClient) -> None:
    setup_resp = unauth_client.post(
        "/api/auth/setup",
        json={"username": "admin", "password": "oldpassword123"},
    )
    assert setup_resp.status_code == 201
    old_token = setup_resp.json()["token"]
    assert unauth_client.get("/api/projects", headers={"Authorization": f"Bearer {old_token}"}).status_code == 200

    # Run CLI password reset helper against the isolated test DB
    asyncio.run(reset_user_password("admin", "cli_reset_999"))

    # Old session token must be revoked immediately
    assert unauth_client.get("/api/projects", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401

    # Old password fails, CLI password succeeds
    assert unauth_client.post("/api/auth/login", json={"username": "admin", "password": "oldpassword123"}).status_code == 401
    ok_login = unauth_client.post("/api/auth/login", json={"username": "admin", "password": "cli_reset_999"})
    assert ok_login.status_code == 200

    # create_or_update_admin with claim_existing=True preserves access cleanly
    user, _claimed = asyncio.run(create_or_update_admin("admin", "finalpass123", claim_existing=True))
    assert user.username == "admin"
    assert unauth_client.post("/api/auth/login", json={"username": "admin", "password": "finalpass123"}).status_code == 200


def test_flexible_local_vs_s3_storage_mode_switching(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "AKIAFLEXTEST")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "secret123456789")
    monkeypatch.setenv("AWS_BUCKET", "media")
    monkeypatch.setenv("AWS_ENDPOINT", "https://storage-qin.limapp.my.id")
    monkeypatch.setenv("AWS_KEY_PREFIX", "playdeck.limapp.my.id")
    get_settings.cache_clear()

    s3_mock = InMemoryS3Mock()
    set_s3_mock_transport(httpx.MockTransport(s3_mock.handler))
    try:
        # Force local storage mode via Settings UI API even when AWS env vars exist
        upd = client.put("/api/settings/providers", json={"storage_mode": "local"})
        assert upd.status_code == 200
        assert upd.json()["s3"]["mode"] == "local"

        proj = client.post("/api/projects", json={"name": "Local First App", "pitch": "Zero S3", "category": "Tools"}).json()
        up = client.post(
            f"/api/projects/{proj['id']}/screenshots",
            files={"files": ("local.png", make_png_bytes(120, 240), "image/png")},
        )
        assert up.status_code == 200
        # Zero requests sent to S3 while storage_mode="local"
        assert len(s3_mock.objects) == 0
        assert len(s3_mock.requests) == 0

        # Asset still serves directly from local disk
        rel_path = up.json()["screenshots"][0]["file_path"]
        assert client.get(f"/api/assets/{rel_path}").status_code == 200

        # Now switch to S3 mode and upload another screenshot -> goes to S3
        upd_s3 = client.put("/api/settings/providers", json={"storage_mode": "s3"})
        assert upd_s3.status_code == 200
        assert upd_s3.json()["s3"]["mode"] == "s3"

        up2 = client.post(
            f"/api/projects/{proj['id']}/screenshots",
            files={"files": ("cloud.png", make_png_bytes(120, 240), "image/png")},
        )
        assert up2.status_code == 200
        rel_path_2 = up2.json()["screenshots"][0]["file_path"]
        assert f"playdeck.limapp.my.id/{rel_path_2}" in s3_mock.objects
    finally:
        set_s3_mock_transport(None)
