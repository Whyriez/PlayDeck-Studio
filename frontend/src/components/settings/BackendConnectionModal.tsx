import { CheckCircle2, Loader2, RefreshCw, Server, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatBackendLabel,
  normalizeBackendUrl,
  probeBackendHealth,
  reDetectBackend,
  setCustomBackendUrl,
  useBackendConnection,
  type ProbeResult,
} from '../../api/backendConfig';

interface BackendConnectionModalProps {
  open: boolean;
  onClose: () => void;
  onConnected?: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  'same-origin': 'Same-origin /api proxy',
  'local-auto': 'Auto-detected local backend',
  custom: 'Custom browser override',
  env: 'Build env (VITE_API_BASE_URL)',
  none: 'Not detected',
};

export function BackendConnectionModal({
  open,
  onClose,
  onConnected,
}: BackendConnectionModalProps) {
  const conn = useBackendConnection();
  const [urlDraft, setUrlDraft] = useState(conn.customUrl || '');
  const [busy, setBusy] = useState(false);
  const [probeFeedback, setProbeFeedback] = useState<ProbeResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrlDraft(conn.customUrl || '');
    setProbeFeedback(null);
  }, [open, conn.customUrl]);

  if (!open) return null;

  const handleTest = async () => {
    setBusy(true);
    setProbeFeedback(null);
    try {
      const target = normalizeBackendUrl(urlDraft) || conn.baseUrl || 'http://127.0.0.1:8000';
      const result = await probeBackendHealth(target);
      setProbeFeedback(result);
    } finally {
      setBusy(false);
    }
  };

  const handleAutoDetect = async () => {
    setBusy(true);
    setProbeFeedback(null);
    setUrlDraft('');
    try {
      const next = await reDetectBackend(true);
      if (next.status === 'connected') {
        onConnected?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProbeFeedback(null);
    try {
      const next = await setCustomBackendUrl(urlDraft);
      if (next.status === 'connected') {
        onConnected?.();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const statusColor =
    conn.status === 'connected'
      ? 'var(--status-success)'
      : conn.status === 'detecting'
        ? 'var(--status-warning, #D97706)'
        : 'var(--status-danger)';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-lg rounded-[14px] border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.22)',
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Server size={16} style={{ color: 'var(--text-secondary)' }} />
            <div>
              <h2 className="text-[15px] font-semibold">Local Backend Connection</h2>
              <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                Connect hosted frontend to your local PlayDeck FastAPI server
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-[6px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Live status summary */}
          <div
            className="rounded-[10px] border p-3.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: statusColor }}
                />
                <span className="text-[13px] font-semibold">{formatBackendLabel(conn)}</span>
              </div>
              <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {conn.version ? `v${conn.version}` : conn.status.toUpperCase()}
              </span>
            </div>
            <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              Source: <span className="font-medium">{SOURCE_LABELS[conn.source] ?? conn.source}</span>
              {conn.baseUrl && (
                <>
                  {' '}
                  · <code className="font-mono-tech text-[11px]">{conn.baseUrl}</code>
                </>
              )}
            </div>
            {conn.error && (
              <p className="text-[12px] pt-1" style={{ color: 'var(--status-danger)' }}>
                {conn.error}
              </p>
            )}
          </div>

          {/* URL override input */}
          <div className="space-y-2">
            <label className="block text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Backend URL Override (leave blank to auto-detect)
            </label>
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="http://127.0.0.1:8000"
              className="w-full h-9 px-3 rounded-[6px] border text-[13px] font-mono-tech outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAutoDetect}
                disabled={busy}
                className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
                Auto-Detect Local
              </button>
              <button
                type="button"
                onClick={handleTest}
                disabled={busy}
                className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {busy && <Loader2 size={12} className="animate-spin" />}
                Test URL
              </button>
              <button
                type="button"
                onClick={() => setUrlDraft('http://127.0.0.1:8000')}
                className="h-7 px-2 rounded-[6px] text-[11px] font-mono-tech cursor-pointer"
                style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                127.0.0.1:8000
              </button>
              <button
                type="button"
                onClick={() => setUrlDraft('http://localhost:8000')}
                className="h-7 px-2 rounded-[6px] text-[11px] font-mono-tech cursor-pointer"
                style={{ color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                localhost:8000
              </button>
            </div>
          </div>

          {probeFeedback && (
            <div
              className="text-[12px] flex items-center gap-1.5"
              style={{ color: probeFeedback.ok ? 'var(--status-success)' : 'var(--status-danger)' }}
            >
              {probeFeedback.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              <span>
                {probeFeedback.ok
                  ? `Connected to ${probeFeedback.baseUrl || 'same-origin'} (${probeFeedback.latencyMs}ms)`
                  : `Failed (${probeFeedback.baseUrl || 'same-origin'}): ${probeFeedback.error}`}
              </span>
            </div>
          )}

          {/* Setup hint */}
          <div
            className="rounded-[8px] border p-3 text-[12px] space-y-1"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Running frontend on your domain + backend locally?
            </div>
            <p>
              Start only the local backend with <code className="font-mono-tech">.\start-backend.ps1</code> or{' '}
              <code className="font-mono-tech">./start-backend.sh</code> (port 8000). Auto-detect probes same-origin,{' '}
              <code className="font-mono-tech">127.0.0.1:8000</code>, and{' '}
              <code className="font-mono-tech">localhost:8000</code>. If your browser blocks HTTPS → HTTP loopback, paste an HTTPS tunnel URL here.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-[6px] border text-[13px] font-medium cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 px-4 rounded-[6px] text-[13px] font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
            >
              {busy ? 'Checking...' : 'Save & Connect'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
