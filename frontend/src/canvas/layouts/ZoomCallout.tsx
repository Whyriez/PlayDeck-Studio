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

interface ZoomCalloutProps extends SlideLayoutRenderProps {
  focusZone: 'top' | 'bottom';
}

export function ZoomCalloutLayout({
  focusZone,
  slide,
  theme,
  primaryScreenshot,
  canvasWidth,
  canvasHeight,
  isLandscape,
  interactive,
  onEditField,
}: ZoomCalloutProps) {
  if (isLandscape) {
    const lm = getLandscapeLayoutMetrics(canvasWidth, canvasHeight);
    const devWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: primaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.88),
      maxWidthFraction: 0.52,
      deviceScale: slide.config.device_scale,
    });
    const shiftY = Math.round((focusZone === 'bottom' ? -0.14 : 0.1) * canvasHeight);

    return (
      <div
        className="relative z-20 w-full h-full flex items-center overflow-hidden"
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
          style={{
            transform: `translateY(${shiftY + slide.config.device_offset_y}px) scale(1.14)`,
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

  const pm = getPortraitLayoutMetrics(canvasHeight);
  const isWebShot = isLandscapeScreenshot(primaryScreenshot);

  if (isWebShot) {
    const webWidth = computePortraitWebWidth(canvasWidth, 1.18, slide.config.device_scale);
    if (focusZone === 'top') {
      return (
        <div className="relative z-20 w-full h-full flex flex-col items-center overflow-hidden">
          <div
            className="w-full flex justify-center z-30"
            style={{
              paddingTop: `${Math.round(pm.padTop * 0.85)}px`,
              paddingLeft: `${pm.padX}px`,
              paddingRight: `${pm.padX}px`,
            }}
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
            className="flex-1 w-full flex items-center justify-center z-20"
            style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryScreenshot}
              width={webWidth}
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
            top: `${Math.round(canvasHeight * 0.065) + slide.config.device_offset_y}px`,
            transform: 'translateX(-50%)',
          }}
        >
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={webWidth}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
        </div>

        <div
          className="absolute inset-x-0 bottom-0 z-25 pointer-events-none"
          style={{
            height: `${pm.scrimHeight}px`,
            background: `linear-gradient(to top, ${theme.bg_primary} 48%, ${hexToRgba(theme.bg_primary, 0.9)} 72%, transparent 100%)`,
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

  const devWidth = Math.round(900 * pm.deviceWidthScale * slide.config.device_scale);

  if (focusZone === 'top') {
    return (
      <div className="relative z-20 w-full h-full flex flex-col items-center overflow-hidden">
        <div
          className="w-full flex justify-center z-30"
          style={{
            paddingTop: `${Math.round(pm.padTop * 0.88)}px`,
            paddingLeft: `${pm.padX}px`,
            paddingRight: `${pm.padX}px`,
          }}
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
            top: `${pm.zoomTopOffset + slide.config.device_offset_y}px`,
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
          top: `${pm.zoomBottomOffset + slide.config.device_offset_y}px`,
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
        className="absolute inset-x-0 bottom-0 z-25 pointer-events-none"
        style={{
          height: `${pm.scrimHeight}px`,
          background: `linear-gradient(to top, ${theme.bg_primary} 48%, ${hexToRgba(theme.bg_primary, 0.9)} 72%, transparent 100%)`,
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
