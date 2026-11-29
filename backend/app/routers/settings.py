"""Provider settings and connection test endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.settings import (
    ProvidersResponse,
    ProvidersUpdateRequest,
    ProviderTestRequest,
    ProviderTestResponse,
)
from app.services.settings_service import (
    get_masked_providers_status,
    test_provider_connection,
    update_provider_settings,
)

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("/providers", response_model=ProvidersResponse)
async def get_providers(db: AsyncSession = Depends(get_db)) -> ProvidersResponse:
    return await get_masked_providers_status(db)


@router.put("/providers", response_model=ProvidersResponse)
async def put_providers(
    payload: ProvidersUpdateRequest,
    db: AsyncSession = Depends(get_db),
) -> ProvidersResponse:
    return await update_provider_settings(db, payload)


@router.post("/providers/test", response_model=ProviderTestResponse)
async def post_test_provider(
    payload: ProviderTestRequest,
    db: AsyncSession = Depends(get_db),
) -> ProviderTestResponse:
    return await test_provider_connection(db, payload.provider)
