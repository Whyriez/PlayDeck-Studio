"""Effective provider credential resolution (SQLite override > .env) and connection testing."""

from __future__ import annotations

import asyncio
import re
import time
from dataclasses import dataclass
from typing import Literal

import httpx
from google import genai
from google.genai import types
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings, register_cache_clear_hook
from app.models.settings import AppSetting
from app.schemas.settings import (
    ProvidersResponse,
    ProviderStatus,
    ProvidersUpdateRequest,
    ProviderTestResponse,
    S3StorageStatus,
)
from app.services.s3_client import S3Config, StorageError, get_s3_client, is_placeholder_secret

SETTING_KEYS = {
    "gemini_api_key",
    "gemini_model",
    "cloudflare_account_id",
    "cloudflare_api_token",
    "cloudflare_image_model",
    "storage_mode",
    "aws_access_key_id",
    "aws_secret_access_key",
    "aws_default_region",
    "aws_bucket",
    "aws_endpoint",
    "aws_use_path_style_endpoint",
    "aws_key_prefix",
}

_db_settings_cache: dict[str, str] = {}


def clear_runtime_settings_cache() -> None:
    _db_settings_cache.clear()


register_cache_clear_hook(clear_runtime_settings_cache)


def parse_api_keys(raw: str | None) -> list[str]:
    """Parse single or comma/newline/semicolon-separated API keys, deduplicated in order."""
    if not raw:
        return []
    seen: set[str] = set()
    result: list[str] = []
    for token in re.split(r"[,;\r\n]+", raw):
        cleaned = token.strip().strip('"').strip("'").strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            result.append(cleaned)
    return result


@dataclass
class EffectiveProviderConfig:
    gemini_api_key: str
    gemini_api_keys: list[str]
    gemini_model: str
    cloudflare_account_id: str
    cloudflare_api_token: str
    cloudflare_image_model: str
    sources: dict[str, Literal["db", "env", "none"]]


