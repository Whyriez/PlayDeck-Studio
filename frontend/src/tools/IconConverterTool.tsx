import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FolderArchive,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractFilesFromDataTransfer } from '../api/client';

type FitMode = 'contain' | 'cover' | 'stretch';
type BgMode = 'transparent' | 'solid' | 'gradient';

interface IconRenderOptions {
  fitMode: FitMode;
  scalePct: number;
  offsetXPct: number;
  offsetYPct: number;
  bgMode: BgMode;
  bgColor: string;
  bgSecondaryColor: string;
  gradientAngle: number;
  cornerRadius512: number;
  innerBorder: boolean;
}

const DEFAULT_OPTIONS: IconRenderOptions = {
  fitMode: 'contain',
  scalePct: 82,
  offsetXPct: 0,
  offsetYPct: 0,
  bgMode: 'solid',
  bgColor: '#FFFFFF',
  bgSecondaryColor: '#E2E8F0',
  gradientAngle: 135,
  cornerRadius512: 0,
  innerBorder: false,
};

const ICON_PACK_SIZES: Array<{ size: number; filename: string }> = [
  { size: 512, filename: 'play-store-512x512.png' },
  { size: 192, filename: 'android-xxxhdpi-192x192.png' },
  { size: 144, filename: 'android-xxhdpi-144x144.png' },
  { size: 96, filename: 'android-xhdpi-96x96.png' },
  { size: 72, filename: 'android-hdpi-72x72.png' },
  { size: 48, filename: 'android-mdpi-48x48.png' },
  { size: 32, filename: 'web-favicon-32x32.png' },
];

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  if (r === 0) {
    ctx.rect(x, y, w, h);
    ctx.closePath();
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getSourceDimensions(img: HTMLImageElement): { w: number; h: number } {
  const w = img.naturalWidth || img.width || 512;
  const h = img.naturalHeight || img.height || 512;
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

function extractClientPalette(img: HTMLImageElement): string[] {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const a = data[i + 3] ?? 0;
    if (a < 64) continue;

    // Group similar shades into 24-step buckets so crisp dominant hues surface cleanly
    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const key = `${qr},${qg},${qb}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count += 1;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const results: string[] = [];

  for (const item of sorted) {
    const avgR = item.r / item.count;
    const avgG = item.g / item.count;
    const avgB = item.b / item.count;
    const hex = `#${toHex(avgR)}${toHex(avgG)}${toHex(avgB)}`.toUpperCase();
    if (!results.includes(hex)) {
      results.push(hex);
    }
    if (results.length >= 5) break;
  }
  return results;
}

function renderIconToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement | null,
  opts: IconRenderOptions,
  targetSize: number
): void {
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scaledRadius = (opts.cornerRadius512 / 512) * targetSize;
  ctx.save();
  if (scaledRadius > 0) {
    traceRoundedRect(ctx, 0, 0, targetSize, targetSize, scaledRadius);
    ctx.clip();
  }

  if (opts.bgMode === 'solid') {
    ctx.fillStyle = opts.bgColor;
    ctx.fillRect(0, 0, targetSize, targetSize);
  } else if (opts.bgMode === 'gradient') {
    const rad = ((opts.gradientAngle - 90) * Math.PI) / 180;
    const half = targetSize / 2;
    const dx = Math.cos(rad) * half;
    const dy = Math.sin(rad) * half;
    const grad = ctx.createLinearGradient(half - dx, half - dy, half + dx, half + dy);
    grad.addColorStop(0, opts.bgColor);
    grad.addColorStop(1, opts.bgSecondaryColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetSize, targetSize);
  }

  if (img) {
    const { w: srcW, h: srcH } = getSourceDimensions(img);
    const scaleFactor = opts.scalePct / 100;
    let drawW = targetSize * scaleFactor;
    let drawH = targetSize * scaleFactor;

    if (opts.fitMode === 'contain') {
      const ratio = Math.min((targetSize * scaleFactor) / srcW, (targetSize * scaleFactor) / srcH);
      drawW = srcW * ratio;
      drawH = srcH * ratio;
    } else if (opts.fitMode === 'cover') {
      const ratio = Math.max((targetSize * scaleFactor) / srcW, (targetSize * scaleFactor) / srcH);
      drawW = srcW * ratio;
      drawH = srcH * ratio;
    }

    const offsetX = (opts.offsetXPct / 100) * targetSize;
    const offsetY = (opts.offsetYPct / 100) * targetSize;
    const drawX = (targetSize - drawW) / 2 + offsetX;
    const drawY = (targetSize - drawH) / 2 + offsetY;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  if (opts.innerBorder) {
    const lineW = Math.max(1, targetSize / 256);
    traceRoundedRect(ctx, lineW / 2, lineW / 2, targetSize - lineW, targetSize - lineW, Math.max(0, scaledRadius - lineW / 2));
    ctx.lineWidth = lineW;
    ctx.strokeStyle = opts.bgMode !== 'transparent' && opts.bgColor.toLowerCase() === '#0f172a'
      ? 'rgba(255,255,255,0.16)'
      : 'rgba(15,23,42,0.1)';
    ctx.stroke();
  }

  ctx.restore();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG icon'));
    }, 'image/png');
  });
}

