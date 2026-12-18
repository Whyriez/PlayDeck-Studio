import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { domToPng } from 'modern-screenshot';
import type { Deck, ProjectDetail } from '../types/studio';

function exportNodeFilter(node: Node): boolean {
  if (node instanceof HTMLElement && node.dataset.exportIgnore === 'true') {
    return false;
  }
  return true;
}

const PILL_BOX_SIZE_PROPS = [
  'width',
  'height',
  'inline-size',
  'block-size',
  'min-width',
  'min-inline-size',
  'max-width',
  'max-inline-size',
];

function applyNoWrapToPillElement(el: HTMLElement): void {
  for (const prop of PILL_BOX_SIZE_PROPS) {
    el.style.removeProperty(prop);
  }
  el.style.setProperty('width', 'max-content', 'important');
  el.style.setProperty('inline-size', 'max-content', 'important');
  el.style.setProperty('height', 'auto', 'important');
  el.style.setProperty('block-size', 'auto', 'important');
  el.style.setProperty('white-space', 'nowrap', 'important');
  el.style.setProperty('text-wrap', 'nowrap', 'important');
  el.style.setProperty('text-wrap-mode', 'nowrap', 'important');

  // Also clear frozen sizes on any absolute CanvasTransformBox parent wrapping a chip pill
  const parent = el.parentElement;
  if (parent && parent.style.position === 'absolute') {
    for (const prop of PILL_BOX_SIZE_PROPS) {
      parent.style.removeProperty(prop);
    }
    parent.style.setProperty('width', 'max-content', 'important');
    parent.style.setProperty('inline-size', 'max-content', 'important');
    parent.style.setProperty('height', 'auto', 'important');
    parent.style.setProperty('block-size', 'auto', 'important');
  }

  // Unfreeze text child spans (skip dot/icon boxes with aria-hidden or explicit square icons)
  for (const child of Array.from(el.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.getAttribute('aria-hidden') === 'true' || child.querySelector('svg')) continue;
    for (const prop of PILL_BOX_SIZE_PROPS) {
      child.style.removeProperty(prop);
    }
    child.style.setProperty('width', 'auto', 'important');
    child.style.setProperty('inline-size', 'auto', 'important');
    child.style.setProperty('height', 'auto', 'important');
    child.style.setProperty('block-size', 'auto', 'important');
    child.style.setProperty('white-space', 'nowrap', 'important');
    child.style.setProperty('flex-shrink', '0', 'important');
  }

  // Prevent SVG <foreignObject> from ever breaking multi-word pill copy at spaces
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let textNode: Node | null;
  while ((textNode = walker.nextNode())) {
    if (textNode.nodeValue && /[ \t]/.test(textNode.nodeValue)) {
      textNode.nodeValue = textNode.nodeValue.replace(/[ \t]+/g, '\u00A0');
    }
  }
}

function applyUnfrozenTextMetrics(el: HTMLElement): void {
  for (const prop of ['width', 'height', 'inline-size', 'block-size']) {
    el.style.removeProperty(prop);
  }
  el.style.setProperty('width', '100%', 'important');
  el.style.setProperty('inline-size', '100%', 'important');
  el.style.setProperty('height', 'auto', 'important');
  el.style.setProperty('block-size', 'auto', 'important');

  for (const child of Array.from(el.children)) {
    if (!(child instanceof HTMLElement)) continue;
    for (const prop of ['width', 'height', 'inline-size', 'block-size']) {
      child.style.removeProperty(prop);
    }
  }
}

function fixClonedPillMetrics(cloned: Node): void {
  if (!(cloned instanceof HTMLElement)) return;
  if (cloned.dataset.exportPill === 'true') {
    applyNoWrapToPillElement(cloned);
  }
  if (cloned.dataset.exportText === 'true') {
    applyUnfrozenTextMetrics(cloned);
  }
}

function fixAllClonedPills(cloned: Node): void {
  if (!(cloned instanceof HTMLElement)) return;
  if (cloned.dataset.exportPill === 'true') {
    applyNoWrapToPillElement(cloned);
  }
  if (cloned.dataset.exportText === 'true') {
    applyUnfrozenTextMetrics(cloned);
  }
  cloned.querySelectorAll<HTMLElement>('[data-export-pill="true"]').forEach(applyNoWrapToPillElement);
  cloned.querySelectorAll<HTMLElement>('[data-export-text="true"]').forEach(applyUnfrozenTextMetrics);
}

async function waitForRenderReady(element: HTMLElement): Promise<void> {
  // 1. Wait for all Google Fonts to finish loading
  await document.fonts.ready;

  // 2. Wait for every <img> inside the offscreen render stage to fully load & decode
  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );

  // 3. Give browser 2 animation frames to finalize layout paint
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
}

export async function renderElementToExactPng(
  element: HTMLElement,
  width: number,
  height: number
): Promise<Blob> {
  await waitForRenderReady(element);

  // Rasterize at exact 1:1 logical pixel dimensions
  const dataUrl = await domToPng(element, {
    width,
    height,
    scale: 1,
    features: { removeControlCharacter: true },
    filter: exportNodeFilter,
    onCloneEachNode: fixClonedPillMetrics,
    onCloneNode: fixAllClonedPills,
  });

  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function renderElementToTransparentPng(element: HTMLElement): Promise<Blob> {
  await waitForRenderReady(element);

  const width = Math.max(1, Math.ceil(element.offsetWidth));
  const height = Math.max(1, Math.ceil(element.offsetHeight));

  const dataUrl = await domToPng(element, {
    width,
    height,
    scale: 1,
    backgroundColor: null,
    features: { removeControlCharacter: true },
    filter: exportNodeFilter,
    onCloneEachNode: fixClonedPillMetrics,
    onCloneNode: fixAllClonedPills,
  });

  const res = await fetch(dataUrl);
  return await res.blob();
}

export function buildStoreListingMarkdown(project: ProjectDetail, deck: Deck): string {
  const shortDesc = deck.aso_copy.short_description || '';
  const highlights = deck.aso_copy.highlights || [];

  const lines: string[] = [
    `# ${project.name} — Google Play Store Listing Copy (${deck.language.toUpperCase()})`,
    '',
    '## Short Description (Max 80 chars)',
    `> ${shortDesc}`,
    `_Length: ${shortDesc.length} / 80 characters_`,
    '',
  ];

  if (highlights.length > 0) {
    lines.push('## Key Highlights');
    for (const h of highlights) {
      lines.push(`- ${h}`);
    }
    lines.push('');
  }

  if (deck.feature_graphic.enabled) {
    lines.push('## Feature Graphic (1024×500)');
    lines.push(`- **Headline:** ${deck.feature_graphic.headline}`);
    lines.push(`- **Tagline:** ${deck.feature_graphic.tagline}`);
    lines.push('');
  }

  lines.push('## Screenshot Slides');
  lines.push('| # | Layout | Badge | Headline | Subheadline |');
  lines.push('| :--- | :--- | :--- | :--- | :--- |');
  deck.slides.forEach((s, idx) => {
    lines.push(
      `| ${String(idx + 1).padStart(2, '0')} | \`${s.layout_variant}\` | ${s.badge_text} | ${s.headline} | ${s.subheadline} |`
    );
  });
  lines.push('');
  return lines.join('\n');
}

export async function saveZipArchive(zip: JSZip, filename: string): Promise<void> {
  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, filename);
}

export function downloadPngBlob(blob: Blob, filename: string): void {
  saveAs(blob, filename);
}
