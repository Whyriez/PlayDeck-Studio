import JSZip from 'jszip';
import { Download, FileArchive, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { flushSync } from 'react-dom';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import {
  buildStoreListingMarkdown,
  downloadPngBlob,
  renderElementToExactPng,
  saveZipArchive,
} from '../../canvas/exportEngine';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { useStudioStore } from '../../store/useStudioStore';
import { CANVAS_PRESETS, type Deck, type ProjectDetail, type Slide } from '../../types/studio';

interface ExportModalProps {
  open: boolean;
  project: ProjectDetail;
  deck: Deck;
  onClose: () => void;
}

type OffscreenRenderTarget =
  | { kind: 'slide'; slide: Slide; width: number; height: number }
  | { kind: 'feature'; width: 1024; height: 500 };

export function ExportModal({ open, project, deck, onClose }: ExportModalProps) {
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const [exporting, setExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [renderTarget, setRenderTarget] = useState<OffscreenRenderTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const offscreenRef = useRef<HTMLDivElement>(null);

  if (!open) return null;

  const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const activeSlide =
    selectedTarget && selectedTarget !== 'feature_graphic'
      ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0]
      : deck.slides[0];

  const captureOffscreen = async (target: OffscreenRenderTarget): Promise<Blob> => {
    flushSync(() => {
      setRenderTarget(target);
    });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const node = offscreenRef.current?.firstElementChild as HTMLElement | null;
    if (!node) {
      throw new Error('Offscreen render container missing.');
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
    const total = deck.slides.length + (deck.feature_graphic.enabled ? 1 : 0);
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

      if (deck.feature_graphic.enabled) {
        setProgressText('Rendering Feature Graphic (1024×500)...');
        setProgressPct(Math.round((done / total) * 100));
        const fgBlob = await captureOffscreen({ kind: 'feature', width: 1024, height: 500 });
        zip.file('feature_graphic_1024x500.png', fgBlob);
        done += 1;
      }

      setProgressText('Packaging ZIP & ASO copy bundle...');
      zip.file('store_listing_copy.md', buildStoreListingMarkdown(project, deck));
      setProgressPct(100);

      await saveZipArchive(zip, `${project.slug}_${deck.language}_playstore_deck.zip`);
      setProgressText('ZIP archive ready!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div
          className="w-full max-w-md rounded-[14px] border overflow-hidden shadow-xl"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="px-5 py-4 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">Export Play Store Assets</h3>
              <p className="text-[12px] font-mono-tech mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {dims.width}×{dims.height}px · {deck.slides.length} slides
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

          <div className="p-5 space-y-3">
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
                  <div className="text-[13px] font-semibold">Export Full Play Store ZIP Bundle</div>
                  <div className="text-[11px] opacity-80">
                    All slides + Feature Graphic + store_listing_copy.md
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
                    {dims.width}×{dims.height}px
                  </div>
                </div>
              </div>
              <Download size={15} style={{ color: 'var(--text-secondary)' }} />
            </button>

            {deck.feature_graphic.enabled && (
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
                screenshots={project.screenshots}
                generatedAssets={project.generated_assets}
                showSafeZones={false}
                interactive={false}
              />
            ) : (
              <FeatureGraphicCanvas
                config={deck.feature_graphic}
                appName={project.name}
                theme={deck.theme}
                screenshots={project.screenshots}
                generatedAssets={project.generated_assets}
                interactive={false}
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
}
