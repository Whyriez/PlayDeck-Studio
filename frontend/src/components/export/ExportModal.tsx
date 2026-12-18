import JSZip from 'jszip';
import { Download, FileArchive, Image as ImageIcon, Loader2, Smartphone, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flushSync } from 'react-dom';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import { DeckThemeContext, DeviceFrame, SlideConfigContext } from '../../canvas/DeviceFrame';
import {
  buildStoreListingMarkdown,
  downloadPngBlob,
  renderElementToExactPng,
  renderElementToTransparentPng,
  saveZipArchive,
} from '../../canvas/exportEngine';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { useStudioStore } from '../../store/useStudioStore';
import {
  CANVAS_PRESETS,
  resolveScreenshotsForLocale,
  type Deck,
  type DeckTheme,
  type DeviceFrame as DeviceFrameType,
  type ProjectDetail,
  type Screenshot,
  type Slide,
} from '../../types/studio';

interface ExportModalProps {
  open: boolean;
  project: ProjectDetail;
  deck: Deck;
  onClose: () => void;
}

type MockupFrameChoice = 'deck' | Exclude<DeviceFrameType, 'none'>;

interface MockupExportItem {
  filename: string;
  slide: Slide | null;
  screenshot: Screenshot;
}

const MOCKUP_FRAME_OPTIONS: Array<{ value: MockupFrameChoice; label: string }> = [
  { value: 'deck', label: 'Follow Deck / Slide Frame' },
  { value: 'ios_titanium', label: 'iPhone Pro (Titanium Dark)' },
  { value: 'ios_light', label: 'iPhone Pro (Silver / Light)' },
  { value: 'pixel_modern', label: 'Android / Pixel Modern' },
  { value: 'minimal_bezel', label: 'Minimal Dark Bezel' },
  { value: 'clay_light', label: 'Clay White Editorial' },
  { value: 'clay_dark', label: 'Clay Matte Dark' },
  { value: 'frameless_glass', label: 'Frameless Rounded Glass' },
];

function resolveMockupFrame(
  slideFrame: DeviceFrameType,
  override: MockupFrameChoice
): Exclude<DeviceFrameType, 'none'> {
  if (override !== 'deck') return override;
  return slideFrame === 'none' ? 'ios_titanium' : slideFrame;
}

type OffscreenRenderTarget =
  | { kind: 'slide'; slide: Slide; width: number; height: number }
  | { kind: 'feature'; width: 1024; height: 500 }
  | {
      kind: 'mockup';
      slide: Slide | null;
      screenshot: Screenshot;
      frameOverride: MockupFrameChoice;
      includeShadow: boolean;
    };

