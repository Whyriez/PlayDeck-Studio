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
import type { ComponentType } from 'react';
import { FONT_PAIRINGS } from '../styles/fonts';
import { hexToRgba, relativeLuminance } from '../utils/color';
import type { ChipIcon, DeckTheme, FloatingChip, LayoutVariant } from '../types/studio';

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
  canvasHeight: number
): [ChipPlacement, ChipPlacement] {
  if (isLandscape) {
    return [
      { top: 150, right: 64, rotate: 2 },
      { bottom: 130, left: 880, rotate: -2 },
    ];
  }
  const tallOffset = canvasHeight > 1950 ? 120 : 0;
  switch (layout) {
    case 'hero_bottom_text':
    case 'bottom_zoom_callout':
      return [
        { top: 210, left: 48, rotate: -3 },
        { top: 560, right: 44, rotate: 2.5 },
      ];
    case 'angled_right':
      return [
        { top: 610, left: 52, rotate: -2.5 },
        { bottom: 260 + tallOffset, left: 68, rotate: 2 },
      ];
    case 'angled_left':
      return [
        { top: 610, right: 52, rotate: 2.5 },
        { bottom: 260 + tallOffset, right: 68, rotate: -2 },
      ];
    case 'split_card_editorial':
      return [
        { top: 635, left: 86, rotate: -2 },
        { bottom: 135, right: 86, rotate: 2 },
      ];
    case 'panoramic_bridge':
      return [
        { top: 660, left: 56, rotate: -2.5 },
        { bottom: 220 + tallOffset, left: 64, rotate: 2 },
      ];
    default:
      return [
        { top: 680, left: 42, rotate: -2.5 },
        { bottom: 220 + tallOffset, right: 42, rotate: 2.5 },
      ];
  }
}

interface FloatingChipsLayerProps {
  chips: FloatingChip[];
  theme: DeckTheme;
  layout: LayoutVariant;
  isLandscape: boolean;
  canvasHeight: number;
}

export function FloatingChipsLayer({
  chips,
  theme,
  layout,
  isLandscape,
  canvasHeight,
}: FloatingChipsLayerProps) {
  const visible = chips.filter((c) => c.text.trim().length > 0).slice(0, 3);
  if (visible.length === 0) return null;

  const fonts = FONT_PAIRINGS[theme.font_pairing] ?? FONT_PAIRINGS.modern_tech;
  const isDarkBg = relativeLuminance(theme.bg_primary) < 0.4;
  const placements = getChipPlacements(layout, isLandscape, canvasHeight);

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
            ? { top: 960, right: 48, rotate: -1.5 }
            : placements[idx] ?? placements[0];

        return (
          <div
            key={`${chip.text}-${idx}`}
            className="flex items-center gap-4 px-6 py-4 rounded-[24px]"
            style={{
              position: 'absolute',
              top: pos.top !== undefined ? `${pos.top}px` : undefined,
              bottom: pos.bottom !== undefined ? `${pos.bottom}px` : undefined,
              left: pos.left !== undefined ? `${pos.left}px` : undefined,
              right: pos.right !== undefined ? `${pos.right}px` : undefined,
              transform: `rotate(${pos.rotate}deg)`,
              backgroundImage: cardBg,
              border: `1.5px solid ${cardBorder}`,
              boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.36), 0 8px 18px -6px rgba(0, 0, 0, 0.2)',
            }}
          >
            <span
              className="w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: hexToRgba(theme.accent_color, 0.18),
                color: theme.accent_color,
                border: `1px solid ${hexToRgba(theme.accent_color, 0.35)}`,
              }}
            >
              <Icon size={24} strokeWidth={2.2} />
            </span>
            <span
              style={{
                fontFamily: fonts.bodyFamily,
                fontWeight: 700,
                fontSize: '26px',
                lineHeight: 1.15,
                color: cardText,
                whiteSpace: 'nowrap',
              }}
            >
              {chip.text}
            </span>
          </div>
        );
      })}
    </div>
  );
}
