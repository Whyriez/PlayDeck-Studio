import { createElement, type ComponentType } from 'react';
import type { LayoutVariant } from '../../types/studio';
import { AngledSlideLayout } from './AngledSlide';
import { DualOverlapLayout } from './DualOverlap';
import { FloatingFullLayout } from './FloatingFull';
import { HeroBottomTextLayout } from './HeroBottomText';
import { HeroCenterLayout } from './HeroCenter';
import { PanoramicBridgeLayout } from './PanoramicBridge';
import { SplitCardEditorialLayout } from './SplitCardEditorial';
import { ZoomCalloutLayout } from './ZoomCallout';
import type { SlideLayoutRenderProps } from './types';

export const LAYOUT_META: Array<{ id: LayoutVariant; label: string; short: string }> = [
  { id: 'hero_center', label: 'Hero Center', short: 'Center' },
  { id: 'hero_bottom_text', label: 'Bottom Copy', short: 'Bottom' },
  { id: 'angled_right', label: 'Angled Right', short: 'Angle R' },
  { id: 'angled_left', label: 'Angled Left', short: 'Angle L' },
  { id: 'floating_full', label: 'Floating Full', short: 'Float' },
  { id: 'top_zoom_callout', label: 'Top Zoom', short: 'Zoom Top' },
  { id: 'bottom_zoom_callout', label: 'Bottom Zoom', short: 'Zoom Btm' },
  { id: 'dual_overlap', label: 'Dual Overlap', short: 'Dual' },
  { id: 'split_card_editorial', label: 'Split Bento', short: 'Bento' },
  { id: 'panoramic_bridge', label: 'Panoramic Flow', short: 'Panorama' },
];

export const SLIDE_LAYOUTS: Record<LayoutVariant, ComponentType<SlideLayoutRenderProps>> = {
  hero_center: HeroCenterLayout,
  hero_bottom_text: HeroBottomTextLayout,
  angled_right: (props) => createElement(AngledSlideLayout, { ...props, direction: 'right' }),
  angled_left: (props) => createElement(AngledSlideLayout, { ...props, direction: 'left' }),
  floating_full: FloatingFullLayout,
  top_zoom_callout: (props) => createElement(ZoomCalloutLayout, { ...props, focusZone: 'top' }),
  bottom_zoom_callout: (props) => createElement(ZoomCalloutLayout, { ...props, focusZone: 'bottom' }),
  dual_overlap: DualOverlapLayout,
  split_card_editorial: SplitCardEditorialLayout,
  panoramic_bridge: PanoramicBridgeLayout,
};
