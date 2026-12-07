import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRouteWork, closeSelectedTarget } from './deepLinkLogic.ts';
import { parseRoute } from './router.ts';
import type { Work } from './types.ts';

const WORKS: Work[] = [
  { id: '1', title_ru: 'Морской бриз', title_en: 'Sea Breeze', category: 'paintings', status: 'available' },
  { id: '2', title_ru: 'Камень', title_en: 'Stone One', category: 'stones', status: 'available' },
  { id: '3', title_ru: 'Скрытая', title_en: 'Hidden One', category: 'paintings', status: 'hidden' },
];

test('resolveRouteWork: канонический слаг — found без редиректа', () => {
  const res = resolveRouteWork(WORKS, parseRoute('/paintings/sea-breeze'), '/paintings/sea-breeze', null);
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.work.id, '1');
    assert.equal(res.needsCanonical, false);
  }
});

test('resolveRouteWork: id канонизируется в слаг', () => {
  const res = resolveRouteWork(WORKS, parseRoute('/paintings/1'), '/paintings/1', null);
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.canonical, '/paintings/sea-breeze');
    assert.equal(res.needsCanonical, true);
  }
});

test('resolveRouteWork: чужая категория — found, канонизация в свою категорию', () => {
  const res = resolveRouteWork(WORKS, parseRoute('/paintings/stone-one'), '/paintings/stone-one', null);
  assert.equal(res.kind, 'found');
  if (res.kind === 'found') {
    assert.equal(res.work.id, '2');
    assert.equal(res.canonical, '/stones/stone-one');
    assert.equal(res.needsCanonical, true);
  }
});

test('resolveRouteWork: неизвестный ключ и скрытая работа — notFound на страницу категории', () => {
  const unknown = resolveRouteWork(WORKS, parseRoute('/paintings/nope'), '/paintings/nope', null);
  assert.deepEqual(unknown, { kind: 'notFound', fallbackPath: '/paintings' });
  const hidden = resolveRouteWork(WORKS, parseRoute('/paintings/hidden-one'), '/paintings/hidden-one', null);
  assert.deepEqual(hidden, { kind: 'notFound', fallbackPath: '/paintings' });
});

test('resolveRouteWork: работы не загрузились — waiting; route без работы — clearSelected', () => {
  assert.deepEqual(
    resolveRouteWork([], parseRoute('/paintings/sea-breeze'), '/paintings/sea-breeze', null),
    { kind: 'waiting' },
  );
  assert.deepEqual(
    resolveRouteWork(WORKS, parseRoute('/paintings'), '/paintings', '1'),
    { kind: 'noWork', clearSelected: true },
  );
  assert.deepEqual(
    resolveRouteWork(WORKS, parseRoute('/paintings'), '/paintings', null),
    { kind: 'noWork', clearSelected: false },
  );
});

test('closeSelectedTarget: закрыта — none; из приложения — back; прямой заход — replace на категорию', () => {
  assert.deepEqual(closeSelectedTarget(null, true), { action: 'none' });
  assert.deepEqual(closeSelectedTarget(WORKS[0], true), { action: 'back' });
  assert.deepEqual(closeSelectedTarget(WORKS[1], false), { action: 'replace', url: '/stones' });
});
