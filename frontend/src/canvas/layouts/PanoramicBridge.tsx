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

export function PanoramicBridgeLayout({
  slide,
  theme,
  primaryScreenshot,
  canvasWidth,
  canvasHeight,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const anchorRight = slide.sort_order % 2 === 0;

  if (isLandscape) {
    const lm = getLandscapeLayoutMetrics(canvasWidth, canvasHeight);
    const devWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: primaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.84),
      maxWidthFraction: 0.48,
      deviceScale: slide.config.device_scale,
    });

    return (
      <div
        className="relative z-20 w-full h-full flex items-center overflow-hidden"
        style={{ paddingLeft: `${lm.padX}px`, paddingRight: `${lm.padX}px` }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            height: `${Math.round(canvasHeight * 0.28)}px`,
            background: `linear-gradient(90deg, ${hexToRgba(theme.accent_color, 0.16)}, ${hexToRgba(theme.accent_color, 0.04)})`,
          }}
        />
        <div className="w-[46%] z-30">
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
          className="absolute z-20"
          style={{
            right: `${Math.round(-canvasWidth * 0.03)}px`,
            transform: `translateY(${slide.config.device_offset_y}px)`,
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
    const webWidth = computePortraitWebWidth(canvasWidth, 1.1, slide.config.device_scale);
    return (
      <div className="relative z-20 w-full h-full flex flex-col overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 z-10 pointer-events-none"
          style={{
            top: `${pm.ribbonTop}px`,
            height: `${pm.ribbonHeight}px`,
            transform: `skewY(${anchorRight ? -5 : 5}deg)`,
            background: `linear-gradient(90deg, ${hexToRgba(theme.accent_color, 0.18)}, ${hexToRgba(theme.bg_secondary, 0.45)})`,
            borderTop: `1.5px solid ${hexToRgba(theme.accent_color, 0.28)}`,
            borderBottom: `1.5px solid ${hexToRgba(theme.accent_color, 0.2)}`,
          }}
        />

        <div
          className={`w-full flex ${anchorRight ? 'justify-start' : 'justify-end'} z-30`}
          style={{
            paddingTop: `${Math.round(pm.padTop * 0.86)}px`,
            paddingLeft: `${pm.padX}px`,
            paddingRight: `${pm.padX}px`,
          }}
        >
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            align={anchorRight ? 'left' : 'right'}
            maxWidth={780}
            headlineBasePx={pm.headlinePx}
            subheadlineBasePx={pm.subheadlinePx}
            interactive={interactive}
            onEditField={onEditField}
          />
        </div>

        <div className="flex-1 relative w-full flex items-center z-20">
          <div
            className="absolute"
            style={{
              right: anchorRight ? '-130px' : undefined,
              left: !anchorRight ? '-130px' : undefined,
              transform: `translateY(${slide.config.device_offset_y}px)`,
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
        </div>
      </div>
    );
  }

  const devWidth = Math.round(820 * pm.deviceWidthScale * slide.config.device_scale);

  return (
    <div className="relative z-20 w-full h-full flex flex-col overflow-hidden">
      {/* Cross-slide panoramic tonal ribbon */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 z-10 pointer-events-none"
        style={{
          top: `${pm.ribbonTop}px`,
          height: `${pm.ribbonHeight}px`,
          transform: `skewY(${anchorRight ? -5 : 5}deg)`,
          background: `linear-gradient(90deg, ${hexToRgba(theme.accent_color, 0.18)}, ${hexToRgba(theme.bg_secondary, 0.45)})`,
          borderTop: `1.5px solid ${hexToRgba(theme.accent_color, 0.28)}`,
          borderBottom: `1.5px solid ${hexToRgba(theme.accent_color, 0.2)}`,
        }}
      />

      <div
        className={`w-full flex ${anchorRight ? 'justify-start' : 'justify-end'} z-30`}
        style={{ paddingTop: `${pm.padTop}px`, paddingLeft: `${pm.padX}px`, paddingRight: `${pm.padX}px` }}
      >
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align={anchorRight ? 'left' : 'right'}
          maxWidth={780}
          headlineBasePx={pm.headlinePx}
          subheadlineBasePx={pm.subheadlinePx}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>

      <div
        className="absolute z-20"
        style={{
          top: `${pm.deviceTop + slide.config.device_offset_y}px`,
          right: anchorRight ? '-160px' : undefined,
          left: !anchorRight ? '-160px' : undefined,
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
