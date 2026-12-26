// Work list: loading, deletion, sorting/order. Extracted from App.tsx (12.8),
// then split further in 12.9: the form moved to useWorkEditor, settings to useSiteSettings.
// Owns only the work list, loading errors, and admin category.
// Settings do not belong here: loadWorks returns them together with the gallery
// in one request, and useWorks passes them out through onSettingsLoaded.
// All network access goes through data/works/api. notifyUser is also here because these are hook decisions,
// not App decisions (App only renders).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang, Work } from '@/shared/core/types.ts';
import {
  getLoadedSupabaseSync,
  isSupabaseConfigured,
  loadFullSupabase,
  publicGallery,
} from '@/data/supabase/publicClient.ts';
import {
  sortedByOrder,
  swapOrder,
  moveItem,
  renumberOrder,
  restoreOrder,
} from '@/data/works/sort.ts';
import { workTitle } from '@/shared/i18n/i18n.ts';
import { loadWorks } from '@/data/works/api/load.ts';
import { deleteWork, deleteWorks, reorderWorks } from '@/data/works/api/mutations.ts';
import { flushPendingStorageCleanup } from '@/data/works/api/files.ts';
import { errorMessage, notifyUser, reportError, reportWarning } from '@/shared/core/errors.ts';
import type { SiteSettings } from '@/data/settings/settings.ts';

type WorksT = {
  deleteFailed: string;
  saveFailed: string;
};

const DEMO: Work[] = [
  {
    id: '1',
    title_ru: 'Цветы ночи',
    title_en: 'Night Flowers',
    category: 'paintings',
    description_ru: 'Флюид-арт, яркие лепестки на чёрном фоне',
    description_en: 'Fluid art, bright petals on black',
    status: 'available',
    image_url: '',
    thumb_url: '',
    sort_order: 100,
  },
  {
    id: '2',
    title_ru: 'Золотое дерево',
    title_en: 'Golden Tree',
    category: 'paintings',
    description_ru: 'Силуэт дерева и кот',
    description_en: 'Tree silhouette and cat',
    status: 'available',
    image_url: '',
    thumb_url: '',
    sort_order: 90,
  },
];

