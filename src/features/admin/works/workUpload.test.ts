import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadWorkPhotos, newFileStamp } from '@/features/admin/works/workUpload.ts';
import type { GalleryClient } from '@/data/works/api/client.ts';
import type { Work, WorkForm } from '@/shared/core/types.ts';
import { MAX_UPLOAD_FILE_SIZE_BYTES } from '@/shared/core/config.ts';

// Fake client, like the one in data/works/api/fakeClient.ts, but minimal: uploadWorkPhotos
// touches only rpc('save_work_with_images'), storage (upload/getPublicUrl/
// remove/list), and from('work_images').select().in() (reference check during rollback).
// compress is mocked: it returns the file without canvas/createImageBitmap.
type DbRow = Record<string, unknown>;

function makeFake() {
  const db = { work_images: [] as DbRow[] };
  const bucket = new Map<string, string>(); // path -> file.name (which file was uploaded)
  const flags = { rpcError: false, uploadError: false, uploadErrorThumb: false };
  let thumbCalls = 0; // thumbnail of the second file, as described in the test comment
  const rpcCalls: Array<Record<string, unknown>> = [];
  // FakeQuery is a minimal GalleryQuery: uploadWorkPhotos actually calls
  // only select().in(), but GalleryTableBuilder also requires the other methods
  // (update/delete/upsert are required by the type only; the test does not call them).
  class FakeQuery {
    private rows: DbRow[];
    constructor(rows: DbRow[]) {
      this.rows = [...rows];
    }
    select(_cols: string): FakeQuery {
      return this;
    }
    order(_col: string, _opts: { ascending: boolean }): FakeQuery {
      return this;
    }
    range(from: number, to: number): FakeQuery {
      this.rows = this.rows.slice(from, to + 1);
      return this;
    }
    eq(col: string, val: unknown): FakeQuery {
      this.rows = this.rows.filter((r) => r[col] === val);
      return this;
    }
    in(col: string, vals: unknown[]): FakeQuery {
      this.rows = this.rows.filter((r) => (vals as unknown[]).includes(r[col]));
      return this;
    }
    async maybeSingle(): Promise<{ data: unknown | null; error: { message: string } | null }> {
      return { data: (this.rows[0] as unknown) ?? null, error: null };
    }
    then<TResult1 = { data: unknown | null; error: { message: string } | null }, TResult2 = never>(
      onfulfilled?:
        | ((value: {
            data: unknown | null;
            error: { message: string } | null;
          }) => TResult1 | PromiseLike<TResult1>)
        | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): PromiseLike<TResult1 | TResult2> {
      return Promise.resolve({ data: this.rows as unknown, error: null }).then(
        onfulfilled,
        onrejected,
      );
    }
  }
  const client: GalleryClient = {
    from: (_table: string) => ({
      select: (_cols: string) => new FakeQuery(db.work_images),
      update: (_vals: Record<string, unknown>) => new FakeQuery(db.work_images),
      delete: () => new FakeQuery(db.work_images),
      upsert: async (_rows: unknown[], _opts?: { onConflict: string }) => ({
        data: null,
        error: null,
      }),
    }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'save_work_with_images') {
        rpcCalls.push(args);
        if (flags.rpcError) return { error: { message: 'rpc boom' } };
        // A successful RPC "saves" the photos, so rollback sees them as referenced.
        for (const im of args.p_images as Array<{ image_url: string; thumb_url: string }>) {
          db.work_images.push({ image_url: im.image_url, thumb_url: im.thumb_url });
        }
      }
      return { error: null };
    },
    storage: {
      from: (_bucket: string) => ({
        upload: async (path: string, file: unknown) => {
          if (flags.uploadError) return { error: { message: 'upload boom' } };
          if (flags.uploadErrorThumb && path.startsWith('thumb_')) {
            thumbCalls += 1;
            if (thumbCalls === 2) return { error: { message: 'thumb boom' } };
          }
          bucket.set(path, (file as File).name);
          return { error: null };
        },
        remove: async (paths: string[]) => {
          for (const p of paths) bucket.delete(p);
          return { error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: 'https://fake/' + path } }),
        list: async (dir: string, opts: { limit: number; search: string }) => {
          const data = [...bucket.keys()]
            .filter((p) => {
              const parts = p.split('/');
              const file = parts.pop() || '';
              return parts.join('/') === dir && file === opts.search;
            })
            .map((p) => ({ name: p.split('/').pop() || '' }));
          return { data, error: null };
        },
      }),
    },
  };
  return { client, db, bucket, flags, rpcCalls };
}

