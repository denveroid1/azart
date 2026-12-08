// Deno tests for idempotency: `deno test supabase/functions/send-order-email/`
// Cover key validation, 23505 detection, and duplicate responses.
// The network scenario (retry after a lost response) is not covered by tests;
// its manual verification is described in README ("Orders and email" section).
import { assertEquals, assert } from 'jsr:@std/assert';
import { parseIdempotencyKey, isUniqueViolation, duplicateResponse } from './idempotency.ts';
Deno.test('parseIdempotencyKey: UUID-like key is accepted', () => {
  assertEquals(
    parseIdempotencyKey('550e8400-e29b-41d4-a716-446655440000'),
    '550e8400-e29b-41d4-a716-446655440000',
  );
});
Deno.test('parseIdempotencyKey: invalid input is rejected', () => {
  assertEquals(parseIdempotencyKey('short'), null);
  assertEquals(parseIdempotencyKey('key with spaces'), null);
  assertEquals(parseIdempotencyKey('key; DROP TABLE order_requests'), null);
  assertEquals(parseIdempotencyKey(123), null);
  assertEquals(parseIdempotencyKey(null), null);
  assertEquals(parseIdempotencyKey(undefined), null);
});
Deno.test('isUniqueViolation: only code 23505', () => {
  assert(isUniqueViolation({ code: '23505' }));
  assert(!isUniqueViolation({ code: '23503' }));
  assert(!isUniqueViolation(new Error('boom')));
  assert(!isUniqueViolation(null));
});
Deno.test('duplicateResponse: ok + duplicate + same order_id', async () => {
  const res = duplicateResponse('abc-123', { 'Access-Control-Allow-Origin': '*' });
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body, { ok: true, email: 'duplicate', order_id: 'abc-123' });
});
