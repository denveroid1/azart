import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unsafeCast } from '@/data/supabase/cast.ts';
import type { Work } from '@/shared/core/types.ts';
import { computeSortOrder, saveWork, reorderWorks, deleteWork, deleteWorks } from './mutations.ts';
import { FORM, URL, makeFake } from './fakeClient.ts';

test('computeSortOrder: new work gets global max+10; edit and category change preserve position', () => {
  const works: Work[] = [
    { id: '1', title_ru: 'А', category: 'paintings', status: 'available', sort_order: 100 },
    { id: '2', title_ru: 'Б', category: 'stones', status: 'available', sort_order: 50 },
  ];
  assert.equal(computeSortOrder(works, FORM, null), 110);
  assert.equal(computeSortOrder(works, FORM, works[0]), 100);
  assert.equal(computeSortOrder(works, { ...FORM, category: 'stones' }, works[0]), 100);
});
test('saveWork: RPC includes sort_order and photos, dimensions use parseDimension; RPC error is returned', async () => {
  const f = makeFake();
  f.db.gallery.push({
    id: '9',
    title_ru: 'Старая',
    category: 'paintings',
    status: 'available',
    sort_order: 100,
  });
  const { error } = await saveWork(f.client, {
    form: FORM,
    editing: null,
    works: unsafeCast<Work[]>(f.db.gallery),
    images: [{ image_url: URL, thumb_url: URL.replace('full_', 'thumb_') }],
  });
  assert.equal(error, null);
  assert.equal(f.rpcCalls.length, 1);
  assert.equal(f.rpcCalls[0].p_sort_order, 110);
  assert.equal(f.rpcCalls[0].p_price, 250);
  assert.equal(f.rpcCalls[0].p_width_cm, 10.5);
  assert.equal(f.rpcCalls[0].p_style_key, 'abstract');
  assert.deepEqual(f.rpcCalls[0].p_tag_keys, ['flowers']);
  assert.equal(f.rpcCalls[0].p_height_cm, null);
  assert.equal((f.rpcCalls[0].p_images as unknown[]).length, 1);
  assert.equal(f.db.gallery.length, 2);
  assert.equal(f.db.work_images.length, 1);
  f.flags.rpcError = true;
  const bad = await saveWork(f.client, { form: FORM, editing: null, works: [], images: [] });
  assert.equal(bad.error?.message, 'rpc boom');
  assert.equal(f.db.gallery.length, 2);
});
test('deleteWork: row and files deleted; database error returns error and changes nothing', async () => {
  const f = makeFake();
  const w: Work = {
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    image_url: URL,
    thumb_url: URL.replace('full_', 'thumb_'),
  };
  f.db.gallery.push({ id: '1', title_ru: 'А', category: 'paintings', status: 'available' });
  f.bucket.set('full_1.jpg', 'x');
  f.bucket.set('thumb_1.jpg', 'x');
  const ok = await deleteWork(f.client, w);
  assert.equal(ok.error, null);
  assert.equal(f.db.gallery.length, 0);
  assert.equal(f.bucket.size, 0);
  f.db.gallery.push({ id: '2', title_ru: 'Б', category: 'paintings', status: 'available' });
  f.bucket.set('full_2.jpg', 'x');
  f.flags.deleteError = true;
  const bad = await deleteWork(f.client, {
    ...w,
    id: '2',
    image_url: 'https://fake/paintings/full_2.jpg',
    thumb_url: undefined,
  });
  assert.equal(bad.error?.message, 'delete boom');
  assert.equal(f.db.gallery.length, 1);
  assert.equal(f.bucket.has('full_2.jpg'), true);
});
test('deleteWorks: one .in() query deletes both works and their files', async () => {
  const f = makeFake();
  f.db.gallery.push({ id: '1', title_ru: 'А', category: 'paintings', status: 'available' });
  f.db.gallery.push({ id: '2', title_ru: 'Б', category: 'paintings', status: 'available' });
  f.bucket.set('full_1.jpg', 'x');
  f.bucket.set('full_2.jpg', 'x');
  const res = await deleteWorks(f.client, [
    {
      id: '1',
      title_ru: 'А',
      category: 'paintings',
      status: 'available',
      image_url: 'https://fake/paintings/full_1.jpg',
    },
    {
      id: '2',
      title_ru: 'Б',
      category: 'paintings',
      status: 'available',
      image_url: 'https://fake/paintings/full_2.jpg',
    },
  ]);
  assert.equal(res.error, null);
  assert.equal(f.db.gallery.length, 0);
  assert.equal(f.bucket.size, 0);
});
test('reorderWorks: ordered_ids sent in one RPC; RPC error is returned', async () => {
  const f = makeFake();
  f.db.gallery.push({
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    sort_order: 10,
  });
  f.db.gallery.push({
    id: '2',
    title_ru: 'Б',
    category: 'paintings',
    status: 'available',
    sort_order: 20,
  });
  const { error } = await reorderWorks(f.client, ['2', '1']);
  assert.equal(error, null);
  assert.equal(f.db.gallery.find((r) => r.id === '2')?.sort_order, 10);
  assert.equal(f.db.gallery.find((r) => r.id === '1')?.sort_order, 20);
  f.flags.rpcError = true;
  const bad = await reorderWorks(f.client, ['1', '2']);
  assert.equal(bad.error?.message, 'rpc boom');
});
test('deleteWork and deleteWorks: thrown Storage remove() does not fail after DB delete', async () => {
  const f = makeFake();
  f.flags.removeThrow = true;
  f.db.gallery.push({ id: '1', title_ru: 'А', category: 'paintings', status: 'available' });
  f.bucket.set('full_1.jpg', 'x');
  const single = await deleteWork(f.client, {
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    image_url: 'https://fake/paintings/full_1.jpg',
  });
  assert.equal(single.error, null);
  assert.equal(f.db.gallery.length, 0);
  assert.equal(f.bucket.has('full_1.jpg'), true);

  f.db.gallery.push({ id: '2', title_ru: 'Б', category: 'paintings', status: 'available' });
  f.bucket.set('full_2.jpg', 'x');
  const bulk = await deleteWorks(f.client, [
    {
      id: '2',
      title_ru: 'Б',
      category: 'paintings',
      status: 'available',
      image_url: 'https://fake/paintings/full_2.jpg',
    },
  ]);
  assert.equal(bulk.error, null);
  assert.equal(f.db.gallery.length, 0);
  assert.equal(f.bucket.has('full_2.jpg'), true);
});
