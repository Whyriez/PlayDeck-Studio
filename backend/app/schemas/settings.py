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


class ProvidersResponse(BaseModel):
    gemini: ProviderStatus
    cloudflare: ProviderStatus
    pollinations: ProviderStatus


class ProvidersUpdateRequest(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model: Optional[str] = None
    clear_gemini_db_keys: bool = False
    cloudflare_account_id: Optional[str] = None
    cloudflare_api_token: Optional[str] = None
    cloudflare_image_model: Optional[str] = None
    pollinations_api_key: Optional[str] = None
    pollinations_model: Optional[str] = None


class ProviderTestRequest(BaseModel):
    provider: Literal["gemini", "cloudflare", "pollinations"]


class ProviderTestResponse(BaseModel):
    ok: bool
    provider: str
    latency_ms: int
    message: str


class HealthResponse(BaseModel):
    status: str
    db: str
    version: str
