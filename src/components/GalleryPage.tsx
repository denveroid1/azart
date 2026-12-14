// Category page: work grid or empty state.
// Extracted from App.tsx (12.8).
import { CATS, catName, workTitle, workDesc, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoPalette } from '@/shared/ui/icons.tsx';

type GalleryPageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  page: PageId;
  filtered: Work[];
  onGoTo: (p: PageId) => void;
  onOpenWork: (w: Work) => void;
};

export default function GalleryPage({
  t,
  lang,
  page,
  filtered,
  onGoTo,
  onOpenWork,
}: GalleryPageProps) {
  return (
    <>
      <section className="catPage">
        <div className="catHead">
          <h1 className="catTitle">{catName(CATS.find((c) => c.id === page) ?? CATS[0], lang)}</h1>
          <div className="catRule"></div>
          <p className="catSub">{t.worksCount(filtered.length)}</p>
        </div>
        {filtered.length > 0 && (
          <main className="grid gridCats">
            {sortedByOrder(filtered).map((w) => (
              <article
                key={w.id}
                className="card"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenWork(w);
                  }
                }}
                onClick={() => onOpenWork(w)}
              >
                <div className="cardMedia">
                  {w.thumb_url || w.image_url ? (
                    <LoadImg alt={workTitle(w, lang)} src={w.thumb_url || w.image_url} />
                  ) : (
                    <div className="noimg">{workTitle(w, lang)}</div>
                  )}
                  <span className="cardArrow" aria-hidden="true">
                    ↗
                  </span>
                </div>
                <div className="cardBody">
                  <h3>{workTitle(w, lang)}</h3>
                  {workDesc(w, lang) && <p>{workDesc(w, lang)}</p>}
                  <div className="cardPrice">
                    {w.price ? (
                      <span>{w.price}</span>
                    ) : w.status === 'sold' ? (
                      <span className="cardStatusBottom sold">{t.sold}</span>
                    ) : (
                      <span>{t.priceRequest}</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </main>
        )}

        {filtered.length === 0 && (
          <section className="emptyState">
            <div className="emptyIcon">
              <IcoPalette />
            </div>
            <h2>{t.soon}</h2>
            <p>{t.emptyText}</p>
            <div className="emptyActions">
              <button className="btnDark" onClick={() => onGoTo('home')}>
                {t.toHome}
              </button>
              <button className="btnLight" onClick={() => onGoTo('order')}>
                {t.order}
              </button>
            </div>
          </section>
        )}
      </section>
    </>
  );
}
