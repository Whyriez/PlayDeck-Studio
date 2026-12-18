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

interface AngledSlideProps extends SlideLayoutRenderProps {
  direction: 'right' | 'left';
}

export function AngledSlideLayout({
  direction,
  slide,
  theme,
  primaryScreenshot,
  canvasWidth,
  canvasHeight,
  isLandscape,
  interactive,
  onEditField,
}: AngledSlideProps) {
  const isRight = direction === 'right';

  if (isLandscape) {
    const lm = getLandscapeLayoutMetrics(canvasWidth, canvasHeight);
    const devWidth = computeLandscapeDeviceWidth({
      canvasWidth,
      frame: theme.device_frame,
      screenshot: primaryScreenshot,
      heightBudget: Math.round(canvasHeight * 0.82),
      maxWidthFraction: 0.48,
      deviceScale: slide.config.device_scale,
    });

    return (
      <div
        className="relative z-20 w-full h-full flex items-center"
        style={{ paddingLeft: `${lm.padX}px`, paddingRight: `${lm.padX}px`, gap: `${lm.gapPx}px` }}
      >
        <div className={`w-[43%] z-30 ${isRight ? 'order-1' : 'order-2'}`}>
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
          className={`w-[57%] flex justify-center ${isRight ? 'order-2' : 'order-1'}`}
          style={{
            transform: `translateY(${slide.config.device_offset_y}px) rotate(${isRight ? -6 : 6}deg)`,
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
    const webWidth = computePortraitWebWidth(canvasWidth, 1.08, slide.config.device_scale);
    return (
      <div className="relative z-20 w-full h-full flex flex-col">
        <div
          className={`w-full flex ${isRight ? 'justify-start' : 'justify-end'} z-30`}
          style={{
            paddingTop: `${Math.round(pm.padTop * 0.86)}px`,
            paddingLeft: `${pm.padX}px`,
            paddingRight: `${pm.padX}px`,
          }}
        >
          <SlideCopyBlock
            slide={slide}
            theme={theme}
            align={isRight ? 'left' : 'right'}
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
              right: isRight ? '-110px' : undefined,
              left: !isRight ? '-110px' : undefined,
              transform: `translateY(${slide.config.device_offset_y}px) rotate(${isRight ? -4 : 4}deg)`,
              transformOrigin: 'center center',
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

  const devWidth = Math.round(780 * pm.deviceWidthScale * slide.config.device_scale);

  return (
    <div className="relative z-20 w-full h-full flex flex-col">
      <div
        className={`w-full flex ${isRight ? 'justify-start' : 'justify-end'} z-30`}
        style={{ paddingTop: `${pm.padTop}px`, paddingLeft: `${pm.padX}px`, paddingRight: `${pm.padX}px` }}
      >
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align={isRight ? 'left' : 'right'}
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
          right: isRight ? '-40px' : undefined,
          left: !isRight ? '-40px' : undefined,
          transform: `rotate(${isRight ? -7 : 7}deg)`,
          transformOrigin: 'center center',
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
