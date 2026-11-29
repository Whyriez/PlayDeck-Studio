"""Object storage (Qinpanel/S3-compatible + local read-through cache), image verification, palette extraction, and Vision downscaling."""

from __future__ import annotations

import asyncio
import io
import math
import re
import shutil
from pathlib import Path
from typing import Iterable
from uuid import uuid4

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import get_settings
from app.services.s3_client import StorageError, get_s3_client
from app.services.settings_service import get_effective_s3_config, is_s3_storage_enabled

ALLOWED_FORMATS: dict[str, str] = {
    "PNG": "png",
    "JPEG": "jpg",
    "MPO": "jpg",
    "WEBP": "webp",
}

CONTENT_TYPES: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower()).strip("-")
    return cleaned or "playdeck-app"


def resolve_safe_asset_path(relative_path: str) -> Path:
    """Resolve a storage-relative path and prevent directory traversal."""
    settings = get_settings()
    storage_root = settings.storage_root.resolve()
    cleaned = relative_path.lstrip("/\\")
    if not cleaned or ".." in Path(cleaned).parts:
        raise StorageError("INVALID_PATH", "Invalid asset path.", status_code=400)
    target = (storage_root / cleaned).resolve()
    if not target.is_relative_to(storage_root):
        raise StorageError("FORBIDDEN_PATH", "Path traversal denied.", status_code=403)
    return target


def ensure_local_asset_file(relative_path: str) -> Path:
    """Return local cached asset path, hydrating from S3 on cache miss when S3 is configured."""
    target = resolve_safe_asset_path(relative_path)
    if target.is_file():
        return target

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        raw_bytes = get_s3_client(s3_cfg).get_object(relative_path)
        if raw_bytes is not None:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(raw_bytes)
    return target


def validate_image_bytes(raw_bytes: bytes) -> tuple[str, int, int]:
    """Validate image payload using Pillow and return (ext, width, height)."""
    settings = get_settings()
    if not raw_bytes:
        raise StorageError("EMPTY_FILE", "Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise StorageError(
            "FILE_TOO_LARGE",
            f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.",
            status_code=413,
        )
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise StorageError(
                    "UNSUPPORTED_IMAGE_FORMAT",
                    "Only PNG, JPG, and WEBP images are supported.",
                )
            transposed = ImageOps.exif_transpose(img)
            width, height = transposed.size
            return ALLOWED_FORMATS[fmt], width, height
    except StorageError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise StorageError("INVALID_IMAGE", f"Invalid or corrupted image file: {exc}") from exc


async def save_uploaded_image(
    file: UploadFile,
    project_id: str,
    subfolder: str = "screenshots",
    target_filename: str | None = None,
) -> tuple[str, str, int, int]:
    """Validate and save an uploaded image under project storage.

    Returns (relative_file_path, original_filename, width, height).
    """
    raw_bytes = await file.read()
    ext, width, height = validate_image_bytes(raw_bytes)

    settings = get_settings()
    target_dir = settings.storage_root / "projects" / project_id / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)

    filename = target_filename or f"{uuid4()}.{ext}"
    if "." not in filename:
        filename = f"{filename}.{ext}"
    dest = (target_dir / filename).resolve()
    if not dest.is_relative_to(settings.storage_root.resolve()):
        raise StorageError("FORBIDDEN_PATH", "Invalid storage destination.", status_code=403)

    dest.write_bytes(raw_bytes)
    rel_path = dest.relative_to(settings.storage_root.resolve()).as_posix()

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        content_type = CONTENT_TYPES.get(f".{ext}", "application/octet-stream")
        try:
            await asyncio.to_thread(get_s3_client(s3_cfg).put_object, rel_path, raw_bytes, content_type)
        except Exception:
            dest.unlink(missing_ok=True)
            raise

    return rel_path, (file.filename or filename), width, height


