"""Google Gemini Vision holistic deck planner, copy regenerator, and bilingual translator."""

from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import time
from typing import Iterable

from google import genai
from google.genai import types

from app.models.deck import Deck, Slide
from app.models.project import Project, Screenshot
from app.schemas.ai import (
    AIScreenBarDetection,
    AIScreenBarListSchema,
    AISlideCopyAlternatives,
    AISlidePlan,
    AITranslatedDeckSchema,
    DeckBlueprintSchema,
    FloatingChip,
    LayoutVariant,
)
from app.services.serializers import resolve_screenshot_file_for_locale
from app.services.settings_service import mask_secret, parse_api_keys
from app.services.storage import downscale_for_vision, has_transparent_corners

logger = logging.getLogger(__name__)

HOLISTIC_SYSTEM_PROMPT = """You are an elite App Store Optimization (ASO) Creative Director and Editorial UI Designer specializing in high-converting Google Play Store screenshot decks.

TASK:
Analyze ALL provided mobile app screenshots holistically and output a cohesive, visually diverse, ready-to-render JSON deck blueprint.

STRICT DESIGN & COPYWRITING RULES:
1. VISUAL COHESION & CONTRAST:
   - Inspect the actual colors inside the app screenshots and the user's preferred visual style.
   - Choose a refined, editorial color palette. AVOID cliché purple-to-blue AI gradients unless the app's own brand is explicitly purple.
   - Ensure headline_color has at least 7:1 (or minimum 4.5:1) contrast ratio against bg_primary and bg_secondary.
   - If the app UI is predominantly Light Mode, either use a crisp contrasting dark/tinted studio background so the white screen pops, OR a soft warm neutral background with a dark minimal bezel.
   - If the app UI is predominantly Dark Mode, either use an ultra-clean light editorial surface for striking contrast OR a rich deeper tonal slate with a subtle luminous accent.

2. NARRATIVE ARC & ORDERING:
   - Slide 0 (First Slide) MUST be the strongest "Hook / Hero Value Proposition" using the clearest, most recognizable main screen.
   - Middle slides showcase distinct core workflows visible in each screenshot—do NOT invent features that are not visible in the screenshots or stated in the pitch.
   - Final slide reinforces trust, customization, speed, or completion.
   - Use every uploaded screenshot at least once (unless there are clear duplicates).

3. LAYOUT VARIETY (ANTI-MONOTONY):
   - NEVER use the exact same layout_variant on two consecutive slides.
   - Start Slide 0 with 'hero_center', 'floating_full', or 'angled_right'.
   - Mix editorial rhythm across slides (e.g., hero_center -> angled_right -> split_card_editorial -> top_zoom_callout -> dual_overlap -> hero_bottom_text).
   - Only assign 'dual_overlap' when two screenshots naturally pair together (e.g., list + detail, light + dark, sender + receiver) and populate secondary_screenshot_index.

4. ASO COPYWRITING CONSTRAINTS (CRITICAL FOR CANVAS FIT):
   - Write ALL user-facing copy (badge_text, headline, subheadline, feature_graphic, aso_copy) strictly in the requested target language.
   - If language is Indonesian ('id'): write natural, crisp, modern Indonesian product copy (like Gojek, Bibit, Jago, or Halodoc)—NOT stiff textbook translations.
   - If language is English ('en'): write sharp, benefit-driven product copy (like Linear, Notion, or Monzo).
   - Headlines MUST be 3–6 words (max 42 characters) so they look bold and balanced at 1080x1920 without awkward 4-line wrapping.
   - Subheadlines MUST be 1 concise sentence (max 85 characters).
   - Play Store short_description MUST be strictly <= 80 characters.

5. BACKGROUND PROMPTS (ALWAYS ENGLISH):
   - Write bg_prompt in English describing ONLY an empty, clean, subtle studio backdrop (e.g., soft architectural light, subtle matte paper texture, smooth tonal mesh, minimalist geometric shadows) matching the chosen bg_primary and accent_color.
   - NEVER mention phones, screens, text, letters, logos, or people in bg_prompt.

6. PRE-FRAMED SCREENSHOT DETECTION:
   - Inspect whether the uploaded images ALREADY include a phone/tablet hardware bezel, notch, or device mockup around the UI.
   - If the screenshots are already pre-framed inside a device mockup, set theme.device_frame = "none" so the canvas does NOT wrap a second bezel around them.
   - Only choose 'ios_titanium', 'ios_light', 'minimal_bezel', 'pixel_modern', 'clay_light', 'clay_dark', or 'frameless_glass' when the screenshots are raw unframed rectangular UI captures.

7. VISUAL POLISH & FLOATING CALLOUT CHIPS (ESSENTIAL FOR PREMIUM PLAY STORE LOOK):
   - Set theme.decor_style to 'editorial_glow', 'architectural_rings', or 'bento_glass' matching the app's personality.
   - For EVERY slide (and feature_graphic), pick 1–2 impactful words verbatim from the headline as highlight_word so the renderer emphasizes it in accent_color.
   - For EVERY slide, generate 2 crisp, tactile callout_chips (2–4 words each, max 24 chars, paired with a matching icon from: sparkles, shield, zap, check, star, trending, lock, bell, globe, layers, heart, clock) highlighting concrete details visible on that screen (e.g. "Enkripsi End-to-End", "Sync Real-Time", "Tanpa Iklan").

8. SCREENSHOT OS BAR DETECTION (CRITICAL FOR SMART FRAME FIT):
   - For EVERY screenshot index (0..N-1), emit one entry in `screen_bars` so the canvas renderer can cleanly adapt raw captures (e.g., Android screenshot into an iOS frame) without overlapping or cropping the app's own UI:
     * `has_top_status_bar`: true ONLY if an OS status bar (clock, Wi-Fi, battery, notification icons) sits at the very top edge.
     * `top_crop_pct`: percentage of total image height occupied by that top OS status bar ONLY (typically 3.0 to 5.0; 0.0 if none or pre-framed). NEVER include the app's own Action Bar / AppBar / logo / back arrow in top_crop_pct!
     * `has_bottom_nav_bar`: true ONLY if an Android OS system bar (back/home/recents buttons or gesture pill) sits at the very bottom edge.
     * `bottom_crop_pct`: percentage of height occupied by that OS bottom bar ONLY (typically 2.5 to 5.2; 0.0 if none). NEVER crop the app's own bottom navigation tabs or primary CTA buttons!
     * `action_bar_crop_pct`: percentage from top edge (`y=0`) down to the bottom of the app's top Action Bar / AppBar (including the status bar above it, typically 9.5 to 12.8; 0.0 if there is no standard top AppBar header).
     * `action_bar_title`: exact visible title text inside that top Action Bar (e.g. "Secrely", "Inbox", "Settings", max 32 chars; "" if none).
     * `action_bar_has_back`: true if a left back arrow / close icon is visible in that Action Bar."""

