import { Download, ShieldCheck, Star } from 'lucide-react';
import { useState } from 'react';
import { CanvasSlide } from '../../canvas/CanvasSlide';
import { FeatureGraphicCanvas } from '../../canvas/FeatureGraphicCanvas';
import { CANVAS_PRESETS, type Deck, type GeneratedAsset, type Screenshot } from '../../types/studio';

interface PlayStorePreviewProps {
  deck: Deck;
  appName: string;
  screenshots: Screenshot[];
  generatedAssets: GeneratedAsset[];
}

export function PlayStorePreview({
  deck,
  appName,
  screenshots,
  generatedAssets,
}: PlayStorePreviewProps) {
  const [showBanner, setShowBanner] = useState(deck.feature_graphic.enabled);
  const dims = CANVAS_PRESETS[deck.canvas_preset] ?? CANVAS_PRESETS.phone_1080x1920;
  const slideHeight = 320;
  const scale = slideHeight / dims.height;
  const slideWidth = Math.round(dims.width * scale);
  const bannerWidth = 340;
  const bannerScale = bannerWidth / 1024;
  const bannerHeight = Math.round(500 * bannerScale);

  return (
    <div className="w-full h-full overflow-y-auto p-6 flex flex-col items-center gap-4">
      <div className="flex items-center gap-3">
        <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
          Google Play Store Mobile Listing Simulation
        </span>
        <label className="flex items-center gap-1.5 text-[12px] cursor-pointer">
          <input
            type="checkbox"
            checked={showBanner}
            onChange={(e) => setShowBanner(e.target.checked)}
            className="accent-[#0D9488]"
          />
          Show Feature Graphic
        </label>
      </div>

      {/* Simulated Android Phone Viewport */}
      <div
        className="w-[388px] rounded-[34px] border-[6px] overflow-hidden shadow-xl"
        style={{
          backgroundColor: '#FFFFFF',
          borderColor: '#1E1E1D',
          color: '#1F1F1F',
        }}
      >
        {/* Status bar */}
        <div className="px-5 py-2 flex items-center justify-between text-[11px] font-mono-tech text-[#5F6368]">
          <span>9:41</span>
          <span>5G · 98%</span>
        </div>

        {/* Optional Feature Graphic Banner */}
        {showBanner && (
          <div className="px-4 pt-1 pb-2 flex justify-center">
            <div
              className="rounded-[12px] overflow-hidden border border-black/10"
              style={{ width: `${bannerWidth}px`, height: `${bannerHeight}px` }}
            >
              <div
                style={{
                  width: '1024px',
                  height: '500px',
                  transform: `scale(${bannerScale})`,
                  transformOrigin: 'top left',
                  pointerEvents: 'none',
                }}
              >
                <FeatureGraphicCanvas
                  config={deck.feature_graphic}
                  appName={appName}
                  theme={deck.theme}
                  screenshots={screenshots}
                  generatedAssets={generatedAssets}
                />
              </div>
            </div>
          </div>
        )}

        {/* App Header */}
        <div className="px-5 pt-3 pb-4 flex items-center gap-3.5">
          <div
            className="w-16 h-16 rounded-[16px] flex items-center justify-center text-white font-bold text-[22px] shrink-0"
            style={{ backgroundColor: deck.theme.bg_primary }}
          >
            {appName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="text-[18px] font-semibold text-[#1F1F1F] truncate">{appName}</h3>
            <p className="text-[12px] font-medium text-[#01875F]">PlayDeck Studio Publisher</p>
            <p className="text-[11px] text-[#5F6368]">Contains no ads</p>
          </div>
        </div>

        {/* Rating Strip */}
        <div className="px-5 pb-4 grid grid-cols-3 divide-x divide-[#E3E3E3] text-center">
          <div>
            <div className="text-[13px] font-semibold flex items-center justify-center gap-0.5">
              4.9 <Star size={11} fill="#1F1F1F" />
            </div>
            <div className="text-[10px] text-[#5F6368]">12K reviews</div>
          </div>
          <div>
            <div className="text-[13px] font-semibold flex items-center justify-center gap-1">
              <Download size={12} /> 24 MB
            </div>
            <div className="text-[10px] text-[#5F6368]">Size</div>
          </div>
          <div>
            <div className="text-[13px] font-semibold">100K+</div>
            <div className="text-[10px] text-[#5F6368]">Downloads</div>
          </div>
        </div>

        {/* Install Pill */}
        <div className="px-5 pb-5">
          <div className="h-9 rounded-full bg-[#01875F] text-white text-[13px] font-medium flex items-center justify-center">
            Install
          </div>
        </div>

        {/* Swipeable Screenshot Carousel */}
        <div className="px-5 pb-4 overflow-x-auto flex gap-2.5">
          {deck.slides.map((slide) => (
            <div
              key={slide.id}
              className="shrink-0 rounded-[10px] overflow-hidden border border-black/10"
              style={{ width: `${slideWidth}px`, height: `${slideHeight}px` }}
            >
              <div
                style={{
                  width: `${dims.width}px`,
                  height: `${dims.height}px`,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                  pointerEvents: 'none',
                }}
              >
                <CanvasSlide
                  slide={slide}
                  deckTheme={deck.theme}
                  canvasPreset={deck.canvas_preset}
                  screenshots={screenshots}
                  generatedAssets={generatedAssets}
                />
              </div>
            </div>
          ))}
        </div>

        {/* About this app */}
        <div className="px-5 pb-6 space-y-2 border-t border-[#EEEEEE] pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-[14px] font-semibold">About this app</h4>
            <ShieldCheck size={15} className="text-[#01875F]" />
          </div>
          <p className="text-[12px] text-[#444746] leading-relaxed">
            {deck.aso_copy.short_description || 'No short description set yet.'}
          </p>
          {deck.aso_copy.highlights.length > 0 && (
            <ul className="pl-4 list-disc space-y-1 text-[11px] text-[#5F6368]">
              {deck.aso_copy.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
