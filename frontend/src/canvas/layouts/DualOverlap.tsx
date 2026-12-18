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

export function DualOverlapLayout({
  slide,
  theme,
  primaryScreenshot,
  secondaryScreenshot,
  canvasWidth,
  canvasHeight,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const hasSecondary = Boolean(secondaryScreenshot);

  if (isLandscape) {
    const lm = getLandscapeLayoutMetrics(canvasWidth, canvasHeight);
    const fgWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: primaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.78),
      maxWidthFraction: 0.36,
      deviceScale: slide.config.device_scale,
    });
    const bgWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: secondaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.68),
      maxWidthFraction: 0.32,
      deviceScale: slide.config.device_scale,
    });

    return (
      <div
        className="relative z-20 w-full h-full flex items-center"
        style={{ paddingLeft: `${lm.padX}px`, paddingRight: `${lm.padX}px`, gap: `${lm.gapPx}px` }}
      >
        <div className="w-[42%] z-30">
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
          className="w-[58%] relative flex items-center justify-center"
          style={{
            height: `${Math.round(canvasHeight * 0.76)}px`,
            transform: `translateY(${slide.config.device_offset_y}px)`,
          }}
        >
          {hasSecondary && (
            <div
              className="absolute z-15"
              style={{
                left: `${Math.round(canvasWidth * 0.02)}px`,
                top: `${Math.round(canvasHeight * 0.06)}px`,
                transform: 'rotate(-5deg)',
                opacity: 0.92,
              }}
            >
              <DeviceFrame
                frame={theme.device_frame}
                screenshot={secondaryScreenshot}
                width={bgWidth}
                showShadow={slide.config.show_shadow}
                bgPrimaryHex={theme.bg_primary}
              />
            </div>
          )}
          <div
            className="relative z-25"
            style={{
              marginLeft: hasSecondary ? `${Math.round(canvasWidth * 0.1)}px` : '0px',
              transform: hasSecondary ? 'rotate(3deg)' : undefined,
            }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryScreenshot}
              width={fgWidth}
              showShadow={slide.config.show_shadow}
              bgPrimaryHex={theme.bg_primary}
            />
          </div>
        </div>
      </div>
    );
  }

  const pm = getPortraitLayoutMetrics(canvasHeight);
  const isWebShot = isLandscapeScreenshot(primaryScreenshot);

  if (isWebShot) {
    const fgWebWidth = computePortraitWebWidth(canvasWidth, 0.8, slide.config.device_scale);
    const bgWebWidth = computePortraitWebWidth(canvasWidth, 0.74, slide.config.device_scale);
    const singleWebWidth = computePortraitWebWidth(canvasWidth, 0.9, slide.config.device_scale);

    return (
      <div className="relative z-20 w-full h-full flex flex-col items-center">
        <div
          className="w-full flex justify-center z-30"
          style={{
            paddingTop: `${Math.round(pm.padTop * 0.86)}px`,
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

        {hasSecondary ? (
          <div className="flex-1 relative w-full z-20">
            <div
              className="absolute z-20"
              style={{
                left: '44px',
                top: `${28 + slide.config.device_offset_y}px`,
                transform: 'rotate(-2.5deg)',
                opacity: 0.94,
              }}
            >
              <DeviceFrame
                frame={theme.device_frame}
                screenshot={secondaryScreenshot}
                width={bgWebWidth}
                showShadow={slide.config.show_shadow}
                bgPrimaryHex={theme.bg_primary}
              />
            </div>
            <div
              className="absolute z-25"
              style={{
                right: '44px',
                bottom: `${56 - slide.config.device_offset_y}px`,
                transform: 'rotate(2deg)',
              }}
            >
              <DeviceFrame
                frame={theme.device_frame}
                screenshot={primaryScreenshot}
                width={fgWebWidth}
                showShadow={slide.config.show_shadow}
                bgPrimaryHex={theme.bg_primary}
              />
            </div>
          </div>
        ) : (
          <div
            className="flex-1 w-full flex items-center justify-center z-20"
            style={{
              paddingBottom: `${Math.round(pm.padBottom * 0.8)}px`,
              transform: `translateY(${slide.config.device_offset_y}px)`,
            }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryScreenshot}
              width={singleWebWidth}
              showShadow={slide.config.show_shadow}
              bgPrimaryHex={theme.bg_primary}
            />
          </div>
        )}
      </div>
    );
  }

  const fgWidth = Math.round(660 * pm.deviceWidthScale * slide.config.device_scale);
  const bgWidth = Math.round(600 * pm.deviceWidthScale * slide.config.device_scale);

  return (
    <div className="relative z-20 w-full h-full flex flex-col items-center">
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

      {hasSecondary ? (
        <>
          <div
            className="absolute z-20"
            style={{
              left: `${Math.round(48 + (1 - pm.deviceWidthScale) * 56)}px`,
              top: `${Math.round(pm.deviceTop * 1.15) + slide.config.device_offset_y}px`,
              transform: 'rotate(-4deg)',
              opacity: 0.92,
            }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={secondaryScreenshot}
              width={bgWidth}
              showShadow={slide.config.show_shadow}
              bgPrimaryHex={theme.bg_primary}
            />
          </div>
          <div
            className="absolute z-25"
            style={{
              right: `${Math.round(48 + (1 - pm.deviceWidthScale) * 56)}px`,
              top: `${pm.deviceTop + slide.config.device_offset_y}px`,
              transform: 'rotate(3deg)',
            }}
          >
            <DeviceFrame
              frame={theme.device_frame}
              screenshot={primaryScreenshot}
              width={fgWidth}
              showShadow={slide.config.show_shadow}
              bgPrimaryHex={theme.bg_primary}
            />
          </div>
        </>
      ) : (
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
            width={Math.round(740 * pm.deviceWidthScale * slide.config.device_scale)}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
        </div>
      )}
    </div>
  );
}
