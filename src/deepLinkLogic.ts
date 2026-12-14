// Pure deep-link logic extracted from useDeepLink (12.10): decisions without window/React.
// The hook remains a thin wrapper (state, effects, navigate),
// while branching lives here and is covered by tests: what to do when the route changes,
// and how to close the detail card.
//
// resolveRouteWork: currentPathname is passed as an argument instead of read from window.location:
// tests pass a string; the hook passes window.location.pathname.
// selectedId is the ID of the currently open card (null when closed).
import type { Work } from '@/shared/core/types.ts';
import { findWork, workPath, PAGE_PATHS, type Route } from '@/shared/routing/router.ts';

export type RouteWorkResolution =
  | { kind: 'waiting' } // works have not loaded yet — wait for the effect
  | { kind: 'found'; work: Work; canonical: string; needsCanonical: boolean }
  | { kind: 'notFound'; fallbackPath: string } // foreign ID/slug — return to the category page
  | { kind: 'noWork'; clearSelected: boolean }; // route without a work: go back when a card is open

export function resolveRouteWork(
  works: Work[],
  route: Route,
  currentPathname: string,
  selectedId: string | null,
): RouteWorkResolution {
  if (route.work) {
    if (!works.length) return { kind: 'waiting' };
    // First search in the URL category; if not found, search all categories and
    // canonicalize (foreign category /paintings/<stone> -> /stones/<id>).
    // IDs and foreign-category slugs are canonicalized to /<category>/<slug>. No second redirect
    // is needed: after navigate, the route already matches workPath(found).
    const found = findWork(works, route.work, route.page) ?? findWork(works, route.work);
    if (found) {
      // The canonical URL uses the slug from the English title.
      // IDs and foreign categories are canonicalized to this URL as well.
      const canonical = workPath(found, works);
      return {
        kind: 'found',
        work: found,
        canonical,
        needsCanonical: found.category !== route.page || currentPathname !== canonical,
      };
    }
    return { kind: 'notFound', fallbackPath: PAGE_PATHS[route.page] };
  }
  return { kind: 'noWork', clearSelected: selectedId !== null };
}

export type CloseSelectedTarget =
  | { action: 'none' } // card is already closed — nothing to do
  | { action: 'back' } // opened from within the app — history.back()
  | { action: 'replace'; url: string }; // direct entry — replace with the category page

// Closing: if the card was opened from within the app, use history.back(); otherwise,
// browser Back after closing with the X button would reopen the same card.
// A direct link entry did not push a history entry, so closing replaces the URL
// with the category page (replaceState).
export function closeSelectedTarget(
  selected: Work | null,
  openedFromApp: boolean,
): CloseSelectedTarget {
  if (!selected) return { action: 'none' };
  if (openedFromApp) return { action: 'back' };
  return { action: 'replace', url: '/' + selected.category };
}