export function useWorks({
  t,
  lang,
  onSettingsLoaded,
}: {
  t: WorksT;
  lang: Lang;
  onSettingsLoaded: (settings: SiteSettings, error: string | null) => void;
}) {
  const [works, setWorks] = useState<Work[]>([]);
  const [worksLoaded, setWorksLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [imagesFailed, setImagesFailed] = useState(false);
  const [adminCat, setAdminCat] = useState<'all' | Work['category']>('paintings');
  // Serialize reorder RPCs so an older drag/drop cannot overwrite a newer order.
  const persistSeq = useRef(0);
  const persistQueue = useRef<Promise<void>>(Promise.resolve());
  const persistedOrder = useRef<string[] | null>(null);

  // Works/photos/settings are loaded through loadWorks (api/load.ts) using the adapter
  // gallery (see supabaseClient.ts); deferred-cleanup files
  // are retried after the gallery loads successfully.
  // Settings are not stored here; pass them to useSiteSettings through onSettingsLoaded.
  const load = useCallback(async () => {
    const full = getLoadedSupabaseSync();
    const activeGallery = full?.gallery ?? publicGallery;
    if (!isSupabaseConfigured || !activeGallery) {
      setWorks(DEMO);
      setWorksLoaded(true);
      return;
    }
    let res: Awaited<ReturnType<typeof loadWorks>>;
    try {
      res = await loadWorks(activeGallery);
    } catch (error) {
      const message = errorMessage(error);
      reportError(error, 'loadWorks');
      setLoadError(message);
      setWorks([]);
      return;
    }
    if (res.galleryError) {
      reportError(res.galleryError, 'loadWorks');
      setLoadError(res.galleryError);
      setWorks([]);
      return;
    }
    setLoadError(null);
    setImagesFailed(res.imagesFailed);
    setWorks(res.works);
    setWorksLoaded(true);
    persistedOrder.current = res.works.map((work) => work.id);
    onSettingsLoaded(res.settings, res.settingsError);
    if (full?.gallery) {
      void flushPendingStorageCleanup(full.gallery).catch((error: unknown) => {
        reportWarning('Pending storage cleanup threw', error);
      });
    }
  }, [onSettingsLoaded]);
  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(w: Work) {
    // Confirmation is shown by AdminPanel (visible bar). No confirm() here - no double prompt.
    if (isSupabaseConfigured) {
      const { gallery } = await loadFullSupabase();
      if (!gallery) return false;
      let error: Error | null = null;
      try {
        ({ error } = await deleteWork(gallery, w));
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause));
      }
      if (error) {
        notifyUser(t.deleteFailed + error.message);
        return false;
      }
    }
    setWorks((prev) => prev.filter((x) => x.id !== w.id));
    return true;
  }

  async function handleBulkDelete(selectedIds: Set<string>) {
    if (!selectedIds || selectedIds.size === 0) return false;
    // Confirmation is shown by AdminPanel (visible bar). No confirm() here - no double prompt.
    const toDelete = works.filter((w) => selectedIds.has(String(w.id)));
    if (isSupabaseConfigured) {
      const { gallery } = await loadFullSupabase();
      if (!gallery) return false;
      // One .in() query instead of N sequential deletes — see api/mutations.ts deleteWorks.
      // On a database error, nothing was deleted, so Storage is left untouched.
      let error: Error | null = null;
      try {
        ({ error } = await deleteWorks(gallery, toDelete));
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause));
      }
      if (error) {
        notifyUser(t.deleteFailed + toDelete.map((w) => workTitle(w, lang)).join(', '));
        return false;
      }
    }
    setWorks((prev) => prev.filter((x) => !selectedIds.has(String(x.id))));
    return true;
  }

  async function persistOrder(next: Work[]) {
    const renumbered = renumberOrder(next);
    const seq = ++persistSeq.current;
    const orderedIds = sortedByOrder(renumbered).map((w) => w.id);
    setWorks(renumbered);
    if (!isSupabaseConfigured) {
      persistedOrder.current = orderedIds;
      return;
    }
    const { gallery } = await loadFullSupabase();
    if (!gallery) {
      persistedOrder.current = orderedIds;
      return;
    }
    // Capture the narrowed client before entering the async queue callback.
    const galleryClient = gallery;
    // Preserve user-action order at the database: requests must not overlap.
    const request = persistQueue.current.then(async () => {
      let error: Error | null = null;
      try {
        ({ error } = await reorderWorks(galleryClient, orderedIds));
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error(String(cause));
      }
      if (!error) {
        persistedOrder.current = orderedIds;
        return;
      }
      // Restore the last database-confirmed order only for the latest failed request.
      // This also handles a preceding queued request that failed.
      if (seq === persistSeq.current) {
        setWorks((current) => restoreOrder(current, persistedOrder.current ?? []));
        notifyUser(t.saveFailed);
      }
    });
    persistQueue.current = request.catch(() => undefined);
    await request;
  }

  function move(w: Work, dir: number) {
    const next = moveItem(works, w.id, dir, adminCat !== 'all');
    if (next === works) return;
    persistOrder(next);
  }

  function onDrop(target: Work, draggedId: string) {
    if (!draggedId || draggedId === target.id) return;
    const dragged = works.find((x) => x.id === draggedId);
    if (!dragged) return;
    persistOrder(swapOrder(works, draggedId, target.id));
  }

  return {
    works,
    worksLoaded,
    loadError,
    imagesFailed,
    adminCat,
    setAdminCat,
    load,
    handleDelete,
    handleBulkDelete,
    persistOrder,
    move,
    onDrop,
  };
}

// worksApi group type for AdminPanel: see AuthState in useAuth.
export type WorksState = ReturnType<typeof useWorks>;