const FORM: WorkForm = {
  title_ru: 'Т',
  title_en: 'E',
  category: 'paintings',
  description_ru: '',
  description_en: '',
  price: '',
  status: 'available',
  youtube_url: '',
  width_cm: '',
  height_cm: '',
  depth_cm: '',
  is_category_main: false,
  is_on_main_page: false,
  style_key: '',
  tag_keys: [],
};
const fakeCompress = async (f: File) =>
  new File(['c'], 'compressed-' + f.name, { type: 'image/jpeg' });
const file = (name: string) => new File(['x'], name, { type: 'image/png' });

test('uploadWorkPhotos: success — 2 files, RPC receives kept files first, files are in Storage', async () => {
  const f = makeFake();
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png'), file('b.png')],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.deepEqual(res, { ok: true });
  assert.equal(f.rpcCalls.length, 1);
  const images = f.rpcCalls[0].p_images as Array<{ image_url: string; thumb_url: string }>;
  assert.equal(images.length, 2);
  // URL is getPublicUrl(path), not the filename: 'https://fake/full_<stamp>.jpg',
  // while the compressed filename exists only in the bucket (the Map value). Therefore,
  // verify compression through the bucket and URL shape through full_*.jpg.
  assert.ok(/^https:\/\/fake\/full_.*\.jpg$/.test(images[0].image_url));
  assert.ok(/^https:\/\/fake\/thumb_.*\.jpg$/.test(images[0].thumb_url));
  assert.deepEqual([...f.bucket.values()].sort(), [
    'compressed-a.png',
    'compressed-a.png',
    'compressed-b.png',
    'compressed-b.png',
  ]);
  assert.equal(f.bucket.size, 4); // full+thumb pair for each file
});

test('uploadWorkPhotos: RPC failure rolls back and removes uploaded files from Storage', async () => {
  const f = makeFake();
  f.flags.rpcError = true;
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png')],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.equal(res.ok, false);
  assert.ok('error' in res && res.error.message === 'rpc boom');
  assert.equal(f.bucket.size, 0); // rollback through cleanupUnreferencedUploads
  assert.equal(f.db.work_images.length, 0);
});

test('uploadWorkPhotos: second file thumbnail failure rolls back all uploaded files', async () => {
  const f = makeFake();
  f.flags.uploadErrorThumb = true;
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png'), file('b.png')],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.equal(res.ok, false);
  assert.equal(f.bucket.size, 0); // first file pair + second file full image — all are in uploadedPaths
});

test('uploadWorkPhotos: unsupported image formats are rejected before compression or upload', async () => {
  const f = makeFake();
  let compressCalls = 0;
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [new File(['x'], 'photo.heic', { type: 'image/heic' })],
    keptIds: [],
    compress: async (input) => {
      compressCalls += 1;
      return fakeCompress(input);
    },
  });
  assert.deepEqual(res, { ok: false, reason: 'unsupportedImage' });
  assert.equal(compressCalls, 0);
  assert.equal(f.bucket.size, 0);
  assert.equal(f.rpcCalls.length, 0);
});

test('uploadWorkPhotos: compression failure happens before any Storage upload', async () => {
  const f = makeFake();
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png'), file('b.png')],
    keptIds: [],
    compress: async (input) => {
      if (input.name === 'b.png') throw new Error('decode failed');
      return fakeCompress(input);
    },
  });
  assert.equal(res.ok, false);
  assert.ok('error' in res && res.error.message === 'decode failed');
  assert.equal(f.bucket.size, 0);
  assert.equal(f.rpcCalls.length, 0);
});

