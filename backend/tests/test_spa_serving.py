"""Verify FastAPI native SPA static serving when frontend/dist exists."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient


def test_spa_index_and_api_404_guard(client: TestClient) -> None:
    from app.config import get_settings

    dist_dir = get_settings().resolved_frontend_dist_dir
    if not (dist_dir / "index.html").is_file():
        return

    home = client.get("/")
    assert home.status_code == 200
    assert "PlayDeck Studio" in home.text

    nested = client.get("/projects/123/studio")
    assert nested.status_code == 200
    assert "PlayDeck Studio" in nested.text

    missing_api = client.get("/api/nonexistent-endpoint")
    assert missing_api.status_code == 404
    assert missing_api.json()["error"]["code"] == "HTTP_404"
