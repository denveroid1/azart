import { useEffect, useMemo, useRef, useState } from 'react';
import type { Work } from '@/shared/core/types.ts';
import {
  loadFavoriteIds,
  pruneFavoriteIds,
  readSharedFavIdsFromSearch,
  resolveFavoriteWorks,
  resolveSharedFavPopstate,
  saveFavoriteIds,
  stripFavFromSearch,
  toggleFavoriteId,
} from '@/data/favorites/favorites.ts';

export function useFavorites({
  publicWorks,
  worksReady,
}: {
  publicWorks: Work[];
  worksReady: boolean;
}) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());
  const [sharedIds, setSharedIds] = useState<string[] | null>(() =>
    readSharedFavIdsFromSearch(window.location.search),
  );
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const autoOpenedSharedRef = useRef(false);
  const sharedIdsRef = useRef(sharedIds);
  const favoritesOpenRef = useRef(favoritesOpen);
  sharedIdsRef.current = sharedIds;
  favoritesOpenRef.current = favoritesOpen;

  useEffect(() => {
    const onPop = () => {
      const outcome = resolveSharedFavPopstate({
        search: window.location.search,
        hadShared: Boolean(sharedIdsRef.current),
        favoritesOpen: favoritesOpenRef.current,
      });
      if (outcome.resetAutoOpen) autoOpenedSharedRef.current = false;
      setSharedIds(outcome.sharedIds);
      if (outcome.closeModal) setFavoritesOpen(false);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!worksReady) return;
    setFavoriteIds((prev) => {
      const pruned = pruneFavoriteIds(prev, publicWorks);
      if (pruned.length === prev.length && pruned.every((id, i) => id === prev[i])) {
        return prev;
      }
      saveFavoriteIds(pruned);
      return pruned;
    });
  }, [worksReady, publicWorks]);

  const favoriteWorks = useMemo(
    () => resolveFavoriteWorks(favoriteIds, publicWorks),
    [favoriteIds, publicWorks],
  );

  const sharedWorks = useMemo(
    () => (sharedIds ? resolveFavoriteWorks(sharedIds, publicWorks) : []),
    [sharedIds, publicWorks],
  );

  useEffect(() => {
    if (!worksReady || !sharedIds || autoOpenedSharedRef.current) return;
    autoOpenedSharedRef.current = true;
    if (sharedWorks.length > 0) {
      setFavoritesOpen(true);
    } else {
      setSharedIds(null);
    }
  }, [worksReady, sharedIds, sharedWorks.length]);

  const favoriteIdSet = useMemo(
    () => new Set(favoriteWorks.map((w) => String(w.id))),
    [favoriteWorks],
  );

  function isFavorite(id: string | number): boolean {
    return favoriteIdSet.has(String(id));
  }

  function toggleFavorite(id: string | number): void {
    const cleanId = String(id);
    setFavoriteIds((prev) => {
      const next = toggleFavoriteId(prev, cleanId);
      saveFavoriteIds(next);
      return next;
    });
  }

  function clearFavorites(): void {
    setFavoriteIds([]);
    saveFavoriteIds([]);
  }

  function saveSharedToFavorites(): void {
    if (!sharedWorks.length) return;
    setFavoriteIds((prev) => {
      let next = prev;
      for (const work of sharedWorks) {
        if (!next.includes(String(work.id))) {
          next = toggleFavoriteId(next, String(work.id));
        }
      }
      saveFavoriteIds(next);
      return next;
    });
    setSharedIds(null);
  }

  function openFavorites(): void {
    setSharedIds(null);
    setFavoritesOpen(true);
  }

  function closeFavorites(): void {
    setFavoritesOpen(false);
    if (sharedIds) {
      setSharedIds(null);
      const nextSearch = stripFavFromSearch(window.location.search);
      if (nextSearch !== window.location.search) {
        window.history.replaceState({}, '', window.location.pathname + nextSearch);
      }
    }
  }

  const isViewingShared = Boolean(sharedIds && sharedWorks.length > 0);
  const displayedWorks = isViewingShared ? sharedWorks : favoriteWorks;

  return {
    favoriteIds,
    favoriteWorks,
    displayedWorks,
    isViewingShared,
    favoritesOpen,
    isFavorite,
    toggleFavorite,
    clearFavorites,
    saveSharedToFavorites,
    openFavorites,
    closeFavorites,
  };
}
