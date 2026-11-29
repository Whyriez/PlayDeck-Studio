import { Moon, Settings, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useStudioStore } from '../../store/useStudioStore';
import { BackendStatusButton } from '../settings/BackendStatusButton';

interface TopBarProps {
  rightSlot?: ReactNode;
  onOpenSettings?: () => void;
  onBackendConnected?: () => void;
}

export function TopBar({ rightSlot, onOpenSettings, onBackendConnected }: TopBarProps) {
  const studioTheme = useStudioStore((s) => s.studioTheme);
  const toggleStudioTheme = useStudioStore((s) => s.toggleStudioTheme);

  return (
    <header
      className="h-[56px] w-full border-b px-6 flex items-center justify-between shrink-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <Link to="/" className="flex items-center gap-2.5 no-underline" style={{ color: 'var(--text-primary)' }}>
        <span
          className="w-7 h-7 rounded-[6px] border flex items-center justify-center"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="1.5" width="5.5" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
            <rect x="9" y="1.5" width="5.5" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
            <rect x="9" y="8.5" width="5.5" height="6" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
            <rect x="1.5" y="11.5" width="5.5" height="3" rx="1.2" fill="var(--accent-focus)" />
          </svg>
        </span>
        <span className="font-semibold text-[15px] tracking-tight">PlayDeck Studio</span>
      </Link>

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

        {rightSlot}
      </div>
    </header>
  );
}
