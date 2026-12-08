// Order form + Turnstile. Extracted from App.tsx (12.8).
// Owns form fields, submission status, CAPTCHA, and email copying.
// The Turnstile widget is rendered only when the order page is active
// (active) — in App, this means page === 'order'.
// Submission itself (validation, idempotency key, Edge Function call, response parsing) lives
// in orderSubmit.ts (12.10.3) and is covered by tests; this file handles React state only:
// the hook applies the submitOrderRequest result to status, CAPTCHA, and form state.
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

// Actual values are 'err' | 'info' (CSS classes .orderStatus.err/.info).
// 'error'/'success' are never assigned in the code and are intentionally excluded from the union.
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
    loadTurnstileScript()
      .then(() => {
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
      })
      .catch(() => {
        // Turnstile is unavailable — submitOrder will report it.
        setTurnstileFailed(true);
      });
    return () => {
      cancelled = true;
      const w = getTurnstileApi();
      if (w && turnstileWidgetRef.current) {
        try {
          w.remove(turnstileWidgetRef.current);
        } catch {
          // remove() on unmount: the widget is removed together
          // with its container, so there is no second remove and no leak.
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

  // Reset CAPTCHA after ANY error (and after success, below).
  // Turnstile tokens are single-use: if submission fails (network, 500, expired token),
  // retrying with the old token would return 403. Reset it so the retry gets a fresh token.
  function resetTurnstile() {
    setTurnstileToken('');
    const w = getTurnstileApi();
    if (w && turnstileWidgetRef.current) {
      try {
        w.reset(turnstileWidgetRef.current);
      } catch {
        // reset() failed (the widget has already been removed): the token has already been reset
        // in state above, and submission without a token is blocked —
        // the stale token will not be sent.
      }
    }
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
        turnstileToken,
        keyState: orderKeyRef.current,
        makeKey: makeOrderKey,
        invoke,
        email: getEmail(),
      });
      orderKeyRef.current = res.keyState;
      // Turnstile tokens are single-use: after a submission reaches the server (success or any
      // error), retrying with the old token would return 403. Reset it so the retry gets a fresh token.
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
        // Copy failed (clipboard permission unavailable): the address is visible next to
        // the button and can be selected manually; "Copied" is only
        // a transient confirmation that the button was clicked.
      });
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), COPIED_EMAIL_RESET_MS);
  }

  // Reset status when leaving the page (goTo in App).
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
