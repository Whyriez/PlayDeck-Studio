import { relativeLuminance, hexToRgba } from '../utils/color';
import { getAssetUrl, type BackgroundMode, type DeckTheme, type GeneratedAsset } from '../types/studio';

interface BackgroundLayerProps {
  theme: DeckTheme;
  mode: BackgroundMode;
  bgAsset?: GeneratedAsset | null;
  scrimOpacity?: number;
  blurPx?: number;
  textZone?: 'top' | 'bottom' | 'center' | 'left';
}

export function BackgroundLayer({
  theme,
  mode,
  bgAsset,
  scrimOpacity = 0.35,
  blurPx = 0,
  textZone = 'top',
}: BackgroundLayerProps) {
  const isDarkBg = relativeLuminance(theme.bg_primary) < 0.35;
  const patternInk = isDarkBg ? 'rgba(255,255,255,0.22)' : 'rgba(20,20,19,0.18)';

  const scrimGradient =
    textZone === 'bottom'
      ? `linear-gradient(to top, ${hexToRgba(theme.bg_primary, Math.min(0.95, scrimOpacity + 0.25))} 0%, ${hexToRgba(theme.bg_primary, scrimOpacity * 0.4)} 52%, transparent 100%)`
      : textZone === 'left'
        ? `linear-gradient(to right, ${hexToRgba(theme.bg_primary, Math.min(0.95, scrimOpacity + 0.25))} 0%, ${hexToRgba(theme.bg_primary, scrimOpacity * 0.4)} 55%, transparent 100%)`
        : textZone === 'center'
          ? `radial-gradient(circle at 50% 50%, ${hexToRgba(theme.bg_primary, Math.min(0.92, scrimOpacity + 0.15))} 0%, ${hexToRgba(theme.bg_primary, scrimOpacity * 0.5)} 75%)`
          : `linear-gradient(to bottom, ${hexToRgba(theme.bg_primary, Math.min(0.95, scrimOpacity + 0.25))} 0%, ${hexToRgba(theme.bg_primary, scrimOpacity * 0.4)} 48%, transparent 100%)`;

  return (
    <div
      className="absolute inset-0 z-0 overflow-hidden"
      style={{ backgroundColor: theme.bg_primary }}
    >
      {/* Rich Soft Mesh */}
      {mode === 'soft_mesh' && (
        <div
          className="absolute inset-0 z-10"
          style={{
            backgroundImage: `
              radial-gradient(ellipse 90% 65% at 15% 8%, ${hexToRgba(theme.bg_secondary, 0.95)} 0%, transparent 64%),
              radial-gradient(ellipse 75% 65% at 88% 76%, ${hexToRgba(theme.accent_color, 0.34)} 0%, transparent 60%),
              radial-gradient(ellipse 65% 50% at 22% 92%, ${hexToRgba(theme.accent_color, 0.16)} 0%, transparent 65%),
              radial-gradient(circle at 52% 46%, ${hexToRgba(theme.bg_secondary, 0.52)} 0%, transparent 72%)
            `,
          }}
        />
      )}

      {/* Aurora Waves — flowing editorial ribbons + luminous gradient */}
      {mode === 'aurora_waves' && (
        <div className="absolute inset-0 z-10">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `
                radial-gradient(ellipse 95% 60% at 80% 18%, ${hexToRgba(theme.accent_color, 0.32)} 0%, transparent 62%),
                radial-gradient(ellipse 85% 65% at 14% 78%, ${hexToRgba(theme.bg_secondary, 0.96)} 0%, transparent 66%),
                radial-gradient(circle at 50% 62%, ${hexToRgba(theme.accent_color, 0.2)} 0%, transparent 58%)
              `,
            }}
          />
          <svg
            viewBox="0 0 1080 1920"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M-120,620 C240,470 520,820 1200,540 L1200,1180 C680,1360 320,1040 -120,1220 Z"
              fill={hexToRgba(theme.accent_color, isDarkBg ? 0.14 : 0.12)}
            />
            <path
              d="M-100,980 C280,820 720,1180 1180,880 L1180,1540 C740,1740 260,1380 -100,1620 Z"
              fill={hexToRgba(theme.bg_secondary, isDarkBg ? 0.55 : 0.45)}
            />
            <path
              d="M-120,690 C240,540 520,890 1200,610"
              fill="none"
              stroke={hexToRgba(theme.accent_color, 0.42)}
              strokeWidth="2.5"
            />
            <path
              d="M-100,1040 C280,880 720,1240 1180,940"
              fill="none"
              stroke={hexToRgba(theme.headline_color, isDarkBg ? 0.14 : 0.1)}
              strokeWidth="2"
            />
          </svg>
        </div>
      )}

      {/* Spotlight Stage — dramatic studio key-light cone + perspective grid */}
      {mode === 'spotlight_stage' && (
        <div className="absolute inset-0 z-10">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `
                conic-gradient(from 180deg at 50% -10%, transparent 138deg, ${hexToRgba(theme.accent_color, 0.24)} 172deg, ${hexToRgba(theme.headline_color, isDarkBg ? 0.14 : 0.08)} 180deg, ${hexToRgba(theme.accent_color, 0.22)} 188deg, transparent 222deg),
                radial-gradient(ellipse 80% 50% at 50% 62%, ${hexToRgba(theme.accent_color, 0.26)} 0%, transparent 68%),
                radial-gradient(ellipse 90% 45% at 50% 95%, ${hexToRgba(theme.bg_secondary, 0.85)} 0%, transparent 72%)
              `,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              opacity: isDarkBg ? 0.18 : 0.14,
              backgroundImage: `
                linear-gradient(to right, ${patternInk} 1.5px, transparent 1.5px),
                linear-gradient(to bottom, ${patternInk} 1.5px, transparent 1.5px)
              `,
              backgroundSize: '72px 72px',
              maskImage: 'radial-gradient(ellipse 80% 70% at 50% 62%, #000 35%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 62%, #000 35%, transparent 100%)',
            }}
          />
        </div>
      )}

      {mode === 'editorial_dots' && (
        <div
          className="absolute inset-0 z-10"
          style={{
            opacity: Math.max(0.08, Math.min(0.85, theme.pattern_opacity * 2.4)),
            backgroundImage: `radial-gradient(${patternInk} 2.5px, transparent 2.5px)`,
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(ellipse 90% 85% at 50% 48%, #000 55%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 90% 85% at 50% 48%, #000 55%, transparent 100%)',
          }}
        />
      )}

      {mode === 'editorial_grid' && (
        <div
          className="absolute inset-0 z-10"
          style={{
            opacity: Math.max(0.08, Math.min(0.85, theme.pattern_opacity * 2.2)),
            backgroundImage: `
              linear-gradient(to right, ${patternInk} 1.5px, transparent 1.5px),
              linear-gradient(to bottom, ${patternInk} 1.5px, transparent 1.5px)
            `,
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse 92% 88% at 50% 50%, #000 50%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 92% 88% at 50% 50%, #000 50%, transparent 100%)',
          }}
        />
      )}

      {mode === 'ai_backdrop' && bgAsset ? (
        <>
          <img
            src={getAssetUrl(bgAsset.file_path)}
            alt=""
            crossOrigin="anonymous"
            className="absolute inset-0 z-10 w-full h-full object-cover"
            style={{
              filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
              transform: blurPx > 0 ? 'scale(1.06)' : undefined,
            }}
          />
          {scrimOpacity > 0 && (
            <div className="absolute inset-0 z-10" style={{ backgroundImage: scrimGradient }} />
          )}
        </>
      ) : mode === 'ai_backdrop' ? (
        <div
          className="absolute inset-0 z-10"
          style={{
            backgroundImage: `
              radial-gradient(ellipse 85% 65% at 20% 15%, ${hexToRgba(theme.bg_secondary, 0.9)} 0%, transparent 65%),
              radial-gradient(ellipse 70% 60% at 80% 80%, ${hexToRgba(theme.accent_color, 0.28)} 0%, transparent 60%)
            `,
          }}
        />
      ) : null}
    </div>
  );
}
