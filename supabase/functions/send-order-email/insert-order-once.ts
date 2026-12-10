// Idempotency helpers for send-order-email.
// Keep the Supabase adapter outside this module so retry and race paths can be tested offline.
import { isUniqueViolation } from './idempotency.ts';

export type FindOrderByKey = (key: string) => Promise<string | null>;

export interface IdempotentOrderStore {
  findByKey: FindOrderByKey;
  insert: () => Promise<{ id: string | null; error: unknown }>;
}

// This lookup must run BEFORE Turnstile verification: a retry may carry an already-used token.
export async function findExistingOrder(
  key: string | null,
  findByKey: FindOrderByKey,
): Promise<string | null> {
  return key ? findByKey(key) : null;
}

// Insert a new order; if a concurrent request wins the unique-index race, return its order instead.
export async function insertOrderOnce(
  key: string | null,
  store: IdempotentOrderStore,
): Promise<{ orderId: string; duplicate: boolean }> {
  const { id, error } = await store.insert();
  if (error) {
    if (key && isUniqueViolation(error)) {
      const existing = await store.findByKey(key);
      if (existing) return { orderId: existing, duplicate: true };
    }
    throw error;
  }

  if (!id) throw new Error('order insert returned no id');
  return { orderId: id, duplicate: false };
}
