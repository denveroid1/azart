import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadWorks,
  loadWorkImages,
  uploadWorkImagePair,
  computeSortOrder,
  saveWork,
  deleteWork,
  deleteWorks,
  reorderWorks,
  removePaintingFiles,
  cleanupUnreferencedUploads,
  flushPendingStorageCleanup,
  type GalleryClient,
} from '@/data/works/galleryApi.ts';
import {
  queuePendingStorageCleanup,
  readPendingStorageCleanup,
} from '@/data/works/storageCleanup.ts';
import type { PendingStore } from '@/shared/lib/localStorage.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';
import type { Work, WorkForm } from '@/shared/core/types.ts';

type DbRow = Record<string, unknown>;

class FakeQuery {
  private rows: DbRow[];
  private table: DbRow[];
  private action: 'select' | 'delete' | 'update';
  private pending: Record<string, unknown> | null;
  private forcedError: { message: string } | null;
  constructor(
    table: DbRow[],
    action: 'select' | 'delete' | 'update',
    pending: Record<string, unknown> | null = null,
    forcedError: { message: string } | null = null,
  ) {
    this.table = table;
    this.rows = [...table];
    this.action = action;
    this.pending = pending;
    this.forcedError = forcedError;
  }
  select(_cols: string): FakeQuery {
    return this;
  }
  order(col: string, opts: { ascending: boolean }): FakeQuery {
    this.rows.sort((a, b) => {
      const av = a[col];
      const bv = b[col];
      if (av === bv) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av < bv ? -1 : 1) * (opts.ascending ? 1 : -1);
    });
    return this;
  }
  range(from: number, to: number): FakeQuery {
    this.rows = this.rows.slice(from, to + 1);
    return this;
  }
  eq(col: string, val: unknown): FakeQuery {
    this.rows = this.rows.filter((r) => String(r[col]) === String(val));
    return this;
  }
  in(col: string, vals: unknown[]): FakeQuery {
    const set = new Set(vals.map(String));
    this.rows = this.rows.filter((r) => set.has(String(r[col])));
    return this;
  }
  maybeSingle(): Promise<{ data: unknown | null; error: { message: string } | null }> {
    return Promise.resolve({ data: (this.rows[0] as unknown) ?? null, error: this.forcedError });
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
    if (!this.forcedError) {
      if (this.action === 'delete')
        for (const r of [...this.rows]) {
          const i = this.table.indexOf(r);
          if (i >= 0) this.table.splice(i, 1);
        }
      if (this.action === 'update' && this.pending)
        for (const r of this.rows) Object.assign(r, this.pending);
    }
    return Promise.resolve({ data: this.rows as unknown, error: this.forcedError }).then(
      onfulfilled,
      onrejected,
    );
  }
}

