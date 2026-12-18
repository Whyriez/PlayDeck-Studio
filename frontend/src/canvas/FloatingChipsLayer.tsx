import {
  Bell,
  Check,
  Clock,
  Globe,
  Heart,
  Layers,
  Lock,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useContext, type ComponentType } from 'react';
import { CanvasInteractionContext, CanvasTransformBox } from './CanvasTransformBox';
import { FONT_PAIRINGS } from '../styles/fonts';
import { hexToRgba, relativeLuminance } from '../utils/color';
import type { ChipIcon, ChipTransform, DeckTheme, FloatingChip, LayoutVariant } from '../types/studio';

export const CHIP_ICONS: Record<ChipIcon, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  sparkles: Sparkles,
  shield: Shield,
  zap: Zap,
  check: Check,
  star: Star,
  trending: TrendingUp,
  lock: Lock,
  bell: Bell,
  globe: Globe,
  layers: Layers,
  heart: Heart,
  clock: Clock,
};

interface ChipPlacement {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  rotate: number;
}

function getChipPlacements(
  layout: LayoutVariant,
  isLandscape: boolean,
  isLandscapeShot: boolean,
  canvasWidth: number,
  canvasHeight: number
): [ChipPlacement, ChipPlacement] {
  if (isLandscape) {
    return [
      { top: Math.round(canvasHeight * 0.12), right: Math.round(canvasWidth * 0.035), rotate: 2 },
      { bottom: Math.round(canvasHeight * 0.11), left: Math.round(canvasWidth * 0.45), rotate: -2 },
    ];
  }
  if (isLandscapeShot) {
    if (layout === 'hero_bottom_text' || layout === 'bottom_zoom_callout') {
      return [
        { top: Math.round(canvasHeight * 0.04), left: 40, rotate: -2.5 },
        { top: Math.round(canvasHeight * 0.49), right: 40, rotate: 2 },
      ];
    }
    return [
      { top: Math.round(canvasHeight * 0.34), left: 36, rotate: -2.5 },
      { bottom: Math.round(canvasHeight * 0.065), right: 36, rotate: 2 },
    ];
  }
  const yScale = Math.min(1, canvasHeight / 1920);
  const tallOffset = canvasHeight > 1950 ? 120 : 0;
  const s = (n: number) => Math.round(n * yScale);
  switch (layout) {
    case 'hero_bottom_text':
    case 'bottom_zoom_callout':
      return [
        { top: s(210), left: 48, rotate: -3 },
        { top: s(560), right: 44, rotate: 2.5 },
      ];
    case 'angled_right':
      return [
        { top: s(610), left: 52, rotate: -2.5 },
        { bottom: s(260) + tallOffset, left: 68, rotate: 2 },
      ];
    case 'angled_left':
      return [
        { top: s(610), right: 52, rotate: 2.5 },
        { bottom: s(260) + tallOffset, right: 68, rotate: -2 },
      ];
    case 'split_card_editorial':
      return [
        { top: s(635), left: 86, rotate: -2 },
        { bottom: s(135), right: 86, rotate: 2 },
      ];
    case 'panoramic_bridge':
      return [
        { top: s(660), left: 56, rotate: -2.5 },
        { bottom: s(220) + tallOffset, left: 64, rotate: 2 },
      ];
    default:
      return [
        { top: s(680), left: 42, rotate: -2.5 },
        { bottom: s(220) + tallOffset, right: 42, rotate: 2.5 },
      ];
  }
}

interface FloatingChipsLayerProps {
  chips: FloatingChip[];
  theme: DeckTheme;
  layout: LayoutVariant;
  isLandscape: boolean;
  isLandscapeShot?: boolean;
  canvasWidth: number;
  canvasHeight: number;
  chipTransforms?: Record<string, ChipTransform>;
}

