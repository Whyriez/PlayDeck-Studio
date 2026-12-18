import { buildApiUrl } from '../api/backendConfig';

export type LayoutVariant =
  | 'hero_center'
  | 'hero_bottom_text'
  | 'angled_right'
  | 'angled_left'
  | 'floating_full'
  | 'top_zoom_callout'
  | 'bottom_zoom_callout'
  | 'dual_overlap'
  | 'split_card_editorial'
  | 'panoramic_bridge';

export type FeatureGraphicLayout =
  | 'left_copy_right_angled_phone'
  | 'center_app_badge_dual_peek'
  | 'minimal_editorial_banner';

export type FontPairing =
  | 'modern_tech'
  | 'editorial_bold'
  | 'consumer_clean'
  | 'expressive'
  | 'luxury_serif';

export type DeviceFrame =
  | 'none'
  | 'ios_titanium'
  | 'ios_light'
  | 'minimal_bezel'
  | 'pixel_modern'
  | 'clay_light'
  | 'clay_dark'
  | 'frameless_glass';

export type StatusBarStyle = 'auto' | 'ios' | 'android' | 'none';

export type BackgroundMode =
  | 'solid'
  | 'soft_mesh'
  | 'aurora_waves'
  | 'spotlight_stage'
  | 'editorial_dots'
  | 'editorial_grid'
  | 'ai_backdrop';

export type DecorStyle =
  | 'minimal'
  | 'editorial_glow'
  | 'architectural_rings'
  | 'bento_glass';

export type ChipIcon =
  | 'sparkles'
  | 'shield'
  | 'zap'
  | 'check'
  | 'star'
  | 'trending'
  | 'lock'
  | 'bell'
  | 'globe'
  | 'layers'
  | 'heart'
  | 'clock';

export interface FloatingChip {
  text: string;
  icon: ChipIcon;
}

export type CanvasPreset =
  | 'phone_1080x1920'
  | 'phone_1080x2160'
  | 'social_1080x1350'
  | 'social_1080x1440'
  | 'social_1080x1080'
  | 'landscape_1440x1080'
  | 'landscape_1920x1080'
  | 'tablet_1920x1200';
export type TextAlign = 'left' | 'center' | 'right';
export type StudioViewMode = 'single' | 'strip' | 'store_preview';

export interface CanvasDimensions {
  id: CanvasPreset;
  width: number;
  height: number;
  isLandscape: boolean;
  label: string;
  shortLabel: string;
  ratio: string;
  category: 'store' | 'social' | 'landscape';
}

export const CANVAS_PRESETS: Record<CanvasPreset, CanvasDimensions> = {
  phone_1080x1920: {
    id: 'phone_1080x1920',
    width: 1080,
    height: 1920,
    isLandscape: false,
    label: 'Phone 9:16 (1080×1920)',
    shortLabel: 'Phone 9:16',
    ratio: '9:16',
    category: 'store',
  },
  phone_1080x2160: {
    id: 'phone_1080x2160',
    width: 1080,
    height: 2160,
    isLandscape: false,
    label: 'Tall 9:18 (1080×2160)',
    shortLabel: 'Tall 9:18',
    ratio: '9:18',
    category: 'store',
  },
  social_1080x1350: {
    id: 'social_1080x1350',
    width: 1080,
    height: 1350,
    isLandscape: false,
    label: 'IG Portrait 4:5 (1080×1350)',
    shortLabel: 'IG Portrait',
    ratio: '4:5',
    category: 'social',
  },
  social_1080x1440: {
    id: 'social_1080x1440',
    width: 1080,
    height: 1440,
    isLandscape: false,
    label: 'IG Grid 3:4 (1080×1440)',
    shortLabel: 'IG Grid',
    ratio: '3:4',
    category: 'social',
  },
  social_1080x1080: {
    id: 'social_1080x1080',
    width: 1080,
    height: 1080,
    isLandscape: false,
    label: 'Square 1:1 (1080×1080)',
    shortLabel: 'Square 1:1',
    ratio: '1:1',
    category: 'social',
  },
  landscape_1440x1080: {
    id: 'landscape_1440x1080',
    width: 1440,
    height: 1080,
    isLandscape: true,
    label: 'Landscape 4:3 (1440×1080)',
    shortLabel: 'Landscape 4:3',
    ratio: '4:3',
    category: 'landscape',
  },
  landscape_1920x1080: {
    id: 'landscape_1920x1080',
    width: 1920,
    height: 1080,
    isLandscape: true,
    label: 'Widescreen 16:9 (1920×1080)',
    shortLabel: 'Widescreen',
    ratio: '16:9',
    category: 'landscape',
  },
  tablet_1920x1200: {
    id: 'tablet_1920x1200',
    width: 1920,
    height: 1200,
    isLandscape: true,
    label: 'Tablet 16:10 (1920×1200)',
    shortLabel: 'Tablet 10"',
    ratio: '16:10',
    category: 'landscape',
  },
};