function sanitizeBaseName(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'app-icon';
}

export function IconConverterTool() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [paletteSwatches, setPaletteSwatches] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [showPlayMaskPreview, setShowPlayMaskPreview] = useState(true);
  const [options, setOptions] = useState<IconRenderOptions>(DEFAULT_OPTIONS);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [exportBusy, setExportBusy] = useState<'png' | 'zip' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadImageFile = useCallback((file: File) => {
    const isSupported =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|svg)$/i.test(file.name);
    if (!isSupported) {
      setErrorMsg('Unsupported file format. Please upload PNG, JPG, WebP, or SVG.');
      return;
    }

    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = getSourceDimensions(img);
      setSourceImage(img);
      setSourceName(file.name || 'logo.png');
      setSourceDims(dims);
      setPaletteSwatches(extractClientPalette(img));
      URL.revokeObjectURL(objectUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg('Could not decode image file. Try exporting a clean PNG or SVG.');
    };
    img.src = objectUrl;
  }, []);

  // Support Ctrl+V pasting of logos directly into the tool
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = extractFilesFromDataTransfer(e.clipboardData);
      const firstImage = files.find((f) => f.type.startsWith('image/'));
      if (firstImage) {
        e.preventDefault();
        loadImageFile(firstImage);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageFile]);

  // Live deterministic 512x512 canvas render + byte size estimation
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderIconToCanvas(canvas, sourceImage, options, 512);

    let cancelled = false;
    setPreviewDataUrl(canvas.toDataURL('image/png'));
    canvas.toBlob((blob) => {
      if (!cancelled && blob) {
        setEstimatedBytes(blob.size);
      }
    }, 'image/png');

    return () => {
      cancelled = true;
    };
  }, [sourceImage, options]);

  const handleDownload512 = async () => {
    if (!sourceImage) return;
    setExportBusy('png');
    try {
      const exportCanvas = document.createElement('canvas');
      renderIconToCanvas(exportCanvas, sourceImage, options, 512);
      const blob = await canvasToPngBlob(exportCanvas);
      saveAs(blob, `${sanitizeBaseName(sourceName)}-512x512.png`);
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadPackZip = async () => {
    if (!sourceImage) return;
    setExportBusy('zip');
    try {
      const zip = new JSZip();
      for (const spec of ICON_PACK_SIZES) {
        const exportCanvas = document.createElement('canvas');
        renderIconToCanvas(exportCanvas, sourceImage, options, spec.size);
        const blob = await canvasToPngBlob(exportCanvas);
        zip.file(spec.filename, blob);
      }
      const archive = await zip.generateAsync({ type: 'blob' });
      saveAs(archive, `${sanitizeBaseName(sourceName)}-icon-pack.zip`);
    } finally {
      setExportBusy(null);
    }
  };

  const estimatedKb = estimatedBytes !== null ? (estimatedBytes / 1024).toFixed(1) : '—';
  const sizeCompliant = estimatedBytes === null || estimatedBytes <= 1024 * 1024;
  const swatchCandidates = useMemo(() => {
    const defaults = ['#FFFFFF', '#111110', '#0F172A', '#DC2626'];
    return Array.from(new Set([...paletteSwatches, ...defaults])).slice(0, 8);
  }, [paletteSwatches]);

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-semibold tracking-tight">App Icon &amp; Logo 512×512 Converter</h1>
            <span
              className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[5px] border"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--accent-focus)',
              }}
            >
              512×512 PNG
            </span>
          </div>
          <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Convert any SVG, PNG, JPG, or WebP logo into a crisp Google Play Console 512×512 icon (32-bit PNG, ≤1024 KB) or multi-DPI Android pack.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!sourceImage || exportBusy !== null}
            onClick={handleDownloadPackZip}
            className="h-9 px-3.5 rounded-[7px] border text-[13px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <FolderArchive size={14} />
            <span>{exportBusy === 'zip' ? 'Packing ZIP...' : 'Android Pack (.zip)'}</span>
          </button>

          <button
            type="button"
            disabled={!sourceImage || exportBusy !== null}
            onClick={handleDownload512}
            className="h-9 px-4 rounded-[7px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-text)',
            }}
          >
            <Download size={14} />
            <span>{exportBusy === 'png' ? 'Exporting...' : 'Download 512×512 PNG'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          className="rounded-[10px] border px-4 py-2.5 text-[13px]"
          style={{
            borderColor: 'var(--status-danger)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--status-danger)',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Live 512x512 Preview + Play Store Simulation */}
        <div className="lg:col-span-7 space-y-4">
          <div
            className="rounded-[14px] border overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {/* Preview toolbar */}
            <div
              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-subtle)' }}
            >
              <div className="flex items-center gap-2 font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {sourceImage && sourceDims ? (
                  <>
                    <CheckCircle2 size={13} style={{ color: sizeCompliant ? 'var(--status-success)' : 'var(--status-warning)' }} />
                    <span>
                      Input: {sourceDims.w}×{sourceDims.h} → Output: 512×512 px ({estimatedKb} KB)
                    </span>
                  </>
                ) : (
                  <span>Drop, paste (Ctrl+V), or select a logo below</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowSafeZone((v) => !v)}
                  className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  style={{
                    borderColor: showSafeZone ? 'var(--accent-focus)' : 'var(--border-subtle)',
                    backgroundColor: showSafeZone ? 'var(--accent-focus-soft)' : 'var(--bg-surface)',
                    color: showSafeZone ? 'var(--accent-focus)' : 'var(--text-secondary)',
                  }}
                >
                  {showSafeZone ? <Eye size={12} /> : <EyeOff size={12} />}
                  <span>Safe Zone</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPlayMaskPreview((v) => !v)}
                  className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: showPlayMaskPreview ? 'var(--accent-focus)' : 'var(--border-subtle)',
                    backgroundColor: showPlayMaskPreview ? 'var(--accent-focus-soft)' : 'var(--bg-surface)',
                    color: showPlayMaskPreview ? 'var(--accent-focus)' : 'var(--text-secondary)',
                  }}
                >
                  Play Mask Guide
                </button>
              </div>
            </div>

            {/* Canvas Stage / Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const files = extractFilesFromDataTransfer(e.dataTransfer);
                if (files[0]) loadImageFile(files[0]);
              }}
              className="stage-dotted-bg p-6 sm:p-8 flex flex-col items-center justify-center relative min-h-[380px]"
              style={{
                outline: dragOver ? '2px dashed var(--accent-focus)' : 'none',
                outlineOffset: '-10px',
              }}
            >
              {/* Checkerboard wrapper + 512px responsive canvas */}
              <div
                className="relative w-[260px] h-[260px] sm:w-[300px] sm:h-[300px] rounded-[6px] overflow-hidden border shadow-sm flex items-center justify-center"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundImage:
                    'linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.12) 75%)',
                  backgroundSize: '20px 20px',
                  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                }}
              >
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-full block"
                />

                {/* On-screen guides (never included in exported PNG) */}
                {showPlayMaskPreview && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      borderRadius: '20%',
                      border: '1.5px dashed rgba(13, 148, 136, 0.75)',
                      boxShadow: 'inset 0 0 0 9999px rgba(0, 0, 0, 0)',
                    }}
                  />
                )}
                {showSafeZone && (
                  <div
                    className="pointer-events-none absolute rounded-full"
                    style={{
                      width: '75%',
                      height: '75%',
                      border: '1.5px dashed rgba(245, 158, 11, 0.78)',
                    }}
                  />
                )}

                {!sourceImage && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center cursor-pointer"
                    style={{ backgroundColor: 'rgba(248, 248, 247, 0.82)', color: '#141413' }}
                  >
                    <ImagePlus size={26} />
                    <span className="text-[13px] font-semibold">Upload Logo / App Icon</span>
                    <span className="text-[11px] opacity-75">
                      PNG, JPG, WebP, or SVG · Drag &amp; Drop or Ctrl+V
                    </span>
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) loadImageFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-[6px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Upload size={13} />
                  <span>{sourceImage ? 'Replace Source Logo' : 'Choose Logo File'}</span>
                </button>
                {sourceName && (
                  <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {sourceName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Real-world Store Listing & Launcher Size Preview */}
          <div
            className="rounded-[14px] border p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-16 h-16 rounded-[14px] border overflow-hidden shrink-0 flex items-center justify-center"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                {previewDataUrl && sourceImage ? (
                  <img src={previewDataUrl} alt="Play Store icon preview" className="w-full h-full object-contain" />
                ) : (
                  <Sparkles size={18} style={{ color: 'var(--text-muted)' }} />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold truncate">
                  {sourceName ? sanitizeBaseName(sourceName) : 'Your App Name'}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--accent-focus)' }}>
                  Play Store Listing Preview (20% Mask)
                </div>
                <div className="font-mono-tech text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  4.9 ★ · Tools · Free
                </div>
              </div>
            </div>

            <div className="flex items-center justify-start sm:justify-end gap-4">
              {[72, 48].map((sz) => (
                <div key={sz} className="flex flex-col items-center gap-1">
                  <div
                    className="rounded-[22%] border overflow-hidden flex items-center justify-center"
                    style={{
                      width: `${sz}px`,
                      height: `${sz}px`,
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-subtle)',
                    }}
                  >
                    {previewDataUrl && sourceImage && (
                      <img src={previewDataUrl} alt="" className="w-full h-full object-contain" />
                    )}
                  </div>
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {sz}px
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Conversion Controls */}
        <div
          className="lg:col-span-5 rounded-[14px] border p-5 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Output Configuration</h2>
            <button
              type="button"
              onClick={() => setOptions(DEFAULT_OPTIONS)}
              className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>

          {/* Fit Mode */}
          <div className="space-y-1.5">
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Fit Mode
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'contain', label: 'Contain' },
                  { id: 'cover', label: 'Cover' },
                  { id: 'stretch', label: 'Stretch' },
                ] as Array<{ id: FitMode; label: string }>
              ).map((m) => {
                const active = options.fitMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, fitMode: m.id }))}
                    className="h-8 rounded-[6px] border text-[12px] font-medium cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                      color: active ? 'var(--accent-focus)' : 'var(--text-primary)',
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scale & Safe Padding */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Logo Scale
              </span>
              <span className="font-mono-tech text-[12px]">{options.scalePct}%</span>
            </div>
            <input
              type="range"
              min={35}
              max={100}
              value={options.scalePct}
              onChange={(e) => setOptions((prev) => ({ ...prev, scalePct: Number(e.target.value) }))}
              className="w-full"
            />
            <div className="flex items-center gap-1.5">
              {[
                { label: '75% Safe Zone', val: 75 },
                { label: '82% Balanced', val: 82 },
                { label: '100% Full', val: 100 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setOptions((prev) => ({ ...prev, scalePct: preset.val }))}
                  className="h-6 px-2 rounded-[5px] border font-mono-tech text-[10px] cursor-pointer"
                  style={{
                    borderColor: options.scalePct === preset.val ? 'var(--accent-focus)' : 'var(--border-subtle)',
                    color: options.scalePct === preset.val ? 'var(--accent-focus)' : 'var(--text-secondary)',
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Position Offset */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <span>Offset X</span>
                <span className="font-mono-tech">{options.offsetXPct}%</span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                value={options.offsetXPct}
                onChange={(e) => setOptions((prev) => ({ ...prev, offsetXPct: Number(e.target.value) }))}
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <span>Offset Y</span>
                <span className="font-mono-tech">{options.offsetYPct}%</span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                value={options.offsetYPct}
                onChange={(e) => setOptions((prev) => ({ ...prev, offsetYPct: Number(e.target.value) }))}
                className="w-full"
              />
            </div>
          </div>

          {/* Background Mode */}
          <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Canvas Background
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'solid', label: 'Solid' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'transparent', label: 'Transparent' },
                ] as Array<{ id: BgMode; label: string }>
              ).map((bg) => {
                const active = options.bgMode === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, bgMode: bg.id }))}
                    className="h-8 rounded-[6px] border text-[12px] font-medium cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                      color: active ? 'var(--accent-focus)' : 'var(--text-primary)',
                    }}
                  >
                    {bg.label}
                  </button>
                );
              })}
            </div>

            {options.bgMode !== 'transparent' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex items-center gap-2 h-9 px-2.5 rounded-[6px] border text-[12px] font-mono-tech" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-app)' }}>
                    <input
                      type="color"
                      value={options.bgColor}
                      onChange={(e) => setOptions((prev) => ({ ...prev, bgColor: e.target.value }))}
                      className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="truncate">{options.bgColor.toUpperCase()}</span>
                  </label>

                  {options.bgMode === 'gradient' && (
                    <label className="flex items-center gap-2 h-9 px-2.5 rounded-[6px] border text-[12px] font-mono-tech" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-app)' }}>
                      <input
                        type="color"
                        value={options.bgSecondaryColor}
                        onChange={(e) => setOptions((prev) => ({ ...prev, bgSecondaryColor: e.target.value }))}
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="truncate">{options.bgSecondaryColor.toUpperCase()}</span>
                    </label>
                  )}
                </div>

                {/* Auto-extracted + Studio color swatches */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>
                    {paletteSwatches.length > 0 ? 'Logo Swatches:' : 'Presets:'}
                  </span>
                  {swatchCandidates.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => setOptions((prev) => ({ ...prev, bgColor: hex }))}
                      className="w-5 h-5 rounded-full border cursor-pointer"
                      style={{
                        backgroundColor: hex,
                        borderColor: options.bgColor.toUpperCase() === hex ? 'var(--accent-focus)' : 'var(--border-strong)',
                        outline: options.bgColor.toUpperCase() === hex ? '2px solid var(--accent-focus)' : 'none',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Corner Shape */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Export Shape (Google Play recommends 0px Full Square)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Full Square', val: 0 },
                { label: 'Rounded 108px', val: 108 },
                { label: 'Circle', val: 256 },
              ].map((shape) => {
                const active = options.cornerRadius512 === shape.val;
                return (
                  <button
                    key={shape.val}
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, cornerRadius512: shape.val }))}
                    className="h-8 rounded-[6px] border text-[11px] font-medium cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                      color: active ? 'var(--accent-focus)' : 'var(--text-primary)',
                    }}
                  >
                    {shape.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 text-[12px] pt-1 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={options.innerBorder}
                onChange={(e) => setOptions((prev) => ({ ...prev, innerBorder: e.target.checked }))}
              />
              <span>Subtle 1px inner keyline border</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
