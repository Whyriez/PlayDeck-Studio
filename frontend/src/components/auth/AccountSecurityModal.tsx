import { CheckCircle2, KeyRound, Loader2, LogOut, Terminal, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from './AuthContext';

interface AccountSecurityModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountSecurityModal({ open, onClose }: AccountSecurityModalProps) {
  const auth = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!open || !auth) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(res.message || 'Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-md rounded-[14px] border shadow-xl overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-7 h-7 rounded-[6px] border flex items-center justify-center"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-subtle)' }}
            >
              <KeyRound size={14} />
            </div>
            <div>
              <h2 className="text-[14.5px] font-semibold">Account &amp; Password</h2>
              <p className="text-[11.5px] font-mono-tech" style={{ color: 'var(--text-secondary)' }}>
                Signed in as {auth.user.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="space-y-1">
            <label className="text-[11.5px] font-medium block" style={{ color: 'var(--text-secondary)' }}>
              Current Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium block" style={{ color: 'var(--text-secondary)' }}>
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium block" style={{ color: 'var(--text-secondary)' }}>
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-9 px-3 rounded-[7px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {error && (
            <p className="text-[12px]" style={{ color: 'var(--status-danger)' }}>
              {error}
            </p>
          )}
          {success && (
            <div className="text-[12px] flex items-center gap-1.5" style={{ color: 'var(--status-success)' }}>
              <CheckCircle2 size={13} />
              <span>{success}</span>
            </div>
          )}

          <div
            className="rounded-[8px] border p-2.5 text-[11px] space-y-1"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)', color: 'var(--text-secondary)' }}
          >
            <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
              <Terminal size={12} />
              <span>CLI Recovery Command</span>
            </div>
            <code className="block font-mono-tech text-[10.5px] select-all" style={{ color: 'var(--text-muted)' }}>
              python -m app.cli reset-password --username {auth.user.username}
            </code>
          </div>

          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                onClose();
                void auth.logout();
              }}
              className="h-8 px-3 rounded-[6px] border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-danger)' }}
            >
              <LogOut size={13} />
              Sign Out
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-[6px] border text-[12px] cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-8 px-3.5 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-text)' }}
              >
                {saving && <Loader2 size={12} className="animate-spin" />}
                Update Password
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
