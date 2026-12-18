import {
  AlertTriangle,
  Check,
  Loader2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../api/client';
import { LAYOUT_META } from '../../canvas/layouts';
import { useStudioStore } from '../../store/useStudioStore';
import { FONT_PAIRINGS } from '../../styles/fonts';
import {
  CANVAS_PRESET_LIST,
  getAssetUrl,
  type BackgroundMode,
  type ChipIcon,
  type Deck,
  type DeckTheme,
  type DecorStyle,
  type DeviceFrame,
  type FeatureGraphicLayout,
  type FloatingChip,
  type FontPairing,
  type GeneratedAsset,
  type LayoutVariant,
  type Screenshot,
  type Slide,
  type SlideCopyOption,
  type StatusBarStyle,
} from '../../types/studio';
import { contrastRatio, relativeLuminance, wcagBadge } from '../../utils/color';

type InspectorTab = 'layout' | 'content' | 'style' | 'backdrop';

const DEVICE_FRAMES: Array<{ id: DeviceFrame; label: string }> = [
  { id: 'none', label: 'None (No Frame)' },
  { id: 'ios_titanium', label: 'iPhone Titanium (iOS)' },
  { id: 'ios_light', label: 'iPhone Silver (iOS)' },
  { id: 'minimal_bezel', label: 'Minimal Bezel' },
  { id: 'pixel_modern', label: 'Pixel Modern' },
  { id: 'clay_light', label: 'Clay Light' },
  { id: 'clay_dark', label: 'Clay Dark' },
  { id: 'frameless_glass', label: 'Frameless Glass' },
];

const FEATURE_LAYOUTS: Array<{ id: FeatureGraphicLayout; label: string }> = [
  { id: 'left_copy_right_angled_phone', label: 'Left Copy + Angled Phone' },
  { id: 'center_app_badge_dual_peek', label: 'Centered + Dual Peek' },
  { id: 'minimal_editorial_banner', label: 'Swiss Split Showcase' },
];

const BG_MODES: Array<{ id: BackgroundMode; label: string }> = [
  { id: 'aurora_waves', label: 'Aurora' },
  { id: 'spotlight_stage', label: 'Spotlight' },
  { id: 'soft_mesh', label: 'Soft Mesh' },
  { id: 'editorial_dots', label: 'Dots' },
  { id: 'editorial_grid', label: 'Grid' },
  { id: 'solid', label: 'Solid' },
  { id: 'ai_backdrop', label: 'AI Backdrop' },
];

const DECOR_STYLES: Array<{ id: DecorStyle; label: string; desc: string }> = [
  { id: 'editorial_glow', label: 'Editorial Glow', desc: 'Spotlight aura & orbital rings' },
  { id: 'architectural_rings', label: 'Tech Rings', desc: 'Compass arcs & corner ticks' },
  { id: 'bento_glass', label: 'Glass & Ribbon', desc: 'Pedestal card & light ribbon' },
  { id: 'minimal', label: 'Minimal', desc: 'Subtle backlight only' },
];

const CHIP_ICON_OPTIONS: ChipIcon[] = [
  'sparkles',
  'zap',
  'shield',
  'check',
  'star',
  'trending',
  'lock',
  'bell',
  'globe',
  'layers',
  'heart',
  'clock',
];

interface InspectorPanelProps {
  projectId: string;
  deck: Deck;
  screenshots: Screenshot[];
  extractedPalette: string[];
  generatedAssets: GeneratedAsset[];
}

export function InspectorPanel({
  projectId,
  deck,
  screenshots,
  extractedPalette,
  generatedAssets,
}: InspectorPanelProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const setSelectedTarget = useStudioStore((s) => s.setSelectedTarget);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);
  const updateSlideLocal = useStudioStore((s) => s.updateSlideLocal);
  const addGeneratedAsset = useStudioStore((s) => s.addGeneratedAsset);
  const updateScreenshotsMetadata = useStudioStore((s) => s.updateScreenshotsMetadata);
  const replaceSlideFromServer = useStudioStore((s) => s.replaceSlideFromServer);
  const replaceDeckFromServer = useStudioStore((s) => s.replaceDeckFromServer);

  const [tab, setTab] = useState<InspectorTab>('layout');
  const [styleScope, setStyleScope] = useState<'deck' | 'slide'>('deck');
  const [regenLoading, setRegenLoading] = useState(false);
  const [regenOptions, setRegenOptions] = useState<SlideCopyOption[] | null>(null);
  const [bgLoading, setBgLoading] = useState(false);
  const [fitCalibrating, setFitCalibrating] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const uploadBgRef = useRef<HTMLInputElement>(null);

  const isBanner = selectedTarget === 'feature_graphic';
  const activeSlide: Slide | null = !isBanner
    ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0] ?? null
    : null;

  const effectiveTheme: DeckTheme =
    !isBanner && activeSlide?.config.theme_override ? activeSlide.config.theme_override : deck.theme;

  const updateEffectiveTheme = (patch: Partial<DeckTheme>) => {
    if (!isBanner && activeSlide && styleScope === 'slide') {
      updateSlideLocal(activeSlide.id, (s) => ({
        ...s,
        config: {
          ...s.config,
          theme_override: { ...(s.config.theme_override ?? deck.theme), ...patch },
        },
      }));
    } else {
      updateActiveDeck((d) => ({
        ...d,
        theme: { ...d.theme, ...patch },
      }));
    }
  };

  const ratio = contrastRatio(effectiveTheme.bg_primary, effectiveTheme.headline_color);
  const contrastInfo = wcagBadge(ratio);

  const handleCalibrateSmartFrameFit = async () => {
    setFitCalibrating(true);
    try {
      const updatedShots = await api.calibrateSmartFrameFit(projectId, deck.language);
      updateScreenshotsMetadata(updatedShots);
    } finally {
      setFitCalibrating(false);
    }
  };

  const renderSmartFrameControls = () => {
    const df = deck.theme.device_frame;
    if (df === 'none' || df === 'frameless_glass') return null;
    const smartOn = deck.theme.smart_frame_fit ?? true;
    const barStyle = deck.theme.status_bar_style ?? 'auto';
    const topCropAdj = deck.theme.top_crop_adjust_pct ?? 0;
    const extraTopPad = deck.theme.extra_top_pad_pct ?? 0;
    const botCropAdj = deck.theme.bottom_crop_adjust_pct ?? 0;

    return (
      <div
        className="rounded-[8px] border p-3 space-y-3"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12px] font-semibold">Smart Frame &amp; OS Fit</div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              Adapts Android/iOS bars &amp; prevents Action Bar overlap
            </div>
          </div>
          <input
            type="checkbox"
            checked={smartOn}
            onChange={(e) =>
              updateActiveDeck((d) => ({
                ...d,
                theme: { ...d.theme, smart_frame_fit: e.target.checked },
              }))
            }
            className="w-4 h-4 cursor-pointer"
          />
        </div>

        {smartOn && (
          <>
            <button
              type="button"
              disabled={fitCalibrating}
              onClick={handleCalibrateSmartFrameFit}
              className="w-full h-8 rounded-[6px] border text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              {fitCalibrating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              <span>{fitCalibrating ? 'Calibrating Screen Bars...' : 'AI Calibrate Screen Bars'}</span>
            </button>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                OS Status Bar Style
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'ios', label: 'iOS' },
                    { id: 'android', label: 'Android' },
                    { id: 'none', label: 'Blank' },
                  ] as Array<{ id: StatusBarStyle; label: string }>
                ).map((opt) => {
                  const active = barStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateActiveDeck((d) => ({
                          ...d,
                          theme: { ...d.theme, status_bar_style: opt.id },
                        }))
                      }
                      className="h-7 rounded-[5px] border text-[11px] font-medium cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent-focus)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  iOS Native Navigation Bar
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(deck.theme.ios_navbar_adapt)}
                  onChange={(e) =>
                    updateActiveDeck((d) => ({
                      ...d,
                      theme: { ...d.theme, ios_navbar_adapt: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 cursor-pointer"
                />
              </div>

              {deck.theme.ios_navbar_adapt && activeSlide && (
                <div
                  className="rounded-[6px] border p-2.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <input
                    type="text"
                    value={activeSlide.config.ios_nav_title ?? ''}
                    onChange={(e) =>
                      updateSlideLocal(activeSlide.id, (s) => ({
                        ...s,
                        config: { ...s.config, ios_nav_title: e.target.value },
                      }))
                    }
                    placeholder="iOS centered title (auto from AI)"
                    className="w-full h-7 px-2 rounded border text-[11px] outline-none"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <label className="flex items-center justify-between text-[11px] cursor-pointer">
                    <span style={{ color: 'var(--text-secondary)' }}>Show iOS Back Chevron (‹)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(activeSlide.config.ios_nav_has_back)}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, ios_nav_has_back: e.target.checked },
                        }))
                      }
                      className="w-3.5 h-3.5"
                    />
                  </label>
                  <div>
                    <div className="flex justify-between text-[10.5px] mb-0.5">
                      <span style={{ color: 'var(--text-secondary)' }}>Action Bar Cut Line</span>
                      <span className="font-mono-tech">
                        {(activeSlide.config.ios_nav_crop_pct ?? 10.6).toFixed(1)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={16}
                      step={0.2}
                      value={activeSlide.config.ios_nav_crop_pct ?? 10.6}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, ios_nav_crop_pct: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Top OS Crop Fine-Tune</span>
                  <span className="font-mono-tech">{topCropAdj >= 0 ? `+${topCropAdj.toFixed(1)}` : topCropAdj.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={6}
                  step={0.5}
                  value={topCropAdj}
                  onChange={(e) =>
                    updateActiveDeck((d) => ({
                      ...d,
                      theme: { ...d.theme, top_crop_adjust_pct: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Action Bar Breathing Space</span>
                  <span className="font-mono-tech">+{extraTopPad.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={extraTopPad}
                  onChange={(e) =>
                    updateActiveDeck((d) => ({
                      ...d,
                      theme: { ...d.theme, extra_top_pad_pct: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span style={{ color: 'var(--text-secondary)' }}>Bottom OS Crop Fine-Tune</span>
                  <span className="font-mono-tech">{botCropAdj >= 0 ? `+${botCropAdj.toFixed(1)}` : botCropAdj.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={-4}
                  max={6}
                  step={0.5}
                  value={botCropAdj}
                  onChange={(e) =>
                    updateActiveDeck((d) => ({
                      ...d,
                      theme: { ...d.theme, bottom_crop_adjust_pct: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full"
                />
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  const handleRegenerateCopy = async () => {
    if (!activeSlide) return;
    setRegenLoading(true);
    setRegenOptions(null);
    setBgError(null);
    try {
      const res = await api.regenerateSlideCopy(activeSlide.id);
      setRegenOptions(res.options);
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Copy regeneration failed');
    } finally {
      setRegenLoading(false);
    }
  };

  const handleGenerateBg = async () => {
    setBgLoading(true);
    setBgError(null);
    try {
      if (isBanner) {
        const res = await api.generateFeatureBackground(deck.id, {
          prompt: deck.feature_graphic.bg_prompt || 'clean editorial studio gradient background',
          provider: 'cloudflare',
        });
        addGeneratedAsset(res.asset);
        replaceDeckFromServer(res.deck);
      } else if (activeSlide) {
        const res = await api.generateSlideBackground(activeSlide.id, {
          prompt: activeSlide.config.bg_prompt || 'minimalist editorial studio light gradient',
          provider: 'cloudflare',
        });
        addGeneratedAsset(res.asset);
        replaceSlideFromServer(res.slide);
      }
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Backdrop generation failed');
    } finally {
      setBgLoading(false);
    }
  };

  const handleUploadCustomBg = async (file: File) => {
    setBgLoading(true);
    setBgError(null);
    try {
      const asset = await api.uploadCustomBackground(projectId, file);
      addGeneratedAsset(asset);
      if (isBanner) {
        updateActiveDeck((d) => ({
          ...d,
          feature_graphic: { ...d.feature_graphic, bg_asset_id: asset.id },
        }));
      } else if (activeSlide) {
        updateSlideLocal(activeSlide.id, (s) => ({
          ...s,
          config: { ...s.config, bg_mode_override: 'ai_backdrop', bg_asset_id: asset.id },
        }));
      }
    } catch (err) {
      setBgError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBgLoading(false);
    }
  };

  const renderColorRow = (label: string, value: string, onChange: (hex: string) => void) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={value.startsWith('#') ? value.slice(0, 7) : '#0F172A'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border-0 p-0 bg-transparent cursor-pointer"
          />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-[82px] h-7 px-2 rounded-[5px] border font-mono-tech text-[11px] outline-none"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-primary)',
            }}
          />
        </div>
      </div>
      {extractedPalette.length > 0 && (
        <div className="flex items-center gap-1">
          {extractedPalette.map((hex) => (
            <button
              key={`${label}-${hex}`}
              type="button"
              onClick={() => onChange(hex)}
              title={`Use ${hex}`}
              className="w-5 h-5 rounded-[4px] border cursor-pointer"
              style={{ backgroundColor: hex, borderColor: 'rgba(0,0,0,0.16)' }}
            />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <aside
      className="w-[320px] shrink-0 border-l h-full flex flex-col"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      {/* 4-Tab Segmented Header */}
      <div className="p-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div
          className="grid grid-cols-4 gap-1 p-1 rounded-[8px]"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          {(['layout', 'content', 'style', 'backdrop'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className="h-7 rounded-[6px] text-[12px] font-medium capitalize cursor-pointer"
              style={{
                backgroundColor: tab === t ? 'var(--bg-surface)' : 'transparent',
                color: tab === t ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: tab === t ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'layout' && (
          <>
            {isBanner ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[12px] font-semibold">Feature Graphic Layout</label>
                  <div className="space-y-1.5">
                    {FEATURE_LAYOUTS.map((item) => {
                      const active = deck.feature_graphic.layout_variant === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            updateActiveDeck((d) => ({
                              ...d,
                              feature_graphic: { ...d.feature_graphic, layout_variant: item.id },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-[8px] border text-left text-[12px] font-medium flex items-center justify-between cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                          }}
                        >
                          <span>{item.label}</span>
                          {active && <Check size={14} style={{ color: 'var(--accent-focus)' }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-semibold">Primary Screenshot</label>
                  <select
                    value={deck.feature_graphic.primary_screenshot_id ?? ''}
                    onChange={(e) =>
                      updateActiveDeck((d) => ({
                        ...d,
                        feature_graphic: { ...d.feature_graphic, primary_screenshot_id: e.target.value || null },
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-[6px] border text-[12px]"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {screenshots.map((s, i) => (
                      <option key={s.id} value={s.id}>
                        #{i + 1} · {s.original_filename}
                      </option>
                    ))}
                  </select>
                </div>

                {deck.feature_graphic.layout_variant === 'center_app_badge_dual_peek' && (
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold">Secondary Peek Screenshot</label>
                    <select
                      value={deck.feature_graphic.secondary_screenshot_id ?? ''}
                      onChange={(e) =>
                        updateActiveDeck((d) => ({
                          ...d,
                          feature_graphic: {
                            ...d.feature_graphic,
                            secondary_screenshot_id: e.target.value || null,
                          },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-[6px] border text-[12px]"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-app)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="">Same as primary</option>
                      {screenshots.map((s, i) => (
                        <option key={s.id} value={s.id}>
                          #{i + 1} · {s.original_filename}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <label className="text-[12px] font-semibold">Device Frame</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEVICE_FRAMES.map((df) => {
                      const active = deck.theme.device_frame === df.id;
                      return (
                        <button
                          key={`fg-${df.id}`}
                          type="button"
                          onClick={() =>
                            updateActiveDeck((d) => ({
                              ...d,
                              theme: { ...d.theme, device_frame: df.id },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-[6px] border text-left text-[11px] font-medium cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                          }}
                        >
                          {df.label}
                        </button>
                      );
                    })}
                  </div>
                  {renderSmartFrameControls()}
                </div>
              </div>
            ) : activeSlide ? (
              <div className="space-y-5">
                {/* Deck Resolution & Aspect Ratio */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold">Canvas Resolution &amp; Ratio</label>
                    <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Deck-wide
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CANVAS_PRESET_LIST.map((preset) => {
                      const active = deck.canvas_preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const nextSocial = preset.category === 'social';
                            updateActiveDeck((d) => ({
                              ...d,
                              canvas_preset: preset.id,
                              feature_graphic: nextSocial
                                ? { ...d.feature_graphic, enabled: false }
                                : d.feature_graphic,
                            }));
                            if (nextSocial && selectedTarget === 'feature_graphic' && deck.slides[0]) {
                              setSelectedTarget(deck.slides[0].id);
                            }
                          }}
                          className="px-2 py-1.5 rounded-[7px] border text-left cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="text-[11px] font-semibold flex items-center gap-1 truncate"
                              style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                            >
                              {active && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: 'var(--accent-signal)' }}
                                />
                              )}
                              <span className="truncate">{preset.shortLabel}</span>
                            </span>
                            <span className="font-mono-tech text-[9.5px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {preset.ratio}
                            </span>
                          </div>
                          <div className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {preset.width}×{preset.height}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[12px] font-semibold">Slide Layout (10 Variants)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LAYOUT_META.map((item) => {
                      const active = activeSlide.layout_variant === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              layout_variant: item.id as LayoutVariant,
                            }))
                          }
                          className="px-2.5 py-2 rounded-[7px] border text-left text-[11px] font-medium cursor-pointer transition-colors"
                          style={{
                            borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                            color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                          }}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Device Frame */}
                <div className="space-y-2">
                  <label className="text-[12px] font-semibold">Device Frame</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEVICE_FRAMES.map((df) => {
                      const active = deck.theme.device_frame === df.id;
                      return (
                        <button
                          key={df.id}
                          type="button"
                          onClick={() =>
                            updateActiveDeck((d) => ({
                              ...d,
                              theme: { ...d.theme, device_frame: df.id },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-[6px] border text-left text-[11px] font-medium cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                          }}
                        >
                          {df.label}
                        </button>
                      );
                    })}
                  </div>
                  {renderSmartFrameControls()}
                </div>

                {/* Screenshot Binding */}
                <div className="space-y-2">
                  <label className="text-[12px] font-semibold">Primary Screenshot</label>
                  <select
                    value={activeSlide.screenshot_id ?? ''}
                    onChange={(e) =>
                      updateSlideLocal(activeSlide.id, (s) => ({
                        ...s,
                        screenshot_id: e.target.value || null,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-[6px] border text-[12px]"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="">None</option>
                    {screenshots.map((s, i) => (
                      <option key={s.id} value={s.id}>
                        #{i + 1} · {s.original_filename}
                      </option>
                    ))}
                  </select>

                  {activeSlide.layout_variant === 'dual_overlap' && (
                    <div className="pt-1 space-y-1">
                      <label className="text-[12px] font-semibold">Secondary Screenshot</label>
                      <select
                        value={activeSlide.secondary_screenshot_id ?? ''}
                        onChange={(e) =>
                          updateSlideLocal(activeSlide.id, (s) => ({
                            ...s,
                            secondary_screenshot_id: e.target.value || null,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-[6px] border text-[12px]"
                        style={{
                          borderColor: 'var(--border-strong)',
                          backgroundColor: 'var(--bg-app)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="">Single fallback</option>
                        {screenshots.map((s, i) => (
                          <option key={s.id} value={s.id}>
                            #{i + 1} · {s.original_filename}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Geometry Sliders & Canvas Transform Controls */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Transform (or Drag on Canvas)
                    </span>
                    {((activeSlide.config.device_offset_x ?? 0) !== 0 ||
                      activeSlide.config.device_offset_y !== 0 ||
                      Math.abs(activeSlide.config.device_rotation ?? 0) > 0.05 ||
                      Math.abs(activeSlide.config.device_scale - 1) > 0.005 ||
                      (activeSlide.config.secondary_offset_x ?? 0) !== 0 ||
                      (activeSlide.config.secondary_offset_y ?? 0) !== 0 ||
                      Math.abs((activeSlide.config.secondary_scale ?? 1) - 1) > 0.005 ||
                      (activeSlide.config.copy_offset_x ?? 0) !== 0 ||
                      (activeSlide.config.copy_offset_y ?? 0) !== 0 ||
                      activeSlide.config.copy_width_pct != null ||
                      Object.keys(activeSlide.config.chip_transforms ?? {}).length > 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSlideLocal(activeSlide.id, (s) => ({
                            ...s,
                            config: {
                              ...s.config,
                              device_scale: 1,
                              device_offset_x: 0,
                              device_offset_y: 0,
                              device_rotation: 0,
                              secondary_offset_x: 0,
                              secondary_offset_y: 0,
                              secondary_scale: 1,
                              copy_offset_x: 0,
                              copy_offset_y: 0,
                              copy_width_pct: null,
                              chip_transforms: {},
                            },
                          }))
                        }
                        className="text-[11px] font-medium px-2 py-0.5 rounded border cursor-pointer"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-app)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        Reset Canvas Positions
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[12px] mb-1">
                      <span>Device Scale</span>
                      <span className="font-mono-tech">{Math.round(activeSlide.config.device_scale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={2.2}
                      step={0.02}
                      value={activeSlide.config.device_scale}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, device_scale: Number(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[12px] mb-1">
                      <span>Horizontal Offset</span>
                      <span className="font-mono-tech">{activeSlide.config.device_offset_x ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-600}
                      max={600}
                      step={5}
                      value={activeSlide.config.device_offset_x ?? 0}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, device_offset_x: Number(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[12px] mb-1">
                      <span>Vertical Offset</span>
                      <span className="font-mono-tech">{activeSlide.config.device_offset_y}px</span>
                    </div>
                    <input
                      type="range"
                      min={-600}
                      max={600}
                      step={5}
                      value={activeSlide.config.device_offset_y}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, device_offset_y: Number(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[12px] mb-1">
                      <span>Rotation</span>
                      <span className="font-mono-tech">{activeSlide.config.device_rotation ?? 0}°</span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={0.5}
                      value={activeSlide.config.device_rotation ?? 0}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, device_rotation: Number(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <label className="flex items-center justify-between text-[12px] cursor-pointer">
                    <span>Device Elevation Shadow</span>
                    <input
                      type="checkbox"
                      checked={activeSlide.config.show_shadow}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, show_shadow: e.target.checked },
                        }))
                      }
                      className="cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            ) : null}
          </>
        )}

        {tab === 'content' && (
          <div className="space-y-4">
            {isBanner ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold">Banner Headline</span>
                    <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {deck.feature_graphic.headline.length}/36
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={deck.feature_graphic.headline}
                    onChange={(e) =>
                      updateActiveDeck((d) => ({
                        ...d,
                        feature_graphic: { ...d.feature_graphic, headline: e.target.value },
                      }))
                    }
                    className="w-full p-2.5 rounded-[6px] border text-[13px] outline-none resize-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold">Banner Tagline</span>
                    <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {deck.feature_graphic.tagline.length}/70
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={deck.feature_graphic.tagline}
                    onChange={(e) =>
                      updateActiveDeck((d) => ({
                        ...d,
                        feature_graphic: { ...d.feature_graphic, tagline: e.target.value },
                      }))
                    }
                    className="w-full p-2.5 rounded-[6px] border text-[13px] outline-none resize-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </>
            ) : activeSlide ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold">Badge Pill</label>
                    <input
                      type="checkbox"
                      checked={activeSlide.config.show_badge}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, show_badge: e.target.checked },
                        }))
                      }
                      className="cursor-pointer"
                    />
                  </div>
                  {activeSlide.config.show_badge && (
                    <input
                      type="text"
                      value={activeSlide.badge_text}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({ ...s, badge_text: e.target.value }))
                      }
                      className="w-full h-8 px-2.5 rounded-[6px] border text-[12px] outline-none"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-app)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold">Headline</span>
                    <span
                      className="font-mono-tech text-[11px]"
                      style={{
                        color: activeSlide.headline.length > 42 ? 'var(--status-warning)' : 'var(--text-muted)',
                      }}
                    >
                      {activeSlide.headline.length}/42
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={activeSlide.headline}
                    onChange={(e) =>
                      updateSlideLocal(activeSlide.id, (s) => ({ ...s, headline: e.target.value }))
                    }
                    className="w-full p-2.5 rounded-[6px] border text-[13px] outline-none resize-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {/* Quick Accent Highlight Word Picker */}
                  {activeSlide.headline.trim() && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-[10px] mr-0.5" style={{ color: 'var(--text-muted)' }}>
                        Accent word:
                      </span>
                      {activeSlide.headline
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 6)
                        .map((word, wIdx) => {
                          const clean = word.replace(/[.,!?]/g, '');
                          const active =
                            (activeSlide.config.highlight_word ?? '').toLowerCase() === clean.toLowerCase();
                          return (
                            <button
                              key={`${clean}-${wIdx}`}
                              type="button"
                              onClick={() =>
                                updateSlideLocal(activeSlide.id, (s) => ({
                                  ...s,
                                  config: { ...s.config, highlight_word: active ? '' : clean },
                                }))
                              }
                              className="px-1.5 py-0.5 rounded text-[10px] border cursor-pointer"
                              style={{
                                borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                                backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                                color: active ? 'var(--accent-focus)' : 'var(--text-secondary)',
                              }}
                            >
                              {clean}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold">Subheadline</span>
                    <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {activeSlide.subheadline.length}/85
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={activeSlide.subheadline}
                    onChange={(e) =>
                      updateSlideLocal(activeSlide.id, (s) => ({ ...s, subheadline: e.target.value }))
                    }
                    className="w-full p-2.5 rounded-[6px] border text-[13px] outline-none resize-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">Alignment</label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[6px]" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      {(['left', 'center', 'right'] as const).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() =>
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, text_align: al },
                            }))
                          }
                          className="h-6 rounded-[4px] text-[11px] capitalize cursor-pointer"
                          style={{
                            backgroundColor: activeSlide.config.text_align === al ? 'var(--bg-surface)' : 'transparent',
                          }}
                        >
                          {al[0]?.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium">Headline Size</label>
                    <div className="grid grid-cols-4 gap-1 p-0.5 rounded-[6px]" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      {[
                        { label: 'S', val: 0.85 },
                        { label: 'M', val: 1.0 },
                        { label: 'L', val: 1.12 },
                        { label: 'XL', val: 1.24 },
                      ].map((sz) => (
                        <button
                          key={sz.label}
                          type="button"
                          onClick={() =>
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, headline_scale: sz.val },
                            }))
                          }
                          className="h-6 rounded-[4px] text-[11px] cursor-pointer"
                          style={{
                            backgroundColor:
                              Math.abs(activeSlide.config.headline_scale - sz.val) < 0.05
                                ? 'var(--bg-surface)'
                                : 'transparent',
                          }}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRegenerateCopy}
                  disabled={regenLoading}
                  className="w-full h-8 rounded-[6px] border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  {regenLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  Regenerate Slide Copy (AI)
                </button>

                {regenOptions && (
                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Pick an AI variation:
                    </span>
                    {regenOptions.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          updateSlideLocal(activeSlide.id, (s) => ({
                            ...s,
                            badge_text: opt.badge_text,
                            headline: opt.headline,
                            subheadline: opt.subheadline,
                            config: {
                              ...s.config,
                              highlight_word: opt.highlight_word ?? s.config.highlight_word,
                              floating_chips:
                                opt.callout_chips && opt.callout_chips.length > 0
                                  ? opt.callout_chips
                                  : s.config.floating_chips,
                            },
                          }));
                          setRegenOptions(null);
                        }}
                        className="w-full p-2.5 rounded-[8px] border text-left space-y-0.5 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                      >
                        <div className="text-[10px] font-mono-tech uppercase" style={{ color: 'var(--accent-focus)' }}>
                          {opt.badge_text}
                        </div>
                        <div className="text-[12px] font-semibold">{opt.headline}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {opt.subheadline}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Floating Callout Chips & Slide Number */}
                <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold">Floating Callout Chips</label>
                    <div className="flex items-center gap-2">
                      {(activeSlide.config.floating_chips ?? []).length < 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next: FloatingChip[] = [
                              ...(activeSlide.config.floating_chips ?? []),
                              { text: 'Cepat & Aman', icon: 'sparkles' },
                            ];
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, show_chips: true, floating_chips: next },
                            }));
                          }}
                          className="h-6 px-2 rounded border text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        >
                          <Plus size={10} />
                          Add
                        </button>
                      )}
                      <input
                        type="checkbox"
                        checked={activeSlide.config.show_chips !== false}
                        onChange={(e) =>
                          updateSlideLocal(activeSlide.id, (s) => ({
                            ...s,
                            config: { ...s.config, show_chips: e.target.checked },
                          }))
                        }
                        className="cursor-pointer"
                      />
                    </div>
                  </div>

                  {activeSlide.config.show_chips !== false &&
                    (activeSlide.config.floating_chips ?? []).map((chip, cIdx) => (
                      <div key={cIdx} className="flex items-center gap-1.5">
                        <select
                          value={chip.icon}
                          onChange={(e) => {
                            const updated = (activeSlide.config.floating_chips ?? []).map((item, idx) =>
                              idx === cIdx ? { ...item, icon: e.target.value as ChipIcon } : item
                            );
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, floating_chips: updated },
                            }));
                          }}
                          className="h-7 px-1.5 rounded-[5px] border text-[11px] w-[88px]"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-app)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {CHIP_ICON_OPTIONS.map((ic) => (
                            <option key={ic} value={ic}>
                              {ic}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={chip.text}
                          maxLength={28}
                          onChange={(e) => {
                            const updated = (activeSlide.config.floating_chips ?? []).map((item, idx) =>
                              idx === cIdx ? { ...item, text: e.target.value } : item
                            );
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, floating_chips: updated },
                            }));
                          }}
                          className="flex-1 min-w-0 h-7 px-2 rounded-[5px] border text-[11px] outline-none"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-app)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updated = (activeSlide.config.floating_chips ?? []).filter(
                              (_, idx) => idx !== cIdx
                            );
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: { ...s.config, floating_chips: updated },
                            }));
                          }}
                          className="h-7 w-7 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}

                  <label className="flex items-center justify-between text-[11px] cursor-pointer pt-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Slide Number Watermark</span>
                    <input
                      type="checkbox"
                      checked={activeSlide.config.show_slide_number !== false}
                      onChange={(e) =>
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, show_slide_number: e.target.checked },
                        }))
                      }
                      className="cursor-pointer"
                    />
                  </label>
                </div>
              </>
            ) : null}

            {/* ASO Short Description */}
            <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex justify-between text-[12px]">
                <span className="font-semibold">Play Store Short Description</span>
                <span
                  className="font-mono-tech text-[11px]"
                  style={{
                    color:
                      deck.aso_copy.short_description.length > 80
                        ? 'var(--status-danger)'
                        : 'var(--text-muted)',
                  }}
                >
                  {deck.aso_copy.short_description.length}/80
                </span>
              </div>
              <textarea
                rows={2}
                value={deck.aso_copy.short_description}
                onChange={(e) =>
                  updateActiveDeck((d) => ({
                    ...d,
                    aso_copy: { ...d.aso_copy, short_description: e.target.value },
                  }))
                }
                className="w-full p-2 rounded-[6px] border text-[12px] outline-none resize-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        )}

        {tab === 'style' && (
          <div className="space-y-4">
            {!isBanner && activeSlide && (
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[8px]"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setStyleScope('deck')}
                  className="h-7 rounded-[6px] text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: styleScope === 'deck' ? 'var(--bg-surface)' : 'transparent',
                  }}
                >
                  Apply to All Slides
                </button>
                <button
                  type="button"
                  onClick={() => setStyleScope('slide')}
                  className="h-7 rounded-[6px] text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: styleScope === 'slide' ? 'var(--bg-surface)' : 'transparent',
                  }}
                >
                  This Slide Only
                </button>
              </div>
            )}

            {!isBanner && activeSlide?.config.theme_override && styleScope === 'slide' && (
              <button
                type="button"
                onClick={() =>
                  updateSlideLocal(activeSlide.id, (s) => ({
                    ...s,
                    config: { ...s.config, theme_override: null },
                  }))
                }
                className="w-full h-7 rounded-[6px] border text-[11px] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Reset Slide to Global Deck Theme
              </button>
            )}

            {/* WCAG Contrast Badge */}
            <div
              className="p-2.5 rounded-[8px] border flex items-center justify-between"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
            >
              <div className="flex items-center gap-1.5 text-[12px]">
                <Palette size={13} />
                <span>Headline Contrast</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="font-mono-tech text-[11px] font-semibold"
                  style={{
                    color:
                      contrastInfo.level === 'low' ? 'var(--status-danger)' : 'var(--status-success)',
                  }}
                >
                  {contrastInfo.label}
                </span>
                {contrastInfo.level === 'low' && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEffectiveTheme({
                        headline_color:
                          relativeLuminance(effectiveTheme.bg_primary) < 0.4 ? '#FFFFFF' : '#111110',
                      })
                    }
                    className="px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-primary-text)',
                    }}
                  >
                    Fix
                  </button>
                )}
              </div>
            </div>

            {/* Visual Ornaments Style */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold">Visual Ornaments &amp; Glow</label>
              <div className="grid grid-cols-2 gap-1.5">
                {DECOR_STYLES.map((ds) => {
                  const active = (effectiveTheme.decor_style ?? 'editorial_glow') === ds.id;
                  return (
                    <button
                      key={ds.id}
                      type="button"
                      onClick={() => updateEffectiveTheme({ decor_style: ds.id })}
                      className="p-2 rounded-[7px] border text-left cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                      }}
                    >
                      <div className="text-[11px] font-semibold">{ds.label}</div>
                      <div className="text-[10px] leading-tight mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {ds.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Pairings */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold">Typography Pairing</label>
              <div className="space-y-1.5">
                {(Object.keys(FONT_PAIRINGS) as FontPairing[]).map((id) => {
                  const fp = FONT_PAIRINGS[id];
                  const active = effectiveTheme.font_pairing === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateEffectiveTheme({ font_pairing: id })}
                      className="w-full px-3 py-2 rounded-[8px] border text-left cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                      }}
                    >
                      <div className="text-[12px] font-semibold" style={{ fontFamily: fp.headlineFamily }}>
                        {fp.label}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {fp.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Pickers */}
            <div className="space-y-3 pt-1">
              {renderColorRow('Primary Background', effectiveTheme.bg_primary, (val) =>
                updateEffectiveTheme({ bg_primary: val })
              )}
              {renderColorRow('Secondary Gradient', effectiveTheme.bg_secondary, (val) =>
                updateEffectiveTheme({ bg_secondary: val })
              )}
              {renderColorRow('Brand Accent', effectiveTheme.accent_color, (val) =>
                updateEffectiveTheme({ accent_color: val })
              )}
              {renderColorRow('Headline Ink', effectiveTheme.headline_color, (val) =>
                updateEffectiveTheme({ headline_color: val })
              )}
              {renderColorRow('Subheadline Ink', effectiveTheme.subheadline_color, (val) =>
                updateEffectiveTheme({ subheadline_color: val })
              )}
            </div>
          </div>
        )}

        {tab === 'backdrop' && (
          <div className="space-y-4">
            {!isBanner && activeSlide && (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold">Backdrop Mode</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {BG_MODES.map((m) => {
                    const current = activeSlide.config.bg_mode_override ?? deck.theme.background_mode;
                    const active = current === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          updateSlideLocal(activeSlide.id, (s) => ({
                            ...s,
                            config: { ...s.config, bg_mode_override: m.id },
                          }))
                        }
                        className="h-8 px-2 rounded-[6px] border text-[11px] font-medium cursor-pointer"
                        style={{
                          borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI Backdrop Generator */}
            <div className="space-y-2 p-3 rounded-[10px] border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}>
              <label className="text-[12px] font-semibold">AI Backdrop Prompt (Background Only)</label>
              <textarea
                rows={3}
                value={isBanner ? deck.feature_graphic.bg_prompt : activeSlide?.config.bg_prompt ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isBanner) {
                    updateActiveDeck((d) => ({
                      ...d,
                      feature_graphic: { ...d.feature_graphic, bg_prompt: val },
                    }));
                  } else if (activeSlide) {
                    updateSlideLocal(activeSlide.id, (s) => ({
                      ...s,
                      config: { ...s.config, bg_prompt: val },
                    }));
                  }
                }}
                placeholder="Minimalist architectural studio gradient, smooth negative space..."
                className="w-full p-2 rounded-[6px] border text-[12px] outline-none resize-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />

              <button
                type="button"
                disabled={bgLoading}
                onClick={handleGenerateBg}
                className="w-full h-8 px-3 rounded-[6px] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-text)',
                }}
              >
                {bgLoading ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
                Generate Backdrop (Cloudflare FLUX)
              </button>

              <input
                ref={uploadBgRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadCustomBg(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => uploadBgRef.current?.click()}
                className="w-full h-7 rounded-[6px] border text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <Upload size={11} />
                Upload Custom Background Image
              </button>
            </div>

            {bgError && (
              <div
                className="p-2.5 rounded-[6px] border text-[11px] flex items-start gap-1.5"
                style={{ borderColor: 'var(--status-danger)', color: 'var(--status-danger)' }}
              >
                <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                <span>{bgError}</span>
              </div>
            )}

            {/* Scrim & Blur Sliders */}
            {(isBanner || activeSlide) && (
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-[12px] mb-1">
                    <span>Readability Scrim</span>
                    <span className="font-mono-tech">
                      {Math.round(
                        (isBanner
                          ? deck.feature_graphic.bg_scrim_opacity
                          : activeSlide?.config.bg_scrim_opacity ?? 0.35) * 100
                      )}
                      %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.05}
                    value={
                      isBanner
                        ? deck.feature_graphic.bg_scrim_opacity
                        : activeSlide?.config.bg_scrim_opacity ?? 0.35
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (isBanner) {
                        updateActiveDeck((d) => ({
                          ...d,
                          feature_graphic: { ...d.feature_graphic, bg_scrim_opacity: val },
                        }));
                      } else if (activeSlide) {
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, bg_scrim_opacity: val },
                        }));
                      }
                    }}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[12px] mb-1">
                    <span>Backdrop Blur</span>
                    <span className="font-mono-tech">
                      {isBanner
                        ? deck.feature_graphic.bg_blur_px
                        : activeSlide?.config.bg_blur_px ?? 0}
                      px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={2}
                    value={
                      isBanner
                        ? deck.feature_graphic.bg_blur_px
                        : activeSlide?.config.bg_blur_px ?? 0
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (isBanner) {
                        updateActiveDeck((d) => ({
                          ...d,
                          feature_graphic: { ...d.feature_graphic, bg_blur_px: val },
                        }));
                      } else if (activeSlide) {
                        updateSlideLocal(activeSlide.id, (s) => ({
                          ...s,
                          config: { ...s.config, bg_blur_px: val },
                        }));
                      }
                    }}
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {/* Generated Assets Gallery */}
            {generatedAssets.length > 0 && (
              <div className="space-y-2">
                <span className="text-[12px] font-semibold">Saved Project Backdrops</span>
                <div className="grid grid-cols-3 gap-2">
                  {generatedAssets.map((asset) => {
                    const activeId = isBanner
                      ? deck.feature_graphic.bg_asset_id
                      : activeSlide?.config.bg_asset_id;
                    const selected = activeId === asset.id;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          if (isBanner) {
                            updateActiveDeck((d) => ({
                              ...d,
                              feature_graphic: { ...d.feature_graphic, bg_asset_id: asset.id },
                            }));
                          } else if (activeSlide) {
                            updateSlideLocal(activeSlide.id, (s) => ({
                              ...s,
                              config: {
                                ...s.config,
                                bg_mode_override: 'ai_backdrop',
                                bg_asset_id: asset.id,
                              },
                            }));
                          }
                        }}
                        className="aspect-[9/14] rounded-[6px] overflow-hidden border cursor-pointer"
                        style={{
                          borderColor: selected ? 'var(--accent-focus)' : 'var(--border-subtle)',
                          outline: selected ? '2px solid var(--accent-focus)' : 'none',
                        }}
                      >
                        <img
                          src={getAssetUrl(asset.file_path)}
                          alt={asset.prompt}
                          crossOrigin="anonymous"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