ROTATION_LAYOUTS: list[LayoutVariant] = [
    "hero_center",
    "angled_right",
    "split_card_editorial",
    "top_zoom_callout",
    "floating_full",
    "angled_left",
    "hero_bottom_text",
    "bottom_zoom_callout",
    "panoramic_bridge",
]


class GeminiServiceError(Exception):
    """Raised when Gemini API call or output parsing fails."""


def _parse_hex_rgb(hex_color: str) -> tuple[int, int, int] | None:
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(c * 2 for c in cleaned)
    if len(cleaned) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", cleaned):
        return None
    return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))


def relative_luminance(hex_color: str) -> float:
    rgb = _parse_hex_rgb(hex_color)
    if rgb is None:
        return 0.5

    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else math.pow((s + 0.055) / 1.055, 2.4)

    r, g, b = rgb
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast_ratio(hex_a: str, hex_b: str) -> float:
    l1 = relative_luminance(hex_a)
    l2 = relative_luminance(hex_b)
    lighter = max(l1, l2)
    darker = min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)


def truncate_word_boundary(text: str, max_len: int) -> str:
    cleaned = " ".join(text.strip().split())
    if len(cleaned) <= max_len:
        return cleaned
    sliced = cleaned[:max_len].rstrip()
    if " " in sliced:
        candidate = sliced.rsplit(" ", 1)[0].rstrip(" ,.;:-")
        if candidate:
            return candidate
    return sliced


