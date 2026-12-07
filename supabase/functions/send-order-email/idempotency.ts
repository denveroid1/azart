// AZart — чистые помощники idempotency для send-order-email.
// Вынесены в отдельный модуль, чтобы их можно было покрыть тестами
// (idempotency.test.ts, `deno test`) без запуска самой функции и без сети:
// index.ts импортирует их, логика проверки ключа живёт только здесь.
export function parseIdempotencyKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^[A-Za-z0-9_-]{8,128}$/.test(value) ? value : null;
}
export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "23505";
}
export function duplicateResponse(orderId: string, cors: Record<string, string>): Response {
  return new Response(JSON.stringify({ ok: true, email: "duplicate", order_id: orderId }), {
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
