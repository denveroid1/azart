// Builds the compact single-line metadata caption shown under titles on the home page:
// "style · tags · dimensions" — including only populated values.
import type { Lang, Work, WorkAttribute } from '@/shared/core/types.ts';
import { formatDimsText } from '@/features/gallery/dims.ts';

function labelFor(
  entries: WorkAttribute[],
  kind: 'style' | 'tag',
  key: string,
  lang: Lang,
): string | null {
  const entry = entries.find((x) => x.kind === kind && x.key === key);
  if (!entry) return null;
  const label = (lang === 'ru' ? entry.label_ru : entry.label_en).trim();
  return label || null;
}

export function formatWorkAttrLine(
  work: Pick<Work, 'style_key' | 'tag_keys'>,
  entries: WorkAttribute[],
  lang: Lang,
): string {
  const parts: string[] = [];

  if (work.style_key) {
    const styleLabel = labelFor(entries, 'style', work.style_key, lang);
    if (styleLabel) parts.push(styleLabel);
  }

  const tagLabels: string[] = [];
  for (const key of work.tag_keys ?? []) {
    const tagLabel = labelFor(entries, 'tag', key, lang);
    if (tagLabel) tagLabels.push(tagLabel);
  }
  if (tagLabels.length > 0) parts.push(tagLabels.join(', '));

  return parts.join(' · ');
}

export function formatWorkMetaLine(
  work: Pick<Work, 'style_key' | 'tag_keys' | 'width_cm' | 'height_cm' | 'depth_cm'>,
  entries: WorkAttribute[],
  lang: Lang,
  unit: string,
): string {
  const parts: string[] = [];
  const attrs = formatWorkAttrLine(work, entries, lang);
  if (attrs) parts.push(attrs);
  const dimsText = formatDimsText(work, unit);
  if (dimsText) parts.push(dimsText);
  return parts.join(' · ');
}
