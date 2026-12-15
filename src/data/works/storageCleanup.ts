// Deferred Storage cleanup (pending cleanup).
// Deletion consists of two operations without a shared transaction (PostgreSQL + Storage), so
// there is no perfect ordering. The chosen order is: delete the row first (if DELETE fails, the work
// remains with its photos); files that are not removed on the first attempt are queued here
// and retried on the next load (flushPendingStorageCleanup). The queue is stored in localStorage;
// tests pass their own fake store as the second argument (localStorage is unavailable in Node).

import {
  PENDING_CLEANUP_STORAGE_KEY as PENDING_KEY,
  STORAGE_BUCKET,
  STORAGE_LIST_LIMIT,
} from '@/shared/core/config.ts';
import {
  getLocalStorage,
  safeGetItem,
  safeSetItem,
  safeRemoveItem,
  type PendingStore,
} from '@/shared/lib/localStorage.ts';
import { splitStoragePath } from '@/data/works/storagePaths.ts';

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

// Check whether files exist using the Storage API list().
// Extracted from App.tsx for testing: client is a structural type; tests
// pass a fake client (see storagePaths.test.ts). Returns: true = present,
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
