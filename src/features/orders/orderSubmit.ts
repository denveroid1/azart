// Order submission: pure logic extracted from useOrderForm (12.10.3).
// The hook remains a thin wrapper around React state (fields, status, CAPTCHA),
// while all failure-prone logic lives here and is covered by orderSubmit.test.ts:
// field and CAPTCHA validation, idempotency key, Edge Function call, and response parsing.
//
// The Edge Function is the only order submission path: direct INSERT into order_requests is blocked by RLS.
// The result is data (SubmitOrderResult), not side effects: what to display
// to the user, whether to reset CAPTCHA, and which key to retain are decided by the hook from the result.
//
// Idempotency key: one per unchanged form. If the function response is lost
// over the network, resubmitting the same form sends the same key, and the server returns the
// already-saved request instead of creating a second one. Editing fields creates a new key. The key is reset
// only after success.
import type { Lang, OrderFormState, Work } from '@/shared/core/types.ts';
import { errorMessage, httpStatusOf } from '@/shared/core/errors.ts';

export const EMPTY_ORDER: OrderFormState = {
  name: '',
  contact: '',
  workId: 'custom',
  work: '',
  message: '',
  budget: '',
};

export type OrderKeyState = { key: string; snapshot: string } | null;

// Minimal supabase.functions.invoke interface: the real browser client,
// and a fake in tests. body is an object, as required by FunctionInvokeOptions.
export type OrderInvoke = (
  name: string,
  opts: { body: Record<string, unknown> },
) => Promise<{ data: unknown; error: unknown }>;

export interface SubmitOrderInput {
  order: OrderFormState;
  works: Work[];
  lang: Lang;
  customLabel: string; // label for a custom work (t.custom)
  titleOf: (w: Work) => string; // workTitle(w, lang)
  captchaConfigured: boolean; // VITE_TURNSTILE_SITE_KEY is configured
  turnstileToken: string;
  keyState: OrderKeyState;
  makeKey: () => string;
  invoke: OrderInvoke | null; // null means Supabase is not configured: mailto draft only
  email: string;
}

// resetCaptcha: Turnstile tokens are single-use. Any submission that reaches the server
// (success, HTTP error, network failure) has consumed or may have consumed the token —
// a retry must receive a fresh one. Validation and no-backend mode do not touch the token.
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

// The server accepts keys matching /^[A-Za-z0-9_-]{8,128}$/ (idempotency.ts); both variants
// below satisfy this rule (the test checks against the real parseIdempotencyKey).
export function makeOrderKey(
  c: { randomUUID?: () => string } | undefined = globalThis.crypto,
): string {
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

// User-facing error text: prefix + "HTTP <code>: " (if a response was received) + reason.
export function buildSimilarOrderMessage(
  title: string,
  template: string,
  untitledFallback: string,
): string {
  const cleanTitle = title.trim();
  return cleanTitle ? template.replace('{title}', cleanTitle) : untitledFallback;
}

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
  // Turnstile (if configured): without a token, the request is not submitted — this is the bot protection.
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
    budget: order.workId === 'custom' ? order.budget || '' : '',
    lang,
    status: 'new',
    idempotency_key: keyState.key,
    turnstile_token: turnstileToken || undefined,
  };

  try {
    const { data, error } = await input.invoke('send-order-email', { body });
    if (error) {
      // @supabase/functions-js: FunctionsHttpError has NO .status field; the response code is in
      // error.context.status. Only an actual fetch failure (no HTTP response) is a reason
      // to fall back to a mailto draft; HTTP errors (403 CAPTCHA, 500, 404) are displayed
      // as they are, otherwise the real cause is lost (as it was before 12.3).
      const httpStatus = httpStatusOf(error);
      if (httpStatus === undefined) {
        return { kind: 'mailto', why: 'functionDown', href, keyState, resetCaptcha: true };
      }
      return {
        kind: 'failed',
        httpStatus,
        detail: errorMessage(error),
        keyState,
        resetCaptcha: true,
      };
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
