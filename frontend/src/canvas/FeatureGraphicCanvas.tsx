import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { FONT_PAIRINGS } from '../styles/fonts';
import { hexToRgba, relativeLuminance } from '../utils/color';
import { BackgroundLayer } from './BackgroundLayer';
import { DeckThemeContext, DeviceFrame } from './DeviceFrame';
import { CHIP_ICONS } from './FloatingChipsLayer';
import { renderHighlightedText } from './layouts/SlideCopyBlock';
import type {
  DeckTheme,
  FeatureGraphicConfig,
  GeneratedAsset,
  Screenshot,
} from '../types/studio';

interface FeatureGraphicCanvasProps {
  config: FeatureGraphicConfig;
  appName: string;
  theme: DeckTheme;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
  interactive?: boolean;
  onEditField?: (field: 'headline' | 'tagline', value: string) => void;
}

export function FeatureGraphicCanvas({
  config,
  appName,
  theme,
  screenshots,
  generatedAssets,
  interactive = false,
  onEditField,
}: FeatureGraphicCanvasProps) {
  const [editing, setEditing] = useState<'headline' | 'tagline' | null>(null);
  const fonts = FONT_PAIRINGS[theme.font_pairing] ?? FONT_PAIRINGS.modern_tech;
  const isDarkBg = relativeLuminance(theme.bg_primary) < 0.38;

  const primaryShot = config.primary_screenshot_id
    ? screenshots.find((s) => s.id === config.primary_screenshot_id) ?? screenshots[0]
    : screenshots[0];
  const secondaryShot = config.secondary_screenshot_id
    ? screenshots.find((s) => s.id === config.secondary_screenshot_id) ?? screenshots[1]
    : screenshots[1];

  const bgAsset = config.bg_asset_id
    ? generatedAssets.find((a) => a.id === config.bg_asset_id) ?? null
    : null;
  const bgMode = bgAsset ? 'ai_backdrop' : theme.background_mode === 'ai_backdrop' ? 'aurora_waves' : theme.background_mode;
  const chips = (config.chips ?? []).filter((c) => c.text.trim().length > 0).slice(0, 2);

  const renderCopy = (align: 'left' | 'center') => (
    <div className={`flex flex-col ${align === 'center' ? 'items-center text-center' : 'items-start text-left'}`}>
      <span
        data-export-pill="true"
        className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full uppercase tracking-[0.12em] mb-3.5 whitespace-nowrap"
        style={{
          backgroundColor: theme.badge_bg_color,
          color: theme.badge_text_color,
          fontFamily: fonts.bodyFamily,
          fontWeight: 700,
          fontSize: '13px',
          lineHeight: 1.15,
          whiteSpace: 'nowrap',
          border: `1px solid ${theme.badge_text_color}44`,
        }}
      >
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
          style={{ backgroundColor: theme.accent_color }}
        />
        <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{appName}</span>
      </span>

      {interactive && editing === 'headline' ? (
        <textarea
          autoFocus
          rows={2}
          value={config.headline}
          onChange={(e) => onEditField?.('headline', e.target.value)}
          onBlur={() => setEditing(null)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
          className="w-full bg-transparent outline-none resize-none"
          style={{
            color: theme.headline_color,
            fontFamily: fonts.headlineFamily,
            fontWeight: fonts.headlineWeight,
            fontSize: '50px',
            lineHeight: 1.08,
            letterSpacing: '-0.025em',
            textAlign: align,
            outline: '2px solid var(--accent-signal)',
            borderRadius: '6px',
          }}
        />
      ) : (
        <h2
          data-export-text="true"
          onClick={() => interactive && setEditing('headline')}
          className="w-full m-0 break-words"
          style={{
            color: theme.headline_color,
            fontFamily: fonts.headlineFamily,
            fontWeight: fonts.headlineWeight,
            fontSize: '50px',
            lineHeight: 1.08,
            letterSpacing: '-0.025em',
            cursor: interactive ? 'text' : 'default',
          }}
        >
          {renderHighlightedText(config.headline, config.highlight_word, theme.accent_color)}
        </h2>
      )}

      {interactive && editing === 'tagline' ? (
        <textarea
          autoFocus
          rows={2}
          value={config.tagline}
          onChange={(e) => onEditField?.('tagline', e.target.value)}
          onBlur={() => setEditing(null)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
          className="w-full bg-transparent outline-none resize-none mt-3"
          style={{
            color: theme.subheadline_color,
            fontFamily: fonts.bodyFamily,
            fontWeight: fonts.bodyWeight,
            fontSize: '21px',
            lineHeight: 1.35,
            textAlign: align,
            outline: '2px solid var(--accent-signal)',
            borderRadius: '6px',
          }}
        />
      ) : (
        <p
          data-export-text="true"
          onClick={() => interactive && setEditing('tagline')}
          className="w-full m-0 mt-3 break-words"
          style={{
            color: theme.subheadline_color,
            fontFamily: fonts.bodyFamily,
            fontWeight: fonts.bodyWeight,
            fontSize: '21px',
            lineHeight: 1.35,
            cursor: interactive ? 'text' : 'default',
          }}
        >
          {config.tagline}
        </p>
      )}

      {chips.length > 0 && (
        <div className={`flex flex-wrap gap-2 mt-4 ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
          {chips.map((chip, idx) => {
            const Icon = CHIP_ICONS[chip.icon] ?? Sparkles;
            return (
              <span
                key={`${chip.text}-${idx}`}
                data-export-pill="true"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full whitespace-nowrap"
                style={{
                  backgroundColor: isDarkBg ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.88)',
                  border: `1px solid ${hexToRgba(theme.headline_color, isDarkBg ? 0.16 : 0.12)}`,
                  color: theme.headline_color,
                  fontFamily: fonts.bodyFamily,
                  fontWeight: 600,
                  fontSize: '13px',
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                }}
              >
                <span className="shrink-0" style={{ color: theme.accent_color }}>
                  <Icon size={13} strokeWidth={2.2} />
                </span>
                <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{chip.text}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <DeckThemeContext.Provider value={theme}>
      <div
        className="relative overflow-hidden select-none"
        style={{
          width: '1024px',
          height: '500px',
          backgroundColor: theme.bg_primary,
        }}
      >
      <BackgroundLayer
        theme={theme}
        mode={bgMode}
        bgAsset={bgAsset}
        scrimOpacity={config.bg_scrim_opacity}
        blurPx={config.bg_blur_px}
        textZone={config.layout_variant === 'center_app_badge_dual_peek' ? 'center' : 'left'}
      />

      {/* Decorative halo & orbital rings */}
      {(theme.decor_style ?? 'editorial_glow') !== 'minimal' && (
        <svg
          width="1024"
          height="500"
          viewBox="0 0 1024 500"
          className="absolute inset-0 z-15 pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx={config.layout_variant === 'center_app_badge_dual_peek' ? 512 : 790}
            cy="250"
            r="210"
            fill="none"
            stroke={hexToRgba(theme.headline_color, isDarkBg ? 0.12 : 0.08)}
            strokeWidth="1.5"
          />
          <circle
            cx={config.layout_variant === 'center_app_badge_dual_peek' ? 512 : 790}
            cy="250"
            r="285"
            fill="none"
            stroke={hexToRgba(theme.accent_color, 0.3)}
            strokeWidth="1.5"
            strokeDasharray="6 12"
          />
        </svg>
      )}

      {config.layout_variant === 'left_copy_right_angled_phone' && (
        <div className="relative z-20 w-full h-full flex items-center px-[56px]">
          <div className="w-[540px] pr-6 z-30">{renderCopy('left')}</div>
          <div className="flex-1 relative h-full">
            <div
              className="absolute right-[24px] top-[34px]"
              style={{ transform: 'rotate(-8deg)' }}
            >
              <DeviceFrame
                frame={theme.device_frame}
                screenshot={primaryShot}
                width={310}
                showShadow
                bgPrimaryHex={theme.bg_primary}
              />
            </div>
          </div>
        </div>
      )}

      {config.layout_variant === 'center_app_badge_dual_peek' && (
        <div className="relative z-20 w-full h-full flex items-center justify-center">
          <div
            className="absolute left-[-54px] top-[46px] z-20"
            style={{ transform: 'rotate(9deg)', opacity: 0.94 }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryShot}
              width={255}
              showShadow
              bgPrimaryHex={theme.bg_primary}
            />
          </div>

          <div className="w-[560px] px-6 z-30">{renderCopy('center')}</div>

          <div
            className="absolute right-[-54px] top-[46px] z-20"
            style={{ transform: 'rotate(-9deg)', opacity: 0.94 }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={secondaryShot ?? primaryShot}
              width={255}
              showShadow
              bgPrimaryHex={theme.bg_primary}
            />
          </div>
        </div>
      )}

      {config.layout_variant === 'minimal_editorial_banner' && (
        <div className="relative z-20 w-full h-full flex items-stretch p-[32px] gap-8">
          <div className="w-[46%] flex items-center pl-[24px] z-30">{renderCopy('left')}</div>
          <div
            className="w-[54%] rounded-[24px] border overflow-hidden flex justify-center pt-[28px]"
            style={{
              backgroundColor: hexToRgba(theme.bg_secondary, 0.72),
              borderColor: hexToRgba(theme.headline_color, 0.14),
            }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryShot}
              width={320}
              showShadow
              bgPrimaryHex={theme.bg_secondary}
            />
          </div>
        </div>
      )}
      </div>
    </DeckThemeContext.Provider>
  );
}
