// Storage files of works: upload a photo pair, verified removal, cleanup after a failed save,
// and retry of the deferred cleanup queue (helpers: data/works/storageCleanup.ts, storagePaths.ts).
import { STORAGE_BUCKET } from '@/shared/core/config.ts';
import { errorMessage, reportWarning } from '@/shared/core/errors.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';
import type { PendingStore } from '@/shared/lib/localStorage.ts';
import {
  queuePendingStorageCleanup,
  readPendingStorageCleanup,
  clearPendingStorageCleanup,
  isStorageRemoveComplete,
  splitGoneAlive,
  probeFilesExist,
} from '@/data/works/storageCleanup.ts';
import type { GalleryClient } from '@/data/works/api/client.ts';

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
  let removeError: string | null = null;
  try {
    const { error } = await client.storage.from(STORAGE_BUCKET).remove(paths);
    if (error) removeError = error.message;
  } catch (error) {
    removeError = errorMessage(error);
  }
  if (removeError) {
    reportWarning('Storage remove failed, queued for retry', { paths, message: removeError });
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
  let removeError: string | null = null;
  try {
    const { error } = await client.storage.from(STORAGE_BUCKET).remove(alive);
    if (error) removeError = error.message;
  } catch (error) {
    removeError = errorMessage(error);
  }
  if (removeError) {
    reportWarning('Pending storage cleanup incomplete, will retry next load', {
      message: removeError,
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
