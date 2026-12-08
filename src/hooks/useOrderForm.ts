// Форма заказа + Turnstile. Вынесено из App.tsx (12.8).
// Владеет полями формы, статусом отправки, капчей и копированием email.
// Виджет Turnstile рендерится, только когда открыта страница заказа
// (active) — в App это page === 'order'.
// Сама отправка (проверки, idempotency-ключ, вызов Edge Function, разбор ответа) —
// в orderSubmit.ts (12.10.3), покрыта тестами; здесь только React-состояние:
// хук применяет результат submitOrderRequest к статусу, капче и форме.
import { useEffect, useRef, useState } from 'react';
import type { Lang, OrderFormState, Work } from '../types.ts';
import { supabase, isSupabaseConfigured } from '../supabaseClient.ts';
import { workTitle } from '../i18n.ts';
import { TURNSTILE_SITE_KEY, getTurnstileApi, loadTurnstileScript } from '../turnstile.ts';
import { navigate } from '../router.ts';
import { COPIED_EMAIL_RESET_MS } from '../config.ts';
import {
  EMPTY_ORDER,
  formatOrderFailure,
  makeOrderKey,
  submitOrderRequest,
  type OrderInvoke,
  type OrderKeyState,
} from '../orderSubmit.ts';

// Реальные значения — 'err' | 'info' (CSS-классы .orderStatus.err/.info).
// 'error'/'success' в коде нигде не ставятся — в union их нет намеренно.
export type OrderStatus = { type: 'err' | 'info'; text: string };

const getEmail = () => ['azart', 'annazubar'].join('') + '@' + ['gmail', '.com'].join('');

type OrderT = {
  fillNameContact: string;
  captchaRequired: string;
  custom: string;
  orderFunctionDown: string;
  mailDraft: string;
  orderFailed: string;
};

export function useOrderForm({
  t,
  lang,
  works,
  active,
}: {
  t: OrderT;
  lang: Lang;
  works: Work[];
  active: boolean;
}) {
  const [order, setOrder] = useState<OrderFormState>(EMPTY_ORDER);
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);
  const [orderSending, setOrderSending] = useState(false);
  const [orderSent, setOrderSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const orderKeyRef = useRef<OrderKeyState>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const turnstileBoxRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadTurnstileScript().then(() => {
      if (cancelled) return;
      const w = getTurnstileApi();
      const el = turnstileBoxRef.current;
      if (!w || !el || turnstileWidgetRef.current) return;
      turnstileWidgetRef.current = w.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'light',
        size: 'flexible',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      });
    }).catch(() => {
      // Turnstile недоступен — submitOrder сообщит об этом.
      setTurnstileFailed(true);
    });
    return () => {
      cancelled = true;
      const w = getTurnstileApi();
      if (w && turnstileWidgetRef.current) {
        try {
          w.remove(turnstileWidgetRef.current);
        } catch {
          // remove() при размонтировании: виджет и так уходит вместе
          // с контейнером, повторного remove не будет, утечки нет.
        }
        turnstileWidgetRef.current = null;
      }
    };
  }, [active]);

  function openOrder(w?: Work) {
    if (w) {
      setOrder((o) => ({ ...o, workId: String(w.id), work: workTitle(w, lang) }));
    } else {
      setOrder((o) => ({ ...o, workId: 'custom', work: '' }));
    }
    setOrderStatus(null);
    setOrderSent(false);
    navigate('/order');
    window.scrollTo(0, 0);
  }

  // Сброс капчи после ЛЮБОЙ ошибки (и после успеха — ниже).
  // Токен Turnstile одноразовый: если отправка упала (сеть, 500, истёкший токен),
  // повтор со старым токеном получил бы 403. Сбрасываем — повтор получит свежий токен.
  function resetTurnstile() {
    setTurnstileToken('');
    const w = getTurnstileApi();
    if (w && turnstileWidgetRef.current) {
      try {
        w.reset(turnstileWidgetRef.current);
      } catch {
        // reset() не удался (виджет уже удалён): токен уже сброшен
        // в состоянии выше, а отправка без токена заблокирована —
        // устаревший токен никуда не уйдёт.
      }
    }
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setOrderStatus(null);
    setOrderSending(true);
    try {
      // Edge Function — единственный путь заявки (прямой INSERT закрыт RLS).
      // Без настроенного Supabase invoke = null, и остаётся mailto-черновик.
      const sb = isSupabaseConfigured ? supabase : null;
      const invoke: OrderInvoke | null = sb
        ? (name, opts) => sb.functions.invoke(name, opts)
        : null;
      const res = await submitOrderRequest({
        order,
        works,
        lang,
        customLabel: t.custom,
        titleOf: (w) => workTitle(w, lang),
        captchaConfigured: Boolean(TURNSTILE_SITE_KEY),
        turnstileToken,
        keyState: orderKeyRef.current,
        makeKey: makeOrderKey,
        invoke,
        email: getEmail(),
      });
      orderKeyRef.current = res.keyState;
      // Токен Turnstile одноразовый: после отправки, дошедшей до сервера (успех или любая
      // ошибка), повтор со старым токеном получил бы 403 — сбрасываем, повтор получит свежий.
      if ('resetCaptcha' in res && res.resetCaptcha) resetTurnstile();
      switch (res.kind) {
        case 'invalid':
          setOrderStatus({ type: 'err', text: t[res.reason] });
          break;
        case 'sent':
          setOrderStatus(null);
          setOrderSent(true);
          setOrder(EMPTY_ORDER);
          break;
        case 'mailto':
          window.location.href = res.href;
          setOrderStatus({
            type: 'info',
            text: res.why === 'functionDown' ? t.orderFunctionDown : t.mailDraft,
          });
          break;
        case 'failed':
          setOrderStatus({ type: 'err', text: formatOrderFailure(t.orderFailed, res) });
          break;
      }
    } finally {
      setOrderSending(false);
    }
  }

  function copyEmail() {
    const em = getEmail();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(em).catch(() => {
        // Копия не удалась (нет разрешения на буфер): адрес виден рядом
        // с кнопкой, пользователь выделит его вручную, а «Скопировано» —
        // лишь transient-подтверждение нажатия.
      });
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), COPIED_EMAIL_RESET_MS);
  }

  // Сброс статуса при уходе со страницы (goTo в App).
  function clearStatus() {
    setOrderStatus(null);
    setOrderSent(false);
  }

  return {
    order,
    setOrder,
    orderStatus,
    orderSending,
    orderSent,
    setOrderSent,
    copiedEmail,
    turnstileToken,
    turnstileFailed,
    turnstileBoxRef,
    resetTurnstile,
    openOrder,
    submitOrder,
    copyEmail,
    clearStatus,
  };
}
