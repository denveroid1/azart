// Save a work with photos: pure handleUpload logic extracted from useWorkEditor (12.10).
// The hook remains a thin wrapper (Supabase guards + messages + form reset),
// while all failure-prone logic lives here and is covered by tests:
// limit checks, compression, full+thumb pair uploads, one transaction,
// save_work_with_images, old-photo deletion, and rollback on failure.
//
// compress is passed as a parameter: in the browser it is the real compressImage from image.ts;
// in tests it is a mock that returns the file without canvas/createImageBitmap
// (DOM APIs are unavailable in Node). The client is GalleryClient, as in data/works/api:
// either the real SupabaseClient or a fake test client.
//
// Rollback: on any error after uploads begin, already-uploaded files
// are cleaned up through cleanupUnreferencedUploads, which removes only files
// that have no references in work_images. Storage is cleaned up ONLY after
// the RPC succeeds: if the RPC fails, old photos remain in both the database and Storage.
import {
  MAX_PHOTOS_PER_WORK,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  IMAGE_FULL_MAX_SIDE_PX,
  IMAGE_FULL_JPEG_QUALITY,
  IMAGE_THUMB_MAX_SIDE_PX,
  IMAGE_THUMB_JPEG_QUALITY,
} from '@/shared/core/config.ts';
import { type GalleryClient } from '@/data/works/api/client.ts';
import { saveWork } from '@/data/works/api/mutations.ts';
import {
  uploadWorkImagePair,
  removePaintingFiles,
  cleanupUnreferencedUploads,
} from '@/data/works/api/files.ts';
import { storagePathsForWork } from '@/data/works/storagePaths.ts';
import { reportWarning } from '@/shared/core/errors.ts';
import type { Work, WorkForm } from '@/shared/core/types.ts';
import { isSupportedImageFile } from '@/shared/lib/image.ts';
import type { UploadPhotoOrderItem } from '@/features/admin/works/photoDraft.ts';

