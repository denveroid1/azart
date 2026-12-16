import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Work } from '@/shared/core/types.ts';
import {
  SOLD_ALTERNATIVES_LIMIT,
  pickAvailableFromSameCategory,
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
  const soldWork = w('1', { status: 'available' });
  const pool = [soldWork, w('2'), w('3')];
  assert.deepEqual(pickAvailableFromSameCategory(soldWork, pool), []);
});

test('similarWorks: returns up to 3 sorted available works from the same category', () => {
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

  const result = pickAvailableFromSameCategory(soldWork, pool);
  assert.equal(result.length, SOLD_ALTERNATIVES_LIMIT);
  assert.deepEqual(
    result.map((item) => item.id),
    ['6', '7', '8'],
  );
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
