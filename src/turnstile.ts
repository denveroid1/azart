// Cloudflare Turnstile — загрузка скрипта виджета и ключ сайта.
// Вынесено из App.tsx. window/document — параметры с дефолтами:
// в приложении вызов без аргументов, в тестах передаётся fake-окружение.
// Кэш промисов — WeakMap по window: каждый window (включая fake в тестах)
// получает свой промис, сброса кэша для тестов не нужно.
export type TurnstileApi = { render: (el: HTMLElement, opts: Record<string, unknown>) => string; reset: (widgetId: string) => void; remove: (widgetId: string) => void; };

// Без VITE_TURNSTILE_SITE_KEY виджет не показывается,
// а Edge Function пропускает проверку (режим настройки).
// import.meta.env есть только под Vite; под Node (npm test) его нет, и прямое
// import.meta.env.VITE_TURNSTILE_SITE_KEY падает с TypeError при импорте модуля.
// typeof-гвард: Vite при сборке статически подставляет объект env, поэтому
// ветка с чтением ключа в бандле остаётся, а под Node берётся ''.
export const TURNSTILE_SITE_KEY =
  typeof import.meta.env === 'object'
    ? (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''
    : '';

type TurnstileWindow = Window & { turnstile?: TurnstileApi };

export function getTurnstileApi(win: TurnstileWindow = window): TurnstileApi | undefined {
  return win.turnstile;
}

const scriptPromises = new WeakMap<object, Promise<void>>();

export function loadTurnstileScript(win: TurnstileWindow = window, doc: Document = document): Promise<void> {
  if (win.turnstile) return Promise.resolve();
  const cached = scriptPromises.get(win);
  if (cached) return cached;
  const p = new Promise<void>((resolve, reject) => {
    const s = doc.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('turnstile load failed'));
    doc.head.appendChild(s);
  });
  scriptPromises.set(win, p);
  return p;
}
