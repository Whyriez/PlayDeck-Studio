import { CheckCircle2, Cloud, Eye, EyeOff, HardDrive, HardDriveUpload, Loader2, RotateCcw, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type {
  ProvidersResponse,
  ProvidersUpdatePayload,
  ProviderTestResponse,
  S3SyncResponse,
} from '../../types/studio';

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
  const [storageMode, setStorageMode] = useState<'local' | 's3'>('local');
  const [s3Endpoint, setS3Endpoint] = useState('');
  const [s3Bucket, setS3Bucket] = useState('');
  const [s3Region, setS3Region] = useState('us-east-1');
  const [s3Prefix, setS3Prefix] = useState('');
  const [s3UsePathStyle, setS3UsePathStyle] = useState(true);
  const [s3AccessKeyId, setS3AccessKeyId] = useState('');
  const [s3SecretAccessKey, setS3SecretAccessKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [syncingS3, setSyncingS3] = useState(false);
  const [syncResult, setSyncResult] = useState<S3SyncResponse | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResponse>>({});
  const [message, setMessage] = useState<string | null>(null);

  const applyResponseState = (res: ProvidersResponse) => {
    setStatus(res);
    setGeminiModel(res.gemini.model || 'gemini-2.5-flash');
    setStorageMode(res.s3.mode || (res.s3.configured ? 's3' : 'local'));
    setS3Endpoint(res.s3.endpoint || '');
    setS3Bucket(res.s3.bucket || '');
    setS3Region(res.s3.region || 'us-east-1');
    setS3Prefix(res.s3.key_prefix || '');
    setS3UsePathStyle(res.s3.use_path_style);
  };

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    setSyncResult(null);
    api
      .getProviders()
      .then(applyResponseState)
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const payload: ProvidersUpdatePayload = {
        gemini_model: geminiModel,
        storage_mode: storageMode,
        aws_endpoint: s3Endpoint.trim(),
        aws_bucket: s3Bucket.trim(),
        aws_default_region: s3Region.trim() || 'us-east-1',
        aws_key_prefix: s3Prefix.trim(),
        aws_use_path_style_endpoint: s3UsePathStyle,
      };
      if (geminiKeysInput.trim()) payload.gemini_api_key = geminiKeysInput.trim();
      if (cfAccountId.trim()) payload.cloudflare_account_id = cfAccountId.trim();
      if (cfApiToken.trim()) payload.cloudflare_api_token = cfApiToken.trim();
      if (s3AccessKeyId.trim()) payload.aws_access_key_id = s3AccessKeyId.trim();
      if (s3SecretAccessKey.trim()) payload.aws_secret_access_key = s3SecretAccessKey.trim();

      const updated = await api.updateProviders(payload);
      applyResponseState(updated);
      setGeminiKeysInput('');
      setCfAccountId('');
      setCfApiToken('');
      setS3AccessKeyId('');
      setS3SecretAccessKey('');
      setMessage('Provider & storage settings saved to local database.');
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
      applyResponseState(updated);
      setGeminiKeysInput('');
      setMessage('Cleared database override — now using Gemini keys from .env.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to reset Gemini keys');
    } finally {
      setSaving(false);
    }
  };

  const handleResetS3ToEnv = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateProviders({ clear_s3_db_keys: true });
      applyResponseState(updated);
      setS3AccessKeyId('');
      setS3SecretAccessKey('');
      setMessage('Cleared database S3 override — now using S3 config from .env.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to reset S3 settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: 'gemini' | 'cloudflare' | 's3') => {
    setTesting(provider);
    try {
      const res = await api.testProvider(provider);
      setTestResults((prev) => ({ ...prev, [provider]: res }));
    } finally {
      setTesting(null);
    }
  };

  const handleSyncS3 = async () => {
    setSyncingS3(true);
    setSyncResult(null);
    setMessage(null);
    try {
      const res = await api.syncS3Storage();
      setSyncResult(res);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'S3 sync failed');
    } finally {
      setSyncingS3(false);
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

          {/* Asset Storage Backend (Local Disk vs S3-Compatible) */}
          <section className="space-y-3 p-3.5 rounded-[10px] border" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[13px] font-semibold">3. Asset Storage Backend</span>
              <div className="flex items-center gap-1.5">
                {status?.s3.source === 'db' && (
                  <button
                    type="button"
                    onClick={handleResetS3ToEnv}
                    disabled={saving}
                    className="h-6 px-2 rounded-[4px] border text-[11px] flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    title="Clear DB storage override and use .env"
                  >
                    <RotateCcw size={10} />
                    Use .env
                  </button>
                )}
                <span
                  className="font-mono-tech text-[11px] px-2 py-0.5 rounded-[4px] border"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-subtle)',
                    color: storageMode === 'local' || status?.s3.configured ? 'var(--status-success)' : 'var(--status-warning)',
                  }}
                >
                  {storageMode === 'local'
                    ? 'LOCAL · ./data/storage'
                    : status?.s3.configured
                      ? `S3 · ${status.s3.bucket}${status.s3.key_prefix ? `/${status.s3.key_prefix}` : ''}`
                      : 'S3 · Credentials Needed'}
                </span>
              </div>
            </div>

            {/* Storage Mode Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStorageMode('local')}
                className="p-2.5 rounded-[8px] border text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                style={{
                  borderColor: storageMode === 'local' ? 'var(--accent-focus)' : 'var(--border-subtle)',
                  backgroundColor: storageMode === 'local' ? 'var(--bg-surface-subtle)' : 'var(--bg-app)',
                }}
              >
                <HardDrive size={15} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold flex items-center gap-1.5">
                    <span>Local Disk</span>
                    {storageMode === 'local' && (
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-signal)' }} />
                    )}
                  </div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    Zero config · stores assets in ./data/storage
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStorageMode('s3')}
                className="p-2.5 rounded-[8px] border text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                style={{
                  borderColor: storageMode === 's3' ? 'var(--accent-focus)' : 'var(--border-subtle)',
                  backgroundColor: storageMode === 's3' ? 'var(--bg-surface-subtle)' : 'var(--bg-app)',
                }}
              >
                <Cloud size={15} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold flex items-center gap-1.5">
                    <span>S3 Object Storage</span>
                    {storageMode === 's3' && (
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-signal)' }} />
                    )}
                  </div>
                  <div className="text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    AWS S3, Cloudflare R2, MinIO, or Qinpanel
                  </div>
                </div>
              </button>
            </div>

            {storageMode === 'local' ? (
              <p className="text-[11.5px] rounded-[7px] border px-3 py-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)', color: 'var(--text-secondary)' }}>
                Screenshots and generated backdrops are saved strictly on local disk (<code className="font-mono-tech">./data/storage</code>). Switch to <strong>S3 Object Storage</strong> anytime to sync or offload media to S3.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={s3Endpoint}
                    onChange={(e) => setS3Endpoint(e.target.value)}
                    placeholder="https://s3.example.com"
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="text"
                    value={s3Prefix}
                    onChange={(e) => setS3Prefix(e.target.value)}
                    placeholder="Scope / Key Prefix (optional)"
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="text"
                    value={s3Bucket}
                    onChange={(e) => setS3Bucket(e.target.value)}
                    placeholder="Bucket name"
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="text"
                    value={s3Region}
                    onChange={(e) => setS3Region(e.target.value)}
                    placeholder="Region (e.g. us-east-1)"
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="text"
                    value={s3AccessKeyId}
                    onChange={(e) => setS3AccessKeyId(e.target.value)}
                    placeholder={
                      status?.s3.masked_access_key
                        ? `Access Key (${status.s3.masked_access_key} — leave blank to keep)`
                        : 'AWS_ACCESS_KEY_ID'
                    }
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="password"
                    value={s3SecretAccessKey}
                    onChange={(e) => setS3SecretAccessKey(e.target.value)}
                    placeholder={status?.s3.configured ? 'Secret Key (leave blank to keep)' : 'AWS_SECRET_ACCESS_KEY'}
                    className="h-9 px-3 rounded-[6px] border text-[12px] font-mono-tech outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label className="flex items-center gap-2 text-[12px] cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={s3UsePathStyle}
                      onChange={(e) => setS3UsePathStyle(e.target.checked)}
                    />
                    <span>Use Path-Style Endpoint (AWS_USE_PATH_STYLE_ENDPOINT)</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSyncS3}
                      disabled={syncingS3 || !status?.s3.configured}
                      className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5 disabled:opacity-45"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      title="Upload existing local ./data/storage files into S3"
                    >
                      {syncingS3 ? <Loader2 size={12} className="animate-spin" /> : <HardDriveUpload size={12} />}
                      Sync Local to S3
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTest('s3')}
                      disabled={testing === 's3'}
                      className="h-7 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer flex items-center gap-1.5"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      {testing === 's3' && <Loader2 size={12} className="animate-spin" />}
                      Test S3
                    </button>
                  </div>
                </div>

                {testResults.s3 && (
                  <div
                    className="text-[12px] flex items-center gap-1.5"
                    style={{ color: testResults.s3.ok ? 'var(--status-success)' : 'var(--status-danger)' }}
                  >
                    {testResults.s3.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                    <span>
                      {testResults.s3.message} ({testResults.s3.latency_ms}ms)
                    </span>
                  </div>
                )}
                {syncResult && (
                  <div className="text-[12px] flex items-center gap-1.5" style={{ color: 'var(--status-success)' }}>
                    <CheckCircle2 size={13} />
                    <span>{syncResult.message}</span>
                  </div>
                )}
              </>
            )}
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
