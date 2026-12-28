// Home page: hero, full-bleed white Gallery band, and 8 Latest works (no prices, no hero duplicate).
import { useEffect, useState } from 'react';
import { CATS, catName, catDesc, workTitle, T } from '@/shared/i18n/i18n.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import type { Lang, PageId, Work, WorkAttribute } from '@/shared/core/types.ts';
import LoadImg from '@/shared/ui/LoadImg.tsx';
import { IcoHeart } from '@/shared/ui/icons.tsx';
import { formatWorkAttrLine } from '@/features/gallery/workMetaLine.ts';
import { dimensionParts } from '@/features/gallery/dims.ts';
import DimsLine from '@/features/gallery/DimsLine.tsx';

type HomePageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  publicWorks: Work[];
  latestWorks: Work[];
  heroWork: Work | undefined;
  entries: WorkAttribute[];
  onGoTo: (p: PageId) => void;
  onOpenWork: (w: Work) => void;
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (id: string | number) => void;
};

const WORKS_COUNT_ANIM_MS = 3000;
// In-memory flag so the count-up runs once per tab load without touching storage.
let hasAnimatedWorksCount = false;

function useAnimatedWorksCount(target: number): number {
  const [display, setDisplay] = useState(() => (hasAnimatedWorksCount || target <= 0 ? target : 0));

  useEffect(() => {
    if (target <= 0) {
      setDisplay(0);
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (hasAnimatedWorksCount || reducedMotion) {
      hasAnimatedWorksCount = true;
      setDisplay(target);
      return;
    }

    let frameId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / WORKS_COUNT_ANIM_MS);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        hasAnimatedWorksCount = true;
        setDisplay(target);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target]);

  return hasAnimatedWorksCount ? target : display;
}

export default function HomePage({
  t,
  lang,
  publicWorks,
  latestWorks,
  heroWork,
  entries,
  onGoTo,
  onOpenWork,
  isFavorite,
  onToggleFavorite,
}: HomePageProps) {
  const worksCount = useAnimatedWorksCount(publicWorks.length);
  const heroAttrs = heroWork ? formatWorkAttrLine(heroWork, entries, lang) : '';
  const heroHasDims = heroWork ? dimensionParts(heroWork).length > 0 : false;

  return (
    <>
      <div className="col">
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
                <b>{worksCount}</b>
                <span>{t.worksInGallery}</span>
              </div>
              <div>
                <b>{CATS.length}</b>
                <span>{t.statsDirs}</span>
              </div>
              <div>
                <b>0</b>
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
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenWork(heroWork);
                  }
                }}
                onClick={() => onOpenWork(heroWork)}
              >
                <div className="heroCardMedia">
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
                </div>
                <div className="heroCardInfo">
                  <b>{workTitle(heroWork, lang)}</b>
                  {(heroAttrs || heroHasDims) && (
                    <span className="heroMetaLine">
                      {heroAttrs && <span className="metaAttrs">{heroAttrs}</span>}
                      {heroAttrs && heroHasDims && (
                        <span className="metaSep" aria-hidden="true">
                          {' · '}
                        </span>
                      )}
                      {heroHasDims && <DimsLine work={heroWork} t={t} />}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="heroCard heroCardEmpty">
                <span>AZart</span>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="homeGalleryBand">
        <div className="col">
          <div className="catsHead">
            <h2>{t.galleryTitle}</h2>
            <div className="catRule"></div>
            <p className="catSub">{t.categoryIntro}</p>
          </div>
          <div className="cats">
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
                    if (e.target !== e.currentTarget) return;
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
                    <h3>{catName(c, lang)}</h3>
                    <div className="catCount">{t.worksCount(list.length)}</div>
                    <p>{catDesc(c, lang)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="col homeLatestSection">
        <div className="featuredHead">
          <div className="featuredTitleRow">
            <h2>{t.featuredTitle}</h2>
            <button className="btnLight featuredDesktopBtn" onClick={() => onGoTo('catalog')}>
              {t.allWorks} →
            </button>
          </div>
          <div className="catRule"></div>
          <p className="catSub">{t.featuredSub}</p>
        </div>
        <main className="grid homeLatestGrid">
          {latestWorks.map((w) => {
            const attrs = formatWorkAttrLine(w, entries, lang);
            const hasDims = dimensionParts(w).length > 0;
            return (
              <article
                key={w.id}
                className="card homeLatestCard"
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
                <div className="homeLatestMedia">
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
                <div className="cardBody homeLatestBody">
                  <h3>{workTitle(w, lang)}</h3>
                  {(attrs || hasDims) && (
                    <div className="homeLatestMeta">
                      {attrs && <span className="metaAttrs">{attrs}</span>}
                      {attrs && hasDims && (
                        <span className="metaSep" aria-hidden="true">
                          {' · '}
                        </span>
                      )}
                      {hasDims && <DimsLine work={w} t={t} />}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </main>
        <div className="featuredMobileBtnWrap">
          <button className="btnLight" onClick={() => onGoTo('catalog')}>
            {t.allWorks} →
          </button>
        </div>
      </div>
    </>
  );
}
