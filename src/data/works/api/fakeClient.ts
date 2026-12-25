// Test helpers for the api modules: an in-memory fake of the structural GalleryClient
// (gallery, work_images, site_settings, Storage). Used only by *.test.ts; app code never imports it.
import type { GalleryClient } from './client.ts';
import type { WorkForm } from '@/shared/core/types.ts';
import type { PendingStore } from '@/shared/lib/localStorage.ts';

type DbRow = Record<string, unknown>;

class FakeQuery {
  private rows: DbRow[];
  private table: DbRow[];
  private action: 'select' | 'delete' | 'update';
  private pending: Record<string, unknown> | null;
  private forcedError: { message: string } | null;
  private forcedThrow: Error | null;
  constructor(
    table: DbRow[],
    action: 'select' | 'delete' | 'update',
    pending: Record<string, unknown> | null = null,
    forcedError: { message: string } | null = null,
    forcedThrow: Error | null = null,
  ) {
    this.table = table;
    this.rows = [...table];
    this.action = action;
    this.pending = pending;
    this.forcedError = forcedError;
    this.forcedThrow = forcedThrow;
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
    if (this.forcedThrow) return Promise.reject(this.forcedThrow).then(onfulfilled, onrejected);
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

export function makeFake() {
  const db = {
    gallery: [] as DbRow[],
    work_images: [] as DbRow[],
    site_settings: [] as DbRow[],
    work_attributes: [] as DbRow[],
  };
  const bucket = new Map<string, string>();
  const flags = {
    rpcError: false,
    deleteError: false,
    galleryError: false,
    imagesQueryError: false,
    imagesQueryThrow: false,
    settingsQueryThrow: false,
    removeError: false,
    removeThrow: false,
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
            (table === 'work_images' && flags.imagesQueryThrow) ||
              (table === 'site_settings' && flags.settingsQueryThrow)
              ? new Error(table + ' threw')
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
        upsert: async (_rows: unknown[], _opts?: { onConflict: string }) => {
          // Merge by the conflict target (e.g. work_attributes key): an existing
          // row is replaced, a new one is appended. No error is ever forced here.
          const incoming = _rows as Array<Record<string, unknown>>;
          // onConflict may list several columns ('kind,key'): the row matches
          // only when ALL of them are equal.
          const conflictKeys = (_opts?.onConflict ?? '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
          for (const row of incoming) {
            const existing =
              conflictKeys.length > 0
                ? rows.find((r) => conflictKeys.every((k) => String(r[k]) === String(row[k])))
                : undefined;
            if (existing) Object.assign(existing, row);
            else rows.push({ ...row });
          }
          return { data: null, error: null };
        },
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
          style_key: args.p_style_key,
          tag_keys: args.p_tag_keys,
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
      if (fn === 'strip_work_attribute') {
        const kind = String(args.p_kind);
        const key = String(args.p_key);
        for (const row of db.gallery) {
          if (kind === 'style' && row.style_key === key) row.style_key = null;
          if (kind === 'tag' && Array.isArray(row.tag_keys))
            row.tag_keys = (row.tag_keys as unknown[]).filter((k) => String(k) !== key);
        }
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
          if (flags.removeThrow) throw new Error('remove threw');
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

export function fakeStore(): { store: PendingStore; map: Map<string, string> } {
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

export const FORM: WorkForm = {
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
  style_key: 'abstract',
  tag_keys: ['flowers'],
};
export const URL = 'https://fake/paintings/full_1.jpg';
