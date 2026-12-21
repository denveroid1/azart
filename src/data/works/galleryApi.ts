// Supabase access layer for gallery works: loading, saving,
// deletion, and Storage file removal. Extracted from App.tsx.
//
// The client is passed as an argument and typed structurally as GalleryClient only:
// the real SupabaseClient satisfies this type, while tests pass
// a fake client (see galleryApi.test.ts), as already done for
// probeFilesExist in data/works/storagePaths.ts. Do not import supabaseClient here:
// this module does not know where the client came from or whether the app is in DEMO mode
// (useWorks decides that: when supabase === null, it displays DEMO).
//
// Use explicit extensions (.ts/.tsx) for imports throughout src: one consistent style.
import {
  DB_PAGE_SIZE,
  GALLERY_IMAGES_PAGE_SIZE,
  SORT_ORDER_STEP,
  STORAGE_BUCKET,
} from '@/shared/core/config.ts';
import { reportError, reportWarning } from '@/shared/core/errors.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';
import { parseSettings, type SiteSettings } from '@/data/settings/settings.ts';
import type { Work, WorkForm, WorkImage } from '@/shared/core/types.ts';
import { storagePathsForWork } from '@/data/works/storagePaths.ts';
import {
  queuePendingStorageCleanup,
  readPendingStorageCleanup,
  clearPendingStorageCleanup,
  isStorageRemoveComplete,
  splitGoneAlive,
  probeFilesExist,
} from '@/data/works/storageCleanup.ts';
import type { PendingStore } from '@/shared/lib/localStorage.ts';
import { parseDimension } from '@/data/works/form.ts';
import { parsePrice } from '@/shared/lib/price.ts';

// Minimal structural type: only the methods actually called below.
// supabase-js Postgrest builders are thenable, so queries are typed
// as PromiseLike rather than Promise, allowing both the real and fake clients.
// upload is intentionally NOT included here: galleryApi does not upload anything
// (file uploads live in useWorkEditor), and the upload signature
// in supabase-js (FileBody) is incompatible with (file: unknown) and broke
// the SupabaseClient -> GalleryClient assignment throughout App.
export type DbResult<T> = { data: T | null; error: { message: string } | null };
interface GalleryQuery extends PromiseLike<DbResult<unknown>> {
  select: (columns: string) => GalleryQuery;
  order: (column: string, opts: { ascending: boolean }) => GalleryQuery;
  range: (from: number, to: number) => GalleryQuery;
  eq: (column: string, value: unknown) => GalleryQuery;
  in: (column: string, values: unknown[]) => GalleryQuery;
  maybeSingle: () => PromiseLike<DbResult<unknown>>;
}
interface GalleryTableBuilder {
  select: (columns: string) => GalleryQuery;
  update: (values: Record<string, unknown>) => GalleryQuery;
  delete: () => GalleryQuery;
  upsert: (rows: unknown[], opts?: { onConflict: string }) => PromiseLike<DbResult<unknown>>;
}
interface GalleryStorageBucket {
  upload: (path: string, file: unknown) => PromiseLike<{ error: { message: string } | null }>;
  remove: (paths: string[]) => PromiseLike<{ error: { message: string } | null }>;
  getPublicUrl: (path: string) => { data: { publicUrl: string } };
  list: (
    path: string,
    opts: { limit: number; search: string },
  ) => PromiseLike<{ data: Array<{ name: string }> | null; error: unknown }>;
}
export interface GalleryClient {
  from: (table: string) => GalleryTableBuilder;
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ error: { message: string } | null }>;
  storage: { from: (bucket: string) => GalleryStorageBucket };
  auth?: { getSession: () => PromiseLike<{ data: { session: unknown } }> };
}

// Fetch every row in bounded PostgREST requests. A failed page discards the partial result,
// so callers never mistake an incomplete list for the complete one.
export async function loadAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<DbResult<unknown>>,
  pageSize = DB_PAGE_SIZE,
): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    try {
      const { data, error } = await fetchPage(from, from + pageSize - 1);
      if (error) return { rows: [], error: error.message };
      const page = unsafeCast<T[] | null>(data);
      if (page) rows.push(...page);
      if (!page || page.length < pageSize) break;
    } catch (error) {
      return { rows: [], error: error instanceof Error ? error.message : String(error) };
    }
  }
  return { rows, error: null };
}

