import { useState } from 'react';
import { FONT_PAIRINGS } from '../../styles/fonts';
import { hexToRgba } from '../../utils/color';
import type { DeckTheme, Slide, TextAlign } from '../../types/studio';

interface SlideCopyBlockProps {
  slide: Slide;
  theme: DeckTheme;
  align?: TextAlign;
  maxWidth?: number;
  headlineBasePx?: number;
  subheadlineBasePx?: number;
  interactive?: boolean;
  onEditField?: (field: 'badge_text' | 'headline' | 'subheadline', value: string) => void;
}

export function renderHighlightedText(text: string, highlightWord: string | undefined, accentColor: string) {
  const target = highlightWord?.trim();
  if (!target) return text;

  const idx = text.toLowerCase().indexOf(target.toLowerCase());
  if (idx === -1) return text;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + target.length);
  const after = text.slice(idx + target.length);

  return (
    <>
      {before}
      <span
        style={{
          color: accentColor,
          backgroundImage: `linear-gradient(to top, ${hexToRgba(accentColor, 0.24)} 0%, ${hexToRgba(accentColor, 0.24)} 22%, transparent 22%)`,
          paddingBottom: '2px',
        }}
      >
        {match}
      </span>
      {after}
    </>
  );
}

export function SlideCopyBlock({
  slide,
  theme,
  align,
  maxWidth = 900,
  headlineBasePx = 80,
  subheadlineBasePx = 35,
  interactive = false,
  onEditField,
}: SlideCopyBlockProps) {
  const [editing, setEditing] = useState<'badge_text' | 'headline' | 'subheadline' | null>(null);
  const fonts = FONT_PAIRINGS[theme.font_pairing] ?? FONT_PAIRINGS.modern_tech;
  const resolvedAlign = align ?? slide.config.text_align;
  const headlineSize = Math.round(headlineBasePx * slide.config.headline_scale);

  const alignItemsClass =
    resolvedAlign === 'left' ? 'items-start text-left' : resolvedAlign === 'right' ? 'items-end text-right' : 'items-center text-center';

  const ringStyle = (field: 'badge_text' | 'headline' | 'subheadline') =>
    interactive && editing === field
      ? { outline: '3px solid var(--accent-signal)', outlineOffset: '8px', borderRadius: '8px' }
      : interactive
        ? { cursor: 'text' }
        : undefined;

  return (
    <div className={`flex flex-col ${alignItemsClass}`} style={{ maxWidth: `${maxWidth}px`, width: '100%' }}>
      {slide.config.show_badge && (slide.badge_text || interactive) && (
        <div className="mb-6">
          {interactive && editing === 'badge_text' ? (
            <input
              autoFocus
              value={slide.badge_text}
              onChange={(e) => onEditField?.('badge_text', e.target.value)}
              onBlur={() => setEditing(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditing(null);
              }}
              className="px-6 py-2.5 rounded-full uppercase tracking-[0.14em] outline-none"
              style={{
                backgroundColor: theme.badge_bg_color,
                color: theme.badge_text_color,
                fontFamily: fonts.bodyFamily,
                fontWeight: 700,
                fontSize: '26px',
                border: '2px solid var(--accent-signal)',
              }}
            />
          ) : (
            <span
              onClick={() => interactive && setEditing('badge_text')}
              className="inline-flex items-center gap-3 px-6 py-2.5 rounded-full uppercase tracking-[0.14em]"
              style={{
                backgroundColor: theme.badge_bg_color,
                color: theme.badge_text_color,
                fontFamily: fonts.bodyFamily,
                fontWeight: 700,
                fontSize: '25px',
                border: `1.5px solid ${theme.badge_text_color}44`,
                boxShadow: `0 8px 24px -8px ${hexToRgba(theme.accent_color, 0.35)}`,
                ...ringStyle('badge_text'),
              }}
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: theme.accent_color }}
              />
              {slide.badge_text || 'BADGE'}
            </span>
          )}
        </div>
      )}

      {/* Headline */}
      {interactive && editing === 'headline' ? (
        <textarea
          autoFocus
          rows={2}
          value={slide.headline}
          onChange={(e) => onEditField?.('headline', e.target.value)}
          onBlur={() => setEditing(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(null);
          }}
          className="w-full bg-transparent outline-none resize-none"
          style={{
            color: theme.headline_color,
            fontFamily: fonts.headlineFamily,
            fontWeight: fonts.headlineWeight,
            fontSize: `${headlineSize}px`,
            lineHeight: 1.08,
            letterSpacing: '-0.025em',
            textAlign: resolvedAlign,
            outline: '3px solid var(--accent-signal)',
            outlineOffset: '8px',
            borderRadius: '8px',
          }}
        />
      ) : (
        <h1
          onClick={() => interactive && setEditing('headline')}
          className="m-0 break-words"
          style={{
            color: theme.headline_color,
            fontFamily: fonts.headlineFamily,
            fontWeight: fonts.headlineWeight,
            fontSize: `${headlineSize}px`,
            lineHeight: 1.08,
            letterSpacing: '-0.025em',
            ...ringStyle('headline'),
          }}
        >
          {renderHighlightedText(slide.headline, slide.config.highlight_word, theme.accent_color)}
        </h1>
      )}

      {/* Subheadline */}
      {(slide.subheadline || interactive) && (
        <div className="mt-6 w-full">
          {interactive && editing === 'subheadline' ? (
            <textarea
              autoFocus
              rows={2}
              value={slide.subheadline}
              onChange={(e) => onEditField?.('subheadline', e.target.value)}
              onBlur={() => setEditing(null)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(null);
              }}
              className="w-full bg-transparent outline-none resize-none"
              style={{
                color: theme.subheadline_color,
                fontFamily: fonts.bodyFamily,
                fontWeight: fonts.bodyWeight,
                fontSize: `${subheadlineBasePx}px`,
                lineHeight: 1.38,
                textAlign: resolvedAlign,
                outline: '3px solid var(--accent-signal)',
                outlineOffset: '8px',
                borderRadius: '8px',
              }}
            />
          ) : (
            <p
              onClick={() => interactive && setEditing('subheadline')}
              className="m-0 break-words"
              style={{
                color: theme.subheadline_color,
                fontFamily: fonts.bodyFamily,
                fontWeight: fonts.bodyWeight,
                fontSize: `${subheadlineBasePx}px`,
                lineHeight: 1.38,
                ...ringStyle('subheadline'),
              }}
            >
              {slide.subheadline}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
