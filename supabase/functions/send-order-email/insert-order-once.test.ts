import { assertEquals, assert } from 'jsr:@std/assert';
import { insertOrderOnce, type IdempotentOrderStore } from './insert-order-once.ts';

const KEY = '550e8400-e29b-41d4-a716-446655440000';

Deno.test('lost response retry: returns the existing order and inserts only once', async () => {
  const orders = new Map<string, string>();
  let insertCalls = 0;
  const store: IdempotentOrderStore = {
    findByKey: async (key) => orders.get(key) ?? null,
    insert: async () => {
      insertCalls += 1;
      const id = 'order-1';
      orders.set(KEY, id);
      return { id, error: null };
    },
  };

  // The first call persists the order. Its HTTP response is assumed lost by the caller.
  const first = await insertOrderOnce(KEY, store);
  assertEquals(first, { orderId: 'order-1', duplicate: false });

  // The browser retries with the same key; the existing row is returned without another insert.
  const retry = await insertOrderOnce(KEY, store);
  assertEquals(retry, { orderId: 'order-1', duplicate: true });
  assertEquals(insertCalls, 1);
  assertEquals(orders.size, 1);
});

Deno.test('concurrent retry: unique violation resolves to the order inserted by the other request', async () => {
  const orders = new Map<string, string>();
  let lookupCalls = 0;
  let insertCalls = 0;
  const store: IdempotentOrderStore = {
    findByKey: async (key) => {
      lookupCalls += 1;
      // Simulate both requests completing the initial lookup before either inserts.
      if (lookupCalls <= 2) return null;
      return orders.get(key) ?? null;
    },
    insert: async () => {
      insertCalls += 1;
      if (orders.has(KEY)) return { id: null, error: { code: '23505' } };
      orders.set(KEY, 'order-race');
      return { id: 'order-race', error: null };
    },
  };

  const results = await Promise.all([
    insertOrderOnce(KEY, store),
    insertOrderOnce(KEY, store),
  ]);

  assert(results.every((result) => result.orderId === 'order-race'));
  assertEquals(results.filter((result) => result.duplicate).length, 1);
  assertEquals(insertCalls, 2);
  assertEquals(orders.size, 1);
});

Deno.test('non-idempotent request inserts normally without a lookup', async () => {
  let lookups = 0;
  const store: IdempotentOrderStore = {
    findByKey: async () => {
      lookups += 1;
      return null;
    },
    insert: async () => ({ id: 'order-no-key', error: null }),
  };

  assertEquals(await insertOrderOnce(null, store), {
    orderId: 'order-no-key',
    duplicate: false,
  });
  assertEquals(lookups, 0);
});

Deno.test('insert errors are propagated unless they resolve to an existing duplicate', async () => {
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
});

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
