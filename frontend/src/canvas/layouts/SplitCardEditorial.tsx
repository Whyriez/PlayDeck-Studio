import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function SplitCardEditorialLayout({
  slide,
  theme,
  primaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const devWidth = Math.round((isLandscape ? 820 : 680) * slide.config.device_scale);

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-stretch p-[64px] gap-10">
        <div className="w-[42%] flex flex-col justify-center pr-6 z-30">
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
          className="w-[58%] rounded-[44px] border overflow-hidden flex items-center justify-center p-10"
          style={{
            backgroundColor: hexToRgba(theme.bg_secondary, 0.72),
            borderColor: hexToRgba(theme.headline_color, 0.14),
          }}
        >
          <div style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}>
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryScreenshot}
              width={devWidth}
              showShadow={slide.config.show_shadow}
              bgPrimaryHex={theme.bg_secondary}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 w-full h-full flex flex-col">
      <div className="h-[540px] px-[84px] pt-[92px] pb-[40px] flex flex-col justify-end z-30">
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align="left"
          interactive={interactive}
          onEditField={onEditField}
        />
        <div
          className="mt-10 w-full h-[2px]"
          style={{ backgroundColor: hexToRgba(theme.headline_color, 0.14) }}
        />
      </div>

      <div
        className="flex-1 mx-[64px] mb-[64px] rounded-[48px] border overflow-hidden flex justify-center pt-[64px] relative"
        style={{
          backgroundColor: hexToRgba(theme.bg_secondary, 0.72),
          borderColor: hexToRgba(theme.headline_color, 0.14),
        }}
      >
        <div style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}>
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={devWidth}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_secondary}
          />
        </div>
      </div>
    </div>
  );
}
