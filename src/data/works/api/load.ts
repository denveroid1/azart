// Reading works: gallery rows, their photos (work_images) and site settings.
import { DB_PAGE_SIZE, GALLERY_IMAGES_PAGE_SIZE } from '@/shared/core/config.ts';
import { errorMessage, reportError } from '@/shared/core/errors.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';
import { parseSettings, type SiteSettings } from '@/data/settings/settings.ts';
import type { Work, WorkImage } from '@/shared/core/types.ts';
import type { DbResult, GalleryClient } from '@/data/works/api/client.ts';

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
    try {
      const { data, error } = await client
        .from('work_images')
        .select('id,work_id,image_url,thumb_url,sort_order,show_in_room')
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
    } catch (error) {
      reportError(error, 'loadWorkImages');
      return { images: [], failed: true };
    }
  }
  return { images: out, failed: false };
}

async function loadSiteSettings(
  client: GalleryClient,
): Promise<{ data: unknown | null; error: string | null }> {
  try {
    const { data, error } = await client.from('site_settings').select('key,value');
    if (error) {
      reportError(error, 'loadWorks settings');
      return { data: null, error: error.message };
    }
    return { data, error: null };
  } catch (error) {
    reportError(error, 'loadWorks settings');
    return { data: null, error: errorMessage(error) };
  }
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
          'id,title_ru,title_en,category,description_ru,description_en,price,status,youtube_url,image_url,thumb_url,sort_order,is_category_main,is_on_main_page,created_at,width_cm,height_cm,depth_cm,style_key,tag_keys',
        )
        .order('sort_order', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    loadWorkImages(client),
    loadSiteSettings(client),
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
  return {
    works: worksArr,
    imagesFailed: imgsRes.failed,
    settings: sRes.error
      ? parseSettings(null)
      : parseSettings(unsafeCast<Array<{ key: string; value: string }>>(sRes.data)),
    settingsError: sRes.error,
    galleryError: null,
  };
}
