import { CATS, catName, workTitle } from '@/shared/i18n/i18n.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work } from '@/shared/core/types.ts';

// Left column of the work form: a sticky preview of the whole image (contain) with a caption in
// edit mode, or a "No photo selected" placeholder. previewSrc is '' when there is no photo.
interface Props {
  t: Texts;
  lang: Lang;
  editing: Work | null;
  previewSrc: string;
}

export default function PreviewColumn({ t, lang, editing, previewSrc }: Props) {
  return (
    <aside className="workFormPreviewCol">
      <div
        className={previewSrc ? 'workFormPreviewBox' : 'workFormPreviewBox workFormPreviewEmpty'}
      >
        {previewSrc ? (
          <img alt={editing ? workTitle(editing, lang) : t.photo} src={previewSrc} />
        ) : (
          <>
            <span className="workFormPreviewIcon" aria-hidden="true">
              🖼️
            </span>
            <span>{t.photoNotChosen}</span>
            <small>{t.photoChosenHint}</small>
          </>
        )}
      </div>
      {editing && (
        <span className="workFormPreviewCap">
          {workTitle(editing, lang)} ·{' '}
          {catName(CATS.find((c) => c.id === editing.category) || CATS[0], lang)}
        </span>
      )}
    </aside>
  );
}
