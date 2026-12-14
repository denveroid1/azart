import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLocalStorage,
  safeGetItem,
  safeSetItem,
  safeRemoveItem,
  type PendingStore,
} from './localStorage.ts';

function makeStore(): { store: PendingStore; values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    store: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
      removeItem: (key) => {
        values.delete(key);
      },
    },
  };
}

test('getLocalStorage: returns a usable store or null when unavailable', () => {
  const store = getLocalStorage();
  assert.equal(store === null || typeof store.getItem === 'function', true);
});

test('safeGetItem, safeSetItem and safeRemoveItem: work with an injected store', () => {
  const { store, values } = makeStore();
  assert.equal(safeGetItem('key', store), null);
  safeSetItem('key', 'value', store);
  assert.equal(values.get('key'), 'value');
  assert.equal(safeGetItem('key', store), 'value');
  safeRemoveItem('key', store);
  assert.equal(values.has('key'), false);
});

test('safe wrappers: null store is a no-op', () => {
  assert.equal(safeGetItem('key', null), null);
  assert.doesNotThrow(() => safeSetItem('key', 'value', null));
  assert.doesNotThrow(() => safeRemoveItem('key', null));
});

test('safe wrappers: storage exceptions are swallowed', () => {
  const broken: PendingStore = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(safeGetItem('key', broken), null);
  assert.doesNotThrow(() => safeSetItem('key', 'value', broken));
  assert.doesNotThrow(() => safeRemoveItem('key', broken));
});