test('uploadWorkPhotos: oversized file is rejected before a single byte is uploaded', async () => {
  const f = makeFake();
  const big = new File([new Uint8Array(MAX_UPLOAD_FILE_SIZE_BYTES + 1)], 'big.png');
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png'), big],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.deepEqual(res, { ok: false, reason: 'fileTooBig' });
  assert.equal(f.bucket.size, 0);
  assert.equal(f.rpcCalls.length, 0);
});

test('uploadWorkPhotos: no photos or too many photos returns a reason without network calls', async () => {
  const f = makeFake();
  const empty = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.deepEqual(empty, { ok: false, reason: 'noPhoto' });
  const many = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('1.png'), file('2.png'), file('3.png'), file('4.png')],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.deepEqual(many, { ok: false, reason: 'photosMax' });
  assert.equal(f.bucket.size, 0);
  assert.equal(f.rpcCalls.length, 0);
});

test('uploadWorkPhotos: editing keeps retained photos first and removes deleted old photos from Storage', async () => {
  const f = makeFake();
  // Old files are already in Storage, as they would be after a previous upload.
  f.bucket.set('full_old1.jpg', 'old1');
  f.bucket.set('thumb_old1.jpg', 'old1');
  f.bucket.set('full_old2.jpg', 'old2');
  f.bucket.set('thumb_old2.jpg', 'old2');
  const editing = {
    id: '1',
    title_ru: 'Т',
    title_en: 'E',
    category: 'paintings',
    status: 'available',
    images: [
      // URLs must contain '/paintings/': storagePathFromUrl extracts the path
      // only after the '/<bucket>/' marker, while 'https://fake/full_old2.jpg'
      // returns null, so the removed photo was never added to toRemove.
      {
        id: 'im1',
        work_id: '1',
        image_url: 'https://fake/paintings/full_old1.jpg',
        thumb_url: 'https://fake/paintings/thumb_old1.jpg',
      },
      {
        id: 'im2',
        work_id: '1',
        image_url: 'https://fake/paintings/full_old2.jpg',
        thumb_url: 'https://fake/paintings/thumb_old2.jpg',
      },
    ],
  } as unknown as Work;
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing,
    works: [],
    files: [file('new.png')],
    keptIds: ['im1'],
    compress: fakeCompress,
  });
  assert.deepEqual(res, { ok: true });
  const images = f.rpcCalls[0].p_images as Array<{ image_url: string }>;
  assert.equal(images.length, 2);
  assert.ok(images[0].image_url.includes('full_old1.jpg')); // kept photo remains first
  assert.ok(!f.bucket.has('full_old2.jpg') && !f.bucket.has('thumb_old2.jpg')); // removed photo is gone
  assert.ok(f.bucket.has('full_old1.jpg')); // kept photo remains in place
});

test('newFileStamp: uses randomUUID when available, otherwise a unique fallback', () => {
  assert.equal(newFileStamp({ randomUUID: () => 'fixed-uuid' }), 'fixed-uuid');
  // Without randomUUID (older browser, HTTP), the old fallback was 'f' + Date.now() —
  // 1,000 calls within one millisecond would produce the same name. Now they are all unique.
  const stamps = new Set<string>();
  for (let i = 0; i < 1000; i++) stamps.add(newFileStamp({}));
  assert.equal(stamps.size, 1000);
  for (const s of stamps) assert.match(s, /^[a-z0-9-]+$/); // safe for a Storage filename
  assert.match(newFileStamp(undefined), /^[a-z0-9-]+$/);
});

