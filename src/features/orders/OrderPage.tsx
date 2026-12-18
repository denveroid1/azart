// Order page: form + direct contact. Extracted from App.tsx (12.8).
// Form state and submission live in useOrderForm; this component receives
// only values, setters, and callbacks.
import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { CATS, T, workTitle } from '@/shared/i18n/i18n.ts';
import type { Lang, OrderFormState, Work } from '@/shared/core/types.ts';
import { TURNSTILE_SITE_KEY } from '@/features/orders/turnstile.ts';
import type { OrderStatus } from '@/features/orders/useOrderForm.ts';
import { IcoFB, IcoHeart, IcoTG, IcoYT } from '@/shared/ui/icons.tsx';

type OrderPageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  publicWorks: Work[];
  favoriteIds: string[];
  order: OrderFormState;
  setOrder: Dispatch<SetStateAction<OrderFormState>>;
  orderStatus: OrderStatus | null;
  orderSending: boolean;
  orderSent: boolean;
  setOrderSent: Dispatch<SetStateAction<boolean>>;
  // { current } instead of RefObject: the installed @types/react expects a JSX ref
  // of type RefObject<HTMLDivElement> (current excludes null), while useRef<HTMLDivElement | null>
  // gives current: HTMLDivElement | null — TS2322. A structural type avoids this
  // without a cast; the callback ref below assigns the element directly.
  turnstileBoxRef: { current: HTMLDivElement | null };
  turnstileToken: string;
  turnstileFailed: boolean;
  submitOrder: (e: React.FormEvent) => void;
  copyEmail: () => void;
  copiedEmail: boolean;
  onOpenPrivacy: () => void;
};

