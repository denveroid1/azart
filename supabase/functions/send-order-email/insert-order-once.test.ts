import { assertEquals, assert } from 'jsr:@std/assert';
import {
  findExistingOrder,
  insertOrderOnce,
  type IdempotentOrderStore,
} from './insert-order-once.ts';

const KEY = '550e8400-e29b-41d4-a716-446655440000';

Deno.test(
  'lost response retry: finds the saved order before CAPTCHA and does not insert again',
  async () => {
    const orders = new Map<string, string>();
    let insertCalls = 0;
    const store: IdempotentOrderStore = {
      findByKey: async (key) => orders.get(key) ?? null,
      insert: async () => {
        insertCalls += 1;
        orders.set(KEY, 'order-1');
        return { id: 'order-1', error: null };
      },
    };

    // First request: no existing row, then the insert succeeds. Its HTTP response is assumed lost.
    assertEquals(await findExistingOrder(KEY, store.findByKey), null);
    const first = await insertOrderOnce(KEY, store);
    assertEquals(first, { orderId: 'order-1', duplicate: false });

    // Retry: this lookup happens before Turnstile; the existing row is returned with no insert.
    const retryOrderId = await findExistingOrder(KEY, store.findByKey);
    assertEquals(retryOrderId, 'order-1');
    assertEquals(insertCalls, 1);
    assertEquals(orders.size, 1);
  },
);

Deno.test(
  'concurrent retry: unique violation resolves to the order inserted by the other request',
  async () => {
    const orders = new Map<string, string>();
    let lookupCalls = 0;
    let insertCalls = 0;
    const findByKey = async (key: string) => {
      lookupCalls += 1;
      // Both initial lookups miss; the lookup after the unique violation sees the winning insert.
      if (lookupCalls <= 2) return null;
      return orders.get(key) ?? null;
    };
    const store: IdempotentOrderStore = {
      findByKey,
      insert: async () => {
        insertCalls += 1;
        if (orders.has(KEY)) return { id: null, error: { code: '23505' } };
        orders.set(KEY, 'order-race');
        return { id: 'order-race', error: null };
      },
    };

    const initialLookups = await Promise.all([
      findExistingOrder(KEY, findByKey),
      findExistingOrder(KEY, findByKey),
    ]);
    assertEquals(initialLookups, [null, null]);

    const results = await Promise.all([
      insertOrderOnce(KEY, store),
      insertOrderOnce(KEY, store),
    ]);

    assert(results.every((result) => result.orderId === 'order-race'));
    assertEquals(results.filter((result) => result.duplicate).length, 1);
    assertEquals(insertCalls, 2);
    assertEquals(orders.size, 1);
  },
);

Deno.test('missing key skips lookup and inserts normally', async () => {
  let lookups = 0;
  const store: IdempotentOrderStore = {
    findByKey: async () => {
      lookups += 1;
      return null;
    },
    insert: async () => ({ id: 'order-no-key', error: null }),
  };

  assertEquals(await findExistingOrder(null, store.findByKey), null);
  assertEquals(await insertOrderOnce(null, store), {
    orderId: 'order-no-key',
    duplicate: false,
  });
  assertEquals(lookups, 0);
});

Deno.test(
  'insert errors are propagated unless a unique violation resolves to an existing duplicate',
  async () => {
    const failure = { code: '42501', message: 'permission denied' };
    const store: IdempotentOrderStore = {
      findByKey: async () => null,
      insert: async () => ({ id: null, error: failure }),
    };

    let caught: unknown;
    try {
      await insertOrderOnce(KEY, store);
    } catch (error) {
      caught = error;
    }
    assertEquals(caught, failure);
  },
);

Deno.test('successful insert must return an order ID', async () => {
  const store: IdempotentOrderStore = {
    findByKey: async () => null,
    insert: async () => ({ id: null, error: null }),
  };

  let message = '';
  try {
    await insertOrderOnce(KEY, store);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assertEquals(message, 'order insert returned no id');
});
