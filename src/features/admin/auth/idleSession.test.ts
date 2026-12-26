import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PendingStore } from '@/shared/lib/localStorage.ts';
import {
  clearLastActivity,
  isIdleExpired,
  readLastActivity,
  remainingIdleMs,
  writeLastActivity,
} from '@/features/admin/auth/idleSession.ts';

function memoryStore(initial: Record<string, string> = {}): PendingStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('idleSession: write, read, and clear round-trip cleanly', () => {
  const store = memoryStore();
  assert.equal(readLastActivity(store), null);

  writeLastActivity(1_700_000_000_123.9, store);
  assert.equal(readLastActivity(store), 1_700_000_000_123);

  clearLastActivity(store);
  assert.equal(readLastActivity(store), null);
});

test('idleSession: rejects missing, non-numeric, zero, or negative stored timestamps', () => {
  for (const bad of ['', 'abc', '0', '-5', 'NaN', 'Infinity']) {
    const store = memoryStore({ 'azart-admin-last-activity': bad });
    assert.equal(readLastActivity(store), null, `expected null for "${bad}"`);
  }
});

test('idleSession: isIdleExpired checks elapsed time against timeoutMinutes', () => {
  const t0 = 1_000_000;
  const hour = 60 * 60_000;

  assert.equal(isIdleExpired(null, t0 + hour * 2, 60), false);
  assert.equal(isIdleExpired(t0, t0 + hour * 2, 0), false);
  assert.equal(isIdleExpired(t0, t0 + hour - 1, 60), false);
  assert.equal(isIdleExpired(t0, t0 + hour, 60), true);
  assert.equal(isIdleExpired(t0, t0 + hour * 24, 60), true);
});

test('idleSession: remainingIdleMs clamps cleanly to zero and handles clock skew', () => {
  const t0 = 1_000_000;
  const hour = 60 * 60_000;

  assert.equal(remainingIdleMs(t0, t0 + 10_000, 60), hour - 10_000);
  assert.equal(remainingIdleMs(t0, t0 + hour + 5_000, 60), 0);
  assert.equal(remainingIdleMs(t0 + 5_000, t0, 60), hour);
  assert.equal(remainingIdleMs(t0, t0, 0), 0);
});