export function FloatingChipsLayer({
  chips,
  theme,
  layout,
  isLandscape,
  isLandscapeShot = false,
  canvasWidth,
  canvasHeight,
  chipTransforms,
}: FloatingChipsLayerProps) {
  const interaction = useContext(CanvasInteractionContext);
  const visible = chips.filter((c) => c.text.trim().length > 0).slice(0, 3);
  if (visible.length === 0) return null;

  const fonts = FONT_PAIRINGS[theme.font_pairing] ?? FONT_PAIRINGS.modern_tech;
  const isDarkBg = relativeLuminance(theme.bg_primary) < 0.4;
  const placements = getChipPlacements(layout, isLandscape, isLandscapeShot, canvasWidth, canvasHeight);
  const chipScale = isLandscape
    ? Math.max(0.84, Math.min(1, canvasWidth / 1920))
    : Math.max(0.76, Math.min(1, canvasHeight / 1920));
  const chipFontPx = Math.round(26 * chipScale);
  const iconBoxPx = Math.round(48 * chipScale);
  const iconGlyphPx = Math.round(24 * chipScale);

  // Tactile opaque-ish surface so modern-screenshot renders crisp cards with zero backdrop-filter bugs
  const cardBg = isDarkBg
    ? `linear-gradient(135deg, rgba(30, 32, 38, 0.94) 0%, rgba(20, 22, 26, 0.94) 100%)`
    : `linear-gradient(135deg, rgba(255, 255, 255, 0.97) 0%, rgba(246, 246, 244, 0.97) 100%)`;
  const cardBorder = isDarkBg ? 'rgba(255, 255, 255, 0.18)' : 'rgba(20, 20, 19, 0.12)';
  const cardText = isDarkBg ? '#F8FAFC' : '#141413';

  return (
    <div className="absolute inset-0 z-35 pointer-events-none overflow-hidden">
      {visible.map((chip, idx) => {
        const Icon = CHIP_ICONS[chip.icon] ?? Sparkles;
        const pos =
          idx === 2
            ? { top: Math.round(canvasHeight * 0.5), right: 48, rotate: -1.5 }
            : placements[idx] ?? placements[0];
        const chipKey = `chip_${idx}` as const;
        const t = chipTransforms?.[chipKey];

        return (
          <CanvasTransformBox
            key={`${chip.text}-${idx}`}
            elementId={chipKey}
            label={`Chip ${idx + 1}`}
            offsetX={t?.offset_x ?? 0}
            offsetY={t?.offset_y ?? 0}
            scale={t?.scale ?? 1}
            minScale={0.5}
            maxScale={2.2}
            allowResize
            applyScaleToTransform
            baseTransform={`rotate(${pos.rotate}deg)`}
            className={interaction?.interactive ? 'pointer-events-auto' : undefined}
            style={{
              position: 'absolute',
              top: pos.top !== undefined ? `${pos.top}px` : undefined,
              bottom: pos.bottom !== undefined ? `${pos.bottom}px` : undefined,
              left: pos.left !== undefined ? `${pos.left}px` : undefined,
              right: pos.right !== undefined ? `${pos.right}px` : undefined,
            }}
            onChange={(next, phase) => {
              interaction?.onPatchConfig?.(
                (cfg) => ({
                  ...cfg,
                  chip_transforms: {
                    ...(cfg.chip_transforms ?? {}),
                    [chipKey]: {
                      offset_x: next.offsetX,
                      offset_y: next.offsetY,
                      scale: next.scale,
                    },
                  },
                }),
                { pushHistory: phase === 'start', persist: phase === 'end' }
              );
            }}
            onReset={() => {
              interaction?.onPatchConfig?.(
                (cfg) => {
                  const nextMap = { ...(cfg.chip_transforms ?? {}) };
                  delete nextMap[chipKey];
                  return { ...cfg, chip_transforms: nextMap };
                },
                { pushHistory: true, persist: true }
              );
            }}
          >
            <div
              data-export-pill="true"
              className="flex items-center rounded-[22px] whitespace-nowrap"
              style={{
                width: 'max-content',
                gap: `${Math.round(16 * chipScale)}px`,
                padding: `${Math.round(14 * chipScale)}px ${Math.round(22 * chipScale)}px`,
                backgroundImage: cardBg,
                border: `1.5px solid ${cardBorder}`,
                boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.36), 0 8px 18px -6px rgba(0, 0, 0, 0.2)',
              }}
            >
              <span
                className="rounded-[14px] flex items-center justify-center shrink-0"
                style={{
                  width: `${iconBoxPx}px`,
                  height: `${iconBoxPx}px`,
                  backgroundColor: hexToRgba(theme.accent_color, 0.18),
                  color: theme.accent_color,
                  border: `1px solid ${hexToRgba(theme.accent_color, 0.35)}`,
                }}
              >
                <Icon size={iconGlyphPx} strokeWidth={2.2} />
              </span>
              <span
                style={{
                  fontFamily: fonts.bodyFamily,
                  fontWeight: 700,
                  fontSize: `${chipFontPx}px`,
                  lineHeight: 1.15,
                  color: cardText,
                  whiteSpace: 'nowrap',
                }}
              >
                {chip.text}
              </span>
            </div>
          </CanvasTransformBox>
        );
      })}
    </div>
  );
}
