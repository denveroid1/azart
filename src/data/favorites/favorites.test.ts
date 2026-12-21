import test from 'node:test';
import assert from 'node:assert/strict';
import type { PendingStore } from '@/shared/lib/localStorage.ts';
import type { Work } from '@/shared/core/types.ts';
import {
  FAVORITES_STORAGE_KEY,
  MAX_FAVORITES,
  buildFavoritesOrderMessage,
  buildFavoritesShareUrl,
  loadFavoriteIds,
  pruneFavoriteIds,
  readSharedFavIdsFromSearch,
  resolveFavoriteWorks,
  resolveSharedFavPopstate,
  saveFavoriteIds,
  stripFavFromSearch,
  toggleFavoriteId,
} from './favorites.ts';

function memoryStore(): PendingStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

const work = (overrides: Partial<Work>): Work => ({
  id: 'w1',
  title_ru: 'Морской бриз',
  title_en: 'Sea Breeze',
  category: 'paintings',
  status: 'available',
  price: 240,
  image_url: 'https://example.test/1.jpg',
  ...overrides,
});

test('favorites storage: loads, deduplicates, caps, and clears cleanly', () => {
  const store = memoryStore();
  assert.deepEqual(loadFavoriteIds(store), []);

  store.setItem(FAVORITES_STORAGE_KEY, 'not-json');
  assert.deepEqual(loadFavoriteIds(store), []);

  const many = Array.from({ length: MAX_FAVORITES + 5 }, (_, i) => `id-${i}`);
  saveFavoriteIds(['a', 'b', 'a', ...many], store);
  const loaded = loadFavoriteIds(store);
  assert.equal(loaded.length, MAX_FAVORITES);
  assert.equal(loaded[0], 'a');
  assert.equal(loaded[1], 'b');

  saveFavoriteIds([], store);
  assert.equal(store.getItem(FAVORITES_STORAGE_KEY), null);
});

test('toggleFavoriteId and pruneFavoriteIds handle adds, removals and hidden/deleted works', () => {
  assert.deepEqual(toggleFavoriteId(['w1'], 'w2'), ['w1', 'w2']);
  assert.deepEqual(toggleFavoriteId(['w1', 'w2'], 'w1'), ['w2']);

  const works = [
    work({ id: 'w1', status: 'available' }),
    work({ id: 'w2', status: 'hidden' }),
    work({ id: 'w3', status: 'sold' }),
  ];
  assert.deepEqual(pruneFavoriteIds(['w1', 'w2', 'deleted', 'w3'], works), ['w1', 'w3']);
  assert.deepEqual(
    resolveFavoriteWorks(['w3', 'w2', 'w1'], works).map((w) => w.id),
    ['w3', 'w1'],
  );
});

test('shared URL parsing, stripping, and share link construction work accurately', () => {
  assert.equal(readSharedFavIdsFromSearch('?status=available'), null);
  assert.equal(readSharedFavIdsFromSearch('?fav='), null);
  assert.deepEqual(readSharedFavIdsFromSearch('?status=all&fav=w1,w2,w1'), ['w1', 'w2']);

  assert.equal(stripFavFromSearch('?fav=w1,w2'), '');
  assert.equal(stripFavFromSearch('?status=available&fav=w1'), '?status=available');

  assert.equal(
    buildFavoritesShareUrl('https://annazubar.com/', ['id 1', 'id2']),
    'https://annazubar.com/catalog?fav=id%201,id2',
  );
});

test('buildFavoritesOrderMessage formats localized list of works with status and price', () => {
  const works = [
    work({
      id: 'w1',
      title_ru: 'Морской бриз',
      title_en: 'Sea Breeze',
      price: 240,
      status: 'available',
    }),
    work({ id: 'w2', title_ru: 'Лагуна', title_en: '', price: null, status: 'sold' }),
  ];
  const ru = buildFavoritesOrderMessage({
    works,
    lang: 'ru',
    currency: 'EUR',
    header: 'Рассматриваю работы из избранного:',
    availableLabel: 'В наличии',
    soldLabel: 'Продана',
    priceRequestLabel: 'По запросу',
  });
  assert.match(ru, /^Рассматриваю работы из избранного:/);
  assert.ok(ru.includes('— «Морской бриз» (В наличии, 240\u00a0€)'));
  assert.ok(ru.includes('— «Лагуна» (Продана, По запросу)'));

  const en = buildFavoritesOrderMessage({
    works,
    lang: 'en',
    currency: 'USD',
    header: 'Interested in these saved artworks:',
    availableLabel: 'Available',
    soldLabel: 'Sold',
    priceRequestLabel: 'Price on request',
  });
  assert.ok(en.includes('— «Sea Breeze» (Available, $240)'));
  assert.ok(en.includes('— «Лагуна» (Sold, Price on request)'));
});

test('resolveSharedFavPopstate handles Browser Back and Forward between shared and normal URLs', () => {
  // Back from shared selection to plain catalog: clears shared state and closes modal.
  assert.deepEqual(resolveSharedFavPopstate({ search: '', hadShared: true, favoritesOpen: true }), {
    sharedIds: null,
    resetAutoOpen: false,
    closeModal: true,
  });

  // Back while viewing personal favorites (never shared): leaves modal open.
  assert.deepEqual(
    resolveSharedFavPopstate({
      search: '?status=available',
      hadShared: false,
      favoritesOpen: true,
    }),
    { sharedIds: null, resetAutoOpen: false, closeModal: false },
  );

  // Forward back to a shared selection URL: restores sharedIds and re-enables auto-open.
  assert.deepEqual(
    resolveSharedFavPopstate({ search: '?fav=w1,w2', hadShared: false, favoritesOpen: false }),
    { sharedIds: ['w1', 'w2'], resetAutoOpen: true, closeModal: false },
  );
});