def sanitize_blueprint(blueprint: DeckBlueprintSchema, num_screenshots: int) -> DeckBlueprintSchema:
    """Validate and self-repair Gemini blueprint outputs deterministically."""
    # 1. Contrast guardrail on theme
    bg_primary = blueprint.theme.bg_primary if _parse_hex_rgb(blueprint.theme.bg_primary) else "#0F172A"
    blueprint.theme.bg_primary = bg_primary
    if not _parse_hex_rgb(blueprint.theme.bg_secondary):
        blueprint.theme.bg_secondary = bg_primary
    if not _parse_hex_rgb(blueprint.theme.accent_color):
        blueprint.theme.accent_color = "#10B981"

    bg_lum = relative_luminance(bg_primary)
    if contrast_ratio(bg_primary, blueprint.theme.headline_color) < 4.5:
        blueprint.theme.headline_color = "#FFFFFF" if bg_lum < 0.4 else "#111110"
    if contrast_ratio(bg_primary, blueprint.theme.subheadline_color) < 3.5:
        blueprint.theme.subheadline_color = "#CBD5E1" if bg_lum < 0.4 else "#5C5C57"

    # 2. Ensure non-empty slides, clamp screenshot indices & enforce anti-monotony layout variety
    if not blueprint.slides:
        blueprint.slides = [
            AISlidePlan(
                slide_order=0,
                screenshot_index=0,
                secondary_screenshot_index=None,
                layout_variant="hero_center",
                badge_text="HIGHLIGHT",
                headline="Smart App Experience",
                highlight_word="Smart",
                subheadline="Designed for speed, clarity, and everyday productivity.",
                callout_chips=[FloatingChip(text="Fast & Clean", icon="zap")],
                bg_prompt="minimalist dark editorial studio light gradient",
            )
        ]

    max_idx = max(0, num_screenshots - 1)
    prev_layout: LayoutVariant | None = None
    blueprint.slides.sort(key=lambda s: s.slide_order)
    for idx, slide in enumerate(blueprint.slides):
        slide.slide_order = idx
        slide.screenshot_index = max(0, min(slide.screenshot_index, max_idx))
        if num_screenshots < 2:
            slide.secondary_screenshot_index = None
            if slide.layout_variant == "dual_overlap":
                slide.layout_variant = "hero_center" if idx == 0 else "angled_right"
        elif slide.secondary_screenshot_index is not None:
            sec = max(0, min(slide.secondary_screenshot_index, max_idx))
            if sec == slide.screenshot_index:
                sec = (slide.screenshot_index + 1) % num_screenshots
            slide.secondary_screenshot_index = sec
        elif slide.layout_variant == "dual_overlap":
            slide.secondary_screenshot_index = (slide.screenshot_index + 1) % num_screenshots

        if prev_layout is not None and slide.layout_variant == prev_layout:
            for alt in ROTATION_LAYOUTS:
                if alt != prev_layout:
                    slide.layout_variant = alt
                    break
        prev_layout = slide.layout_variant

        slide.badge_text = truncate_word_boundary(slide.badge_text, 24)
        slide.headline = truncate_word_boundary(slide.headline, 48)
        slide.highlight_word = truncate_word_boundary(slide.highlight_word, 28)
        slide.subheadline = truncate_word_boundary(slide.subheadline, 95)
        slide.callout_chips = slide.callout_chips[:2]
        for chip in slide.callout_chips:
            chip.text = truncate_word_boundary(chip.text, 28)

    # 3. Feature graphic clamping & truncation
    fg = blueprint.feature_graphic
    fg.primary_screenshot_index = max(0, min(fg.primary_screenshot_index, max_idx))
    if num_screenshots < 2:
        fg.secondary_screenshot_index = None
    elif fg.secondary_screenshot_index is not None:
        sec_fg = max(0, min(fg.secondary_screenshot_index, max_idx))
        if sec_fg == fg.primary_screenshot_index:
            sec_fg = (fg.primary_screenshot_index + 1) % num_screenshots
        fg.secondary_screenshot_index = sec_fg
    fg.headline = truncate_word_boundary(fg.headline, 36)
    fg.highlight_word = truncate_word_boundary(fg.highlight_word, 24)
    fg.tagline = truncate_word_boundary(fg.tagline, 70)
    fg.chips = fg.chips[:2]
    for chip in fg.chips:
        chip.text = truncate_word_boundary(chip.text, 28)

    # 4. ASO short_description <= 80 chars
    blueprint.aso_copy.short_description = truncate_word_boundary(blueprint.aso_copy.short_description, 80)

    # 5. Clamp OS bar crop percentages to safe boundaries (never allow cropping app content)
    sanitized_bars: list[AIScreenBarDetection] = []
    seen_bar_indices: set[int] = set()
    for bar in blueprint.screen_bars:
        idx = max(0, min(bar.screenshot_index, max_idx))
        if idx in seen_bar_indices:
            continue
        seen_bar_indices.add(idx)
        top_pct = max(0.0, min(7.5, float(bar.top_crop_pct))) if bar.has_top_status_bar else 0.0
        bot_pct = max(0.0, min(7.5, float(bar.bottom_crop_pct))) if bar.has_bottom_nav_bar else 0.0
        action_pct = max(0.0, min(16.0, float(bar.action_bar_crop_pct)))
        sanitized_bars.append(
            AIScreenBarDetection(
                screenshot_index=idx,
                has_top_status_bar=top_pct > 0.2,
                top_crop_pct=round(top_pct, 2),
                has_bottom_nav_bar=bot_pct > 0.2,
                bottom_crop_pct=round(bot_pct, 2),
                action_bar_crop_pct=round(action_pct, 2),
                action_bar_title=truncate_word_boundary(bar.action_bar_title or "", 32),
                action_bar_has_back=bool(bar.action_bar_has_back),
            )
        )
    blueprint.screen_bars = sanitized_bars

    return blueprint


