import { CheckCircle2, Eye, EyeOff, Loader2, RotateCcw, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { ProvidersResponse, ProvidersUpdatePayload, ProviderTestResponse } from '../../types/studio';

interface ProviderSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProviderSettingsModal({ open, onClose }: ProviderSettingsModalProps) {
  const [status, setStatus] = useState<ProvidersResponse | null>(null);
  const [geminiKeysInput, setGeminiKeysInput] = useState('');
  const [showGeminiInput, setShowGeminiInput] = useState(false);
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [cfAccountId, setCfAccountId] = useState('');
  const [cfApiToken, setCfApiToken] = useState('');
  const [pollKey, setPollKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResponse>>({});
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    api
      .getProviders()
      .then((res) => {
        setStatus(res);
        setGeminiModel(res.gemini.model || 'gemini-2.5-flash');
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const payload: ProvidersUpdatePayload = { gemini_model: geminiModel };
      if (geminiKeysInput.trim()) payload.gemini_api_key = geminiKeysInput.trim();
      if (cfAccountId.trim()) payload.cloudflare_account_id = cfAccountId.trim();
      if (cfApiToken.trim()) payload.cloudflare_api_token = cfApiToken.trim();
      if (pollKey.trim()) payload.pollinations_api_key = pollKey.trim();

      const updated = await api.updateProviders(payload);
      setStatus(updated);
      setGeminiKeysInput('');
      setCfAccountId('');
      setCfApiToken('');
      setPollKey('');
      setMessage('Provider settings saved to local database.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleResetGeminiToEnv = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateProviders({ clear_gemini_db_keys: true });
      setStatus(updated);
      setGeminiKeysInput('');
      setMessage('Cleared database override — now using Gemini keys from .env.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to reset Gemini keys');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: 'gemini' | 'cloudflare' | 'pollinations') => {
    setTesting(provider);
    try {
      const res = await api.testProvider(provider);
      setTestResults((prev) => ({ ...prev, [provider]: res }));
    } finally {
      setTesting(null);
    }
  };

  const renderBadge = (configured: boolean, source: string, hint: string) => (
    <span
      className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[4px] border"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface-subtle)',
        color: configured ? 'var(--status-success)' : 'var(--text-muted)',
      }}
    >
      {configured ? `${source.toUpperCase()} · ${hint || 'Ready'}` : 'Not configured'}
    </span>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-xl rounded-[14px] border shadow-xl overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-[15px] font-semibold">Provider &amp; API Settings</h2>
            <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Database values override <code className="font-mono-tech">.env</code>. Keys are masked once saved.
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

        <form onSubmit={handleSave} className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Gemini Multi-Key Pool */}
          <section className="space-y-2.5 p-3.5 rounded-[10px] border" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[13px] font-semibold">1. Google Gemini API (Multi-Key Rotating Pool)</span>
              <div className="flex items-center gap-1.5">
                {status?.gemini.key_count && status.gemini.key_count > 1 ? (
                  <span
                    className="font-mono-tech text-[10px] px-2 py-0.5 rounded-[4px] border"
                    style={{
                      borderColor: 'var(--accent-focus)',
                      backgroundColor: 'var(--accent-focus-soft)',
                      color: 'var(--accent-focus)',
                    }}
                  >
                    ROTATING · {status.gemini.key_count} KEYS
                  </span>
                ) : null}
                {status && renderBadge(status.gemini.configured, status.gemini.source, status.gemini.masked_hint)}
              </div>
            </div>

            {/* Masked active pool preview */}
            {status && status.gemini.masked_keys.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {status.gemini.masked_keys.map((hint, idx) => (
                  <span
                    key={`${hint}-${idx}`}
                    className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[4px] border"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    #{idx + 1} {hint}
                  </span>
                ))}
                {status.gemini.source === 'db' && (
                  <button
                    type="button"
                    onClick={handleResetGeminiToEnv}
                    disabled={saving}
                    className="h-6 px-2 rounded-[4px] border text-[11px] flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    title="Clear DB override and use keys from .env"
                  >
                    <RotateCcw size={10} />
                    Use .env
                  </button>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Paste 1 or more keys (separated by comma or newline) for round-robin &amp; 429 failover:
                </span>
                <button
                  type="button"
                  onClick={() => setShowGeminiInput((v) => !v)}
                  className="text-[11px] flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {showGeminiInput ? <EyeOff size={11} /> : <Eye size={11} />}
                  {showGeminiInput ? 'Hide' : 'Show'}
                </button>
              </div>
              <textarea
                rows={showGeminiInput ? 3 : 2}
                value={geminiKeysInput}
                onChange={(e) => setGeminiKeysInput(e.target.value)}
                placeholder={
                  status?.gemini.configured
                    ? 'Leave blank to keep current pool, or paste new comma/newline-separated AIza... keys'
                    : 'AIzaKey1,\nAIzaKey2,\nAIzaKey3'
                }
                className="w-full p-2.5 rounded-[6px] border text-[12px] font-mono-tech outline-none resize-y"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                  WebkitTextSecurity: showGeminiInput ? 'none' : 'disc',
                } as React.CSSProperties}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="h-9 px-3 rounded-[6px] border text-[13px] outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              </select>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleTest('gemini')}
                  disabled={testing === 'gemini'}
                  className="h-9 px-3 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  {testing === 'gemini' && <Loader2 size={12} className="animate-spin" />}
                  Test All Gemini Keys
                </button>
              </div>
            </div>

            {testResults.gemini && (
              <div
                className="text-[12px] flex items-center gap-1.5"
                style={{ color: testResults.gemini.ok ? 'var(--status-success)' : 'var(--status-danger)' }}
              >
                {testResults.gemini.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                <span>
                  {testResults.gemini.message} ({testResults.gemini.latency_ms}ms)
                </span>
              </div>
            )}
          </section>

          {/* Cloudflare Workers AI */}
          <section className="space-y-2.5 p-3.5 rounded-[10px] border" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">2. Cloudflare Workers AI (Optional FLUX Backdrops)</span>
              {status && renderBadge(status.cloudflare.configured, status.cloudflare.source, status.cloudflare.masked_hint)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={cfAccountId}
                onChange={(e) => setCfAccountId(e.target.value)}
                placeholder="Cloudflare Account ID"
                className="h-9 px-3 rounded-[6px] border text-[13px] outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
              <input
                type="password"
                value={cfApiToken}
                onChange={(e) => setCfApiToken(e.target.value)}
                placeholder="Cloudflare API Token"
                className="h-9 px-3 rounded-[6px] border text-[13px] outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleTest('cloudflare')}
                disabled={testing === 'cloudflare'}
                className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {testing === 'cloudflare' && <Loader2 size={12} className="animate-spin" />}
                Test Cloudflare
              </button>
              {testResults.cloudflare && (
                <span
                  className="text-[12px] flex items-center gap-1"
                  style={{ color: testResults.cloudflare.ok ? 'var(--status-success)' : 'var(--status-danger)' }}
                >
                  {testResults.cloudflare.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                  {testResults.cloudflare.message}
                </span>
              )}
            </div>
          </section>

          {/* Pollinations */}
          <section className="space-y-2.5 p-3.5 rounded-[10px] border" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">3. Pollinations.ai (Secondary Free Fallback)</span>
              {status && renderBadge(status.pollinations.configured, status.pollinations.source, status.pollinations.masked_hint)}
            </div>
            <input
              type="password"
              value={pollKey}
              onChange={(e) => setPollKey(e.target.value)}
              placeholder="Optional Pollinations API key (works anonymously too)"
              className="w-full h-9 px-3 rounded-[6px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleTest('pollinations')}
                disabled={testing === 'pollinations'}
                className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {testing === 'pollinations' && <Loader2 size={12} className="animate-spin" />}
                Test Pollinations
              </button>
              {testResults.pollinations && (
                <span
                  className="text-[12px] flex items-center gap-1"
                  style={{ color: testResults.pollinations.ok ? 'var(--status-success)' : 'var(--status-danger)' }}
                >
                  {testResults.pollinations.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                  {testResults.pollinations.message}
                </span>
              )}
            </div>
          </section>

          {message && (
            <p className="text-[12px] font-medium" style={{ color: 'var(--accent-focus)' }}>
              {message}
            </p>
          )}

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
              disabled={saving}
              className="h-9 px-4 rounded-[6px] text-[13px] font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
