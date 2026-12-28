// Shared dimensions readout: "60 × 40 × 2 см" with an axis hint in title/aria-label.
import { dimensionParts, formatDimValue, type DimKey } from '@/features/gallery/dims.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';

type DimsLineProps = {
  work: { width_cm?: number | null; height_cm?: number | null; depth_cm?: number | null };
  t: Pick<Texts, 'width' | 'height' | 'depth' | 'unitCm'>;
  className?: string;
};

export default function DimsLine({ work, t, className }: DimsLineProps) {
  const parts = dimensionParts(work);
  if (parts.length === 0) return null;
  const dimLabel = (key: DimKey) =>
    key === 'width' ? t.width : key === 'height' ? t.height : t.depth;
  const axisHint = parts.map((p) => dimLabel(p.key)).join(' × ');
  const valueText = parts.map((p) => formatDimValue(p.value)).join(' × ');
  return (
    <span
      className={className ? `dimsLine ${className}` : 'dimsLine'}
      title={axisHint}
      aria-label={`${axisHint}: ${valueText} ${t.unitCm}`}
    >
      <span className="dimsValue">{valueText}</span> <span className="dimUnit">{t.unitCm}</span>
    </span>
  );
}
