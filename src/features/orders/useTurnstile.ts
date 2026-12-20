// Cloudflare Turnstile widget lifecycle. Extracted from useOrderForm (12.11.2).
// Owns the widget container ref, the single-use token, and the "script unavailable" flag.
// The widget is rendered only while `active` is true (in App: the order page is open) and
// only when VITE_TURNSTILE_SITE_KEY is set; without a key nothing is loaded or rendered,
// and the Edge Function skips verification (setup mode).
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/shared/core/types.ts';
import {
  TURNSTILE_SITE_KEY,
  getTurnstileApi,
  loadTurnstileScript,
} from '@/features/orders/turnstile.ts';

export function useTurnstile(active: boolean, lang: Lang) {
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    setToken('');
    loadTurnstileScript()
      .then(() => {
        if (cancelled) return;
        const w = getTurnstileApi();
        const el = boxRef.current;
        if (!w || !el || widgetRef.current) return;
        widgetRef.current = w.render(el, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'light',
          size: 'flexible',
          language: lang,
          action: 'order',
          callback: (value: string) => setToken(value),
          'expired-callback': () => setToken(''),
        });
      })
      .catch(() => {
        // Turnstile is unavailable — submitOrder will report it.
        setFailed(true);
      });
    return () => {
      cancelled = true;
      const w = getTurnstileApi();
      if (w && widgetRef.current) {
        try {
          w.remove(widgetRef.current);
        } catch {
          // remove() on unmount: the widget is removed together
          // with its container, so there is no second remove and no leak.
        }
        widgetRef.current = null;
      }
    };
  }, [active, lang]);

  // Reset CAPTCHA after ANY error (and after success).
  // Turnstile tokens are single-use: if submission fails (network, 500, expired token),
  // retrying with the old token would return 403. Reset it so the retry gets a fresh token.
  function reset() {
    setToken('');
    const w = getTurnstileApi();
    if (w && widgetRef.current) {
      try {
        w.reset(widgetRef.current);
      } catch {
        // reset() failed (the widget has already been removed): the token has already been reset
        // in state above, and submission without a token is blocked —
        // the stale token will not be sent.
      }
    }
  }

  return { token, failed, boxRef, reset };
}
