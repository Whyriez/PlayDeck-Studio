"""AI Backdrop generator with Cloudflare Workers AI primary, Pollinations fallback, and safe prompt wrapper."""

from __future__ import annotations

import base64
import logging
import random
from dataclasses import dataclass
from typing import Literal
from urllib.parse import quote
from uuid import uuid4

import httpx

from app.services.settings_service import EffectiveProviderConfig
from app.services.storage import save_generated_image_bytes

logger = logging.getLogger(__name__)


@dataclass
class BackdropGenerationResult:
    asset_id: str
    provider: Literal["cloudflare_flux", "pollinations"]
    prompt: str
    file_path: str
    width: int
    height: int


def build_safe_backdrop_prompt(raw_prompt: str, bg_hex: str, accent_hex: str) -> str:
    return (
        f"{raw_prompt.strip()}, dominant color palette inspired by {bg_hex} and subtle {accent_hex} accent, "
        "minimalist high-craft graphic design background, smooth negative space in upper third for typography, "
        "clean studio lighting, subtle fine grain, ultra crisp, "
        "strictly NO text, NO typography, NO letters, NO smartphones, NO UI elements, NO icons, NO watermarks"
    )


def _snap_to_64(value: int, minimum: int = 256, maximum: int = 1536) -> int:
    clamped = max(minimum, min(value, maximum))
    return max(minimum, int(round(clamped / 64.0) * 64))


async def _generate_cloudflare_flux(
    *,
    account_id: str,
    api_token: str,
    model: str,
    prompt: str,
    width: int,
    height: int,
) -> bytes:
    url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}"
    payload = {
        "prompt": prompt,
        "steps": 4,
        "width": _snap_to_64(width),
        "height": _snap_to_64(height),
    }
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            url,
            headers={
                "Authorization": f"Bearer {api_token}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
    if resp.status_code != 200:
        raise RuntimeError(f"Cloudflare Workers AI HTTP {resp.status_code}: {resp.text[:240]}")

    content_type = resp.headers.get("content-type", "")
    if content_type.startswith("image/"):
        return resp.content

    data = resp.json()
    b64_img = data.get("result", {}).get("image")
    if not b64_img:
        raise RuntimeError("Cloudflare Workers AI response missing result.image")
    return base64.b64decode(b64_img)


async def _generate_pollinations(
    *,
    api_key: str,
    model: str,
    prompt: str,
    width: int,
    height: int,
) -> bytes:
    seed = random.randint(1, 9999999)
    encoded_prompt = quote(prompt, safe="")
    url = (
        f"https://gen.pollinations.ai/image/{encoded_prompt}"
        f"?model={quote(model, safe='')}&width={width}&height={height}&nologo=true&seed={seed}"
    )
    headers: dict[str, str] = {}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    async with httpx.AsyncClient(timeout=35.0, follow_redirects=True) as client:
        resp = await client.get(url, headers=headers)

    if resp.status_code != 200:
        raise RuntimeError(f"Pollinations HTTP {resp.status_code}: {resp.text[:200]}")

    content_type = resp.headers.get("content-type", "").lower()
    if not content_type.startswith("image/"):
        raise RuntimeError(f"Pollinations returned non-image content-type: {content_type}")
    return resp.content


async def generate_backdrop_asset(
    *,
    cfg: EffectiveProviderConfig,
    project_id: str,
    raw_prompt: str,
    bg_hex: str,
    accent_hex: str,
    provider: Literal["auto", "cloudflare", "pollinations"] = "auto",
    width: int = 768,
    height: int = 1344,
) -> tuple[BackdropGenerationResult | None, str | None]:
    """Attempt AI backdrop generation with automatic fallback.

    Returns (result, warning_message). Never raises on provider outage when provider == 'auto'
    so callers can gracefully degrade to procedural CSS meshes.
    """
    wrapped = build_safe_backdrop_prompt(raw_prompt, bg_hex, accent_hex)
    errors: list[str] = []

    try_cf = provider in ("auto", "cloudflare") and bool(
        cfg.cloudflare_account_id and cfg.cloudflare_api_token
    )
    if provider == "cloudflare" and not try_cf:
        return None, "Cloudflare Workers AI credentials are not configured."

    if try_cf:
        try:
            raw_bytes = await _generate_cloudflare_flux(
                account_id=cfg.cloudflare_account_id,
                api_token=cfg.cloudflare_api_token,
                model=cfg.cloudflare_image_model,
                prompt=wrapped,
                width=width,
                height=height,
            )
            asset_id = str(uuid4())
            rel_path, saved_w, saved_h = save_generated_image_bytes(
                raw_bytes, project_id, asset_id, subfolder="backgrounds"
            )
            return (
                BackdropGenerationResult(
                    asset_id=asset_id,
                    provider="cloudflare_flux",
                    prompt=raw_prompt,
                    file_path=rel_path,
                    width=saved_w,
                    height=saved_h,
                ),
                None,
            )
        except Exception as exc:
            logger.warning("Cloudflare backdrop generation failed: %s", exc)
            errors.append(f"Cloudflare: {exc}")
            if provider == "cloudflare":
                return None, errors[-1]

    if provider in ("auto", "pollinations"):
        try:
            raw_bytes = await _generate_pollinations(
                api_key=cfg.pollinations_api_key,
                model=cfg.pollinations_model,
                prompt=wrapped,
                width=_snap_to_64(width),
                height=_snap_to_64(height),
            )
            asset_id = str(uuid4())
            rel_path, saved_w, saved_h = save_generated_image_bytes(
                raw_bytes, project_id, asset_id, subfolder="backgrounds"
            )
            return (
                BackdropGenerationResult(
                    asset_id=asset_id,
                    provider="pollinations",
                    prompt=raw_prompt,
                    file_path=rel_path,
                    width=saved_w,
                    height=saved_h,
                ),
                None,
            )
        except Exception as exc:
            logger.warning("Pollinations backdrop generation failed: %s", exc)
            errors.append(f"Pollinations: {exc}")

    return None, "; ".join(errors) or "No AI backdrop provider available; fell back to CSS Mesh."
