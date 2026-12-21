// Order form. Extracted from App.tsx (12.8).
// Owns form fields, submission status, and email copying; the CAPTCHA widget lives in
// useTurnstile (12.11.2) and is rendered only when the order page is active
// (active) — in App, this means page === 'order'.
// Submission itself (validation, idempotency key, Edge Function call, response parsing) lives
// in orderSubmit.ts (12.10.3) and is covered by tests; this file handles React state only:
// the hook applies the submitOrderRequest result to status, CAPTCHA, and form state.
import { useRef, useState } from 'react';
import type { Lang, OrderFormState, Work } from '@/shared/core/types.ts';
import { supabase, isSupabaseConfigured } from '@/data/supabase/supabaseClient.ts';
import { workTitle } from '@/shared/i18n/i18n.ts';
import { TURNSTILE_SITE_KEY } from '@/features/orders/turnstile.ts';
import { useTurnstile } from '@/features/orders/useTurnstile.ts';
import { navigate } from '@/shared/routing/router.ts';
import { COPIED_EMAIL_RESET_MS } from '@/shared/core/config.ts';
import { buildFavoritesOrderMessage } from '@/data/favorites/favorites.ts';
import type { SiteCurrency } from '@/shared/lib/price.ts';
import {
  EMPTY_ORDER,
  buildSimilarOrderMessage,
  formatOrderFailure,
  makeOrderKey,
  submitOrderRequest,
  type OrderInvoke,
  type OrderKeyState,
} from '@/features/orders/orderSubmit.ts';

// Actual values are 'err' | 'info' (CSS classes .orderStatus.err/.info).
// 'error'/'success' are never assigned in the code and are intentionally excluded from the union.
export type OrderStatus = { type: 'err' | 'info'; text: string };

const getEmail = () => ['azart', 'annazubar'].join('') + '@' + ['gmail', '.com'].join('');

type OrderT = {
  fillNameContact: string;
  captchaRequired: string;
  custom: string;
  orderSimilarMsg: string;
  orderSimilarMsgUntitled: string;
  orderFunctionDown: string;
  mailDraft: string;
  orderFailed: string;
  available: string;
  sold: string;
  priceRequest: string;
  favoritesOrderHeader: string;
};

export function useOrderForm({
  t,
  lang,
  currency,
  works,
  active,
}: {
  t: OrderT;
  lang: Lang;
  currency: SiteCurrency;
  works: Work[];
  active: boolean;
}) {
  const [order, setOrder] = useState<OrderFormState>(EMPTY_ORDER);
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);
  const [orderSending, setOrderSending] = useState(false);
  const [orderSent, setOrderSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copyEmailError, setCopyEmailError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orderKeyRef = useRef<OrderKeyState>(null);
  const autoMessageRef = useRef('');
  const turnstile = useTurnstile(active, lang);

  function openOrder(w?: Work, opts?: { similar?: boolean; favorites?: Work[] }) {
    const favs = opts?.favorites;
    if (favs && favs.length === 1) {
      const single = favs[0];
      openOrder(single, { similar: single.status === 'sold' });
      return;
    }
    if (favs && favs.length > 1) {
      const nextMsg = buildFavoritesOrderMessage({
        works: favs,
        lang,
        currency,
        header: t.favoritesOrderHeader,
        availableLabel: t.available,
        soldLabel: t.sold,
        priceRequestLabel: t.priceRequest,
      });
      setOrder((o) => ({
        ...o,
        workId: 'custom',
        work: '',
        message: !o.message.trim() || o.message === autoMessageRef.current ? nextMsg : o.message,
      }));
      autoMessageRef.current = nextMsg;
    } else if (w && opts?.similar) {
      const nextMsg = buildSimilarOrderMessage(
        workTitle(w, lang),
        t.orderSimilarMsg,
        t.orderSimilarMsgUntitled,
      );
      setOrder((o) => ({
        ...o,
        workId: 'custom',
        work: '',
        message: !o.message.trim() || o.message === autoMessageRef.current ? nextMsg : o.message,
      }));
      autoMessageRef.current = nextMsg;
    } else if (w) {
      setOrder((o) => ({
        ...o,
        workId: String(w.id),
        work: workTitle(w, lang),
        message: o.message === autoMessageRef.current ? '' : o.message,
      }));
      autoMessageRef.current = '';
    } else {
      setOrder((o) => ({
        ...o,
        workId: 'custom',
        work: '',
        message: o.message === autoMessageRef.current ? '' : o.message,
      }));
      autoMessageRef.current = '';
    }
    setOrderStatus(null);
    setOrderSent(false);
    navigate('/order');
    window.scrollTo(0, 0);
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    setOrderStatus(null);
    setOrderSending(true);
    try {
      // The Edge Function is the only order submission path (direct INSERT is blocked by RLS).
      // Without configured Supabase, invoke = null and only a mailto draft is available.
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
        turnstileToken: turnstile.token,
        keyState: orderKeyRef.current,
        makeKey: makeOrderKey,
        invoke,
        email: getEmail(),
      });
      orderKeyRef.current = res.keyState;
      // Turnstile tokens are single-use: after a submission reaches the server (success or any
      // error), retrying with the old token would return 403. Reset it so the retry gets a fresh token.
      if ('resetCaptcha' in res && res.resetCaptcha) turnstile.reset();
      switch (res.kind) {
        case 'invalid':
          setOrderStatus({ type: 'err', text: t[res.reason] });
          break;
        case 'sent':
          setOrderStatus(null);
          setOrderSent(true);
          autoMessageRef.current = '';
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
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    const handleFailure = () => {
      setCopiedEmail(false);
      setCopyEmailError(em);
    };
    if (!navigator.clipboard?.writeText) {
      handleFailure();
      return;
    }
    navigator.clipboard.writeText(em).then(() => {
      setCopyEmailError(null);
      setCopiedEmail(true);
      copyTimerRef.current = setTimeout(() => {
        setCopiedEmail(false);
        copyTimerRef.current = null;
      }, COPIED_EMAIL_RESET_MS);
    }, handleFailure);
  }

  // Reset status when leaving the page (goTo in App).
  function clearStatus() {
    setOrderStatus(null);
    setOrderSent(false);
    setCopyEmailError(null);
  }

  return {
    order,
    setOrder,
    orderStatus,
    orderSending,
    orderSent,
    setOrderSent,
    copiedEmail,
    copyEmailError,
    turnstileToken: turnstile.token,
    turnstileFailed: turnstile.failed,
    turnstileBoxRef: turnstile.boxRef,
    resetTurnstile: turnstile.reset,
    openOrder,
    submitOrder,
    copyEmail,
    clearStatus,
  };
}
