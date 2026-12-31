import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { workTitle, workDesc } from '@/shared/i18n/i18n.ts';
import { youtubeIdFromUrl } from '@/shared/lib/youtube.ts';
import { formatPrice, type SiteCurrency } from '@/shared/lib/price.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work, WorkAttribute } from '@/shared/core/types.ts';
import { SHARE_COPIED_RESET_MS } from '@/shared/core/config.ts';
import {
  IcoCheck,
  IcoHeart,
  IcoImage,
  IcoRoom,
  IcoShare,
  IcoYT,
  IcoZoomIn,
} from '@/shared/ui/icons.tsx';
import { dimensionParts } from '@/features/gallery/dims.ts';
import DimsLine from '@/features/gallery/DimsLine.tsx';
import {
  browserShareNavigator,
  buildWorkShareUrl,
  shareWorkLink,
} from '@/features/gallery/shareWork.ts';
import {
  ROOM_PRESETS,
  computeRoomPlacement,
  getRoomPreset,
  type RoomId,
} from '@/features/gallery/roomScale.ts';
import { pickSimilarAvailableWorks } from '@/features/gallery/similarWorks.ts';
import WorkLightbox from '@/features/gallery/WorkLightbox.tsx';
import WorkRoomPreview from '@/features/gallery/WorkRoomPreview.tsx';
import Modal from '@/shared/ui/Modal.tsx';
import './WorkDetailModal.css';

