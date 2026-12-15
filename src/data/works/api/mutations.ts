// Changing works: save (one transaction), reorder, delete (row first, then files).
import { SORT_ORDER_STEP } from '@/shared/core/config.ts';
import type { Work, WorkForm } from '@/shared/core/types.ts';
import { storagePathsForWork } from '@/data/works/storagePaths.ts';
import { parseDimension } from '@/data/works/form.ts';
import type { GalleryClient } from '@/data/works/api/client.ts';
import { removePaintingFiles } from '@/data/works/api/files.ts';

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
    p_price: form.price,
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
