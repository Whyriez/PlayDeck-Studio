"""Provider settings and connection test endpoints."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.settings import (
    ProvidersResponse,
    ProvidersUpdateRequest,
    ProviderTestRequest,
    ProviderTestResponse,
    S3SyncResponse,
)
from app.services.settings_service import (
    get_masked_providers_status,
    test_provider_connection,
    update_provider_settings,
)
from app.services.storage import StorageError, sync_local_storage_to_s3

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


@router.post("/s3/sync", response_model=S3SyncResponse)
async def post_sync_s3_storage(db: AsyncSession = Depends(get_db)) -> S3SyncResponse:
    # Ensure DB cache is hydrated before synchronous storage sync
    await get_masked_providers_status(db)
    try:
        synced, total = await asyncio.to_thread(sync_local_storage_to_s3)
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return S3SyncResponse(
        synced_files=synced,
        total_local_files=total,
        message=f"Synced {synced}/{total} local storage file(s) to S3.",
    )
