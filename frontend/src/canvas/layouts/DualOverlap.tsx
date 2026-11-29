import { DeviceFrame } from '../DeviceFrame';
import { SlideCopyBlock } from './SlideCopyBlock';
import type { SlideLayoutRenderProps } from './types';

export function DualOverlapLayout({
  slide,
  theme,
  primaryScreenshot,
  secondaryScreenshot,
  isLandscape,
  interactive,
  onEditField,
}: SlideLayoutRenderProps) {
  const hasSecondary = Boolean(secondaryScreenshot);
  const fgWidth = Math.round((isLandscape ? 660 : 660) * slide.config.device_scale);
  const bgWidth = Math.round((isLandscape ? 580 : 600) * slide.config.device_scale);

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] gap-12">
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
          className="w-[58%] relative h-[900px] flex items-center justify-center"
          style={{ transform: `translateY(${slide.config.device_offset_y}px)` }}
        >
          {hasSecondary && (
            <div
              className="absolute z-15"
              style={{ left: '20px', top: '90px', transform: 'rotate(-5deg)', opacity: 0.92 }}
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
              marginLeft: hasSecondary ? '180px' : '0px',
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

  return (
    <div className="relative z-20 w-full h-full flex flex-col items-center">
      <div className="w-full pt-[96px] px-[84px] flex justify-center z-30">
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>

      {hasSecondary ? (
        <>
          <div
            className="absolute z-20"
            style={{
              left: '48px',
              top: `${690 + slide.config.device_offset_y}px`,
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
              right: '48px',
              top: `${600 + slide.config.device_offset_y}px`,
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
            top: `${600 + slide.config.device_offset_y}px`,
            transform: 'translateX(-50%)',
          }}
        >
          <DeviceFrame
            frame={theme.device_frame}
            screenshot={primaryScreenshot}
            width={Math.round(740 * slide.config.device_scale)}
            showShadow={slide.config.show_shadow}
            bgPrimaryHex={theme.bg_primary}
          />
        </div>
      )}
    </div>
  );
}
