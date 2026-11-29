import { KeyRound, Layers, Moon, Settings, Sun, Wrench } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStudioStore } from '../../store/useStudioStore';
import { AccountSecurityModal } from '../auth/AccountSecurityModal';
import { useAuth } from '../auth/AuthContext';
import { BackendStatusButton } from '../settings/BackendStatusButton';

interface TopBarProps {
  rightSlot?: ReactNode;
  onOpenSettings?: () => void;
  onBackendConnected?: () => void;
}

export function TopBar({ rightSlot, onOpenSettings, onBackendConnected }: TopBarProps) {
  const location = useLocation();
  const studioTheme = useStudioStore((s) => s.studioTheme);
  const toggleStudioTheme = useStudioStore((s) => s.toggleStudioTheme);
  const auth = useAuth();
  const [accountOpen, setAccountOpen] = useState(false);

  const isToolsActive = location.pathname.startsWith('/tools');

  return (
    <header
      className="h-[56px] w-full border-b px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-4 min-w-0">
        <Link to="/" className="flex items-center gap-2.5 no-underline shrink-0" style={{ color: 'var(--text-primary)' }}>
          <span
            className="w-7 h-7 rounded-[6px] border flex items-center justify-center"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-subtle)' }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="1.5" y="1.5" width="5.5" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
              <rect x="9" y="1.5" width="5.5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
              <rect x="9" y="8.5" width="5.5" height="6" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
              <rect x="1.5" y="11.5" width="5.5" height="3" rx="1.2" fill="var(--accent-signal)" />
            </svg>
          </span>
          <span className="font-semibold text-[15px] tracking-tight hidden sm:inline">PlayDeck Studio</span>
        </Link>

        <nav
          aria-label="Primary Workspace"
          className="flex items-center gap-1 p-1 rounded-[8px] border"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Link
            to="/"
            className="h-7 px-2.5 rounded-[6px] text-[12px] font-medium no-underline flex items-center gap-1.5 transition-colors whitespace-nowrap"
            style={{
              backgroundColor: !isToolsActive ? 'var(--bg-surface)' : 'transparent',
              color: !isToolsActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: !isToolsActive ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            <Layers size={13} />
            <span>Projects</span>
            {!isToolsActive && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--accent-signal)' }}
              />
            )}
          </Link>
          <Link
            to="/tools"
            className="h-7 px-2.5 rounded-[6px] text-[12px] font-medium no-underline flex items-center gap-1.5 transition-colors whitespace-nowrap"
            style={{
              backgroundColor: isToolsActive ? 'var(--bg-surface)' : 'transparent',
              color: isToolsActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: isToolsActive ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            <Wrench size={13} />
            <span>Store Tools</span>
            {isToolsActive && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--accent-signal)' }}
              />
            )}
          </Link>
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <BackendStatusButton onConnected={onBackendConnected} />

        <button
          type="button"
          onClick={toggleStudioTheme}
          title={studioTheme === 'light' ? 'Switch to Dark Studio' : 'Switch to Light Studio'}
          className="h-8 w-8 rounded-[6px] border flex items-center justify-center cursor-pointer transition-colors"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-secondary)',
          }}
        >
          {studioTheme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            title="Provider & API Settings"
            className="h-8 px-3 rounded-[6px] border flex items-center gap-1.5 text-[13px] font-medium cursor-pointer transition-colors"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <Settings size={14} />
            <span>API Settings</span>
          </button>
        )}

        {auth && (
          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            title="Account & Password Settings"
            className="h-8 px-2.5 rounded-[6px] border flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-colors"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <KeyRound size={13} />
            <span className="font-mono-tech hidden sm:inline">{auth.user.username}</span>
          </button>
        )}

        {rightSlot}
      </div>

      <AccountSecurityModal open={accountOpen} onClose={() => setAccountOpen(false)} />
    </header>
  );
}