// WorkDetailModal: the opened work card, demo layout.
// Up to 3 photos per work — a carousel inside the detail card with arrows,
// thumbnails, and swipe. Plain ←/→ and swipe step through photos and seamlessly
// advance to the next/previous work at the boundary; Shift+←/→ stays inside the work.
// Dimensions use one line, e.g. "60 × 40 × 4 cm", with an axis hint in title/aria-label.
// Props: work, t, lang, index, total (in its category), onPrev, onNext, onClose, onWant.
export interface WorkDetailModalProps {
  work: Work | null;
  publicWorks: Work[];
  t: Texts;
  lang: Lang;
  currency: SiteCurrency;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onWant: (w: Work) => void;
  onOrderSimilar: (w: Work) => void;
  onSelectWork: (w: Work) => void;
  // A style/tag link clicked in the card: the gallery applies that filter.
  onApplyFilter: (req: { kind: 'style' | 'tag'; key: string }) => void;
  entries: WorkAttribute[];
  isFavorite: (id: string | number) => boolean;
  onToggleFavorite: (id: string | number) => void;
}
type Photo = { image_url?: string; thumb_url?: string; show_in_room?: boolean };
type ShareFeedback = 'idle' | 'copied' | 'failed';

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function WorkDetailModal(props: WorkDetailModalProps) {
  const {
    work,
    publicWorks,
    t,
    lang,
    currency,
    index,
    total,
    onPrev,
    onNext,
    onClose,
    onWant,
    onOrderSimilar,
    onSelectWork,
    onApplyFilter,
    entries,
    isFavorite,
    onToggleFavorite,
  } = props;
  // NEVER put the raw youtube_url from the database into href — a value
  // such as javascript:alert(1) would execute on click (React does not sanitize href).
  // Build the link only from a validated ID (11 characters, host from the allowlist);
  // invalid input means the link is not rendered at all.
  const ytId = youtubeIdFromUrl(work?.youtube_url || '');
  // Photos come from work_images; older works (before backfill) use the cover image.
  const photos: Photo[] = useMemo(
    () =>
      work?.images?.length
        ? work.images
        : work?.image_url
          ? [{ image_url: work.image_url, thumb_url: work.thumb_url }]
          : [],
    [work?.images, work?.image_url, work?.thumb_url],
  );
  const [photoIdx, setPhotoIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [roomView, setRoomView] = useState(false);
  const [roomId, setRoomId] = useState<RoomId>('light');
  const [shareFeedback, setShareFeedback] = useState<ShareFeedback>('idle');
  const shareTimerRef = useRef<number | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const pendingLastPhotoRef = useRef(false);
  const lastWorkIdRef = useRef<Work['id'] | undefined>(undefined);

  // A new work starts at its first photo (or its last photo when stepping back from the next work).
  useEffect(() => {
    if (work?.id === lastWorkIdRef.current) return;
    lastWorkIdRef.current = work?.id;
    if (pendingLastPhotoRef.current) {
      pendingLastPhotoRef.current = false;
      setPhotoIdx(Math.max(0, photos.length - 1));
    } else {
      setPhotoIdx(0);
    }
    setZoomOpen(false);
    setRoomView(false);
    setShareFeedback('idle');
    closeBtnRef.current?.closest('.workDetailBox')?.scrollTo({ top: 0 });
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = null;
    }
  }, [work?.id, photos.length]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    };
  }, []);

  const goPhoto = useCallback(
    (d: number) => {
      if (photos.length < 2) return;
      setPhotoIdx((i) => {
        const nextIdx = (i + d + photos.length) % photos.length;
        if (photos[nextIdx]?.show_in_room === false) setRoomView(false);
        return nextIdx;
      });
    },
    [photos],
  );
  // Seamless step: walks through photos of the current work and crosses into the
  // next work (first photo) or previous work (last photo) at the boundary.
  const stepSeamless = useCallback(
    (d: 1 | -1) => {
      const selectPhoto = (nextIdx: number) => {
        if (photos[nextIdx]?.show_in_room === false) setRoomView(false);
        setPhotoIdx(nextIdx);
      };
      if (d === 1) {
        if (photoIdx < photos.length - 1) selectPhoto(photoIdx + 1);
        else if (total > 1) {
          pendingLastPhotoRef.current = false;
          onNext();
        } else if (photos.length > 1) selectPhoto(0);
      } else {
        if (photoIdx > 0) selectPhoto(photoIdx - 1);
        else if (total > 1) {
          pendingLastPhotoRef.current = true;
          onPrev();
        } else if (photos.length > 1) selectPhoto(photos.length - 1);
      }
    },
    [photoIdx, photos, total, onNext, onPrev],
  );
  useEffect(() => {
    if (!work || zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        if (e.shiftKey) goPhoto(-1);
        else stepSeamless(-1);
      }
      if (e.key === 'ArrowRight') {
        if (e.shiftKey) goPhoto(1);
        else stepSeamless(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [work, zoomOpen, goPhoto, stepSeamless]);
  // Swipe / mouse drag threshold: 40px. Ignore arrow buttons —
  // clicking them must not start a drag (closest('button') in onMouseDown).
  // Mirrors plain keyboard arrows: seamless across photos and into adjacent works.
  const stepRoom = useCallback((d: 1 | -1) => {
    setRoomId((curId) => {
      const idx = ROOM_PRESETS.findIndex((r) => r.id === curId);
      const next = (idx + d + ROOM_PRESETS.length) % ROOM_PRESETS.length;
      return ROOM_PRESETS[next].id;
    });
  }, []);

  const dragX = useRef<number | null>(null);
  const dragY = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const swipeEnd = (x: number, y?: number) => {
    if (dragX.current === null) return;
    const dx = x - dragX.current;
    const dy = y !== undefined && dragY.current !== null ? y - dragY.current : 0;
    dragX.current = null;
    dragY.current = null;
    if (Math.abs(dx) >= 10 && Math.abs(dx) >= Math.abs(dy)) suppressClickRef.current = true;
    // Ignore mostly-vertical gestures so scrolling inside the modal never flips photos or rooms.
    if (Math.abs(dy) > Math.abs(dx)) return;
    if (dx <= -40) {
      if (showingRoom) stepRoom(1);
      else stepSeamless(1);
    } else if (dx >= 40) {
      if (showingRoom) stepRoom(-1);
      else stepSeamless(-1);
    }
  };
  if (!work) return null;
  const title = workTitle(work, lang);
  const sold = work.status === 'sold';
  const dims = dimensionParts(work);
  const styleKey = work.style_key || null;
  const tagKeys = work.tag_keys ?? [];
  const attrLabel = (kind: 'style' | 'tag', key: string) => {
    const e = entries.find((x) => x.kind === kind && x.key === key);
    return e ? (lang === 'ru' ? e.label_ru : e.label_en) : key;
  };
  const cur = photos[photoIdx];
  const activeRoom = getRoomPreset(roomId);
  const roomPlacement = cur?.show_in_room === false ? null : computeRoomPlacement(work, activeRoom);
  const showingRoom = roomView && Boolean(roomPlacement) && Boolean(cur?.image_url);
  const { items: similarWorks, hasAttributeMatch } = pickSimilarAvailableWorks(work, publicWorks);
  const fav = isFavorite(work.id);

  const handleShare = async () => {
    const url = buildWorkShareUrl(work, window.location.origin, window.location.pathname);
    const outcome = await shareWorkLink({
      url,
      title,
      navigatorObj: browserShareNavigator(),
      fallbackCopy: legacyCopy,
    });
    if (outcome === 'copied' || outcome === 'failed') {
      setShareFeedback(outcome);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = window.setTimeout(() => {
        setShareFeedback('idle');
        shareTimerRef.current = null;
      }, SHARE_COPIED_RESET_MS);
    }
  };

  const shareLabel =
    shareFeedback === 'copied'
      ? t.linkCopied
      : shareFeedback === 'failed'
        ? t.shareFailed
        : t.shareWork;

  return (
    <Modal
      open={!!work}
      label={title}
      className="workDetailOverlay"
      boxClassName="workDetailBox"
      onOverlayClick={onClose}
      onEscape={() => {
        if (zoomOpen) setZoomOpen(false);
        else onClose();
      }}
    >
      <button
        ref={closeBtnRef}
        className="closeBtn workDetailClose"
        aria-label={t.closeWindow}
        onClick={onClose}
      >
        ✕
      </button>
      <div className="workDetailGrid">
        <div className="workDetailMediaCol">
          {cur?.image_url && roomPlacement && (
            <div className="workDetailViewBar">
              <div
                className="workDetailViewSwitch"
                role="group"
                aria-label={`${t.viewPhoto} / ${t.viewInRoom}`}
              >
                <button
                  type="button"
                  className={!showingRoom ? 'active' : ''}
                  aria-pressed={!showingRoom}
                  aria-label={t.viewPhoto}
                  title={t.viewPhoto}
                  onClick={() => setRoomView(false)}
                >
                  <IcoImage />
                  <span>{t.viewPhotoShort}</span>
                </button>
                <button
                  type="button"
                  className={showingRoom ? 'active' : ''}
                  aria-pressed={showingRoom}
                  aria-label={t.viewInRoom}
                  title={t.viewInRoom}
                  onClick={() => setRoomView(true)}
                >
                  <IcoRoom />
                  <span>{t.viewInRoom}</span>
                </button>
              </div>
            </div>
          )}
          <div
            className={`workDetailMedia${showingRoom ? ' workDetailMediaRoom' : ''}`}
            onTouchStart={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              dragX.current = e.touches[0].clientX;
              dragY.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              swipeEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
            }}
            onMouseDown={(e) => {
              suppressClickRef.current = false;
              if ((e.target as HTMLElement).closest('button')) return;
              dragX.current = e.clientX;
              dragY.current = e.clientY;
            }}
            onMouseUp={(e) => {
              swipeEnd(e.clientX, e.clientY);
            }}
            onMouseLeave={() => {
              dragX.current = null;
              dragY.current = null;
            }}
          >
            {cur?.image_url ? (
              showingRoom && roomPlacement ? (
                <WorkRoomPreview
                  imageUrl={cur.image_url}
                  title={title}
                  room={activeRoom}
                  onSelectRoom={setRoomId}
                  placement={roomPlacement}
                  t={t}
                />
              ) : (
                <>
                  <img
                    className="workDetailMediaImg"
                    alt={title}
                    src={cur.image_url}
                    draggable={false}
                    onClick={() => {
                      if (suppressClickRef.current) {
                        suppressClickRef.current = false;
                        return;
                      }
                      setZoomOpen(true);
                    }}
                  />
                  <button
                    type="button"
                    className="workDetailZoomBtn"
                    aria-label={t.zoomPhoto}
                    title={t.zoomPhoto}
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomOpen(true);
                    }}
                  >
                    <IcoZoomIn />
                  </button>
                </>
              )
            ) : (
              <div className="workDetailNoImg">{title}</div>
            )}
            {photos.length > 1 && !showingRoom && (
              <>
                <button
                  className="carouselArrow carouselPrev"
                  aria-label={t.prevPhoto}
                  onClick={(e) => {
                    e.stopPropagation();
                    goPhoto(-1);
                  }}
                >
                  ‹
                </button>
                <button
                  className="carouselArrow carouselNext"
                  aria-label={t.nextPhoto}
                  onClick={(e) => {
                    e.stopPropagation();
                    goPhoto(1);
                  }}
                >
                  ›
                </button>
              </>
            )}
          </div>
          {photos.length > 1 && (
            <div className="photoThumbs">
              {photos.map((p, i) => (
                <button
                  key={i}
                  className={i === photoIdx ? 'photoThumb active' : 'photoThumb'}
                  aria-label={t.photoThumb.replace('{n}', String(i + 1))}
                  onClick={() => {
                    if (p.show_in_room === false) setRoomView(false);
                    setPhotoIdx(i);
                  }}
                >
                  <img alt="" src={p.thumb_url || p.image_url} draggable={false} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="workDetailInfo">
          <h2 className="workDetailTitle">{title}</h2>

          <div className="workDetailPriceRow">
            {sold ? (
              <>
                {formatPrice(work.price, currency, lang) && (
                  <span className="workDetailPriceMuted">
                    {formatPrice(work.price, currency, lang)}
                  </span>
                )}
                <span className="workDetailSoldBadge">
                  <span className="catStatusDot" aria-hidden="true"></span>
                  {t.sold}
                </span>
              </>
            ) : formatPrice(work.price, currency, lang) ? (
              <span className="workDetailPrice">{formatPrice(work.price, currency, lang)}</span>
            ) : (
              <span className="workDetailPriceReq">{t.priceRequest}</span>
            )}
          </div>

          <dl className="workDetailMetaGrid">
            <dt>{t.sizeLabel}</dt>
            <dd>
              {dims.length === 0 ? (
                <span className="workDetailDimsEmpty">{t.sizeNotSpecified}</span>
              ) : (
                <DimsLine work={work} t={t} className="workDetailDims" />
              )}
            </dd>
            {styleKey && (
              <>
                <dt>{t.styleLabel}</dt>
                <dd>
                  <button
                    type="button"
                    className="workDetailAttrLink"
                    onClick={() => onApplyFilter({ kind: 'style', key: styleKey })}
                  >
                    {attrLabel('style', styleKey)}
                  </button>
                </dd>
              </>
            )}
            {tagKeys.length > 0 && (
              <>
                <dt>{t.tagsLabel}</dt>
                <dd>
                  {tagKeys.map((key, i) => (
                    <span key={key}>
                      {i > 0 && <span className="workDetailSep"> · </span>}
                      <button
                        type="button"
                        className="workDetailAttrLink"
                        onClick={() => onApplyFilter({ kind: 'tag', key })}
                      >
                        {attrLabel('tag', key)}
                      </button>
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>

          {workDesc(work, lang) && <p className="workDetailDesc">{workDesc(work, lang)}</p>}

          <div className="workDetailActionsBlock">
            <div className="workDetailPrimaryRow">
              <button
                className="btnDark workDetailWant"
                onClick={() => (sold ? onOrderSimilar(work) : onWant(work))}
              >
                {sold ? t.orderSimilar : t.wantThis}
              </button>
              <button
                type="button"
                className={`workDetailIconBtn workDetailFavBtn${fav ? ' active' : ''}`}
                aria-label={fav ? t.favoritesRemove : t.favoritesAdd}
                aria-pressed={fav}
                title={fav ? t.favoritesInList : t.favoritesAdd}
                onClick={() => onToggleFavorite(work.id)}
              >
                <IcoHeart filled={fav} />
              </button>
              <button
                type="button"
                className={`workDetailIconBtn workDetailShare${shareFeedback === 'copied' ? ' copied' : shareFeedback === 'failed' ? ' failed' : ''}`}
                aria-label={shareLabel}
                title={shareLabel}
                data-tip={shareFeedback !== 'idle' ? shareLabel : undefined}
                onClick={handleShare}
              >
                {shareFeedback === 'copied' ? <IcoCheck /> : <IcoShare />}
              </button>
              {ytId && (
                <a
                  className="workDetailIconBtn workDetailYtBtn"
                  href={`https://www.youtube.com/watch?v=${ytId}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t.watch}
                  title={t.watch}
                >
                  <IcoYT />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {((sold && similarWorks.length > 0) || total > 1) && (
        <div className="workDetailFooter">
          {sold && similarWorks.length > 0 && (
            <div className="workDetailSimilar">
              <div className="workDetailSimilarTitle">
                {hasAttributeMatch ? t.similarAvailable : t.availableInCategory}
              </div>
              <div className="workDetailSimilarGrid">
                {similarWorks.map((alt) => {
                  const altTitle = workTitle(alt, lang);
                  const altThumb = alt.thumb_url || alt.image_url;
                  return (
                    <button
                      key={alt.id}
                      type="button"
                      className="workDetailSimilarCard"
                      onClick={() => onSelectWork(alt)}
                    >
                      <div className="workDetailSimilarThumb">
                        {altThumb ? (
                          <img src={altThumb} alt={altTitle} draggable={false} />
                        ) : (
                          <span>{altTitle.slice(0, 1)}</span>
                        )}
                      </div>
                      <div className="workDetailSimilarMeta">
                        <div className="workDetailSimilarName">{altTitle}</div>
                        <div
                          className={
                            formatPrice(alt.price, currency, lang)
                              ? 'workDetailSimilarPrice'
                              : 'workDetailSimilarPrice workDetailSimilarPriceReq'
                          }
                        >
                          {formatPrice(alt.price, currency, lang) || t.priceRequest}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {total > 1 && (
            <div className="workNavRow">
              <button className="quiet" onClick={onPrev}>
                ← {t.prevWork}
              </button>
              <span>
                {index + 1} / {total}
              </span>
              <button className="quiet" onClick={onNext}>
                {t.nextWork} →
              </button>
            </div>
          )}
        </div>
      )}
      <WorkLightbox
        open={zoomOpen}
        photos={photos}
        photoIdx={photoIdx}
        title={title}
        t={t}
        onPhotoChange={goPhoto}
        onClose={() => setZoomOpen(false)}
      />
    </Modal>
  );
}
