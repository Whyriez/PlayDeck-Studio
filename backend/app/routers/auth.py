"""Authentication endpoints: setup status, initial admin creation, login, logout, password change."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User, UserSession
from app.schemas.auth import (
    AuthStatusResponse,
    AuthTokenResponse,
    ChangePasswordRequest,
    LoginRequest,
    MessageResponse,
    SetupRequest,
)
from app.services.auth_service import (
    claim_unowned_projects,
    count_users,
    create_user_session,
    extract_bearer_token,
    get_optional_current_user,
    hash_password,
    hash_session_token,
    require_current_user,
    revoke_user_sessions,
    serialize_user,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/status", response_model=AuthStatusResponse)
async def get_auth_status(
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> AuthStatusResponse:
    total_users = await count_users(db)
    return AuthStatusResponse(
        setup_required=(total_users == 0),
        authenticated=(current_user is not None),
        user=serialize_user(current_user) if current_user is not None else None,
    )


@router.post("/setup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def setup_initial_admin(
    payload: SetupRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTokenResponse:
    if await count_users(db) > 0:
        raise HTTPException(status_code=409, detail="Initial setup is already completed.")

    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()
    await claim_unowned_projects(db, user.id)
    token = await create_user_session(db, user.id)
    await db.commit()
    await db.refresh(user)
    return AuthTokenResponse(token=token, user=serialize_user(user))


@router.post("/login", response_model=AuthTokenResponse)
async def login_user(
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTokenResponse:
    user = (
        await db.execute(select(User).where(User.username == payload.username))
    ).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    await claim_unowned_projects(db, user.id)
    token = await create_user_session(db, user.id)
    await db.commit()
    return AuthTokenResponse(token=token, user=serialize_user(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> None:
    raw_token = extract_bearer_token(request)
    if raw_token:
        digest = hash_session_token(raw_token)
        await db.execute(delete(UserSession).where(UserSession.token_hash == digest))
        await db.commit()


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_current_user),
) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    current_user.password_hash = hash_password(payload.new_password)
    raw_token = extract_bearer_token(request)
    keep_hash = hash_session_token(raw_token) if raw_token else None
    await revoke_user_sessions(db, current_user.id, keep_token_hash=keep_hash)
    await db.commit()
    return MessageResponse(ok=True, message="Password updated successfully.")
