"""Provider settings and health schemas."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class ProviderStatus(BaseModel):
    configured: bool
    source: Literal["db", "env", "none"]
    masked_hint: str = ""
    model: str = ""
    key_count: int = 0
    masked_keys: list[str] = Field(default_factory=list)


class S3StorageStatus(BaseModel):
    mode: Literal["local", "s3"] = "local"
    configured: bool
    source: Literal["db", "env", "none"]
    masked_access_key: str = ""
    endpoint: str = ""
    bucket: str = ""
    region: str = "us-east-1"
    use_path_style: bool = True
    key_prefix: str = ""


class ProvidersResponse(BaseModel):
    gemini: ProviderStatus
    cloudflare: ProviderStatus
    s3: S3StorageStatus


class ProvidersUpdateRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    clear_gemini_db_keys: bool = False
    cloudflare_account_id: Optional[str] = None
    cloudflare_api_token: Optional[str] = None
    cloudflare_image_model: Optional[str] = None
    storage_mode: Optional[Literal["local", "s3", "auto"]] = None
    aws_access_key_id: Optional[str] = None
    aws_secret_access_key: Optional[str] = None
    aws_default_region: Optional[str] = None
    aws_bucket: Optional[str] = None
    aws_endpoint: Optional[str] = None
    aws_use_path_style_endpoint: Optional[bool] = None
    aws_key_prefix: Optional[str] = None
    clear_s3_db_keys: bool = False


class ProviderTestRequest(BaseModel):
    provider: Literal["gemini", "cloudflare", "s3"]


class ProviderTestResponse(BaseModel):
    ok: bool
    provider: str
    latency_ms: int
    message: str


class S3SyncResponse(BaseModel):
    synced_files: int
    total_local_files: int
    message: str


class HealthResponse(BaseModel):
    status: str
    db: str
    version: str
