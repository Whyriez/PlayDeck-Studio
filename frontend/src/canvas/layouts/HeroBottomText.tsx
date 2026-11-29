import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function HeroBottomTextLayout({
  slide,
  theme,
  primaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const devWidth = Math.round((isLandscape ? 860 : 740) * slide.config.device_scale);

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] gap-16">
        <div
          className="w-[58%] flex justify-center"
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
        <div className="w-[42%] z-30">
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            align="left"
            headlineBasePx={76}
            subheadlineBasePx={32}
            interactive={interactive}
            onEditField={onEditField}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 w-full h-full flex flex-col justify-end">
      <div
        className="absolute left-1/2 z-20"
        style={{
          top: `${-70 + slide.config.device_offset_y}px`,
          transform: 'translateX(-50%)',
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

      {/* Bottom readability scrim */}
      <div
        className="absolute inset-x-0 bottom-0 h-[760px] z-25 pointer-events-none"
        style={{
          background: `linear-gradient(to top, ${theme.bg_primary} 48%, ${hexToRgba(theme.bg_primary, 0.88)} 74%, transparent 100%)`,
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
