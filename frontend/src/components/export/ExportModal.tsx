import JSZip from 'jszip';
import {
  Check,
  Download,
  FileArchive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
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
  formatDeckLabel,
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
  { value: 'ios_titanium', label: 'Dark Studio (iPhone / Browser Dark)' },
  { value: 'ios_light', label: 'Light Studio (iPhone / Browser Light)' },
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

function sanitizeZipSegment(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

type OffscreenRenderTarget =
  | { kind: 'slide'; targetDeck: Deck; slide: Slide; width: number; height: number }
  | { kind: 'feature'; targetDeck: Deck; width: 1024; height: 500 }
  | {
      kind: 'mockup';
      targetDeck: Deck;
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
  const [includeCopyMd, setIncludeCopyMd] = useState(true);
  const [selectedSlideIds, setSelectedSlideIds] = useState<Set<string>>(
    () => new Set(deck.slides.map((s) => s.id))
  );
  const [error, setError] = useState<string | null>(null);
  const offscreenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedSlideIds(new Set(deck.slides.map((s) => s.id)));
    setError(null);
    setProgressText('');
    setProgressPct(0);
  }, [open, deck.id, deck.slides]);

  if (!open) return null;

  const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const isSocialDeck = dims.category === 'social';
  const includeBanner = !isSocialDeck && deck.feature_graphic.enabled;

  const modalTitle = isSocialDeck
    ? 'Export Social Carousel'
    : dims.category === 'landscape'
      ? 'Export Landscape Deck'
      : 'Export Play Store Assets';

  const activeSlide =
    selectedTarget && selectedTarget !== 'feature_graphic'
      ? deck.slides.find((s) => s.id === selectedTarget) ?? deck.slides[0]
      : deck.slides[0];

  const deckScreenshots = resolveScreenshotsForLocale(project.screenshots, deck.language);

  const findScreenshot = (id?: string | null): Screenshot | null =>
    id ? deckScreenshots.find((s) => s.id === id) ?? null : null;

  const activeMockupScreenshot =
    findScreenshot(activeSlide?.screenshot_id) ?? deckScreenshots[0] ?? null;

  const selectedSlides = deck.slides.filter((s) => selectedSlideIds.has(s.id));

  const toggleSlideSelection = (slideId: string) => {
    setSelectedSlideIds((prev) => {
      const next = new Set(prev);
      if (next.has(slideId)) {
        next.delete(slideId);
      } else {
        next.add(slideId);
      }
      return next;
    });
  };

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
        targetDeck: deck,
        slide: activeSlide,
        width: dims.width,
        height: dims.height,
      });
      const idx = deck.slides.findIndex((s) => s.id === activeSlide.id);
      const filename = `${project.slug}_${String(idx + 1).padStart(2, '0')}_${activeSlide.layout_variant}.png`;
      downloadPngBlob(blob, filename);
      setProgressPct(100);
      setProgressText('Full slide PNG downloaded.');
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
      const blob = await captureOffscreen({ kind: 'feature', targetDeck: deck, width: 1024, height: 500 });
      downloadPngBlob(blob, `${project.slug}_${deck.language}_feature_graphic_1024x500.png`);
      setProgressPct(100);
      setProgressText('Feature Graphic PNG downloaded.');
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
    const total = Math.max(1, deck.slides.length + (includeBanner ? 1 : 0));
    let done = 0;

    try {
      const zip = new JSZip();
      const slidesTarget = includeCopyMd || includeBanner ? zip.folder('slides') : zip;

      for (let i = 0; i < deck.slides.length; i++) {
        const slide = deck.slides[i];
        if (!slide) continue;
        setProgressText(`Rendering full slide ${i + 1} of ${deck.slides.length}...`);
        setProgressPct(Math.round((done / total) * 100));

        const blob = await captureOffscreen({
          kind: 'slide',
          targetDeck: deck,
          slide,
          width: dims.width,
          height: dims.height,
        });
        const num = String(i + 1).padStart(2, '0');
        slidesTarget?.file(`${num}_${slide.layout_variant}.png`, blob);
        done += 1;
      }

      if (includeBanner) {
        setProgressText('Rendering Feature Graphic (1024×500)...');
        setProgressPct(Math.round((done / total) * 100));
        const fgBlob = await captureOffscreen({
          kind: 'feature',
          targetDeck: deck,
          width: 1024,
          height: 500,
        });
        zip.file('feature_graphic_1024x500.png', fgBlob);
        done += 1;
      }

      if (includeCopyMd) {
        setProgressText(isSocialDeck ? 'Packaging ZIP & caption copy...' : 'Packaging ZIP & ASO copy bundle...');
        zip.file(
          isSocialDeck ? 'caption_copy.md' : 'store_listing_copy.md',
          buildStoreListingMarkdown(project, deck)
        );
      } else {
        setProgressText('Packaging PNG ZIP archive...');
      }
      setProgressPct(100);

      await saveZipArchive(
        zip,
        `${project.slug}_${deck.language}_${isSocialDeck ? 'social_deck' : 'playstore_deck'}.zip`
      );
      setProgressText('Full slides ZIP archive ready!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportSelectedSlides = async () => {
    if (selectedSlides.length === 0) return;
    setExporting(true);
    setError(null);

    try {
      if (selectedSlides.length === 1) {
        const slide = selectedSlides[0];
        if (!slide) return;
        const slideNum = Math.max(0, deck.slides.findIndex((s) => s.id === slide.id)) + 1;
        setProgressPct(40);
        setProgressText(`Rendering Slide ${String(slideNum).padStart(2, '0')} (${dims.width}×${dims.height})...`);
        const blob = await captureOffscreen({
          kind: 'slide',
          targetDeck: deck,
          slide,
          width: dims.width,
          height: dims.height,
        });
        downloadPngBlob(
          blob,
          `${project.slug}_${String(slideNum).padStart(2, '0')}_${slide.layout_variant}.png`
        );
        setProgressPct(100);
        setProgressText('Selected slide PNG downloaded.');
        return;
      }

      const zip = new JSZip();
      for (let i = 0; i < selectedSlides.length; i++) {
        const slide = selectedSlides[i];
        if (!slide) continue;
        const slideNum = Math.max(0, deck.slides.findIndex((s) => s.id === slide.id)) + 1;
        setProgressText(`Rendering selected slide ${i + 1} of ${selectedSlides.length}...`);
        setProgressPct(Math.round((i / selectedSlides.length) * 100));

        const blob = await captureOffscreen({
          kind: 'slide',
          targetDeck: deck,
          slide,
          width: dims.width,
          height: dims.height,
        });
        zip.file(`${String(slideNum).padStart(2, '0')}_${slide.layout_variant}.png`, blob);
      }

      setProgressText('Packaging selected slides ZIP...');
      setProgressPct(100);
      await saveZipArchive(zip, `${project.slug}_${deck.language}_selected_slides.zip`);
      setProgressText(`${selectedSlides.length} selected slides ZIP ready!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Selected export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  const handleExportAllDecksZip = async () => {
    if (project.decks.length === 0) return;
    setExporting(true);
    setError(null);

    const totalItems = Math.max(
      1,
      project.decks.reduce((acc, d) => {
        const dDims = CANVAS_PRESETS[d.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
        const dBanner = dDims.category !== 'social' && d.feature_graphic.enabled;
        return acc + d.slides.length + (dBanner ? 1 : 0);
      }, 0)
    );
    let done = 0;

    try {
      const zip = new JSZip();

      for (let dIdx = 0; dIdx < project.decks.length; dIdx++) {
        const targetDeck = project.decks[dIdx];
        if (!targetDeck) continue;
        const dDims = CANVAS_PRESETS[targetDeck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
        const dIsSocial = dDims.category === 'social';
        const dBanner = !dIsSocial && targetDeck.feature_graphic.enabled;
        const folderLabel = sanitizeZipSegment(
          formatDeckLabel(targetDeck, dIdx),
          `deck_${dIdx + 1}`
        );
        const deckFolder = zip.folder(`${String(dIdx + 1).padStart(2, '0')}_${folderLabel}`);

        for (let sIdx = 0; sIdx < targetDeck.slides.length; sIdx++) {
          const slide = targetDeck.slides[sIdx];
          if (!slide) continue;
          setProgressText(
            `Deck ${dIdx + 1}/${project.decks.length} · Slide ${sIdx + 1}/${targetDeck.slides.length}...`
          );
          setProgressPct(Math.round((done / totalItems) * 100));

          const blob = await captureOffscreen({
            kind: 'slide',
            targetDeck,
            slide,
            width: dDims.width,
            height: dDims.height,
          });
          deckFolder?.file(`${String(sIdx + 1).padStart(2, '0')}_${slide.layout_variant}.png`, blob);
          done += 1;
        }

        if (dBanner) {
          setProgressText(`Deck ${dIdx + 1}/${project.decks.length} · Banner (1024×500)...`);
          setProgressPct(Math.round((done / totalItems) * 100));
          const fgBlob = await captureOffscreen({
            kind: 'feature',
            targetDeck,
            width: 1024,
            height: 500,
          });
          deckFolder?.file('feature_graphic_1024x500.png', fgBlob);
          done += 1;
        }

        if (includeCopyMd) {
          deckFolder?.file(
            dIsSocial ? 'caption_copy.md' : 'store_listing_copy.md',
            buildStoreListingMarkdown(project, targetDeck)
          );
        }
      }

      setProgressText('Packaging all decks ZIP archive...');
      setProgressPct(100);
      await saveZipArchive(zip, `${project.slug}_all_decks.zip`);
      setProgressText(`All ${project.decks.length} decks exported!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'All decks export failed');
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
    setProgressText('Rendering transparent cutout PNG...');
    try {
      const baseTheme = activeSlide?.config.theme_override ?? deck.theme;
      const resolvedFrame = resolveMockupFrame(baseTheme.device_frame, mockupFrame);
      const blob = await captureOffscreen({
        kind: 'mockup',
        targetDeck: deck,
        slide: activeSlide ?? null,
        screenshot: activeMockupScreenshot,
        frameOverride: mockupFrame,
        includeShadow: mockupShadow,
      });
      const idx = activeSlide ? Math.max(0, deck.slides.findIndex((s) => s.id === activeSlide.id)) : 0;
      const num = String(idx + 1).padStart(2, '0');
      downloadPngBlob(blob, `${project.slug}_cutout_${num}_${resolvedFrame}.png`);
      setProgressPct(100);
      setProgressText('Transparent cutout PNG downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cutout export failed');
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
        items.push({ filename: `${num}_cutout.png`, slide, screenshot: primary });
      }
      const isDualLayout =
        slide.layout_variant === 'dual_overlap' || slide.layout_variant === 'split_card_editorial';
      if (isDualLayout) {
        const secondary = findScreenshot(slide.secondary_screenshot_id);
        if (secondary) {
          items.push({ filename: `${num}b_cutout.png`, slide, screenshot: secondary });
        }
      }
    }

    if (items.length === 0) {
      deckScreenshots.forEach((shot, i) => {
        items.push({
          filename: `${String(i + 1).padStart(2, '0')}_cutout.png`,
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
        setProgressText(`Rendering cutout ${i + 1} of ${items.length}...`);
        setProgressPct(Math.round((i / items.length) * 100));

        const blob = await captureOffscreen({
          kind: 'mockup',
          targetDeck: deck,
          slide: item.slide,
          screenshot: item.screenshot,
          frameOverride: mockupFrame,
          includeShadow: mockupShadow,
        });
        zip.file(item.filename, blob);
      }

      setProgressText('Packaging transparent cutouts ZIP...');
      setProgressPct(100);
      await saveZipArchive(zip, `${project.slug}_${deck.language}_device_cutouts.zip`);
      setProgressText('Transparent cutouts ZIP ready!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cutouts ZIP export failed');
    } finally {
      setRenderTarget(null);
      setExporting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
        <div
          className="w-full max-w-lg rounded-[14px] border overflow-hidden shadow-xl max-h-[92vh] flex flex-col"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="px-5 py-4 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">{modalTitle}</h3>
              <p className="text-[12px] font-mono-tech mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {dims.shortLabel} · {dims.width}×{dims.height}px · {deck.slides.length} slides
                {includeBanner ? ' + 1024×500 Banner' : ''}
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

          <div className="p-5 space-y-4 overflow-y-auto">
            {/* Section 1: Full Slide Designs (Background + Text + Chips + Frame) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Full Slide Designs
                  </span>
                  <span
                    className="font-mono-tech text-[9.5px] px-1.5 py-0.5 rounded-[4px] border"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    BG + TEXT + FRAME
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeCopyMd}
                    disabled={exporting}
                    onChange={(e) => setIncludeCopyMd(e.target.checked)}
                    className="rounded accent-neutral-900"
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>Include copy (.md)</span>
                </label>
              </div>

              {/* Primary ZIP CTA */}
              <button
                type="button"
                disabled={exporting || deck.slides.length === 0}
                onClick={handleExportFullZip}
                className="w-full p-3.5 rounded-[10px] flex items-center justify-between cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-text)',
                }}
              >
                <div className="flex items-center gap-3 text-left">
                  <FileArchive size={18} />
                  <div>
                    <div className="text-[13px] font-semibold">
                      Export All {deck.slides.length} Slides (Full Design ZIP)
                    </div>
                    <div className="text-[11px] opacity-80">
                      {dims.ratio} · {dims.width}×{dims.height}px PNGs
                      {includeBanner ? ' + Banner' : ''}
                      {includeCopyMd ? (isSocialDeck ? ' + caption_copy.md' : ' + store_listing_copy.md') : ''}
                    </div>
                  </div>
                </div>
                {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              </button>

              {/* Single Slide + Optional Banner */}
              <div className={`grid gap-2 ${includeBanner ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  type="button"
                  disabled={exporting || !activeSlide}
                  onClick={handleExportCurrentSlide}
                  className="p-2.5 rounded-[10px] border flex items-center justify-between cursor-pointer disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                >
                  <div className="flex items-center gap-2.5 text-left min-w-0">
                    <ImageIcon size={15} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">Current Slide (PNG)</div>
                      <div className="text-[10.5px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                        Full design · {dims.width}×{dims.height}
                      </div>
                    </div>
                  </div>
                  <Download size={14} className="shrink-0 ml-1" style={{ color: 'var(--text-secondary)' }} />
                </button>

                {includeBanner && (
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportFeatureGraphic}
                    className="p-2.5 rounded-[10px] border flex items-center justify-between cursor-pointer disabled:opacity-50"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                  >
                    <div className="flex items-center gap-2.5 text-left min-w-0">
                      <ImageIcon size={15} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium truncate">Feature Graphic (PNG)</div>
                        <div className="text-[10.5px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                          1024×500px
                        </div>
                      </div>
                    </div>
                    <Download size={14} className="shrink-0 ml-1" style={{ color: 'var(--text-secondary)' }} />
                  </button>
                )}
              </div>

              {/* Pick Specific Slides */}
              {deck.slides.length > 1 && (
                <div
                  className="rounded-[10px] border p-3 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Pick Specific Slides ({selectedSlides.length}/{deck.slides.length})
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => setSelectedSlideIds(new Set(deck.slides.map((s) => s.id)))}
                        className="cursor-pointer hover:underline"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        disabled={exporting}
                        onClick={() => setSelectedSlideIds(new Set())}
                        className="cursor-pointer hover:underline"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        None
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {deck.slides.map((slide, idx) => {
                      const picked = selectedSlideIds.has(slide.id);
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          disabled={exporting}
                          onClick={() => toggleSlideSelection(slide.id)}
                          className="h-7 px-2 rounded-[6px] border font-mono-tech text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                          style={
                            picked
                              ? {
                                  backgroundColor: 'var(--accent-primary)',
                                  borderColor: 'var(--accent-primary)',
                                  color: 'var(--accent-primary-text)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-muted)',
                                }
                          }
                        >
                          {picked && <Check size={10} strokeWidth={2.5} />}
                          <span>{String(idx + 1).padStart(2, '0')}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={exporting || selectedSlides.length === 0}
                    onClick={handleExportSelectedSlides}
                    className="w-full h-8 px-3 rounded-[7px] border text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download size={13} />
                    <span>
                      {selectedSlides.length === 1
                        ? 'Download Selected Slide (PNG)'
                        : `Download Selected (${selectedSlides.length} Slides ZIP)`}
                    </span>
                  </button>
                </div>
              )}

              {/* Export All Decks in Project */}
              {project.decks.length > 1 && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportAllDecksZip}
                  className="w-full p-2.5 rounded-[10px] border flex items-center justify-between cursor-pointer disabled:opacity-50"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-app)' }}
                >
                  <div className="flex items-center gap-2.5 text-left min-w-0">
                    <Layers size={15} className="shrink-0" style={{ color: 'var(--accent-signal)' }} />
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium truncate">
                        Export All {project.decks.length} Decks in Project (ZIP)
                      </div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        All carousel parts / languages organized into folders
                      </div>
                    </div>
                  </div>
                  <Download size={14} className="shrink-0 ml-1" style={{ color: 'var(--text-secondary)' }} />
                </button>
              )}
            </div>

            {/* Section 2: Standalone Transparent Cutout Only (No Background / No Headline) */}
            <div
              className="pt-3.5 border-t space-y-2.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Device / Browser Cutout Only
                    </span>
                    <span
                      className="font-mono-tech text-[9.5px] px-1.5 py-0.5 rounded-[4px] border"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      NO BG · NO TEXT
                    </span>
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Transparent PNG of just the frame + screenshot (for Figma/Canva compositing)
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
                      <div className="text-[12px] font-medium truncate">Current Cutout</div>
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
                      <div className="text-[12px] font-medium truncate">All Cutouts</div>
                      <div className="text-[10px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
                        Transparent ZIP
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
            {(() => {
              const targetScreenshots = resolveScreenshotsForLocale(
                project.screenshots,
                renderTarget.targetDeck.language
              );

              if (renderTarget.kind === 'slide') {
                return (
                  <CanvasSlide
                    slide={renderTarget.slide}
                    deckTheme={renderTarget.targetDeck.theme}
                    canvasPreset={renderTarget.targetDeck.canvas_preset}
                    screenshots={targetScreenshots}
                    generatedAssets={project.generated_assets}
                    showSafeZones={false}
                    interactive={false}
                  />
                );
              }

              if (renderTarget.kind === 'feature') {
                return (
                  <FeatureGraphicCanvas
                    config={renderTarget.targetDeck.feature_graphic}
                    appName={project.name}
                    theme={renderTarget.targetDeck.theme}
                    screenshots={targetScreenshots}
                    generatedAssets={project.generated_assets}
                    interactive={false}
                  />
                );
              }

              const baseTheme =
                renderTarget.slide?.config.theme_override ?? renderTarget.targetDeck.theme;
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
            })()}
          </div>,
          document.body
        )}
    </>
  );
}
