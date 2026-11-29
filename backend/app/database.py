"""Async SQLAlchemy database engine, session factory, and initialization."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from typing import Any

from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all PlayDeck Studio ORM models."""


def _configure_sqlite_foreign_keys(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.close()


settings = get_settings()
engine: AsyncEngine = create_async_engine(
    settings.resolved_database_url,
    echo=False,
    future=True,
)
_configure_sqlite_foreign_keys(engine)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


def _ensure_sqlite_columns(sync_conn: Any) -> None:
    """Idempotently migrate existing SQLite databases when new non-null columns are added."""
    project_rows = sync_conn.exec_driver_sql("PRAGMA table_info(projects)").fetchall()
    project_cols = {row[1] for row in project_rows}
    if project_rows and "owner_id" not in project_cols:
        sync_conn.exec_driver_sql(
            "ALTER TABLE projects ADD COLUMN owner_id VARCHAR(36)"
        )

    rows = sync_conn.exec_driver_sql("PRAGMA table_info(decks)").fetchall()
    col_names = {row[1] for row in rows}
    if rows and "name" not in col_names:
        sync_conn.exec_driver_sql(
            "ALTER TABLE decks ADD COLUMN name VARCHAR(120) NOT NULL DEFAULT ''"
        )

    shot_rows = sync_conn.exec_driver_sql("PRAGMA table_info(screenshots)").fetchall()
    shot_cols = {row[1] for row in shot_rows}
    if shot_rows and "edge_profile_json" not in shot_cols:
        sync_conn.exec_driver_sql(
            "ALTER TABLE screenshots ADD COLUMN edge_profile_json TEXT NOT NULL DEFAULT '{}'"
        )
    if shot_rows and "localized_files_json" not in shot_cols:
        sync_conn.exec_driver_sql(
            "ALTER TABLE screenshots ADD COLUMN localized_files_json TEXT NOT NULL DEFAULT '{}'"
        )


async def init_db() -> None:
    """Create all database tables if they do not yet exist."""
    import app.models  # noqa: F401  # Ensure all models are registered on Base.metadata

    settings.ensure_directories()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_ensure_sqlite_columns)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async SQLAlchemy session."""
    async with AsyncSessionLocal() as session:
        yield session
