import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FolderUp,
  GripVertical,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { analyzeProjectStream, api, extractFilesFromDataTransfer } from '../api/client';
import { TopBar } from '../components/layout/TopBar';
import { ProviderSettingsModal } from '../components/settings/ProviderSettingsModal';
import {
  CANVAS_PRESET_LIST,
  getAssetUrl,
  getScreenshotLocaleStatus,
  resolveScreenshotsForLocale,
  type BackgroundMode,
  type CanvasPreset,
  type DeviceFrame,
  type ProjectDetail,
  type Screenshot,
} from '../types/studio';

interface SortableShotProps {
  shot: Screenshot;
  index: number;
  onHintChange: (id: string, hint: string) => void;
  onReplace: (id: string, file: File) => void;
  onRemove: (id: string) => void;
}

function SortableScreenshotCard({ shot, index, onHintChange, onReplace, onRemove }: SortableShotProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: shot.id });
  const fileRef = useRef<HTMLInputElement>(null);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    backgroundColor: 'var(--bg-surface)',
    borderColor: 'var(--border-subtle)',
  };

  return (
    <div ref={setNodeRef} style={style} className="rounded-[10px] border p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex items-center gap-1.5 text-[12px] font-mono-tech cursor-grab"
          style={{ color: 'var(--text-secondary)' }}
        >
          <GripVertical size={14} />
          <span>{String(index + 1).padStart(2, '0')}</span>
        </button>
        <span
          className="font-mono-tech text-[11px] px-1.5 py-0.5 rounded-[4px]"
          style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--text-secondary)' }}
        >
          {shot.width}×{shot.height}
        </span>
      </div>

      <div
        className="h-44 rounded-[8px] border overflow-hidden flex items-center justify-center p-2"
        style={{ backgroundColor: 'var(--bg-canvas-stage)', borderColor: 'var(--border-subtle)' }}
      >
        <img
          src={getAssetUrl(shot.file_path, shot.version)}
          alt={shot.original_filename}
          crossOrigin="anonymous"
          className="max-h-full max-w-full object-contain rounded-[4px]"
        />
      </div>

      <input
        type="text"
        value={shot.user_hint}
        onChange={(e) => onHintChange(shot.id, e.target.value)}
        placeholder="Screen hint (e.g. Home dashboard)"
        className="h-8 px-2.5 rounded-[6px] border text-[12px] outline-none"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-app)',
          color: 'var(--text-primary)',
        }}
      />

      <div className="flex items-center justify-between gap-1.5">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onReplace(shot.id, file);
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex-1 h-7 px-2 rounded-[6px] border text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <RefreshCw size={11} />
          Replace File
        </button>
        <button
          type="button"
          onClick={() => onRemove(shot.id)}
          title="Remove screenshot"
          className="h-7 w-7 rounded-[6px] border flex items-center justify-center cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
        >
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}

const ANALYSIS_STEPS = [
  'Preparing screenshots & extracting color palette...',
  'Analyzing UI screens & crafting ASO story arc (Gemini Vision)...',
  'Mapping layouts & device compositions...',
  'Generating background layers...',
  'Finalizing studio workspace...',
];

