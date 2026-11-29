"""Authentication, first-time setup, and password update Pydantic schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator


def _validate_username(raw: str) -> str:
    cleaned = raw.strip().lower()
    if len(cleaned) < 3 or len(cleaned) > 64:
        raise ValueError("Username must be between 3 and 64 characters.")
    allowed = set("abcdefghijklmnopqrstuvwxyz0123456789_.-")
    if any(ch not in allowed for ch in cleaned):
        raise ValueError("Username may only contain letters, numbers, '.', '-', or '_'.")
    return cleaned


class UserRead(BaseModel):
    id: str
    username: str
    created_at: datetime


class AuthStatusResponse(BaseModel):
    setup_required: bool
    authenticated: bool
    user: Optional[UserRead] = None


class SetupRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, v: str) -> str:
        return _validate_username(v)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, v: str) -> str:
        return v.strip().lower()


class AuthTokenResponse(BaseModel):
    token: str
    user: UserRead


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class MessageResponse(BaseModel):
    ok: bool = True
    message: str
