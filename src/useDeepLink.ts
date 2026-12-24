// Routing and open detail card: URL ↔ selected. Extracted from App.tsx (12.8).
// Owns the route, page (including admin mode), detail card, and its
// URL synchronization, Escape handling, popstate, and body scroll locking.
// Detail-card history. Opening from within the app uses push (as before);
// arrow navigation uses replace (one card = one history entry).
// Closing: if the card was opened from within the app, use history.back(); otherwise
// browser Back after closing with the X button would reopen the same card.
// Direct link entry did not push a history entry, so closing replaces the URL
// with the category page (replaceState).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageId, Work } from '@/shared/core/types.ts';
import { sortedByOrder } from '@/data/works/sort.ts';
import { parseRoute, navigate, workPath } from '@/shared/routing/router.ts';
import { resolveRouteWork, closeSelectedTarget } from '@/deepLinkLogic.ts';

export function useDeepLink({
  works,
  menuOpen,
  setMenuOpen,
}: {
  works: Work[];
  menuOpen: boolean;
  setMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));
  const adminOpen = route.admin;
  // Opening the admin panel does not reset the site page. The router maps /admin to page 'home',
  // so store the page before opening the panel and display it behind the panel.
  // On a direct /admin load, the previous page is unknown, so use home as before.
  // Opening a work from inside the app updates the URL to /<category>/<slug> for sharing,
  // but should keep the originating page visible behind the modal instead of flashing to
  // the category gallery (and losing /catalog filters or scroll position).
  // Direct deep-link entries leave pageBeforeWork null so the category renders behind the card.
  const [pageBeforeWork, setPageBeforeWork] = useState<PageId | null>(null);
  const [pageBeforeAdmin, setPageBeforeAdmin] = useState<PageId>('home');
  useEffect(() => {
    if (!adminOpen && !pageBeforeWork) setPageBeforeAdmin(route.page);
  }, [adminOpen, pageBeforeWork, route.page]);
  const page = adminOpen ? pageBeforeAdmin : (pageBeforeWork ?? route.page);
  const [selected, setSelected] = useState<Work | null>(null);
  const publicWorks = useMemo(() => works.filter((w) => w.status !== 'hidden'), [works]);

  const openedFromAppRef = useRef(false);
  const openedFromCatalogRef = useRef(false);
  function openWork(w: Work, opts?: { replace?: boolean }) {
    if (!opts?.replace) {
      openedFromCatalogRef.current = page === 'catalog';
      setPageBeforeWork(page);
    }
    setSelected(w);
    if (opts?.replace) navigate(workPath(w, works), { replace: true });
    else {
      openedFromAppRef.current = true;
      navigate(workPath(w, works));
    }
  }

  const closeSelected = useCallback(() => {
    const target = closeSelectedTarget(selected, openedFromAppRef.current);
    setSelected(null);
    if (target.action === 'back') {
      openedFromAppRef.current = false;
      window.history.back();
    } else if (target.action === 'replace') navigate(target.url, { replace: true });
  }, [selected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (selected) closeSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, menuOpen, closeSelected, setMenuOpen]);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Synchronize the open detail card with the URL. A /paintings/<id> deep link
  // opens the work after the list loads; Back/close dismisses the card.
  // selected is intentionally omitted from dependencies: the effect runs when route/works change.
  // Decisions live in deepLinkLogic.resolveRouteWork (12.10); this hook performs the actions only.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const res = resolveRouteWork(
      works,
      route,
      window.location.pathname,
      selected ? String(selected.id) : null,
    );
    if (res.kind === 'waiting') return;
    if (res.kind === 'found') {
      if (selected?.id !== res.work.id) {
        setSelected(res.work);
        openedFromAppRef.current = false;
      }
      if (res.needsCanonical) navigate(res.canonical, { replace: true });
    } else if (res.kind === 'notFound') {
      if (window.location.pathname !== res.fallbackPath)
        navigate(res.fallbackPath, { replace: true });
    } else if (res.kind === 'noWork') {
      if (res.clearSelected) {
        // Browser Back while a card is open: reset the flag so
        // the close button does not call history.back() a second time.
        setSelected(null);
        openedFromAppRef.current = false;
        openedFromCatalogRef.current = false;
      }
      setPageBeforeWork(null);
    }
  }, [works, route.work, route.page]);
  /* eslint-enable react-hooks/exhaustive-deps */

  useEffect(() => {
    document.body.style.overflow = selected || adminOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [selected, adminOpen]);

  // Always use sortedByOrder: publicWorks comes from the database unsorted,
  // so aboutWork could pick an arbitrary publicWorks[0] (while heroWork was sorted).
  const selectedCatWorks = selected
    ? sortedByOrder(
        openedFromCatalogRef.current
          ? publicWorks
          : publicWorks.filter((w) => w.category === selected.category),
      )
    : [];
  const selectedIdx = selected
    ? selectedCatWorks.findIndex((w) => String(w.id) === String(selected.id))
    : -1;
  const goSelected = (d: number) => {
    if (selectedCatWorks.length < 2 || selectedIdx < 0) return;
    openWork(
      selectedCatWorks[(selectedIdx + d + selectedCatWorks.length) % selectedCatWorks.length],
      { replace: true },
    );
  };

  return {
    route,
    page,
    adminOpen,
    pageBeforeAdmin,
    selected,
    setSelected,
    openWork,
    closeSelected,
    goSelected,
    selectedIdx,
    selectedCatWorks,
    // The page the open card came from: a card opened from /catalog
    // navigates to /<category>/<slug>, so page alone no longer tells
    // where the visitor came from.
    openedFromCatalog: openedFromCatalogRef.current,
    publicWorks,
  };
}