export default function OrderPage({
  t,
  lang,
  publicWorks,
  favoriteIds,
  order,
  setOrder,
  orderStatus,
  orderSending,
  orderSent,
  setOrderSent,
  turnstileBoxRef,
  turnstileToken,
  turnstileFailed,
  submitOrder,
  copyEmail,
  copiedEmail,
  onOpenPrivacy,
}: OrderPageProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [workSearch, setWorkSearch] = useState('');
  const [workCategory, setWorkCategory] = useState('all');
  const selectedWork = publicWorks.find((w) => String(w.id) === String(order.workId));
  const faqItems = [
    { q: t.orderFaq1Q, a: t.orderFaq1A },
    { q: t.orderFaq2Q, a: t.orderFaq2A },
    { q: t.orderFaq3Q, a: t.orderFaq3A },
    { q: t.orderFaq4Q, a: t.orderFaq4A },
    { q: t.orderFaq5Q, a: t.orderFaq5A },
  ];
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const favoriteWorksInPicker = useMemo(
    () =>
      favoriteIds
        .map((id) => publicWorks.find((w) => String(w.id) === id))
        .filter((w): w is Work => Boolean(w)),
    [favoriteIds, publicWorks],
  );
  const visibleWorks = useMemo(() => {
    const query = workSearch.trim().toLocaleLowerCase();
    return publicWorks.filter((work) => {
      const matchesCategory = workCategory === 'all' || work.category === workCategory;
      const matchesSearch =
        !query ||
        workTitle(work, lang).toLocaleLowerCase().includes(query) ||
        (workTitle(work, lang === 'ru' ? 'en' : 'ru') || '').toLocaleLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [publicWorks, workCategory, workSearch, lang]);

  return (
    <>
      {orderSent && (
        <div className="orderSent">
          <span className="orderSentCheck">✓</span>
          <div className="orderSentText">
            <h2>{t.sent}</h2>
            <p>{t.sentNote}</p>
          </div>
          <button className="btnLight" onClick={() => setOrderSent(false)}>
            {t.newRequest}
          </button>
        </div>
      )}
      <section className="orderDemo">
        <>
          <div className="orderLeft">
            <div className="orderEyebrow">{t.orderEyebrow}</div>
            <h2>{t.orderTitle}</h2>
            <div className="orderRule"></div>
            <p className="orderLeftText">{t.orderLeftText}</p>

            <h3 className="orderLeftHow">{t.orderLeftHow}</h3>
            <ul className="orderHowList">
              <li>
                <span>✦</span>
                {t.orderHow1}
              </li>
              <li>
                <span>✦</span>
                {t.orderHow2}
              </li>
              <li>
                <span>✦</span>
                {t.orderHow3}
              </li>
              <li>
                <span>✦</span>
                {t.orderHow4}
              </li>
            </ul>
            <h3 className="orderLeftHow">{t.orderStepsTitle}</h3>
            <div className="orderSteps">
              <div>
                <b>1</b>
                <div>
                  <h4>{t.orderStep1}</h4>
                  <p>{t.orderStep1D}</p>
                </div>
              </div>
              <div>
                <b>2</b>
                <div>
                  <h4>{t.orderStep2}</h4>
                  <p>{t.orderStep2D}</p>
                </div>
              </div>
              <div>
                <b>3</b>
                <div>
                  <h4>{t.orderStep3}</h4>
                  <p>{t.orderStep3D}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="orderRight">
            <div className="orderFormHead">
              <h3>{t.orderFormTitle}</h3>
              <span className="orderSticker">✦ {t.orderNoObligation}</span>
            </div>
            <form className="orderFormDemo" onSubmit={submitOrder}>
              <label>{t.orderType}</label>
              <div className="orderTypePills">
                <button
                  type="button"
                  className={order.workId !== 'custom' ? 'active' : ''}
                  onClick={() => {
                    const firstAvailable =
                      publicWorks.find((w) => w.status !== 'sold') ?? publicWorks[0];
                    setOrder({
                      ...order,
                      workId: firstAvailable ? String(firstAvailable.id) : 'custom',
                    });
                  }}
                >
                  {t.wantThis}
                </button>
                <button
                  type="button"
                  className={order.workId === 'custom' ? 'active' : ''}
                  onClick={() => setOrder({ ...order, workId: 'custom' })}
                >
                  {t.custom}
                </button>
              </div>
              <div className="formRow2">
                <label>
                  {t.nameLabel}
                  <input
                    required
                    placeholder={t.namePh}
                    value={order.name}
                    onChange={(e) => setOrder({ ...order, name: e.target.value })}
                  />
                </label>
                <label>
                  {t.contactLabel}
                  <input
                    required
                    placeholder={t.contactPh}
                    value={order.contact}
                    onChange={(e) => setOrder({ ...order, contact: e.target.value })}
                  />
                </label>
              </div>
              {order.workId !== 'custom' && (
                <div className="orderWorkChoice">
                  <div className="orderWorkChoiceLabel">{t.workInterest}</div>
                  {selectedWork ? (
                    <div className="orderSelectedWork">
                      {selectedWork.thumb_url || selectedWork.image_url ? (
                        <img
                          src={selectedWork.thumb_url || selectedWork.image_url}
                          alt={workTitle(selectedWork, lang)}
                        />
                      ) : (
                        <div className="orderWorkPlaceholder">✦</div>
                      )}
                      <div className="orderSelectedWorkInfo">
                        <strong>{workTitle(selectedWork, lang)}</strong>
                        <span>{selectedWork.status === 'sold' ? t.sold : t.available}</span>
                        <span className="orderSelectedWorkPrice">
                          {selectedWork.price?.trim() || t.priceRequest}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="orderChangeWork"
                        onClick={() => setPickerOpen(true)}
                      >
                        {t.changeWork}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="orderChooseWork"
                      onClick={() => setPickerOpen(true)}
                    >
                      {t.chooseWork}
                    </button>
                  )}
                </div>
              )}
              {order.workId === 'custom' && (
                <div className="orderCustomHint">{t.customOrderHint}</div>
              )}
              {pickerOpen && (
                <div
                  className="orderPickerBackdrop"
                  role="presentation"
                  onMouseDown={(e) => {
                    if (e.target === e.currentTarget) setPickerOpen(false);
                  }}
                >
                  <section
                    className="orderPicker"
                    role="dialog"
                    aria-modal="true"
                    aria-label={t.chooseWork}
                  >
                    <div className="orderPickerHead">
                      <div>
                        <span>{t.workInterest}</span>
                        <h3>{t.chooseWork}</h3>
                      </div>
                      <button
                        type="button"
                        className="orderPickerClose"
                        aria-label={t.closeWindow}
                        onClick={() => setPickerOpen(false)}
                      >
                        ×
                      </button>
                    </div>
                    <input
                      className="orderPickerSearch"
                      type="search"
                      value={workSearch}
                      onChange={(e) => setWorkSearch(e.target.value)}
                      placeholder={t.searchPlaceholder}
                    />
                    <div className="orderPickerCategories">
                      <button
                        type="button"
                        className={workCategory === 'all' ? 'active' : ''}
                        onClick={() => setWorkCategory('all')}
                      >
                        {t.all}
                      </button>
                      {CATS.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          className={workCategory === category.id ? 'active' : ''}
                          onClick={() => setWorkCategory(category.id)}
                        >
                          {lang === 'ru' ? category.ru : category.en}
                        </button>
                      ))}
                    </div>
                    {favoriteWorksInPicker.length > 0 &&
                      workCategory === 'all' &&
                      !workSearch.trim() && (
                        <div className="orderPickerFavSection">
                          <div className="orderPickerFavLabel">
                            <IcoHeart filled />
                            <span>{t.favoritesPickerTitle}</span>
                          </div>
                          <div className="orderPickerFavRow">
                            {favoriteWorksInPicker.map((work) => (
                              <button
                                key={work.id}
                                type="button"
                                className={`orderPickerFavChip ${String(work.id) === String(order.workId) ? 'selected' : ''}`}
                                onClick={() => {
                                  setOrder({
                                    ...order,
                                    workId: String(work.id),
                                    work: workTitle(work, lang),
                                  });
                                  setPickerOpen(false);
                                }}
                              >
                                {(work.thumb_url || work.image_url) && (
                                  <img
                                    src={work.thumb_url || work.image_url}
                                    alt=""
                                    loading="lazy"
                                  />
                                )}
                                <span>{workTitle(work, lang)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    <div className="orderPickerGrid">
                      {visibleWorks.map((work) => (
                        <button
                          key={work.id}
                          type="button"
                          className={`orderPickerCard ${String(work.id) === String(order.workId) ? 'selected' : ''}`}
                          onClick={() => {
                            setOrder({
                              ...order,
                              workId: String(work.id),
                              work: workTitle(work, lang),
                            });
                            setPickerOpen(false);
                          }}
                        >
                          {work.thumb_url || work.image_url ? (
                            <img src={work.thumb_url || work.image_url} alt="" loading="lazy" />
                          ) : (
                            <span className="orderWorkPlaceholder">✦</span>
                          )}
                          <span className="orderPickerCardTitle">
                            {favoriteSet.has(String(work.id)) && (
                              <span className="orderPickerFavDot" aria-label={t.favoritesInList}>
                                <IcoHeart filled />
                              </span>
                            )}
                            {workTitle(work, lang)}
                          </span>
                          <span className="orderPickerCardMeta">
                            {work.status === 'sold' ? t.sold : t.available}
                            <span>{work.price?.trim() || t.priceRequest}</span>
                          </span>
                        </button>
                      ))}
                      {visibleWorks.length === 0 && (
                        <p className="orderPickerEmpty">{t.noWorksForFilters}</p>
                      )}
                    </div>
                  </section>
                </div>
              )}

              <label>
                {t.wishes}
                <textarea
                  placeholder={t.wishesPh}
                  value={order.message}
                  onChange={(e) => setOrder({ ...order, message: e.target.value })}
                />
              </label>
              {order.workId === 'custom' && (
                <label>
                  {t.budget}
                  <input
                    placeholder={t.budgetPh}
                    value={order.budget}
                    onChange={(e) => setOrder({ ...order, budget: e.target.value })}
                  />
                </label>
              )}
              {TURNSTILE_SITE_KEY ? (
                <div className="turnstileWrap">
                  <div
                    ref={(el) => {
                      turnstileBoxRef.current = el;
                    }}
                  />
                </div>
              ) : null}
              <button
                type="submit"
                className="btnDark btnSubmit"
                disabled={
                  orderSending || (!!TURNSTILE_SITE_KEY && !turnstileToken && !turnstileFailed)
                }
              >
                {orderSending ? t.sending : t.send}
              </button>
              <p className="orderSentNote">{t.orderSentNote}</p>
              <p className="orderPrivacyNote">
                {t.orderPrivacyBefore}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPrivacy();
                  }}
                >
                  {t.orderPrivacyLink}
                </a>
                .
              </p>
              {orderStatus && (
                <div className={`orderStatus ${orderStatus.type}`}>{orderStatus.text}</div>
              )}
            </form>
          </div>
        </>
      </section>
      <section className="orderFaq" aria-labelledby="order-faq-title">
        <div className="orderFaqHead">
          <div className="orderEyebrow">FAQ</div>
          <h3 id="order-faq-title">{t.orderFaqTitle}</h3>
          <p>{t.orderFaqSub}</p>
        </div>
        <div className="orderFaqList">
          {faqItems.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q} className={`orderFaqItem${expanded ? ' open' : ''}`}>
                <button
                  type="button"
                  className="orderFaqTrigger"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq((cur) => (cur === idx ? null : idx))}
                >
                  <span>{item.q}</span>
                  <span className="orderFaqToggle" aria-hidden="true">
                    {expanded ? '−' : '+'}
                  </span>
                </button>
                {expanded && <div className="orderFaqAnswer">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
      <div className="orderDirect">
        <div>
          <div className="orderDirectKicker">{t.orderDirectKicker}</div>
          <h3>{t.orderDirectTitle}</h3>
          <p>{t.orderDirectText}</p>
        </div>
        <div className="orderDirectBtns">
          <button className="btnLight" onClick={copyEmail}>
            {copiedEmail ? t.emailCopied : '✉ ' + t.writeAnna}
          </button>
          <a
            className="orderIconBtn"
            href="https://www.facebook.com/AnnaZubarart/"
            target="_blank"
            rel="noreferrer"
            aria-label="Facebook"
          >
            <IcoFB />
          </a>
          <a
            className="orderIconBtn"
            href="https://t.me/AZart_painting"
            target="_blank"
            rel="noreferrer"
            aria-label="Telegram"
          >
            <IcoTG />
          </a>
          <a
            className="orderIconBtn"
            href="https://www.youtube.com/@AnnaZubarart"
            target="_blank"
            rel="noreferrer"
            aria-label="YouTube"
          >
            <IcoYT />
          </a>
        </div>
      </div>
    </>
  );
}
