// Cloudflare Turnstile — widget script loading and site key.
// Extracted from App.tsx. window/document are parameters with defaults:
// the app calls it without arguments; tests pass a fake environment.
// Promise cache is a WeakMap keyed by window: each window (including test fakes)
// gets its own promise, so tests do not need to reset the cache.
export type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

// Without VITE_TURNSTILE_SITE_KEY, the widget is not displayed,
// and the Edge Function skips verification (setup mode).
// import.meta.env exists only under Vite; it is unavailable in Node (npm test), so direct
// access to import.meta.env.VITE_TURNSTILE_SITE_KEY throws a TypeError when the module is imported.
// Use a typeof guard: Vite statically injects the env object at build time, so
// the key-reading branch remains in the bundle, while Node uses ''.
export const TURNSTILE_SITE_KEY =
  typeof import.meta.env === 'object'
    ? (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''
    : '';

type TurnstileWindow = Window & { turnstile?: TurnstileApi };

export function getTurnstileApi(win: TurnstileWindow = window): TurnstileApi | undefined {
  return win.turnstile;
}

const scriptPromises = new WeakMap<object, Promise<void>>();

export function loadTurnstileScript(
  win: TurnstileWindow = window,
  doc: Document = document,
): Promise<void> {
  if (win.turnstile) return Promise.resolve();
  const cached = scriptPromises.get(win);
  if (cached) return cached;
  const p = new Promise<void>((resolve, reject) => {
    const s = doc.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => {
      s.remove();
      reject(new Error('turnstile load failed'));
    };
    doc.head.appendChild(s);
  });
  let cachedPromise: Promise<void>;
  cachedPromise = p.catch((error: unknown) => {
    if (scriptPromises.get(win) === cachedPromise) scriptPromises.delete(win);
    throw error;
  });
  scriptPromises.set(win, cachedPromise);
  return cachedPromise;
}
