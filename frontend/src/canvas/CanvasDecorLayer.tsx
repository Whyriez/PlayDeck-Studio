import { hexToRgba, relativeLuminance } from '../utils/color';
import type { DeckTheme, LayoutVariant, Slide } from '../types/studio';

interface CanvasDecorLayerProps {
  slide: Slide;
  theme: DeckTheme;
  canvasWidth: number;
  canvasHeight: number;
  isLandscape: boolean;
  isLandscapeShot?: boolean;
}

function getFocalCenter(
  layout: LayoutVariant,
  w: number,
  h: number,
  isLandscape: boolean
): { x: number; y: number } {
  if (isLandscape) {
    return {
      x: layout === 'angled_left' || layout === 'hero_bottom_text' ? Math.round(w * 0.3) : Math.round(w * 0.72),
      y: Math.round(h * 0.52),
    };
  }
  switch (layout) {
    case 'hero_bottom_text':
    case 'bottom_zoom_callout':
      return { x: Math.round(w * 0.5), y: Math.round(h * 0.34) };
    case 'angled_right':
      return { x: Math.round(w * 0.64), y: Math.round(h * 0.66) };
    case 'angled_left':
      return { x: Math.round(w * 0.36), y: Math.round(h * 0.66) };
    case 'panoramic_bridge':
      return { x: Math.round(w * 0.68), y: Math.round(h * 0.64) };
    default:
      return { x: Math.round(w * 0.5), y: Math.round(h * 0.65) };
  }
}

