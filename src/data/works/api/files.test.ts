import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  uploadWorkImagePair,
  removePaintingFiles,
  cleanupUnreferencedUploads,
  flushPendingStorageCleanup,
} from './files.ts';
import {
  queuePendingStorageCleanup,
  readPendingStorageCleanup,
} from '@/data/works/storageCleanup.ts';
import { URL, fakeStore, makeFake } from './fakeClient.ts';

test('uploadWorkImagePair: full+thumb uploaded, URL via getPublicUrl; thumbnail failure returns full path', async () => {
  const f = makeFake();
  const ok = await uploadWorkImagePair(
    f.client,
    new File(['a'], 'a.jpg'),
    new File(['b'], 'b.jpg'),
    's1',
  );
  assert.equal(ok.error, null);
  assert.deepEqual(ok.paths, ['full_s1.jpg', 'thumb_s1.jpg']);
  assert.equal(ok.images[0].image_url, 'https://fake/paintings/full_s1.jpg');
  assert.equal(ok.images[0].thumb_url, 'https://fake/paintings/thumb_s1.jpg');
  f.flags.uploadError = true;
  const bad = await uploadWorkImagePair(
    f.client,
    new File(['a'], 'a.jpg'),
    new File(['b'], 'b.jpg'),
    's2',
  );
  assert.notEqual(bad.error, null);
  assert.deepEqual(bad.paths, []);
  assert.deepEqual(bad.images, []);
  // Thumbnail failure: the already-uploaded full image is returned in paths so the caller
  // can remove it in catch; otherwise it would remain orphaned until the cron job runs.
  f.flags.uploadError = false;
  f.flags.uploadErrorThumb = true;
  const badThumb = await uploadWorkImagePair(
    f.client,
    new File(['a'], 'a.jpg'),
    new File(['b'], 'b.jpg'),
    's3',
  );
  assert.notEqual(badThumb.error, null);
  assert.deepEqual(badThumb.paths, ['full_s3.jpg']);
  assert.deepEqual(badThumb.images, []);
});
test('removePaintingFiles: success confirmed by list(); remove error / unconfirmed removal is queued', async () => {
  const f = makeFake();
  const { store } = fakeStore();
  f.bucket.set('full_1.jpg', 'x');
  assert.equal(await removePaintingFiles(f.client, ['full_1.jpg'], { store }), true);
  assert.equal(f.bucket.has('full_1.jpg'), false);
  assert.deepEqual(readPendingStorageCleanup(store), []);
  f.bucket.set('full_2.jpg', 'x');
  f.flags.removeError = true;
  assert.equal(await removePaintingFiles(f.client, ['full_2.jpg'], { store }), false);
  assert.deepEqual(readPendingStorageCleanup(store), ['full_2.jpg']);
  f.flags.removeError = false;
  f.flags.removeNoop = true;
  assert.equal(await removePaintingFiles(f.client, ['full_2.jpg'], { store }), false);
  assert.deepEqual(readPendingStorageCleanup(store), ['full_2.jpg']);
  f.flags.removeNoop = false;
  assert.equal(await removePaintingFiles(f.client, ['full_2.jpg'], { store }), true);
});
test('cleanupUnreferencedUploads: referenced file stays, orphan is removed; check error returns false and deletes nothing', async () => {
  const f = makeFake();
  const { store } = fakeStore();
  f.db.work_images.push({ id: 'im1', work_id: '1', image_url: URL, thumb_url: '' });
  f.bucket.set('full_1.jpg', 'x');
  f.bucket.set('full_9.jpg', 'x');
  assert.equal(
    await cleanupUnreferencedUploads(f.client, ['full_1.jpg', 'full_9.jpg'], { store }),
    true,
  );
  assert.equal(f.bucket.has('full_1.jpg'), true);
  assert.equal(f.bucket.has('full_9.jpg'), false);
  f.bucket.set('full_8.jpg', 'x');
  f.flags.imagesQueryError = true;
  assert.equal(await cleanupUnreferencedUploads(f.client, ['full_8.jpg'], { store }), false);
  assert.equal(f.bucket.has('full_8.jpg'), true);
});
test('flushPendingStorageCleanup: missing files leave the queue without remove; failed remove is retried; success empties the queue', async () => {
  const f = makeFake();
  const { store } = fakeStore();
  queuePendingStorageCleanup(['full_1.jpg', 'full_2.jpg'], store);
  f.bucket.set('full_2.jpg', 'x');
  // remove is a no-op: full_2 is not deleted; the post-list check shows it is still present, so it remains queued for retry.
  // full_1 is already gone, so it leaves the queue without calling remove.
  f.flags.removeNoop = true;
  await flushPendingStorageCleanup(f.client, { store });
  assert.deepEqual(readPendingStorageCleanup(store), ['full_2.jpg']);
  // remove succeeds: full_2 is deleted and list() confirms it -> the queue is empty.
  f.flags.removeNoop = false;
  await flushPendingStorageCleanup(f.client, { store });
  assert.deepEqual(readPendingStorageCleanup(store), []);
});
test('removePaintingFiles and flushPendingStorageCleanup: thrown remove() queues without throwing', async () => {
  const f = makeFake();
  const { store } = fakeStore();
  f.bucket.set('full_throw.jpg', 'x');
  f.flags.removeThrow = true;
  assert.equal(await removePaintingFiles(f.client, ['full_throw.jpg'], { store }), false);
  assert.deepEqual(readPendingStorageCleanup(store), ['full_throw.jpg']);
  await flushPendingStorageCleanup(f.client, { store });
  assert.deepEqual(readPendingStorageCleanup(store), ['full_throw.jpg']);
  f.flags.removeThrow = false;
  await flushPendingStorageCleanup(f.client, { store });
  assert.equal(f.bucket.has('full_throw.jpg'), false);
  assert.deepEqual(readPendingStorageCleanup(store), []);
});
