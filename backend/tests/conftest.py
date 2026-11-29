"""Pytest fixtures providing an isolated temporary data directory and FastAPI TestClient."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image


def make_png_bytes(width: int = 108, height: int = 192, color: tuple[int, int, int] = (16, 185, 129)) -> bytes:
    img = Image.new("RGB", (width, height), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def unauth_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("STORAGE_MODE", "auto")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "")
    monkeypatch.setenv("AWS_BUCKET", "")
    monkeypatch.setenv("AWS_ENDPOINT", "")
    monkeypatch.setenv("AWS_KEY_PREFIX", "")

    from app import config, database

    config.get_settings.cache_clear()
    cfg = config.get_settings()

    # Rebind database engine to temp directory for test isolation
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

    test_engine = create_async_engine(cfg.resolved_database_url, echo=False, future=True)
    database._configure_sqlite_foreign_keys(test_engine)
    database.engine = test_engine
    database.AsyncSessionLocal = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    from app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client

    config.get_settings.cache_clear()


@pytest.fixture()
def client(unauth_client: TestClient) -> TestClient:
    resp = unauth_client.post(
        "/api/auth/setup",
        json={"username": "testadmin", "password": "testpass1234"},
    )
    assert resp.status_code == 201
    token = resp.json()["token"]
    unauth_client.headers["Authorization"] = f"Bearer {token}"
    return unauth_client
