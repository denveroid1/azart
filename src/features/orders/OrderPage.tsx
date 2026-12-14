// Order page: form + direct contact. Extracted from App.tsx (12.8).
// Form state and submission live in useOrderForm; this component receives
// only values, setters, and callbacks.
import type { Dispatch, SetStateAction } from 'react';
import { T, workTitle } from '@/shared/i18n/i18n.ts';
import type { Lang, OrderFormState, Work } from '@/shared/core/types.ts';
import { TURNSTILE_SITE_KEY } from '@/features/orders/turnstile.ts';
import type { OrderStatus } from '@/features/orders/useOrderForm.ts';
import { IcoFB, IcoTG, IcoYT } from '@/shared/ui/icons.tsx';

type OrderPageProps = {
  t: (typeof T)[Lang];
  lang: Lang;
  publicWorks: Work[];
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
};

export default function OrderPage({
  t,
  lang,
  publicWorks,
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
}: OrderPageProps) {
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
              <label>
                {t.workInterest}
                <select
                  value={order.workId}
                  onChange={(e) => setOrder({ ...order, workId: e.target.value })}
                >
                  <option value="custom">{t.custom}</option>
                  {publicWorks.map((w) => (
                    <option key={w.id} value={w.id}>
                      {workTitle(w, lang)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                {t.wishes}
                <textarea
                  placeholder={t.wishesPh}
                  value={order.message}
                  onChange={(e) => setOrder({ ...order, message: e.target.value })}
                />
              </label>
              <label>
                {t.budget}
                <input
                  placeholder={t.budgetPh}
                  value={order.budget}
                  onChange={(e) => setOrder({ ...order, budget: e.target.value })}
                />
              </label>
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
              {orderStatus && (
                <div className={`orderStatus ${orderStatus.type}`}>{orderStatus.text}</div>
              )}
            </form>
          </div>
        </>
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
