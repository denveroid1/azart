// Category page: work grid or empty state.
// Extracted from App.tsx (12.8).
// Filters (13.1): status + size + name search live here, not in App.
// The header has two rows: the title row (title on the left, search on the
// right) and the count row (works count on the left, filter buttons on the
// right). The count shows the filtered count when any filter is active
// ("3 of 15 works") and the category total otherwise. On mobile the order is
// title -> rule -> count -> search -> filters (see global.css).
// There is no reset link in the header: each filter group has its own "All"
// button and the search has its own clear button; reset lives only in the
// "nothing found" empty state. When the category has no works at all, the
// search and the filters row are hidden entirely.
import { useEffect, useMemo, useState } from 'react';
import { CATS, catName, workTitle, workDesc, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoPalette } from '@/shared/ui/icons.tsx';
import {
  filterWorks,
  largestSide,
  type GalleryFilters,
  type SizeFilter,
  type StatusFilter,
} from '@/features/gallery/galleryFilters.ts';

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
  const [status, setStatus] = useState<StatusFilter>('all');
  const [size, setSize] = useState<SizeFilter>('all');
  const [query, setQuery] = useState('');
  // Switching category resets the filters and the search — a stale "sold"
  // from paintings must not greet the visitor on the stones page.
  useEffect(() => {
    setStatus('all');
    setSize('all');
    setQuery('');
  }, [page]);
  const filters: GalleryFilters = useMemo(() => ({ status, size, query }), [status, size, query]);
  const visible = useMemo(() => filterWorks(filtered, filters), [filtered, filters]);
  const hasActiveFilters = status !== 'all' || size !== 'all' || query.trim() !== '';
  const resetFilters = () => {
    setStatus('all');
    setSize('all');
    setQuery('');
  };
  const statusButtons: Array<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: t.all },
    { value: 'available', label: t.available },
    { value: 'sold', label: t.sold },
  ];
  const sizeButtons: Array<{ value: SizeFilter; label: string }> = [
    { value: 'all', label: t.all },
    { value: 'small', label: t.sizeSmall },
    { value: 'medium', label: t.sizeMedium },
    { value: 'large', label: t.sizeLarge },
  ];
  return (
    <>
      <section className="catPage">
        <div className="catHead">
          <div className="catHeadTitleRow">
            <h1 className="catTitle">
              {page === 'catalog'
                ? t.allWorks
                : catName(CATS.find((c) => c.id === page) ?? CATS[0], lang)}
            </h1>
            {filtered.length > 0 && (
              <label className="catSearch">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                />
                {query && (
                  <button
                    type="button"
                    className="catSearchClear"
                    onClick={() => setQuery('')}
                    aria-label={t.clearSearch}
                  >
                    ×
                  </button>
                )}
              </label>
            )}
          </div>
          <div className="catRule"></div>
          {filtered.length > 0 && (
            <div className="catHeadRow">
              <p className="catSub">
                {hasActiveFilters
                  ? t.worksCountFiltered(visible.length, filtered.length)
                  : t.worksCount(filtered.length)}
              </p>
              <div className="catFilters">
                <div className="catFilterGroup" role="group" aria-label={t.availabilityLabel}>
                  <span className="catFilterLabel">{t.availabilityLabel}</span>
                  {statusButtons.map((b) => (
                    <button
                      key={b.value}
                      type="button"
                      className={`catFilterBtn${status === b.value ? ' active' : ''}`}
                      aria-pressed={status === b.value}
                      onClick={() => setStatus(b.value)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
                <span className="catFilterDivider" aria-hidden="true"></span>
                <div className="catFilterGroup" role="group" aria-label={t.sizeLabel}>
                  <span className="catFilterLabel">{t.sizeLabel}</span>
                  {sizeButtons.map((b) => (
                    <button
                      key={b.value}
                      type="button"
                      className={`catFilterBtn${size === b.value ? ' active' : ''}`}
                      aria-pressed={size === b.value}
                      onClick={() => setSize(b.value)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {visible.length > 0 && (
          <main className="grid gridCats">
            {sortedByOrder(visible).map((w) => (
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
                    {largestSide(w) === null && (
                      <span className="cardDimsNote">{t.sizeNotSpecified}</span>
                    )}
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

        {filtered.length > 0 && visible.length === 0 && (
          <section className="emptyState">
            <div className="emptyIcon">
              <IcoPalette />
            </div>
            <h2>{t.noWorksForFilters}</h2>
            <p>{t.tryOtherFilters}</p>
            <div className="emptyActions">
              <button className="btnDark" onClick={resetFilters}>
                {t.resetFilters}
              </button>
            </div>
          </section>
        )}
      </section>
    </>
  );
}
