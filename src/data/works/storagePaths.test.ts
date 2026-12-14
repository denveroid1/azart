import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  storagePathFromUrl,
  storagePathsForWork,
  queuePendingStorageCleanup,
  readPendingStorageCleanup,
  clearPendingStorageCleanup,
  isStorageRemoveComplete,
  splitGoneAlive,
  splitStoragePath,
  probeFilesExist,
  type StorageListClient,
} from '@/data/works/storagePaths.ts';
import type { PendingStore } from '@/shared/lib/localStorage.ts';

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

test('pending cleanup: queue/read/clear, dedup', () => {
  const m = new Map<string, string>();
  const s: PendingStore = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
  queuePendingStorageCleanup(['full_1.jpg'], s);
  queuePendingStorageCleanup(['full_1.jpg', 'thumb_1.jpg'], s);
  assert.deepEqual(readPendingStorageCleanup(s), ['full_1.jpg', 'thumb_1.jpg']);
  clearPendingStorageCleanup(['full_1.jpg'], s);
  assert.deepEqual(readPendingStorageCleanup(s), ['thumb_1.jpg']);
  clearPendingStorageCleanup(['thumb_1.jpg'], s);
  assert.equal(s.getItem('azart-pending-storage-cleanup'), null);
});

test('isStorageRemoveComplete: removal is confirmed only when all files are gone (false)', () => {
  assert.equal(isStorageRemoveComplete(['a.jpg', 'b.jpg'], [false, false]), true);
  assert.equal(isStorageRemoveComplete(['a.jpg'], [false]), true);
  assert.equal(isStorageRemoveComplete(['a.jpg', 'b.jpg'], [false, true]), false);
  assert.equal(isStorageRemoveComplete(['a.jpg'], [true]), false);
  assert.equal(isStorageRemoveComplete(['a.jpg'], [null]), false);
  assert.equal(isStorageRemoveComplete(['a.jpg', 'b.jpg'], [false]), false);
  assert.equal(isStorageRemoveComplete([], []), true);
});

test('splitGoneAlive: false — gone, true/null — alive', () => {
  assert.deepEqual(splitGoneAlive(['a.jpg', 'b.jpg', 'c.jpg'], [false, true, null]), {
    gone: ['a.jpg'],
    alive: ['b.jpg', 'c.jpg'],
  });
  assert.deepEqual(splitGoneAlive([], []), { gone: [], alive: [] });
});

// Integration test for the App.tsx flow: remove -> list() -> queue cleanup
// only confirmed removals -> a subsequent flush retries the remaining files.
test('storage cleanup flow: queue is cleared only after list() confirmation', () => {
  const m = new Map<string, string>();
  const s: PendingStore = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
  const paths = ['full_1.jpg', 'thumb_1.jpg'];
  // 1. remove() returned no error, but list() did not confirm removal: both files remain queued.
  queuePendingStorageCleanup(paths, s);
  const afterRemove = splitGoneAlive(paths, [true, true]);
  assert.deepEqual(afterRemove.gone, []);
  assert.deepEqual(readPendingStorageCleanup(s), paths);
  // 2. flush: list() shows that the first file is gone and the second is still present.
  const flush1 = splitGoneAlive(paths, [false, true]);
  clearPendingStorageCleanup(flush1.gone, s);
  assert.deepEqual(readPendingStorageCleanup(s), ['thumb_1.jpg']);
  assert.equal(isStorageRemoveComplete(['thumb_1.jpg'], [true]), false);
  // 3. Second flush: the other file is gone too — the queue is empty.
  const flush2 = splitGoneAlive(['thumb_1.jpg'], [false]);
  assert.equal(isStorageRemoveComplete(['thumb_1.jpg'], [false]), true);
  clearPendingStorageCleanup(flush2.gone, s);
  assert.equal(s.getItem('azart-pending-storage-cleanup'), null);
});

test('splitStoragePath: root and nested paths', () => {
  assert.deepEqual(splitStoragePath('full_1.jpg'), { directory: '', fileName: 'full_1.jpg' });
  assert.deepEqual(splitStoragePath('legacy/full_123.jpg'), {
    directory: 'legacy',
    fileName: 'full_123.jpg',
  });
  assert.deepEqual(splitStoragePath('a/b/c.jpg'), { directory: 'a/b', fileName: 'c.jpg' });
});
test('probeFilesExist: root and nested files, missing file, and error', async () => {
  // Fake client: list() sees only its own directory, just like real Storage.
  const filesByDir: Record<string, string[]> = { '': ['full_1.jpg'], legacy: ['full_123.jpg'] };
  const fake: StorageListClient = {
    storage: {
      from: () => ({
        list: async (dir: string, opts: { search: string }) => ({
          data: (filesByDir[dir] || [])
            .filter((n) => n.includes(opts.search))
            .map((n) => ({ name: n })),
          error: null,
        }),
      }),
    },
  };
  assert.deepEqual(await probeFilesExist(fake, ['full_1.jpg']), [true]);
  // Audit case: the old code searched for 'legacy/full_123.jpg' at the root and returned false.
  assert.deepEqual(await probeFilesExist(fake, ['legacy/full_123.jpg']), [true]);
  assert.deepEqual(await probeFilesExist(fake, ['legacy/nope.jpg']), [false]);
  assert.deepEqual(await probeFilesExist(fake, []), []);
  assert.deepEqual(await probeFilesExist(null, ['full_1.jpg']), [null]);
  const errClient: StorageListClient = {
    storage: { from: () => ({ list: async () => ({ data: null, error: new Error('boom') }) }) },
  };
  assert.deepEqual(await probeFilesExist(errClient, ['full_1.jpg']), [null]);
});

test('storagePathFromUrl: malformed % returns null instead of URIError', () => {
  assert.equal(storagePathFromUrl(URL.replace('full_123', 'bad%2')), null);
  assert.equal(storagePathFromUrl(URL.replace('full_123', 'bad%')), null);
});
test('probeFilesExist: without a session, all results are null and list() is not called', async () => {
  let listed = 0;
  const client: StorageListClient = {
    storage: {
      from: () => ({
        list: async () => {
          listed++;
          return { data: [{ name: 'f.jpg' }], error: null };
        },
      }),
    },
    auth: { getSession: async () => ({ data: { session: null } }) },
  };
  assert.deepEqual(await probeFilesExist(client, ['f.jpg']), [null]);
  assert.equal(listed, 0);
});
test('probeFilesExist: with a session, list() works as before', async () => {
  const client: StorageListClient = {
    storage: { from: () => ({ list: async () => ({ data: [{ name: 'f.jpg' }], error: null }) }) },
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
  };
  assert.deepEqual(await probeFilesExist(client, ['f.jpg', 'gone.jpg']), [true, false]);
});
