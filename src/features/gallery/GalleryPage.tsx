// Category page: work grid or empty state.
// Extracted from App.tsx (12.8).
// Filters (13.1, extended 13.6.2): status + size + style + tags + name
// search live here, not in App.
// The header has two rows: the title row (title on the left, search on the
// right) and the count row (works count on the left, filter buttons on the
// right). The filters sit in two rows inside the count row: Availability +
// Size, then Style + Tags; a flex break forces the second row so no divider
// dangles at a row end. The count shows the filtered count when any filter
// is active
// ("3 of 15 works") and the category total otherwise. On mobile the order is
// title -> rule -> count -> search -> filters (see global.css).
// There is no reset link in the header: each filter group has its own "All"
// button and the search has its own clear button; reset lives only in the
// "nothing found" empty state. When the category has no works at all, the
// search and the filters row are hidden entirely.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATS, catName, workTitle, workDesc, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work, WorkAttribute } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoHeart, IcoPalette } from '@/shared/ui/icons.tsx';
import {
  applyAttrFilter,
  filtersToQuery,
  readFiltersFromSearch,
  filterWorks,
  largestSide,
  type GalleryFilters,
  type SizeFilter,
  type StatusFilter,
  type VocabularyLabels,
} from '@/features/gallery/galleryFilters.ts';

type GalleryPageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  page: PageId;
  filtered: Work[];
  onGoTo: (p: PageId) => void;
  onOpenWork: (w: Work) => void;
  // A style/tag chip clicked in the work detail card (with a nonce, so
  // clicking the same chip twice re-applies it and resets the rest).
  filterRequest: { kind: 'style' | 'tag'; key: string; nonce: number } | null;
  onFilterRequestApplied: () => void;
  entries: WorkAttribute[];
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (id: string | number) => void;
};

