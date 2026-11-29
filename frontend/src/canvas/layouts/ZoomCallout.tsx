import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

interface ZoomCalloutProps extends SlideLayoutRenderProps {
  focusZone: 'top' | 'bottom';
}

export function ZoomCalloutLayout({
  focusZone,
  slide,
  theme,
  primaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: ZoomCalloutProps) {
  const devWidth = Math.round((isLandscape ? 940 : 900) * slide.config.device_scale);

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] gap-12 overflow-hidden">
        <div className="w-[42%] z-30">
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
          className="w-[58%] flex justify-center"
          style={{
            transform: `translateY(${(focusZone === 'bottom' ? -180 : 120) + slide.config.device_offset_y}px) scale(1.14)`,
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

  if (focusZone === 'top') {
    return (
      <div className="relative z-20 w-full h-full flex flex-col items-center overflow-hidden">
        <div className="w-full pt-[96px] px-[84px] flex justify-center z-30">
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            interactive={interactive}
            onEditField={onEditField}
          />
        </div>

        <div
          className="absolute left-1/2 z-20"
          style={{
            top: `${560 + slide.config.device_offset_y}px`,
            transform: 'translateX(-50%) scale(1.16)',
            transformOrigin: 'top center',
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

  return (
    <div className="relative z-20 w-full h-full flex flex-col justify-end overflow-hidden">
      <div
        className="absolute left-1/2 z-20"
        style={{
          top: `${-420 + slide.config.device_offset_y}px`,
          transform: 'translateX(-50%) scale(1.12)',
          transformOrigin: 'top center',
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

      <div
        className="absolute inset-x-0 bottom-0 h-[780px] z-25 pointer-events-none"
        style={{
          background: `linear-gradient(to top, ${theme.bg_primary} 48%, ${hexToRgba(theme.bg_primary, 0.9)} 72%, transparent 100%)`,
        }}
      />

      <div className="relative z-30 w-full pb-[110px] px-[84px] flex justify-center">
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>
    </div>
  );
}