export function IntakePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const dropInputRef = useRef<HTMLInputElement>(null);
  const batchLocaleInputRef = useRef<HTMLInputElement>(null);

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [appName, setAppName] = useState('');
  const [pitch, setPitch] = useState('');
  const [language, setLanguage] = useState<'id' | 'en'>('id');
  const [canvasPreset, setCanvasPreset] = useState<CanvasPreset>('phone_1080x1920');
  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>('aurora_waves');
  const [visualStyle, setVisualStyle] = useState('auto');
  const [tone, setTone] = useState('clean_professional');
  const [includeFeatureGraphic, setIncludeFeatureGraphic] = useState(true);
  const [customBrandHex, setCustomBrandHex] = useState<string>('');
  const [frameMode, setFrameMode] = useState<'framed' | 'unframed'>('framed');
  const [deviceFrameOverride, setDeviceFrameOverride] = useState<DeviceFrame | 'auto'>('auto');
  const [smartFrameFit, setSmartFrameFit] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [analysisMessage, setAnalysisMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    api
      .getProject(projectId)
      .then((proj) => {
        setProject(proj);
        setAppName(proj.name);
        setPitch(proj.pitch);
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to load project'));
  }, [projectId]);

  const handleFilesSelected = useCallback(
    async (selectedFiles: File[]) => {
      const validFiles = selectedFiles.filter(
        (f) => f.size > 0 && (!f.type || f.type.startsWith('image/'))
      );
      if (validFiles.length === 0) {
        if (selectedFiles.length > 0) {
          setErrorMsg('Only PNG, JPG, or WEBP image files are supported.');
        }
        return;
      }
      setErrorMsg(null);
      setUploading(true);
      try {
        let pid = project?.id;
        if (!pid) {
          const created = await api.createProject({
            name: appName.trim() || 'Untitled App',
            pitch: pitch.trim(),
            category: 'Productivity',
          });
          setProject(created);
          pid = created.id;
          navigate(`/projects/${created.id}/intake`, { replace: true });
        }
        await api.uploadScreenshots(pid, validFiles, undefined, language);
        const refreshed = await api.getProject(pid);
        setProject(refreshed);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploading(false);
      }
    },
    [project?.id, appName, pitch, language, navigate]
  );

  // Prevent browser from navigating away when files are dropped anywhere on the page or pasted
  useEffect(() => {
    const onWindowDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    };
    const onWindowDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
        setDragActive(false);
        const dropped = extractFilesFromDataTransfer(e.dataTransfer);
        if (dropped.length > 0) {
          void handleFilesSelected(dropped);
        }
      }
    };
    const onWindowPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const pasted = items
        .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter((f): f is File => f !== null);
      if (pasted.length > 0) {
        void handleFilesSelected(pasted);
      }
    };
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop);
    window.addEventListener('paste', onWindowPaste);
    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop);
      window.removeEventListener('paste', onWindowPaste);
    };
  }, [handleFilesSelected]);

  const handleHintChange = async (shotId: string, hint: string) => {
    if (!project) return;
    setProject({
      ...project,
      screenshots: project.screenshots.map((s) => (s.id === shotId ? { ...s, user_hint: hint } : s)),
    });
    await api.updateScreenshot(project.id, shotId, { user_hint: hint }).catch(() => {});
  };

  const handleReplaceFile = async (shotId: string, file: File) => {
    if (!project) return;
    try {
      await api.replaceScreenshot(project.id, shotId, file, language);
      const refreshed = await api.getProject(project.id);
      setProject(refreshed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Replace failed');
    }
  };

  const handleBatchLocalizeForIntake = async (files: File[]) => {
    if (!project || files.length === 0) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      await api.batchLocalizeScreenshots(project.id, language, files);
      const refreshed = await api.getProject(project.id);
      setProject(refreshed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Localized batch upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveShot = async (shotId: string) => {
    if (!project) return;
    const previousShots = project.screenshots;
    setProject({
      ...project,
      screenshots: previousShots
        .filter((s) => s.id !== shotId)
        .map((s, idx) => ({ ...s, sort_order: idx })),
    });
    try {
      await api.deleteScreenshot(project.id, shotId);
    } catch (err) {
      setProject((curr) => (curr ? { ...curr, screenshots: previousShots } : curr));
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete screenshot');
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    if (!project) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = project.screenshots.findIndex((s) => s.id === active.id);
    const newIndex = project.screenshots.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(project.screenshots, oldIndex, newIndex).map((s, idx) => ({
      ...s,
      sort_order: idx,
    }));
    setProject({ ...project, screenshots: reordered });
    await Promise.all(
      reordered.map((s) => api.updateScreenshot(project.id, s.id, { sort_order: s.sort_order }))
    );
  };

  const handleGenerateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!appName.trim()) {
      setErrorMsg('Please enter an App Name.');
      return;
    }
    if (!project || project.screenshots.length === 0) {
      setErrorMsg('Please upload at least 1 screenshot (2–8 recommended).');
      return;
    }

    setAnalyzing(true);
    setAnalysisStep(1);
    setAnalysisMessage(ANALYSIS_STEPS[0] ?? 'Starting...');
    setWarnings([]);

    try {
      await api.updateProject(project.id, { name: appName.trim(), pitch: pitch.trim() });
      const deck = await analyzeProjectStream(
        project.id,
        {
          language,
          canvas_preset: canvasPreset,
          tone,
          visual_style: visualStyle,
          background_mode: backgroundMode,
          include_feature_graphic: includeFeatureGraphic,
          custom_brand_hex: customBrandHex || null,
          device_frame_override:
            frameMode === 'unframed'
              ? 'none'
              : deviceFrameOverride === 'auto'
                ? null
                : deviceFrameOverride,
          smart_frame_fit: frameMode === 'framed' ? smartFrameFit : false,
        },
        {
          onProgress: (ev) => {
            setAnalysisStep(ev.step);
            setAnalysisMessage(ev.message);
          },
          onWarning: (msg) => {
            setWarnings((prev) => [...prev, msg]);
          },
        }
      );
      navigate(`/projects/${project.id}/studio?deck=${deck.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI analysis failed');
      setAnalyzing(false);
    }
  };

  const rawShots = project?.screenshots ?? [];
  const shots = resolveScreenshotsForLocale(rawShots, language);
  const baseLang = project?.decks[0]?.language ?? language;
  const fallbackCount = rawShots.filter(
    (s) => getScreenshotLocaleStatus(s, language, baseLang) === 'fallback'
  ).length;
  const palette = project?.extracted_palette ?? [];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-8 px-3 rounded-[6px] border text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <ArrowLeft size={14} />
            Dashboard
          </button>
        }
      />

      <main className="max-w-6xl w-full mx-auto px-6 py-8 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Screenshot Staging Area */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight">1. Upload Raw App Screenshots</h1>
              <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                Drop 2–8 lossless PNG/JPG screenshots. Pixels are never modified by AI.
              </p>
            </div>

            {/* Dropzone */}
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                setDragActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                if (!dragActive) setDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragActive(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragActive(false);
                const dropped = extractFilesFromDataTransfer(e.dataTransfer);
                void handleFilesSelected(dropped);
              }}
              onClick={() => dropInputRef.current?.click()}
              className="rounded-[14px] border border-dashed p-8 text-center cursor-pointer transition-colors"
              style={{
                backgroundColor: dragActive ? 'var(--accent-focus-soft)' : 'var(--bg-surface)',
                borderColor: dragActive ? 'var(--accent-focus)' : 'var(--border-strong)',
              }}
            >
              <input
                ref={dropInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const selected = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  void handleFilesSelected(selected);
                }}
              />
              <div className="flex flex-col items-center gap-2 pointer-events-none">
                <div
                  className="w-10 h-10 rounded-[10px] border flex items-center justify-center"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)', borderColor: 'var(--border-subtle)' }}
                >
                  {uploading ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                </div>
                <p className="text-[14px] font-medium">
                  {uploading
                    ? 'Validating & extracting palette...'
                    : dragActive
                      ? 'Release to upload screenshots'
                      : 'Drop raw PNG / JPG / WEBP screenshots here'}
                </p>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Or click to browse files · Paste from clipboard · Max 15 MB per screenshot
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                className="p-3 rounded-[8px] border text-[12px] flex items-start gap-2"
                style={{
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Per-Locale Localization Callout when switching target language */}
            {shots.length > 0 && fallbackCount > 0 && (
              <div
                className="rounded-[10px] border p-3 flex flex-wrap items-center justify-between gap-2.5"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--accent-signal)' }}>{fallbackCount} slot(s)</strong> don&apos;t have dedicated{' '}
                  <span className="font-mono-tech uppercase">{language}</span> captures yet.
                </div>
                <input
                  ref={batchLocaleInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files ? Array.from(e.target.files) : [];
                    e.target.value = '';
                    void handleBatchLocalizeForIntake(picked);
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => batchLocaleInputRef.current?.click()}
                  className="h-8 px-3 rounded-[6px] text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-text)',
                  }}
                >
                  <FolderUp size={13} />
                  <span>Batch Upload {language.toUpperCase()} Screens</span>
                </button>
              </div>
            )}

            {/* Sortable Screenshots Grid */}
            {shots.length > 0 && (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={shots.map((s) => s.id)} strategy={rectSortingStrategy}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                    {shots.map((shot, idx) => (
                      <SortableScreenshotCard
                        key={shot.id}
                        shot={shot}
                        index={idx}
                        onHintChange={handleHintChange}
                        onReplace={handleReplaceFile}
                        onRemove={handleRemoveShot}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}

            {/* Extracted Palette Bar */}
            {palette.length > 0 && (
              <div
                className="rounded-[10px] border p-3.5 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <span className="text-[12px] font-semibold">Auto-Extracted UI Palette</span>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Click a swatch to pin as preferred brand accent
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {palette.map((hex) => {
                    const selected = customBrandHex.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setCustomBrandHex(selected ? '' : hex)}
                        className="h-8 px-2 rounded-[6px] border flex items-center gap-1.5 cursor-pointer"
                        style={{
                          borderColor: selected ? 'var(--accent-focus)' : 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-app)',
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-[4px] border"
                          style={{ backgroundColor: hex, borderColor: 'rgba(0,0,0,0.15)' }}
                        />
                        <span className="font-mono-tech text-[11px]">{hex}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Sticky Deck Brief Panel */}
          <form
            onSubmit={handleGenerateDeck}
            className="lg:col-span-5 lg:sticky lg:top-6 rounded-[14px] border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-[16px] font-semibold">2. Deck Brief &amp; Direction</h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Gemini Vision analyzes all screens together in a single holistic pass.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium">App Name *</label>
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="e.g. Secrely"
                className="w-full h-9 px-3 rounded-[6px] border text-[13px] outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-medium">App Pitch / Description / Context</label>
                <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {pitch.length.toLocaleString()} / 25,000
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={25000}
                value={pitch}
                onChange={(e) => setPitch(e.target.value)}
                placeholder="Write a 1-line pitch or paste your full Play Store description / feature list..."
                className="w-full p-2.5 rounded-[6px] border text-[13px] outline-none resize-y"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {/* Language */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium">Copywriting Language</label>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[8px]"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                {[
                  { id: 'id' as const, label: 'Indonesian (ID)' },
                  { id: 'en' as const, label: 'English (EN)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLanguage(opt.id)}
                    className="h-8 rounded-[6px] text-[12px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: language === opt.id ? 'var(--bg-surface)' : 'transparent',
                      color: language === opt.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                      boxShadow: language === opt.id ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Canvas Preset */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-medium">Canvas Resolution &amp; Ratio</label>
                <span className="font-mono-tech text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  Play Store · IG · Landscape
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CANVAS_PRESET_LIST.map((preset) => {
                  const active = canvasPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCanvasPreset(preset.id)}
                      className="px-2.5 py-2 rounded-[7px] border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--bg-surface-subtle)' : 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11.5px] font-semibold flex items-center gap-1.5 truncate" style={{ color: 'var(--text-primary)' }}>
                          {active && (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: 'var(--accent-signal)' }}
                            />
                          )}
                          <span className="truncate">{preset.shortLabel}</span>
                        </span>
                        <span
                          className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded-[4px] shrink-0"
                          style={{
                            backgroundColor: active ? 'var(--bg-surface)' : 'var(--bg-surface-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {preset.ratio}
                        </span>
                      </div>
                      <div className="font-mono-tech text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {preset.width}×{preset.height}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Background Mode */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium">Background Mode</label>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-[8px]"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                {[
                  { id: 'aurora_waves' as const, label: 'Aurora Glow' },
                  { id: 'spotlight_stage' as const, label: 'Spotlight' },
                  { id: 'soft_mesh' as const, label: 'CSS Mesh' },
                  { id: 'ai_backdrop' as const, label: 'AI Backdrop' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBackgroundMode(opt.id)}
                    className="h-8 rounded-[6px] text-[12px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: backgroundMode === opt.id ? 'var(--bg-surface)' : 'transparent',
                      color: backgroundMode === opt.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium">Visual Style</label>
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[6px] border text-[12px] outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-app)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="auto">Auto (Match App UI)</option>
                  <option value="light_editorial">Light Editorial</option>
                  <option value="dark_studio">Dark Studio</option>
                  <option value="vibrant_accent">Vibrant Accent</option>
                  <option value="swiss_bento">Swiss Bento</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium">Copy Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[6px] border text-[12px] outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-app)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="clean_professional">Clean &amp; Professional</option>
                  <option value="bold_punchy">Bold &amp; Punchy</option>
                  <option value="friendly_casual">Friendly &amp; Casual</option>
                  <option value="minimalist_editorial">Minimalist Editorial</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="text-[12px] font-medium">Device Frame Mode</label>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[8px]"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setFrameMode('framed');
                    if (deviceFrameOverride === 'none') setDeviceFrameOverride('auto');
                  }}
                  className="h-8 rounded-[6px] text-[12px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: frameMode === 'framed' ? 'var(--bg-surface)' : 'transparent',
                    color: frameMode === 'framed' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: frameMode === 'framed' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  With Device Frame
                </button>
                <button
                  type="button"
                  onClick={() => setFrameMode('unframed')}
                  className="h-8 rounded-[6px] text-[12px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: frameMode === 'unframed' ? 'var(--bg-surface)' : 'transparent',
                    color: frameMode === 'unframed' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: frameMode === 'unframed' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                  }}
                >
                  No Frame (Raw / Pre-Framed)
                </button>
              </div>

              {frameMode === 'framed' && (
                <div
                  className="rounded-[8px] border p-3 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
                >
                  <select
                    value={deviceFrameOverride === 'none' ? 'auto' : deviceFrameOverride}
                    onChange={(e) => setDeviceFrameOverride(e.target.value as DeviceFrame | 'auto')}
                    className="w-full h-9 px-2.5 rounded-[6px] border text-[12px] outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="auto">Auto Frame (AI Choice)</option>
                    <option value="ios_titanium">iPhone 16 Pro Titanium (iOS Dynamic Island)</option>
                    <option value="ios_light">iPhone 16 Pro Silver (iOS Dynamic Island)</option>
                    <option value="minimal_bezel">Minimal Bezel (Android)</option>
                    <option value="pixel_modern">Pixel Modern (Android)</option>
                    <option value="clay_dark">Clay Dark</option>
                    <option value="clay_light">Clay Light</option>
                    <option value="frameless_glass">Frameless Glass</option>
                  </select>

                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-[12px] font-medium">AI Smart Safe-Area &amp; OS Fit</div>
                      <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                        Detects Android/iOS status &amp; nav bars, extends exact header color for Dynamic Island/bezel clearance, and keeps your original UI crisp without overlapping Action Bars.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={smartFrameFit}
                      onChange={(e) => setSmartFrameFit(e.target.checked)}
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                  </label>
                </div>
              )}
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-[13px] font-medium">Include Feature Graphic (1024×500)</span>
              <input
                type="checkbox"
                checked={includeFeatureGraphic}
                onChange={(e) => setIncludeFeatureGraphic(e.target.checked)}
                className="w-4 h-4"
              />
            </label>

            {errorMsg && (
              <div
                className="p-3 rounded-[8px] border text-[12px] flex items-start gap-2"
                style={{
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)',
                  backgroundColor: 'var(--bg-app)',
                }}
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={analyzing || uploading}
              className="w-full h-10 rounded-[8px] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
            >
              <Sparkles size={15} />
              Analyze &amp; Generate Deck
            </button>
          </form>
        </div>
      </main>

      {/* Step 2 — Holistic Analysis SSE Overlay */}
      {analyzing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            className="w-full max-w-md rounded-[14px] border p-6 space-y-5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <span className="font-mono-tech text-[11px] uppercase" style={{ color: 'var(--accent-signal)' }}>
                Gemini Vision Pipeline
              </span>
              <h3 className="text-[16px] font-semibold mt-1">Composing Play Store Deck</h3>
              <p className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                {analysisMessage}
              </p>
            </div>

            {shots.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {shots.slice(0, 6).map((s) => (
                  <img
                    key={s.id}
                    src={getAssetUrl(s.file_path, s.version)}
                    alt=""
                    crossOrigin="anonymous"
                    className="h-14 w-8 object-cover rounded-[4px] border shrink-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              {ANALYSIS_STEPS.map((label, idx) => {
                const stepNum = idx + 1;
                const done = analysisStep > stepNum;
                const active = analysisStep === stepNum;
                return (
                  <div key={label} className="flex items-center gap-2.5 text-[12px]">
                    {done ? (
                      <CheckCircle2 size={15} style={{ color: 'var(--status-success)' }} />
                    ) : active ? (
                      <Loader2 size={15} className="animate-spin" style={{ color: 'var(--accent-focus)' }} />
                    ) : (
                      <span
                        className="w-3.5 h-3.5 rounded-full border inline-block"
                        style={{ borderColor: 'var(--border-strong)' }}
                      />
                    )}
                    <span
                      style={{
                        color: done || active ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            {warnings.length > 0 && (
              <div
                className="p-2.5 rounded-[8px] border text-[11px]"
                style={{ borderColor: 'var(--status-warning)', color: 'var(--status-warning)' }}
              >
                {warnings[warnings.length - 1]}
              </div>
            )}
          </div>
        </div>
      )}

      <ProviderSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
