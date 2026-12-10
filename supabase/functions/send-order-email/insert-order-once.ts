// Persist an order exactly once for a given idempotency key.
// The store adapter keeps Supabase details out of this logic so the retry and race paths
// can be tested without a live database.
import { isUniqueViolation } from './idempotency.ts';

export interface IdempotentOrderStore {
  findByKey: (key: string) => Promise<string | null>;
  insert: () => Promise<{ id: string | null; error: unknown }>;
}

export async function insertOrderOnce(
  key: string | null,
  store: IdempotentOrderStore,
): Promise<{ orderId: string; duplicate: boolean }> {
  if (key) {
    const existing = await store.findByKey(key);
    if (existing) return { orderId: existing, duplicate: true };
  }

  const { id, error } = await store.insert();
  if (error) {
    // Two requests can both miss the initial lookup. The unique index makes the
    // second insert fail; fetch and return the order created by the first request.
    if (key && isUniqueViolation(error)) {
      const existing = await store.findByKey(key);
      if (existing) return { orderId: existing, duplicate: true };
    }
    throw error;
  }

  if (!id) throw new Error('order insert returned no id');
  return { orderId: id, duplicate: false };
}