def save_generated_image_bytes(
    raw_bytes: bytes,
    project_id: str,
    asset_id: str,
    subfolder: str = "backgrounds",
) -> tuple[str, int, int]:
    """Validate and persist generated backdrop bytes under project storage (local + S3)."""
    ext, width, height = validate_image_bytes(raw_bytes)
    settings = get_settings()
    target_dir = settings.storage_root / "projects" / project_id / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)
    dest = (target_dir / f"{asset_id}.{ext}").resolve()
    dest.write_bytes(raw_bytes)
    rel_path = dest.relative_to(settings.storage_root.resolve()).as_posix()

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        content_type = CONTENT_TYPES.get(f".{ext}", "application/octet-stream")
        try:
            get_s3_client(s3_cfg).put_object(rel_path, raw_bytes, content_type)
        except Exception:
            dest.unlink(missing_ok=True)
            raise

    return rel_path, width, height


def delete_storage_file(relative_path: str) -> None:
    try:
        target = resolve_safe_asset_path(relative_path)
    except StorageError:
        return
    if target.is_file():
        target.unlink(missing_ok=True)

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        get_s3_client(s3_cfg).delete_object(relative_path)


def delete_project_storage(project_id: str) -> None:
    settings = get_settings()
    project_dir = (settings.storage_root / "projects" / project_id).resolve()
    if project_dir.is_relative_to(settings.storage_root.resolve()) and project_dir.exists():
        shutil.rmtree(project_dir, ignore_errors=True)

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        get_s3_client(s3_cfg).delete_prefix(f"projects/{project_id}")


def copy_storage_file(source_rel_path: str, dest_project_id: str, subfolder: str, new_stem: str) -> str:
    """Copy an existing stored image (hydrating from S3 if needed) to a cloned project directory."""
    src = ensure_local_asset_file(source_rel_path)
    if not src.is_file():
        return source_rel_path
    settings = get_settings()
    dest_dir = settings.storage_root / "projects" / dest_project_id / subfolder
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = (dest_dir / f"{new_stem}{src.suffix}").resolve()
    shutil.copy2(src, dest)
    new_rel = dest.relative_to(settings.storage_root.resolve()).as_posix()

    s3_active, s3_cfg = is_s3_storage_enabled()
    if s3_active:
        content_type = CONTENT_TYPES.get(dest.suffix.lower(), "application/octet-stream")
        get_s3_client(s3_cfg).put_object(new_rel, dest.read_bytes(), content_type)

    return new_rel


def sync_local_storage_to_s3() -> tuple[int, int]:
    """Upload all existing local `./data/storage/projects` files to configured S3 storage."""
    s3_cfg, _ = get_effective_s3_config()
    if not s3_cfg.is_configured:
        raise StorageError(
            "S3_NOT_CONFIGURED",
            "S3 storage is not configured. Add AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY first.",
            status_code=400,
        )

    settings = get_settings()
    storage_root = settings.storage_root.resolve()
    projects_root = storage_root / "projects"
    if not projects_root.is_dir():
        return 0, 0

    files = [p for p in projects_root.rglob("*") if p.is_file()]
    client = get_s3_client(s3_cfg)
    synced = 0
    for file_path in files:
        rel_path = file_path.relative_to(storage_root).as_posix()
        content_type = CONTENT_TYPES.get(file_path.suffix.lower(), "application/octet-stream")
        client.put_object(rel_path, file_path.read_bytes(), content_type)
        synced += 1
    return synced, len(files)


def _color_distance(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> float:
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(c1, c2)))


def _is_near_neutral_extreme(rgb: tuple[int, int, int]) -> bool:
    r, g, b = rgb
    brightness = (0.299 * r + 0.587 * g + 0.114 * b)
    spread = max(rgb) - min(rgb)
    # Filter near-pure white or near-pure black noise when vibrant/tonal colors exist
    return spread < 12 and (brightness > 242 or brightness < 16)


