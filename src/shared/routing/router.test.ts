import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, pathFor, workPath, findWork } from '@/shared/routing/router.ts';
import type { Work } from '@/shared/core/types.ts';
test('router: pretty URLs parse', () => {
  assert.deepEqual(parseRoute('/'), { page: 'home', admin: false });
  assert.deepEqual(parseRoute('/catalog'), { page: 'catalog', admin: false });
  assert.deepEqual(parseRoute('/stones'), { page: 'stones', admin: false });
  assert.deepEqual(parseRoute('/order'), { page: 'order', admin: false });
  assert.deepEqual(parseRoute('/privacy'), { page: 'privacy', admin: false });
  assert.deepEqual(parseRoute('/privacy/'), { page: 'privacy', admin: false });
  assert.deepEqual(parseRoute('/admin'), { page: 'home', admin: true });
  assert.deepEqual(parseRoute('/stones/'), { page: 'stones', admin: false });
});
test('router: unknown path falls back to home', () => {
  assert.deepEqual(parseRoute('/nope'), { page: 'home', admin: false });
});
test('router: pathFor', () => {
  assert.equal(pathFor('catalog', false), '/catalog');
  assert.equal(pathFor('stones', false), '/stones');
  assert.equal(pathFor('order', false), '/order');
  assert.equal(pathFor('privacy', false), '/privacy');
  assert.equal(pathFor('home', true), '/admin');
  assert.equal(pathFor('home', false), '/');
});

test('router: deep link to a work /paintings/<id>', () => {
  assert.deepEqual(parseRoute('/paintings/abc-123'), {
    page: 'paintings',
    admin: false,
    work: 'abc-123',
  });
  assert.deepEqual(parseRoute('/stones/abc-123/'), {
    page: 'stones',
    admin: false,
    work: 'abc-123',
  });
  assert.deepEqual(parseRoute('/paintings/'), { page: 'paintings', admin: false });
  assert.deepEqual(parseRoute('/paintings/%D0%BC%D0%BE%D1%80%D0%B5'), {
    page: 'paintings',
    admin: false,
    work: 'море',
  });
  assert.deepEqual(parseRoute('/paintings/a/b'), { page: 'home', admin: false });
});
test('router: workPath is canonical — slug from English title; findWork supports ID and slug', () => {
  const w: Work = {
    id: 'abc-123',
    title_ru: 'Морской бриз',
    title_en: 'Sea Breeze',
    category: 'paintings',
    status: 'available',
  };
  const hidden: Work = { id: 'h-1', title_ru: 'Скрытая', category: 'paintings', status: 'hidden' };
  assert.equal(workPath(w), '/paintings/sea-breeze');
  assert.equal(findWork([w, hidden], 'abc-123'), w);
  assert.equal(findWork([w], 'sea-breeze'), w);
  assert.equal(findWork([w], 'morskoj-briz'), w);
  assert.equal(findWork([w, hidden], 'h-1'), undefined);
  assert.equal(findWork([w], 'nope'), undefined);
});

test('router: findWork respects the category in the URL', () => {
  const p: Work = { id: '1', title_ru: 'Картина', category: 'paintings', status: 'available' };
  const s: Work = { id: '2', title_ru: 'Камень', category: 'stones', status: 'available' };
  assert.equal(findWork([p, s], '1', 'paintings'), p);
  assert.equal(findWork([p, s], '1', 'stones'), undefined);
  assert.equal(findWork([p, s], '1'), p);
  assert.equal(findWork([p, s], '2', 'paintings'), undefined);
});

test('router: workPath uses ID on slug collision, ignores hidden collisions, and falls back to ID for empty titles', () => {
  const a: Work = {
    id: '1',
    title_ru: 'Море',
    title_en: 'Sea',
    category: 'paintings',
    status: 'available',
  };
  const b: Work = {
    id: '2',
    title_ru: 'Море 2',
    title_en: 'Sea',
    category: 'paintings',
    status: 'available',
  };
  const hidden: Work = {
    id: '3',
    title_ru: 'Море 3',
    title_en: 'Sea',
    category: 'paintings',
    status: 'hidden',
  };
  assert.equal(workPath(a, [a, b]), '/paintings/1');
  assert.equal(workPath(b, [a, b]), '/paintings/2');
  assert.equal(workPath(a, [a, hidden]), '/paintings/sea');
  const noTitle: Work = { id: '9', title_ru: '', category: 'stones', status: 'available' };
  assert.equal(workPath(noTitle), '/stones/9');
  assert.equal(findWork([a, b], '1'), a);
  assert.equal(findWork([a, b], 'sea'), a);
});

test('router: identical slugs in different categories do not conflict', () => {
  const p: Work = {
    id: '1',
    title_ru: 'Море',
    title_en: 'Sea',
    category: 'paintings',
    status: 'available',
  };
  const s: Work = {
    id: '2',
    title_ru: 'Камень',
    title_en: 'Sea',
    category: 'stones',
    status: 'available',
  };
  assert.equal(workPath(p, [p, s]), '/paintings/sea');
  assert.equal(workPath(s, [p, s]), '/stones/sea');
  assert.equal(findWork([p, s], 'sea', 'paintings'), p);
  assert.equal(findWork([p, s], 'sea', 'stones'), s);
});
