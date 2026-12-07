// Размеры работы — ширина, высота, глубина (см), три числовых поля в админке.
// Одна компактная строка «↔ 60 × ↕ 40 × ↗ 4 см»: каждая стрелка — свой <span title=...>,
// подсказка берётся из i18n (Ширина/Высота/Глубина). Глубина необязательна:
// без неё строка «↔ 60 × ↕ 40 см». Диаметра нет — у камней тоже Ш × В × Г.
export type DimKey = 'width' | 'height' | 'depth';
export interface DimPart { key: DimKey; glyph: string; value: number; }
const GLYPHS: Record<DimKey, string> = { width: '\u2194', height: '\u2195', depth: '\u2197' };
// 60.0 -> '60', 60.25 -> '60.3': без хвостов .0 и без шума float.
export function formatDimValue(n: number): string {
  const r = Math.round(n * 10) / 10;
  return String(r);
}
export function dimensionParts(w: { width_cm?: number | null; height_cm?: number | null; depth_cm?: number | null }): DimPart[] {
  const out: DimPart[] = [];
  const pairs: Array<[DimKey, number | null | undefined]> = [['width', w.width_cm], ['height', w.height_cm], ['depth', w.depth_cm]];
  for (const [key, v] of pairs) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out.push({ key, glyph: GLYPHS[key], value: v });
  }
  return out;
}