class GeminiKeyRotator:
    """Round-robin key rotator with automatic cooldown on rate limits or invalid keys."""

    def __init__(self) -> None:
        self._cursor: int = 0
        self._cooldown_until: dict[str, float] = {}

    def reset(self) -> None:
        self._cursor = 0
        self._cooldown_until.clear()

    def get_ordered_candidates(self, keys: list[str]) -> list[str]:
        if not keys:
            return []
        start = self._cursor % len(keys)
        self._cursor = (self._cursor + 1) % len(keys)
        rotated = keys[start:] + keys[:start]

        now = time.monotonic()
        healthy: list[str] = []
        cooling: list[tuple[float, str]] = []
        for key in rotated:
            until = self._cooldown_until.get(key, 0.0)
            if now >= until:
                self._cooldown_until.pop(key, None)
                healthy.append(key)
            else:
                cooling.append((until, key))

        cooling.sort(key=lambda item: item[0])
        return healthy + [item[1] for item in cooling]

    def mark_failure(self, key: str, exc: Exception) -> float:
        msg = str(exc).lower()
        if any(tok in msg for tok in ("401", "403", "api_key_invalid", "api key not valid", "permission_denied")):
            cooldown_sec = 300.0
        elif any(tok in msg for tok in ("429", "resource_exhausted", "quota", "rate")):
            cooldown_sec = 60.0
        else:
            cooldown_sec = 15.0
        self._cooldown_until[key] = time.monotonic() + cooldown_sec
        return cooldown_sec

    def mark_success(self, key: str) -> None:
        self._cooldown_until.pop(key, None)


key_rotator = GeminiKeyRotator()


def _normalize_keys(api_keys: str | list[str] | None, api_key: str | None = None) -> list[str]:
    if isinstance(api_keys, list):
        raw_list = api_keys
    elif isinstance(api_keys, str):
        raw_list = parse_api_keys(api_keys)
    else:
        raw_list = []

    if api_key:
        for item in parse_api_keys(api_key):
            if item not in raw_list:
                raw_list.append(item)
    return raw_list


def _is_non_key_bad_request(exc: Exception) -> bool:
    """Return True when 400/INVALID_ARGUMENT is caused by payload/model rather than API key."""
    msg = str(exc).lower()
    is_bad_request = "400" in msg or "invalid_argument" in msg
    is_key_issue = any(
        tok in msg for tok in ("api_key_invalid", "api key not valid", "expired", "permission_denied")
    )
    return is_bad_request and not is_key_issue


