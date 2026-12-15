import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storagePathFromUrl, storagePathsForWork, splitStoragePath } from './storagePaths.ts';

const URL =
  'https://giepcxbhvbeeksaclgbd.supabase.co/storage/v1/object/public/paintings/full_123.jpg';

test('storagePathFromUrl: root file', () => {
  assert.equal(storagePathFromUrl(URL), 'full_123.jpg');
});
test('storagePathFromUrl: legacy subfolder file', () => {
  assert.equal(
    storagePathFromUrl(URL.replace('paintings/full_', 'paintings/paintings/full_')),
    'paintings/full_123.jpg',
  );
});
test('storagePathFromUrl: strips query string', () => {
  assert.equal(storagePathFromUrl(URL + '?t=1'), 'full_123.jpg');
});
test('storagePathFromUrl: non-paintings / empty', () => {
  assert.equal(storagePathFromUrl('https://example.com/pic.jpg'), null);
  assert.equal(storagePathFromUrl(''), null);
  assert.equal(storagePathFromUrl(null), null);
});
test('storagePathsForWork: both files, deduped', () => {
  assert.deepEqual(
    storagePathsForWork({ image_url: URL, thumb_url: URL.replace('full_', 'thumb_') }),
    ['full_123.jpg', 'thumb_123.jpg'],
  );
  assert.deepEqual(storagePathsForWork({ image_url: URL, thumb_url: URL }), ['full_123.jpg']);
  assert.deepEqual(storagePathsForWork({}), []);
});
test('storagePathsForWork: include work_images photos and deduplicate the cover', () => {
  assert.deepEqual(
    storagePathsForWork({
      image_url: URL,
      thumb_url: URL.replace('full_', 'thumb_'),
      images: [
        { image_url: URL, thumb_url: URL.replace('full_', 'thumb_') },
        { image_url: URL.replace('123', '456'), thumb_url: URL.replace('full_123', 'thumb_456') },
      ],
    }),
    ['full_123.jpg', 'thumb_123.jpg', 'full_456.jpg', 'thumb_456.jpg'],
  );
});
test('splitStoragePath: root and nested paths', () => {
  assert.deepEqual(splitStoragePath('full_1.jpg'), { directory: '', fileName: 'full_1.jpg' });
  assert.deepEqual(splitStoragePath('legacy/full_123.jpg'), {
    directory: 'legacy',
    fileName: 'full_123.jpg',
  });
  assert.deepEqual(splitStoragePath('a/b/c.jpg'), { directory: 'a/b', fileName: 'c.jpg' });
});
test('storagePathFromUrl: malformed % returns null instead of URIError', () => {
  assert.equal(storagePathFromUrl(URL.replace('full_123', 'bad%2')), null);
  assert.equal(storagePathFromUrl(URL.replace('full_123', 'bad%')), null);
});
