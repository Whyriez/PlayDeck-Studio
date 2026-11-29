"""Safe asset streaming router (/api/assets/*) backed by S3 + local cache."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.services.storage import CONTENT_TYPES, StorageError, ensure_local_asset_file

router = APIRouter(prefix="/api/assets", tags=["assets"])


@router.get("/{asset_path:path}")
async def serve_asset(asset_path: str) -> FileResponse:
    try:
        target = await asyncio.to_thread(ensure_local_asset_file, asset_path)
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if not target.is_file():
        raise HTTPException(status_code=404, detail="Asset not found.")

    media_type = CONTENT_TYPES.get(target.suffix.lower(), "application/octet-stream")
    return FileResponse(
        path=target,
        media_type=media_type,
        headers={
            "Cache-Control": "public, max-age=31536000",
            "Cross-Origin-Resource-Policy": "cross-origin",
        },
    )
