// Отправка заявки: чистая логика из useOrderForm (12.10.3).
// Хук остался тонкой обёрткой над React-состоянием (поля, статус, капча),
// а всё, что можно сломать, живёт здесь и покрыто тестами orderSubmit.test.ts:
// проверка полей и капчи, idempotency-ключ, вызов Edge Function, разбор ответа.
//
// Edge Function — единственный путь заявки: прямой INSERT в order_requests закрыт RLS.
// Результат — данные (SubmitOrderResult), а не побочные эффекты: что показать
// пользователю, нужно ли сбросить капчу и какой ключ запомнить, решает хук по результату.
//
// Idempotency-ключ: один на неизменённую форму. Если ответ функции потерялся
// по сети, повтор той же формы шлёт тот же ключ, и сервер возвращает уже
// сохранённую заявку вместо второй. Правка полей — новый ключ. Ключ сбрасывается
// только после успеха.
import type { Lang, OrderFormState, Work } from './types.ts';
import { errorMessage, httpStatusOf } from './errors.ts';

export const EMPTY_ORDER: OrderFormState = {
  name: '',
  contact: '',
  workId: 'custom',
  work: '',
  message: '',
  budget: '',
};

export type OrderKeyState = { key: string; snapshot: string } | null;

// Минимальный интерфейс supabase.functions.invoke: настоящий клиент в браузере,
// fake в тестах. body — объект, как требует FunctionInvokeOptions.
export type OrderInvoke = (
  name: string,
  opts: { body: Record<string, unknown> },
) => Promise<{ data: unknown; error: unknown }>;

export interface SubmitOrderInput {
  order: OrderFormState;
  works: Work[];
  lang: Lang;
  customLabel: string; // подпись «своя работа» (t.custom)
  titleOf: (w: Work) => string; // workTitle(w, lang)
  captchaConfigured: boolean; // задан VITE_TURNSTILE_SITE_KEY
  turnstileToken: string;
  keyState: OrderKeyState;
  makeKey: () => string;
  invoke: OrderInvoke | null; // null — Supabase не настроен: только mailto-черновик
  email: string;
}

// resetCaptcha: токен Turnstile одноразовый. Любая отправка, дошедшая до сервера
// (успех, HTTP-ошибка, сбой сети), его израсходовала или могла израсходовать —
// повтор должен получить свежий. Валидация и режим без бэкенда токен не трогают.
export type SubmitOrderResult =
  | { kind: 'invalid'; reason: 'fillNameContact' | 'captchaRequired'; keyState: OrderKeyState }
  | { kind: 'sent'; keyState: null; resetCaptcha: true }
  | {
      kind: 'mailto';
      why: 'noBackend' | 'functionDown';
      href: string;
      keyState: OrderKeyState;
      resetCaptcha: boolean;
    }
  | {
      kind: 'failed';
      httpStatus: number | undefined;
      detail: string;
      keyState: OrderKeyState;
      resetCaptcha: true;
    };

// Сервер принимает ключ по /^[A-Za-z0-9_-]{8,128}$/ (idempotency.ts): оба варианта
// ниже под это правило подходят (тест сверяет с настоящим parseIdempotencyKey).
export function makeOrderKey(c: { randomUUID?: () => string } | undefined = globalThis.crypto): string {
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'key-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

export function nextOrderKey(
  prev: OrderKeyState,
  order: OrderFormState,
  makeKey: () => string,
): { key: string; snapshot: string } {
  const snapshot = JSON.stringify(order);
  return prev && prev.snapshot === snapshot ? prev : { key: makeKey(), snapshot };
}

export function orderMailtoHref(email: string, workLabel: string): string {
  return 'mailto:' + email + '?subject=' + encodeURIComponent('AZart — ' + workLabel);
}

// Текст ошибки для пользователя: префикс + «HTTP <код>: » (если ответ был) + причина.
export function formatOrderFailure(
  prefix: string,
  f: { httpStatus: number | undefined; detail: string },
): string {
  return prefix + (f.httpStatus !== undefined ? 'HTTP ' + f.httpStatus + ': ' : '') + f.detail;
}

function isOkResponse(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'ok' in data && data.ok === true;
}

function responseError(data: unknown): string {
  if (typeof data === 'object' && data !== null && 'error' in data && data.error) {
    return String(data.error);
  }
  return 'order failed';
}

export async function submitOrderRequest(input: SubmitOrderInput): Promise<SubmitOrderResult> {
  const { order, works, lang, customLabel, titleOf, captchaConfigured, turnstileToken } = input;
  let keyState = input.keyState;

  if (!order.name.trim() || !order.contact.trim()) {
    return { kind: 'invalid', reason: 'fillNameContact', keyState };
  }
  // Turnstile (если настроен): без токена заявка не уйдёт — это и есть защита от ботов.
  if (captchaConfigured && !turnstileToken) {
    return { kind: 'invalid', reason: 'captchaRequired', keyState };
  }

  const selectedWork = works.find((w) => String(w.id) === String(order.workId));
  const workLabel =
    order.workId === 'custom' ? customLabel : selectedWork ? titleOf(selectedWork) : order.work;
  const href = orderMailtoHref(input.email, workLabel);

  if (!input.invoke) {
    return { kind: 'mailto', why: 'noBackend', href, keyState, resetCaptcha: false };
  }

  keyState = nextOrderKey(keyState, order, input.makeKey);
  const body: Record<string, unknown> = {
    name: order.name.trim(),
    contact: order.contact.trim(),
    work_id: selectedWork ? String(selectedWork.id) : null,
    work_title: workLabel,
    message: order.message || '',
    budget: order.budget || '',
    lang,
    status: 'new',
    idempotency_key: keyState.key,
    turnstile_token: turnstileToken || undefined,
  };

  try {
    const { data, error } = await input.invoke('send-order-email', { body });
    if (error) {
      // @supabase/functions-js: у FunctionsHttpError НЕТ поля .status — код ответа лежит
      // в error.context.status. Только реальный сбой fetch (нет HTTP-ответа) — повод
      // деградировать к mailto-черновику; HTTP-ошибки (403 капча, 500, 404) показываем
      // как есть, иначе настоящая причина теряется (так было до 12.3).
      const httpStatus = httpStatusOf(error);
      if (httpStatus === undefined) {
        return { kind: 'mailto', why: 'functionDown', href, keyState, resetCaptcha: true };
      }
      return { kind: 'failed', httpStatus, detail: errorMessage(error), keyState, resetCaptcha: true };
    }
    if (!isOkResponse(data)) {
      return {
        kind: 'failed',
        httpStatus: undefined,
        detail: responseError(data),
        keyState,
        resetCaptcha: true,
      };
    }
    return { kind: 'sent', keyState: null, resetCaptcha: true };
  } catch (err) {
    return {
      kind: 'failed',
      httpStatus: httpStatusOf(err),
      detail: errorMessage(err),
      keyState,
      resetCaptcha: true,
    };
  }
}
