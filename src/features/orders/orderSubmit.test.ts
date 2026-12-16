import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_ORDER,
  buildSimilarOrderMessage,
  formatOrderFailure,
  makeOrderKey,
  nextOrderKey,
  orderMailtoHref,
  submitOrderRequest,
  type OrderInvoke,
  type OrderKeyState,
  type SubmitOrderInput,
} from '@/features/orders/orderSubmit.ts';
import { parseIdempotencyKey } from '../../../supabase/functions/send-order-email/idempotency.ts';
import type { OrderFormState, Work } from '@/shared/core/types.ts';

const WORK = { id: 'w-1', title_ru: 'Паутина', title_en: 'Web' } as unknown as Work;
const FORM: OrderFormState = {
  name: '  Анна  ',
  contact: ' @anna ',
  workId: 'w-1',
  work: '',
  message: 'Привет',
  budget: '',
};

// Key counter: makeKey is called exactly when a NEW key is needed.
function makeKeys() {
  let n = 0;
  return { make: () => 'key-' + ++n, calls: () => n };
}

type Call = { name: string; body: Record<string, unknown> };

function input(over: Partial<SubmitOrderInput> & { invoke: OrderInvoke | null }): SubmitOrderInput {
  return {
    order: FORM,
    works: [WORK],
    lang: 'ru',
    customLabel: 'Своя работа',
    titleOf: (w) => String(w.title_ru),
    captchaConfigured: false,
    turnstileToken: '',
    keyState: null,
    makeKey: makeKeys().make,
    email: 'a@b.c',
    ...over,
  };
}

function recorder(respond: (n: number) => { data: unknown; error: unknown } | Error) {
  const calls: Call[] = [];
  const invoke: OrderInvoke = async (name, opts) => {
    calls.push({ name, body: opts.body });
    const r = respond(calls.length);
    if (r instanceof Error) throw r;
    return r;
  };
  return { invoke, calls };
}

const OK = { data: { ok: true, order_id: 'o1' }, error: null };
// This is how supabase-js reports a network failure: an error without context.status (no HTTP response).
const fetchFailure = () => ({ data: null, error: new Error('Failed to fetch') });
// FunctionsHttpError: the response code is in error.context.status.
const httpFailure = (status: number, message = 'Edge Function returned a non-2xx status code') => ({
  data: null,
  error: Object.assign(new Error(message), { context: { status } }),
});

test('validation: empty name or contact returns invalid; server is not called', async () => {
  const r = recorder(() => OK);
  for (const order of [
    { ...FORM, name: '' },
    { ...FORM, name: '   ' },
    { ...FORM, contact: '' },
    { ...FORM, contact: ' \n' },
  ]) {
    const res = await submitOrderRequest(input({ invoke: r.invoke, order }));
    assert.deepEqual(res, { kind: 'invalid', reason: 'fillNameContact', keyState: null });
  }
  assert.equal(r.calls.length, 0);
});

test('CAPTCHA: configured without a token returns invalid; unconfigured allows submission', async () => {
  const r = recorder(() => OK);
  const blocked = await submitOrderRequest(input({ invoke: r.invoke, captchaConfigured: true }));
  assert.deepEqual(blocked, { kind: 'invalid', reason: 'captchaRequired', keyState: null });
  assert.equal(r.calls.length, 0);

  const open = await submitOrderRequest(input({ invoke: r.invoke, captchaConfigured: false }));
  assert.equal(open.kind, 'sent');
  assert.equal(r.calls.length, 1);
});

test('success: request body contains trimmed fields, work ID, key, token; key resets after success', async () => {
  const r = recorder(() => OK);
  const keys = makeKeys();
  const res = await submitOrderRequest(
    input({
      invoke: r.invoke,
      makeKey: keys.make,
      captchaConfigured: true,
      turnstileToken: 'tok-1',
    }),
  );
  assert.deepEqual(res, { kind: 'sent', keyState: null, resetCaptcha: true });
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].name, 'send-order-email');
  assert.deepEqual(r.calls[0].body, {
    name: 'Анна',
    contact: '@anna',
    work_id: 'w-1',
    work_title: 'Паутина',
    message: 'Привет',
    budget: '100',
    lang: 'ru',
    status: 'new',
    idempotency_key: 'key-1',
    turnstile_token: 'tok-1',
  });
});

