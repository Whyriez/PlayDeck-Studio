import { BackgroundLayer } from './BackgroundLayer';
import { CanvasDecorLayer } from './CanvasDecorLayer';
import { DeckThemeContext, SlideConfigContext } from './DeviceFrame';
import { FloatingChipsLayer } from './FloatingChipsLayer';
import { SLIDE_LAYOUTS } from './layouts';
import { isLandscapeScreenshot } from './layouts/metrics';
import {
  CANVAS_PRESETS,
  type CanvasPreset,
  type DeckTheme,
  type GeneratedAsset,
  type Screenshot,
  type Slide,
} from '../types/studio';

interface CanvasSlideProps {
  slide: Slide;
  deckTheme: DeckTheme;
  canvasPreset: CanvasPreset;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
  showSafeZones?: boolean;
  interactive?: boolean;
  onEditField?: (field: 'badge_text' | 'headline' | 'subheadline', value: string) => void;
}

export function CanvasSlide({
  slide,
  deckTheme,
  canvasPreset,
  screenshots,
  generatedAssets,
  showSafeZones = false,
  interactive = false,
  onEditField,
}: CanvasSlideProps) {
  const dims = CANVAS_PRESETS[canvasPreset] ?? CANVAS_PRESETS.phone_1080x1920;
  const effectiveTheme = slide.config.theme_override ?? deckTheme;
  const bgMode = slide.config.bg_mode_override ?? effectiveTheme.background_mode;
  const bgAsset = slide.config.bg_asset_id
    ? generatedAssets.find((a) => a.id === slide.config.bg_asset_id) ?? null
    : null;

  const primaryScreenshot = slide.screenshot_id
    ? screenshots.find((s) => s.id === slide.screenshot_id) ?? null
    : null;
  const secondaryScreenshot = slide.secondary_screenshot_id
    ? screenshots.find((s) => s.id === slide.secondary_screenshot_id) ?? null
    : null;

  const LayoutComponent = SLIDE_LAYOUTS[slide.layout_variant] ?? SLIDE_LAYOUTS.hero_center;
  const textZone =
    slide.layout_variant === 'hero_bottom_text' || slide.layout_variant === 'bottom_zoom_callout'
      ? 'bottom'
      : dims.isLandscape
        ? 'left'
        : 'top';

  const chips = slide.config.show_chips !== false ? slide.config.floating_chips ?? [] : [];
  const isLandscapeShot = isLandscapeScreenshot(primaryScreenshot);

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: effectiveTheme.bg_primary,
      }}
    >
      <BackgroundLayer
        theme={effectiveTheme}
        mode={bgMode}
        bgAsset={bgAsset}
        scrimOpacity={slide.config.bg_scrim_opacity}
        blurPx={slide.config.bg_blur_px}
        textZone={textZone}
      />

      <CanvasDecorLayer
        slide={slide}
        theme={effectiveTheme}
        canvasWidth={dims.width}
        canvasHeight={dims.height}
        isLandscape={dims.isLandscape}
        isLandscapeShot={isLandscapeShot}
      />

      <DeckThemeContext.Provider value={effectiveTheme}>
        <SlideConfigContext.Provider value={slide.config}>
          <LayoutComponent
            slide={slide}
            theme={effectiveTheme}
            primaryScreenshot={primaryScreenshot}
            secondaryScreenshot={secondaryScreenshot}
            bgAsset={bgAsset}
            canvasWidth={dims.width}
            canvasHeight={dims.height}
            isLandscape={dims.isLandscape}
            interactive={interactive}
            onEditField={onEditField}
          />
        </SlideConfigContext.Provider>
      </DeckThemeContext.Provider>

      {chips.length > 0 && (
        <FloatingChipsLayer
          chips={chips}
          theme={effectiveTheme}
          layout={slide.layout_variant}
          isLandscape={dims.isLandscape}
          isLandscapeShot={isLandscapeShot}
          canvasWidth={dims.width}
          canvasHeight={dims.height}
        />
      )}

      {/* Layer 4 — Safe-Zone Overlay (NEVER exported) */}
      {showSafeZones && (
        <div
          data-export-ignore="true"
          className="absolute inset-0 z-40 pointer-events-none"
          style={{
            border: '72px solid rgba(220, 38, 38, 0.08)',
          }}
        >
          <div
            className="w-full h-full rounded-[32px]"
            style={{
              border: '2px dashed rgba(220, 38, 38, 0.72)',
            }}
          />
          <div
            className="absolute bottom-6 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-[18px] font-mono-tech"
            style={{
              backgroundColor: 'rgba(220, 38, 38, 0.88)',
              color: '#FFFFFF',
            }}
          >
            SAFE ZONE ({dims.ratio} · {dims.width}×{dims.height})
          </div>
        </div>
      )}
    </div>
  );
}
