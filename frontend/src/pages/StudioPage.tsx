import {
  ArrowLeft,
  Download,
  Images,
  Languages,
  Loader2,
  Moon,
  Plus,
  Redo2,
  Sun,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { reDetectBackend } from '../api/backendConfig';
import { api } from '../api/client';
import { ExportModal } from '../components/export/ExportModal';
import { TranslateModal } from '../components/export/TranslateModal';
import { BackendConnectionModal } from '../components/settings/BackendConnectionModal';
import { BackendStatusButton } from '../components/settings/BackendStatusButton';
import { InspectorPanel } from '../components/studio/InspectorPanel';
import { ScreenshotsDrawer } from '../components/studio/ScreenshotsDrawer';
import { SlideFilmstrip } from '../components/studio/SlideFilmstrip';
import { StageViewport } from '../components/studio/StageViewport';
import { useStudioStore } from '../store/useStudioStore';
import type { StudioViewMode } from '../types/studio';

export function StudioPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const project = useStudioStore((s) => s.project);
  const activeDeckId = useStudioStore((s) => s.activeDeckId);
  const viewMode = useStudioStore((s) => s.viewMode);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const studioTheme = useStudioStore((s) => s.studioTheme);
  const pastCount = useStudioStore((s) => s.past.length);
  const futureCount = useStudioStore((s) => s.future.length);

  const setProject = useStudioStore((s) => s.setProject);
  const setActiveDeckId = useStudioStore((s) => s.setActiveDeckId);
  const setViewMode = useStudioStore((s) => s.setViewMode);
  const toggleStudioTheme = useStudioStore((s) => s.toggleStudioTheme);
  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screenshotsOpen, setScreenshotsOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    const preferredDeck = searchParams.get('deck') ?? undefined;
    try {
      const proj = await api.getProject(projectId);
      if (proj.decks.length === 0) {
        navigate(`/projects/${proj.id}/intake`, { replace: true });
        return;
      }
      setProject(proj, preferredDeck);
      setNameDraft(proj.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load studio');
    } finally {
      setLoading(false);
    }
  }, [projectId, searchParams, navigate, setProject]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  // Keyboard shortcuts for Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center gap-2" style={{ backgroundColor: 'var(--bg-app)' }}>
        <Loader2 size={18} className="animate-spin" />
        <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          Loading Studio...
        </span>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ backgroundColor: 'var(--bg-app)' }}>
        <p className="text-[14px] max-w-lg" style={{ color: 'var(--status-danger)' }}>
          {error ?? 'Project not found'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              void reDetectBackend(false).then(() => loadProject());
            }}
            className="h-8 px-3 rounded-[6px] text-[13px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
          >
            Retry Connection
          </button>
          <button
            type="button"
            onClick={() => setBackendModalOpen(true)}
            className="h-8 px-3 rounded-[6px] border text-[13px] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            Configure Backend
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-8 px-3 rounded-[6px] border text-[13px] cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            Back to Dashboard
          </button>
        </div>
        <BackendConnectionModal
          open={backendModalOpen}
          onClose={() => setBackendModalOpen(false)}
          onConnected={() => void loadProject()}
        />
      </div>
    );
  }

  const activeDeck = project.decks.find((d) => d.id === activeDeckId) ?? project.decks[0];
  if (!activeDeck) return null;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* Top Studio Toolbar (52px) */}
      <header
        className="h-[52px] shrink-0 border-b px-4 flex items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Left: Back, Project Name, Language Deck Pills */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            title="Back to Dashboard"
            className="h-8 w-8 rounded-[6px] border flex items-center justify-center cursor-pointer shrink-0"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <ArrowLeft size={14} />
          </button>

          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                setEditingName(false);
                if (nameDraft.trim() && nameDraft.trim() !== project.name) {
                  void updateProjectMeta(nameDraft.trim());
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                if (e.key === 'Escape') {
                  setNameDraft(project.name);
                  setEditingName(false);
                }
              }}
              className="h-7 px-2 rounded border text-[13px] font-semibold outline-none w-40"
              style={{
                borderColor: 'var(--accent-focus)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(project.name);
                setEditingName(true);
              }}
              className="text-[14px] font-semibold truncate max-w-[160px] cursor-text text-left"
              title="Click to rename project"
            >
              {project.name}
            </button>
          )}

          <div className="flex items-center gap-1 pl-1">
            {project.decks.map((d) => {
              const active = d.id === activeDeck.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveDeckId(d.id)}
                  className="h-6 px-2 rounded-[5px] font-mono-tech text-[11px] uppercase border cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-focus)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-focus-soft)' : 'transparent',
                    color: active ? 'var(--accent-focus)' : 'var(--text-secondary)',
                  }}
                >
                  {d.language}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setTranslateOpen(true)}
              className="h-6 px-2 rounded-[5px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title="1-Click Bilingual Translate Clone"
            >
              <Languages size={11} />
              Translate
            </button>
          </div>
        </div>

        {/* Center: View Mode Segmented Control */}
        <div
          className="flex items-center gap-1 p-1 rounded-[8px]"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          {(
            [
              { id: 'single', label: 'Single' },
              { id: 'strip', label: 'Strip' },
              { id: 'store_preview', label: 'Store Preview' },
            ] as Array<{ id: StudioViewMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setViewMode(mode.id)}
              className="h-7 px-3 rounded-[6px] text-[12px] font-medium cursor-pointer"
              style={{
                backgroundColor: viewMode === mode.id ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === mode.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: viewMode === mode.id ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Right: Save Status, Undo/Redo, Screenshots Swapper, New Deck, Export */}
        <div className="flex items-center gap-1.5">
          <span className="font-mono-tech text-[11px] mr-1" style={{ color: 'var(--text-muted)' }}>
            {saveStatus === 'saving'
              ? 'Saving...'
              : saveStatus === 'saved'
                ? 'Saved'
                : saveStatus === 'error'
                  ? 'Save error'
                  : ''}
          </span>

          <button
            type="button"
            disabled={pastCount === 0}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="h-8 w-8 rounded-[6px] border flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={redo}
            title="Redo (Ctrl+Shift+Z)"
            className="h-8 w-8 rounded-[6px] border flex items-center justify-center disabled:opacity-35 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <Redo2 size={14} />
          </button>

          <button
            type="button"
            onClick={() => setScreenshotsOpen(true)}
            className="h-8 px-2.5 rounded-[6px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            title="Redesign Refresh Mode — Swap Screenshots"
          >
            <Images size={13} />
            <span>Screenshots</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/projects/${project.id}/intake`)}
            className="h-8 px-2.5 rounded-[6px] border text-[12px] font-medium flex items-center gap-1 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Generate another deck preset or run AI intake again"
          >
            <Plus size={13} />
            <span>Re-Analyze</span>
          </button>

          <BackendStatusButton compact onConnected={() => void loadProject()} />

          <button
            type="button"
            onClick={toggleStudioTheme}
            className="h-8 w-8 rounded-[6px] border flex items-center justify-center cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Toggle Light/Dark Studio"
          >
            {studioTheme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="h-8 px-3.5 rounded-[6px] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-text)',
            }}
          >
            <Download size={13} />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* 3-Pane Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <SlideFilmstrip
          deck={activeDeck}
          appName={project.name}
          screenshots={project.screenshots}
          generatedAssets={project.generated_assets}
        />

        <StageViewport
          deck={activeDeck}
          appName={project.name}
          screenshots={project.screenshots}
          generatedAssets={project.generated_assets}
        />

        <InspectorPanel
          projectId={project.id}
          deck={activeDeck}
          screenshots={project.screenshots}
          extractedPalette={project.extracted_palette}
          generatedAssets={project.generated_assets}
        />
      </div>

      <ScreenshotsDrawer open={screenshotsOpen} onClose={() => setScreenshotsOpen(false)} />
      <TranslateModal open={translateOpen} deck={activeDeck} onClose={() => setTranslateOpen(false)} />
      <ExportModal
        open={exportOpen}
        project={project}
        deck={activeDeck}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
