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

export function SplitCardEditorialLayout({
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
      heightBudget: Math.round(canvasHeight * 0.74),
      maxWidthFraction: 0.45,
      deviceScale: slide.config.device_scale,
    });

    return (
      <div
        className="relative z-20 w-full h-full flex items-stretch"
        style={{ padding: `${lm.padEdge}px`, gap: `${Math.round(lm.gapPx * 0.75)}px` }}
      >
        <div className="w-[43%] flex flex-col justify-center pr-4 z-30">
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
          className="w-[57%] rounded-[40px] border overflow-hidden flex items-center justify-center p-8"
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

  const pm = getPortraitLayoutMetrics(canvasHeight);
  const isWebShot = isLandscapeScreenshot(primaryScreenshot);
  const devWidth = isWebShot
    ? computePortraitWebWidth(canvasWidth, 0.82, slide.config.device_scale)
    : Math.round(680 * pm.deviceWidthScale * slide.config.device_scale);

  return (
    <div className="relative z-20 w-full h-full flex flex-col">
      <div
        className="flex flex-col justify-end z-30"
        style={{
          height: `${isWebShot ? Math.round(pm.splitHeaderHeight * 0.88) : pm.splitHeaderHeight}px`,
          paddingLeft: `${pm.padX}px`,
          paddingRight: `${pm.padX}px`,
          paddingTop: `${Math.round(pm.padTop * 0.84)}px`,
          paddingBottom: `${Math.round(pm.padBottom * 0.36)}px`,
        }}
      >
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align="left"
          headlineBasePx={pm.headlinePx}
          subheadlineBasePx={pm.subheadlinePx}
          interactive={interactive}
          onEditField={onEditField}
        />
        <div
          className="mt-8 w-full h-[2px]"
          style={{ backgroundColor: hexToRgba(theme.headline_color, 0.14) }}
        />
      </div>

      <div
        className={`flex-1 rounded-[44px] border overflow-hidden flex justify-center relative ${
          isWebShot ? 'items-center' : ''
        }`}
        style={{
          marginLeft: `${pm.splitCardPaddingX}px`,
          marginRight: `${pm.splitCardPaddingX}px`,
          marginBottom: `${pm.splitCardPaddingX}px`,
          paddingTop: isWebShot ? `${Math.round(pm.splitCardPaddingTop * 0.7)}px` : `${pm.splitCardPaddingTop}px`,
          paddingBottom: isWebShot ? `${Math.round(pm.splitCardPaddingTop * 0.7)}px` : undefined,
          paddingLeft: isWebShot ? `${Math.round(pm.splitCardPaddingX * 0.45)}px` : undefined,
          paddingRight: isWebShot ? `${Math.round(pm.splitCardPaddingX * 0.45)}px` : undefined,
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