async def _call_gemini_structured(
    api_keys: str | list[str],
    model_name: str,
    system_instruction: str,
    contents: list[object],
    response_schema: type,
    temperature: float = 0.6,
) -> str:
    keys = _normalize_keys(api_keys)
    if not keys:
        raise GeminiServiceError(
            "Gemini API key is missing. Add GEMINI_API_KEY to .env or configure it in Provider Settings."
        )

    candidates = key_rotator.get_ordered_candidates(keys)
    max_passes = 2
    last_error: Exception | None = None
    last_key_hint = ""

    for pass_idx in range(max_passes):
        if pass_idx > 0:
            await asyncio.sleep(1.0 if pass_idx == 1 else 2.5)

        for key in candidates:
            last_key_hint = mask_secret(key)
            client = genai.Client(
                api_key=key,
                http_options=types.HttpOptions(api_version="v1beta"),
            )
            try:
                response = await client.aio.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        response_schema=response_schema,
                        temperature=temperature,
                    ),
                )
                if not response.text:
                    raise GeminiServiceError("Gemini returned an empty response.")
                key_rotator.mark_success(key)
                return response.text
            except Exception as exc:
                last_error = exc
                if _is_non_key_bad_request(exc):
                    raise GeminiServiceError(f"Gemini request rejected (400): {exc}") from exc
                cooldown = key_rotator.mark_failure(key, exc)
                logger.warning(
                    "Gemini key %s failed (%s). Cooldown %.0fs; rotating to next key if available.",
                    last_key_hint,
                    exc,
                    cooldown,
                )
                continue

    raise GeminiServiceError(
        f"Gemini request failed across {len(candidates)} key(s) (last key {last_key_hint}): {last_error}"
    )


