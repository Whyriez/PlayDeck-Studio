import { DeviceFrame } from '../DeviceFrame';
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
  isLandscape,
  interactive,
  onEditField,
}: AngledSlideProps) {
  const devWidth = Math.round((isLandscape ? 860 : 780) * slide.config.device_scale);
  const isRight = direction === 'right';

  if (isLandscape) {
    return (
      <div className="relative z-20 w-full h-full flex items-center px-[96px] gap-12">
        <div className={`w-[42%] z-30 ${isRight ? 'order-1' : 'order-2'}`}>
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
          className={`w-[58%] flex justify-center ${isRight ? 'order-2' : 'order-1'}`}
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

  return (
    <div className="relative z-20 w-full h-full flex flex-col">
      <div className={`w-full pt-[110px] px-[84px] flex ${isRight ? 'justify-start' : 'justify-end'} z-30`}>
        <SlideCopyBlock
          slide={slide}
          theme={theme}
          align={isRight ? 'left' : 'right'}
          interactive={interactive}
          onEditField={onEditField}
        />
      </div>

      <div
        className="absolute z-20"
        style={{
          top: `${590 + slide.config.device_offset_y}px`,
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
