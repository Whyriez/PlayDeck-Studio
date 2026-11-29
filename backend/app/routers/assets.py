"""Safe same-origin asset streaming router (/api/assets/*)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.services.storage import CONTENT_TYPES, StorageError, resolve_safe_asset_path

router = APIRouter(prefix="/api/assets", tags=["assets"])


@router.get("/{asset_path:path}")
async def serve_asset(asset_path: str) -> FileResponse:
    try:
        target = resolve_safe_asset_path(asset_path)
    except StorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if not target.is_file():
        raise HTTPException(status_code=404, detail="Asset not found.")

    media_type = CONTENT_TYPES.get(target.suffix.lower(), "application/octet-stream")
    return FileResponse(
        path=target,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=31536000"},
    )
