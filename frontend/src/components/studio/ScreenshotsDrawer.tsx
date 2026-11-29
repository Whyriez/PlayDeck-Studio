import { Palette, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { api, extractFilesFromDataTransfer } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import { getAssetUrl } from '../../types/studio';
import { relativeLuminance } from '../../utils/color';

interface ScreenshotsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function ScreenshotsDrawer({ open, onClose }: ScreenshotsDrawerProps) {
  const project = useStudioStore((s) => s.project);
  const applyReplacedScreenshot = useStudioStore((s) => s.applyReplacedScreenshot);
  const addUploadedScreenshots = useStudioStore((s) => s.addUploadedScreenshots);
  const removeScreenshotFromProject = useStudioStore((s) => s.removeScreenshotFromProject);
  const updateActiveDeck = useStudioStore((s) => s.updateActiveDeck);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);

  if (!open || !project) return null;

  const handleReplace = async (screenshotId: string, file: File) => {
    setBusyId(screenshotId);
    try {
      const res = await api.replaceScreenshot(project.id, screenshotId, file);
      if (res.screenshots[0]) {
        applyReplacedScreenshot(res.screenshots[0], res.extracted_palette);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAddFiles = async (selectedFiles: File[]) => {
    const valid = selectedFiles.filter((f) => f.size > 0 && (!f.type || f.type.startsWith('image/')));
    if (valid.length === 0) return;
    setBusyId('add');
    try {
      const res = await api.uploadScreenshots(project.id, valid);
      addUploadedScreenshots(res.screenshots, res.extracted_palette);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (screenshotId: string) => {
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
    const accent = pal[2] ?? pal[0] ?? '#10B981';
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div
        className="w-full max-w-md h-full border-l flex flex-col shadow-2xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h3 className="text-[15px] font-semibold">Redesign Screenshot Swapper</h3>
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              Replace any screenshot in place—all bound slides update instantly with zero copy loss.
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

        <div className="p-4 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <input
            ref={addInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              void handleAddFiles(selected);
            }}
          />
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            className="h-8 px-3 rounded-[6px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <Plus size={13} />
            Add Screenshot
          </button>

          {project.extracted_palette.length > 0 && (
            <button
              type="button"
              onClick={handleApplyPaletteToTheme}
              className="h-8 px-3 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-text)',
              }}
            >
              <Palette size={13} />
              1-Click Palette Refresh
            </button>
          )}
        </div>

        <div
          className="flex-1 overflow-y-auto p-4 space-y-3 transition-colors"
          style={{
            backgroundColor: dragActive ? 'var(--accent-focus-soft)' : undefined,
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
            void handleAddFiles(dropped);
          }}
        >
          {project.screenshots.map((shot, idx) => (
            <div
              key={shot.id}
              className="rounded-[10px] border p-3 flex items-center gap-3"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
            >
              <img
                src={getAssetUrl(shot.file_path, shot.version)}
                alt={shot.original_filename}
                crossOrigin="anonymous"
                className="w-14 h-24 object-contain rounded-[6px] border bg-black/5 shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[12px] font-semibold truncate">
                  #{idx + 1} · {shot.original_filename}
                </div>
                <div className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {shot.width}×{shot.height} · v{shot.version}
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  <label
                    className="h-7 px-2.5 rounded-[6px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    <RefreshCw size={11} className={busyId === shot.id ? 'animate-spin' : ''} />
                    Replace File
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleReplace(shot.id, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleDelete(shot.id)}
                    className="h-7 w-7 rounded-[6px] border flex items-center justify-center cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                    title="Delete screenshot"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
