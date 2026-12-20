import { CATS, catName, workTitle } from '@/shared/i18n/i18n.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work } from '@/shared/core/types.ts';

// Top block of the left studio column: full uncropped preview (object-fit: contain)
// with a quiet caption. When there is no photo yet, PhotosSection renders a unified dropzone.
interface Props {
  t: Texts;
  lang: Lang;
  editing: Work | null;
  previewSrc: string;
  category: Work['category'];
  titleHint: string;
}

export default function PreviewColumn({
  t,
  lang,
  editing,
  previewSrc,
  category,
  titleHint,
}: Props) {
  if (!previewSrc) return null;
  const captionTitle = titleHint.trim() || (editing ? workTitle(editing, lang) : '');
  const categoryLabel = catName(CATS.find((c) => c.id === category) || CATS[0], lang);
  return (
    <div className="workFormPreviewWrap">
      <div className="workFormPreviewBox">
        <img alt={captionTitle || t.photo} src={previewSrc} />
      </div>
      <span className="workFormPreviewCap">
        {captionTitle ? `${captionTitle} · ${categoryLabel}` : categoryLabel}
      </span>
    </div>
  );
}
