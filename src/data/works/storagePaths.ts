import { STORAGE_BUCKET } from '@/shared/core/config.ts';

// Pure helpers for Supabase Storage paths. Covered by storagePaths.test.ts
// Uploads store files at the BUCKET ROOT (full_<stamp>.jpg / thumb_<stamp>.jpg),
// so the object key is the part after '/paintings/' in the public URL —
// NOT 'paintings/' + key (that would point at paintings/paintings/... and remove() would miss).
export function storagePathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/${STORAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  // A malformed % makes decodeURIComponent throw URIError; return null,
  // just as for any URL from which no path can be extracted.
  let path: string;
  try {
    path = decodeURIComponent(
      url
        .slice(i + marker.length)
        .split('?')[0]
        .split('#')[0],
    );
  } catch {
    return null;
  }
  return path || null;
}
// A work can have up to 3 photos (work_images); include those files here too,
// otherwise deleting a work would leave orphans that cleanup would treat as unrelated.
export function storagePathsForWork(w: {
  image_url?: string;
  thumb_url?: string;
  images?: Array<{ image_url?: string; thumb_url?: string }>;
}): string[] {
  const out: string[] = [];
  const urls: Array<string | undefined> = [w.image_url, w.thumb_url];
  for (const im of w.images || []) urls.push(im.image_url, im.thumb_url);
  for (const u of urls) {
    const p = storagePathFromUrl(u);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

// Split a file path for list(). Storage list() searches only within
// ONE directory: list('', { search: 'legacy/full_1.jpg' }) will not find a nested file
// because a root-level name containing '/' does not match. Split the path into:
// directory -> list(); filename -> search + exact comparison against o.name.
// Root-level file: directory = '' (as before).
export function splitStoragePath(p: string): {
  directory: string;
  fileName: string;
} {
  const parts = p.split('/');
  const fileName = parts.pop() || '';
  return { directory: parts.join('/'), fileName };
}