// Work photos are stored in a separate work_images table (up to 3 per work).
// On error, return failed + an EMPTY list, not a partial list:
// a partial list is more dangerous than an empty one: the form would show "0 photos" for some
// works. Editing is blocked when failed (imagesFailed).
export async function loadWorkImages(
  client: GalleryClient,
): Promise<{ images: WorkImage[]; failed: boolean }> {
  const out: WorkImage[] = [];
  for (let from = 0; ; from += GALLERY_IMAGES_PAGE_SIZE) {
    const { data, error } = await client
      .from('work_images')
      .select('id,work_id,image_url,thumb_url,sort_order')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + GALLERY_IMAGES_PAGE_SIZE - 1);
    if (error) {
      reportError(error, 'loadWorkImages');
      return { images: [], failed: true };
    }
    const page = unsafeCast<WorkImage[] | null>(data);
    if (page) out.push(...page);
    if (!page || page.length < GALLERY_IMAGES_PAGE_SIZE) break;
  }
  return { images: out, failed: false };
}

export type LoadWorksResult = {
  works: Work[];
  imagesFailed: boolean;
  settings: SiteSettings;
  settingsError: string | null;
  galleryError: string | null;
};

// Fetch Gallery + work_images + site_settings in parallel.
// On a gallery error, set galleryError, return an empty works list, and leave settings untouched:
// useWorks displays a loading error in this case and does not clear the Storage cleanup queue.
export async function loadWorks(client: GalleryClient): Promise<LoadWorksResult> {
  const [gRes, imgsRes, sRes] = await Promise.all([
    loadAllPages<Work>((from, to) =>
      client
        .from('gallery')
        .select(
          'id,title_ru,title_en,category,description_ru,description_en,price,status,youtube_url,image_url,thumb_url,sort_order,is_category_main,is_on_main_page,created_at,width_cm,height_cm,depth_cm',
        )
        .order('sort_order', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    loadWorkImages(client),
    client.from('site_settings').select('key,value'),
  ]);
  if (gRes.error) {
    reportError(gRes.error, 'loadWorks');
    return {
      works: [],
      imagesFailed: imgsRes.failed,
      settings: parseSettings(null),
      settingsError: null,
      galleryError: gRes.error,
    };
  }
  const worksArr = gRes.rows;
  // Work photos are stored in a separate work_images table (up to 3 per work).
  // When images fail, do NOT modify them (they remain undefined); editing
  // is blocked by the imagesFailed flag, not by an "empty list".
  const imgs = imgsRes.images;
  if (imgs.length) {
    const byWork = new Map<string, WorkImage[]>();
    for (const im of imgs) {
      const arr = byWork.get(im.work_id) || [];
      arr.push(im);
      byWork.set(im.work_id, arr);
    }
    for (const w of worksArr) w.images = byWork.get(String(w.id)) || [];
  }
  const settingsError = sRes.error ? sRes.error.message : null;
  if (sRes.error) reportError(sRes.error, 'loadWorks settings');
  return {
    works: worksArr,
    imagesFailed: imgsRes.failed,
    settings: sRes.error
      ? parseSettings(null)
      : parseSettings(unsafeCast<Array<{ key: string; value: string }>>(sRes.data)),
    settingsError,
    galleryError: null,
  };
}

// Ordering within a category: a new work gets max + SORT_ORDER_STEP.
// Editing within the same category preserves sort_order;
// changing category assigns max + 10 in the new category (the old category is not reordered).
export function computeSortOrder(works: Work[], form: WorkForm, editing: Work | null): number {
  const maxIn = (cat: string) =>
    works.filter((w) => w.category === cat).reduce((m, w) => Math.max(m, w.sort_order || 0), 0) ||
    0;
  const categoryChanged = editing && editing.category !== form.category;
  if (categoryChanged) return maxIn(form.category) + SORT_ORDER_STEP;
  return editing?.sort_order ?? maxIn(form.category) + SORT_ORDER_STEP;
}

export type SaveWorkInput = {
  form: WorkForm;
  editing: Work | null;
  works: Work[];
  images: Array<{ image_url: string; thumb_url: string }>;
};

// ONE save_work_with_images transaction: gallery + flags + photos.
// Previously there were two (save_work, then save_work_images): if the second failed,
// the cover was new while the photo list remained old, and catch attempted to roll back
// the gallery with a separate request that could also fail. Now, if the
// RPC fails, nothing changes in the database, so catch does not need a rollback.
// Storage uploads do NOT happen here: useWorkEditor handles them,
// and this function receives the uploaded URLs. The cover is the first photo
// (kept photos come first, followed by new ones); the server takes it from images[0].
export async function saveWork(
  client: GalleryClient,
  input: SaveWorkInput,
): Promise<{ error: Error | null }> {
  const { form, editing, works, images } = input;
  const { error } = await client.rpc('save_work_with_images', {
    p_id: editing?.id ?? null,
    p_title_ru: form.title_ru,
    p_title_en: form.title_en,
    p_category: form.category,
    p_description_ru: form.description_ru,
    p_description_en: form.description_en,
    p_price: parsePrice(form.price),
    p_status: form.status,
    p_youtube_url: form.youtube_url,
    p_sort_order: computeSortOrder(works, form, editing),
    p_width_cm: parseDimension(form.width_cm),
    p_height_cm: parseDimension(form.height_cm),
    p_depth_cm: parseDimension(form.depth_cm),
    p_is_category_main: form.is_category_main,
    p_is_on_main_page: form.is_on_main_page,
    p_images: images,
  });
  return { error: error ? new Error(error.message) : null };
}

// Upload a full+thumb pair for one photo. Previously this lived in useWorkEditor
// with four 'paintings' literals; now the bucket is defined only here,
// via STORAGE_BUCKET. Return uploaded paths separately from URLs:
// if the thumbnail upload fails, the caller removes the already-uploaded full image
// (otherwise it would remain orphaned until the cron job runs).
export async function uploadWorkImagePair(
  client: GalleryClient,
  full: File,
  thumb: File,
  stamp: string,
): Promise<{
  error: Error | null;
  paths: string[];
  images: Array<{ image_url: string; thumb_url: string }>;
}> {
  const bucket = client.storage.from(STORAGE_BUCKET);
  const fullPath = `full_${stamp}.jpg`;
  const up1 = await bucket.upload(fullPath, full);
  if (up1.error) return { error: new Error(up1.error.message), paths: [], images: [] };
  // Register the full image IMMEDIATELY: if the thumbnail upload fails, the caller removes
  // the uploaded full image in catch; otherwise it would remain orphaned.
  const thumbPath = `thumb_${stamp}.jpg`;
  const up2 = await bucket.upload(thumbPath, thumb);
  if (up2.error) return { error: new Error(up2.error.message), paths: [fullPath], images: [] };
  return {
    error: null,
    paths: [fullPath, thumbPath],
    images: [
      {
        image_url: bucket.getPublicUrl(fullPath).data.publicUrl,
        thumb_url: bucket.getPublicUrl(thumbPath).data.publicUrl,
      },
    ],
  };
}

// Unified Storage file removal with result verification.
// No error does NOT mean success: Storage may return an empty list
// without an error. Confirm removal through list() (isStorageRemoveComplete)
// and only then consider deletion successful. Unconfirmed files are queued
// for deferred cleanup (localStorage) and retried on the next load.
// store is for tests (fake store); by default, use real localStorage via getLocalStorage.
export async function removePaintingFiles(
  client: GalleryClient,
  paths: string[],
  opts: { store?: PendingStore | null } = {},
): Promise<boolean> {
  if (!paths.length) return true;
  const { error } = await client.storage.from(STORAGE_BUCKET).remove(paths);
  if (error) {
    reportWarning('Storage remove failed, queued for retry', { paths, message: error?.message });
    queuePendingStorageCleanup(paths, opts.store);
    return false;
  }
  const exists = await probeFilesExist(client, paths);
  if (isStorageRemoveComplete(paths, exists)) return true;
  const { alive: stillAlive } = splitGoneAlive(paths, exists);
  reportWarning('Storage remove unverified, queued for retry', { stillAlive, exists });
  queuePendingStorageCleanup(stillAlive, opts.store);
  return false;
}

// Remove files after a failed save. On a network error, supabase-js
// does NOT throw an exception; it returns { data: null, error } —
// so explicitly check error on both queries. If either query
// fails, we cannot know whether references exist, so delete nothing; orphaned files
// will be handled by the cron job. Return false if the check fails.
export async function cleanupUnreferencedUploads(
  client: GalleryClient,
  paths: string[],
  opts: { store?: PendingStore | null } = {},
): Promise<boolean> {
  try {
    const urls = paths.map(
      (p) => client.storage.from(STORAGE_BUCKET).getPublicUrl(p).data.publicUrl,
    );
    const r1 = await client.from('work_images').select('image_url').in('image_url', urls);
    const r2 = await client.from('work_images').select('thumb_url').in('thumb_url', urls);
    if (r1.error || r2.error) return false;
    const referenced = new Set([
      ...(unsafeCast<Array<{ image_url: string }> | null>(r1.data) || []).map((r) => r.image_url),
      ...(unsafeCast<Array<{ thumb_url: string }> | null>(r2.data) || []).map((r) => r.thumb_url),
    ]);
    const toDelete = paths.filter((_, i) => !referenced.has(urls[i]));
    if (toDelete.length) {
      const removed = await removePaintingFiles(client, toDelete, opts);
      if (!removed) return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Retry files that were not removed during previous deletion attempts.
// First filter out files that have already disappeared (list()): remove() will not return them,
// and without this filter, the retry would be considered incomplete forever.
// Clear the queue only after list() confirms that the files
// have actually disappeared. Otherwise, an entry could be removed from the queue
// while the file remained, permanently losing track of the orphan.
export async function flushPendingStorageCleanup(
  client: GalleryClient,
  opts: { store?: PendingStore | null } = {},
): Promise<void> {
  const pending = readPendingStorageCleanup(opts.store);
  if (!pending.length) return;
  const preExists = await probeFilesExist(client, pending);
  const { gone, alive } = splitGoneAlive(pending, preExists);
  if (gone.length) clearPendingStorageCleanup(gone, opts.store);
  if (!alive.length) return;
  const { error } = await client.storage.from(STORAGE_BUCKET).remove(alive);
  if (error) {
    reportWarning('Pending storage cleanup incomplete, will retry next load', {
      message: error?.message,
    });
    return;
  }
  const postExists = await probeFilesExist(client, alive);
  const { gone: confirmedGone, alive: stillAlive } = splitGoneAlive(alive, postExists);
  if (confirmedGone.length) clearPendingStorageCleanup(confirmedGone, opts.store);
  if (confirmedGone.length < alive.length)
    reportWarning('Pending storage cleanup unverified, will retry next load', {
      stillAlive,
      postExists,
    });
}

// Work ordering: one reorder_works RPC = one transaction — either the entire
// order is saved or nothing is. Returns the database error; optimistic
// rollback and alert are handled in useWorks (persistOrder), along with persistSeq protection.
export async function reorderWorks(
  client: GalleryClient,
  orderedIds: string[],
): Promise<{ error: Error | null }> {
  const { error } = await client.rpc('reorder_works', { ordered_ids: orderedIds });
  return { error: error ? new Error(error.message) : null };
}

// Delete one work: delete the row FIRST. If DELETE fails, the work
// remains with its photos (the reverse order was worse: photos were deleted
// while the row remained without images). Files that are not removed on the first
// attempt are queued for deferred cleanup (removePaintingFiles).
// Returns the database error; useWorks leaves the local list untouched on error.
export async function deleteWork(
  client: GalleryClient,
  work: Work,
): Promise<{ error: Error | null }> {
  const { error } = await client.from('gallery').delete().eq('id', work.id);
  if (error) return { error: new Error(error.message) };
  const files = storagePathsForWork(work);
  if (files.length) await removePaintingFiles(client, files);
  return { error: null };
}

// Same for multiple works: one .in() query instead of N delete requests.
// On a database error, nothing was deleted, so Storage is left untouched.
export async function deleteWorks(
  client: GalleryClient,
  works: Work[],
): Promise<{ error: Error | null }> {
  const { error } = await client
    .from('gallery')
    .delete()
    .in(
      'id',
      works.map((w) => w.id),
    );
  if (error) return { error: new Error(error.message) };
  for (const w of works) {
    const files = storagePathsForWork(w);
    if (files.length) await removePaintingFiles(client, files);
  }
  return { error: null };
}
