// Pure helpers for Supabase Storage paths. Covered by storage.test.ts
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

// Deferred Storage cleanup (pending cleanup).
// Deletion consists of two operations without a shared transaction (PostgreSQL + Storage), so
// there is no perfect ordering. The chosen order is: delete the row first (if DELETE fails, the work
// remains with its photos); files that are not removed on the first attempt are queued here
// and retried on the next load (flush in App.tsx). The queue is stored in localStorage;
// tests pass their own fake store as the second argument (localStorage is unavailable in Node).
import {
  PENDING_CLEANUP_STORAGE_KEY as PENDING_KEY,
  STORAGE_BUCKET,
  STORAGE_LIST_LIMIT,
} from './config.ts';

export type PendingStore = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

// This is the only module that accesses localStorage directly.
// Accessing localStorage in Safari private mode throws an exception,
// so the localStorage try/catch lives HERE and ONLY HERE; the rest of the code
// uses only safeGetItem/safeSetItem/safeRemoveItem
// and never catches localStorage exceptions itself.
export function getLocalStorage(): PendingStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
export function safeGetItem(
  key: string,
  store: PendingStore | null = getLocalStorage(),
): string | null {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}
export function safeSetItem(
  key: string,
  value: string,
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!store) return;
  try {
    store.setItem(key, value);
  } catch {
    /* localStorage is unavailable — the write is lost, but the app continues running */
  }
}
export function safeRemoveItem(key: string, store: PendingStore | null = getLocalStorage()): void {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // removeItem failed (Safari private mode, quota): the queue key
    // remains, and the next flush will retry deleting the same files —
    // remove() on missing keys is harmless, and the queue itself is best-effort.
  }
}
function readPending(store: PendingStore | null): string[] {
  if (!store) return [];
  const v = safeGetItem(PENDING_KEY, store);
  if (!v) return [];
  try {
    const parsed: unknown = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export function queuePendingStorageCleanup(
  paths: string[],
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!paths.length || !store) return;
  safeSetItem(PENDING_KEY, JSON.stringify([...new Set([...readPending(store), ...paths])]), store);
}
export function readPendingStorageCleanup(
  store: PendingStore | null = getLocalStorage(),
): string[] {
  return readPending(store);
}
export function clearPendingStorageCleanup(
  paths: string[],
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!store) return;
  const left = readPending(store).filter((p) => !paths.includes(p));
  if (left.length) safeSetItem(PENDING_KEY, JSON.stringify(left), store);
  else safeRemoveItem(PENDING_KEY, store);
}

// The deletion success criterion is
// whether files still exist, not the length of the remove() response. storage.remove() may
// return an empty list without an error when there are no objects it is allowed to delete,
// and deleting an already-missing file also returns an empty
// response — so response length tells us nothing. Confirm deletion with
// probeFilesExist below (Storage API list()): a file is gone if and only if
// no record for it exists. true means present, false means gone,
// null means check failed / unknown: treat the file as present and keep it in the queue.
// Used by removePaintingFiles and flushPendingStorageCleanup (App.tsx).
export function isStorageRemoveComplete(paths: string[], exists: Array<boolean | null>): boolean {
  return exists.length === paths.length && exists.every((e) => e === false);
}

// Split files by existence flag
// false means gone; everything else (true, null on error) means present.
// The same logic is used in App.tsx (removePaintingFiles,
// flushPendingStorageCleanup); it was moved here so the full cycle
// queue -> check -> cleanup can be covered by an integration test.
export function splitGoneAlive(
  paths: string[],
  exists: Array<boolean | null>,
): { gone: string[]; alive: string[] } {
  const gone: string[] = [];
  const alive: string[] = [];
  paths.forEach((p, i) => {
    if (exists[i] === false) gone.push(p);
    else alive.push(p);
  });
  return { gone, alive };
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
// Check whether files exist using the Storage API list().
// Extracted from App.tsx for testing: client is a structural type; tests
// pass a fake client (see storage.test.ts). Returns: true = present,
// false = gone, null = check failed / unknown (treat as present).
export type StorageListClient = {
  storage: {
    from: (bucket: string) => {
      list: (
        path: string,
        opts: { limit: number; search: string },
      ) => PromiseLike<{ data: Array<{ name: string }> | null; error: unknown }>;
    };
  };
  // Optional: the real Supabase client provides this; the test fake does not.
  auth?: { getSession: () => PromiseLike<{ data: { session: unknown } }> };
};
export async function probeFilesExist(
  client: StorageListClient | null,
  paths: string[],
): Promise<Array<boolean | null>> {
  if (!client) return paths.map(() => null);
  // Without a session, list() under RLS returns an empty list without an error,
  // which would make existing files look "gone" (for example, if the admin session expired
  // between deletion and verification, the cleanup queue would be cleared). No session means
  // unknown (null): keep the queue; the cron job will handle orphans.
  if (client.auth) {
    try {
      const { data } = await client.auth.getSession();
      if (!data.session) return paths.map(() => null);
    } catch {
      return paths.map(() => null);
    }
  }
  const out: Array<boolean | null> = [];
  for (const p of paths) {
    const { directory, fileName } = splitStoragePath(p);
    if (!fileName) {
      out.push(null);
      continue;
    }
    try {
      const { data, error } = await client.storage
        .from(STORAGE_BUCKET)
        .list(directory, { limit: STORAGE_LIST_LIMIT, search: fileName });
      if (error) {
        out.push(null);
        continue;
      }
      out.push((data || []).some((o) => o.name === fileName));
    } catch {
      out.push(null);
    }
  }
  return out;
}
