"""FastAPI application entry point for PlayDeck Studio."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import AsyncSessionLocal, get_db, init_db
from app.routers import assets, auth, backgrounds, decks, projects, settings as settings_router
from app.schemas.settings import HealthResponse
from app.services.auth_service import require_current_user
from app.services.settings_service import warm_db_settings_cache

APP_VERSION = "1.0.0"


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    await init_db()
    async with AsyncSessionLocal() as session:
        await warm_db_settings_cache(session)
    yield


def _parse_cors_origins(raw: str) -> list[str]:
    trimmed = raw.strip()
    if not trimmed or trimmed == "*":
        return ["*"]
    return [origin.strip().rstrip("/") for origin in trimmed.split(",") if origin.strip()]


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="PlayDeck Studio API",
        version=APP_VERSION,
        lifespan=lifespan,
    )

    cors_origins = _parse_cors_origins(cfg.cors_allow_origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["*"],
        allow_private_network=True,
    )

    @app.middleware("http")
    async def private_network_access_middleware(request: Request, call_next):
        response = await call_next(request)
        if request.headers.get("access-control-request-private-network") == "true":
            response.headers["Access-Control-Allow-Private-Network"] = "true"
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": f"HTTP_{exc.status_code}",
                    "message": str(exc.detail),
                    "details": {},
                }
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first_err = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(part) for part in first_err.get("loc", []))
        msg = first_err.get("msg", "Invalid request payload.")
        summary = f"Invalid request payload ({loc}: {msg})" if loc else msg
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": summary,
                    "details": {"errors": jsonable_encoder(exc.errors())},
                }
            },
        )

    @app.get("/api/health", response_model=HealthResponse, tags=["health"])
    async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
        await db.execute(text("SELECT 1"))
        return HealthResponse(status="ok", db="ok", version=APP_VERSION)

    app.include_router(auth.router)
    app.include_router(assets.router)
    app.include_router(projects.router, dependencies=[Depends(require_current_user)])
    app.include_router(decks.router, dependencies=[Depends(require_current_user)])
    app.include_router(backgrounds.router, dependencies=[Depends(require_current_user)])
    app.include_router(settings_router.router, dependencies=[Depends(require_current_user)])

    # Native production SPA serving (without Docker): serves frontend/dist if built
    dist_dir = cfg.resolved_frontend_dist_dir
    if dist_dir.is_dir() and (dist_dir / "index.html").is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="spa-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found.")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_relative_to(dist_dir.resolve()) and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
