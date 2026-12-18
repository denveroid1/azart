// Home page: hero, categories, latest works. Extracted from App.tsx (12.8).
// "Latest works": the 4 newest by created_at; App computes latestWorks.
import { CATS, catName, catDesc, workTitle, workDesc, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoHeart } from '@/shared/ui/icons.tsx';
import { largestSide } from '@/features/gallery/galleryFilters.ts';

type HomePageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  publicWorks: Work[];
  latestWorks: Work[];
  heroWork: Work | undefined;
  onGoTo: (p: PageId) => void;
  onOpenWork: (w: Work) => void;
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (id: string | number) => void;
};

export default function HomePage({
  t,
  lang,
  publicWorks,
  latestWorks,
  heroWork,
  onGoTo,
  onOpenWork,
  isFavorite,
  onToggleFavorite,
}: HomePageProps) {
  return (
    <>
      <section className="heroDemo">
        <div className="heroLeft">
          <div className="heroBadge">{t.heroBadge}</div>
          <h1>
            {t.heroTitleA}
            <em>{t.heroTitleEm}</em>
          </h1>
          <div className="heroRule"></div>
          <div className="heroIntroCard">
            <p className="heroSub">{t.heroSub}</p>
            <p className="heroSub heroSub2">{t.heroSub2}</p>
          </div>
          <div className="heroBtns">
            <button className="btnDark" onClick={() => onGoTo('catalog')}>
              {t.viewGallery} →
            </button>
            <button className="btnLight" onClick={() => onGoTo('order')}>
              {t.orderWork}
            </button>
          </div>
          <div className="heroStats">
            <div>
              <b>{publicWorks.length}</b>
              <span>{t.worksInGallery}</span>
            </div>
            <div>
              <b>{CATS.length}</b>
              <span>{t.statsDirs}</span>
            </div>
            <div>
              <b>1</b>
              <span>{t.statsUnique}</span>
            </div>
          </div>
        </div>
        <div className="heroRight">
          {heroWork ? (
            <div
              className="heroCard"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenWork(heroWork);
                }
              }}
              onClick={() => onOpenWork(heroWork)}
            >
              <LoadImg
                alt={workTitle(heroWork, lang)}
                src={heroWork.image_url || heroWork.thumb_url}
                priority
              />
              <button
                type="button"
                className={`cardFavBtn${isFavorite(heroWork.id) ? ' active' : ''}`}
                aria-label={isFavorite(heroWork.id) ? t.favoritesRemove : t.favoritesAdd}
                aria-pressed={isFavorite(heroWork.id)}
                title={isFavorite(heroWork.id) ? t.favoritesRemove : t.favoritesAdd}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(heroWork.id);
                }}
              >
                <IcoHeart filled={isFavorite(heroWork.id)} />
              </button>
              <span className="cardArrow" aria-hidden="true">
                ↗
              </span>
              <div className="heroCardInfo">
                <b>«{workTitle(heroWork, lang)}»</b>
                {workDesc(heroWork, lang) && (
                  <span className="heroDesc">{workDesc(heroWork, lang)}</span>
                )}
                <div className="cardPrice">
                  {heroWork.price ? (
                    <span>{heroWork.price}</span>
                  ) : heroWork.status === 'sold' ? (
                    <span className="cardStatusBottom sold">{t.sold}</span>
                  ) : (
                    <span>{t.priceRequest}</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="heroCard heroCardEmpty">
              <span>AZart</span>
            </div>
          )}
        </div>
      </section>
      <div className="catsHead">
        <h2>{t.galleryTitle}</h2>
        <div className="catRule"></div>
        <p className="catSub">{t.categoryIntro}</p>
      </div>
      <section className="cats">
        {CATS.map((c) => {
          const list = sortedByOrder(publicWorks.filter((w) => w.category === c.id));
          const first = list.find((w) => w.is_category_main) ?? list[0];
          return (
            <div
              key={c.id}
              className="catCard"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onGoTo(c.id);
                }
              }}
              onClick={() => onGoTo(c.id)}
            >
              <div className="catImg">
                {first?.thumb_url || first?.image_url ? (
                  <LoadImg alt={catName(c, lang)} src={first.thumb_url || first.image_url} />
                ) : (
                  <div className="noimg">{catName(c, lang)}</div>
                )}
                <span className="catArrow" aria-hidden="true">
                  ↗
                </span>
              </div>
              <div className="catBody">
                <div className="catTitleRow">
                  <h3>{catName(c, lang)}</h3>
                  <span>{t.worksCount(list.length)}</span>
                </div>
                <p>{catDesc(c, lang)}</p>
              </div>
            </div>
          );
        })}
      </section>
      <div className="featuredHead">
        <h2>{t.featuredTitle}</h2>
        <div className="catRule"></div>
        <div className="featuredSubRow">
          <p>{t.featuredSub}</p>
          <button className="btnLight" onClick={() => onGoTo('paintings')}>
            {t.allWorks} →
          </button>
        </div>
      </div>
      <main className="grid">
        {latestWorks.map((w) => (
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
    </>
  );
}