async def analyze_project_for_deck(
    *,
    api_keys: list[str] | str | None = None,
    api_key: str | None = None,
    model_name: str,
    project: Project,
    screenshots: Iterable[Screenshot],
    language: str,
    canvas_preset: str,
    tone: str,
    visual_style: str,
    extracted_palette: list[str],
    custom_brand_hex: str | None = None,
) -> DeckBlueprintSchema:
    shots = list(screenshots)
    if not shots:
        raise GeminiServiceError("Upload at least 1 screenshot before analyzing.")

    lang_label = "Indonesian (id)" if language == "id" else "English (en)" if language == "en" else language
    pitch_context = (project.pitch or "")[:6000]
    brief_lines = [
        f"App Name: {project.name}",
        f"Category: {project.category}",
        f"App Pitch / Context: {pitch_context or 'Not provided — infer carefully from screenshots.'}",
        f"Target Copy Language: {lang_label}",
        f"Copywriting Tone: {tone}",
        f"Visual Style Direction: {visual_style}",
        f"Target Canvas Preset: {canvas_preset}",
        f"Extracted Dominant UI Colors: {', '.join(extracted_palette) if extracted_palette else 'None'}",
    ]
    if custom_brand_hex:
        brief_lines.append(f"Preferred Custom Brand Hex Color: {custom_brand_hex}")
    if any(has_transparent_corners(resolve_screenshot_file_for_locale(s, language)[0]) for s in shots):
        brief_lines.append(
            "Detected transparent outer corners on uploaded PNG(s) — likely pre-framed device mockups; prefer device_frame='none'."
        )

    parts: list[object] = ["\n".join(brief_lines)]
    for idx, shot in enumerate(shots):
        shot_path, shot_w, shot_h, _is_loc = resolve_screenshot_file_for_locale(shot, language)
        hint_text = shot.user_hint or "No hint provided"
        parts.append(
            f'[Screenshot Index {idx} | Hint: "{hint_text}" | Resolution: {shot_w}x{shot_h}]'
        )
        jpeg_bytes = downscale_for_vision(shot_path, max_height=1024, quality=82)
        parts.append(types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"))

    raw_json = await _call_gemini_structured(
        api_keys=_normalize_keys(api_keys, api_key),
        model_name=model_name,
        system_instruction=HOLISTIC_SYSTEM_PROMPT,
        contents=parts,
        response_schema=DeckBlueprintSchema,
        temperature=0.6,
    )
    blueprint = DeckBlueprintSchema.model_validate_json(raw_json)
    return sanitize_blueprint(blueprint, len(shots))


async def regenerate_slide_copy(
    *,
    api_keys: list[str] | str | None = None,
    api_key: str | None = None,
    model_name: str,
    project: Project,
    deck: Deck,
    slide: Slide,
    screenshot: Screenshot | None,
) -> AISlideCopyAlternatives:
    lang_label = "Indonesian (id)" if deck.language == "id" else "English (en)" if deck.language == "en" else deck.language
    prompt = (
        f"App Name: {project.name}\n"
        f"App Pitch: {(project.pitch or '')[:2000]}\n"
        f"Target Language: {lang_label}\n"
        f"Tone: {deck.tone}\n"
        f"Current Slide Headline: {slide.headline}\n"
        f"Current Slide Subheadline: {slide.subheadline}\n"
        "Generate 3 distinct, sharp ASO copy alternatives for this screenshot. "
        "Keep badge_text <= 20 chars, headline 3-6 words (<= 42 chars), subheadline <= 85 chars."
    )
    parts: list[object] = [prompt]
    if screenshot is not None:
        shot_path, _w, _h, _is_loc = resolve_screenshot_file_for_locale(screenshot, deck.language)
        jpeg_bytes = downscale_for_vision(shot_path, max_height=1024, quality=82)
        parts.append(types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"))

    raw_json = await _call_gemini_structured(
        api_keys=_normalize_keys(api_keys, api_key),
        model_name=model_name,
        system_instruction=(
            "You are an elite ASO Copywriter. Return exactly 3 varied copy options in strict JSON."
        ),
        contents=parts,
        response_schema=AISlideCopyAlternatives,
        temperature=0.75,
    )
    parsed = AISlideCopyAlternatives.model_validate_json(raw_json)
    for opt in parsed.options:
        opt.badge_text = truncate_word_boundary(opt.badge_text, 24)
        opt.headline = truncate_word_boundary(opt.headline, 48)
        opt.highlight_word = truncate_word_boundary(opt.highlight_word, 28)
        opt.subheadline = truncate_word_boundary(opt.subheadline, 95)
        opt.callout_chips = opt.callout_chips[:2]
        for chip in opt.callout_chips:
            chip.text = truncate_word_boundary(chip.text, 28)
    return parsed


async def translate_deck_copy(
    *,
    api_keys: list[str] | str | None = None,
    api_key: str | None = None,
    model_name: str,
    project: Project,
    deck: Deck,
    slides: list[Slide],
    target_language: str,
) -> AITranslatedDeckSchema:
    fg_data = json.loads(deck.feature_graphic_json) if deck.feature_graphic_json else {}
    aso_data = json.loads(deck.aso_copy_json) if deck.aso_copy_json else {}

    source_payload = {
        "app_name": project.name,
        "source_language": deck.language,
        "target_language": target_language,
        "tone": deck.tone,
        "slides": [
            {
                "slide_id": s.id,
                "badge_text": s.badge_text,
                "headline": s.headline,
                "highlight_word": (json.loads(s.config_json) if s.config_json else {}).get("highlight_word", ""),
                "subheadline": s.subheadline,
                "callout_chips": (json.loads(s.config_json) if s.config_json else {}).get("floating_chips", []),
            }
            for s in sorted(slides, key=lambda x: x.sort_order)
        ],
        "feature_graphic": {
            "headline": fg_data.get("headline", ""),
            "highlight_word": fg_data.get("highlight_word", ""),
            "tagline": fg_data.get("tagline", ""),
            "chips": fg_data.get("chips", []),
        },
        "aso_copy": {
            "short_description": aso_data.get("short_description", ""),
            "highlights": aso_data.get("highlights", []),
        },
    }

    system_prompt = (
        "You are an ASO Localization Director. Transcreate (do not robotically word-translate) "
        "all Play Store copy into the requested target_language while keeping exact slide_id values, "
        "matching highlight_word verbatim from each translated headline, translating callout_chips/chips text (keeping icons), "
        "and strict character limits: badge_text <= 24 chars, headline <= 42 chars, "
        "subheadline <= 85 chars, feature_graphic.headline <= 36 chars, feature_graphic.tagline <= 70 chars, "
        "aso_copy.short_description <= 80 chars."
    )

    raw_json = await _call_gemini_structured(
        api_keys=_normalize_keys(api_keys, api_key),
        model_name=model_name,
        system_instruction=system_prompt,
        contents=[json.dumps(source_payload, ensure_ascii=False)],
        response_schema=AITranslatedDeckSchema,
        temperature=0.45,
    )
    translated = AITranslatedDeckSchema.model_validate_json(raw_json)
    for item in translated.slides:
        item.badge_text = truncate_word_boundary(item.badge_text, 24)
        item.headline = truncate_word_boundary(item.headline, 48)
        item.highlight_word = truncate_word_boundary(item.highlight_word, 28)
        item.subheadline = truncate_word_boundary(item.subheadline, 95)
        item.callout_chips = item.callout_chips[:2]
        for chip in item.callout_chips:
            chip.text = truncate_word_boundary(chip.text, 28)
    translated.feature_graphic.headline = truncate_word_boundary(translated.feature_graphic.headline, 36)
    translated.feature_graphic.highlight_word = truncate_word_boundary(
        translated.feature_graphic.highlight_word, 24
    )
    translated.feature_graphic.tagline = truncate_word_boundary(translated.feature_graphic.tagline, 70)
    translated.feature_graphic.chips = translated.feature_graphic.chips[:2]
    for chip in translated.feature_graphic.chips:
        chip.text = truncate_word_boundary(chip.text, 28)
    translated.aso_copy.short_description = truncate_word_boundary(
        translated.aso_copy.short_description, 80
    )
    return translated


async def calibrate_screenshot_bars(
    *,
    api_keys: list[str] | str | None = None,
    api_key: str | None = None,
    model_name: str,
    screenshots: Iterable[Screenshot],
    locale: str | None = None,
) -> list[AIScreenBarDetection]:
    """Use Gemini Vision to precisely measure top OS status bar & bottom OS nav bar crop percentages."""
    shots = list(screenshots)
    if not shots:
        return []

    parts: list[object] = [
        "Inspect each mobile screenshot and output OS bar & Action Bar boundaries (`screen_bars`) for every index 0..N-1. "
        "ONLY measure the OS system status bar (clock/signal/battery/notifications at top edge) for top_crop_pct and "
        "Android OS system navigation bar (back/home/recents or bottom gesture bar) for bottom_crop_pct. "
        "Also measure action_bar_crop_pct (total % from y=0 down to the bottom edge of the top AppBar/Action Bar header, ~9.5 to 12.8% or 0.0 if none), "
        "action_bar_title (exact header title text), and action_bar_has_back (true if back arrow exists). "
        "Typical Android top status bar is 3.2 to 4.8%; bottom OS nav bar is 2.5 to 5.0%. Use 0.0 if none or pre-framed."
    ]
    for idx, shot in enumerate(shots):
        shot_path, shot_w, shot_h, _is_loc = resolve_screenshot_file_for_locale(shot, locale)
        parts.append(f"[Screenshot Index {idx} | Resolution: {shot_w}x{shot_h}]")
        jpeg_bytes = downscale_for_vision(shot_path, max_height=1024, quality=82)
        parts.append(types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"))

    raw_json = await _call_gemini_structured(
        api_keys=_normalize_keys(api_keys, api_key),
        model_name=model_name,
        system_instruction=(
            "You are a pixel-accurate mobile UI Vision analyzer. Return ONLY valid JSON matching AIScreenBarListSchema."
        ),
        contents=parts,
        response_schema=AIScreenBarListSchema,
        temperature=0.2,
    )
    parsed = AIScreenBarListSchema.model_validate_json(raw_json)
    results: list[AIScreenBarDetection] = []
    max_idx = len(shots) - 1
    seen: set[int] = set()
    for item in parsed.screen_bars:
        idx = max(0, min(item.screenshot_index, max_idx))
        if idx in seen:
            continue
        seen.add(idx)
        top_pct = max(0.0, min(7.5, float(item.top_crop_pct))) if item.has_top_status_bar else 0.0
        bot_pct = max(0.0, min(7.5, float(item.bottom_crop_pct))) if item.has_bottom_nav_bar else 0.0
        action_pct = max(0.0, min(16.0, float(item.action_bar_crop_pct)))
        results.append(
            AIScreenBarDetection(
                screenshot_index=idx,
                has_top_status_bar=top_pct > 0.2,
                top_crop_pct=round(top_pct, 2),
                has_bottom_nav_bar=bot_pct > 0.2,
                bottom_crop_pct=round(bot_pct, 2),
                action_bar_crop_pct=round(action_pct, 2),
                action_bar_title=truncate_word_boundary(item.action_bar_title or "", 32),
                action_bar_has_back=bool(item.action_bar_has_back),
            )
        )
    return results
