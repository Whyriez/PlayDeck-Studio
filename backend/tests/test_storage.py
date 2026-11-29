"""Unit tests for storage validation, palette extraction, Vision downscaling, and traversal guard."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from PIL import Image

from app.services.storage import (
    StorageError,
    downscale_for_vision,
    extract_dominant_palette,
    has_transparent_corners,
    resolve_safe_asset_path,
    validate_image_bytes,
)


def test_validate_image_bytes_accepts_png_and_rejects_garbage() -> None:
    img = Image.new("RGB", (120, 240), (20, 140, 110))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    ext, w, h = validate_image_bytes(buf.getvalue())
    assert ext == "png"
    assert (w, h) == (120, 240)

    with pytest.raises(StorageError) as exc_info:
        validate_image_bytes(b"not-an-image")
    assert exc_info.value.code == "INVALID_IMAGE"


def test_path_traversal_is_rejected(client: object) -> None:
    with pytest.raises(StorageError) as exc_info:
        resolve_safe_asset_path("../../etc/passwd")
    assert exc_info.value.status_code in (400, 403)


def test_palette_extraction_and_vision_downscale(client: object, tmp_path: Path) -> None:
    from app.config import get_settings

    cfg = get_settings()
    proj_dir = cfg.storage_root / "projects" / "demo" / "screenshots"
    proj_dir.mkdir(parents=True, exist_ok=True)
    img_path = proj_dir / "tall.png"
    Image.new("RGB", (1080, 2400), (13, 148, 136)).save(img_path, format="PNG")

    rel = "projects/demo/screenshots/tall.png"
    palette = extract_dominant_palette([rel])
    assert len(palette) >= 1
    assert palette[0].startswith("#")

    jpeg_bytes = downscale_for_vision(rel, max_height=1024, quality=82)
    with Image.open(io.BytesIO(jpeg_bytes)) as downscaled:
        assert downscaled.format == "JPEG"
        assert downscaled.height == 1024
        assert downscaled.width == 461

    # Original file on disk remains untouched 1080x2400 PNG
    with Image.open(img_path) as orig:
        assert orig.size == (1080, 2400)
        assert orig.format == "PNG"


def test_has_transparent_corners_detects_preframed_png(client: object) -> None:
    from PIL import ImageDraw

    from app.config import get_settings

    cfg = get_settings()
    proj_dir = cfg.storage_root / "projects" / "demo" / "screenshots"
    proj_dir.mkdir(parents=True, exist_ok=True)

    # Raw opaque screenshot -> False
    raw_path = proj_dir / "raw.png"
    Image.new("RGB", (100, 200), (15, 23, 42)).save(raw_path, format="PNG")
    assert has_transparent_corners("projects/demo/screenshots/raw.png") is False

    # Pre-framed transparent PNG -> True
    framed_path = proj_dir / "framed.png"
    im = Image.new("RGBA", (100, 200), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    draw.rounded_rectangle([(10, 10), (90, 190)], radius=20, fill=(24, 24, 27, 255))
    im.save(framed_path, format="PNG")
    assert has_transparent_corners("projects/demo/screenshots/framed.png") is True
