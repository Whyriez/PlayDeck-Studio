import { hexToRgba } from '../../utils/color';
import { DeviceFrame } from '../DeviceFrame';
import {
  computeLandscapeDeviceWidth,
  computePortraitWebWidth,
  getLandscapeLayoutMetrics,
  getPortraitLayoutMetrics,
  isLandscapeScreenshot,
  resolveDeviceAspectRatio,
} from './metrics';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function FloatingFullLayout({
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
      heightBudget: Math.round(canvasHeight * 0.8),
      maxWidthFraction: 0.5,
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
          className="w-[57%] flex flex-col items-center justify-center relative"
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
  const isWebShot = isLandscapeScreenshot(primaryScreenshot);

  if (isWebShot) {
    const webWidth = computePortraitWebWidth(canvasWidth, 0.9, slide.config.device_scale);
    return (
      <div
        className="relative z-20 w-full h-full flex flex-col items-center justify-between"
        style={{
          paddingTop: `${Math.round(pm.padTop * 0.84)}px`,
          paddingBottom: `${Math.round(pm.padBottom * 0.78)}px`,
          paddingLeft: `${pm.padX}px`,
          paddingRight: `${pm.padX}px`,
        }}
      >
        <div className="w-full flex justify-center z-30">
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
          className="flex-1 w-full relative flex flex-col items-center justify-center z-20"
          style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
        >
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={webWidth}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
          <div
            aria-hidden="true"
            className="mt-7 rounded-full"
            style={{
              width: `${Math.round(webWidth * 0.82)}px`,
              height: '28px',
              background: `radial-gradient(ellipse at center, ${hexToRgba('#000000', 0.34)} 0%, transparent 72%)`,
            }}
          />
        </div>
      </div>
    );
  }

  const aspect = resolveDeviceAspectRatio(theme.device_frame, primaryScreenshot);
  const computedWidth = Math.round(pm.floatingTargetHeight * aspect * slide.config.device_scale);
  const clampedWidth = Math.min(Math.round(780 * pm.deviceWidthScale), Math.max(320, computedWidth));

  return (
    <div
      className="relative z-20 w-full h-full flex flex-col items-center justify-between"
      style={{
        paddingTop: `${Math.round(pm.padTop * 0.84)}px`,
        paddingBottom: `${Math.round(pm.padBottom * 0.78)}px`,
        paddingLeft: `${pm.padX}px`,
        paddingRight: `${pm.padX}px`,
      }}
    >
      <div className="w-full flex justify-center z-30">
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
          className="mt-6 rounded-full"
          style={{
            width: `${Math.round(clampedWidth * 0.78)}px`,
            height: `${Math.round(32 * Math.max(0.65, pm.deviceWidthScale))}px`,
            background: `radial-gradient(ellipse at center, ${hexToRgba('#000000', 0.34)} 0%, transparent 72%)`,
          }}
        />
      </div>
    </div>
  );
}
