import { ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { useStudioStore } from '../../store/useStudioStore';
import { CANVAS_PRESETS, type Deck, type GeneratedAsset, type Screenshot } from '../../types/studio';
import { PlayStorePreview } from './PlayStorePreview';

interface StageViewportProps {
  deck: Deck;
  appName: string;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
}

export function StageViewport({
  deck,
  appName,
  screenshots,
  generatedAssets,
}: StageViewportProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const setSelectedTarget = useStudioStore((s) => s.setSelectedTarget);
  const viewMode = useStudioStore((s) => s.viewMode);
  const zoom = useStudioStore((s) => s.zoom);
  const setZoom = useStudioStore((s) => s.setZoom);
  const showSafeZones = useStudioStore((s) => s.showSafeZones);
  const toggleSafeZones = useStudioStore((s) => s.toggleSafeZones);
  const updateSlideLocal = useStudioStore((s) => s.updateSlideLocal);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 800, height: 700 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (viewMode === 'store_preview') {
    return (
      <div className="flex-1 h-full stage-dotted-bg overflow-hidden">
        <PlayStorePreview
          deck={deck}
          appName={appName}
          screenshots={screenshots}
          generatedAssets={generatedAssets}
        />
      </div>
    );
  }

  if (viewMode === 'strip') {
    const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
    const scale = Math.min(480 / dims.height, 560 / dims.width);
    const stripWidth = Math.round(dims.width * scale);
    const stripHeight = Math.round(dims.height * scale);

    return (
      <div className="flex-1 h-full stage-dotted-bg overflow-x-auto overflow-y-hidden flex items-center gap-6 px-10 py-6">
        {deck.slides.map((slide, idx) => {
          const isSelected = selectedTarget === slide.id;
          return (
            <div key={slide.id} className="shrink-0 flex flex-col items-center gap-2">
              <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {String(idx + 1).padStart(2, '0')} · {slide.layout_variant}
              </span>
              <div
                onClick={() => setSelectedTarget(slide.id)}
                className="rounded-[12px] overflow-hidden cursor-pointer shadow-lg transition-transform"
                style={{
                  width: `${stripWidth}px`,
                  height: `${stripHeight}px`,
                  outline: isSelected ? '2.5px solid var(--accent-focus)' : '1px solid var(--border-strong)',
                }}
              >
                <div
                  style={{
                    width: `${dims.width}px`,
                    height: `${dims.height}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                    pointerEvents: 'none',
                  }}
                >
                  <CanvasSlide
                    slide={slide}
                    deckTheme={deck.theme}
                    canvasPreset={deck.canvas_preset}
                    screenshots={screenshots}
                    generatedAssets={generatedAssets}
                    showSafeZones={showSafeZones}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Single Slide Focus Mode
  const isBanner = selectedTarget === 'feature_graphic';
  const activeSlide = !isBanner
    ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0] ?? null
    : null;
  const activeIndex = activeSlide ? deck.slides.findIndex((s) => s.id === activeSlide.id) : -1;

  const dims = isBanner
    ? { width: 1024, height: 500 }
    : CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;

  const availW = Math.max(200, stageSize.width - 96);
  const availH = Math.max(200, stageSize.height - 110);
  const fitScale = Math.min(availW / dims.width, availH / dims.height, 1);
  const activeScale = zoom === 'fit' ? fitScale : zoom;

  const scaledW = Math.round(dims.width * activeScale);
  const scaledH = Math.round(dims.height * activeScale);

  return (
    <div ref={stageRef} className="flex-1 h-full stage-dotted-bg relative overflow-auto flex items-center justify-center p-10">
      {isBanner ? (
        <div
          className="rounded-[8px] overflow-hidden shadow-2xl border"
          style={{ width: `${scaledW}px`, height: `${scaledH}px`, borderColor: 'var(--border-strong)' }}
        >
          <div
            style={{
              width: '1024px',
              height: '500px',
              transform: `scale(${activeScale})`,
              transformOrigin: 'top left',
            }}
          >
            <FeatureGraphicCanvas
              config={deck.feature_graphic}
              appName={appName}
              theme={deck.theme}
              screenshots={screenshots}
              generatedAssets={generatedAssets}
              interactive
              onEditField={(field, val) =>
                updateActiveDeck((d) => ({
                  ...d,
                  feature_graphic: { ...d.feature_graphic, [field]: val },
                }))
              }
            />
          </div>
        </div>
      ) : activeSlide ? (
        <div
          className="rounded-[10px] overflow-hidden shadow-2xl border"
          style={{ width: `${scaledW}px`, height: `${scaledH}px`, borderColor: 'var(--border-strong)' }}
        >
          <div
            style={{
              width: `${dims.width}px`,
              height: `${dims.height}px`,
              transform: `scale(${activeScale})`,
              transformOrigin: 'top left',
            }}
          >
            <CanvasSlide
              slide={activeSlide}
              deckTheme={deck.theme}
              canvasPreset={deck.canvas_preset}
              screenshots={screenshots}
              generatedAssets={generatedAssets}
              showSafeZones={showSafeZones}
              interactive
              onEditField={(field, val) =>
                updateSlideLocal(activeSlide.id, (s) => ({ ...s, [field]: val }))
              }
            />
          </div>
        </div>
      ) : null}

      {/* Floating Bottom Control Pill */}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 h-9 px-3 rounded-full border shadow-md flex items-center gap-2"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          disabled={activeIndex <= 0}
          onClick={() => {
            const prev = deck.slides[activeIndex - 1];
            if (prev) setSelectedTarget(prev.id);
          }}
          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
          title="Previous Slide"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="font-mono-tech text-[11px] px-1" style={{ color: 'var(--text-secondary)' }}>
          {isBanner
            ? 'BANNER'
            : `${String(activeIndex + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`}
        </span>
        <button
          type="button"
          disabled={activeIndex === -1 || activeIndex >= deck.slides.length - 1}
          onClick={() => {
            const next = deck.slides[activeIndex + 1];
            if (next) setSelectedTarget(next.id);
          }}
          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
          title="Next Slide"
        >
          <ChevronRight size={14} />
        </button>

        <div className="w-[1px] h-4" style={{ backgroundColor: 'var(--border-subtle)' }} />

        {(['fit', 0.35, 0.5, 0.75, 1] as const).map((preset) => {
          const isActive = zoom === preset;
          return (
            <button
              key={String(preset)}
              type="button"
              onClick={() => setZoom(preset)}
              className="h-6 px-2 rounded-full font-mono-tech text-[11px] cursor-pointer"
              style={{
                backgroundColor: isActive ? 'var(--bg-surface-subtle)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {preset === 'fit' ? 'Fit' : `${Math.round(preset * 100)}%`}
            </button>
          );
        })}

        <div className="w-[1px] h-4" style={{ backgroundColor: 'var(--border-subtle)' }} />

        <button
          type="button"
          onClick={toggleSafeZones}
          title="Toggle Play Store Safe-Zone Overlay"
          className="h-6 px-2 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          style={{
            backgroundColor: showSafeZones ? 'var(--accent-signal-soft)' : 'transparent',
            color: showSafeZones ? 'var(--accent-signal)' : 'var(--text-secondary)',
          }}
        >
          <ShieldAlert size={12} />
          Safe Zone
        </button>
      </div>
    </div>
  );
}
