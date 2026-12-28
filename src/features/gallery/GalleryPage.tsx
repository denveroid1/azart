// Category & catalog page: calm single-row toolbar, collapsible filter panel,
// removable active filter chips, and unified 4-column cards with prices.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATS, catName, workTitle, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work, WorkAttribute } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoHeart, IcoPalette, IcoSearch, IcoSliders } from '@/shared/ui/icons.tsx';
import {
  applyAttrFilter,
  filtersToQuery,
  readFiltersFromSearch,
  filterWorks,
  type GalleryFilters,
  type SizeFilter,
  type StatusFilter,
  type VocabularyLabels,
} from '@/features/gallery/galleryFilters.ts';
import { formatWorkAttrLine } from '@/features/gallery/workMetaLine.ts';
import { dimensionParts } from '@/features/gallery/dims.ts';
import DimsLine from '@/features/gallery/DimsLine.tsx';
import { formatPrice, type SiteCurrency } from '@/shared/lib/price.ts';

type GalleryPageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  currency: SiteCurrency;
  pageSize: number;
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
  currency,
  pageSize,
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
  const [query, setQuery] = useState(initialFilters.query);
  const [style, setStyle] = useState(initialFilters.style);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialFilters.tags);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Switching category syncs filters and search from the URL and collapses the panel.
  useEffect(() => {
    const next = readFiltersFromSearch(window.location.search);
    setStatus(next.status);
    setSize(next.size);
    setQuery(next.query);
    setStyle(next.style);
    setSelectedTags(next.tags);
    setFiltersOpen(false);
  }, [page]);

  // A style/tag link clicked in the detail card: apply only that filter.
  useEffect(() => {
    if (!filterRequest) return;
    const next = applyAttrFilter(filterRequest);
    setStatus(next.status);
    setSize(next.size);
    setQuery(next.query);
    setStyle(next.style);
    setSelectedTags(next.tags);
    setFiltersOpen(false);
    onFilterRequestApplied();
  }, [filterRequest, onFilterRequestApplied]);

  // Browser Back/Forward inside one category: re-read the query explicitly.
  useEffect(() => {
    const onPop = () => {
      const q = readFiltersFromSearch(window.location.search);
      setStatus(q.status);
      setSize(q.size);
      setQuery(q.query);
      setStyle(q.style);
      setSelectedTags(q.tags);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Keep the URL in sync with the filters and search query.
  const lastPageRef = useRef(page);
  useEffect(() => {
    if (lastPageRef.current !== page) {
      lastPageRef.current = page;
      return;
    }
    window.history.replaceState(
      null,
      '',
      window.location.pathname + filtersToQuery({ status, size, style, tags: selectedTags, query }),
    );
  }, [page, status, size, style, selectedTags, query]);

  const filters: GalleryFilters = useMemo(
    () => ({ status, size, query, style, tags: selectedTags }),
    [status, size, query, style, selectedTags],
  );

  // Labels for the search, keyed `style:<key>` / `tag:<key>`.
  const vocabularyLabels: VocabularyLabels = useMemo(() => {
    const map: VocabularyLabels = new Map();
    for (const e of entries) map.set(`${e.kind}:${e.key}`, [e.label_ru, e.label_en]);
    return map;
  }, [entries]);

  const visible = useMemo(
    () => filterWorks(filtered, filters, vocabularyLabels),
    [filtered, filters, vocabularyLabels],
  );

  const orderedVisible = useMemo(() => sortedByOrder(visible), [visible]);
  const pageStep = pageSize > 0 ? pageSize : 0;
  const [shownCount, setShownCount] = useState(pageStep || orderedVisible.length);
  const tagsKey = selectedTags.join(',');
  useEffect(() => {
    setShownCount(pageStep || orderedVisible.length);
  }, [page, pageStep, status, size, query, style, tagsKey, orderedVisible.length]);
  const displayed = pageStep > 0 ? orderedVisible.slice(0, shownCount) : orderedVisible;
  const remaining = orderedVisible.length - displayed.length;
  const nextBatch = pageStep > 0 ? Math.min(pageStep, remaining) : 0;

  const activeStyles = useMemo(
    () => entries.filter((e) => e.kind === 'style' && e.is_active !== false),
    [entries],
  );
  const activeTags = useMemo(
    () => entries.filter((e) => e.kind === 'tag' && e.is_active !== false),
    [entries],
  );

  const entryLabel = (e: WorkAttribute) => (lang === 'ru' ? e.label_ru : e.label_en);
  const lookupEntryLabel = (kind: 'style' | 'tag', key: string) => {
    const found = entries.find((e) => e.kind === kind && e.key === key);
    return found ? entryLabel(found) : key;
  };

  const toggleTag = (key: string) =>
    setSelectedTags((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );

  const statusButtons: Array<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: t.all },
    { value: 'available', label: t.available },
    { value: 'sold', label: t.sold },
  ];
  const filterBtnClass = (selected: boolean, isAll = false) =>
    `catFilterBtn${selected ? (isAll ? ' isDefaultActive' : ' active') : ''}`;
  const sizeButtons: Array<{ value: SizeFilter; label: string }> = [
    { value: 'all', label: t.all },
    { value: 'small', label: t.sizeSmall },
    { value: 'medium', label: t.sizeMedium },
    { value: 'large', label: t.sizeLarge },
  ];

  const activeChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (status !== 'all') {
    activeChips.push({
      id: `status:${status}`,
      label: status === 'available' ? t.available : t.sold,
      onRemove: () => setStatus('all'),
    });
  }
  if (size !== 'all') {
    const sizeLabel =
      size === 'small' ? t.sizeSmall : size === 'medium' ? t.sizeMedium : t.sizeLarge;
    activeChips.push({
      id: `size:${size}`,
      label: sizeLabel,
      onRemove: () => setSize('all'),
    });
  }
  if (style !== 'all') {
    activeChips.push({
      id: `style:${style}`,
      label: lookupEntryLabel('style', style),
      onRemove: () => setStyle('all'),
    });
  }
  for (const key of selectedTags) {
    activeChips.push({
      id: `tag:${key}`,
      label: lookupEntryLabel('tag', key),
      onRemove: () => toggleTag(key),
    });
  }

  const activeFilterCount = activeChips.length;
  const hasActiveFilters = activeFilterCount > 0 || query.trim() !== '';

  const resetFilters = () => {
    setStatus('all');
    setSize('all');
    setQuery('');
    setStyle('all');
    setSelectedTags([]);
  };

  return (
    <>
      <section className="catPage">
        <div className="catHead">
          <h1 className="catTitle">
            {page === 'catalog'
              ? t.allWorks
              : catName(CATS.find((c) => c.id === page) ?? CATS[0], lang)}
          </h1>
          <div className="catRule"></div>
          {filtered.length > 0 && (
            <>
              <div className="catToolbar">
                <p className="catSub">
                  {hasActiveFilters
                    ? t.worksCountFiltered(visible.length, filtered.length)
                    : t.worksCount(filtered.length)}
                </p>
                <div className="catToolbarRight">
                  <label className="catSearch">
                    <IcoSearch />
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
                  <button
                    type="button"
                    className={`catFilterToggle${filtersOpen ? ' open' : ''}${activeFilterCount > 0 ? ' hasActive' : ''}`}
                    aria-expanded={filtersOpen}
                    aria-controls="cat-filter-panel"
                    onClick={() => setFiltersOpen((prev) => !prev)}
                  >
                    <IcoSliders />
                    <span>{t.filters}</span>
                    {activeFilterCount > 0 && (
                      <span className="catFilterCount">{activeFilterCount}</span>
                    )}
                  </button>
                </div>
              </div>

              {filtersOpen && (
                <div
                  id="cat-filter-panel"
                  className="catFilterPanel"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setFiltersOpen(false);
                  }}
                >
                  <div className="catFilterGrid">
                    <div className="catFilterSection" role="group" aria-label={t.availabilityLabel}>
                      <span className="catFilterLabel">{t.availabilityLabel}</span>
                      <div className="catFilterPills">
                        {statusButtons.map((b) => (
                          <button
                            key={b.value}
                            type="button"
                            className={filterBtnClass(status === b.value, b.value === 'all')}
                            aria-pressed={status === b.value}
                            onClick={() =>
                              setStatus(status === b.value && b.value !== 'all' ? 'all' : b.value)
                            }
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="catFilterSection" role="group" aria-label={t.sizeLabel}>
                      <span className="catFilterLabel">{t.sizeLabel}</span>
                      <div className="catFilterPills">
                        {sizeButtons.map((b) => (
                          <button
                            key={b.value}
                            type="button"
                            className={filterBtnClass(size === b.value, b.value === 'all')}
                            aria-pressed={size === b.value}
                            onClick={() =>
                              setSize(size === b.value && b.value !== 'all' ? 'all' : b.value)
                            }
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activeStyles.length > 0 && (
                      <div className="catFilterSection" role="group" aria-label={t.styleLabel}>
                        <span className="catFilterLabel">{t.styleLabel}</span>
                        <div className="catFilterPills">
                          <button
                            type="button"
                            className={filterBtnClass(style === 'all', true)}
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
                              onClick={() => setStyle(style === e.key ? 'all' : e.key)}
                            >
                              {entryLabel(e)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeTags.length > 0 && (
                      <div className="catFilterSection" role="group" aria-label={t.tagsLabel}>
                        <span className="catFilterLabel">{t.tagsLabel}</span>
                        <div className="catFilterPills">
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
                      </div>
                    )}
                  </div>

                  {activeFilterCount > 0 && (
                    <div className="catFilterPanelFoot">
                      <button
                        type="button"
                        className="catClearAllBtn"
                        onClick={() => {
                          setStatus('all');
                          setSize('all');
                          setStyle('all');
                          setSelectedTags([]);
                        }}
                      >
                        {t.clearAllFilters}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!filtersOpen && activeChips.length > 0 && (
                <div className="catActiveChips" aria-label={t.filters}>
                  {activeChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className="catActiveChip"
                      onClick={chip.onRemove}
                      aria-label={`${t.removeFilter}: ${chip.label}`}
                    >
                      <span>{chip.label}</span>
                      <span className="catActiveChipX" aria-hidden="true">
                        ×
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="catClearAllBtn"
                    onClick={() => {
                      setStatus('all');
                      setSize('all');
                      setStyle('all');
                      setSelectedTags([]);
                    }}
                  >
                    {t.clearAllFilters}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {visible.length > 0 && (
          <>
            <main className="grid gridCats">
              {displayed.map((w) => {
                const attrs = formatWorkAttrLine(w, entries, lang);
                const hasDims = dimensionParts(w).length > 0;
                return (
                  <article
                    key={w.id}
                    className="card catWorkCard"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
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
                    </div>
                    <div className="cardBody catCardBody">
                      <h3>{workTitle(w, lang)}</h3>
                      {(attrs || hasDims) && (
                        <div className="catCardMeta">
                          {attrs && <span className="metaAttrs">{attrs}</span>}
                          {attrs && hasDims && (
                            <span className="metaSep" aria-hidden="true">
                              {' · '}
                            </span>
                          )}
                          {hasDims && <DimsLine work={w} t={t} />}
                        </div>
                      )}
                      <div className="catCardFooter">
                        <span className="catCardPriceSlot">
                          {(() => {
                            const priceText = formatPrice(w.price, currency, lang);
                            if (w.status === 'sold') {
                              return priceText ? (
                                <span className="catCardPriceMuted">{priceText}</span>
                              ) : null;
                            }
                            return priceText ? (
                              <span className="catCardPrice">{priceText}</span>
                            ) : (
                              <span className="catCardPriceReq">{t.priceRequest}</span>
                            );
                          })()}
                        </span>
                        {w.status === 'sold' && (
                          <span className="catCardStatus sold">
                            <span className="catStatusDot" aria-hidden="true"></span>
                            {t.sold}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </main>
            {remaining > 0 && (
              <div className="catLoadMore">
                <p className="catLoadMoreCount">
                  {t.galleryShownCount(displayed.length, orderedVisible.length)}
                </p>
                <button
                  type="button"
                  className="btnLight catLoadMoreBtn"
                  onClick={() => setShownCount((prev) => prev + pageStep)}
                >
                  {t.galleryLoadMore(nextBatch)}
                </button>
              </div>
            )}
          </>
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
