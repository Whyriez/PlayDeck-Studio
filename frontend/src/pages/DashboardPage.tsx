import { Copy, Layers, Plus, RefreshCw, Server, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { reDetectBackend } from '../api/backendConfig';
import { api } from '../api/client';
import { TopBar } from '../components/layout/TopBar';
import { BackendConnectionModal } from '../components/settings/BackendConnectionModal';
import { ProviderSettingsModal } from '../components/settings/ProviderSettingsModal';
import { getAssetUrl, type ProjectListItem } from '../types/studio';

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectListItem | null>(null);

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

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        onBackendConnected={() => void loadProjects()}
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('/projects/new')}
            className="h-8 px-3.5 rounded-[6px] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
          >
            <Plus size={14} />
            <span>New App Deck</span>
          </button>
        }
      />

      <main className="max-w-6xl w-full mx-auto px-6 py-8 flex-1">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight">App Projects</h1>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              Self-hosted Play Store screenshot decks &amp; 1024×500 Feature Graphics.
            </p>
          </div>
          <span className="font-mono-tech text-[12px]" style={{ color: 'var(--text-muted)' }}>
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-64 rounded-[14px] border animate-pulse"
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
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => {
              const primaryDeck = proj.decks[0];
              const targetRoute = primaryDeck
                ? `/projects/${proj.id}/studio`
                : `/projects/${proj.id}/intake`;

              return (
                <div
                  key={proj.id}
                  className="group rounded-[14px] border overflow-hidden flex flex-col transition-colors"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  {/* Thumbnail strip */}
                  <button
                    type="button"
                    onClick={() => navigate(targetRoute)}
                    className="h-44 w-full p-3 flex items-center justify-center gap-2 border-b cursor-pointer text-left"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {proj.preview_thumbs.length > 0 ? (
                      proj.preview_thumbs.slice(0, 3).map((thumb, i) => (
                        <div
                          key={`${thumb.file_path}-${i}`}
                          className="h-full aspect-[9/16] rounded-[6px] overflow-hidden border bg-black/5 flex items-center justify-center"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <img
                            src={getAssetUrl(thumb.file_path, thumb.version)}
                            alt=""
                            crossOrigin="anonymous"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))
                    ) : (
                      <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        No screenshots uploaded
                      </span>
                    )}
                  </button>

                  {/* Metadata */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-semibold truncate">{proj.name}</h3>
                        <div className="flex items-center gap-1 shrink-0">
                          {proj.decks.map((d) => (
                            <span
                              key={d.id}
                              className="font-mono-tech text-[10px] uppercase px-1.5 py-0.5 rounded-[4px] border"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {d.language}
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="text-[12px] mt-1 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                        {proj.pitch || proj.category}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {primaryDeck
                          ? `${primaryDeck.slide_count} slides${primaryDeck.feature_graphic_enabled ? ' + Banner' : ''}`
                          : `${proj.screenshot_count} raw screens`}
                        {' · '}
                        {formatRelative(proj.updated_at)}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(targetRoute)}
                          className="h-7 px-2.5 rounded-[6px] text-[12px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary-text)',
                          }}
                        >
                          {primaryDeck ? 'Open Studio' : 'Setup'}
                        </button>
                        <button
                          type="button"
                          title="Duplicate Project"
                          onClick={() => handleDuplicate(proj.id)}
                          className="h-7 w-7 rounded-[6px] border flex items-center justify-center cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={() => setDeleteTarget(proj)}
                          className="h-7 w-7 rounded-[6px] border flex items-center justify-center cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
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
                This permanently deletes all uploaded screenshots, decks, and generated backgrounds from local storage.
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

      <ProviderSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <BackendConnectionModal
        open={backendModalOpen}
        onClose={() => setBackendModalOpen(false)}
        onConnected={() => void loadProjects()}
      />
    </div>
  );
}