test('custom work and unknown work: label and work_id', async () => {
  const r = recorder(() => OK);
  await submitOrderRequest(
    input({ invoke: r.invoke, order: { ...FORM, workId: 'custom', work: 'не важно' } }),
  );
  assert.equal(r.calls[0].body.work_title, 'Своя работа');
  assert.equal(r.calls[0].body.work_id, null);
  assert.equal(r.calls[0].body.turnstile_token, undefined); // without a captcha there is no token in the body\n  assert.equal(r.calls[0].body.budget, '100');

  // The work disappeared from the list (hidden while the form was open): use the title saved in the form.
  await submitOrderRequest(
    input({ invoke: r.invoke, order: { ...FORM, workId: 'gone', work: 'Старое имя' } }),
  );
  assert.equal(r.calls[1].body.work_title, 'Старое имя');
  assert.equal(r.calls[1].body.work_id, null);\n  assert.equal(r.calls[1].body.budget, '100');
});

test('network response lost: retrying the same form sends THE SAME key; after success, a new one', async () => {
  const keys = makeKeys();
  const r = recorder((n) => (n === 1 ? fetchFailure() : OK));

  // Attempt 1: the server may have saved the order, but the response never arrived.
  const first = await submitOrderRequest(input({ invoke: r.invoke, makeKey: keys.make }));
  assert.equal(first.kind, 'mailto');
  assert.ok(first.kind === 'mailto' && first.why === 'functionDown');
  assert.ok(first.kind === 'mailto' && first.resetCaptcha === true);
  assert.deepEqual(first.keyState, { key: 'key-1', snapshot: JSON.stringify(FORM) });

  // Attempt 2: the hook passes the stored keyState — same key, no new key is created.
  const second = await submitOrderRequest(
    input({ invoke: r.invoke, makeKey: keys.make, keyState: first.keyState }),
  );
  assert.equal(second.kind, 'sent');
  assert.equal(r.calls[0].body.idempotency_key, 'key-1');
  assert.equal(r.calls[1].body.idempotency_key, 'key-1');
  assert.equal(keys.calls(), 1);

  // Success cleared the key: the next order (even with the same form) gets a new one.
  assert.ok(second.kind === 'sent' && second.keyState === null);
  await submitOrderRequest(
    input({ invoke: r.invoke, makeKey: keys.make, keyState: second.keyState }),
  );
  assert.equal(r.calls[2].body.idempotency_key, 'key-2');
});

test('editing fields after failure creates a new key (it is a different request)', async () => {
  const keys = makeKeys();
  const r = recorder((n) => (n === 1 ? fetchFailure() : OK));
  const first = await submitOrderRequest(input({ invoke: r.invoke, makeKey: keys.make }));
  await submitOrderRequest(
    input({
      invoke: r.invoke,
      makeKey: keys.make,
      keyState: first.keyState,
      order: { ...FORM, message: 'Другой текст' },
    }),
  );
  assert.equal(r.calls[0].body.idempotency_key, 'key-1');
  assert.equal(r.calls[1].body.idempotency_key, 'key-2');
});

test('CAPTCHA 403 returns failed with status; CAPTCHA resets, key is retained (NOT mailto)', async () => {
  const r = recorder(() => httpFailure(403, 'turnstile failed'));
  const res = await submitOrderRequest(
    input({ invoke: r.invoke, captchaConfigured: true, turnstileToken: 'used-token' }),
  );
  assert.equal(res.kind, 'failed');
  assert.ok(res.kind === 'failed' && res.httpStatus === 403 && res.resetCaptcha === true);
  assert.ok(res.kind === 'failed' && res.keyState?.key.length);
  assert.equal(
    res.kind === 'failed' && formatOrderFailure('Не удалось отправить: ', res),
    'Не удалось отправить: HTTP 403: turnstile failed',
  );
});