def mask_secret(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        return ""
    if len(cleaned) <= 8:
        return "*" * len(cleaned)
    return f"{cleaned[:4]}...{cleaned[-3:]}"


async def _load_db_settings(db: AsyncSession) -> dict[str, str]:
    rows = (await db.execute(select(AppSetting))).scalars().all()
    data = {row.key: row.value for row in rows}
    _db_settings_cache.clear()
    _db_settings_cache.update(data)
    return data


async def warm_db_settings_cache(db: AsyncSession) -> None:
    await _load_db_settings(db)


def get_effective_s3_config() -> tuple[S3Config, Literal["db", "env", "none"]]:
    """Synchronously resolve effective S3 configuration (DB override > .env)."""
    env = get_settings()
    db_map = _db_settings_cache

    def pick_str(key: str, env_val: str) -> tuple[str, bool]:
        db_val = db_map.get(key, "").strip()
        if db_val:
            return db_val, True
        return (env_val or "").strip(), False

    access_key, ak_db = pick_str("aws_access_key_id", env.aws_access_key_id)
    secret_key, sk_db = pick_str("aws_secret_access_key", env.aws_secret_access_key)
    region, reg_db = pick_str("aws_default_region", env.aws_default_region)
    bucket, bkt_db = pick_str("aws_bucket", env.aws_bucket)
    endpoint, ep_db = pick_str("aws_endpoint", env.aws_endpoint)
    prefix, pfx_db = pick_str("aws_key_prefix", env.aws_key_prefix)

    raw_path_style = db_map.get("aws_use_path_style_endpoint", "").strip().lower()
    if raw_path_style in {"true", "1", "yes"}:
        use_path_style = True
        ps_db = True
    elif raw_path_style in {"false", "0", "no"}:
        use_path_style = False
        ps_db = True
    else:
        use_path_style = bool(env.aws_use_path_style_endpoint)
        ps_db = False

    cfg = S3Config(
        access_key_id=access_key,
        secret_access_key=secret_key,
        region=region or "us-east-1",
        bucket=bucket,
        endpoint=endpoint,
        use_path_style=use_path_style,
        key_prefix=prefix,
    )

    if not cfg.is_configured:
        source: Literal["db", "env", "none"] = "none"
    elif any((ak_db, sk_db, reg_db, bkt_db, ep_db, pfx_db, ps_db)):
        source = "db"
    else:
        source = "env"

    return cfg, source


def get_effective_storage_mode() -> Literal["local", "s3"]:
    """Resolve active storage backend ('local' or 's3'), honoring explicit DB/env override."""
    db_mode = _db_settings_cache.get("storage_mode", "").strip().lower()
    env_mode = (get_settings().storage_mode or "auto").strip().lower()
    raw_mode = db_mode or env_mode

    if raw_mode == "local":
        return "local"
    if raw_mode == "s3":
        return "s3"

    s3_cfg, _ = get_effective_s3_config()
    return "s3" if s3_cfg.is_configured else "local"


def is_s3_storage_enabled() -> tuple[bool, S3Config]:
    """Return whether S3 object storage should be used for runtime reads/writes."""
    s3_cfg, _ = get_effective_s3_config()
    mode = get_effective_storage_mode()
    return (mode == "s3" and s3_cfg.is_configured), s3_cfg


async def get_effective_provider_config(db: AsyncSession) -> EffectiveProviderConfig:
    env = get_settings()
    db_map = await _load_db_settings(db)

    def resolve(key: str, env_val: str) -> tuple[str, Literal["db", "env", "none"]]:
        db_val = db_map.get(key, "").strip()
        if db_val:
            return db_val, "db"
        env_clean = (env_val or "").strip()
        if env_clean:
            return env_clean, "env"
        return "", "none"

    db_gemini_raw = db_map.get("gemini_api_key", "").strip()
    if db_gemini_raw:
        gemini_keys = parse_api_keys(db_gemini_raw)
        gemini_src: Literal["db", "env", "none"] = "db" if gemini_keys else "none"
    else:
        combined_env = ",".join(part for part in [env.gemini_api_key, env.gemini_api_keys] if part)
        gemini_keys = parse_api_keys(combined_env)
        gemini_src = "env" if gemini_keys else "none"

    gemini_model, _ = resolve("gemini_model", env.gemini_model)
    cf_account, cf_acc_src = resolve("cloudflare_account_id", env.cloudflare_account_id)
    cf_token, cf_tok_src = resolve("cloudflare_api_token", env.cloudflare_api_token)
    cf_model, _ = resolve("cloudflare_image_model", env.cloudflare_image_model)

    cf_src: Literal["db", "env", "none"] = "none"
    if cf_account and cf_token:
        cf_src = "db" if ("db" in (cf_acc_src, cf_tok_src)) else "env"

    return EffectiveProviderConfig(
        gemini_api_key=gemini_keys[0] if gemini_keys else "",
        gemini_api_keys=gemini_keys,
        gemini_model=gemini_model or "gemini-2.5-flash",
        cloudflare_account_id=cf_account,
        cloudflare_api_token=cf_token,
        cloudflare_image_model=cf_model or "@cf/black-forest-labs/flux-1-schnell",
        sources={
            "gemini": gemini_src,
            "cloudflare": cf_src,
        },
    )


async def get_masked_providers_status(db: AsyncSession) -> ProvidersResponse:
    cfg = await get_effective_provider_config(db)
    s3_cfg, s3_source = get_effective_s3_config()
    masked_gemini = [mask_secret(k) for k in cfg.gemini_api_keys]
    gemini_hint = (
        f"{len(masked_gemini)} keys rotating"
        if len(masked_gemini) > 1
        else (masked_gemini[0] if masked_gemini else "")
    )
    return ProvidersResponse(
        gemini=ProviderStatus(
            configured=len(cfg.gemini_api_keys) > 0,
            source=cfg.sources["gemini"],
            masked_hint=gemini_hint,
            model=cfg.gemini_model,
            key_count=len(cfg.gemini_api_keys),
            masked_keys=masked_gemini,
        ),
        cloudflare=ProviderStatus(
            configured=bool(cfg.cloudflare_account_id and cfg.cloudflare_api_token),
            source=cfg.sources["cloudflare"],
            masked_hint=mask_secret(cfg.cloudflare_api_token),
            model=cfg.cloudflare_image_model,
            key_count=1 if (cfg.cloudflare_account_id and cfg.cloudflare_api_token) else 0,
            masked_keys=[mask_secret(cfg.cloudflare_api_token)]
            if (cfg.cloudflare_account_id and cfg.cloudflare_api_token)
            else [],
        ),
        s3=S3StorageStatus(
            mode=get_effective_storage_mode(),
            configured=s3_cfg.is_configured,
            source=s3_source,
            masked_access_key="" if is_placeholder_secret(s3_cfg.access_key_id) else mask_secret(s3_cfg.access_key_id),
            endpoint=s3_cfg.endpoint,
            bucket=s3_cfg.bucket,
            region=s3_cfg.region,
            use_path_style=s3_cfg.use_path_style,
            key_prefix=s3_cfg.key_prefix,
        ),
    )


async def update_provider_settings(db: AsyncSession, payload: ProvidersUpdateRequest) -> ProvidersResponse:
    if payload.clear_gemini_db_keys:
        existing_gemini = await db.get(AppSetting, "gemini_api_key")
        if existing_gemini is not None:
            await db.delete(existing_gemini)

    if payload.clear_s3_db_keys:
        for s3_key in (
            "storage_mode",
            "aws_access_key_id",
            "aws_secret_access_key",
            "aws_default_region",
            "aws_bucket",
            "aws_endpoint",
            "aws_use_path_style_endpoint",
            "aws_key_prefix",
        ):
            existing_s3 = await db.get(AppSetting, s3_key)
            if existing_s3 is not None:
                await db.delete(existing_s3)

    updates = payload.model_dump(exclude_none=True)
    for key, val in updates.items():
        if key not in SETTING_KEYS:
            continue
        if isinstance(val, bool):
            cleaned = "true" if val else "false"
        elif isinstance(val, str):
            cleaned = val.strip()
        else:
            continue
        if key == "gemini_api_key":
            parsed = parse_api_keys(cleaned)
            cleaned = ",".join(parsed)
        existing = await db.get(AppSetting, key)
        if cleaned == "":
            if existing is not None:
                await db.delete(existing)
        else:
            if existing is None:
                db.add(AppSetting(key=key, value=cleaned))
            else:
                existing.value = cleaned
    await db.commit()
    return await get_masked_providers_status(db)


async def test_provider_connection(
    db: AsyncSession,
    provider: Literal["gemini", "cloudflare", "s3"],
) -> ProviderTestResponse:
    cfg = await get_effective_provider_config(db)
    started = time.perf_counter()

    if provider == "s3":
        s3_cfg, _ = get_effective_s3_config()
        if not s3_cfg.is_configured:
            missing: list[str] = []
            if not s3_cfg.endpoint:
                missing.append("AWS_ENDPOINT")
            if not s3_cfg.bucket:
                missing.append("AWS_BUCKET")
            if is_placeholder_secret(s3_cfg.access_key_id):
                missing.append("AWS_ACCESS_KEY_ID")
            if is_placeholder_secret(s3_cfg.secret_access_key):
                missing.append("AWS_SECRET_ACCESS_KEY")
            return ProviderTestResponse(
                ok=False,
                provider="s3",
                latency_ms=0,
                message=f"S3 storage incomplete. Fill {', '.join(missing)} in .env or settings.",
            )
        try:
            msg = await asyncio.to_thread(get_s3_client(s3_cfg).probe_read_write_delete)
            latency = int((time.perf_counter() - started) * 1000)
            return ProviderTestResponse(ok=True, provider="s3", latency_ms=latency, message=msg)
        except StorageError as exc:
            latency = int((time.perf_counter() - started) * 1000)
            return ProviderTestResponse(ok=False, provider="s3", latency_ms=latency, message=exc.message)
        except Exception as exc:
            latency = int((time.perf_counter() - started) * 1000)
            return ProviderTestResponse(
                ok=False,
                provider="s3",
                latency_ms=latency,
                message=f"S3 test failed: {exc}",
            )

    if provider == "gemini":
        if not cfg.gemini_api_keys:
            return ProviderTestResponse(
                ok=False,
                provider="gemini",
                latency_ms=0,
                message="No Gemini API key configured.",
            )
        valid_count = 0
        failed_hints: list[str] = []
        last_err = ""
        for idx, key in enumerate(cfg.gemini_api_keys, start=1):
            try:
                client = genai.Client(
                    api_key=key,
                    http_options=types.HttpOptions(api_version="v1beta"),
                )
                await client.aio.models.get(model=cfg.gemini_model)
                valid_count += 1
            except Exception as exc:
                failed_hints.append(f"#{idx} ({mask_secret(key)})")
                last_err = str(exc)

        latency = int((time.perf_counter() - started) * 1000)
        total = len(cfg.gemini_api_keys)
        if valid_count == total:
            msg = (
                f"Connected to Gemini ({cfg.gemini_model}) — {total}/{total} keys valid."
                if total > 1
                else f"Connected to Gemini ({cfg.gemini_model})."
            )
            return ProviderTestResponse(ok=True, provider="gemini", latency_ms=latency, message=msg)
        if valid_count > 0:
            return ProviderTestResponse(
                ok=True,
                provider="gemini",
                latency_ms=latency,
                message=f"{valid_count}/{total} keys valid ({cfg.gemini_model}). Failed: {', '.join(failed_hints)}.",
            )
        return ProviderTestResponse(
            ok=False,
            provider="gemini",
            latency_ms=latency,
            message=f"All {total} Gemini key(s) failed: {last_err}",
        )

    if not cfg.cloudflare_account_id or not cfg.cloudflare_api_token:
        return ProviderTestResponse(
            ok=False,
            provider="cloudflare",
            latency_ms=0,
            message="Cloudflare Account ID and API Token are required.",
        )
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                f"https://api.cloudflare.com/client/v4/accounts/{cfg.cloudflare_account_id}/ai/models/search",
                headers={"Authorization": f"Bearer {cfg.cloudflare_api_token}"},
                params={"search": "flux"},
            )
        latency = int((time.perf_counter() - started) * 1000)
        if resp.status_code == 200:
            return ProviderTestResponse(
                ok=True,
                provider="cloudflare",
                latency_ms=latency,
                message="Cloudflare Workers AI credentials verified.",
            )
        return ProviderTestResponse(
            ok=False,
            provider="cloudflare",
            latency_ms=latency,
            message=f"Cloudflare returned HTTP {resp.status_code}.",
        )
    except Exception as exc:
        latency = int((time.perf_counter() - started) * 1000)
        return ProviderTestResponse(
            ok=False,
            provider="cloudflare",
            latency_ms=latency,
            message=f"Cloudflare check failed: {exc}",
        )
