// Deno-тесты idempotency: `deno test supabase/functions/send-order-email/`
// Покрывают: валидацию ключа, распознавание 23505 и ответ-дубликат.
// Сетевой сценарий (повторная отправка после потери ответа) тестами не
// покрывается — его проверка описана в README (раздел «Заявки и письма»).
import { assertEquals, assert } from "jsr:@std/assert";
import { parseIdempotencyKey, isUniqueViolation, duplicateResponse } from "./idempotency.ts";
Deno.test("parseIdempotencyKey: uuid-подобный ключ принимается", () => {
  assertEquals(parseIdempotencyKey("550e8400-e29b-41d4-a716-446655440000"), "550e8400-e29b-41d4-a716-446655440000");
});
Deno.test("parseIdempotencyKey: мусор отклоняется", () => {
  assertEquals(parseIdempotencyKey("short"), null);
  assertEquals(parseIdempotencyKey("key with spaces"), null);
  assertEquals(parseIdempotencyKey("key; DROP TABLE order_requests"), null);
  assertEquals(parseIdempotencyKey(123), null);
  assertEquals(parseIdempotencyKey(null), null);
  assertEquals(parseIdempotencyKey(undefined), null);
});
Deno.test("isUniqueViolation: только код 23505", () => {
  assert(isUniqueViolation({ code: "23505" }));
  assert(!isUniqueViolation({ code: "23503" }));
  assert(!isUniqueViolation(new Error("boom")));
  assert(!isUniqueViolation(null));
});
Deno.test("duplicateResponse: ok + duplicate + тот же order_id", async () => {
  const res = duplicateResponse("abc-123", { "Access-Control-Allow-Origin": "*" });
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body, { ok: true, email: "duplicate", order_id: "abc-123" });
});
