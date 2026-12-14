import type { PageId, Work, CategoryId } from '@/shared/core/types.ts';

// Tiny router - no dependency. History API, pretty URLs.
// / -> home, /paintings, /stones, /various, /about, /order, /admin
// /paintings/<id-or-slug> -> open work detail card (deep link).
export interface Route {
  page: PageId;
  admin: boolean;
  work?: string;
}
export const ROUTES: Record<string, Route> = {
  '/': { page: 'home', admin: false },
  '/paintings': { page: 'paintings', admin: false },
  '/stones': { page: 'stones', admin: false },
  '/various': { page: 'various', admin: false },
  '/about': { page: 'about', admin: false },
  '/order': { page: 'order', admin: false },
  '/admin': { page: 'home', admin: true },
};
export const PAGE_PATHS: Record<PageId, string> = {
  home: '/',
  paintings: '/paintings',
  stones: '/stones',
  various: '/various',
  about: '/about',
  order: '/order',
};
const CATEGORIES: CategoryId[] = ['paintings', 'stones', 'various'];
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
// Slug from title: transliterate Cyrillic to Latin; replace everything else with hyphens.
export function slugifyTitle(title: string): string {
  const map: Record<string, string> = {
    а: 'a',
    б: 'b',
    в: 'v',
    г: 'g',
    д: 'd',
    е: 'e',
    ё: 'yo',
    ж: 'zh',
    з: 'z',
    и: 'i',
    й: 'j',
    к: 'k',
    л: 'l',
    м: 'm',
    н: 'n',
    о: 'o',
    п: 'p',
    р: 'r',
    с: 's',
    т: 't',
    у: 'u',
    ф: 'f',
    х: 'h',
    ц: 'ts',
    ч: 'ch',
    ш: 'sh',
    щ: 'sch',
    ъ: '',
    ы: 'y',
    ь: '',
    э: 'e',
    ю: 'yu',
    я: 'ya',
  };
  return title
    .toLowerCase()
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
export function workSlug(w: Work): string {
  return slugifyTitle(w.title_en || w.title_ru) || String(w.id);
}
// The canonical URL uses the slug from the ENGLISH title:
// /paintings/sea-breeze looks better than /paintings/<uuid>.
// The slug remains stable until title_en changes; IDs are still accepted
// as aliases and canonicalized to the slug. If two visible works
// share a slug, both use their IDs as keys; otherwise the second work would be
// inaccessible by URL. Hidden works are excluded from collisions: findWork
// skips them anyway, so the slug remains assigned to the visible work.
// Empty title -> fall back to the ID as the slug (workSlug).
export function workKey(w: Work, works?: Work[]): string {
  const slug = workSlug(w);
  // A collision is checked only within its category: the URL
  // includes the category, so /paintings/sea-breeze and /stones/sea-breeze do not conflict.
  if (
    works &&
    works.some(
      (o) =>
        o.id !== w.id && o.status !== 'hidden' && o.category === w.category && workSlug(o) === slug,
    )
  )
    return String(w.id);
  return slug;
}
export function workPath(w: Work, works?: Work[]): string {
  return `/${w.category}/${workKey(w, works)}`;
}
// Find a work by its URL key: ID first, then slug (English, then Russian).
// Hidden works cannot be opened through a direct link, just as in the gallery.
// Category is the category from the URL. If provided, a work from another
// category is not a match; App.tsx then searches without a category and canonicalizes the URL.
export function findWork(works: Work[], key: string, category?: string): Work | undefined {
  return works.find(
    (w) =>
      w.status !== 'hidden' &&
      (!category || w.category === category) &&
      (String(w.id) === key || workSlug(w) === key || slugifyTitle(w.title_ru) === key),
  );
}
export function parseRoute(pathname: string): Route {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (ROUTES[clean]) return ROUTES[clean];
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 2 && (CATEGORIES as string[]).includes(parts[0])) {
    return { page: parts[0] as PageId, admin: false, work: safeDecode(parts[1]) };
  }
  return ROUTES['/'];
}
export function pathFor(page: PageId, admin: boolean): string {
  if (admin) return '/admin';
  return PAGE_PATHS[page] || '/';
}
// navigate with { replace: true } uses replaceState instead of pushState.
// For modals: deep-link canonicalization and closing a detail card must not create
// extra history entries; otherwise, Back after closing would reopen the card.
export function navigate(path: string, opts?: { replace?: boolean }): void {
  if (window.location.pathname !== path) {
    if (opts?.replace) window.history.replaceState({}, '', path);
    else window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}
