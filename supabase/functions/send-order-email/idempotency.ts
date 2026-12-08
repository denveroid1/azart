// AZart — pure idempotency helpers for send-order-email.
// Extracted into a separate module so they can be tested
// (idempotency.test.ts, `deno test`) without running the function itself or using the network:
// index.ts imports them; key validation logic lives here only.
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
