import { useState } from 'react';
import { formatBackendLabel, useBackendConnection } from '../../api/backendConfig';
import { BackendConnectionModal } from './BackendConnectionModal';

interface BackendStatusButtonProps {
  onConnected?: () => void;
  compact?: boolean;
}

export function BackendStatusButton({ onConnected, compact = false }: BackendStatusButtonProps) {
  const conn = useBackendConnection();
  const [open, setOpen] = useState(false);

  const dotColor =
    conn.status === 'connected'
      ? 'var(--status-success)'
      : conn.status === 'detecting'
        ? 'var(--status-warning)'
        : 'var(--status-danger)';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={conn.error || `Backend: ${conn.baseUrl || 'same-origin'} (${conn.status})`}
        className="h-8 px-2.5 rounded-[6px] border flex items-center gap-2 text-[12px] cursor-pointer transition-colors"
        style={{
          borderColor: conn.status === 'disconnected' ? 'var(--status-danger)' : 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-secondary)',
        }}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${conn.status === 'detecting' ? 'animate-pulse' : ''}`}
          style={{ backgroundColor: dotColor }}
        />
        {!compact && <span className="font-mono-tech text-[11px]">{formatBackendLabel(conn)}</span>}
      </button>

      <BackendConnectionModal open={open} onClose={() => setOpen(false)} onConnected={onConnected} />
    </>
  );
}