function makeFake() {
  const db = { gallery: [] as DbRow[], work_images: [] as DbRow[], site_settings: [] as DbRow[] };
  const bucket = new Map<string, string>();
  const flags = {
    rpcError: false,
    deleteError: false,
    galleryError: false,
    imagesQueryError: false,
    removeError: false,
    removeNoop: false,
    uploadError: false,
    uploadErrorThumb: false,
  };
  const rpcCalls: Array<Record<string, unknown>> = [];
  const client: GalleryClient = {
    from: (table: string) => {
      const rows = db[table as keyof typeof db];
      return {
        select: (_cols: string) =>
          new FakeQuery(
            rows,
            'select',
            null,
            (table === 'gallery' && flags.galleryError) ||
              (table === 'work_images' && flags.imagesQueryError)
              ? { message: table + ' boom' }
              : null,
          ),
        update: (vals: Record<string, unknown>) => new FakeQuery(rows, 'update', vals),
        delete: () =>
          new FakeQuery(
            rows,
            'delete',
            null,
            table === 'gallery' && flags.deleteError ? { message: 'delete boom' } : null,
          ),
        upsert: async (_rows: unknown[], _opts?: { onConflict: string }) => ({
          data: null,
          error: null,
        }),
      };
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (flags.rpcError) return { error: { message: 'rpc boom' } };
      if (fn === 'save_work_with_images') {
        rpcCalls.push(args);
        const id = args.p_id ? String(args.p_id) : 'new-' + (db.gallery.length + 1);
        let row = db.gallery.find((r) => String(r.id) === id);
        if (!row) {
          row = { id };
          db.gallery.push(row);
        }
        Object.assign(row, {
          title_ru: args.p_title_ru,
          title_en: args.p_title_en,
          category: args.p_category,
          description_ru: args.p_description_ru,
          description_en: args.p_description_en,
          price: args.p_price,
          status: args.p_status,
          youtube_url: args.p_youtube_url,
          sort_order: args.p_sort_order,
          width_cm: args.p_width_cm,
          height_cm: args.p_height_cm,
          depth_cm: args.p_depth_cm,
          is_category_main: args.p_is_category_main,
          is_on_main_page: args.p_is_on_main_page,
        });
        db.work_images = db.work_images.filter((r) => String(r.work_id) !== id);
        (args.p_images as Array<{ image_url: string; thumb_url: string }>).forEach((im, i) =>
          db.work_images.push({
            id: 'im-' + id + '-' + i,
            work_id: id,
            image_url: im.image_url,
            thumb_url: im.thumb_url,
            sort_order: i,
          }),
        );
        return { error: null };
      }
      if (fn === 'reorder_works') {
        (args.ordered_ids as unknown[]).forEach((id, i) => {
          const row = db.gallery.find((r) => String(r.id) === String(id));
          if (row) row.sort_order = (i + 1) * 10;
        });
        return { error: null };
      }
      return { error: null };
    },
    storage: {
      from: (_bucket: string) => ({
        remove: async (paths: string[]) => {
          if (flags.removeError) return { error: { message: 'remove boom' } };
          if (!flags.removeNoop) for (const p of paths) bucket.delete(p);
          return { error: null };
        },
        upload: async (path: string, _file: unknown) => {
          if (flags.uploadError) return { error: { message: 'upload boom' } };
          if (flags.uploadErrorThumb && path.startsWith('thumb_'))
            return { error: { message: 'thumb boom' } };
          bucket.set(path, 'x');
          return { error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: 'https://fake/paintings/' + path } }),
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

function fakeStore(): { store: PendingStore; map: Map<string, string> } {
  const map = new Map<string, string>();
  const store: PendingStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
  return { store, map };
}

const FORM: WorkForm = {
  title_ru: 'Т',
  title_en: 'E',
  category: 'paintings',
  description_ru: '',
  description_en: '',
  price: '250',
  status: 'available',
  youtube_url: '',
  width_cm: '10,5',
  height_cm: '',
  depth_cm: '',
  is_category_main: false,
  is_on_main_page: false,
  style_key: '',
  tag_keys: [],
};
const URL = 'https://fake/paintings/full_1.jpg';

test('loadWorks: pagination loads all 1,001 gallery records', async () => {
  const f = makeFake();
  for (let i = 0; i < 1001; i++) {
    f.db.gallery.push({
      id: String(i).padStart(4, '0'),
      title_ru: 'Work ' + i,
      category: 'paintings',
      status: 'available',
      sort_order: 1001 - i,
      created_at: new Date(1700000000000 + i).toISOString(),
    });
  }
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, null);
  assert.equal(res.works.length, 1001);
});

test('loadWorks: gallery + photos + settings; photos are linked to works', async () => {
  const f = makeFake();
  f.db.gallery.push({
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    sort_order: 100,
  });
  f.db.gallery.push({
    id: '2',
    title_ru: 'Б',
    category: 'stones',
    status: 'available',
    sort_order: 90,
  });
  f.db.work_images.push({
    id: 'im1',
    work_id: '1',
    image_url: URL,
    thumb_url: URL.replace('full_', 'thumb_'),
    sort_order: 0,
  });
  f.db.site_settings.push({ key: 'about_video_url', value: 'https://youtu.be/abcdefghijk' });
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, null);
  assert.equal(res.imagesFailed, false);
  assert.equal(res.works.length, 2);
  assert.equal(res.works[0].images?.length, 1);
  assert.equal(res.works[1].images?.length, 0);
  assert.equal(res.settings.about_video_url, 'https://youtu.be/abcdefghijk');
  assert.equal(res.settingsError, null);
});

test('loadWorks: gallery error returns galleryError and an empty works list', async () => {
  const f = makeFake();
  f.flags.galleryError = true;
  f.db.gallery.push({ id: '1', title_ru: 'А', category: 'paintings', status: 'available' });
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, 'gallery boom');
  assert.deepEqual(res.works, []);
});

test('loadWorkImages: pagination by 1,000 loads all 1,001 photos', async () => {
  const f = makeFake();
  for (let i = 0; i < 1001; i++)
    f.db.work_images.push({
      id: 'im' + i,
      work_id: '1',
      image_url: URL + i,
      thumb_url: '',
      sort_order: i,
    });
  const res = await loadWorkImages(f.client);
  assert.equal(res.failed, false);
  assert.equal(res.images.length, 1001);
});

test('computeSortOrder: new work gets max+10; edit keeps its value; category change gets new category max+10', () => {
  const works: Work[] = [
    { id: '1', title_ru: 'А', category: 'paintings', status: 'available', sort_order: 100 },
    { id: '2', title_ru: 'Б', category: 'stones', status: 'available', sort_order: 50 },
  ];
  assert.equal(computeSortOrder(works, FORM, null), 110);
  assert.equal(computeSortOrder(works, FORM, works[0]), 100);
  assert.equal(computeSortOrder(works, { ...FORM, category: 'stones' }, works[0]), 60);
});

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
