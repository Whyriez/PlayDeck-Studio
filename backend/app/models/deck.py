"""Deck, Slide, and GeneratedAsset ORM models."""

from __future__ import annotations

from datetime import datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.project import utc_now


class Deck(Base):
    __tablename__ = "decks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    language: Mapped[str] = mapped_column(String(16), default="id", nullable=False)
    canvas_preset: Mapped[str] = mapped_column(String(32), default="phone_1080x1920", nullable=False)
    tone: Mapped[str] = mapped_column(String(40), default="clean_professional", nullable=False)
    visual_style: Mapped[str] = mapped_column(String(40), default="auto", nullable=False)
    theme_json: Mapped[str] = mapped_column(Text, nullable=False)
    feature_graphic_json: Mapped[str] = mapped_column(Text, nullable=False)
    aso_copy_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    project: Mapped["Project"] = relationship(back_populates="decks")
    slides: Mapped[list["Slide"]] = relationship(
        back_populates="deck",
        cascade="all, delete-orphan",
        order_by="Slide.sort_order",
    )


class Slide(Base):
    __tablename__ = "slides"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    deck_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("decks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    screenshot_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("screenshots.id", ondelete="SET NULL"), nullable=True
    )
    secondary_screenshot_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("screenshots.id", ondelete="SET NULL"), nullable=True
    )
    layout_variant: Mapped[str] = mapped_column(String(48), nullable=False)
    badge_text: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    headline: Mapped[str] = mapped_column(Text, nullable=False)
    subheadline: Mapped[str] = mapped_column(Text, default="", nullable=False)
    config_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    deck: Mapped["Deck"] = relationship(back_populates="slides")


class GeneratedAsset(Base):
    __tablename__ = "generated_assets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    provider: Mapped[str] = mapped_column(String(40), nullable=False)
    prompt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    project: Mapped["Project"] = relationship(back_populates="generated_assets")
