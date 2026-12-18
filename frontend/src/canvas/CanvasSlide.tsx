import { useEffect, useState } from 'react';
import { BackgroundLayer } from './BackgroundLayer';
import { CanvasDecorLayer } from './CanvasDecorLayer';
import {
  CanvasInteractionContext,
  type CanvasElementId,
  type SnapGuidesState,
} from './CanvasTransformBox';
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
  type SlideConfig,
} from '../types/studio';

interface CanvasSlideProps {
  slide: Slide;
  deckTheme: DeckTheme;
  canvasPreset: CanvasPreset;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
  showSafeZones?: boolean;
  interactive?: boolean;
  canvasScale?: number;
  onPatchConfig?: (
    patcher: (cfg: SlideConfig) => SlideConfig,
    opts?: { pushHistory?: boolean; persist?: boolean }
  ) => void;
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
  canvasScale = 1,
  onPatchConfig,
  onEditField,
}: CanvasSlideProps) {
  const [selectedElement, setSelectedElement] = useState<CanvasElementId | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuidesState>({
    verticalCenter: false,
    horizontalCenter: false,
  });

  useEffect(() => {
    setSelectedElement(null);
  }, [slide.id]);

  // Arrow-key micro-nudging (4px, 20px with Shift) & Escape deselection
  useEffect(() => {
    if (!interactive || !selectedElement || !onPatchConfig) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setSelectedElement(null);
        return;
      }

      let dx = 0;
      let dy = 0;
      const step = e.shiftKey ? 20 : 4;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else return;

      e.preventDefault();
      onPatchConfig(
        (cfg) => {
          if (selectedElement === 'device') {
            return {
              ...cfg,
              device_offset_x: Math.max(-1200, Math.min(1200, (cfg.device_offset_x ?? 0) + dx)),
              device_offset_y: Math.max(-1200, Math.min(1200, (cfg.device_offset_y ?? 0) + dy)),
            };
          }
          if (selectedElement === 'secondary_device') {
            return {
              ...cfg,
              secondary_offset_x: Math.max(-1200, Math.min(1200, (cfg.secondary_offset_x ?? 0) + dx)),
              secondary_offset_y: Math.max(-1200, Math.min(1200, (cfg.secondary_offset_y ?? 0) + dy)),
            };
          }
          if (selectedElement === 'copy') {
            return {
              ...cfg,
              copy_offset_x: Math.max(-1200, Math.min(1200, (cfg.copy_offset_x ?? 0) + dx)),
              copy_offset_y: Math.max(-1200, Math.min(1200, (cfg.copy_offset_y ?? 0) + dy)),
            };
          }
          if (selectedElement.startsWith('chip_')) {
            const curr = cfg.chip_transforms?.[selectedElement] ?? {
              offset_x: 0,
              offset_y: 0,
              scale: 1,
            };
            return {
              ...cfg,
              chip_transforms: {
                ...(cfg.chip_transforms ?? {}),
                [selectedElement]: {
                  ...curr,
                  offset_x: Math.max(-1400, Math.min(1400, curr.offset_x + dx)),
                  offset_y: Math.max(-1400, Math.min(1400, curr.offset_y + dy)),
                },
              },
            };
          }
          return cfg;
        },
        { pushHistory: !e.repeat, persist: true }
      );
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactive, selectedElement, onPatchConfig]);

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
      onMouseDown={() => {
        if (interactive) setSelectedElement(null);
      }}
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

      <CanvasInteractionContext.Provider
        value={{
          inSlideCanvas: true,
          interactive,
          canvasScale,
          selectedElement,
          setSelectedElement,
          setSnapGuides,
          onPatchConfig,
        }}
      >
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
            chipTransforms={slide.config.chip_transforms}
          />
        )}
      </CanvasInteractionContext.Provider>

      {/* Alignment Snap Guides (NEVER exported) */}
      {interactive && snapGuides.verticalCenter && (
        <div
          data-export-ignore="true"
          className="absolute inset-y-0 left-1/2 -translate-x-1/2 pointer-events-none z-50"
          style={{ width: '2px', backgroundColor: 'var(--accent-signal)', opacity: 0.85 }}
        />
      )}
      {interactive && snapGuides.horizontalCenter && (
        <div
          data-export-ignore="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 pointer-events-none z-50"
          style={{ height: '2px', backgroundColor: 'var(--accent-signal)', opacity: 0.85 }}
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
