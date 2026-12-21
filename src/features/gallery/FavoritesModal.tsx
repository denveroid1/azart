import { useEffect, useState } from 'react';
import type { Lang, Work } from '@/shared/core/types.ts';
import { formatPrice, type SiteCurrency } from '@/shared/lib/price.ts';
import { T, workTitle } from '@/shared/i18n/i18n.ts';
import Modal from '@/shared/ui/Modal.tsx';
import { IcoCheck, IcoHeart, IcoShare } from '@/shared/ui/icons.tsx';
import { buildFavoritesShareUrl } from '@/data/favorites/favorites.ts';
import { browserShareNavigator, shareWorkLink } from '@/features/gallery/shareWork.ts';
import './FavoritesModal.css';

interface FavoritesModalProps {
  open: boolean;
  works: Work[];
  isViewingShared: boolean;
  t: (typeof T)[Lang];
  lang: Lang;
  currency: SiteCurrency;
  onClose: () => void;
  onOpenWork: (w: Work) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onSaveShared: () => void;
  onDiscuss: (works: Work[]) => void;
}

export default function FavoritesModal({
  open,
  works,
  isViewingShared,
  t,
  lang,
  currency,
  onClose,
  onOpenWork,
  onRemove,
  onClear,
  onSaveShared,
  onDiscuss,
}: FavoritesModalProps) {
  const [shareFeedback, setShareFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    setShareFeedback('idle');
  }, [open, works.length, isViewingShared]);

  async function handleShare() {
    if (works.length === 0) return;
    const url = buildFavoritesShareUrl(
      window.location.origin,
      works.map((w) => String(w.id)),
    );
    const title = isViewingShared ? t.favoritesSharedTitle : t.favoritesTitle;
    const nav = browserShareNavigator();
    const outcome = await shareWorkLink({ url, title, navigatorObj: nav });
    if (outcome === 'copied') {
      setShareFeedback('copied');
      window.setTimeout(() => setShareFeedback('idle'), 2200);
    } else if (outcome === 'failed') {
      setShareFeedback('failed');
      window.setTimeout(() => setShareFeedback('idle'), 2500);
    }
  }

  const title = isViewingShared ? t.favoritesSharedTitle : t.favoritesTitle;
  const subtitle = isViewingShared
    ? t.favoritesSharedNote
    : t.favoritesCount.replace('{n}', String(works.length));

  const shareLabel =
    shareFeedback === 'copied'
      ? t.linkCopied
      : shareFeedback === 'failed'
        ? t.shareFailed
        : t.favoritesShare;

  return (
    <Modal
      open={open}
      label={title}
      boxClassName="favModalBox"
      onOverlayClick={onClose}
      onEscape={onClose}
    >
      <div className="favModalHead">
        <div>
          <h2>{title}</h2>
          {works.length > 0 && <p className="favModalCount">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="favModalClose"
          aria-label={t.closeWindow}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="favModalBody">
        {works.length === 0 ? (
          <p className="favModalEmpty">{t.favoritesEmpty}</p>
        ) : (
          <>
            <div className="favList">
              {works.map((w) => {
                const name = workTitle(w, lang);
                const thumb = w.thumb_url || w.image_url;
                return (
                  <div className="favRow" key={w.id}>
                    <button
                      type="button"
                      className="favRowMain"
                      onClick={() => {
                        onClose();
                        onOpenWork(w);
                      }}
                    >
                      <div className="favRowThumb">
                        {thumb ? (
                          <img src={thumb} alt={name} draggable={false} />
                        ) : (
                          <span>{name.slice(0, 1) || '✦'}</span>
                        )}
                      </div>
                      <div className="favRowInfo">
                        <div className="favRowTitle">{name}</div>
                        <div className="favRowMeta">
                          {(() => {
                            const priceText = formatPrice(w.price, currency, lang);
                            if (w.status === 'sold') {
                              return (
                                <>
                                  {priceText && (
                                    <span className="favRowPriceMuted">{priceText}</span>
                                  )}
                                  <span className="favRowSold">
                                    <span className="catStatusDot" aria-hidden="true"></span>
                                    {t.sold}
                                  </span>
                                </>
                              );
                            }
                            return priceText ? (
                              <span className="favRowPrice">{priceText}</span>
                            ) : (
                              <span className="favRowPriceReq">{t.priceRequest}</span>
                            );
                          })()}
                        </div>
                      </div>
                    </button>
                    {!isViewingShared && (
                      <button
                        type="button"
                        className="favRowRemove"
                        aria-label={t.favoritesRemove}
                        title={t.favoritesRemove}
                        onClick={() => onRemove(String(w.id))}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="favModalFooter">
              <button
                type="button"
                className="btnDark favDiscussBtn"
                onClick={() => {
                  onClose();
                  onDiscuss(works);
                }}
              >
                {t.favoritesDiscuss}
              </button>
              <div className="favModalSecondary">
                <button
                  type="button"
                  className={`favShareBtn${shareFeedback === 'copied' ? ' copied' : shareFeedback === 'failed' ? ' failed' : ''}`}
                  onClick={handleShare}
                >
                  {shareFeedback === 'copied' ? <IcoCheck /> : <IcoShare />}
                  <span>{shareLabel}</span>
                </button>
                {isViewingShared ? (
                  <button type="button" className="favSaveSharedBtn" onClick={onSaveShared}>
                    <IcoHeart filled />
                    <span>{t.favoritesSaveShared}</span>
                  </button>
                ) : (
                  <button type="button" className="favGhostBtn" onClick={onClear}>
                    {t.favoritesClear}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