def extract_dominant_palette(relative_paths: Iterable[str], max_colors: int = 5) -> list[str]:
    """Extract up to 5 distinct dominant hex colors across project screenshots."""
    thumbnails: list[Image.Image] = []
    for rel in relative_paths:
        try:
            path = ensure_local_asset_file(rel)
            if not path.is_file():
                continue
            with Image.open(path) as img:
                rgb = ImageOps.exif_transpose(img).convert("RGB")
                rgb.thumbnail((160, 160))
                thumbnails.append(rgb)
        except Exception:
            continue

    if not thumbnails:
        return ["#0F172A", "#1E293B", "#10B981", "#F8FAFC", "#64748B"][:max_colors]

    # Stitch thumbnails into one composite strip for cohesive palette quantization
    strip_w = sum(im.width for im in thumbnails)
    strip_h = max(im.height for im in thumbnails)
    composite = Image.new("RGB", (strip_w, strip_h))
    x_offset = 0
    for im in thumbnails:
        composite.paste(im, (x_offset, 0))
        x_offset += im.width

    quantized = composite.quantize(colors=16, method=Image.Quantize.MEDIANCUT)
    raw_palette = quantized.getpalette() or []
    color_counts = quantized.getcolors() or []
    color_counts.sort(key=lambda pair: pair[0], reverse=True)

    candidates: list[tuple[int, tuple[int, int, int]]] = []
    for count, idx in color_counts:
        base = idx * 3
        if base + 2 < len(raw_palette):
            rgb = (raw_palette[base], raw_palette[base + 1], raw_palette[base + 2])
            candidates.append((count, rgb))

    selected: list[tuple[int, int, int]] = []
    # First pass: prefer distinct non-extreme colors
    for _count, rgb in candidates:
        if _is_near_neutral_extreme(rgb):
            continue
        if all(_color_distance(rgb, existing) >= 42.0 for existing in selected):
            selected.append(rgb)
        if len(selected) >= max_colors:
            break

    # Second pass: backfill with remaining distinct colors if app UI is monochrome
    if len(selected) < max_colors:
        for _count, rgb in candidates:
            if all(_color_distance(rgb, existing) >= 28.0 for existing in selected):
                selected.append(rgb)
            if len(selected) >= max_colors:
                break

    if not selected and candidates:
        selected.append(candidates[0][1])

    return [f"#{r:02X}{g:02X}{b:02X}" for r, g, b in selected[:max_colors]]


def has_transparent_corners(relative_path: str) -> bool:
    """Detect pre-framed mockup PNGs by checking whether outer corners are transparent."""
    try:
        path = ensure_local_asset_file(relative_path)
        with Image.open(path) as img:
            transposed = ImageOps.exif_transpose(img)
            if "A" not in transposed.getbands():
                return False
            rgba = transposed.convert("RGBA")
            w, h = rgba.size
            if w < 4 or h < 4:
                return False
            corners = [
                rgba.getpixel((0, 0)),
                rgba.getpixel((w - 1, 0)),
                rgba.getpixel((0, h - 1)),
                rgba.getpixel((w - 1, h - 1)),
            ]
            transparent_count = sum(1 for px in corners if len(px) == 4 and px[3] < 32)
            return transparent_count >= 3
    except Exception:
        return False


def downscale_for_vision(relative_path: str, max_height: int = 1024, quality: int = 82) -> bytes:
    """Create an in-memory downscaled RGB JPEG copy strictly for Gemini Vision payload."""
    path = ensure_local_asset_file(relative_path)
    with Image.open(path) as img:
        transposed = ImageOps.exif_transpose(img)
        if "A" in transposed.getbands():
            rgba = transposed.convert("RGBA")
            matte = Image.new("RGBA", rgba.size, (127, 127, 127, 255))
            rgb = Image.alpha_composite(matte, rgba).convert("RGB")
        else:
            rgb = transposed.convert("RGB")
        w, h = rgb.size
        if h > max_height:
            ratio = max_height / float(h)
            new_w = max(1, int(round(w * ratio)))
            rgb = rgb.resize((new_w, max_height), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=quality, optimize=True)
        return buf.getvalue()


