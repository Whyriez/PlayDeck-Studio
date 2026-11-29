import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function PanoramicBridgeLayout({
  slide,
  theme,
  primaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const devWidth = Math.round((isLandscape ? 860 : 820) * slide.config.device_scale);
  const anchorRight = slide.sort_order % 2 === 0;

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[320px] pointer-events-none"
          style={{
            background: `linear-gradient(90deg, ${hexToRgba(theme.accent_color, 0.16)}, ${hexToRgba(theme.accent_color, 0.04)})`,
          }}
        />
        <div className="w-[46%] z-30">
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            align="left"
            headlineBasePx={74}
            subheadlineBasePx={32}
            interactive={interactive}
            onEditField={onEditField}
          />
        </div>
        <div
          className="absolute right-[-80px] z-20"
          style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
        >
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={devWidth}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 w-full h-full flex flex-col overflow-hidden">
      {/* Cross-slide panoramic tonal ribbon */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 z-10 pointer-events-none"
        style={{
          top: '940px',
          height: '380px',
          transform: `skewY(${anchorRight ? -5 : 5}deg)`,
          background: `linear-gradient(90deg, ${hexToRgba(theme.accent_color, 0.18)}, ${hexToRgba(theme.bg_secondary, 0.45)})`,
          borderTop: `1.5px solid ${hexToRgba(theme.accent_color, 0.28)}`,
          borderBottom: `1.5px solid ${hexToRgba(theme.accent_color, 0.2)}`,
        }}
      />

      <div
        className={`w-full pt-[110px] px-[84px] flex ${anchorRight ? 'justify-start' : 'justify-end'} z-30`}
      >
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align={anchorRight ? 'left' : 'right'}
          maxWidth={780}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>

      <div
        className="absolute z-20"
        style={{
          top: `${590 + slide.config.device_offset_y}px`,
          right: anchorRight ? '-180px' : undefined,
          left: !anchorRight ? '-180px' : undefined,
        }}
      >
        <DeviceFrame
          frame={theme.device_frame}
          screenshot={primaryScreenshot}
          width={devWidth}
          showShadow={slide.config.show_shadow}
          bgPrimaryHex={theme.bg_primary}
        />
      </div>
    </div>
  );
}