export function ExportModal({ open, project, deck, onClose }: ExportModalProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const [exporting, setExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [renderTarget, setRenderTarget] = useState<OffscreenRenderTarget | null>(null);
  const [mockupFrame, setMockupFrame] = useState<MockupFrameChoice>('deck');
  const [mockupShadow, setMockupShadow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offscreenRef = useRef<HTMLDivElement>(null);

  if (!open) return null;

  const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const isSocialDeck = dims.category === 'social';
  const includeBanner = !isSocialDeck && deck.feature_graphic.enabled;
  const activeSlide =
    selectedTarget && selectedTarget !== 'feature_graphic'
      ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0]
      : deck.slides[0];

  const deckScreenshots = resolveScreenshotsForLocale(project.screenshots, deck.language);

  const findScreenshot = (id?: string | null): Screenshot | null =>
    id ? deckScreenshots.find((s) => s.id === id) ?? null : null;

  const activeMockupScreenshot =
    findScreenshot(activeSlide?.screenshot_id) ?? deckScreenshots[0] ?? null;

  const captureOffscreen = async (target: OffscreenRenderTarget): Promise<Blob> => {
    flushSync(() => {
      setRenderTarget(target);
    });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const node = offscreenRef.current?.firstElementChild as HTMLElement | null;
    if (!node) {
      throw new Error('Offscreen render container missing.');
    }
    if (target.kind === 'mockup') {
      return await renderElementToTransparentPng(node);
    }
    return await renderElementToExactPng(node, target.width, target.height);
  };

  const handleExportCurrentSlide = async () => {
    if (!activeSlide) return;
    setExporting(true);
    setError(null);
    setProgressPct(40);
    setProgressText(`Rendering ${dims.width}×${dims.height} PNG...`);
    try {
      const blob = await captureOffscreen({
        kind: 'slide',
        slide: activeSlide,
        width: dims.width,
        height: dims.height,
      });
      const idx = deck.slides.findIndex((s) => s.id === activeSlide.id);
      const filename = `${project.slug}_${String(idx + 1).padStart(2, '0')}_${activeSlide.layout_variant}.png`;
      downloadPngBlob(blob, filename);
      setProgressPct(100);
      setProgressText('Download started.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportFeatureGraphic = async () => {
    setExporting(true);
    setError(null);
    setProgressPct(40);
    setProgressText('Rendering Feature Graphic (1024×500)...');
    try {
      const blob = await captureOffscreen({ kind: 'feature', width: 1024, height: 500 });
      downloadPngBlob(blob, `${project.slug}_${deck.language}_feature_graphic_1024x500.png`);
      setProgressPct(100);
      setProgressText('Download started.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportFullZip = async () => {
    setExporting(true);
    setError(null);
    const total = deck.slides.length + (includeBanner ? 1 : 0);
    let done = 0;

    try {
      const zip = new JSZip();
      const slidesFolder = zip.folder('slides');

      for (let i = 0; i < deck.slides.length; i++) {
        const slide = deck.slides[i];
        if (!slide) continue;
        setProgressText(`Rendering slide ${i + 1} of ${deck.slides.length}...`);
        setProgressPct(Math.round((done / total) * 100));

        const blob = await captureOffscreen({
          kind: 'slide',
          slide,
          width: dims.width,
          height: dims.height,
        });
        const num = String(i + 1).padStart(2, '0');
        slidesFolder?.file(`${num}_${slide.layout_variant}.png`, blob);
        done += 1;
      }

      if (includeBanner) {
        setProgressText('Rendering Feature Graphic (1024×500)...');
        setProgressPct(Math.round((done / total) * 100));
        const fgBlob = await captureOffscreen({ kind: 'feature', width: 1024, height: 500 });
        zip.file('feature_graphic_1024x500.png', fgBlob);
        done += 1;
      }

      setProgressText(isSocialDeck ? 'Packaging ZIP & caption copy...' : 'Packaging ZIP & ASO copy bundle...');
      zip.file(isSocialDeck ? 'caption_copy.md' : 'store_listing_copy.md', buildStoreListingMarkdown(project, deck));
      setProgressPct(100);

      await saveZipArchive(
        zip,
        `${project.slug}_${deck.language}_${isSocialDeck ? 'social_deck' : 'playstore_deck'}.zip`
      );
      setProgressText('ZIP archive ready!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportCurrentMockup = async () => {
    if (!activeMockupScreenshot) return;
    setExporting(true);
    setError(null);
    setProgressPct(40);
    setProgressText('Rendering transparent framed device mockup...');
    try {
      const baseTheme = activeSlide?.config.theme_override ?? deck.theme;
      const resolvedFrame = resolveMockupFrame(baseTheme.device_frame, mockupFrame);
      const blob = await captureOffscreen({
        kind: 'mockup',
        slide: activeSlide ?? null,
        screenshot: activeMockupScreenshot,
        frameOverride: mockupFrame,
        includeShadow: mockupShadow,
      });
      const idx = activeSlide ? Math.max(0, deck.slides.findIndex((s) => s.id === activeSlide.id)) : 0;
      const num = String(idx + 1).padStart(2, '0');
      downloadPngBlob(blob, `${project.slug}_mockup_${num}_${resolvedFrame}.png`);
      setProgressPct(100);
      setProgressText('Transparent mockup PNG downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mockup export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportAllMockupsZip = async () => {
    const items: MockupExportItem[] = [];
    for (let i = 0; i < deck.slides.length; i++) {
      const slide = deck.slides[i];
      if (!slide) continue;
      const num = String(i + 1).padStart(2, '0');
      const primary = findScreenshot(slide.screenshot_id);
      if (primary) {
        items.push({ filename: `${num}_mockup.png`, slide, screenshot: primary });
      }
      const isDualLayout =
        slide.layout_variant === 'dual_overlap' || slide.layout_variant === 'split_card_editorial';
      if (isDualLayout) {
        const secondary = findScreenshot(slide.secondary_screenshot_id);
        if (secondary) {
          items.push({ filename: `${num}b_mockup.png`, slide, screenshot: secondary });
        }
      }
    }

    if (items.length === 0) {
      deckScreenshots.forEach((shot, i) => {
        items.push({
          filename: `${String(i + 1).padStart(2, '0')}_mockup.png`,
          slide: null,
          screenshot: shot,
        });
      });
    }

    if (items.length === 0) {
      setError('No screenshots available to export.');
      return;
    }

    setExporting(true);
    setError(null);
    try {
      const zip = new JSZip();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item) continue;
        setProgressText(`Rendering framed mockup ${i + 1} of ${items.length}...`);
        setProgressPct(Math.round((i / items.length) * 100));

        const blob = await captureOffscreen({
          kind: 'mockup',
          slide: item.slide,
          screenshot: item.screenshot,
          frameOverride: mockupFrame,
          includeShadow: mockupShadow,
        });
        zip.file(item.filename, blob);
      }

      setProgressText('Packaging transparent mockups ZIP...');
      setProgressPct(100);
      await saveZipArchive(zip, `${project.slug}_${deck.language}_device_mockups.zip`);
      setProgressText('Transparent mockups ZIP ready!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mockups ZIP export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div
          className="w-full max-w-md rounded-[14px] border overflow-hidden shadow-xl max-h-[92vh] flex flex-col"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="px-5 py-4 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">Export Play Store Assets</h3>
              <p className="text-[12px] font-mono-tech mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {dims.shortLabel} · {dims.width}×{dims.height}px · {deck.slides.length} slides
                {deck.feature_graphic.enabled ? ' + 1024×500 Banner' : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={exporting}
              onClick={onClose}
              className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={15} />
            </button>
          </div>

          <div className="p-5 space-y-3 overflow-y-auto">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportFullZip}
              className="w-full p-3.5 rounded-[10px] flex items-center justify-between cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-text)',
              }}
            >
              <div className="flex items-center gap-3 text-left">
                <FileArchive size={18} />
                <div>
                  <div className="text-[13px] font-semibold">
                    {isSocialDeck ? 'Export Social Carousel ZIP Bundle' : 'Export Full Play Store ZIP Bundle'}
                  </div>
                  <div className="text-[11px] opacity-80">
                    {isSocialDeck
                      ? `All ${deck.slides.length} slides (${dims.ratio} · ${dims.width}×${dims.height}) + caption_copy.md`
                      : includeBanner
                        ? 'All slides + Feature Graphic + store_listing_copy.md'
                        : 'All slides + store_listing_copy.md'}
                  </div>
                </div>
              </div>
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            </button>

            <button
              type="button"
              disabled={exporting || !activeSlide}
              onClick={handleExportCurrentSlide}
              className="w-full p-3 rounded-[10px] border flex items-center justify-between cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
            >
              <div className="flex items-center gap-3 text-left">
                <ImageIcon size={16} style={{ color: 'var(--text-secondary)' }} />
                <div>
                  <div className="text-[13px] font-medium">Export Current Slide (PNG)</div>
                  <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                    {dims.ratio} · {dims.width}×{dims.height}px
                  </div>
                </div>
              </div>
              <Download size={15} style={{ color: 'var(--text-secondary)' }} />
            </button>

            {includeBanner && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportFeatureGraphic}
                className="w-full p-3 rounded-[10px] border flex items-center justify-between cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
              >
                <div className="flex items-center gap-3 text-left">
                  <ImageIcon size={16} style={{ color: 'var(--text-secondary)' }} />
                  <div>
                    <div className="text-[13px] font-medium">Export Feature Graphic (PNG)</div>
                    <div className="text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                      1024×500px
                    </div>
                  </div>
                </div>
                <Download size={15} style={{ color: 'var(--text-secondary)' }} />
              </button>
            )}

            {/* Standalone Device Frame + Screen Only (Transparent Cutout) */}
            <div
              className="pt-3 mt-1 border-t space-y-2.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Device Frame + Screen Only
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Transparent PNG cutout without slide background or text
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={mockupShadow}
                    disabled={exporting}
                    onChange={(e) => setMockupShadow(e.target.checked)}
                    className="rounded accent-neutral-900"
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>Shadow</span>
                </label>
              </div>

              <select
                value={mockupFrame}
                disabled={exporting}
                onChange={(e) => setMockupFrame(e.target.value as MockupFrameChoice)}
                className="w-full h-8 px-2.5 rounded-[8px] border text-[12px] cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              >
                {MOCKUP_FRAME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={exporting || !activeMockupScreenshot}
                  onClick={handleExportCurrentMockup}
                  className="p-2.5 rounded-[10px] border flex items-center justify-between cursor-pointer disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                >
                  <div className="flex items-center gap-2 text-left min-w-0">
                    <Smartphone size={15} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">Current Frame</div>
                      <div className="text-[10px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                        Transparent PNG
                      </div>
                    </div>
                  </div>
                  <Download size={14} className="shrink-0 ml-1" style={{ color: 'var(--text-secondary)' }} />
                </button>

                <button
                  type="button"
                  disabled={exporting || deckScreenshots.length === 0}
                  onClick={handleExportAllMockupsZip}
                  className="p-2.5 rounded-[10px] border flex items-center justify-between cursor-pointer disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                >
                  <div className="flex items-center gap-2 text-left min-w-0">
                    <FileArchive size={15} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium truncate">All Frames</div>
                      <div className="text-[10px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                        ZIP · PNGs
                      </div>
                    </div>
                  </div>
                  <Download size={14} className="shrink-0 ml-1" style={{ color: 'var(--text-secondary)' }} />
                </button>
              </div>
            </div>

            {(exporting || progressText) && (
              <div className="pt-2 space-y-1.5">
                <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <span>{progressText}</span>
                  <span className="font-mono-tech">{progressPct}%</span>
                </div>
                <div
                  className="h-1.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
                  <div
                    className="h-full transition-all duration-200"
                    style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-focus)' }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-[12px]" style={{ color: 'var(--status-danger)' }}>
                {error}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Offscreen 1:1 Unscaled Render Host (NEVER display:none or visibility:hidden) */}
      {renderTarget &&
        createPortal(
          <div
            ref={offscreenRef}
            style={{
              position: 'fixed',
              left: '-99999px',
              top: 0,
              pointerEvents: 'none',
              opacity: 1,
              zIndex: -1,
            }}
          >
            {renderTarget.kind === 'slide' ? (
              <CanvasSlide
                slide={renderTarget.slide}
                deckTheme={deck.theme}
                canvasPreset={deck.canvas_preset}
                screenshots={deckScreenshots}
                generatedAssets={project.generated_assets}
                showSafeZones={false}
                interactive={false}
              />
            ) : renderTarget.kind === 'feature' ? (
              <FeatureGraphicCanvas
                config={deck.feature_graphic}
                appName={project.name}
                theme={deck.theme}
                screenshots={deckScreenshots}
                generatedAssets={project.generated_assets}
                interactive={false}
              />
            ) : (
              (() => {
                const baseTheme = renderTarget.slide?.config.theme_override ?? deck.theme;
                const resolvedFrame = resolveMockupFrame(
                  baseTheme.device_frame,
                  renderTarget.frameOverride
                );
                const effectiveTheme: DeckTheme =
                  resolvedFrame === baseTheme.device_frame
                    ? baseTheme
                    : { ...baseTheme, device_frame: resolvedFrame };
                const mockupWidth =
                  renderTarget.screenshot.width > renderTarget.screenshot.height ? 1440 : 960;

                return (
                  <div
                    style={{
                      display: 'inline-block',
                      padding: renderTarget.includeShadow ? '72px 96px 124px 96px' : '10px',
                      backgroundColor: 'transparent',
                    }}
                  >
                    <DeckThemeContext.Provider value={effectiveTheme}>
                      <SlideConfigContext.Provider value={renderTarget.slide?.config ?? null}>
                        <DeviceFrame
                          frame={resolvedFrame}
                          screenshot={renderTarget.screenshot}
                          width={mockupWidth}
                          showShadow={renderTarget.includeShadow}
                          bgPrimaryHex={effectiveTheme.bg_primary}
                        />
                      </SlideConfigContext.Provider>
                    </DeckThemeContext.Provider>
                  </div>
                );
              })()
            )}
          </div>,
          document.body
        )}
    </>
  );
}
