import {
  ArrowLeft,
  Download,
  Images,
  KeyRound,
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
import { AccountSecurityModal } from '../components/auth/AccountSecurityModal';
import { useAuth } from '../components/auth/AuthContext';
import { ExportModal } from '../components/export/ExportModal';
import { TranslateModal } from '../components/export/TranslateModal';
import { BackendConnectionModal } from '../components/settings/BackendConnectionModal';
import { BackendStatusButton } from '../components/settings/BackendStatusButton';
import { InspectorPanel } from '../components/studio/InspectorPanel';
import { ScreenshotsDrawer } from '../components/studio/ScreenshotsDrawer';
import { SlideFilmstrip } from '../components/studio/SlideFilmstrip';
import { StageViewport } from '../components/studio/StageViewport';
import { useStudioStore } from '../store/useStudioStore';
import {
  CANVAS_PRESETS,
  formatDeckLabel,
  getScreenshotLocaleStatus,
  resolveScreenshotsForLocale,
  type StudioViewMode,
} from '../types/studio';

export function StudioPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const project = useStudioStore((s) => s.project);
  const activeDeckId = useStudioStore((s) => s.activeDeckId);
  const selectedTarget = useStudioStore((s) => s.selectedTarget);
  const viewMode = useStudioStore((s) => s.viewMode);
  const saveStatus = useStudioStore((s) => s.saveStatus);
  const studioTheme = useStudioStore((s) => s.studioTheme);
  const pastCount = useStudioStore((s) => s.past.length);
  const futureCount = useStudioStore((s) => s.future.length);

  const setProject = useStudioStore((s) => s.setProject);
  const setActiveDeckId = useStudioStore((s) => s.setActiveDeckId);
  const setSelectedTarget = useStudioStore((s) => s.setSelectedTarget);
  const setViewMode = useStudioStore((s) => s.setViewMode);
  const toggleStudioTheme = useStudioStore((s) => s.toggleStudioTheme);
  const updateProjectMeta = useStudioStore((s) => s.updateProjectMeta);
  const renameDeck = useStudioStore((s) => s.renameDeck);
  const deleteDeck = useStudioStore((s) => s.deleteDeck);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screenshotsOpen, setScreenshotsOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const auth = useAuth();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [renamingDeckId, setRenamingDeckId] = useState<string | null>(null);
  const [deckNameDraft, setDeckNameDraft] = useState('');
  const [deleteDeckTarget, setDeleteDeckTarget] = useState<{ id: string; label: string } | null>(null);
  const [deletingDeck, setDeletingDeck] = useState(false);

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

  const currentDeck = project?.decks.find((d) => d.id === activeDeckId) ?? project?.decks[0];

  // Ensure IG / Social decks never open with the hidden Feature Graphic banner selected
  useEffect(() => {
    if (!currentDeck) return;
    const isSocial = CANVAS_PRESETS[currentDeck.canvas_preset]?.category === 'social';
    if (isSocial && selectedTarget === 'feature_graphic' && currentDeck.slides[0]) {
      setSelectedTarget(currentDeck.slides[0].id);
    }
  }, [currentDeck, selectedTarget, setSelectedTarget]);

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
  const activeDeckIndex = project.decks.findIndex((d) => d.id === activeDeck.id);
  const activeDeckLabel = formatDeckLabel(activeDeck, Math.max(0, activeDeckIndex));
  const baseLanguage = project.decks[0]?.language ?? activeDeck.language;
  const deckScreenshots = resolveScreenshotsForLocale(project.screenshots, activeDeck.language);
  const localizedReadyCount = project.screenshots.filter(
    (s) => getScreenshotLocaleStatus(s, activeDeck.language, baseLanguage) !== 'fallback'
  ).length;
  const fallbackCount = project.screenshots.length - localizedReadyCount;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* Top Studio Toolbar (52px) */}
      <header
        className="h-[52px] shrink-0 border-b px-4 flex items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Left: Back, Editorial Breadcrumb (Project / Active Deck) */}
        <div className="flex items-center gap-2 min-w-0">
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
              className="h-7 px-2 rounded border text-[13px] font-semibold outline-none w-36"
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
              className="text-[14px] font-semibold truncate max-w-[150px] cursor-text text-left"
              title="Click to rename project"
            >
              {project.name}
            </button>
          )}

          <span className="text-[13px] select-none shrink-0" style={{ color: 'var(--text-muted)' }}>
            /
          </span>

          {renamingDeckId === activeDeck.id ? (
            <input
              autoFocus
              value={deckNameDraft}
              onChange={(e) => setDeckNameDraft(e.target.value)}
              onBlur={() => {
                setRenamingDeckId(null);
                const nextName = deckNameDraft.trim();
                if (nextName && nextName !== activeDeckLabel) {
                  void renameDeck(activeDeck.id, nextName);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                if (e.key === 'Escape') {
                  setRenamingDeckId(null);
                  setDeckNameDraft(activeDeckLabel);
                }
              }}
              className="h-7 px-2 rounded-[6px] border text-[12px] font-medium outline-none w-40 shrink-0"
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
                setDeckNameDraft(activeDeckLabel);
                setRenamingDeckId(activeDeck.id);
              }}
              title="Click to rename active deck"
              className="h-7 px-2 rounded-[6px] border flex items-center gap-1.5 text-[12px] font-medium cursor-text shrink-0 max-w-[190px]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--accent-signal)' }}
              />
              <span className="truncate">{activeDeckLabel}</span>
              <span
                className="font-mono-tech text-[10px] uppercase px-1 rounded-[3px] shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {activeDeck.language}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setTranslateOpen(true)}
            className="h-7 px-2 rounded-[6px] border text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="1-Click Bilingual Translate Clone"
          >
            <Languages size={11} />
            <span className="hidden lg:inline">Translate</span>
          </button>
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
            style={{
              borderColor: fallbackCount > 0 ? 'var(--border-strong)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            title="Manage Per-Language Screenshots & Palette"
          >
            <Images size={13} />
            <span>Screenshots</span>
            {project.screenshots.length > 0 && (
              <span
                className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded-[4px] inline-flex items-center gap-1"
                style={{
                  backgroundColor: fallbackCount > 0 ? 'var(--accent-signal-soft)' : 'var(--bg-surface-subtle)',
                  color: fallbackCount > 0 ? 'var(--accent-signal)' : 'var(--text-secondary)',
                }}
              >
                {fallbackCount > 0 && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--accent-signal)' }}
                  />
                )}
                {localizedReadyCount}/{project.screenshots.length}
              </span>
            )}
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

          {auth && (
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className="h-8 w-8 rounded-[6px] border flex items-center justify-center cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title={`Account (${auth.user.username}) & Change Password`}
            >
              <KeyRound size={13} />
            </button>
          )}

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
          decks={project.decks}
          activeDeckId={activeDeck.id}
          appName={project.name}
          screenshots={deckScreenshots}
          generatedAssets={project.generated_assets}
          onSelectDeck={setActiveDeckId}
          onRenameDeck={(id, name) => void renameDeck(id, name)}
          onRequestDeleteDeck={setDeleteDeckTarget}
          onOpenTranslate={() => setTranslateOpen(true)}
          onNewDeckVariant={() => navigate(`/projects/${project.id}/intake`)}
        />

        <StageViewport
          deck={activeDeck}
          appName={project.name}
          screenshots={deckScreenshots}
          generatedAssets={project.generated_assets}
        />

        <InspectorPanel
          projectId={project.id}
          deck={activeDeck}
          screenshots={deckScreenshots}
          extractedPalette={project.extracted_palette}
          generatedAssets={project.generated_assets}
        />
      </div>

      <ScreenshotsDrawer
        open={screenshotsOpen}
        activeLanguage={activeDeck.language}
        onClose={() => setScreenshotsOpen(false)}
      />
      <TranslateModal
        open={translateOpen}
        projectId={project.id}
        deck={activeDeck}
        screenshots={project.screenshots}
        baseLanguage={baseLanguage}
        onClose={() => setTranslateOpen(false)}
      />
      <AccountSecurityModal open={accountOpen} onClose={() => setAccountOpen(false)} />
      <ExportModal
        open={exportOpen}
        project={project}
        deck={activeDeck}
        onClose={() => setExportOpen(false)}
      />

      {deleteDeckTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            className="w-full max-w-sm rounded-[14px] border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">Delete &ldquo;{deleteDeckTarget.label}&rdquo;?</h3>
              <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                This deletes this deck variant and its slides. Your uploaded screenshots remain safely stored in the project.
              </p>
              {project.decks.length === 1 && (
                <p className="text-[12px] mt-1.5" style={{ color: 'var(--status-warning)' }}>
                  This is the last deck in this project — you will return to Deck Setup afterwards.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingDeck}
                onClick={() => setDeleteDeckTarget(null)}
                className="h-8 px-3 rounded-[6px] border text-[13px] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingDeck}
                onClick={async () => {
                  setDeletingDeck(true);
                  try {
                    const remainingCount = await deleteDeck(deleteDeckTarget.id);
                    setDeleteDeckTarget(null);
                    if (remainingCount === 0) {
                      navigate(`/projects/${project.id}/intake`, { replace: true });
                    }
                  } finally {
                    setDeletingDeck(false);
                  }
                }}
                className="h-8 px-3 rounded-[6px] text-[13px] font-medium text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--status-danger)' }}
              >
                {deletingDeck ? 'Deleting...' : 'Delete Deck'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