// Unique file-name stamp (full_<stamp>.jpg). randomUUID is available in all
// browsers on HTTPS and localhost; without it (older browser, HTTP), the old fallback
// used Date.now(), so two files uploaded in the same millisecond got the same name and overwrote
// each other. The fallback is now unique too: timestamp + random suffix.
// The parameter exists for tests (mocking crypto without randomUUID).
export function newFileStamp(
  c: { randomUUID?: () => string } | undefined = globalThis.crypto,
): string {
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

type CompressFn = (f: File, maxSide: number, quality: number) => Promise<File>;

export interface WorkUploadInput {
  client: GalleryClient;
  form: WorkForm;
  editing: Work | null;
  works: Work[];
  files: File[];
  keptIds: string[];
  photoOrder?: UploadPhotoOrderItem[];
  compress: CompressFn;
}

export type WorkUploadResult =
  | { ok: true }
  | { ok: false; reason: 'noPhoto' | 'photosMax' | 'fileTooBig' | 'unsupportedImage' }
  | { ok: false; error: Error };

export async function uploadWorkPhotos(input: WorkUploadInput): Promise<WorkUploadResult> {
  const { client, form, editing, works, files, keptIds, photoOrder, compress } = input;
  // Up to MAX_PHOTOS_PER_WORK photos per work: kept (existing, retained photos) + files (new photos).
  const imagesById = new Map((editing?.images || []).map((im) => [String(im.id), im]));
  const kept = keptIds
    .map((id) => imagesById.get(id))
    .filter((im): im is NonNullable<typeof im> => Boolean(im));
  const totalPhotos = kept.length + files.length;
  if (totalPhotos === 0) return { ok: false, reason: 'noPhoto' };
  if (totalPhotos > MAX_PHOTOS_PER_WORK) return { ok: false, reason: 'photosMax' };
  // Check the size of ALL files BEFORE starting uploads: previously, the check was inside
  // the loop, so if the second file exceeded the limit, the first was already in Storage
  // (and would only be removed by cron after 6 hours). Now rejection happens before a single byte is uploaded.
  for (const f of files) {
    if (f.size > MAX_UPLOAD_FILE_SIZE_BYTES) return { ok: false, reason: 'fileTooBig' };
    if (!isSupportedImageFile(f)) return { ok: false, reason: 'unsupportedImage' };
  }
  const uploadedPaths: string[] = [];
  try {
    const compressedPairs: Array<{ full: File; thumb: File }> = [];
    for (const f of files) {
      const full = await compress(f, IMAGE_FULL_MAX_SIDE_PX, IMAGE_FULL_JPEG_QUALITY);
      const thumb = await compress(f, IMAGE_THUMB_MAX_SIDE_PX, IMAGE_THUMB_JPEG_QUALITY);
      if (full.type !== 'image/jpeg' || thumb.type !== 'image/jpeg') {
        throw new Error('Image processing did not produce JPEG files.');
      }
      if (full.size > MAX_UPLOAD_FILE_SIZE_BYTES || thumb.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
        return { ok: false, reason: 'fileTooBig' };
      }
      compressedPairs.push({ full, thumb });
    }
    const newImages: Array<{ image_url: string; thumb_url: string }> = [];
    for (const { full, thumb } of compressedPairs) {
      const stamp = newFileStamp();
      // The full+thumb pair is uploaded by api/files.ts uploadWorkImagePair; the bucket is defined there only,
      // and there are no 'paintings' Storage literals here.
      const up = await uploadWorkImagePair(client, full, thumb, stamp);
      // Record paths BEFORE checking the error: if the thumbnail upload fails, the pair returns
      // paths=[full]; if throw happens before push, the full image remains
      // orphaned in Storage until cron runs (caught by test 12.10.2: bucket size was 1 instead of 0).
      // This is why uploadWorkImagePair returns paths separately from error.
      uploadedPaths.push(...up.paths);
      if (up.error) throw up.error;
      newImages.push(...up.images);
    }
    // The cover is the first photo (kept photos come first, followed by new ones).
    // The server takes the cover from finalImages[0] inside save_work_with_images.
    type FinalImage = { image_url: string; thumb_url: string; show_in_room: boolean };
    const finalImages: FinalImage[] = photoOrder
      ? photoOrder
          .map((slot): FinalImage | null => {
            if (slot.kind === 'kept') {
              const im = imagesById.get(slot.id);
              return im
                ? {
                    image_url: im.image_url,
                    thumb_url: im.thumb_url || '',
                    show_in_room: slot.showInRoom,
                  }
                : null;
            }
            const uploaded = newImages[slot.newIndex];
            return uploaded ? { ...uploaded, show_in_room: slot.showInRoom } : null;
          })
          .filter((im): im is FinalImage => Boolean(im))
      : [
          ...kept.map((im) => ({
            image_url: im.image_url,
            thumb_url: im.thumb_url || '',
            show_in_room: im.show_in_room !== false,
          })),
          ...newImages.map((im) => ({ ...im, show_in_room: true })),
        ];
    // ONE save_work_with_images transaction — see api/mutations.ts saveWork:
    // gallery + flags + photos; if the RPC fails, nothing changes in the database.
    const { error } = await saveWork(client, { form, editing, works, images: finalImages });
    if (error) throw error;
    // Clean up Storage ONLY after the RPC succeeds: if the RPC fails, old
    // photos remain in both the database and Storage; catch does not touch them.
    const removed = (editing?.images || []).filter((im) => !keptIds.includes(String(im.id)));
    if (removed.length) {
      const toRemove = removed.reduce<string[]>(
        (acc, im) => acc.concat(storagePathsForWork(im)),
        [],
      );
      // The work has already been saved in the database. A failure to remove old files (an exception, not
      // just false) must not turn a successful save into a "save failed" result; files
      // without references will be handled by the cleanup-storage-orphans cron job.
      if (toRemove.length) {
        try {
          await removePaintingFiles(client, toRemove);
        } catch (removeErr) {
          reportWarning(
            'uploadWorkPhotos: old files were not removed; the cron job will pick them up',
            removeErr,
          );
        }
      }
    }
    return { ok: true };
  } catch (err) {
    // A separate function cleans up files; it returns false
    // if reference checking fails, in which case nothing is deleted.
    // cleanupUnreferencedUploads catches all exceptions itself and returns false,
    // so no additional try/catch is needed here (see the "rollback exception" test).
    if (uploadedPaths.length) await cleanupUnreferencedUploads(client, uploadedPaths);
    return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
  }
}
