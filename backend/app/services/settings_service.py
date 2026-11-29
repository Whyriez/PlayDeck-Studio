"""Effective provider credential resolution (SQLite override > .env) and connection testing."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Literal

import httpx
from google import genai
from google.genai import types
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.settings import AppSetting
from app.schemas.settings import (
    ProvidersResponse,
    ProviderStatus,
    ProvidersUpdateRequest,
    ProviderTestResponse,
)

SETTING_KEYS = {
    "gemini_api_key",
    "gemini_model",
    "cloudflare_account_id",
    "cloudflare_api_token",
    "cloudflare_image_model",
    "pollinations_api_key",
    "pollinations_model",
}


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
    pollinations_api_key: str
    pollinations_model: str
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
    return {row.key: row.value for row in rows}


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
    poll_key, poll_src = resolve("pollinations_api_key", env.pollinations_api_key)
    poll_model, _ = resolve("pollinations_model", env.pollinations_model)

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
        pollinations_api_key=poll_key,
        pollinations_model=poll_model or "flux",
        sources={
            "gemini": gemini_src,
            "cloudflare": cf_src,
            "pollinations": poll_src,
        },
    )


async def get_masked_providers_status(db: AsyncSession) -> ProvidersResponse:
    cfg = await get_effective_provider_config(db)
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
        pollinations=ProviderStatus(
            configured=True,  # Works anonymously too; key is optional
            source=cfg.sources["pollinations"],
            masked_hint=mask_secret(cfg.pollinations_api_key) if cfg.pollinations_api_key else "Anonymous",
            model=cfg.pollinations_model,
            key_count=1 if cfg.pollinations_api_key else 0,
            masked_keys=[mask_secret(cfg.pollinations_api_key)] if cfg.pollinations_api_key else [],
        ),
    )


async def update_provider_settings(db: AsyncSession, payload: ProvidersUpdateRequest) -> ProvidersResponse:
    if payload.clear_gemini_db_keys:
        existing_gemini = await db.get(AppSetting, "gemini_api_key")
        if existing_gemini is not None:
            await db.delete(existing_gemini)

    updates = payload.model_dump(exclude_none=True)
    for key, val in updates.items():
        if key not in SETTING_KEYS or not isinstance(val, str):
            continue
        cleaned = val.strip()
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
    provider: Literal["gemini", "cloudflare", "pollinations"],
) -> ProviderTestResponse:
    cfg = await get_effective_provider_config(db)
    started = time.perf_counter()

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

    if provider == "cloudflare":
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

    # Pollinations check
    try:
        headers = {}
        if cfg.pollinations_api_key:
            headers["Authorization"] = f"Bearer {cfg.pollinations_api_key}"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get("https://gen.pollinations.ai/models", headers=headers)
        latency = int((time.perf_counter() - started) * 1000)
        if resp.status_code < 400:
            return ProviderTestResponse(
                ok=True,
                provider="pollinations",
                latency_ms=latency,
                message="Pollinations.ai endpoint reachable.",
            )
        return ProviderTestResponse(
            ok=False,
            provider="pollinations",
            latency_ms=latency,
            message=f"Pollinations returned HTTP {resp.status_code}.",
        )
    except Exception as exc:
        latency = int((time.perf_counter() - started) * 1000)
        return ProviderTestResponse(
            ok=False,
            provider="pollinations",
            latency_ms=latency,
            message=f"Pollinations check failed: {exc}",
        )
