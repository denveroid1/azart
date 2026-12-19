// Shared dimensions readout: "↔ 30 ↕ 30 ↗ 2 см" with CSS hover tooltips above every arrow.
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
  const dimTitle = (key: DimKey) =>
    key === 'width' ? t.width : key === 'height' ? t.height : t.depth;

  return (
    <span className={className ? `dimsLine ${className}` : 'dimsLine'}>
      {parts.map((p) => (
        <span key={p.key} className="dimPart">
          <span className="dimGlyph" data-tip={dimTitle(p.key)}>
            {p.glyph}
          </span>{' '}
          {formatDimValue(p.value)}
        </span>
      ))}
      <span className="dimUnit">{t.unitCm}</span>
    </span>
  );
}
