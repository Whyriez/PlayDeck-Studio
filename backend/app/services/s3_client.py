"""Pure-Python S3-compatible client with AWS Signature V4 (Path-Style & Virtual-Hosted)."""

from __future__ import annotations

import hashlib
import hmac
import logging
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import quote, urlsplit

import httpx

logger = logging.getLogger(__name__)


class StorageError(Exception):
    """Domain exception for file validation or storage issues."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def is_placeholder_secret(value: str | None) -> bool:
    """Return True if a credential value is empty or an unfilled template placeholder."""
    cleaned = (value or "").strip()
    if not cleaned:
        return True
    if cleaned.startswith("<") and cleaned.endswith(">"):
        return True
    lowered = cleaned.lower()
    return lowered in {"your-access-key", "your-secret-key", "access-key-id", "secret-access-key", "changeme"}


@dataclass(frozen=True)
class S3Config:
    access_key_id: str
    secret_access_key: str
    region: str
    bucket: str
    endpoint: str
    use_path_style: bool = True
    key_prefix: str = ""

    @property
    def is_configured(self) -> bool:
        return (
            bool(self.endpoint.strip())
            and bool(self.bucket.strip())
            and not is_placeholder_secret(self.access_key_id)
            and not is_placeholder_secret(self.secret_access_key)
        )

    def object_key(self, relative_path: str) -> str:
        prefix = self.key_prefix.strip().strip("/").replace("\\", "/")
        rel = relative_path.strip().strip("/").replace("\\", "/")
        if prefix and rel:
            return f"{prefix}/{rel}"
        return prefix or rel


_custom_transport: httpx.BaseTransport | None = None


def set_s3_mock_transport(transport: httpx.BaseTransport | None) -> None:
    """Test hook to inject an httpx.BaseTransport mock for S3 requests."""
    global _custom_transport
    _custom_transport = transport


def _encode_uri_path(raw_path: str) -> str:
    if not raw_path or raw_path == "/":
        return "/"
    segments = [quote(seg, safe="-_.~") for seg in raw_path.split("/") if seg != ""]
    return "/" + "/".join(segments)


def _hmac_sha256(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _signing_key(secret_key: str, date_stamp: str, region: str, service: str = "s3") -> bytes:
    k_date = _hmac_sha256(f"AWS4{secret_key}".encode("utf-8"), date_stamp)
    k_region = _hmac_sha256(k_date, region)
    k_service = _hmac_sha256(k_region, service)
    return _hmac_sha256(k_service, "aws4_request")


def _parse_s3_error(resp: httpx.Response) -> str:
    text = (resp.text or "").strip()
    if not text:
        return f"HTTP {resp.status_code}"
    try:
        root = ET.fromstring(text)
        code = ""
        message = ""
        for elem in root.iter():
            tag = elem.tag.split("}")[-1]
            if tag == "Code" and elem.text:
                code = elem.text.strip()
            elif tag == "Message" and elem.text:
                message = elem.text.strip()
        if code or message:
            return f"{code}: {message}".strip(": ")
    except ET.ParseError:
        pass
    return text[:240]


class S3Client:
    """Minimal synchronous S3 client supporting Put/Get/Delete/ListObjectsV2 via SigV4."""

    def __init__(self, cfg: S3Config, transport: httpx.BaseTransport | None = None) -> None:
        self.cfg = cfg
        self._transport = transport if transport is not None else _custom_transport

    def _build_url_and_host(self, full_key: str) -> tuple[str, str, str]:
        endpoint = self.cfg.endpoint.strip().rstrip("/")
        split = urlsplit(endpoint)
        scheme = split.scheme or "https"
        base_path = split.path.rstrip("/")
        clean_bucket = self.cfg.bucket.strip().strip("/")
        clean_key = full_key.strip().lstrip("/")

        if self.cfg.use_path_style:
            host = split.netloc
            if clean_key:
                raw_path = f"{base_path}/{clean_bucket}/{clean_key}"
            else:
                raw_path = f"{base_path}/{clean_bucket}"
        else:
            host = f"{clean_bucket}.{split.netloc}"
            if clean_key:
                raw_path = f"{base_path}/{clean_key}"
            else:
                raw_path = base_path or "/"

        canonical_uri = _encode_uri_path(raw_path)
        return scheme, host, canonical_uri

    def _request(
        self,
        method: str,
        full_key: str,
        *,
        params: dict[str, str] | None = None,
        body: bytes = b"",
        content_type: str | None = None,
    ) -> httpx.Response:
        if not self.cfg.is_configured:
            raise StorageError("S3_NOT_CONFIGURED", "S3 storage credentials are not configured.", status_code=500)

        scheme, host, canonical_uri = self._build_url_and_host(full_key)
        query_items = sorted(
            (quote(str(k), safe="-_.~"), quote(str(v), safe="-_.~"))
            for k, v in (params or {}).items()
        )
        canonical_query = "&".join(f"{k}={v}" for k, v in query_items)

        now = datetime.now(timezone.utc)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = amz_date[:8]
        payload_hash = hashlib.sha256(body).hexdigest()

        canonical_headers = (
            f"host:{host}\n"
            f"x-amz-content-sha256:{payload_hash}\n"
            f"x-amz-date:{amz_date}\n"
        )
        signed_headers = "host;x-amz-content-sha256;x-amz-date"
        canonical_request = "\n".join(
            [
                method.upper(),
                canonical_uri,
                canonical_query,
                canonical_headers,
                signed_headers,
                payload_hash,
            ]
        )

        region = self.cfg.region.strip() or "us-east-1"
        credential_scope = f"{date_stamp}/{region}/s3/aws4_request"
        string_to_sign = "\n".join(
            [
                "AWS4-HMAC-SHA256",
                amz_date,
                credential_scope,
                hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
            ]
        )
        key = _signing_key(self.cfg.secret_access_key.strip(), date_stamp, region, "s3")
        signature = hmac.new(key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

        authorization = (
            f"AWS4-HMAC-SHA256 Credential={self.cfg.access_key_id.strip()}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        )

        headers: dict[str, str] = {
            "Host": host,
            "x-amz-date": amz_date,
            "x-amz-content-sha256": payload_hash,
            "Authorization": authorization,
        }
        if content_type:
            headers["Content-Type"] = content_type

        url = f"{scheme}://{host}{canonical_uri}"
        if canonical_query:
            url = f"{url}?{canonical_query}"

        client_kwargs: dict[str, object] = {"timeout": 30.0}
        if self._transport is not None:
            client_kwargs["transport"] = self._transport

        try:
            with httpx.Client(**client_kwargs) as client:  # type: ignore[arg-type]
                return client.request(
                    method=method.upper(),
                    url=url,
                    headers=headers,
                    content=body if body else None,
                )
        except httpx.HTTPError as exc:
            raise StorageError(
                "S3_NETWORK_ERROR",
                f"Failed to reach S3 endpoint {self.cfg.endpoint}: {exc}",
                status_code=502,
            ) from exc

    def put_object(
        self,
        relative_path: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> str:
        full_key = self.cfg.object_key(relative_path)
        resp = self._request("PUT", full_key, body=data, content_type=content_type)
        if resp.status_code not in (200, 201, 204):
            raise StorageError(
                "S3_UPLOAD_FAILED",
                f"S3 upload failed ({resp.status_code}): {_parse_s3_error(resp)}",
                status_code=502,
            )
        return full_key

    def get_object(self, relative_path: str) -> bytes | None:
        primary_key = self.cfg.object_key(relative_path)
        resp = self._request("GET", primary_key)
        if resp.status_code == 200:
            return resp.content
        if resp.status_code == 404:
            # Backward-compatible check without prefix if object was uploaded unprefixed
            unprefixed = relative_path.strip().lstrip("/").replace("\\", "/")
            if unprefixed and unprefixed != primary_key:
                fallback = self._request("GET", unprefixed)
                if fallback.status_code == 200:
                    return fallback.content
                if fallback.status_code != 404:
                    raise StorageError(
                        "S3_DOWNLOAD_FAILED",
                        f"S3 download failed ({fallback.status_code}): {_parse_s3_error(fallback)}",
                        status_code=502,
                    )
            return None
        raise StorageError(
            "S3_DOWNLOAD_FAILED",
            f"S3 download failed ({resp.status_code}): {_parse_s3_error(resp)}",
            status_code=502,
        )

    def delete_raw_key(self, full_key: str) -> None:
        resp = self._request("DELETE", full_key)
        if resp.status_code not in (200, 202, 204, 404):
            raise StorageError(
                "S3_DELETE_FAILED",
                f"S3 delete failed ({resp.status_code}): {_parse_s3_error(resp)}",
                status_code=502,
            )

    def delete_object(self, relative_path: str) -> None:
        full_key = self.cfg.object_key(relative_path)
        try:
            self.delete_raw_key(full_key)
        except StorageError as exc:
            logger.warning("S3 delete failed for %s: %s", full_key, exc.message)

    def list_raw_keys(self, full_prefix: str) -> list[str]:
        keys: list[str] = []
        continuation_token: str | None = None

        while True:
            params: dict[str, str] = {"list-type": "2", "prefix": full_prefix}
            if continuation_token:
                params["continuation-token"] = continuation_token

            resp = self._request("GET", "", params=params)
            if resp.status_code != 200:
                raise StorageError(
                    "S3_LIST_FAILED",
                    f"S3 list objects failed ({resp.status_code}): {_parse_s3_error(resp)}",
                    status_code=502,
                )

            try:
                root = ET.fromstring(resp.text)
            except ET.ParseError as exc:
                raise StorageError(
                    "S3_LIST_PARSE_FAILED",
                    f"Invalid XML returned from S3 list objects: {exc}",
                    status_code=502,
                ) from exc

            is_truncated = False
            next_token: str | None = None

            for elem in root.iter():
                tag = elem.tag.split("}")[-1]
                if tag == "Key" and elem.text:
                    keys.append(elem.text)
                elif tag == "IsTruncated" and elem.text:
                    is_truncated = elem.text.strip().lower() == "true"
                elif tag == "NextContinuationToken" and elem.text:
                    next_token = elem.text.strip()

            if not is_truncated or not next_token:
                break
            continuation_token = next_token

        return keys

    def delete_prefix(self, relative_prefix: str) -> int:
        full_prefix = self.cfg.object_key(relative_prefix).rstrip("/") + "/"
        deleted = 0
        try:
            keys = self.list_raw_keys(full_prefix)
            for key in keys:
                self.delete_raw_key(key)
                deleted += 1
        except StorageError as exc:
            logger.warning("S3 prefix delete failed for %s: %s", full_prefix, exc.message)
        return deleted

    def probe_read_write_delete(self) -> str:
        probe_rel = ".playdeck-healthcheck"
        payload = b"playdeck-s3-probe"
        self.put_object(probe_rel, payload, content_type="text/plain")
        fetched = self.get_object(probe_rel)
        if fetched != payload:
            raise StorageError(
                "S3_PROBE_MISMATCH",
                "Uploaded probe object could not be read back with matching contents.",
                status_code=502,
            )
        self.delete_raw_key(self.cfg.object_key(probe_rel))
        scope = self.cfg.key_prefix.strip().strip("/")
        target = f"s3://{self.cfg.bucket.strip()}/{scope + '/' if scope else ''}"
        return f"Connected to {target} via {self.cfg.endpoint.strip()} (Put/Get/Delete verified)."


def get_s3_client(cfg: S3Config) -> S3Client:
    return S3Client(cfg=cfg, transport=_custom_transport)
