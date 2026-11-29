import { relativeLuminance } from '../utils/color';
import { getAssetUrl, type DeviceFrame as DeviceFrameType, type Screenshot } from '../types/studio';

interface DeviceFrameProps {
  frame: DeviceFrameType;
  screenshot: Screenshot | null | undefined;
  width: number;
  showShadow?: boolean;
  bgPrimaryHex?: string;
  aspectRatio?: string;
  className?: string;
}

export function DeviceFrame({
  frame,
  screenshot,
  width,
  showShadow = true,
  bgPrimaryHex = '#0F172A',
  aspectRatio,
  className = '',
}: DeviceFrameProps) {
  const isDarkBg = relativeLuminance(bgPrimaryHex) < 0.4;
  const imgUrl = screenshot ? getAssetUrl(screenshot.file_path, screenshot.version) : null;
  const isLandscapeShot = screenshot ? screenshot.width > screenshot.height : false;

  const computedAspect =
    aspectRatio ??
    (screenshot ? `${screenshot.width} / ${screenshot.height}` : isLandscapeShot ? '16 / 10' : '9 / 19.5');

  const shadowCss = showShadow
    ? '0 40px 90px -18px rgba(0, 0, 0, 0.45), 0 18px 36px -12px rgba(0, 0, 0, 0.28)'
    : 'none';

  const scaleFactor = width / 760;
  const px = (n: number) => `${Math.max(1, Math.round(n * scaleFactor * 10) / 10)}px`;

  if (frame === 'none') {
    return (
      <div
        className={`relative ${className}`}
        style={{
          width: `${width}px`,
          backgroundColor: 'transparent',
        }}
      >
        {imgUrl ? (
          <img
            src={imgUrl}
            alt=""
            crossOrigin="anonymous"
            className="block w-full h-auto select-none"
            style={{
              filter: showShadow ? 'drop-shadow(0 30px 48px rgba(0, 0, 0, 0.36))' : undefined,
            }}
            draggable={false}
          />
        ) : (
          <div
            className="w-full flex items-center justify-center text-white/40 text-2xl rounded-[32px] border border-white/15"
            style={{ aspectRatio: computedAspect }}
          >
            No Screenshot
          </div>
        )}
      </div>
    );
  }

  if (frame === 'frameless_glass') {
    return (
      <div
        className={`relative overflow-hidden ${className}`}
        style={{
          width: `${width}px`,
          borderRadius: px(44),
          border: `1.5px solid ${isDarkBg ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.09)'}`,
          boxShadow: shadowCss,
          backgroundColor: '#0B0B0A',
        }}
      >
        {imgUrl ? (
          <img
            src={imgUrl}
            alt=""
            crossOrigin="anonymous"
            className="block w-full h-auto select-none"
            style={{ imageRendering: 'auto' }}
            draggable={false}
          />
        ) : (
          <div className="w-full flex items-center justify-center text-white/40 text-2xl" style={{ aspectRatio: computedAspect }}>
            No Screenshot
          </div>
        )}
      </div>
    );
  }

  const bezelStyle = (() => {
    switch (frame) {
      case 'pixel_modern':
        return {
          padding: px(15),
          outerRadius: px(68),
          innerRadius: px(53),
          bg: '#1F2023',
          outerBorder: `2px solid #3F4147`,
          innerRim: 'inset 0 0 0 1.5px rgba(255,255,255,0.08)',
          hasCameraDot: true,
          hasSpeakerSlit: true,
        };
      case 'clay_light':
        return {
          padding: px(18),
          outerRadius: px(66),
          innerRadius: px(48),
          bg: '#F4F4F2',
          outerBorder: '1.5px solid rgba(0,0,0,0.08)',
          innerRim: 'inset 0 2px 6px rgba(0,0,0,0.08)',
          hasCameraDot: false,
          hasSpeakerSlit: false,
        };
      case 'clay_dark':
        return {
          padding: px(18),
          outerRadius: px(66),
          innerRadius: px(48),
          bg: '#1C1C1E',
          outerBorder: '1.5px solid rgba(255,255,255,0.08)',
          innerRim: 'inset 0 2px 6px rgba(0,0,0,0.45)',
          hasCameraDot: false,
          hasSpeakerSlit: false,
        };
      case 'minimal_bezel':
      default:
        return {
          padding: px(14),
          outerRadius: px(64),
          innerRadius: px(50),
          bg: '#18181B',
          outerBorder: '2px solid rgba(255,255,255,0.12)',
          innerRim: 'inset 0 0 0 1.5px rgba(255,255,255,0.10)',
          hasCameraDot: true,
          hasSpeakerSlit: false,
        };
    }
  })();

  return (
    <div
      className={`relative ${className}`}
      style={{
        width: `${width}px`,
        padding: bezelStyle.padding,
        borderRadius: bezelStyle.outerRadius,
        backgroundColor: bezelStyle.bg,
        border: bezelStyle.outerBorder,
        boxShadow: `${shadowCss}${shadowCss !== 'none' ? ', ' : ''}${bezelStyle.innerRim}`,
      }}
    >
      {/* Subtle hardware side buttons */}
      {frame === 'minimal_bezel' && (
        <>
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: `-${px(3)}`,
              top: px(170),
              width: px(3),
              height: px(76),
              borderRadius: '0 3px 3px 0',
              backgroundColor: '#27272A',
            }}
          />
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: `-${px(3)}`,
              top: px(270),
              width: px(3),
              height: px(120),
              borderRadius: '0 3px 3px 0',
              backgroundColor: '#27272A',
            }}
          />
        </>
      )}

      {/* Inner screen mask */}
      <div
        className="relative w-full overflow-hidden bg-black"
        style={{ borderRadius: bezelStyle.innerRadius }}
      >
        {bezelStyle.hasSpeakerSlit && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: px(8),
              left: '50%',
              transform: 'translateX(-50%)',
              width: px(72),
              height: px(4),
              borderRadius: '999px',
              backgroundColor: 'rgba(255,255,255,0.18)',
              zIndex: 5,
            }}
          />
        )}
        {bezelStyle.hasCameraDot && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: px(18),
              left: '50%',
              transform: 'translateX(-50%)',
              width: px(18),
              height: px(18),
              borderRadius: '999px',
              backgroundColor: '#09090B',
              border: '1px solid rgba(255,255,255,0.12)',
              zIndex: 5,
            }}
          />
        )}

        {imgUrl ? (
          <img
            src={imgUrl}
            alt=""
            crossOrigin="anonymous"
            className="block w-full h-auto select-none"
            draggable={false}
          />
        ) : (
          <div
            className="w-full flex items-center justify-center text-white/40 text-2xl"
            style={{ aspectRatio: computedAspect }}
          >
            No Screenshot
          </div>
        )}
      </div>
    </div>
  );
}
