"""Password hashing, bearer session management, and auth dependencies."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.project import Project
from app.models.user import User, UserSession
from app.schemas.auth import UserRead

PBKDF2_ITERATIONS = 310_000
PBKDF2_PREFIX = "pbkdf2_sha256"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_password(password: str) -> str:
    """Hash a plaintext password with PBKDF2-HMAC-SHA256 using random 16-byte salt."""
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dk_b64 = base64.b64encode(dk).decode("ascii")
    return f"{PBKDF2_PREFIX}${PBKDF2_ITERATIONS}${salt_b64}${dk_b64}"


def verify_password(password: str, encoded: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash in constant time."""
    try:
        algo, iter_str, salt_b64, dk_b64 = encoded.split("$", 3)
        if algo != PBKDF2_PREFIX:
            return False
        iterations = int(iter_str)
        salt = base64.b64decode(salt_b64.encode("ascii"))
        expected = base64.b64decode(dk_b64.encode("ascii"))
    except Exception:
        return False

    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(actual, expected)


def hash_session_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("authorization", "").strip()
    if not auth_header:
        return None
    parts = auth_header.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def serialize_user(user: User) -> UserRead:
    return UserRead(id=user.id, username=user.username, created_at=_as_utc(user.created_at))


async def count_users(db: AsyncSession) -> int:
    return int((await db.execute(select(func.count(User.id)))).scalar_one() or 0)


async def create_user_session(db: AsyncSession, user_id: str, days: int = 30) -> str:
    """Create a persistent SQLite session and return the raw bearer token."""
    raw_token = secrets.token_urlsafe(32)
    session_row = UserSession(
        user_id=user_id,
        token_hash=hash_session_token(raw_token),
        expires_at=utc_now() + timedelta(days=days),
    )
    db.add(session_row)
    return raw_token


async def revoke_user_sessions(
    db: AsyncSession, user_id: str, keep_token_hash: str | None = None
) -> None:
    stmt = delete(UserSession).where(UserSession.user_id == user_id)
    if keep_token_hash:
        stmt = stmt.where(UserSession.token_hash != keep_token_hash)
    await db.execute(stmt)


async def claim_unowned_projects(db: AsyncSession, user_id: str) -> int:
    """Assign existing unowned projects (`owner_id IS NULL`) to the specified user."""
    result = await db.execute(
        update(Project).where(Project.owner_id.is_(None)).values(owner_id=user_id)
    )
    return int(result.rowcount or 0)


async def get_optional_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> User | None:
    raw_token = extract_bearer_token(request)
    if not raw_token:
        return None
    token_digest = hash_session_token(raw_token)
    session_row = (
        await db.execute(select(UserSession).where(UserSession.token_hash == token_digest))
    ).scalar_one_or_none()
    if session_row is None:
        return None
    if _as_utc(session_row.expires_at) <= utc_now():
        await db.delete(session_row)
        await db.commit()
        return None
    return await db.get(User, session_row.user_id)


async def require_current_user(
    user: User | None = Depends(get_optional_current_user),
) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user
