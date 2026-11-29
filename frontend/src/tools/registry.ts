export interface StudioToolMeta {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  specBadge: string;
  status: 'ready' | 'planned';
}

export const STUDIO_TOOLS: StudioToolMeta[] = [
  {
    id: 'icon-512',
    name: 'App Icon & Logo 512×512',
    shortName: 'Logo 512×512',
    tagline:
      'Convert SVG, PNG, JPG, or WebP logos into Google Play Console compliant 512×512 32-bit PNG icons and Android mipmap packs.',
    specBadge: '512×512 · PNG32 · ≤1024 KB',
    status: 'ready',
  },
  {
    id: 'feature-cropper',
    name: 'Feature Graphic 1024×500',
    shortName: 'Banner 1024×500',
    tagline: 'Quick-crop and frame hero banners to exact 1024×500 Play Store specifications.',
    specBadge: '1024×500',
    status: 'planned',
  },
  {
    id: 'adaptive-preview',
    name: 'Adaptive Icon Mask Tester',
    shortName: 'Adaptive Mask',
    tagline: 'Preview foreground & monochrome layers across Pixel, Samsung squircle, and OEM launcher shapes.',
    specBadge: '108dp',
    status: 'planned',
  },
];

export function getStudioToolById(toolId?: string): StudioToolMeta {
  return STUDIO_TOOLS.find((t) => t.id === toolId && t.status === 'ready') ?? STUDIO_TOOLS[0]!;
}