def _row_color_stats(rgb: Image.Image, y: int) -> tuple[tuple[int, int, int], float]:
    """Sample full-width band (3%-97%) of row y so far-left clock & far-right battery icons are always captured."""
    w, _h = rgb.size
    x_start = int(w * 0.03)
    x_end = max(x_start + 1, int(w * 0.97))
    buckets: dict[tuple[int, int, int], list[tuple[int, int, int]]] = {}
    samples: list[tuple[int, int, int]] = []
    for x in range(x_start, x_end):
        px = rgb.getpixel((x, y))
        rgb_t = (int(px[0]), int(px[1]), int(px[2]))
        samples.append(rgb_t)
        key = (rgb_t[0] // 16, rgb_t[1] // 16, rgb_t[2] // 16)
        buckets.setdefault(key, []).append(rgb_t)

    if not samples:
        return (255, 255, 255), 1.0

    best_group = max(buckets.values(), key=len)
    dom = (
        round(sum(p[0] for p in best_group) / len(best_group)),
        round(sum(p[1] for p in best_group) / len(best_group)),
        round(sum(p[2] for p in best_group) / len(best_group)),
    )
    uniform = sum(1 for p in samples if _color_distance(p, dom) <= 22.0) / float(len(samples))
    return dom, uniform


def inspect_screenshot_edges(
    relative_path: str,
    ai_top_crop_pct: float | None = None,
    ai_bottom_crop_pct: float | None = None,
    ai_action_bar_crop_pct: float | None = None,
    ai_action_bar_title: str = "",
    ai_action_bar_has_back: bool = False,
) -> dict[str, object]:
    """Analyze OS status/nav bars + Action Bar geometry and sample exact seam background colors."""
    clean_title = (ai_action_bar_title or "").strip()[:32]
    if has_transparent_corners(relative_path):
        return {
            "top_bg_hex": "#0F172A",
            "bottom_bg_hex": "#0F172A",
            "top_status_crop_pct": 0.0,
            "bottom_nav_crop_pct": 0.0,
            "action_bar_crop_pct": 0.0,
            "action_bar_title": "",
            "action_bar_has_back": False,
            "is_preframed": True,
        }

    try:
        path = ensure_local_asset_file(relative_path)
        if not path.is_file():
            raise FileNotFoundError(relative_path)
        with Image.open(path) as img:
            transposed = ImageOps.exif_transpose(img).convert("RGB")
            orig_w, orig_h = transposed.size
            target_w = min(orig_w, 320)
            ratio = target_w / float(max(1, orig_w))
            target_h = max(16, int(round(orig_h * ratio)))
            rgb = transposed.resize((target_w, target_h), Image.Resampling.BILINEAR)
    except Exception:
        return {
            "top_bg_hex": "#FFFFFF",
            "bottom_bg_hex": "#FFFFFF",
            "top_status_crop_pct": 0.0,
            "bottom_nav_crop_pct": 0.0,
            "action_bar_crop_pct": 0.0,
            "action_bar_title": "",
            "action_bar_has_back": False,
            "is_preframed": False,
        }

    w, h = rgb.size
    is_portrait = (h / float(max(1, w))) >= 1.55

    # 1. Determine top OS status bar crop % (detecting both contrasting & same-color edge-to-edge status bars)
    if ai_top_crop_pct is not None:
        top_crop_pct = max(0.0, min(7.5, float(ai_top_crop_pct)))
    elif is_portrait:
        scan_top = max(4, int(round(0.044 * h)))
        top_stats = [_row_color_stats(rgb, y) for y in range(scan_top)]
        avg_uniform = sum(u for _c, u in top_stats) / float(len(top_stats))
        glyph_start = min(len(top_stats) - 1, max(1, int(round(0.004 * h))))
        min_uniform = min(u for _c, u in top_stats[glyph_start:])
        base_top_dom = top_stats[0][0]
        if avg_uniform >= 0.72 and min_uniform <= 0.988:
            scan_limit = min(h - 1, int(round(0.056 * h)))
            detected_end = int(round(0.044 * h))
            seen_quiet = 0
            saw_glyph = False
            for y in range(max(2, int(round(0.012 * h))), scan_limit):
                dom, u = _row_color_stats(rgb, y)
                if y >= int(round(0.028 * h)) and _color_distance(dom, base_top_dom) > 25.0:
                    detected_end = y
                    break
                if u < 0.988:
                    saw_glyph = True
                    seen_quiet = 0
                elif saw_glyph and y >= int(round(0.036 * h)) and u >= 0.992:
                    seen_quiet += 1
                    if seen_quiet >= 2:
                        detected_end = y
                        break
            top_crop_pct = round((detected_end / float(h)) * 100.0, 2)
        else:
            top_crop_pct = 0.0
    else:
        top_crop_pct = 0.0

    # 2. Determine bottom OS navigation bar crop % (solid bar OR transparent gesture/nav pill)
    if ai_bottom_crop_pct is not None:
        bottom_crop_pct = max(0.0, min(7.5, float(ai_bottom_crop_pct)))
    elif is_portrait:
        bot_start = max(0, int(round(0.962 * h)))
        bot_stats = [_row_color_stats(rgb, y) for y in range(bot_start, h)]
        bot_uniform = sum(u for _c, u in bot_stats) / float(max(1, len(bot_stats)))
        bot_min_uniform = min(u for _c, u in bot_stats)
        bot_dom = bot_stats[-1][0]
        content_dom, _cu = _row_color_stats(rgb, max(0, int(round(0.925 * h))))
        quiet_gap_stats = [_row_color_stats(rgb, y) for y in range(max(0, int(round(0.945 * h))), bot_start)]
        avg_gap_uniform = (
            sum(u for _c, u in quiet_gap_stats) / float(len(quiet_gap_stats))
            if quiet_gap_stats
            else 0.0
        )

        if bot_uniform >= 0.78 and _color_distance(bot_dom, content_dom) > 25.0:
            edge_y = bot_start
            for y in range(h - 2, max(0, int(round(0.935 * h))), -1):
                dom, _u = _row_color_stats(rgb, y)
                if _color_distance(dom, bot_dom) > 25.0:
                    edge_y = y + 1
                    break
            bottom_crop_pct = round(((h - edge_y) / float(h)) * 100.0, 2)
        elif avg_gap_uniform >= 0.99 and 0.80 <= bot_min_uniform <= 0.988:
            bottom_crop_pct = 3.8
        else:
            bottom_crop_pct = 0.0
    else:
        bottom_crop_pct = 0.0

    top_crop_pct = max(0.0, min(7.5, top_crop_pct))
    bottom_crop_pct = max(0.0, min(7.5, bottom_crop_pct))
    action_crop_pct = (
        max(0.0, min(16.0, float(ai_action_bar_crop_pct)))
        if ai_action_bar_crop_pct is not None
        else 0.0
    )

    # Sample exact background colors just inside the cropped Action Bar & Bottom edges for seamless join
    top_sample_y = min(h - 1, int(round((top_crop_pct / 100.0) * h)) + 2)
    bot_sample_y = max(0, h - 1 - int(round((bottom_crop_pct / 100.0) * h)) - 2)
    top_dom, _ = _row_color_stats(rgb, top_sample_y)
    bot_dom, _ = _row_color_stats(rgb, bot_sample_y)

    return {
        "top_bg_hex": f"#{top_dom[0]:02X}{top_dom[1]:02X}{top_dom[2]:02X}",
        "bottom_bg_hex": f"#{bot_dom[0]:02X}{bot_dom[1]:02X}{bot_dom[2]:02X}",
        "top_status_crop_pct": round(top_crop_pct, 2),
        "bottom_nav_crop_pct": round(bottom_crop_pct, 2),
        "action_bar_crop_pct": round(action_crop_pct, 2),
        "action_bar_title": clean_title,
        "action_bar_has_back": bool(ai_action_bar_has_back),
        "is_preframed": False,
    }
