import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import {
  computeLandscapeDeviceWidth,
  computePortraitWebWidth,
  getLandscapeLayoutMetrics,
  getPortraitLayoutMetrics,
  isLandscapeScreenshot,
} from './metrics';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function HeroBottomTextLayout({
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
      </div>
    );
  }

  const pm = getPortraitLayoutMetrics(canvasHeight);
  const isWebShot = isLandscapeScreenshot(primaryScreenshot);
  const devWidth = isWebShot
    ? computePortraitWebWidth(canvasWidth, 0.92, slide.config.device_scale)
    : Math.round(740 * pm.deviceWidthScale * slide.config.device_scale);
  const portraitTop = isWebShot
    ? Math.round(canvasHeight * 0.075) + slide.config.device_offset_y
    : pm.heroBottomDeviceTop + slide.config.device_offset_y;

  return (
    <div className="relative z-20 w-full h-full flex flex-col justify-end">
      <div
        className="absolute left-1/2 z-20"
        style={{
          top: `${portraitTop}px`,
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
        className="absolute inset-x-0 bottom-0 z-25 pointer-events-none"
        style={{
          height: `${pm.scrimHeight}px`,
          background: `linear-gradient(to top, ${theme.bg_primary} 48%, ${hexToRgba(theme.bg_primary, 0.88)} 74%, transparent 100%)`,
        }}
      />

      <div
        className="relative z-30 w-full flex justify-center"
        style={{ paddingBottom: `${pm.padBottom}px`, paddingLeft: `${pm.padX}px`, paddingRight: `${pm.padX}px` }}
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
    </div>
  );
}