test('uploadWorkPhotos: rollback cleanup failure does not escape or replace the original error', async () => {
  const f = makeFake();
  f.flags.rpcError = true;
  // Rollback (cleanupUnreferencedUploads) calls storage.getPublicUrl — make that call fail.
  const origFrom = f.client.storage.from;
  let calls = 0;
  f.client.storage.from = (b: string) => {
    const bucket = origFrom(b);
    return {
      ...bucket,
      getPublicUrl: (path: string) => {
        // Fail it only after the RPC: before that, the upload itself needs getPublicUrl.
        if (f.rpcCalls.length === 0) return bucket.getPublicUrl(path);
        calls += 1;
        throw new Error('getPublicUrl boom ' + path);
      },
    };
  };
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing: null,
    works: [],
    files: [file('a.png')],
    keptIds: [],
    compress: fakeCompress,
  });
  assert.equal(res.ok, false);
  assert.ok('error' in res && res.error.message === 'rpc boom'); // the original error is preserved, not the rollback error
  assert.ok(calls > 0);
});

test('uploadWorkPhotos: old-file cleanup failure after successful RPC does not turn success into failure', async () => {
  const f = makeFake();
  const editing = {
    id: '1',
    title_ru: 'Т',
    title_en: 'E',
    category: 'paintings',
    status: 'available',
    images: [
      {
        id: 'im1',
        work_id: '1',
        image_url: 'https://fake/paintings/full_old1.jpg',
        thumb_url: 'https://fake/paintings/thumb_old1.jpg',
      },
      {
        id: 'im2',
        work_id: '1',
        image_url: 'https://fake/paintings/full_old2.jpg',
        thumb_url: 'https://fake/paintings/thumb_old2.jpg',
      },
    ],
  } as unknown as Work;
  // Make remove() throw: the database save succeeds, but old-photo cleanup throws.
  const origFrom = f.client.storage.from;
  f.client.storage.from = (b: string) => ({
    ...origFrom(b),
    remove: async () => {
      throw new Error('remove boom');
    },
  });
  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing,
    works: [],
    files: [],
    keptIds: ['im1'],
    compress: fakeCompress,
  });
  assert.deepEqual(res, { ok: true });
  assert.equal(f.rpcCalls.length, 1); // work was saved
});

test('uploadWorkPhotos: preserves reordered keptIds and interleaved photoOrder for cover selection', async () => {
  const f = makeFake();
  const editing = {
    id: '1',
    title_ru: 'Т',
    title_en: 'E',
    category: 'paintings',
    status: 'available',
    images: [
      {
        id: 'im1',
        work_id: '1',
        image_url: 'https://fake/paintings/full_1.jpg',
        thumb_url: 'https://fake/paintings/thumb_1.jpg',
      },
      {
        id: 'im2',
        work_id: '1',
        image_url: 'https://fake/paintings/full_2.jpg',
        thumb_url: 'https://fake/paintings/thumb_2.jpg',
      },
    ],
  } as unknown as Work;

  const res = await uploadWorkPhotos({
    client: f.client,
    form: FORM,
    editing,
    works: [],
    files: [file('cover_new.jpg')],
    keptIds: ['im2', 'im1'],
    photoOrder: [
      { kind: 'new', newIndex: 0, showInRoom: true },
      { kind: 'kept', id: 'im2', showInRoom: false },
      { kind: 'kept', id: 'im1', showInRoom: true },
    ],
    compress: fakeCompress,
  });

  assert.deepEqual(res, { ok: true });
  assert.equal(f.rpcCalls.length, 1);
  const pImages = f.rpcCalls[0].p_images as Array<{
    image_url: string;
    thumb_url: string;
    show_in_room?: boolean;
  }>;
  assert.equal(pImages.length, 3);
  assert.ok(pImages[0].image_url.includes('full_'));
  assert.equal(pImages[0].show_in_room, true);
  assert.equal(pImages[1].image_url, 'https://fake/paintings/full_2.jpg');
  assert.equal(pImages[1].show_in_room, false);
  assert.equal(pImages[2].image_url, 'https://fake/paintings/full_1.jpg');
  assert.equal(pImages[2].show_in_room, true);
});
