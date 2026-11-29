import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function FloatingFullLayout({
  slide,
  theme,
  primaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const aspect = primaryScreenshot ? primaryScreenshot.width / primaryScreenshot.height : 9 / 19.5;
  const targetHeight = isLandscape ? 780 : 1240;
  const computedWidth = Math.round(targetHeight * aspect * slide.config.device_scale);
  const clampedWidth = Math.min(isLandscape ? 980 : 780, Math.max(460, computedWidth));

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] gap-14">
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
          className="w-[58%] flex flex-col items-center justify-center relative"
          style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
        >
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={clampedWidth}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-20 w-full h-full flex flex-col items-center justify-between pt-[90px] pb-[90px] px-[84px]">
      <div className="w-full flex justify-center z-30">
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>

      <div
        className="relative flex flex-col items-center z-20"
        style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
      >
        <DeviceFrame
          frame={theme.device_frame}
          screenshot={primaryScreenshot}
          width={clampedWidth}
          showShadow={slide.config.show_shadow}
          bgPrimaryHex={theme.bg_primary}
        />
        {/* Ambient ground shadow */}
        <div
          aria-hidden="true"
          className="mt-8 rounded-full"
          style={{
            width: `${Math.round(clampedWidth * 0.78)}px`,
            height: '32px',
            background: `radial-gradient(ellipse at center, ${hexToRgba('#000000', 0.34)} 0%, transparent 72%)`,
          }}
        />
      </div>
    </div>
  );
}