export const CANVAS_PRESET_LIST: CanvasDimensions[] = [
  CANVAS_PRESETS.phone_1080x1920,
  CANVAS_PRESETS.phone_1080x2160,
  CANVAS_PRESETS.social_1080x1350,
  CANVAS_PRESETS.social_1080x1440,
  CANVAS_PRESETS.social_1080x1080,
  CANVAS_PRESETS.landscape_1440x1080,
  CANVAS_PRESETS.landscape_1920x1080,
  CANVAS_PRESETS.tablet_1920x1200,
];

export interface DeckTheme {
  bg_primary: string;
  bg_secondary: string;
  accent_color: string;
  headline_color: string;
  subheadline_color: string;
  badge_bg_color: string;
  badge_text_color: string;
  font_pairing: FontPairing;
  device_frame: DeviceFrame;
  background_mode: BackgroundMode;
  decor_style?: DecorStyle;
  pattern_opacity: number;
  smart_frame_fit?: boolean;
  status_bar_style?: StatusBarStyle;
  ios_navbar_adapt?: boolean;
  extra_top_pad_pct?: number;
  top_crop_adjust_pct?: number;
  bottom_crop_adjust_pct?: number;
}

export interface ChipTransform {
  offset_x: number;
  offset_y: number;
  scale: number;
}

export interface SlideConfig {
  show_badge: boolean;
  text_align: TextAlign;
  headline_scale: number;
  device_scale: number;
  device_offset_x?: number;
  device_offset_y: number;
  device_rotation?: number;
  secondary_offset_x?: number;
  secondary_offset_y?: number;
  secondary_scale?: number;
  copy_offset_x?: number;
  copy_offset_y?: number;
  copy_width_pct?: number | null;
  chip_transforms?: Record<string, ChipTransform>;
  show_shadow: boolean;
  highlight_word?: string;
  show_chips?: boolean;
  floating_chips?: FloatingChip[];
  show_slide_number?: boolean;
  bg_mode_override: BackgroundMode | null;
  bg_asset_id: string | null;
  bg_prompt: string;
  bg_scrim_opacity: number;
  bg_blur_px: number;
  theme_override: DeckTheme | null;
  ios_nav_title?: string;
  ios_nav_has_back?: boolean | null;
  ios_nav_crop_pct?: number | null;
}

export interface FeatureGraphicConfig {
  enabled: boolean;
  layout_variant: FeatureGraphicLayout;
  headline: string;
  highlight_word?: string;
  tagline: string;
  chips?: FloatingChip[];
  primary_screenshot_id: string | null;
  secondary_screenshot_id: string | null;
  bg_asset_id: string | null;
  bg_prompt: string;
  bg_scrim_opacity: number;
  bg_blur_px: number;
}

export interface ASOCopy {
  short_description: string;
  highlights: string[];
}

export interface ScreenshotEdgeProfile {
  top_bg_hex: string;
  bottom_bg_hex: string;
  top_status_crop_pct: number;
  bottom_nav_crop_pct: number;
  action_bar_crop_pct?: number;
  action_bar_title?: string;
  action_bar_has_back?: boolean;
  is_preframed: boolean;
}

export interface LocalizedScreenshotVariant {
  file_path: string;
  original_filename: string;
  width: number;
  height: number;
  edge_profile?: ScreenshotEdgeProfile;
  version: number;
}

export interface Screenshot {
  id: string;
  project_id: string;
  file_path: string;
  original_filename: string;
  width: number;
  height: number;
  sort_order: number;
  user_hint: string;
  edge_profile?: ScreenshotEdgeProfile;
  localized_files?: Record<string, LocalizedScreenshotVariant>;
  version: number;
  created_at: string;
}

export interface Slide {
  id: string;
  deck_id: string;
  sort_order: number;
  screenshot_id: string | null;
  secondary_screenshot_id: string | null;
  layout_variant: LayoutVariant;
  badge_text: string;
  headline: string;
  subheadline: string;
  config: SlideConfig;
  created_at: string;
  updated_at: string;
}

export interface Deck {
  id: string;
  project_id: string;
  name: string;
  language: string;
  canvas_preset: CanvasPreset;
  tone: string;
  visual_style: string;
  theme: DeckTheme;
  feature_graphic: FeatureGraphicConfig;
  aso_copy: ASOCopy;
  slides: Slide[];
  created_at: string;
  updated_at: string;
}

export interface DeckSummary {
  id: string;
  name: string;
  language: string;
  canvas_preset: CanvasPreset;
  slide_count: number;
  feature_graphic_enabled: boolean;
  updated_at: string;
}

export interface GeneratedAsset {
  id: string;
  project_id: string;
  provider: string;
  prompt: string;
  file_path: string;
  width: number;
  height: number;
  created_at: string;
}

export interface ProjectPreviewThumb {
  file_path: string;
  version: number;
}

