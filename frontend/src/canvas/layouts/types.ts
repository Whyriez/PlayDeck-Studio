import type { GeneratedAsset, Screenshot, DeckTheme, Slide } from '../../types/studio';

export interface SlideLayoutRenderProps {
  slide: Slide;
  theme: DeckTheme;
  primaryScreenshot: Screenshot | null | undefined;
  secondaryScreenshot: Screenshot | null | undefined;
  bgAsset?: GeneratedAsset | null;
  canvasWidth: number;
  canvasHeight: number;
  isLandscape: boolean;
  interactive?: boolean;
  onEditField?: (field: 'badge_text' | 'headline' | 'subheadline', value: string) => void;
}
