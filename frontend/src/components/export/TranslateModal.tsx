import { Languages, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import type { Deck } from '../../types/studio';

interface TranslateModalProps {
  open: boolean;
  deck: Deck;
  onClose: () => void;
}

export function TranslateModal({ open, deck, onClose }: TranslateModalProps) {
  const addTranslatedDeck = useStudioStore((s) => s.addTranslatedDeck);
  const [targetLang, setTargetLang] = useState(deck.language === 'id' ? 'en' : 'id');
  const [customLang, setCustomLang] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = targetLang === 'custom' ? customLang.trim() : targetLang;
    if (!resolved) {
      setError('Enter a target language code or name.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const cloned = await api.translateDeck(deck.id, resolved);
      addTranslatedDeck(cloned);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-md rounded-[14px] border overflow-hidden shadow-xl"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Languages size={16} />
            <h3 className="text-[15px] font-semibold">1-Click Bilingual ASO Clone</h3>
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

        <form onSubmit={handleTranslate} className="p-5 space-y-4">
          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            Clones the current <span className="font-mono-tech uppercase">{deck.language}</span> deck with all screenshots, layouts, and themes locked, while Gemini transcreates all copy cleanly.
          </p>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'en', label: 'English (EN)' },
              { id: 'id', label: 'Indonesian (ID)' },
              { id: 'custom', label: 'Custom...' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTargetLang(opt.id)}
                className="h-9 rounded-[6px] border text-[12px] font-medium cursor-pointer"
                style={{
                  borderColor: targetLang === opt.id ? 'var(--accent-focus)' : 'var(--border-subtle)',
                  backgroundColor: targetLang === opt.id ? 'var(--accent-focus-soft)' : 'var(--bg-app)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {targetLang === 'custom' && (
            <input
              type="text"
              value={customLang}
              onChange={(e) => setCustomLang(e.target.value)}
              placeholder="e.g. ja, es, ko, ms"
              className="w-full h-9 px-3 rounded-[6px] border text-[13px] outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-app)',
                color: 'var(--text-primary)',
              }}
            />
          )}

          {error && (
            <p className="text-[12px]" style={{ color: 'var(--status-danger)' }}>
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-[6px] border text-[12px] cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="h-8 px-4 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-text)',
              }}
            >
              {loading && <Loader2 size={13} className="animate-spin" />}
              {loading ? 'Transcreating...' : 'Clone & Translate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
