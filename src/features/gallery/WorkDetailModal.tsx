import { Fragment, useEffect, useRef, useState, useCallback } from 'react';
import { workTitle, workDesc } from '@/shared/i18n/i18n.ts';
import { youtubeIdFromUrl } from '@/shared/lib/youtube.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work } from '@/shared/core/types.ts';
import { dimensionParts, formatDimValue, type DimKey } from '@/features/gallery/dims.ts';
import Modal from '@/shared/ui/Modal.tsx';
import './WorkDetailModal.css';

// WorkDetailModal: the opened work card, demo layout.
// Up to 3 photos per work — a carousel INSIDE the detail card: arrows, dots,
// thumbnails, and swipe. Keyboard arrows change photos when multiple photos exist;
// with one photo, they navigate between works. Shift+←/→ is reserved for photo navigation.
// Dimensions use one line, e.g. "↔ 60 × ↕ 40 × ↗ 4 cm", with a title tooltip on each arrow.
// Props: work, t, lang, index, total (in its category), onPrev, onNext, onClose, onWant.
export interface WorkDetailModalProps {
  work: Work | null;
  t: Texts;
  lang: Lang;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onWant: (w: Work) => void;
}
type Photo = { image_url?: string; thumb_url?: string };
export default function WorkDetailModal(props: WorkDetailModalProps) {
  const { work, t, lang, index, total, onPrev, onNext, onClose, onWant } = props;
  // NEVER put the raw youtube_url from the database into href — a value
  // such as javascript:alert(1) would execute on click (React does not sanitize href).
  // Build the link only from a validated ID (11 characters, host from the allowlist);
  // invalid input means the link is not rendered at all.
  const ytId = youtubeIdFromUrl(work?.youtube_url || '');
  // Photos come from work_images; older works (before backfill) use the cover image.
  const photos: Photo[] = work?.images?.length
    ? work.images
    : work?.image_url
      ? [{ image_url: work.image_url, thumb_url: work.thumb_url }]
      : [];
  const [photoIdx, setPhotoIdx] = useState(0);
  // A new work starts with its first photo.
  useEffect(() => {
    setPhotoIdx(0);
  }, [work?.id]);
  const goPhoto = useCallback(
    (d: number) => {
      if (photos.length < 2) return;
      setPhotoIdx((i) => (i + d + photos.length) % photos.length);
    },
    [photos.length],
  );
  useEffect(() => {
    if (!work) return;
    const onKey = (e: KeyboardEvent) => {
      // Plain arrows mirror swipe: with multiple photos they change photos; with one photo they change works.
      // Shift+←/→ forces photo navigation and does nothing when the work has only one photo.
      if (e.key === 'ArrowLeft') {
        if (e.shiftKey || photos.length > 1) goPhoto(-1);
        else onPrev();
      }
      if (e.key === 'ArrowRight') {
        if (e.shiftKey || photos.length > 1) goPhoto(1);
        else onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [work, photos.length, onClose, onPrev, onNext, goPhoto]);
  // Swipe / mouse drag threshold: 40px. Ignore arrow buttons —
  // clicking them must not start a drag (closest('button') in onMouseDown).
  // With multiple photos, swipe changes photos; with one photo, it changes works,
  // just like keyboard arrows without Shift (left = next, right = previous).
  const dragX = useRef<number | null>(null);
  const swipeEnd = (x: number) => {
    if (dragX.current === null) return;
    const dx = x - dragX.current;
    dragX.current = null;
    if (photos.length > 1) {
      if (dx <= -40) goPhoto(1);
      else if (dx >= 40) goPhoto(-1);
    } else {
      if (dx <= -40) onNext();
      else if (dx >= 40) onPrev();
    }
  };
  if (!work) return null;
  const sold = work.status === 'sold';
  const dims = dimensionParts(work);
  const dimTitle = (key: DimKey) =>
    key === 'width' ? t.width : key === 'height' ? t.height : t.depth;
  const cur = photos[photoIdx];
  return (
    <Modal
      open={!!work}
      label={workTitle(work, lang)}
      className="workDetailOverlay"
      boxClassName="workDetailBox"
      onOverlayClick={onClose}
      onEscape={onClose}
    >
      <button className="closeBtn workDetailClose" aria-label={t.closeWindow} onClick={onClose}>
        ✕
      </button>
      <div
        className="workDetailMedia"
        onTouchStart={(e) => {
          dragX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => swipeEnd(e.changedTouches[0].clientX)}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragX.current = e.clientX;
        }}
        onMouseUp={(e) => swipeEnd(e.clientX)}
        onMouseLeave={() => {
          dragX.current = null;
        }}
      >
        {cur?.image_url ? (
          <img alt={workTitle(work, lang)} src={cur.image_url} draggable={false} />
        ) : (
          <div className="workDetailNoImg">{workTitle(work, lang)}</div>
        )}
        {photos.length > 1 && (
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
            <span className="carouselCounter">
              {photoIdx + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <>
          <div className="photoThumbs">
            {photos.map((p, i) => (
              <button
                key={i}
                className={i === photoIdx ? 'photoThumb active' : 'photoThumb'}
                aria-label={t.photoThumb.replace('{n}', String(i + 1))}
                onClick={() => setPhotoIdx(i)}
              >
                <img alt="" src={p.thumb_url || p.image_url} draggable={false} />
              </button>
            ))}
          </div>
          <div className="photoDots">
            {photos.map((_, i) => (
              <button
                key={i}
                className={i === photoIdx ? 'photoDot active' : 'photoDot'}
                aria-label={t.photoThumb.replace('{n}', String(i + 1))}
                onClick={() => setPhotoIdx(i)}
              />
            ))}
          </div>
        </>
      )}
      <div className="workDetailInfo">
        <div className="workDetailHead">
          <h2 className="workDetailTitle">{workTitle(work, lang)}</h2>
          <div className="workDetailPriceBox">
            {(!sold || work.price) && (
              <div className="workDetailPrice">{work.price || t.priceRequest}</div>
            )}
            {sold && <div className="statusSold">{t.sold}</div>}
          </div>
        </div>
        {dims.length === 0 ? (
          <div className="workDetailDims workDetailDimsEmpty">{t.sizeNotSpecified}</div>
        ) : (
          <div className="workDetailDims">
            {dims.map((p, i) => (
              <Fragment key={p.key}>
                {i > 0 && <span className="workDetailDimSep"> × </span>}
                <span className="workDetailDim" title={dimTitle(p.key)}>
                  {p.glyph} {formatDimValue(p.value)}
                </span>
              </Fragment>
            ))}
            <span className="workDetailDimUnit"> {t.unitCm}</span>
          </div>
        )}
        {workDesc(work, lang) && <p className="workDetailDesc">{workDesc(work, lang)}</p>}
        {ytId && (
          <a
            className="workDetailWatch"
            href={`https://www.youtube.com/watch?v=${ytId}`}
            target="_blank"
            rel="noreferrer"
          >
            <span className="ytIco">▶</span>
            {t.watch}
          </a>
        )}
        {!sold && (
          <button className="btnDark workDetailWant" onClick={() => onWant(work)}>
            {t.wantThis}
          </button>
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
    </Modal>
  );
}
