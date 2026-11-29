"""Tests for Qinpanel / S3-compatible path-style object storage, cache hydration, test probe, and sync."""

from __future__ import annotations

import shutil
from html import escape
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.services.s3_client import set_s3_mock_transport
from app.services.storage import downscale_for_vision, extract_dominant_palette
from tests.conftest import make_png_bytes


class InMemoryS3Mock:
    """Minimal path-style S3 mock handling PutObject, GetObject, DeleteObject, and ListObjectsV2."""

    def __init__(self, expected_host: str = "storage-qin.limapp.my.id", expected_bucket: str = "media") -> None:
        self.expected_host = expected_host
        self.expected_bucket = expected_bucket
        self.objects: dict[str, bytes] = {}
        self.requests: list[tuple[str, str, dict[str, str]]] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        split = urlsplit(str(request.url))
        headers_lower = {k.lower(): v for k, v in request.headers.items()}
        self.requests.append((request.method, str(request.url), headers_lower))

        assert split.netloc == self.expected_host
        assert headers_lower.get("authorization", "").startswith("AWS4-HMAC-SHA256 ")
        assert "x-amz-date" in headers_lower
        assert "x-amz-content-sha256" in headers_lower

        raw_path = split.path.lstrip("/")
        bucket_prefix = f"{self.expected_bucket}/"
        if raw_path == self.expected_bucket:
            key = ""
        elif raw_path.startswith(bucket_prefix):
            key = raw_path[len(bucket_prefix) :]
        else:
            return httpx.Response(404, text="<Error><Code>NoSuchBucket</Code></Error>")

        if request.method == "GET" and not key:
            qs = parse_qs(split.query)
            if qs.get("list-type") == ["2"]:
                prefix = qs.get("prefix", [""])[0]
                matched = sorted(k for k in self.objects if k.startswith(prefix))
                contents = "".join(f"<Contents><Key>{escape(k)}</Key></Contents>" for k in matched)
                xml = (
                    '<?xml version="1.0" encoding="UTF-8"?>'
                    '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
                    f"<Name>{escape(self.expected_bucket)}</Name>"
                    f"<Prefix>{escape(prefix)}</Prefix>"
                    "<IsTruncated>false</IsTruncated>"
                    f"{contents}"
                    "</ListBucketResult>"
                )
                return httpx.Response(200, text=xml, headers={"content-type": "application/xml"})

        if request.method == "PUT" and key:
            self.objects[key] = request.content
            return httpx.Response(200)

        if request.method == "GET" and key:
            if key not in self.objects:
                return httpx.Response(404, text="<Error><Code>NoSuchKey</Code></Error>")
            return httpx.Response(200, content=self.objects[key], headers={"content-type": "image/png"})

        if request.method == "DELETE" and key:
            self.objects.pop(key, None)
            return httpx.Response(204)

        return httpx.Response(400, text="<Error><Code>InvalidRequest</Code></Error>")


@pytest.fixture()
def s3_env(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> InMemoryS3Mock:
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "AKIAQINPANELTEST")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "secret123456789")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    monkeypatch.setenv("AWS_BUCKET", "media")
    monkeypatch.setenv("AWS_ENDPOINT", "https://storage-qin.limapp.my.id")
    monkeypatch.setenv("AWS_USE_PATH_STYLE_ENDPOINT", "true")
    monkeypatch.setenv("AWS_KEY_PREFIX", "playdeck.limapp.my.id")
    get_settings.cache_clear()

    mock = InMemoryS3Mock()
    set_s3_mock_transport(httpx.MockTransport(mock.handler))
    try:
        yield mock
    finally:
        set_s3_mock_transport(None)
        get_settings.cache_clear()


def test_s3_sigv4_path_style_upload_and_cache_miss_asset_streaming(
    client: TestClient, s3_env: InMemoryS3Mock
) -> None:
    proj = client.post("/api/projects", json={"name": "Qinpanel Storage App"}).json()
    proj_id = proj["id"]

    png_bytes = make_png_bytes(width=180, height=320, color=(37, 99, 235))
    upload_resp = client.post(
        f"/api/projects/{proj_id}/screenshots",
        files={"files": ("home.png", png_bytes, "image/png")},
    )
    assert upload_resp.status_code == 200
    shot = upload_resp.json()["screenshots"][0]
    rel_path = shot["file_path"]

    expected_key = f"playdeck.limapp.my.id/{rel_path}"
    assert expected_key in s3_env.objects
    assert s3_env.objects[expected_key] == png_bytes

    put_requests = [r for r in s3_env.requests if r[0] == "PUT"]
    assert any(
        url == f"https://storage-qin.limapp.my.id/media/{expected_key}"
        for _method, url, _headers in put_requests
    )

    # Clear local storage cache to simulate fresh machine / cold local disk
    cfg = get_settings()
    shutil.rmtree(cfg.storage_root)
    assert not (cfg.storage_root / rel_path).exists()

    # Streaming, palette extraction, and Vision downscaling must transparently rehydrate from S3
    asset_resp = client.get(f"/api/assets/{rel_path}")
    assert asset_resp.status_code == 200
    assert asset_resp.content == png_bytes
    assert (cfg.storage_root / rel_path).is_file()

    palette = extract_dominant_palette([rel_path])
    assert len(palette) >= 1
    vision_jpeg = downscale_for_vision(rel_path)
    assert len(vision_jpeg) > 0


def test_s3_duplicate_delete_test_and_sync(
    client: TestClient, s3_env: InMemoryS3Mock
) -> None:
    # 1. Test provider S3 probe Put/Get/Delete
    test_resp = client.post("/api/settings/providers/test", json={"provider": "s3"})
    assert test_resp.status_code == 200
    test_body = test_resp.json()
    assert test_body["ok"] is True
    assert "s3://media/playdeck.limapp.my.id/" in test_body["message"]
    assert "playdeck.limapp.my.id/.playdeck-healthcheck" not in s3_env.objects

    # 2. Upload, duplicate, and verify both objects exist in S3
    proj = client.post("/api/projects", json={"name": "Sync App"}).json()
    proj_id = proj["id"]
    png_bytes = make_png_bytes(width=120, height=220)
    shot = client.post(
        f"/api/projects/{proj_id}/screenshots",
        files={"files": ("one.png", png_bytes, "image/png")},
    ).json()["screenshots"][0]
    src_key = f"playdeck.limapp.my.id/{shot['file_path']}"
    assert src_key in s3_env.objects

    dup = client.post(f"/api/projects/{proj_id}/duplicate")
    assert dup.status_code == 201
    dup_id = dup.json()["id"]
    dup_shot = dup.json()["screenshots"][0]
    dup_key = f"playdeck.limapp.my.id/{dup_shot['file_path']}"
    assert dup_key in s3_env.objects
    assert s3_env.objects[dup_key] == png_bytes

    # 3. Simulate pre-existing local-only file not yet in S3 and run /api/settings/s3/sync
    s3_env.objects.pop(src_key)
    sync_resp = client.post("/api/settings/s3/sync")
    assert sync_resp.status_code == 200
    sync_body = sync_resp.json()
    assert sync_body["synced_files"] == 2
    assert sync_body["total_local_files"] == 2
    assert s3_env.objects[src_key] == png_bytes

    # 4. Delete original project and ensure S3 prefix cleanup removes src_key but keeps dup_key
    del_resp = client.delete(f"/api/projects/{proj_id}")
    assert del_resp.status_code == 204
    assert src_key not in s3_env.objects
    assert dup_key in s3_env.objects
    assert dup_id != proj_id
