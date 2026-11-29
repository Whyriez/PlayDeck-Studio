"""Application configuration resolved relative to the repository root."""

from __future__ import annotations

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Runtime settings loaded from `.env` and environment variables."""

    model_config = SettingsConfigDict(
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_host: str = Field(default="127.0.0.1")
    app_port: int = Field(default=8000)
    data_dir: str = Field(default="./data")
    database_url: str = Field(default="")
    frontend_dist_dir: str = Field(default="")
    cors_allow_origins: str = Field(default="*")
    max_upload_mb: int = Field(default=15)

    # 1. Google Gemini API (single key or comma-separated rotating keys)
    gemini_api_key: str = Field(default="")
    gemini_api_keys: str = Field(default="")
    gemini_model: str = Field(default="gemini-2.5-flash")

    # 2. Cloudflare Workers AI
    cloudflare_account_id: str = Field(default="")
    cloudflare_api_token: str = Field(default="")
    cloudflare_image_model: str = Field(default="@cf/black-forest-labs/flux-1-schnell")

    # 3. Asset Storage Backend ("auto", "local", or "s3")
    storage_mode: str = Field(default="auto")
    aws_access_key_id: str = Field(default="")
    aws_secret_access_key: str = Field(default="")
    aws_default_region: str = Field(default="us-east-1")
    aws_bucket: str = Field(default="")
    aws_endpoint: str = Field(default="")
    aws_use_path_style_endpoint: bool = Field(default=True)
    aws_key_prefix: str = Field(default="")

    @property
    def resolved_data_dir(self) -> Path:
        raw = Path(self.data_dir)
        return raw.resolve() if raw.is_absolute() else (REPO_ROOT / raw).resolve()

    @property
    def db_dir(self) -> Path:
        return self.resolved_data_dir / "db"

    @property
    def storage_root(self) -> Path:
        return self.resolved_data_dir / "storage"

    @property
    def db_path(self) -> Path:
        return self.db_dir / "playdeck.db"

    @property
    def resolved_database_url(self) -> str:
        if self.database_url:
            return self.database_url
        return f"sqlite+aiosqlite:///{self.db_path.as_posix()}"

    @property
    def resolved_frontend_dist_dir(self) -> Path:
        if self.frontend_dist_dir:
            raw = Path(self.frontend_dist_dir)
            return raw.resolve() if raw.is_absolute() else (REPO_ROOT / raw).resolve()
        return (REPO_ROOT / "frontend" / "dist").resolve()

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    def ensure_directories(self) -> None:
        self.db_dir.mkdir(parents=True, exist_ok=True)
        self.storage_root.mkdir(parents=True, exist_ok=True)


_cached_settings: Settings | None = None
_cached_env_mtime: float | None = None
_cache_clear_hooks: list = []


def register_cache_clear_hook(fn) -> None:
    if fn not in _cache_clear_hooks:
        _cache_clear_hooks.append(fn)


def _clear_settings_cache() -> None:
    global _cached_settings, _cached_env_mtime
    _cached_settings = None
    _cached_env_mtime = None
    for hook in _cache_clear_hooks:
        try:
            hook()
        except Exception:
            pass


def get_settings() -> Settings:
    global _cached_settings, _cached_env_mtime
    env_path = REPO_ROOT / ".env"
    current_mtime = env_path.stat().st_mtime if env_path.is_file() else None
    if _cached_settings is None or current_mtime != _cached_env_mtime:
        _cached_settings = Settings()
        _cached_settings.ensure_directories()
        _cached_env_mtime = current_mtime
    return _cached_settings


get_settings.cache_clear = _clear_settings_cache  # type: ignore[attr-defined]
