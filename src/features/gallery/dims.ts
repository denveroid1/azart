// Work dimensions — width, height, and depth (cm), three numeric fields in the admin panel.
// One compact line, e.g. "↔ 60 ↕ 40 ↗ 4 cm": each arrow has its own <span title=...>,
// with tooltip text from i18n (Width/Height/Depth). Depth is optional:
// without it, the line is "↔ 60 ↕ 40 cm". There is no diameter field; stones also use W H D.
export type DimKey = 'width' | 'height' | 'depth';
export interface DimPart {
  key: DimKey;
  glyph: string;
  value: number;
}
const GLYPHS: Record<DimKey, string> = { width: '\u2194', height: '\u2195', depth: '\u2197' };
// 60.0 -> '60', 60.25 -> '60.3': strip trailing .0 and floating-point noise.
export function formatDimValue(n: number): string {
  const r = Math.round(n * 10) / 10;
  return String(r);
}
export function dimensionParts(w: {
  width_cm?: number | null;
  height_cm?: number | null;
  depth_cm?: number | null;
}): DimPart[] {
  const out: DimPart[] = [];
  const pairs: Array<[DimKey, number | null | undefined]> = [
    ['width', w.width_cm],
    ['height', w.height_cm],
    ['depth', w.depth_cm],
  ];
  for (const [key, v] of pairs) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0)
      out.push({ key, glyph: GLYPHS[key], value: v });
  }
  return out;
}

export function formatDimsText(
  w: { width_cm?: number | null; height_cm?: number | null; depth_cm?: number | null },
  unit: string,
): string {
  const parts = dimensionParts(w);
  if (parts.length === 0) return '';
  return parts.map((d) => d.glyph + ' ' + formatDimValue(d.value)).join(' ') + ' ' + unit;
}
