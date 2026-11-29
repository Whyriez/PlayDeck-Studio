"""Project and Screenshot Pydantic schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.deck import DeckRead, DeckSummary, GeneratedAssetRead


class ScreenshotEdgeProfile(BaseModel):
    top_bg_hex: str = "#FFFFFF"
    bottom_bg_hex: str = "#FFFFFF"
    top_status_crop_pct: float = 0.0
    bottom_nav_crop_pct: float = 0.0
    action_bar_crop_pct: float = 0.0
    action_bar_title: str = ""
    action_bar_has_back: bool = False
    is_preframed: bool = False


class LocalizedScreenshotVariant(BaseModel):
    file_path: str
    original_filename: str = ""
    width: int
    height: int
    edge_profile: ScreenshotEdgeProfile = Field(default_factory=ScreenshotEdgeProfile)
    version: int = 1


class ScreenshotRead(BaseModel):
    id: str
    project_id: str
    file_path: str
    original_filename: str
    width: int
    height: int
    sort_order: int
    user_hint: str
    edge_profile: ScreenshotEdgeProfile = Field(default_factory=ScreenshotEdgeProfile)
    localized_files: dict[str, LocalizedScreenshotVariant] = Field(default_factory=dict)
    version: int
    created_at: datetime


class ScreenshotUpdate(BaseModel):
    user_hint: Optional[str] = Field(default=None, max_length=2000)
    sort_order: Optional[int] = None


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    pitch: str = Field(default="", max_length=25000)
    category: str = Field(default="Productivity", max_length=80)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    pitch: Optional[str] = Field(default=None, max_length=25000)
    category: Optional[str] = Field(default=None, max_length=80)


class ProjectPreviewThumb(BaseModel):
    file_path: str
    version: int


class ProjectListItem(BaseModel):
    id: str
    name: str
    slug: str
    pitch: str
    category: str
    extracted_palette: list[str]
    screenshot_count: int
    decks: list[DeckSummary]
    preview_thumbs: list[ProjectPreviewThumb]
    created_at: datetime
    updated_at: datetime


class ProjectDetail(BaseModel):
    id: str
    name: str
    slug: str
    pitch: str
    category: str
    extracted_palette: list[str]
    screenshots: list[ScreenshotRead]
    decks: list[DeckRead]
    generated_assets: list[GeneratedAssetRead]
    created_at: datetime
    updated_at: datetime


class ScreenshotUploadResponse(BaseModel):
    screenshots: list[ScreenshotRead]
    extracted_palette: list[str]
