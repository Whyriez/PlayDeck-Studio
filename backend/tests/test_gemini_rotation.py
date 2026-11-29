"""Tests for multi-key Gemini parsing, round-robin rotation, failover cooldown, and masked status."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.schemas.ai import AIASOCopyPlan
from app.services.gemini_service import GeminiServiceError, _call_gemini_structured, key_rotator
from app.services.settings_service import parse_api_keys


def test_parse_api_keys_handles_commas_newlines_and_deduplication() -> None:
    raw = ' AIzaKeyOne, "AIzaKeyTwo"\nAIzaKeyThree; AIzaKeyOne\r\n  '
    assert parse_api_keys(raw) == ["AIzaKeyOne", "AIzaKeyTwo", "AIzaKeyThree"]


def test_providers_endpoint_exposes_masked_multi_keys_and_reset(client: TestClient) -> None:
    upd = client.put(
        "/api/settings/providers",
        json={
            "gemini_api_key": "AIzaKeyAlpha111, AIzaKeyBeta222\nAIzaKeyGamma333",
            "gemini_model": "gemini-2.5-flash",
        },
    )
    assert upd.status_code == 200
    gem = upd.json()["gemini"]
    assert gem["configured"] is True
    assert gem["source"] == "db"
    assert gem["key_count"] == 3
    assert gem["masked_hint"] == "3 keys rotating"
    assert gem["masked_keys"] == ["AIza...111", "AIza...222", "AIza...333"]
    assert "AIzaKeyAlpha111" not in str(upd.json())

    # Clear DB override
    reset = client.put("/api/settings/providers", json={"clear_gemini_db_keys": True})
    assert reset.status_code == 200
    assert reset.json()["gemini"]["configured"] is False


@pytest.mark.asyncio
async def test_round_robin_and_429_failover_rotation() -> None:
    key_rotator.reset()
    used_keys: list[str] = []

    class FakeModels:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

        async def generate_content(self, **_kwargs: object) -> SimpleNamespace:
            used_keys.append(self.api_key)
            if self.api_key == "key-A":
                raise RuntimeError("429 RESOURCE_EXHAUSTED: quota exceeded")
            return SimpleNamespace(
                text='{"short_description":"Fast encrypted chat.","highlights":["Private","Fast","Clean"]}'
            )

    seen_api_versions: list[str | None] = []

    class FakeClient:
        def __init__(self, api_key: str, http_options: object = None, **_kwargs: object) -> None:
            seen_api_versions.append(getattr(http_options, "api_version", None))
            self.aio = SimpleNamespace(models=FakeModels(api_key))

    keys = ["key-A", "key-B", "key-C"]
    with patch("app.services.gemini_service.genai.Client", FakeClient):
        # Call 1 starts at key-A -> fails with 429 -> immediately fails over to key-B
        out1 = await _call_gemini_structured(
            api_keys=keys,
            model_name="gemini-2.5-flash",
            system_instruction="test",
            contents=["hi"],
            response_schema=AIASOCopyPlan,
        )
        assert "Fast encrypted chat" in out1

        # Call 2 starts at key-B -> succeeds immediately
        await _call_gemini_structured(
            api_keys=keys,
            model_name="gemini-2.5-flash",
            system_instruction="test",
            contents=["hi"],
            response_schema=AIASOCopyPlan,
        )

        # Call 3 starts at key-C -> succeeds immediately (key-A is on cooldown)
        await _call_gemini_structured(
            api_keys=keys,
            model_name="gemini-2.5-flash",
            system_instruction="test",
            contents=["hi"],
            response_schema=AIASOCopyPlan,
        )

    assert used_keys == ["key-A", "key-B", "key-B", "key-C"]
    assert all(v == "v1beta" for v in seen_api_versions)


@pytest.mark.asyncio
async def test_non_key_400_fails_fast_while_invalid_key_rotates() -> None:
    key_rotator.reset()
    attempts: list[str] = []

    class BadPayloadModels:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

        async def generate_content(self, **_kwargs: object) -> SimpleNamespace:
            attempts.append(self.api_key)
            raise RuntimeError("400 INVALID_ARGUMENT: Unsupported schema field")

    class BadPayloadClient:
        def __init__(self, api_key: str, **_kwargs: object) -> None:
            self.aio = SimpleNamespace(models=BadPayloadModels(api_key))

    with patch("app.services.gemini_service.genai.Client", BadPayloadClient):
        with pytest.raises(GeminiServiceError, match="400"):
            await _call_gemini_structured(
                api_keys=["key-1", "key-2", "key-3"],
                model_name="gemini-2.5-flash",
                system_instruction="test",
                contents=["hi"],
                response_schema=AIASOCopyPlan,
            )

    assert attempts == ["key-1"]

    # Genuine API_KEY_INVALID still rotates to key-2
    key_rotator.reset()
    key_attempts: list[str] = []

    class InvalidKeyModels:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

        async def generate_content(self, **_kwargs: object) -> SimpleNamespace:
            key_attempts.append(self.api_key)
            if self.api_key == "bad-key":
                raise RuntimeError("400 API_KEY_INVALID: API key not valid")
            return SimpleNamespace(
                text='{"short_description":"Fast encrypted chat.","highlights":["Private","Fast","Clean"]}'
            )

    class InvalidKeyClient:
        def __init__(self, api_key: str, **_kwargs: object) -> None:
            self.aio = SimpleNamespace(models=InvalidKeyModels(api_key))

    with patch("app.services.gemini_service.genai.Client", InvalidKeyClient):
        out = await _call_gemini_structured(
            api_keys=["bad-key", "good-key"],
            model_name="gemini-2.5-flash",
            system_instruction="test",
            contents=["hi"],
            response_schema=AIASOCopyPlan,
        )
    assert "Fast encrypted chat" in out
    assert key_attempts == ["bad-key", "good-key"]