export function CanvasDecorLayer({
  slide,
  theme,
  canvasWidth,
  canvasHeight,
  isLandscape,
  isLandscapeShot = false,
}: CanvasDecorLayerProps) {
  const decor = theme.decor_style ?? 'editorial_glow';
  const isDark = relativeLuminance(theme.bg_primary) < 0.38;
  const ringInk = hexToRgba(theme.headline_color, isDark ? 0.14 : 0.1);
  const accentSoft = hexToRgba(theme.accent_color, isDark ? 0.34 : 0.24);
  const accentLine = hexToRgba(theme.accent_color, isDark ? 0.45 : 0.36);
  const focal = getFocalCenter(slide.layout_variant, canvasWidth, canvasHeight, isLandscape);
  const slideNum = String(slide.sort_order + 1).padStart(2, '0');
  const showWatermark = slide.config.show_slide_number !== false;

  if (decor === 'minimal') {
    return (
      <div className="absolute inset-0 z-15 pointer-events-none overflow-hidden">
        <div
          style={{
            position: 'absolute',
            left: `${focal.x - 420}px`,
            top: `${focal.y - 420}px`,
            width: '840px',
            height: '840px',
            borderRadius: '999px',
            background: `radial-gradient(circle, ${hexToRgba(theme.accent_color, 0.2)} 0%, transparent 68%)`,
          }}
        />
      </div>
    );
  }

  if (decor === 'architectural_rings') {
    return (
      <div className="absolute inset-0 z-15 pointer-events-none overflow-hidden">
        {/* Accent studio aura behind device */}
        <div
          style={{
            position: 'absolute',
            left: `${focal.x - 480}px`,
            top: `${focal.y - 480}px`,
            width: '960px',
            height: '960px',
            borderRadius: '999px',
            background: `radial-gradient(circle, ${accentSoft} 0%, ${hexToRgba(theme.bg_secondary, 0.18)} 45%, transparent 72%)`,
          }}
        />

        {/* Concentric orbital compass rings + registration crosshairs */}
        <svg
          width={canvasWidth}
          height={canvasHeight}
          viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
          className="absolute inset-0"
          aria-hidden="true"
        >
          <circle cx={focal.x} cy={focal.y} r="440" fill="none" stroke={ringInk} strokeWidth="1.5" />
          <circle
            cx={focal.x}
            cy={focal.y}
            r="560"
            fill="none"
            stroke={accentLine}
            strokeWidth="2"
            strokeDasharray="10 14"
          />
          <circle cx={focal.x} cy={focal.y} r="690" fill="none" stroke={ringInk} strokeWidth="1" />

          {/* Glowing orbital accent nodes */}
          <circle cx={focal.x + 396} cy={focal.y - 396} r="10" fill={theme.accent_color} />
          <circle cx={focal.x - 396} cy={focal.y + 396} r="7" fill={theme.headline_color} fillOpacity="0.45" />

          {/* Editorial corner crosshairs */}
          {[
            [68, 68],
            [canvasWidth - 68, 68],
            [68, canvasHeight - 68],
            [canvasWidth - 68, canvasHeight - 68],
          ].map(([cx, cy], idx) => (
            <g key={idx} stroke={hexToRgba(theme.headline_color, 0.25)} strokeWidth="2">
              <line x1={cx! - 12} y1={cy!} x2={cx! + 12} y2={cy!} />
              <line x1={cx!} y1={cy! - 12} x2={cx!} y2={cy! + 12} />
            </g>
          ))}
        </svg>

        {showWatermark && (
          <div
            className="font-mono-tech select-none"
            style={{
              position: 'absolute',
              right: '68px',
              bottom: '44px',
              fontSize: '120px',
              fontWeight: 700,
              lineHeight: 1,
              color: hexToRgba(theme.headline_color, isDark ? 0.06 : 0.05),
              letterSpacing: '-0.05em',
            }}
          >
            {slideNum}
          </div>
        )}
      </div>
    );
  }

  if (decor === 'bento_glass') {
    return (
      <div className="absolute inset-0 z-15 pointer-events-none overflow-hidden">
        {/* Soft volumetric accent halo */}
        <div
          style={{
            position: 'absolute',
            left: `${focal.x - 460}px`,
            top: `${focal.y - 460}px`,
            width: '920px',
            height: '920px',
            borderRadius: '999px',
            background: `radial-gradient(circle, ${accentSoft} 0%, transparent 68%)`,
          }}
        />

        {/* Specular glass pedestal behind the device */}
        <div
          style={
            isLandscapeShot && !isLandscape
              ? {
                  position: 'absolute',
                  left: `${Math.max(40, focal.x - 480)}px`,
                  top: `${Math.max(120, focal.y - 300)}px`,
                  width: '960px',
                  height: '600px',
                  borderRadius: '44px',
                  background: `linear-gradient(155deg, ${hexToRgba(theme.headline_color, isDark ? 0.08 : 0.45)} 0%, ${hexToRgba(theme.bg_secondary, 0.16)} 100%)`,
                  border: `1.5px solid ${hexToRgba(theme.headline_color, isDark ? 0.15 : 0.22)}`,
                  transform: 'rotate(-2deg)',
                }
              : {
                  position: 'absolute',
                  left: `${Math.max(48, focal.x - 420)}px`,
                  top: `${Math.max(120, focal.y - 360)}px`,
                  width: '840px',
                  height: '860px',
                  borderRadius: '64px',
                  background: `linear-gradient(155deg, ${hexToRgba(theme.headline_color, isDark ? 0.08 : 0.45)} 0%, ${hexToRgba(theme.bg_secondary, 0.16)} 100%)`,
                  border: `1.5px solid ${hexToRgba(theme.headline_color, isDark ? 0.15 : 0.22)}`,
                  transform: 'rotate(-2deg)',
                }
          }
        />

        {/* Sweeping accent ribbon */}
        <div
          style={{
            position: 'absolute',
            left: '-120px',
            right: '-120px',
            top: `${focal.y + 80}px`,
            height: '180px',
            transform: 'rotate(-6deg)',
            background: `linear-gradient(90deg, transparent 0%, ${hexToRgba(theme.accent_color, 0.18)} 35%, ${hexToRgba(theme.accent_color, 0.06)} 100%)`,
            borderTop: `1.5px solid ${hexToRgba(theme.accent_color, 0.3)}`,
          }}
        />
      </div>
    );
  }

  // Default: editorial_glow — luminous spotlight halo + orbital ring + subtle sparkles
  return (
    <div className="absolute inset-0 z-15 pointer-events-none overflow-hidden">
      {/* Primary luminous accent spotlight behind device */}
      <div
        style={{
          position: 'absolute',
          left: `${focal.x - 480}px`,
          top: `${focal.y - 480}px`,
          width: '960px',
          height: '960px',
          borderRadius: '999px',
          background: `radial-gradient(circle, ${accentSoft} 0%, ${hexToRgba(theme.bg_secondary, 0.22)} 48%, transparent 72%)`,
        }}
      />

      {/* Secondary upper corner light bloom */}
      <div
        style={{
          position: 'absolute',
          right: '-220px',
          top: '-220px',
          width: '680px',
          height: '680px',
          borderRadius: '999px',
          background: `radial-gradient(circle, ${hexToRgba(theme.accent_color, 0.16)} 0%, transparent 66%)`,
        }}
      />

      <svg
        width={canvasWidth}
        height={canvasHeight}
        viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
        className="absolute inset-0"
        aria-hidden="true"
      >
        {/* Subtle dual orbital rings */}
        <circle
          cx={focal.x}
          cy={focal.y}
          r="465"
          fill="none"
          stroke={ringInk}
          strokeWidth="1.5"
        />
        <circle
          cx={focal.x}
          cy={focal.y}
          r="590"
          fill="none"
          stroke={hexToRgba(theme.accent_color, 0.28)}
          strokeWidth="1.5"
          strokeDasharray="6 14"
        />
        {/* Crisp 4-point editorial star accents */}
        <path
          d={`M ${focal.x + 365} ${focal.y - 315} l 6 16 l 16 6 l -16 6 l -6 16 l -6 -16 l -16 -6 l 16 -6 z`}
          fill={theme.accent_color}
          fillOpacity="0.65"
        />
        <path
          d={`M ${focal.x - 380} ${focal.y - 190} l 4 11 l 11 4 l -11 4 l -4 11 l -4 -11 l -11 -4 l 11 -4 z`}
          fill={theme.headline_color}
          fillOpacity="0.35"
        />
      </svg>

      {showWatermark && (
        <div
          className="font-mono-tech select-none"
          style={{
            position: 'absolute',
            right: '58px',
            top: '56px',
            fontSize: '24px',
            fontWeight: 600,
            color: hexToRgba(theme.headline_color, 0.34),
            letterSpacing: '0.08em',
          }}
        >
          {slideNum}
        </div>
      )}
    </div>
  );
}
