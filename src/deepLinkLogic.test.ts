import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRouteWork, closeSelectedTarget } from './deepLinkLogic.ts';
import { parseRoute } from '@/shared/routing/router.ts';
import type { Work } from '@/shared/core/types.ts';

const WORKS: Work[] = [
  {
    id: '1',
    title_ru: 'Морской бриз',
    title_en: 'Sea Breeze',
    category: 'paintings',
    status: 'available',
  },
  { id: '2', title_ru: 'Камень', title_en: 'Stone One', category: 'stones', status: 'available' },
  { id: '3', title_ru: 'Скрытая', title_en: 'Hidden One', category: 'paintings', status: 'hidden' },
];

test('resolveRouteWork: canonical slug returns found without redirect', () => {
  const res = resolveRouteWork(
    WORKS,
    parseRoute('/paintings/sea-breeze'),
    '/paintings/sea-breeze',
    null,
  );
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.work.id, '1');
    assert.equal(res.needsCanonical, false);
  }
});

test('resolveRouteWork: ID is canonicalized to a slug', () => {
  const res = resolveRouteWork(WORKS, parseRoute('/paintings/1'), '/paintings/1', null);
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.canonical, '/paintings/sea-breeze');
    assert.equal(res.needsCanonical, true);
  }
});

test('resolveRouteWork: foreign category returns found and is canonicalized to its own category', () => {
  const res = resolveRouteWork(
    WORKS,
    parseRoute('/paintings/stone-one'),
    '/paintings/stone-one',
    null,
  );
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.work.id, '2');
    assert.equal(res.canonical, '/stones/stone-one');
    assert.equal(res.needsCanonical, true);
  }
});

test('resolveRouteWork: unknown key and hidden work return notFound to the category page', () => {
  const unknown = resolveRouteWork(WORKS, parseRoute('/paintings/nope'), '/paintings/nope', null);
  assert.deepEqual(unknown, { kind: 'notFound', fallbackPath: '/paintings' });
  const hidden = resolveRouteWork(
    WORKS,
    parseRoute('/paintings/hidden-one'),
    '/paintings/hidden-one',
    null,
  );
  assert.deepEqual(hidden, { kind: 'notFound', fallbackPath: '/paintings' });
});

test('resolveRouteWork: works not loaded returns waiting; route without a work clears selection', () => {
  assert.deepEqual(
    resolveRouteWork([], parseRoute('/paintings/sea-breeze'), '/paintings/sea-breeze', null),
    { kind: 'waiting' },
  );
  assert.deepEqual(resolveRouteWork(WORKS, parseRoute('/paintings'), '/paintings', '1'), {
    kind: 'noWork',
    clearSelected: true,
  });
  assert.deepEqual(resolveRouteWork(WORKS, parseRoute('/paintings'), '/paintings', null), {
    kind: 'noWork',
    clearSelected: false,
  });
});

test('closeSelectedTarget: closed returns none; app entry returns back; direct entry replaces with category', () => {
  assert.deepEqual(closeSelectedTarget(null, true), { action: 'none' });
  assert.deepEqual(closeSelectedTarget(WORKS[0], true), { action: 'back' });
  assert.deepEqual(closeSelectedTarget(WORKS[1], false), { action: 'replace', url: '/stones' });
});
