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

function fixClonedPillMetrics(cloned: Node): void {
  if (cloned instanceof HTMLElement && cloned.dataset.exportPill === 'true') {
    cloned.style.width = 'auto';
    cloned.style.height = 'auto';
    cloned.style.minWidth = 'max-content';
    cloned.style.whiteSpace = 'nowrap';
  }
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
