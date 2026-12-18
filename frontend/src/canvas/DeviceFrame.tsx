import { createContext, useContext } from 'react';
import { CanvasInteractionContext, CanvasTransformBox } from './CanvasTransformBox';
import { relativeLuminance } from '../utils/color';
import {
  getAssetUrl,
  type DeckTheme,
  type DeviceFrame as DeviceFrameType,
  type Screenshot,
  type SlideConfig,
} from '../types/studio';

export const DeckThemeContext = createContext<DeckTheme | null>(null);
export const SlideConfigContext = createContext<SlideConfig | null>(null);

interface DeviceFrameProps {
  frame: DeviceFrameType;
  screenshot: Screenshot | null | undefined;
  width: number;
  showShadow?: boolean;
  bgPrimaryHex?: string;
  aspectRatio?: string;
  className?: string;
  interactiveElementId?: 'device' | 'secondary_device';
}

const IOS_FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif';

function StatusIcons({ ink, sizePx, iosStyle }: { ink: string; sizePx: number; iosStyle: boolean }) {
  const signalH = Math.max(8, Math.round(sizePx * (iosStyle ? 0.8 : 0.72)));
  const batW = Math.max(18, Math.round(sizePx * (iosStyle ? 1.75 : 1.45)));
  const batH = Math.max(9, Math.round(sizePx * (iosStyle ? 0.85 : 0.72)));

  return (
    <span className="inline-flex items-center" style={{ gap: `${Math.max(4, Math.round(sizePx * 0.42))}px`, color: ink }}>
      {/* Cellular 4-bar signal */}
      <svg width={signalH + 6} height={signalH} viewBox="0 0 20 13" fill="none" aria-hidden="true">
        <rect x="0.5" y="9" width="3.2" height="3.5" rx="1" fill={ink} />
        <rect x="5.4" y="6.5" width="3.2" height="6" rx="1" fill={ink} />
        <rect x="10.3" y="3.5" width="3.2" height="9" rx="1" fill={ink} />
        <rect x="15.2" y="0.5" width="3.2" height="12" rx="1" fill={ink} />
      </svg>
      {/* Wi-Fi arcs */}
      <svg width={signalH + 5} height={signalH} viewBox="0 0 18 13" fill="none" aria-hidden="true">
        <path d="M1.2 4.6C5.4 0.8 12.6 0.8 16.8 4.6" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
        <path d="M4.2 7.8C6.9 5.3 11.1 5.3 13.8 7.8" stroke={ink} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="9" cy="11.1" r="1.5" fill={ink} />
      </svg>
      {/* Battery pill */}
      <svg width={batW} height={batH} viewBox="0 0 29 14" fill="none" aria-hidden="true">
        <rect x="0.9" y="0.9" width="23.8" height="12.2" rx="3.8" stroke={ink} strokeOpacity="0.42" strokeWidth="1.4" />
        <rect x="2.7" y="2.7" width="19.6" height="8.6" rx="2.1" fill={ink} />
        <path d="M26.8 4.8V9.2" stroke={ink} strokeOpacity="0.52" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function DeviceFrameBody({
  frame,
  screenshot,
  width,
  showShadow = true,
  bgPrimaryHex = '#0F172A',
  aspectRatio,
  className = '',
}: DeviceFrameProps) {
  const ctxTheme = useContext(DeckThemeContext);
  const slideCfg = useContext(SlideConfigContext);
  const isDarkBg = relativeLuminance(bgPrimaryHex) < 0.4;
  const imgUrl = screenshot ? getAssetUrl(screenshot.file_path, screenshot.version) : null;
  const isLandscapeShot = screenshot ? screenshot.width > screenshot.height * 1.15 : false;

  const computedAspect =
    aspectRatio ??
    (screenshot ? `${screenshot.width} / ${screenshot.height}` : isLandscapeShot ? '16 / 10' : '9 / 19.5');

  const shadowCss = showShadow
    ? '0 44px 96px -18px rgba(0, 0, 0, 0.48), 0 20px 40px -14px rgba(0, 0, 0, 0.30)'
    : 'none';

  const scaleFactor = width / 760;
  const px = (n: number) => `${Math.max(1, Math.round(n * scaleFactor * 10) / 10)}px`;
  const numPx = (n: number) => Math.max(1, Math.round(n * scaleFactor * 10) / 10);

  if (frame === 'none') {
    if (isLandscapeShot && imgUrl && !screenshot?.edge_profile?.is_preframed) {
      return (
        <div
          className={`relative overflow-hidden ${className}`}
          style={{
            width: `${width}px`,
            borderRadius: px(16),
            border: `1px solid ${isDarkBg ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)'}`,
            boxShadow: shadowCss,
            backgroundColor: '#0B0B0A',
          }}
        >
          <img
            src={imgUrl}
            alt=""
            crossOrigin="anonymous"
            className="block w-full h-auto select-none"
            draggable={false}
          />
        </div>
      );
    }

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
          borderRadius: isLandscapeShot ? px(20) : px(44),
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

  // Landscape web / desktop screenshots get a sleek macOS Studio Browser Window frame instead of a phone bezel
  if (isLandscapeShot) {
    const isLightWindow = frame === 'ios_light' || frame === 'clay_light';
    const winHeaderH = Math.max(24, Math.round(width * 0.036));
    const winRadius = Math.max(12, Math.round(width * 0.02));
    const dotSize = Math.max(7, Math.round(winHeaderH * 0.3));
    const outerBg = isLightWindow ? '#F4F4F5' : '#18181B';
    const headerBg = isLightWindow ? '#ECECEF' : '#1F2024';
    const outerBorder = isLightWindow ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.16)';
    const dividerBorder = isLightWindow ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
    const pillBg = isLightWindow ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)';

    return (
      <div
        className={`relative overflow-hidden ${className}`}
        style={{
          width: `${width}px`,
          borderRadius: `${winRadius}px`,
          backgroundColor: outerBg,
          border: `1.5px solid ${outerBorder}`,
          boxShadow: shadowCss,
        }}
      >
        <div
          className="w-full flex items-center justify-between"
          style={{
            height: `${winHeaderH}px`,
            backgroundColor: headerBg,
            borderBottom: `1px solid ${dividerBorder}`,
            paddingLeft: `${Math.round(winHeaderH * 0.48)}px`,
            paddingRight: `${Math.round(winHeaderH * 0.48)}px`,
          }}
        >
          <div className="flex items-center" style={{ gap: `${Math.max(5, Math.round(dotSize * 0.65))}px` }}>
            <span
              style={{
                width: `${dotSize}px`,
                height: `${dotSize}px`,
                borderRadius: '999px',
                backgroundColor: '#FF5F56',
              }}
            />
            <span
              style={{
                width: `${dotSize}px`,
                height: `${dotSize}px`,
                borderRadius: '999px',
                backgroundColor: '#FFBD2E',
              }}
            />
            <span
              style={{
                width: `${dotSize}px`,
                height: `${dotSize}px`,
                borderRadius: '999px',
                backgroundColor: '#27C93F',
              }}
            />
          </div>

          <div
            style={{
              width: '40%',
              height: `${Math.max(12, Math.round(winHeaderH * 0.46))}px`,
              borderRadius: '999px',
              backgroundColor: pillBg,
            }}
          />

          <div style={{ width: `${Math.round(dotSize * 4.3)}px` }} />
        </div>

        {imgUrl ? (
          <img
            src={imgUrl}
            alt=""
            crossOrigin="anonymous"
            className="block w-full h-auto select-none"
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

  const isIosFrame = frame === 'ios_titanium' || frame === 'ios_light';

  const edge = screenshot?.edge_profile;
  const smartFitEnabled = ctxTheme?.smart_frame_fit ?? true;
  const smartActive = Boolean(
    screenshot && imgUrl && smartFitEnabled && !isLandscapeShot && !edge?.is_preframed
  );

  const requestedBarStyle = ctxTheme?.status_bar_style ?? 'auto';
  const resolvedBarStyle: 'ios' | 'android' | 'none' =
    requestedBarStyle === 'auto'
      ? isIosFrame
        ? 'ios'
        : 'android'
      : requestedBarStyle;

  const isPortraitRatio = screenshot ? screenshot.height / Math.max(1, screenshot.width) >= 1.65 : true;
  const detectedTopCrop = edge?.top_status_crop_pct ?? 0;
  const topCropAdj = ctxTheme?.top_crop_adjust_pct ?? 0;
  // On iOS mode, guarantee portrait Android captures hide their native OS status bar even before re-calibration
  const baseTopCrop =
    detectedTopCrop > 0.2
      ? detectedTopCrop
      : isIosFrame && isPortraitRatio && topCropAdj === 0
        ? 4.4
        : 0;

  const rawTopCrop = smartActive ? Math.max(0, Math.min(12, baseTopCrop + topCropAdj)) : 0;
  const botCrop = smartActive
    ? Math.max(0, Math.min(12, (edge?.bottom_nav_crop_pct ?? 0) + (ctxTheme?.bottom_crop_adjust_pct ?? 0)))
    : 0;
  const extraTopPad = smartActive ? Math.max(0, Math.min(8, ctxTheme?.extra_top_pad_pct ?? 0)) : 0;

  const iosNavAdapt = Boolean(
    smartActive && resolvedBarStyle === 'ios' && ctxTheme?.ios_navbar_adapt
  );
  const autoActionCrop =
    edge?.action_bar_crop_pct && edge.action_bar_crop_pct > 5.5
      ? edge.action_bar_crop_pct
      : 10.6;
  const iosNavCrop = iosNavAdapt
    ? Math.max(6, Math.min(18, slideCfg?.ios_nav_crop_pct ?? autoActionCrop))
    : 0;
  const iosNavTitle = (slideCfg?.ios_nav_title || edge?.action_bar_title || '').trim();
  const iosNavHasBack = slideCfg?.ios_nav_has_back ?? edge?.action_bar_has_back ?? false;

  const effectiveTopCrop = iosNavAdapt ? Math.max(rawTopCrop, iosNavCrop) : rawTopCrop;
  const visibleFraction = Math.max(0.70, (100 - effectiveTopCrop - botCrop) / 100);

  const topBgHex = edge?.top_bg_hex || '#0F172A';
  const bottomBgHex = edge?.bottom_bg_hex || topBgHex;
  const isTopDark = relativeLuminance(topBgHex) < 0.45;
  const topBarInk = isTopDark ? '#FFFFFF' : '#111110';
  const iosTintColor = isTopDark ? '#0A84FF' : '#007AFF';
  const bottomBarInk = relativeLuminance(bottomBgHex) < 0.45 ? 'rgba(255,255,255,0.88)' : 'rgba(17,17,16,0.78)';

  // Exact 1:1 Reference-Measured iPhone Pro Multi-Layer Bezel (outer 255:527, screen 237:511)
  if (isIosFrame) {
    const isLightTi = frame === 'ios_light';
    const outerLipColor = isLightTi ? '#A1A1AA' : '#141416';
    const chamferRingBg = isLightTi
      ? 'linear-gradient(135deg, #FFFFFF 0%, #D4D4DC 28%, #FFFFFF 55%, #C4C4CC 82%, #F4F4F6 100%)'
      : 'linear-gradient(135deg, #9A9AA3 0%, #48484F 26%, #A6A6B0 52%, #3D3D44 80%, #86868E 100%)';
    const buttonBg = isLightTi ? '#B4B4BC' : '#18181B';
    const buttonHighlight = isLightTi
      ? 'inset 1px 0 0 rgba(255,255,255,0.75)'
      : 'inset 1px 0 0 rgba(255,255,255,0.28)';

    // Measured Dynamic Island: width=30.80% of screen, height=8.44% of screen, top_gap=3.38% of screen
    const topSafeH = numPx(98 + extraTopPad * 10);

    return (
      <div
        className={`relative ${className}`}
        style={{
          width: `${width}px`,
          padding: px(3.5),
          borderRadius: px(122),
          backgroundColor: outerLipColor,
          boxShadow: shadowCss,
        }}
      >
        {/* Exact Left Side Buttons from Reference: Action (20.5%), Vol Up (28.5%), Vol Down (38.1%) */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `-${px(4.5)}`,
            top: '20.5%',
            width: px(4.5),
            height: '4.6%',
            borderRadius: '3px 0 0 3px',
            backgroundColor: buttonBg,
            boxShadow: buttonHighlight,
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `-${px(4.5)}`,
            top: '28.5%',
            width: px(4.5),
            height: '7.4%',
            borderRadius: '3px 0 0 3px',
            backgroundColor: buttonBg,
            boxShadow: buttonHighlight,
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `-${px(4.5)}`,
            top: '38.1%',
            width: px(4.5),
            height: '7.2%',
            borderRadius: '3px 0 0 3px',
            backgroundColor: buttonBg,
            boxShadow: buttonHighlight,
          }}
        />

        {/* Exact Right Side Power Button */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: `-${px(4.5)}`,
            top: '29.5%',
            width: px(4.5),
            height: '11.4%',
            borderRadius: '0 3px 3px 0',
            backgroundColor: buttonBg,
            boxShadow: isLightTi
              ? 'inset -1px 0 0 rgba(255,255,255,0.75)'
              : 'inset -1px 0 0 rgba(255,255,255,0.28)',
          }}
        />

        {/* Thin Metallic Chamfer Pinstripe Ring */}
        <div
          className="relative w-full"
          style={{
            padding: px(3),
            borderRadius: px(118.5),
            background: chamferRingBg,
          }}
        >
          {/* Pitch-Black Inner OLED Glass Bezel */}
          <div
            className="relative w-full"
            style={{
              padding: px(18.5),
              borderRadius: px(115.5),
              backgroundColor: '#040405',
            }}
          >
            {/* Concentric Inner Screen Cutout (Locked 237:511 Reference Proportion) */}
            <div
              className="relative w-full overflow-hidden flex flex-col"
              style={{
                aspectRatio: '237 / 511',
                borderRadius: px(97),
                backgroundColor: smartActive ? bottomBgHex : '#000000',
              }}
            >
              {/* iOS 18 Status Bar + Exact Proportioned Dynamic Island (30.8% × 8.44% of screen) */}
              {smartActive ? (
                <div
                  className="relative w-full shrink-0"
                  style={{
                    height: `${topSafeH}px`,
                    backgroundColor: topBgHex,
                    color: topBarInk,
                    fontFamily: IOS_FONT_STACK,
                    zIndex: 10,
                  }}
                >
                  {/* 9:41 + Status Icons aligned cleanly to Dynamic Island vertical center */}
                  {resolvedBarStyle !== 'none' && (
                    <div
                      className="w-full flex items-center justify-between"
                      style={{
                        position: 'absolute',
                        top: px(54),
                        left: 0,
                        right: 0,
                        transform: 'translateY(-50%)',
                        paddingLeft: px(64),
                        paddingRight: px(54),
                      }}
                    >
                      <span
                        style={{
                          fontSize: px(25),
                          fontWeight: 600,
                          letterSpacing: '-0.02em',
                          lineHeight: 1,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {resolvedBarStyle === 'ios' ? '9:41' : '9:30'}
                      </span>

                      <StatusIcons ink={topBarInk} sizePx={numPx(19)} iosStyle={resolvedBarStyle === 'ios'} />
                    </div>
                  )}

                  {/* Dynamic Island Pill */}
                  <span
                    aria-hidden="true"
                    className="flex items-center justify-end"
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: px(24),
                      transform: 'translateX(-50%)',
                      width: '30.8%',
                      height: px(60),
                      borderRadius: '999px',
                      backgroundColor: '#030304',
                      paddingRight: px(16),
                    }}
                  >
                    <span
                      style={{
                        width: px(22),
                        height: px(22),
                        borderRadius: '999px',
                        background: 'radial-gradient(circle at 38% 38%, #1E293B 0%, #0B0F1A 55%, #030304 100%)',
                        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
                      }}
                    />
                  </span>
                </div>
              ) : (
                <span
                  aria-hidden="true"
                  className="flex items-center justify-end"
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: px(24),
                    transform: 'translateX(-50%)',
                    width: '30.8%',
                    height: px(60),
                    borderRadius: '999px',
                    backgroundColor: '#030304',
                    paddingRight: px(16),
                    zIndex: 10,
                  }}
                >
                  <span
                    style={{
                      width: px(22),
                      height: px(22),
                      borderRadius: '999px',
                      background: 'radial-gradient(circle at 38% 38%, #1E293B 0%, #0B0F1A 55%, #030304 100%)',
                      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
                    }}
                  />
                </span>
              )}

              {/* Optional Apple iOS UINavigationBar replacing Material Action Bar */}
              {iosNavAdapt && (
                <div
                  className="relative w-full shrink-0 flex items-center justify-between"
                  style={{
                    height: px(66),
                    backgroundColor: topBgHex,
                    paddingLeft: px(26),
                    paddingRight: px(26),
                    borderBottom: `1px solid ${isTopDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)'}`,
                    fontFamily: IOS_FONT_STACK,
                    zIndex: 9,
                  }}
                >
                  <div className="w-20 flex items-center">
                    {iosNavHasBack && (
                      <span className="inline-flex items-center" style={{ color: iosTintColor }}>
                        <svg width={numPx(14)} height={numPx(24)} viewBox="0 0 14 24" fill="none" aria-hidden="true">
                          <path
                            d="M11.5 2.5L2.5 12L11.5 21.5"
                            stroke={iosTintColor}
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    )}
                  </div>
                  <span
                    className="truncate text-center flex-1"
                    style={{
                      color: topBarInk,
                      fontSize: px(27),
                      fontWeight: 600,
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {iosNavTitle || screenshot?.original_filename.replace(/\.[^.]+$/, '') || 'App'}
                  </span>
                  <div className="w-20" />
                </div>
              )}

              {/* Original App Screenshot UI (100% Pixel-Accurate; OS bar / Action Bar cropped cleanly) */}
              <div
                className="relative flex-1 min-h-0 w-full overflow-hidden"
                style={{ backgroundColor: bottomBgHex }}
              >
                {imgUrl && screenshot ? (
                  <img
                    src={imgUrl}
                    alt=""
                    crossOrigin="anonymous"
                    className="block w-full h-auto select-none"
                    style={{
                      transform:
                        smartActive && effectiveTopCrop > 0
                          ? `translateY(-${effectiveTopCrop}%)`
                          : undefined,
                    }}
                    draggable={false}
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white/40 text-2xl"
                    style={{ aspectRatio: computedAspect }}
                  >
                    No Screenshot
                  </div>
                )}
              </div>

              {/* Authentic iOS Home Indicator */}
              {smartActive && (
                <div
                  className="w-full shrink-0 flex items-center justify-center"
                  style={{
                    height: px(32),
                    backgroundColor: bottomBgHex,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: '35%',
                      height: px(7.5),
                      borderRadius: '999px',
                      backgroundColor: bottomBarInk,
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Standard Android / Editorial Clay Frames
  const bezelStyle = (() => {
    switch (frame) {
      case 'pixel_modern':
        return {
          padding: px(15),
          outerRadius: px(68),
          innerRadius: px(53),
          bg: '#1F2023',
          outerBorder: '2px solid #3F4147',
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

  const needsAndroidTopSafeHeader =
    smartActive && (bezelStyle.hasCameraDot || rawTopCrop > 0.2 || extraTopPad > 0.1);
  const androidHeaderHeightPx = numPx(48 + extraTopPad * 11);
  const needsAndroidBottomIndicator = smartActive && botCrop > 0.2;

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

      <div
        className="relative w-full overflow-hidden"
        style={{
          borderRadius: bezelStyle.innerRadius,
          backgroundColor: smartActive ? topBgHex : '#000000',
        }}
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
              backgroundColor: 'rgba(120,120,128,0.35)',
              zIndex: 10,
            }}
          />
        )}
        {bezelStyle.hasCameraDot && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: px(16),
              left: '50%',
              transform: 'translateX(-50%)',
              width: px(18),
              height: px(18),
              borderRadius: '999px',
              backgroundColor: '#09090B',
              border: '1px solid rgba(255,255,255,0.14)',
              zIndex: 10,
            }}
          />
        )}

        {needsAndroidTopSafeHeader && (
          <div
            className="relative w-full flex items-center justify-between"
            style={{
              height: `${androidHeaderHeightPx}px`,
              backgroundColor: topBgHex,
              paddingLeft: px(34),
              paddingRight: px(32),
              paddingTop: px(8),
              color: topBarInk,
              zIndex: 5,
            }}
          >
            {resolvedBarStyle !== 'none' ? (
              <>
                <span
                  style={{
                    fontSize: px(20),
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    lineHeight: 1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  9:30
                </span>
                <StatusIcons ink={topBarInk} sizePx={numPx(18)} iosStyle={false} />
              </>
            ) : null}
          </div>
        )}

        {imgUrl && screenshot ? (
          smartActive && (rawTopCrop > 0 || botCrop > 0) ? (
            <div
              className="relative w-full overflow-hidden"
              style={{
                aspectRatio: `${screenshot.width} / ${(screenshot.height * visibleFraction).toFixed(4)}`,
                backgroundColor: topBgHex,
              }}
            >
              <img
                src={imgUrl}
                alt=""
                crossOrigin="anonymous"
                className="block w-full h-auto select-none"
                style={{
                  transform: rawTopCrop > 0 ? `translateY(-${rawTopCrop}%)` : undefined,
                }}
                draggable={false}
              />
            </div>
          ) : (
            <img
              src={imgUrl}
              alt=""
              crossOrigin="anonymous"
              className="block w-full h-auto select-none"
              draggable={false}
            />
          )
        ) : (
          <div
            className="w-full flex items-center justify-center text-white/40 text-2xl"
            style={{ aspectRatio: computedAspect }}
          >
            No Screenshot
          </div>
        )}

        {needsAndroidBottomIndicator && (
          <div
            className="w-full flex items-center justify-center"
            style={{
              height: px(20),
              backgroundColor: bottomBgHex,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: px(156),
                height: px(6),
                borderRadius: '999px',
                backgroundColor: bottomBarInk,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function DeviceFrame(props: DeviceFrameProps) {
  const slideCfg = useContext(SlideConfigContext);
  const interaction = useContext(CanvasInteractionContext);
  const elementId = props.interactiveElementId ?? 'device';

  if (!interaction?.inSlideCanvas || !slideCfg) {
    return <DeviceFrameBody {...props} />;
  }

  const isSecondary = elementId === 'secondary_device';
  const offsetX = isSecondary ? (slideCfg.secondary_offset_x ?? 0) : (slideCfg.device_offset_x ?? 0);
  const offsetY = isSecondary ? (slideCfg.secondary_offset_y ?? 0) : (slideCfg.device_offset_y ?? 0);
  const scale = isSecondary ? (slideCfg.secondary_scale ?? 1) : (slideCfg.device_scale ?? 1);
  const rotation = isSecondary ? 0 : (slideCfg.device_rotation ?? 0);

  return (
    <CanvasTransformBox
      elementId={elementId}
      label={isSecondary ? 'Device 2' : 'Device'}
      offsetX={offsetX}
      offsetY={offsetY}
      scale={scale}
      rotation={rotation}
      minScale={0.35}
      maxScale={2.4}
      allowResize
      allowRotate={!isSecondary}
      onChange={(next, phase) => {
        interaction.onPatchConfig?.(
          (cfg) =>
            isSecondary
              ? {
                  ...cfg,
                  secondary_offset_x: next.offsetX,
                  secondary_offset_y: next.offsetY,
                  secondary_scale: next.scale,
                }
              : {
                  ...cfg,
                  device_offset_x: next.offsetX,
                  device_offset_y: next.offsetY,
                  device_scale: next.scale,
                  device_rotation: next.rotation,
                },
          { pushHistory: phase === 'start', persist: phase === 'end' }
        );
      }}
      onReset={() => {
        interaction.onPatchConfig?.(
          (cfg) =>
            isSecondary
              ? { ...cfg, secondary_offset_x: 0, secondary_offset_y: 0, secondary_scale: 1 }
              : { ...cfg, device_offset_x: 0, device_offset_y: 0, device_scale: 1, device_rotation: 0 },
          { pushHistory: true, persist: true }
        );
      }}
    >
      <DeviceFrameBody {...props} />
    </CanvasTransformBox>
  );
}