export default function GalleryPage({
  t,
  lang,
  page,
  filtered,
  onGoTo,
  onOpenWork,
  filterRequest,
  onFilterRequestApplied,
  entries,
  isFavorite,
  onToggleFavorite,
}: GalleryPageProps) {
  const initialFilters = readFiltersFromSearch(window.location.search);
  const [status, setStatus] = useState<StatusFilter>(initialFilters.status);
  const [size, setSize] = useState<SizeFilter>(initialFilters.size);
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState(initialFilters.style);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialFilters.tags);
  // Prevent the URL-sync effect from overwriting a new page's query before
  // the page-change effect has restored its filters.
  // Switching category resets the filters and the search — a stale "sold"
  // from paintings must not greet the visitor on the stones page.
  useEffect(() => {
    const next = readFiltersFromSearch(window.location.search);
    setStatus(next.status);
    setSize(next.size);
    setQuery('');
    setStyle(next.style);
    setSelectedTags(next.tags);
  }, [page]);
  // A style/tag link clicked in the detail card: apply only that filter.
  // Declared after the reset effect above, so when both run in one commit
  // (category change + request) this one wins.
  useEffect(() => {
    if (!filterRequest) return;
    const next = applyAttrFilter(filterRequest);
    setStatus(next.status);
    setSize(next.size);
    setQuery(next.query);
    setStyle(next.style);
    setSelectedTags(next.tags);
    onFilterRequestApplied();
  }, [filterRequest, onFilterRequestApplied]);
  // Full filter state from the URL (?status=...&size=...&style=...&tag=...):
  // a shared or reloaded link opens already filtered. Declared after the
  // reset effect, so it wins over the reset on a category change; menu
  // navigation clears the query, so it then reads an empty search.
  // Browser Back/Forward inside one category: only the search changes,
  // so no effect above re-runs — re-read the query explicitly.
  useEffect(() => {
    const onPop = () => {
      const q = readFiltersFromSearch(window.location.search);
      setStatus(q.status);
      setSize(q.size);
      setStyle(q.style);
      setSelectedTags(q.tags);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // Keep the URL in sync with the filters: a filter change writes the
  // full state with replaceState, so Back still skips the work card and
  // a copied URL reopens the same filter. Only the name search stays
  // local to the page.
  const lastPageRef = useRef(page);
  useEffect(() => {
    if (lastPageRef.current !== page) {
      lastPageRef.current = page;
      return;
    }
    window.history.replaceState(
      null,
      '',
      window.location.pathname + filtersToQuery({ status, size, style, tags: selectedTags }),
    );
  }, [page, status, size, style, selectedTags]);
  const filters: GalleryFilters = useMemo(
    () => ({ status, size, query, style, tags: selectedTags }),
    [status, size, query, style, selectedTags],
  );
  // Labels for the search, keyed `style:<key>` / `tag:<key>`: all entries,
  // not just active ones, because a work may keep an inactive tag
  // (the picker preserves it on save) and it must stay searchable.
  const vocabularyLabels: VocabularyLabels = useMemo(() => {
    const map: VocabularyLabels = new Map();
    for (const e of entries) map.set(`${e.kind}:${e.key}`, [e.label_ru, e.label_en]);
    return map;
  }, [entries]);
  const visible = useMemo(
    () => filterWorks(filtered, filters, vocabularyLabels),
    [filtered, filters, vocabularyLabels],
  );
  // Filter groups show only active entries; inactive ones stay assigned
  // to works but cannot be picked as a filter.
  const activeStyles = useMemo(
    () => entries.filter((e) => e.kind === 'style' && e.is_active !== false),
    [entries],
  );
  const activeTags = useMemo(
    () => entries.filter((e) => e.kind === 'tag' && e.is_active !== false),
    [entries],
  );
  const entryLabel = (e: WorkAttribute) => (lang === 'ru' ? e.label_ru : e.label_en);
  const toggleTag = (key: string) =>
    setSelectedTags((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  const hasActiveFilters =
    status !== 'all' ||
    size !== 'all' ||
    query.trim() !== '' ||
    style !== 'all' ||
    selectedTags.length > 0;
  const resetFilters = () => {
    setStatus('all');
    setSize('all');
    setQuery('');
    setStyle('all');
    setSelectedTags([]);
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
                {(activeStyles.length > 0 || activeTags.length > 0) && (
                  <div className="catFiltersBreak" aria-hidden="true"></div>
                )}
                {activeStyles.length > 0 && (
                  <>
                    <div className="catFilterGroup" role="group" aria-label={t.styleLabel}>
                      <span className="catFilterLabel">{t.styleLabel}</span>
                      <button
                        type="button"
                        className={`catFilterBtn${style === 'all' ? ' active' : ''}`}
                        aria-pressed={style === 'all'}
                        onClick={() => setStyle('all')}
                      >
                        {t.all}
                      </button>
                      {activeStyles.map((e) => (
                        <button
                          key={e.key}
                          type="button"
                          className={`catFilterBtn${style === e.key ? ' active' : ''}`}
                          aria-pressed={style === e.key}
                          onClick={() => setStyle(e.key)}
                        >
                          {entryLabel(e)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {activeTags.length > 0 && (
                  <>
                    <span className="catFilterDivider" aria-hidden="true"></span>
                    <div className="catFilterGroup" role="group" aria-label={t.tagsLabel}>
                      <span className="catFilterLabel">{t.tagsLabel}</span>
                      {activeTags.map((e) => (
                        <button
                          key={e.key}
                          type="button"
                          className={`catFilterBtn${selectedTags.includes(e.key) ? ' active' : ''}`}
                          aria-pressed={selectedTags.includes(e.key)}
                          onClick={() => toggleTag(e.key)}
                        >
                          {entryLabel(e)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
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
                  <button
                    type="button"
                    className={`cardFavBtn${isFavorite(w.id) ? ' active' : ''}`}
                    aria-label={isFavorite(w.id) ? t.favoritesRemove : t.favoritesAdd}
                    aria-pressed={isFavorite(w.id)}
                    title={isFavorite(w.id) ? t.favoritesRemove : t.favoritesAdd}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(w.id);
                    }}
                  >
                    <IcoHeart filled={isFavorite(w.id)} />
                  </button>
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