export interface ProjectListItem {
  id: string;
  name: string;
  slug: string;
  pitch: string;
  category: string;
  extracted_palette: string[];
  screenshot_count: number;
  decks: DeckSummary[];
  preview_thumbs: ProjectPreviewThumb[];
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail {
  id: string;
  name: string;
  slug: string;
  pitch: string;
  category: string;
  extracted_palette: string[];
  screenshots: Screenshot[];
  decks: Deck[];
  generated_assets: GeneratedAsset[];
  created_at: string;
  updated_at: string;
}

export interface ProviderStatus {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  masked_hint: string;
  model: string;
  key_count: number;
  masked_keys: string[];
}

export interface AuthUser {
  id: string;
  username: string;
  created_at: string;
}

export interface AuthStatusResponse {
  setup_required: boolean;
  authenticated: boolean;
  user: AuthUser | null;
}

export interface AuthTokenResponse {
  token: string;
  user: AuthUser;
}

export interface S3StorageStatus {
  mode: 'local' | 's3';
  configured: boolean;
  source: 'db' | 'env' | 'none';
  masked_access_key: string;
  endpoint: string;
  bucket: string;
  region: string;
  use_path_style: boolean;
  key_prefix: string;
}

export interface ProvidersResponse {
  gemini: ProviderStatus;
  cloudflare: ProviderStatus;
  s3: S3StorageStatus;
}

export interface ProvidersUpdatePayload {
  gemini_api_key?: string;
  gemini_model?: string;
  clear_gemini_db_keys?: boolean;
  cloudflare_account_id?: string;
  cloudflare_api_token?: string;
  cloudflare_image_model?: string;
  storage_mode?: 'local' | 's3' | 'auto';
  aws_access_key_id?: string;
  aws_secret_access_key?: string;
  aws_default_region?: string;
  aws_bucket?: string;
  aws_endpoint?: string;
  aws_use_path_style_endpoint?: boolean;
  aws_key_prefix?: string;
  clear_s3_db_keys?: boolean;
}

export interface S3SyncResponse {
  synced_files: number;
  total_local_files: number;
  message: string;
}

export interface ProviderTestResponse {
  ok: boolean;
  provider: string;
  latency_ms: number;
  message: string;
}

export interface AnalyzeDeckPayload {
  name?: string | null;
  screenshot_ids?: string[] | null;
  language: string;
  canvas_preset: CanvasPreset;
  tone: string;
  visual_style: string;
  background_mode: BackgroundMode;
  include_feature_graphic: boolean;
  custom_brand_hex?: string | null;
  device_frame_override?: DeviceFrame | null;
  smart_frame_fit?: boolean;
}

export interface SlideCopyOption {
  badge_text: string;
  headline: string;
  highlight_word?: string;
  subheadline: string;
  callout_chips?: FloatingChip[];
}

export interface AnalyzeProgressEvent {
  step: number;
  total_steps: number;
  message: string;
}

export function formatDeckLabel(deck: { name?: string; language: string }, index: number): string {
  const trimmed = (deck.name ?? '').trim();
  if (trimmed) return trimmed;
  return `Deck ${index + 1} · ${deck.language.toUpperCase()}`;
}

export function normalizeLocale(lang?: string | null): string {
  return (lang ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 16);
}

export function resolveScreenshotForLocale(
  shot: Screenshot,
  locale?: string | null
): Screenshot {
  const norm = normalizeLocale(locale);
  if (!norm || !shot.localized_files) return shot;
  const variant = shot.localized_files[norm];
  if (!variant) return shot;
  return {
    ...shot,
    file_path: variant.file_path,
    original_filename: variant.original_filename || shot.original_filename,
    width: variant.width,
    height: variant.height,
    edge_profile: variant.edge_profile ?? shot.edge_profile,
    version: variant.version ?? shot.version,
  };
}

export function resolveScreenshotsForLocale(
  screenshots: Screenshot[],
  locale?: string | null
): Screenshot[] {
  return screenshots.map((shot) => resolveScreenshotForLocale(shot, locale));
}

export function getScreenshotLocaleStatus(
  shot: Screenshot,
  locale: string,
  baseLocale?: string
): 'localized' | 'base_native' | 'fallback' {
  const norm = normalizeLocale(locale);
  const baseNorm = normalizeLocale(baseLocale);
  const locMap = shot.localized_files ?? {};
  if (norm && locMap[norm]) {
    return 'localized';
  }
  const hasAnyOtherLocalized = Object.keys(locMap).some((k) => k !== norm);
  if (!hasAnyOtherLocalized && (!baseNorm || baseNorm === norm)) {
    return 'base_native';
  }
  return 'fallback';
}

export function getAssetUrl(filePath: string, version?: number): string {
  const cleanPath = filePath.replace(/^\/+/, '');
  const base = buildApiUrl(`/api/assets/${cleanPath}`);
  return version !== undefined ? `${base}?v=${version}` : base;
}
