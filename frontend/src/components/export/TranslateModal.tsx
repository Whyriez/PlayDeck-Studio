import { CheckCircle2, FolderUp, Languages, Loader2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../api/client';
import { useStudioStore } from '../../store/useStudioStore';
import {
  getScreenshotLocaleStatus,
  normalizeLocale,
  type Deck,
  type Screenshot,
} from '../../types/studio';

interface TranslateModalProps {
  open: boolean;
  projectId: string;
  deck: Deck;
  screenshots: Screenshot[];
  baseLanguage: string;
  onClose: () => void;
}

export function TranslateModal({
  open,
  projectId,
  deck,
  screenshots,
  baseLanguage,
  onClose,
}: TranslateModalProps) {
  const addTranslatedDeck = useStudioStore((s) => s.addTranslatedDeck);
  const setAllScreenshots = useStudioStore((s) => s.setAllScreenshots);

  const [targetLang, setTargetLang] = useState(deck.language === 'id' ? 'en' : 'id');
  const [customLang, setCustomLang] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [stepLabel, setStepLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const resolvedLang = (targetLang === 'custom' ? customLang.trim() : targetLang) || 'en';
  const normTarget = normalizeLocale(resolvedLang);
  const alreadyLocalizedCount = screenshots.filter(
    (s) => getScreenshotLocaleStatus(s, normTarget, baseLanguage) !== 'fallback'
  ).length;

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
      if (attachedFiles.length > 0 && normTarget) {
        setStepLabel(`Uploading ${attachedFiles.length} ${normTarget.toUpperCase()} screenshot(s)...`);
        const localized = await api.batchLocalizeScreenshots(projectId, normTarget, attachedFiles);
        setAllScreenshots(localized.screenshots, localized.extracted_palette);
      }

      setStepLabel(`Transcreating copy to ${resolved.toUpperCase()}...`);
      const cloned = await api.translateDeck(deck.id, resolved);
      addTranslatedDeck(cloned);
      setAttachedFiles([]);
      setStepLabel('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setLoading(false);
      setStepLabel('');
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
            disabled={loading}
            onClick={onClose}
            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleTranslate} className="p-5 space-y-4">
          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            Clones the current <span className="font-mono-tech uppercase">{deck.language}</span> deck with layouts and themes locked while Gemini transcreates all copy cleanly.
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

          {/* Optional Target-Language Screenshot Upload */}
          {screenshots.length > 0 && (
            <div
              className="rounded-[10px] border p-3 space-y-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-app)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold">
                  {resolvedLang.toUpperCase()} App Screenshots (Optional)
                </span>
                <span
                  className="font-mono-tech text-[10.5px]"
                  style={{
                    color:
                      alreadyLocalizedCount === screenshots.length
                        ? 'var(--status-success)'
                        : 'var(--text-muted)',
                  }}
                >
                  {alreadyLocalizedCount}/{screenshots.length} ready
                </span>
              </div>

              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Attach screenshots in <strong className="uppercase">{resolvedLang}</strong> (matched to slots #01–#
                {String(screenshots.length).padStart(2, '0')}). You can also upload or swap them later in the Screenshots drawer.
              </p>

              <input
                ref={filesInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files ? Array.from(e.target.files) : [];
                  e.target.value = '';
                  if (picked.length > 0) setAttachedFiles(picked);
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => filesInputRef.current?.click()}
                  className="h-8 px-3 rounded-[6px] border text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <FolderUp size={13} />
                  <span>
                    {attachedFiles.length > 0
                      ? `${attachedFiles.length} file(s) attached`
                      : `Attach ${resolvedLang.toUpperCase()} Screens`}
                  </span>
                </button>

                {attachedFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAttachedFiles([])}
                    className="text-[11px] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Clear
                  </button>
                )}
              </div>

              {attachedFiles.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--status-success)' }}>
                  <CheckCircle2 size={12} />
                  <span className="truncate">
                    {attachedFiles.map((f) => f.name).join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-[12px]" style={{ color: 'var(--status-danger)' }}>
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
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
              {loading ? stepLabel || 'Transcreating...' : 'Clone & Translate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
