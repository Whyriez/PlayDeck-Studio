import type { DeviceFrame, Screenshot } from '../../types/studio';

export interface PortraitLayoutMetrics {
  padTop: number;
  padBottom: number;
  padX: number;
  headlinePx: number;
  subheadlinePx: number;
  deviceTop: number;
  deviceWidthScale: number;
  scrimHeight: number;
  heroBottomDeviceTop: number;
  splitHeaderHeight: number;
  splitCardPaddingX: number;
  splitCardPaddingTop: number;
  floatingTargetHeight: number;
  ribbonTop: number;
  ribbonHeight: number;
  zoomTopOffset: number;
  zoomBottomOffset: number;
}

export interface LandscapeLayoutMetrics {
  padX: number;
  padEdge: number;
  gapPx: number;
  headlinePx: number;
  subheadlinePx: number;
  copyMaxWidth: number;
}

export function getPortraitLayoutMetrics(canvasHeight: number): PortraitLayoutMetrics {
  const hScale = Math.min(1, canvasHeight / 1920);
  const compactT = Math.max(0, Math.min(1, (1920 - canvasHeight) / 840));

  return {
    padTop: Math.round(110 - 52 * compactT),
    padBottom: Math.round(110 - 56 * compactT),
    padX: Math.round(84 - 16 * compactT),
    headlinePx: Math.round(78 - 22 * compactT),
    subheadlinePx: Math.round(33 - 7 * compactT),
    deviceTop: Math.round(590 * Math.pow(hScale, 1.05)),
    deviceWidthScale: Math.max(0.58, Math.pow(hScale, 0.78)),
    scrimHeight: Math.round(760 * Math.max(0.56, hScale)),
    heroBottomDeviceTop: Math.round(-70 * Math.max(0.5, hScale)),
    splitHeaderHeight: Math.round(540 * Math.max(0.58, Math.pow(hScale, 0.9))),
    splitCardPaddingX: Math.round(64 - 16 * compactT),
    splitCardPaddingTop: Math.round(64 * Math.max(0.55, hScale)),
    floatingTargetHeight: Math.round(1240 * Math.max(0.52, Math.pow(hScale, 1.04))),
    ribbonTop: Math.round(940 * hScale),
    ribbonHeight: Math.round(380 * Math.max(0.62, hScale)),
    zoomTopOffset: Math.round(560 * Math.pow(hScale, 1.05)),
    zoomBottomOffset: Math.round(-420 * Math.max(0.42, hScale)),
  };
}

export function getLandscapeLayoutMetrics(
  canvasWidth: number,
  canvasHeight: number
): LandscapeLayoutMetrics {
  const wScale = Math.min(1, canvasWidth / 1920);
  const hScale = Math.min(1, canvasHeight / 1200);
  return {
    padX: Math.round(96 * Math.max(0.68, wScale)),
    padEdge: Math.round(64 * Math.max(0.75, Math.min(wScale, hScale))),
    gapPx: Math.round(64 * Math.max(0.62, wScale)),
    headlinePx: Math.round(74 * Math.max(0.76, wScale)),
    subheadlinePx: Math.round(32 * Math.max(0.8, wScale)),
    copyMaxWidth: Math.round(canvasWidth * 0.41),
  };
}

export function isLandscapeScreenshot(screenshot: Screenshot | null | undefined): boolean {
  return Boolean(
    screenshot &&
      screenshot.width > 0 &&
      screenshot.height > 0 &&
      screenshot.width > screenshot.height * 1.15
  );
}

export function computePortraitWebWidth(
  canvasWidth: number,
  widthFraction: number,
  deviceScale: number
): number {
  return Math.round(canvasWidth * widthFraction * deviceScale);
}

export function resolveDeviceAspectRatio(
  frame: DeviceFrame,
  screenshot: Screenshot | null | undefined
): number {
  if (isLandscapeScreenshot(screenshot)) {
    return screenshot!.width / screenshot!.height;
  }
  if (frame === 'ios_titanium' || frame === 'ios_light') {
    return 255 / 527;
  }
  if (screenshot && screenshot.width > 0 && screenshot.height > 0) {
    return screenshot.width / screenshot.height;
  }
  return 9 / 19.5;
}

export function computeLandscapeDeviceWidth(opts: {
  canvasWidth: number;
  frame: DeviceFrame;
  screenshot: Screenshot | null | undefined;
  heightBudget: number;
  maxWidthFraction?: number;
  deviceScale: number;
}): number {
  const aspect = resolveDeviceAspectRatio(opts.frame, opts.screenshot);
  const baseMax = opts.maxWidthFraction ?? 0.5;
  const effectiveMaxFraction = isLandscapeScreenshot(opts.screenshot)
    ? Math.min(0.6, baseMax + 0.08)
    : baseMax;
  const maxWidthPx = Math.round(opts.canvasWidth * effectiveMaxFraction);
  const widthFromHeight = Math.round(opts.heightBudget * aspect);
  const baseWidth = Math.max(300, Math.min(maxWidthPx, widthFromHeight));
  return Math.round(baseWidth * opts.deviceScale);
}
