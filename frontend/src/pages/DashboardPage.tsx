import {
  ArrowRight,
  ArrowUpRight,
  Copy,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reDetectBackend } from '../api/backendConfig';
import { api } from '../api/client';
import { TopBar } from '../components/layout/TopBar';
import { BackendConnectionModal } from '../components/settings/BackendConnectionModal';
import { ProviderSettingsModal } from '../components/settings/ProviderSettingsModal';
import { CANVAS_PRESETS, formatDeckLabel, getAssetUrl, type ProjectListItem } from '../types/studio';

type DashboardViewMode = 'grid' | 'list';
const VIEW_STORAGE_KEY = 'playdeck_dashboard_view';

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function readInitialViewMode(): DashboardViewMode {
  try {
    const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return stored === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<DashboardViewMode>(readInitialViewMode);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);
  const [deleteDeckModal, setDeleteDeckModal] = useState<{
    projectId: string;
    deckId: string;
    label: string;
    projectName: string;
  } | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await api.listProjects();
      setProjects(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to PlayDeck backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleChangeViewMode = (mode: DashboardViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore storage quota errors
    }
  };

  const handleRetryConnection = async () => {
    await reDetectBackend(false);
    await loadProjects();
  };

  const handleDuplicate = async (projectId: string) => {
    const cloned = await api.duplicateProject(projectId);
    await loadProjects();
    navigate(cloned.decks.length > 0 ? `/projects/${cloned.id}/studio` : `/projects/${cloned.id}/intake`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await api.deleteProject(deleteTarget.id);
    setDeleteTarget(null);
    await loadProjects();
  };

  const handleConfirmDeleteDeck = async () => {
    if (!deleteDeckModal) return;
    await api.deleteDeck(deleteDeckModal.deckId);
    setDeleteDeckModal(null);
    await loadProjects();
  };

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.pitch.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        onBackendConnected={() => void loadProjects()}
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('/projects/new')}
            className="h-8 px-3.5 rounded-[6px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
          >
            <Plus size={14} />
            <span>New App Deck</span>
          </button>
        }
      />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 flex-1 space-y-6">
        {/* Quick Store Tools Strip */}
        <section
          aria-label="Store Tools Shortcut"
          className="rounded-[12px] border p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-[8px] border flex items-center justify-center shrink-0"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <ImageIcon size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13.5px] font-semibold">Store Utility: 512×512 App Icon &amp; Logo Converter</span>
                <span
                  className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border inline-flex items-center gap-1.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--accent-signal)' }}
                  />
                  PNG32 · ZIP PACK
                </span>
              </div>
              <p className="text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>
                Convert SVG, PNG, JPG, or WebP logos to Play Console 512×512 PNG &amp; Android mipmap icons.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/tools/icon-512')}
            className="h-8 px-3 rounded-[7px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-auto"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <span>Open Converter</span>
            <ArrowRight size={13} />
          </button>
        </section>

        {/* Page Header + Search & View Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[20px] font-semibold tracking-tight">App Projects</h1>
              <span
                className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[5px] border"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                {filteredProjects.length}
                {searchQuery.trim() ? ` / ${projects.length}` : ''}
              </span>
            </div>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              Self-hosted Play Store screenshot decks &amp; 1024×500 Feature Graphics.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                className="w-full h-9 pl-8 pr-3 rounded-[7px] border text-[12.5px] outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div
              className="flex items-center gap-1 p-1 rounded-[7px] border"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => handleChangeViewMode('grid')}
                title="Grid view"
                className="h-7 w-7 rounded-[5px] flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: viewMode === 'grid' ? 'var(--bg-surface-subtle)' : 'transparent',
                  color: viewMode === 'grid' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode('list')}
                title="List view"
                className="h-7 w-7 rounded-[5px] flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: viewMode === 'list' ? 'var(--bg-surface-subtle)' : 'transparent',
                  color: viewMode === 'list' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <List size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Content Area */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 rounded-[14px] border animate-pulse"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            className="rounded-[14px] border p-10 text-center flex flex-col items-center justify-center"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="w-11 h-11 rounded-[10px] border flex items-center justify-center mb-4"
              style={{ backgroundColor: 'var(--bg-surface-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <Server size={20} style={{ color: 'var(--status-danger)' }} />
            </div>
            <h2 className="text-[15px] font-semibold">Local Backend Not Reachable</h2>
            <p className="text-[13px] max-w-lg mt-1.5 mb-5" style={{ color: 'var(--text-secondary)' }}>
              {loadError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleRetryConnection()}
                className="h-9 px-4 rounded-[6px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
              >
                <RefreshCw size={14} />
                Retry Auto-Detect
              </button>
              <button
                type="button"
                onClick={() => setBackendModalOpen(true)}
                className="h-9 px-4 rounded-[6px] border text-[13px] font-medium cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Configure Backend URL
              </button>
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div
            className="rounded-[14px] border border-dashed p-12 text-center flex flex-col items-center justify-center"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="w-11 h-11 rounded-[10px] border flex items-center justify-center mb-4"
              style={{ backgroundColor: 'var(--bg-surface-subtle)', borderColor: 'var(--border-subtle)' }}
            >
              <Layers size={20} style={{ color: 'var(--text-secondary)' }} />
            </div>
            <h2 className="text-[15px] font-semibold">No app decks yet</h2>
            <p className="text-[13px] max-w-md mt-1.5 mb-5" style={{ color: 'var(--text-secondary)' }}>
              Upload 2–8 raw screenshots of your Android app and let Gemini Vision assemble a cohesive, pixel-accurate Play Store deck.
            </p>
            <button
              type="button"
              onClick={() => navigate('/projects/new')}
              className="h-9 px-4 rounded-[6px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
            >
              <Plus size={14} />
              Create Your First Deck
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div
            className="rounded-[14px] border p-10 text-center space-y-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <p className="text-[14px] font-medium">No projects match &ldquo;{searchQuery}&rdquo;</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="h-8 px-3 rounded-[6px] border text-[12px] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Clear Search
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-3">
            {filteredProjects.map((proj) => {
              const latestDeck = proj.decks[proj.decks.length - 1];
              const primaryDeck = proj.decks[0];
              const targetRoute = primaryDeck
                ? `/projects/${proj.id}/studio?deck=${encodeURIComponent(latestDeck?.id ?? primaryDeck.id)}`
                : `/projects/${proj.id}/intake`;
              const uniqueLanguages = Array.from(new Set(proj.decks.map((d) => d.language.toUpperCase())));

              return (
                <div
                  key={proj.id}
                  className="rounded-[12px] border p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    {/* Compact contained thumbnail cluster */}
                    <button
                      type="button"
                      onClick={() => navigate(targetRoute)}
                      className="stage-dotted-bg w-28 h-20 rounded-[8px] border p-1.5 flex items-center justify-center gap-1 shrink-0 cursor-pointer overflow-hidden"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {proj.preview_thumbs.length > 0 ? (
                        proj.preview_thumbs.slice(0, 3).map((thumb, i) => (
                          <img
                            key={`${thumb.file_path}-${i}`}
                            src={getAssetUrl(thumb.file_path, thumb.version)}
                            alt=""
                            crossOrigin="anonymous"
                            className="h-full w-auto max-w-[30px] object-contain rounded-[3px]"
                          />
                        ))
                      ) : (
                        <Layers size={16} style={{ color: 'var(--text-muted)' }} />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => navigate(targetRoute)}
                          className="text-[15px] font-semibold truncate text-left cursor-pointer hover:underline"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {proj.name}
                        </button>
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-[5px] border"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {proj.category}
                        </span>
                        {uniqueLanguages.map((lang) => (
                          <span
                            key={lang}
                            className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[4px] border"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {lang}
                          </span>
                        ))}
                      </div>

                      <p className="text-[12.5px] line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                        {proj.pitch || 'No app description added yet.'}
                      </p>

                      {proj.decks.length > 0 && (
                        <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                          {proj.decks.map((d, idx) => {
                            const label = formatDeckLabel(d, idx);
                            const isLatest = d.id === latestDeck?.id;
                            return (
                              <div
                                key={d.id}
                                className="group/chip inline-flex items-center h-6 rounded-[5px] border transition-colors"
                                style={{
                                  borderColor: isLatest ? 'var(--border-strong)' : 'var(--border-subtle)',
                                  backgroundColor: isLatest ? 'var(--bg-surface-subtle)' : 'var(--bg-app)',
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/projects/${proj.id}/studio?deck=${encodeURIComponent(d.id)}`)
                                  }
                                  className="h-full pl-2 pr-1.5 flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={
                                      isLatest
                                        ? { backgroundColor: 'var(--accent-signal)' }
                                        : { border: '1px solid var(--border-strong)' }
                                    }
                                  />
                                  <span className="max-w-[140px] truncate">{label}</span>
                                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    ({d.slide_count})
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  title={`Delete ${label}`}
                                  onClick={() =>
                                    setDeleteDeckModal({
                                      projectId: proj.id,
                                      deckId: d.id,
                                      label,
                                      projectName: proj.name,
                                    })
                                  }
                                  className="h-full px-1 flex items-center justify-center cursor-pointer opacity-45 hover:opacity-100"
                                  style={{ color: 'var(--status-danger)' }}
                                >
                                  <X size={10} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          {latestDeck
                            ? `${latestDeck.slide_count} slides${
                                latestDeck.feature_graphic_enabled &&
                                CANVAS_PRESETS[latestDeck.canvas_preset]?.category !== 'social'
                                  ? ' + Banner'
                                  : ''
                              }`
                            : 'Draft project'}
                        </span>
                        <span>· {proj.screenshot_count} screens</span>
                        <span>· Updated {formatRelative(proj.updated_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Single-line right action bar */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(targetRoute)}
                      className="h-9 px-3.5 rounded-[7px] text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary-text)',
                      }}
                    >
                      <span>{primaryDeck ? 'Open Studio' : 'Setup Deck'}</span>
                      <ArrowUpRight size={14} />
                    </button>
                    <button
                      type="button"
                      title="Generate New Deck Variant"
                      onClick={() => navigate(`/projects/${proj.id}/intake`)}
                      className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <Sparkles size={14} />
                    </button>
                    <button
                      type="button"
                      title="Duplicate Project"
                      onClick={() => handleDuplicate(proj.id)}
                      className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      title="Delete Project"
                      onClick={() => setDeleteTarget(proj)}
                      className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => {
              const latestDeck = proj.decks[proj.decks.length - 1];
              const primaryDeck = proj.decks[0];
              const targetRoute = primaryDeck
                ? `/projects/${proj.id}/studio?deck=${encodeURIComponent(latestDeck?.id ?? primaryDeck.id)}`
                : `/projects/${proj.id}/intake`;
              const uniqueLanguages = Array.from(new Set(proj.decks.map((d) => d.language.toUpperCase())));
              const ambientColor = proj.extracted_palette[0];

              return (
                <article
                  key={proj.id}
                  className="group rounded-[14px] border overflow-hidden flex flex-col transition-colors"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  {/* Uncropped Contained Showcase Strip */}
                  <button
                    type="button"
                    onClick={() => navigate(targetRoute)}
                    className="stage-dotted-bg relative h-52 w-full p-4 pt-9 flex items-center justify-center gap-3 border-b cursor-pointer text-left overflow-hidden"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {ambientColor && (
                      <div
                        className="pointer-events-none absolute inset-0 opacity-15"
                        style={{
                          backgroundImage: `radial-gradient(circle at 50% 35%, ${ambientColor}, transparent 72%)`,
                        }}
                      />
                    )}

                    {/* Top Floating Category & Palette Dots */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <span
                        className="text-[10.5px] font-medium px-2 py-0.5 rounded-[5px] border backdrop-blur-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {proj.category}
                      </span>

                      {proj.extracted_palette.length > 0 && (
                        <div
                          className="flex items-center gap-1 px-1.5 py-1 rounded-[5px] border"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          {proj.extracted_palette.slice(0, 4).map((hex) => (
                            <span
                              key={hex}
                              className="w-2.5 h-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {proj.preview_thumbs.length > 0 ? (
                      proj.preview_thumbs.slice(0, 3).map((thumb, i) => (
                        <div
                          key={`${thumb.file_path}-${i}`}
                          className="relative h-full flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.02]"
                        >
                          <img
                            src={getAssetUrl(thumb.file_path, thumb.version)}
                            alt=""
                            crossOrigin="anonymous"
                            className="max-h-full w-auto max-w-[96px] object-contain rounded-[6px] drop-shadow-md"
                          />
                        </div>
                      ))
                    ) : (
                      <div className="flex flex-col items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                        <Layers size={18} />
                        <span className="text-[12px]">No screenshots uploaded</span>
                      </div>
                    )}
                  </button>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-semibold truncate">{proj.name}</h3>
                        <div className="flex items-center gap-1 shrink-0">
                          {uniqueLanguages.map((lang) => (
                            <span
                              key={lang}
                              className="font-mono-tech text-[10px] uppercase px-1.5 py-0.5 rounded-[4px] border"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {lang}
                            </span>
                          ))}
                        </div>
                      </div>

                      <p className="text-[12.5px] line-clamp-2 min-h-[36px]" style={{ color: 'var(--text-secondary)' }}>
                        {proj.pitch || 'No app description added yet.'}
                      </p>

                      {proj.decks.length > 0 && (
                        <div
                          className="rounded-[8px] border overflow-hidden mt-2"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-app)',
                          }}
                        >
                          <div
                            className="px-2.5 py-1.5 border-b flex items-center justify-between"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface-subtle)',
                            }}
                          >
                            <span
                              className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              DECKS ({proj.decks.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/projects/${proj.id}/intake`)}
                              className="font-mono-tech text-[10px] font-medium cursor-pointer hover:underline"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              + Variant
                            </button>
                          </div>
                          <div
                            className="divide-y max-h-[116px] overflow-y-auto"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            {proj.decks.map((d, idx) => {
                              const label = formatDeckLabel(d, idx);
                              const isLatest = d.id === latestDeck?.id;
                              return (
                                <div
                                  key={d.id}
                                  className="group/deckrow flex items-center justify-between gap-2 px-2.5 h-7 transition-colors"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate(`/projects/${proj.id}/studio?deck=${encodeURIComponent(d.id)}`)
                                    }
                                    className="flex-1 min-w-0 h-full flex items-center gap-2 text-left cursor-pointer"
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={
                                        isLatest
                                          ? { backgroundColor: 'var(--accent-signal)' }
                                          : { border: '1px solid var(--border-strong)' }
                                      }
                                    />
                                    <span
                                      className="text-[11.5px] font-medium truncate"
                                      style={{ color: 'var(--text-primary)' }}
                                    >
                                      {label}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className="font-mono-tech text-[10px] uppercase"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      {d.language} · {d.slide_count}s
                                    </span>
                                    <button
                                      type="button"
                                      title={`Delete ${label}`}
                                      onClick={() =>
                                        setDeleteDeckModal({
                                          projectId: proj.id,
                                          deckId: d.id,
                                          label,
                                          projectName: proj.name,
                                        })
                                      }
                                      className="opacity-0 group-hover/deckrow:opacity-80 hover:opacity-100 p-0.5 rounded cursor-pointer"
                                      style={{ color: 'var(--status-danger)' }}
                                    >
                                      <X size={11} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Spec Line + Unclipped Action Footer */}
                    <div className="space-y-3">
                      <div
                        className="flex items-center flex-wrap gap-x-2 gap-y-1 font-mono-tech text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>
                          {latestDeck
                            ? `${latestDeck.slide_count} slides${
                                latestDeck.feature_graphic_enabled &&
                                CANVAS_PRESETS[latestDeck.canvas_preset]?.category !== 'social'
                                  ? ' + Banner'
                                  : ''
                              }`
                            : `${proj.screenshot_count} raw screens`}
                        </span>
                        {latestDeck && <span>· {proj.screenshot_count} screens</span>}
                        <span>· {formatRelative(proj.updated_at)}</span>
                      </div>

                      <div
                        className="flex items-center gap-1.5 pt-3 border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <button
                          type="button"
                          onClick={() => navigate(targetRoute)}
                          className="flex-1 h-9 px-3.5 rounded-[7px] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary-text)',
                          }}
                        >
                          <span>{primaryDeck ? 'Open Studio' : 'Setup Deck'}</span>
                          <ArrowUpRight size={14} />
                        </button>
                        <button
                          type="button"
                          title="Generate New Deck Variant"
                          onClick={() => navigate(`/projects/${proj.id}/intake`)}
                          className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <Sparkles size={14} />
                        </button>
                        <button
                          type="button"
                          title="Duplicate Project"
                          onClick={() => handleDuplicate(proj.id)}
                          className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={() => setDeleteTarget(proj)}
                          className="h-9 w-9 rounded-[7px] border flex items-center justify-center cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            className="w-full max-w-sm rounded-[14px] border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">Delete &ldquo;{deleteTarget.name}&rdquo;?</h3>
              <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                This permanently deletes all uploaded screenshots, decks, and generated backgrounds from local &amp; S3 storage.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-8 px-3 rounded-[6px] border text-[13px] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="h-8 px-3 rounded-[6px] text-[13px] font-medium text-white cursor-pointer"
                style={{ backgroundColor: 'var(--status-danger)' }}
              >
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete deck confirmation modal */}
      {deleteDeckModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            className="w-full max-w-sm rounded-[14px] border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-[15px] font-semibold">
                Delete &ldquo;{deleteDeckModal.label}&rdquo;?
              </h3>
              <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                This removes only this deck variant from <span className="font-medium">{deleteDeckModal.projectName}</span>. Uploaded screenshots remain untouched.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDeckModal(null)}
                className="h-8 px-3 rounded-[6px] border text-[13px] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteDeck()}
                className="h-8 px-3 rounded-[6px] text-[13px] font-medium text-white cursor-pointer"
                style={{ backgroundColor: 'var(--status-danger)' }}
              >
                Delete Deck
              </button>
            </div>
          </div>
        </div>
      )}

      <ProviderSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <BackendConnectionModal
        open={backendModalOpen}
        onClose={() => setBackendModalOpen(false)}
        onConnected={() => void loadProjects()}
      />
    </div>
  );
}
