import { ArrowLeft, Image as ImageIcon, Layers, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { TopBar } from '../components/layout/TopBar';
import { ProviderSettingsModal } from '../components/settings/ProviderSettingsModal';
import { IconConverterTool } from '../tools/IconConverterTool';
import { getStudioToolById, STUDIO_TOOLS } from '../tools/registry';

export function ToolsPage() {
  const { toolId } = useParams<{ toolId?: string }>();
  const navigate = useNavigate();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const activeTool = getStudioToolById(toolId);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <TopBar
        onOpenSettings={() => setSettingsOpen(true)}
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-8 px-3 rounded-[6px] border text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <ArrowLeft size={13} />
            <span>Back to Projects</span>
          </button>
        }
      />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 flex-1 space-y-6">
        {/* Extensible Store Tools Strip */}
        <section
          aria-label="Store Utility Switcher"
          className="rounded-[12px] border p-2 flex flex-wrap items-center gap-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="px-2.5 py-1 flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            <Wrench size={13} />
            <span>Play Store Utilities</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            {STUDIO_TOOLS.map((tool) => {
              const selected = tool.id === activeTool.id;
              const disabled = tool.status === 'planned';
              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => navigate(`/tools/${tool.id}`)}
                  className="h-8 px-3 rounded-[7px] border text-[12px] font-medium flex items-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap"
                  style={{
                    borderColor: selected ? 'var(--accent-focus)' : 'var(--border-subtle)',
                    backgroundColor: selected ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                    color: selected ? 'var(--accent-focus)' : 'var(--text-primary)',
                  }}
                >
                  {tool.id === 'icon-512' ? <ImageIcon size={13} /> : <Layers size={13} />}
                  <span>{tool.shortName}</span>
                  <span
                    className="font-mono-tech text-[10px] px-1.5 py-0.2 rounded-[4px]"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      color: tool.status === 'ready' ? 'var(--text-secondary)' : 'var(--text-muted)',
                    }}
                  >
                    {tool.status === 'ready' ? tool.specBadge : 'Soon'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Tool Workspace */}
        {activeTool.id === 'icon-512' && <IconConverterTool />}
      </main>

      <ProviderSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
