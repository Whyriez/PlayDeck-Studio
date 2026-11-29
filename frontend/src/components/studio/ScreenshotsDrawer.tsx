import {
  ArrowRight,
  FolderUp,
  Languages,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, extractFilesFromDataTransfer } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import {
  getAssetUrl,
  getScreenshotLocaleStatus,
  normalizeLocale,
  resolveScreenshotForLocale,
} from '../../types/studio';
import { relativeLuminance } from '../../utils/color';

interface ScreenshotsDrawerProps {
  open: boolean;
  activeLanguage?: string;
  onClose: () => void;
}

export function ScreenshotsDrawer({ open, activeLanguage, onClose }: ScreenshotsDrawerProps) {
  const project = useStudioStore((s) => s.project);
  const applyReplacedScreenshot = useStudioStore((s) => s.applyReplacedScreenshot);
  const addUploadedScreenshots = useStudioStore((s) => s.addUploadedScreenshots);
  const setAllScreenshots = useStudioStore((s) => s.setAllScreenshots);
  const removeScreenshotFromProject = useStudioStore((s) => s.removeScreenshotFromProject);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);

  const [selectedLocale, setSelectedLocale] = useState('id');
  const [customLocales, setCustomLocales] = useState<string[]>([]);
  const [addingLocale, setAddingLocale] = useState(false);
  const [customLocaleDraft, setCustomLocaleDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const batchInputRef = useRef<HTMLInputElement>(null);
  const addSlotInputRef = useRef<HTMLInputElement>(null);

  const baseLocale = useMemo(
    () => normalizeLocale(project?.decks[0]?.language) || 'id',
    [project?.decks]
  );

  useEffect(() => {
    if (!open) return;
    const initial = normalizeLocale(activeLanguage) || baseLocale;
    setSelectedLocale(initial);
    setError(null);
  }, [open, activeLanguage, baseLocale]);

  const localeTabs = useMemo(() => {
    const ordered: string[] = [];
    const pushLocale = (raw?: string) => {
      const norm = normalizeLocale(raw);
      if (norm && !ordered.includes(norm)) ordered.push(norm);
    };
    project?.decks.forEach((d) => pushLocale(d.language));
    pushLocale(activeLanguage);
    customLocales.forEach((l) => pushLocale(l));
    // Ensure common EN/ID pair stays one click away when managing localization
    if (!ordered.includes('en')) ordered.push('en');
    if (!ordered.includes('id')) ordered.push('id');
    return ordered;
  }, [project?.decks, activeLanguage, customLocales]);

  if (!open || !project) return null;

  const isTargetLocaleSameAsBase = selectedLocale === baseLocale;

  const handleBatchLocalize = async (selectedFiles: File[]) => {
    const valid = selectedFiles.filter((f) => f.size > 0 && (!f.type || f.type.startsWith('image/')));
    if (valid.length === 0) return;
    setError(null);
    setBusyId('batch');
    try {
      const res = await api.batchLocalizeScreenshots(project.id, selectedLocale, valid);
      setAllScreenshots(res.screenshots, res.extracted_palette);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch localization upload failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceSlot = async (screenshotId: string, file: File) => {
    setError(null);
    setBusyId(screenshotId);
    try {
      const res = await api.replaceScreenshot(project.id, screenshotId, file, selectedLocale);
      if (res.screenshots[0]) {
        applyReplacedScreenshot(res.screenshots[0], res.extracted_palette);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replace screenshot failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSlotLocale = async (screenshotId: string) => {
    setError(null);
    setBusyId(screenshotId);
    try {
      const updated = await api.deleteScreenshotLocale(project.id, screenshotId, selectedLocale);
      applyReplacedScreenshot(updated, project.extracted_palette);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset localized screenshot.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddSlots = async (selectedFiles: File[]) => {
    const valid = selectedFiles.filter((f) => f.size > 0 && (!f.type || f.type.startsWith('image/')));
    if (valid.length === 0) return;
    setError(null);
    setBusyId('add');
    try {
      const res = await api.uploadScreenshots(project.id, valid, undefined, selectedLocale);
      addUploadedScreenshots(res.screenshots, res.extracted_palette);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSlot = async (screenshotId: string) => {
    removeScreenshotFromProject(screenshotId, project.extracted_palette);
    try {
      await api.deleteScreenshot(project.id, screenshotId);
    } catch {
      const refreshed = await api.getProject(project.id).catch(() => null);
      if (refreshed) {
        useStudioStore.getState().setProject(refreshed);
      }
    }
  };

  const handleApplyPaletteToTheme = () => {
    const pal = project.extracted_palette;
    if (pal.length === 0) return;
    const primary = pal[0] ?? '#0F172A';
    const secondary = pal[1] ?? primary;
    const accent = pal[2] ?? pal[0] ?? '#DC2626';
    const isDark = relativeLuminance(primary) < 0.4;
    updateActiveDeck((d) => ({
      ...d,
      theme: {
        ...d.theme,
        bg_primary: primary,
        bg_secondary: secondary,
        accent_color: accent,
        headline_color: isDark ? '#F8FAFC' : '#141413',
        subheadline_color: isDark ? '#CBD5E1' : '#5C5C57',
      },
    }));
  };

  const selectedReadyCount = project.screenshots.filter(
    (s) => getScreenshotLocaleStatus(s, selectedLocale, baseLocale) !== 'fallback'
  ).length;
  const selectedFallbackCount = project.screenshots.length - selectedReadyCount;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div
        className="w-full max-w-xl h-full border-l flex flex-col shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h3 className="text-[15px] font-semibold">Multi-Language Screenshot Manager</h3>
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              Upload localized app captures per deck language—each deck automatically renders its own language set.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[6px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Language Locale Tabs */}
        <div
          className="px-4 py-2.5 border-b flex items-center gap-1.5 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
        >
          <span className="text-[11px] font-medium flex items-center gap-1 mr-1" style={{ color: 'var(--text-muted)' }}>
            <Languages size={12} />
            Locale:
          </span>
          {localeTabs.map((loc) => {
            const active = loc === selectedLocale;
            const ready = project.screenshots.filter(
              (s) => getScreenshotLocaleStatus(s, loc, baseLocale) !== 'fallback'
            ).length;
            const hasFallback = project.screenshots.length > 0 && ready < project.screenshots.length;

            return (
              <button
                key={loc}
                type="button"
                onClick={() => setSelectedLocale(loc)}
                className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: hasFallback ? 'var(--accent-signal)' : 'var(--status-success)',
                  }}
                />
                <span className="font-mono-tech uppercase">{loc}</span>
                {project.screenshots.length > 0 && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {ready}/{project.screenshots.length}
                  </span>
                )}
              </button>
            );
          })}

          {addingLocale ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const norm = normalizeLocale(customLocaleDraft);
                if (norm) {
                  setCustomLocales((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
                  setSelectedLocale(norm);
                }
                setCustomLocaleDraft('');
                setAddingLocale(false);
              }}
              className="flex items-center gap-1"
            >
              <input
                autoFocus
                value={customLocaleDraft}
                onChange={(e) => setCustomLocaleDraft(e.target.value)}
                onBlur={() => setAddingLocale(false)}
                placeholder="ja, ko, ms"
                className="h-7 w-20 px-2 rounded-[6px] border text-[11px] font-mono-tech outline-none"
                style={{
                  borderColor: 'var(--accent-focus)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingLocale(true)}
              className="h-7 px-2 rounded-[6px] border text-[11px] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              title="Add another language tab"
            >
              + Lang
            </button>
          )}
        </div>

        {/* Action Bar */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <input
            ref={batchInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              void handleBatchLocalize(selected);
            }}
          />
          <input
            ref={addSlotInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              void handleAddSlots(selected);
            }}
          />

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => batchInputRef.current?.click()}
              className="h-8 px-3 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-text)',
              }}
              title={`Select multiple ${selectedLocale.toUpperCase()} screenshots to fill slots #01..#${project.screenshots.length}`}
            >
              <FolderUp size={13} className={busyId === 'batch' ? 'animate-pulse' : ''} />
              <span>
                {busyId === 'batch'
                  ? `Uploading ${selectedLocale.toUpperCase()}...`
                  : `Batch Upload ${selectedLocale.toUpperCase()} Set`}
              </span>
            </button>

            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => addSlotInputRef.current?.click()}
              className="h-8 px-2.5 rounded-[6px] border text-[12px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              title="Append a new screen slot to the project"
            >
              <Plus size={13} />
              New Slot
            </button>
          </div>

          {project.extracted_palette.length > 0 && (
            <button
              type="button"
              onClick={handleApplyPaletteToTheme}
              className="h-8 px-2.5 rounded-[6px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Palette size={13} />
              Apply Palette
            </button>
          )}
        </div>

        {/* Status / Drop Hint */}
        {project.screenshots.length > 0 && (
          <div
            className="px-4 py-2 border-b text-[11px] flex items-center justify-between gap-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: selectedFallbackCount > 0 ? 'var(--accent-signal-soft)' : 'var(--bg-app)',
              color: selectedFallbackCount > 0 ? 'var(--accent-signal)' : 'var(--text-secondary)',
            }}
          >
            <span>
              {selectedFallbackCount > 0
                ? `${selectedFallbackCount} screen slot(s) currently fall back to ${baseLocale.toUpperCase()} until ${selectedLocale.toUpperCase()} captures are uploaded.`
                : `All ${project.screenshots.length} screen slots have dedicated ${selectedLocale.toUpperCase()} screenshots ready.`}
            </span>
            <span className="font-mono-tech shrink-0">Drop files to batch-fill</span>
          </div>
        )}

        {error && (
          <div className="px-4 py-2 text-[12px]" style={{ color: 'var(--status-danger)' }}>
            {error}
          </div>
        )}

        {/* Screenshot Slots List */}
        <div
          className="flex-1 overflow-y-auto p-4 space-y-3 transition-colors"
          style={{
            backgroundColor: dragActive ? 'var(--bg-surface-subtle)' : undefined,
          }}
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
            void handleBatchLocalize(dropped);
          }}
        >
          {project.screenshots.map((shot, idx) => {
            const localeStatus = getScreenshotLocaleStatus(shot, selectedLocale, baseLocale);
            const resolvedShot = resolveScreenshotForLocale(shot, selectedLocale);
            const hasDedicatedVariant = Boolean(shot.localized_files?.[selectedLocale]);

            return (
              <div
                key={shot.id}
                className="rounded-[10px] border p-3 flex items-center gap-3.5"
                style={{
                  borderColor:
                    localeStatus === 'fallback' ? 'var(--border-strong)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-app)',
                }}
              >
                {/* Thumbnails: Side-by-side Base -> Locale when viewing non-base locale */}
                {!isTargetLocaleSameAsBase ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <img
                      src={getAssetUrl(shot.file_path, shot.version)}
                      alt={`Base ${shot.original_filename}`}
                      crossOrigin="anonymous"
                      className="w-11 h-20 object-contain rounded-[5px] border bg-black/5 opacity-65"
                      style={{ borderColor: 'var(--border-subtle)' }}
                      title={`Base (${baseLocale.toUpperCase()})`}
                    />
                    <ArrowRight size={12} style={{ color: 'var(--text-muted)' }} />
                    <img
                      src={getAssetUrl(resolvedShot.file_path, resolvedShot.version)}
                      alt={resolvedShot.original_filename}
                      crossOrigin="anonymous"
                      className={`w-12 h-22 object-contain rounded-[6px] border bg-black/5 ${
                        localeStatus === 'fallback' ? 'opacity-50 grayscale' : ''
                      }`}
                      style={{
                        borderColor:
                          localeStatus === 'fallback'
                            ? 'var(--accent-signal)'
                            : 'var(--border-strong)',
                      }}
                    />
                  </div>
                ) : (
                  <img
                    src={getAssetUrl(resolvedShot.file_path, resolvedShot.version)}
                    alt={resolvedShot.original_filename}
                    crossOrigin="anonymous"
                    className="w-14 h-24 object-contain rounded-[6px] border bg-black/5 shrink-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                )}

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[12.5px] font-semibold truncate">
                      #{String(idx + 1).padStart(2, '0')} · {shot.user_hint || resolvedShot.original_filename}
                    </div>
                    <span
                      className="font-mono-tech text-[10px] uppercase px-1.5 py-0.5 rounded-[4px] border shrink-0"
                      style={
                        localeStatus === 'fallback'
                          ? {
                              borderColor: 'var(--accent-signal)',
                              backgroundColor: 'var(--accent-signal-soft)',
                              color: 'var(--accent-signal)',
                            }
                          : localeStatus === 'localized'
                            ? {
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--status-success)',
                              }
                            : {
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface-subtle)',
                                color: 'var(--text-secondary)',
                              }
                      }
                    >
                      {localeStatus === 'fallback'
                        ? `Fallback · ${baseLocale.toUpperCase()}`
                        : localeStatus === 'localized'
                          ? `Localized · ${selectedLocale.toUpperCase()}`
                          : `Base · ${selectedLocale.toUpperCase()}`}
                    </span>
                  </div>

                  <div className="font-mono-tech text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {resolvedShot.original_filename} · {resolvedShot.width}×{resolvedShot.height} · v{resolvedShot.version}
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                    <label
                      className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <RefreshCw size={11} className={busyId === shot.id ? 'animate-spin' : ''} />
                      {localeStatus === 'fallback'
                        ? `Upload ${selectedLocale.toUpperCase()}`
                        : `Replace ${selectedLocale.toUpperCase()}`}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleReplaceSlot(shot.id, file);
                        }}
                      />
                    </label>

                    {!isTargetLocaleSameAsBase && hasDedicatedVariant && (
                      <button
                        type="button"
                        disabled={busyId === shot.id}
                        onClick={() => void handleResetSlotLocale(shot.id)}
                        className="h-7 px-2 rounded-[6px] border text-[11px] flex items-center gap-1 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        title="Remove localized image and fall back to base"
                      >
                        <RotateCcw size={10} />
                        Reset
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteSlot(shot.id)}
                      className="h-7 w-7 rounded-[6px] border flex items-center justify-center cursor-pointer ml-auto"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                      title="Delete entire screen slot from project"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
