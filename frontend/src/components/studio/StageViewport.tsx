import { ChevronLeft, ChevronRight, Minus, Plus, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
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

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;
const ZOOM_STEPS = [0.2, 0.25, 0.35, 0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, 1.75, 2, 2.5] as const;

function clampZoom(val: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, val)) * 100) / 100;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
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
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const isBanner = selectedTarget === 'feature_graphic';
  const activeSlide = !isBanner
    ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0] ?? null
    : null;
  const activeIndex = activeSlide ? deck.slides.findIndex((s) => s.id === activeSlide.id) : -1;

  const slideDims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const dims = isBanner && viewMode === 'single' ? { width: 1024, height: 500 } : slideDims;

  const availW = Math.max(200, stageSize.width - 96);
  const availH = Math.max(200, stageSize.height - 110);
  const fitScale = Math.min(availW / dims.width, availH / dims.height, 1);
  const baseStripScale = Math.min(480 / slideDims.height, 560 / slideDims.width);

  const activeScale =
    viewMode === 'strip'
      ? zoom === 'fit'
        ? baseStripScale
        : clampZoom(zoom)
      : zoom === 'fit'
        ? fitScale
        : clampZoom(zoom);

  const activeScaleRef = useRef(activeScale);
  activeScaleRef.current = activeScale;

  const handleZoomIn = useCallback(() => {
    const current = activeScaleRef.current;
    const next = ZOOM_STEPS.find((step) => step > current + 0.01) ?? MAX_ZOOM;
    setZoom(next);
  }, [setZoom]);

  const handleZoomOut = useCallback(() => {
    const current = activeScaleRef.current;
    const next = [...ZOOM_STEPS].reverse().find((step) => step < current - 0.01) ?? MIN_ZOOM;
    setZoom(next);
  }, [setZoom]);

  useEffect(() => {
    if (viewMode === 'store_preview') return;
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
  }, [viewMode]);

  // Ctrl/Cmd + Scroll & Trackpad Pinch-to-Zoom with cursor focal preservation
  useEffect(() => {
    if (viewMode === 'store_preview') return;
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();

      const prevScale = activeScaleRef.current;
      const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
      const nextScale = clampZoom(prevScale * Math.exp(-clampedDelta * 0.0025));
      if (nextScale === prevScale) return;

      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const ratio = nextScale / prevScale;
      const targetScrollLeft = Math.max(0, (el.scrollLeft + mouseX) * ratio - mouseX);
      const targetScrollTop = Math.max(0, (el.scrollTop + mouseY) * ratio - mouseY);

      setZoom(nextScale);
      requestAnimationFrame(() => {
        const curr = stageRef.current;
        if (!curr) return;
        if (curr.scrollWidth > curr.clientWidth) {
          curr.scrollLeft = targetScrollLeft;
        }
        if (curr.scrollHeight > curr.clientHeight) {
          curr.scrollTop = targetScrollTop;
        }
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewMode, setZoom]);

  // Keyboard shortcuts (+/-/0/1) & Space hold for Pan
  useEffect(() => {
    if (viewMode === 'store_preview') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.code === 'Space') {
        if (!e.repeat) {
          setSpaceHeld(true);
        }
        e.preventDefault();
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom('fit');
      } else if (e.key === '1') {
        e.preventDefault();
        setZoom(1);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
      }
    };

    const onWindowBlur = () => {
      setSpaceHeld(false);
      setIsPanning(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [viewMode, handleZoomIn, handleZoomOut, setZoom]);

  const handleStageMouseDownCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    if (e.button === 1 || (spaceHeld && e.button === 0)) {
      e.preventDefault();
      e.stopPropagation();
      setIsPanning(true);

      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = el.scrollLeft;
      const startTop = el.scrollTop;

      const onMouseMove = (moveEv: MouseEvent) => {
        const curr = stageRef.current;
        if (!curr) return;
        curr.scrollLeft = startLeft - (moveEv.clientX - startX);
        curr.scrollTop = startTop - (moveEv.clientY - startY);
      };

      const onMouseUp = () => {
        setIsPanning(false);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    }
  };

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

  const stageCursor = isPanning ? 'grabbing' : spaceHeld ? 'grab' : undefined;
  const canZoomOut = activeScale > MIN_ZOOM + 0.005;
  const canZoomIn = activeScale < MAX_ZOOM - 0.005;
  const zoomPctLabel = `${Math.round(activeScale * 100)}%`;

  if (viewMode === 'strip') {
    const stripWidth = Math.round(slideDims.width * activeScale);
    const stripHeight = Math.round(slideDims.height * activeScale);

    return (
      <div className="flex-1 h-full relative overflow-hidden">
        <div
          ref={stageRef}
          onMouseDownCapture={handleStageMouseDownCapture}
          className="w-full h-full stage-dotted-bg overflow-auto"
          style={{ cursor: stageCursor }}
        >
          <div className="min-w-full min-h-full w-max h-max flex items-center gap-6 px-12 py-8 pb-20">
            {deck.slides.map((slide, idx) => {
              const isSelected = selectedTarget === slide.id;
              return (
                <div key={slide.id} className="shrink-0 flex flex-col items-center gap-2">
                  <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {String(idx + 1).padStart(2, '0')} · {slide.layout_variant}
                  </span>
                  <div
                    onClick={() => {
                      if (!spaceHeld) setSelectedTarget(slide.id);
                    }}
                    className="rounded-[12px] overflow-hidden cursor-pointer shadow-lg transition-transform"
                    style={{
                      width: `${stripWidth}px`,
                      height: `${stripHeight}px`,
                      outline: isSelected ? '2.5px solid var(--accent-focus)' : '1px solid var(--border-strong)',
                    }}
                  >
                    <div
                      style={{
                        width: `${slideDims.width}px`,
                        height: `${slideDims.height}px`,
                        transform: `scale(${activeScale})`,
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
        </div>

        {/* Floating Strip Zoom Control Pill */}
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 h-9 px-2.5 rounded-full border shadow-md flex items-center gap-1"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            disabled={!canZoomOut}
            onClick={handleZoomOut}
            title="Zoom Out (-)"
            className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(zoom === 'fit' ? 1 : 'fit')}
            title="Click to toggle 100% / Fit · Ctrl+Scroll to zoom · Space+Drag to pan"
            className="h-6 min-w-[46px] px-1.5 rounded-full font-mono-tech text-[11px] font-medium cursor-pointer"
            style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface-subtle)' }}
          >
            {zoomPctLabel}
          </button>
          <button
            type="button"
            disabled={!canZoomIn}
            onClick={handleZoomIn}
            title="Zoom In (+)"
            className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={() => setZoom('fit')}
            title="Fit Strip to Screen (0)"
            className="h-6 px-2 rounded-full font-mono-tech text-[11px] cursor-pointer"
            style={{
              backgroundColor: zoom === 'fit' ? 'var(--bg-surface-subtle)' : 'transparent',
              color: zoom === 'fit' ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Fit
          </button>
        </div>
      </div>
    );
  }

  // Single Slide Focus Mode
  const scaledW = Math.round(dims.width * activeScale);
  const scaledH = Math.round(dims.height * activeScale);

  return (
    <div className="flex-1 h-full relative overflow-hidden">
      <div
        ref={stageRef}
        onMouseDownCapture={handleStageMouseDownCapture}
        className="w-full h-full stage-dotted-bg overflow-auto"
        style={{ cursor: stageCursor }}
      >
        <div className="min-w-full min-h-full w-max h-max flex items-center justify-center p-12 pb-20">
          {isBanner ? (
            <div
              className="rounded-[8px] overflow-hidden shadow-2xl border shrink-0"
              style={{
                width: `${scaledW}px`,
                height: `${scaledH}px`,
                borderColor: 'var(--border-strong)',
                pointerEvents: spaceHeld ? 'none' : undefined,
              }}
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
              className="rounded-[10px] overflow-hidden shadow-2xl border shrink-0"
              style={{
                width: `${scaledW}px`,
                height: `${scaledH}px`,
                borderColor: 'var(--border-strong)',
                pointerEvents: spaceHeld ? 'none' : undefined,
              }}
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
                  canvasScale={activeScale}
                  onPatchConfig={(patcher, opts) =>
                    updateSlideLocal(
                      activeSlide.id,
                      (s) => ({ ...s, config: patcher(s.config) }),
                      opts
                    )
                  }
                  onEditField={(field, val) =>
                    updateSlideLocal(activeSlide.id, (s) => ({ ...s, [field]: val }))
                  }
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Floating Bottom Control Pill */}
      <div
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 h-9 px-3 rounded-full border shadow-md flex items-center gap-1.5 whitespace-nowrap"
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

        <div className="w-[1px] h-4 mx-0.5" style={{ backgroundColor: 'var(--border-subtle)' }} />

        <button
          type="button"
          disabled={!canZoomOut}
          onClick={handleZoomOut}
          title="Zoom Out (-)"
          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          onClick={() => setZoom(zoom === 'fit' ? 1 : 'fit')}
          title="Click to toggle 100% / Fit · Ctrl+Scroll to zoom · Space+Drag to pan"
          className="h-6 min-w-[46px] px-1.5 rounded-full font-mono-tech text-[11px] font-medium cursor-pointer"
          style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          {zoomPctLabel}
        </button>
        <button
          type="button"
          disabled={!canZoomIn}
          onClick={handleZoomIn}
          title="Zoom In (+)"
          className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-35 cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
        >
          <Plus size={13} />
        </button>

        <button
          type="button"
          onClick={() => setZoom('fit')}
          title="Fit to Viewport (0)"
          className="h-6 px-2 rounded-full font-mono-tech text-[11px] cursor-pointer"
          style={{
            backgroundColor: zoom === 'fit' ? 'var(--bg-surface-subtle)' : 'transparent',
            color: zoom === 'fit' ? 'var(--text-primary)' : 'var(--text-muted)',
          }}
        >
          Fit
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          title="Actual Size 100% (1)"
          className="h-6 px-2 rounded-full font-mono-tech text-[11px] cursor-pointer"
          style={{
            backgroundColor: zoom === 1 ? 'var(--bg-surface-subtle)' : 'transparent',
            color: zoom === 1 ? 'var(--text-primary)' : 'var(--text-muted)',
          }}
        >
          100%
        </button>

        <div className="w-[1px] h-4 mx-0.5" style={{ backgroundColor: 'var(--border-subtle)' }} />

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
