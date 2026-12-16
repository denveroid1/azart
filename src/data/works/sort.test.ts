import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sortedByOrder,
  swapOrder,
  moveItem,
  renumberOrder,
  restoreOrder,
} from '@/data/works/sort.ts';
import type { Work } from '@/shared/core/types.ts';

const mk = (id: string, cat: Work['category'], order: number): Work => ({
  id,
  category: cat,
  sort_order: order,
  title_ru: id,
  status: 'available',
});
const works = [
  mk('a', 'paintings', 100),
  mk('b', 'paintings', 90),
  mk('c', 'paintings', 80),
  mk('x', 'stones', 100),
];
const orderOf = (arr: Work[], id: string): number | undefined =>
  arr.find((w) => w.id === id)?.sort_order;

test('sortedByOrder: real check', () => {
  const s = sortedByOrder([
    mk('a', 'paintings', 100),
    mk('b', 'paintings', 90),
    mk('c', 'paintings', 80),
  ]);
  assert.deepEqual(
    s.map((w) => w.id),
    ['a', 'b', 'c'],
  );
});
test('swapOrder swaps only two items, once', () => {
  const out = swapOrder(works, 'a', 'b');
  assert.equal(orderOf(out, 'a'), 90);
  assert.equal(orderOf(out, 'b'), 100);
  assert.equal(orderOf(out, 'c'), 80);
  assert.equal(orderOf(out, 'x'), 100);
});
test('swapOrder supports moving across categories', () => {
  const out = swapOrder(works, 'a', 'x');
  assert.equal(orderOf(out, 'a'), 100);
  assert.equal(orderOf(out, 'x'), 100);
  assert.deepEqual(
    sortedByOrder(out).map((w) => w.id),
    ['x', 'a', 'b', 'c'],
  );
});
test('swapOrder same id is no-op', () => {
  assert.deepEqual(swapOrder(works, 'a', 'a'), works);
});
test('moveItem up swaps with previous in the global list', () => {
  const out = moveItem(works, 'b', -1);
  assert.deepEqual(
    sortedByOrder(out).map((w) => w.id),
    ['a', 'b', 'x', 'c'],
  );
});
test('moveItem down swaps with next in the global list', () => {
  const out = moveItem(works, 'b', 1);
  assert.deepEqual(
    sortedByOrder(out).map((w) => w.id),
    ['a', 'x', 'c', 'b'],
  );
});
test('moveItem can stay within a category when used from a category tab', () => {
  const out = moveItem(works, 'c', -1, true);
  assert.deepEqual(
    sortedByOrder(
      out.filter((w) => w.category === 'paintings'),
    ).map((w) => w.id),
    ['a', 'c', 'b'],
  );
  assert.equal(sortedByOrder(out).find((w) => w.id === 'x')?.sort_order, 100);
});

test('moveItem at global list edges is a no-op', () => {
  assert.deepEqual(moveItem(works, 'a', -1), works);
  assert.deepEqual(moveItem(works, 'c', 1), works);
});
test('onDrop bug regression: one swap, not double', () => {
  const once = swapOrder(works, 'a', 'b');
  assert.notDeepEqual(once, works);
  assert.equal(orderOf(once, 'a'), 90);
});

test('swapOrder with equal sort_order still moves (manual SQL rows with 0)', () => {
  const eq = [
    mk('a', 'paintings', 0),
    mk('b', 'paintings', 0),
    mk('c', 'paintings', 0),
  ];
  const out = swapOrder(eq, 'a', 'b');
  const visual = sortedByOrder(out).map((w) => w.id);
  assert.deepEqual(visual, ['b', 'a', 'c']);
});
test('moveItem with equal sort_order still moves', () => {
  const eq = [
    mk('a', 'paintings', 0),
    mk('b', 'paintings', 0),
    mk('c', 'paintings', 0),
  ];
  const out = moveItem(eq, 'b', -1);
  assert.deepEqual(
    sortedByOrder(out).map((w) => w.id),
    ['b', 'a', 'c'],
  );
});
test('renumberOrder assigns distinct values in visual order', () => {
  const eq = [
    mk('a', 'paintings', 0),
    mk('b', 'paintings', 0),
    mk('c', 'paintings', 0),
  ];
  const out = renumberOrder(eq);
  assert.deepEqual(
    sortedByOrder(out).map((w) => w.id),
    ['a', 'b', 'c'],
  );
  assert.equal(new Set(out.map((w) => w.sort_order)).size, 3);
});

const idsOf = (arr: Work[]): string[] =>
  sortedByOrder(arr).map((w) => String(w.id));

test('restoreOrder: rolls back a failed reorder to the confirmed order (regression)', () => {
  // The database confirmed a, b, c. The user swapped a and b, the save failed.
  const confirmed = [
    mk('a', 'paintings', 30),
    mk('b', 'paintings', 20),
    mk('c', 'paintings', 10),
  ];
  const confirmedIds = idsOf(confirmed);
  const current = renumberOrder(swapOrder(confirmed, 'a', 'b'));
  assert.deepEqual(idsOf(current), ['b', 'a', 'c']);

  // renumberOrder alone does NOT roll back: it re-sorts by the unconfirmed sort_order values.
  const byRenumber = renumberOrder(
    confirmedIds.map((id) => current.find((w) => w.id === id)!),
  );
  assert.deepEqual(idsOf(byRenumber), ['b', 'a', 'c']);

  const restored = restoreOrder(current, confirmedIds);
  assert.deepEqual(idsOf(restored), ['a', 'b', 'c']);
  assert.deepEqual(
    ['a', 'b', 'c'].map((id) => orderOf(restored, id)),
    [30, 20, 10],
  );
});

test('restoreOrder: works across categories, positions and other fields are preserved', () => {
  const current = [
    { ...mk('x', 'stones', 5), title_ru: 'Stone' },
    mk('a', 'paintings', 10),
    mk('b', 'paintings', 20),
  ];
  const restored = restoreOrder(current, ['a', 'x', 'b']);
  assert.deepEqual(
    restored.map((w) => w.id),
    ['x', 'a', 'b'],
    'array position is unchanged, only sort_order is rewritten',
  );
  assert.deepEqual(idsOf(restored), ['a', 'x', 'b']);
  assert.equal(restored[0].title_ru, 'Stone');
  assert.equal(current[0].sort_order, 5, 'the input is not mutated');
});

test('restoreOrder: works missing from the list go after the listed ones', () => {
  // d was added after the last confirmed order was loaded; e is newer still.
  const current = [
    mk('a', 'paintings', 10),
    mk('b', 'paintings', 20),
    mk('d', 'paintings', 50),
    mk('e', 'paintings', 40),
  ];
  const restored = restoreOrder(current, ['a', 'b']);
  assert.deepEqual(idsOf(restored), ['a', 'b', 'd', 'e']);
});

test('restoreOrder: unknown and duplicate ids are ignored, an empty list keeps the current order', () => {
  const current = [
    mk('a', 'paintings', 10),
    mk('b', 'paintings', 20),
    mk('c', 'paintings', 30),
  ];
  assert.deepEqual(
    idsOf(restoreOrder(current, ['ghost', 'a', 'a', 'b', 'c'])),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    idsOf(restoreOrder(current, [])),
    ['c', 'b', 'a'],
  );
  assert.deepEqual(restoreOrder([], ['a']), []);
});
