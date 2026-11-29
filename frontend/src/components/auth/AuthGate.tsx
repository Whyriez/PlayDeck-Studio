import { Eye, EyeOff, KeyRound, Loader2, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { reDetectBackend } from '../../api/backendConfig';
import { api, clearAuthToken, setAuthToken, subscribeUnauthorized } from '../../api/client';
import type { AuthStatusResponse, AuthUser } from '../../types/studio';
import { BackendStatusButton } from '../settings/BackendStatusButton';
import { AuthContext } from './AuthContext';

export function AuthGate({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [connError, setConnError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showCliHelp, setShowCliHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    setConnError(null);
    try {
      const res = await api.getAuthStatus();
      setStatus(res);
    } catch (err) {
      setConnError(err instanceof Error ? err.message : 'Unable to reach PlayDeck backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    return subscribeUnauthorized(() => {
      setStatus((prev) =>
        prev
          ? { ...prev, authenticated: false, user: null }
          : { setup_required: false, authenticated: false, user: null }
      );
    });
  }, [refreshAuth]);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore network failure during sign-out
    } finally {
      clearAuthToken();
      setPassword('');
      setConfirmPassword('');
      await refreshAuth();
    }
  }, [refreshAuth]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) {
      setFormError('Username is required.');
      return;
    }

    if (status?.setup_required) {
      if (password.length < 8) {
        setFormError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Password and confirmation do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = status?.setup_required
        ? await api.setupInitialAdmin({ username: cleanUser, password })
        : await api.login({ username: cleanUser, password });
      setAuthToken(res.token);
      setPassword('');
      setConfirmPassword('');
      setStatus({
        setup_required: false,
        authenticated: true,
        user: res.user,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !status) {
    return (
      <div
        className="min-h-screen flex items-center justify-center gap-2.5"
        style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-secondary)' }}
      >
        <Loader2 size={17} className="animate-spin" />
        <span className="text-[13px] font-medium">Checking workspace authentication...</span>
      </div>
    );
  }

  if (connError && !status) {
    return (
      <div
        className="min-h-screen stage-dotted-bg flex items-center justify-center p-4"
        style={{ color: 'var(--text-primary)' }}
      >
        <div
          className="w-full max-w-md rounded-[14px] border p-6 space-y-4 shadow-lg"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[16px] font-semibold">Backend Connection Required</h1>
            <BackendStatusButton onConnected={() => void refreshAuth()} />
          </div>
          <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
            {connError}
          </p>
          <button
            type="button"
            onClick={() => void reDetectBackend(false).then(() => refreshAuth())}
            className="w-full h-9 rounded-[7px] text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
          >
            <RefreshCw size={14} />
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (status?.authenticated && status.user) {
    const authValue = {
      user: status.user as AuthUser,
      logout: handleLogout,
      refreshAuth,
    };
    return <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>;
  }

  const isSetup = Boolean(status?.setup_required);

  return (
    <div
      className="min-h-screen stage-dotted-bg flex flex-col items-center justify-center p-4"
      style={{ color: 'var(--text-primary)' }}
    >
      <div
        className="w-full max-w-[400px] rounded-[14px] border shadow-xl overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Header Bar */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-7 h-7 rounded-[6px] border flex items-center justify-center shrink-0"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-subtle)' }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="1.5" y="1.5" width="5.5" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
                <rect x="9" y="1.5" width="5.5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
                <rect x="9" y="8.5" width="5.5" height="6" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
                <rect x="1.5" y="11.5" width="5.5" height="3" rx="1.2" fill="var(--accent-signal)" />
              </svg>
            </span>
            <div>
              <div className="text-[14px] font-semibold tracking-tight leading-tight">PlayDeck Studio</div>
              <div className="font-mono-tech text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
                {isSetup ? 'Initial Setup' : 'Workspace Access'}
              </div>
            </div>
          </div>

          <BackendStatusButton compact onConnected={() => void refreshAuth()} />
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              {isSetup ? (
                <ShieldCheck size={16} style={{ color: 'var(--accent-signal)' }} />
              ) : (
                <KeyRound size={15} style={{ color: 'var(--text-secondary)' }} />
              )}
              <h1 className="text-[16px] font-semibold tracking-tight">
                {isSetup ? 'Create Owner Account' : 'Sign In to Studio'}
              </h1>
            </div>
            <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {isSetup
                ? 'First-time setup: create your local owner credentials so only authorized users can access your decks and API keys.'
                : 'Enter your workspace credentials to manage Play Store decks, screenshots, and provider settings.'}
            </p>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium block" style={{ color: 'var(--text-secondary)' }}>
              Username
            </label>
            <input
              type="text"
              required
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={isSetup ? 'e.g. admin' : 'Username'}
              className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Password {isSetup && <span style={{ color: 'var(--text-muted)' }}>(min 8 chars)</span>}
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-[11px] flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showPassword ? <EyeOff size={11} /> : <Eye size={11} />}
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={isSetup ? 8 : 1}
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {isSetup && (
            <div className="space-y-1">
              <label className="text-[12px] font-medium block" style={{ color: 'var(--text-secondary)' }}>
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          )}

          {formError && (
            <p className="text-[12px] font-medium" style={{ color: 'var(--status-danger)' }}>
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-9 rounded-[7px] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-text)',
            }}
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            <span>{isSetup ? 'Complete Setup & Enter Studio' : 'Sign In'}</span>
          </button>

          {!isSetup && (
            <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowCliHelp((v) => !v)}
                className="text-[11px] flex items-center gap-1.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Terminal size={11} />
                <span>Forgot password? Reset via CLI</span>
              </button>
              {showCliHelp && (
                <div
                  className="mt-2 rounded-[7px] border p-2.5 text-[11px] space-y-1"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-app)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div>Run in the backend directory:</div>
                  <code className="block font-mono-tech text-[10.5px] select-all" style={{ color: 'var(--text-primary)' }}>
                    python -m app.cli reset-password --username {username.trim().toLowerCase() || '<username>'}
                  </code>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
