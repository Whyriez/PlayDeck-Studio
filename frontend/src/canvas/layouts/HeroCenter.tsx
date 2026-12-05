import { DeviceFrame } from '../DeviceFrame';
import { computeLandscapeDeviceWidth, getLandscapeLayoutMetrics, getPortraitLayoutMetrics } from './metrics';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function HeroCenterLayout({
  slide,
  theme,
  primaryScreenshot,
  canvasWidth,
  canvasHeight,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  if (isLandscape) {
    const lm = getLandscapeLayoutMetrics(canvasWidth, canvasHeight);
    const devWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: primaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.84),
      maxWidthFraction: 0.49,
      deviceScale: slide.config.device_scale,
    });

    return (
      <div
        className="relative z-20 w-full h-full flex items-center"
        style={{ paddingLeft: `${lm.padX}px`, paddingRight: `${lm.padX}px`, gap: `${lm.gapPx}px` }}
      >
        <div className="w-[43%] z-30">
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            align="left"
            maxWidth={lm.copyMaxWidth}
            headlineBasePx={lm.headlinePx}
            subheadlineBasePx={lm.subheadlinePx}
            interactive={interactive}
            onEditField={onEditField}
          />
        </div>
        <div
          className="w-[57%] flex justify-center"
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

  const pm = getPortraitLayoutMetrics(canvasHeight);
  const devWidth = Math.round(760 * pm.deviceWidthScale * slide.config.device_scale);

  return (
    <div className="relative z-20 w-full h-full flex flex-col items-center">
      <div
        className="w-full flex justify-center z-30"
        style={{ paddingTop: `${pm.padTop}px`, paddingLeft: `${pm.padX}px`, paddingRight: `${pm.padX}px` }}
      >
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          headlineBasePx={pm.headlinePx}
          subheadlineBasePx={pm.subheadlinePx}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>
      <div
        className="absolute left-1/2 z-20"
        style={{
          top: `${pm.deviceTop + slide.config.device_offset_y}px`,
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
    </div>
  );
}
