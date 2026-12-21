import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Work } from '@/shared/core/types.ts';
import {
  SOLD_ALTERNATIVES_LIMIT,
  pickAvailableFromSameCategory,
  pickSimilarAvailableWorks,
  similarityScore,
} from '@/features/gallery/similarWorks.ts';

function w(id: string, over: Partial<Work> = {}): Work {
  return {
    id,
    title_ru: `Работа ${id}`,
    category: 'paintings',
    status: 'available',
    sort_order: 10,
    ...over,
  };
}

test('similarWorks: returns empty list for non-sold works', () => {
  const availableWork = w('1', { status: 'available' });
  const pool = [availableWork, w('2'), w('3')];
  assert.deepEqual(pickAvailableFromSameCategory(availableWork, pool), []);
  assert.deepEqual(pickSimilarAvailableWorks(availableWork, pool), {
    items: [],
    hasAttributeMatch: false,
  });
});

test('similarWorks: returns up to 3 sorted available works from the same category when no attributes exist', () => {
  const soldWork = w('1', { category: 'paintings', status: 'sold', sort_order: 100 });
  const pool = [
    soldWork,
    w('2', { category: 'paintings', status: 'sold', sort_order: 90 }),
    w('3', { category: 'paintings', status: 'hidden', sort_order: 85 }),
    w('4', { category: 'stones', status: 'available', sort_order: 95 }),
    w('5', { category: 'paintings', status: 'available', sort_order: 20 }),
    w('6', { category: 'paintings', status: 'available', sort_order: 50 }),
    w('7', { category: 'paintings', status: 'available', sort_order: 40 }),
    w('8', { category: 'paintings', status: 'available', sort_order: 30 }),
  ];
  const result = pickSimilarAvailableWorks(soldWork, pool);
  assert.equal(result.items.length, SOLD_ALTERNATIVES_LIMIT);
  assert.equal(result.hasAttributeMatch, false);
  assert.deepEqual(
    result.items.map((item) => item.id),
    ['6', '7', '8'],
  );
});

test('similarWorks: prioritizes shared tags, then same style, then similar size, then gallery order', () => {
  const soldWork = w('sold', {
    category: 'paintings',
    status: 'sold',
    style_key: 'fluid',
    tag_keys: ['sea', 'sunset'],
    width_cm: 30,
    height_cm: 30,
  });
  const pool = [
    soldWork,
    // Highest sort_order, completely unrelated -> should lose to matches
    w('unrelated', {
      sort_order: 100,
      style_key: 'realism',
      tag_keys: ['flowers'],
      width_cm: 80,
      height_cm: 100,
    }),
    // Same size only (score 1)
    w('same-size', {
      sort_order: 90,
      style_key: 'realism',
      tag_keys: ['city'],
      width_cm: 30,
      height_cm: 40,
    }),
    // Same style only (score 2)
    w('same-style', {
      sort_order: 80,
      style_key: 'fluid',
      tag_keys: ['abstract'],
      width_cm: 90,
      height_cm: 90,
    }),
    // One shared tag (score 3)
    w('one-tag', {
      sort_order: 10,
      style_key: 'abstract',
      tag_keys: ['sea'],
      width_cm: 100,
      height_cm: 100,
    }),
    // Same style + one shared tag + similar size (score 6)
    w('best', {
      sort_order: 5,
      style_key: 'fluid',
      tag_keys: ['Sea'],
      width_cm: 30,
      height_cm: 40,
    }),
  ];

  const result = pickSimilarAvailableWorks(soldWork, pool);
  assert.equal(result.hasAttributeMatch, true);
  assert.deepEqual(
    result.items.map((item) => item.id),
    ['best', 'one-tag', 'same-style'],
  );
});

test('similarWorks: deduplicates tags and ignores empty style/invalid dimensions', () => {
  const source = w('a', {
    style_key: '  ',
    tag_keys: ['sea', 'SEA', ' '],
    width_cm: 0,
    height_cm: null,
  });
  const candidate = w('b', {
    style_key: '',
    tag_keys: ['sea', 'sea'],
    width_cm: 30,
    height_cm: 40,
  });
  assert.equal(similarityScore(source, candidate), 3);
});

test('similarWorks: returns fewer than 3 when fewer available works exist', () => {
  const soldWork = w('1', { category: 'stones', status: 'sold' });
  const pool = [soldWork, w('2', { category: 'stones', status: 'available' })];
  const result = pickAvailableFromSameCategory(soldWork, pool);
  assert.deepEqual(
    result.map((item) => item.id),
    ['2'],
  );
});