test('HTTP 500 and 404 are not disguised as "function unavailable" (12.3 regression)', async () => {
  for (const status of [500, 404]) {
    const r = recorder(() => httpFailure(status));
    const res = await submitOrderRequest(input({ invoke: r.invoke }));
    assert.ok(res.kind === 'failed' && res.httpStatus === status);
  }
});

test('response without ok:true returns failed with server error text and no HTTP status', async () => {
  const r1 = recorder(() => ({ data: { ok: false, error: 'rate limit' }, error: null }));
  const a = await submitOrderRequest(input({ invoke: r1.invoke }));
  assert.ok(a.kind === 'failed' && a.httpStatus === undefined && a.detail === 'rate limit');
  assert.equal(a.kind === 'failed' && formatOrderFailure('Ошибка: ', a), 'Ошибка: rate limit');

  const r2 = recorder(() => ({ data: null, error: null }));
  const b = await submitOrderRequest(input({ invoke: r2.invoke }));
  assert.ok(b.kind === 'failed' && b.detail === 'order failed');
});

test('invoke throwing an exception returns failed instead of crashing', async () => {
  const r = recorder(() => new Error('boom'));
  const res = await submitOrderRequest(input({ invoke: r.invoke }));
  assert.ok(res.kind === 'failed' && res.detail === 'boom' && res.resetCaptcha === true);
});

test('without Supabase, create a mailto draft; CAPTCHA and key remain untouched', async () => {
  const keyState: OrderKeyState = { key: 'old', snapshot: 'x' };
  const res = await submitOrderRequest(input({ invoke: null, keyState }));
  assert.deepEqual(res, {
    kind: 'mailto',
    why: 'noBackend',
    href: 'mailto:a@b.c?subject=AZart%20%E2%80%94%20%D0%9F%D0%B0%D1%83%D1%82%D0%B8%D0%BD%D0%B0',
    keyState,
    resetCaptcha: false,
  });
});

test('mailto: subject is encoded; em dash is part of the template', () => {
  assert.equal(
    orderMailtoHref('x@y.z', 'A & B'),
    'mailto:x@y.z?subject=AZart%20%E2%80%94%20A%20%26%20B',
  );
});

test('nextOrderKey: same form snapshot returns the same object; a different one gets a new key', () => {
  const keys = makeKeys();
  const a = nextOrderKey(null, FORM, keys.make);
  assert.equal(nextOrderKey(a, FORM, keys.make), a);
  assert.equal(keys.calls(), 1);
  const b = nextOrderKey(a, { ...FORM, budget: '200' }, keys.make);
  assert.notEqual(b.key, a.key);
});

test('server accepts the key: both makeOrderKey variants pass the real parseIdempotencyKey', () => {
  const withUuid = makeOrderKey({ randomUUID: () => '123e4567-e89b-12d3-a456-426614174000' });
  const fallback = makeOrderKey({});
  assert.equal(parseIdempotencyKey(withUuid), withUuid);
  assert.equal(parseIdempotencyKey(fallback), fallback);
  assert.notEqual(makeOrderKey({}), makeOrderKey({})); // the fallback never repeats either
  assert.ok(parseIdempotencyKey(makeOrderKey()) !== null); // the real crypto from Node
});

test('EMPTY_ORDER is a blank custom work; fields satisfy OrderFormState', () => {
  assert.deepEqual(EMPTY_ORDER, {
    name: '',
    contact: '',
    workId: 'custom',
    work: '',
    message: '',
    budget: '',
  });
});

test('buildSimilarOrderMessage: substitutes title and falls back when untitled', () => {
  assert.equal(
    buildSimilarOrderMessage(
      '  Осенний закат  ',
      'Понравилась работа «{title}», хочу похожую',
      'Понравилась проданная работа, хочу похожую',
    ),
    'Понравилась работа «Осенний закат», хочу похожую',
  );
  assert.equal(
    buildSimilarOrderMessage(
      '   ',
      'I liked "{title}", I would like a similar artwork',
      'I liked a sold artwork, I would like a similar one',
    ),
    'I liked a sold artwork, I would like a similar one',
  );
});
