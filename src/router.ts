import type { PageId, Work, CategoryId } from './types.ts';

// Tiny router - no dependency. History API, pretty URLs.
// / -> home, /paintings, /stones, /various, /about, /order, /admin
// /paintings/<id-or-slug> -> открытая карточка работы (диплинк).
export interface Route { page: PageId; admin: boolean; work?: string; }
export const ROUTES: Record<string, Route> = {
  '/': { page: 'home', admin: false },
  '/paintings': { page: 'paintings', admin: false },
  '/stones': { page: 'stones', admin: false },
  '/various': { page: 'various', admin: false },
  '/about': { page: 'about', admin: false },
  '/order': { page: 'order', admin: false },
  '/admin': { page: 'home', admin: true },
};
export const PAGE_PATHS: Record<PageId, string> = { home: '/', paintings: '/paintings', stones: '/stones', various: '/various', about: '/about', order: '/order' };
const CATEGORIES: CategoryId[] = ['paintings', 'stones', 'various'];
function safeDecode(s: string): string { try { return decodeURIComponent(s); } catch { return s; } }
// Slug from title: transliterate Cyrillic to Latin; replace everything else with hyphens.
export function slugifyTitle(title: string): string {
  const map: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  return title.toLowerCase().split('').map(ch => map[ch] ?? ch).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
export function workSlug(w: Work): string { return slugifyTitle(w.title_en || w.title_ru) || String(w.id); }
// Каноническая ссылка — слаг из АНГЛИЙСКОГО названия:
// /paintings/sea-breeze выглядит лучше, чем /paintings/<uuid>.
// Слаг стабилен, пока не правится title_en; id по-прежнему принимается
// на вход (алиас) и канонизируется в слаг. Если два видимых произведения
// делят один слаг — у обоих ключ id, иначе вторая работа была бы
// недоступна по ссылке. Скрытые работы в коллизии не считаются: findWork
// их всё равно пропускает, слаг остаётся за видимой.
// Пустое название -> слаг падает обратно на id (workSlug).
export function workKey(w: Work, works?: Work[]): string {
  const slug = workSlug(w);
  // Коллизия считается только внутри своей категории: URL
  // включает категорию, /paintings/sea-breeze и /stones/sea-breeze не конфликтуют.
  if (works && works.some(o => o.id !== w.id && o.status !== 'hidden' && o.category === w.category && workSlug(o) === slug)) return String(w.id);
  return slug;
}
export function workPath(w: Work, works?: Work[]): string { return `/${w.category}/${workKey(w, works)}`; }
// Поиск работы по ключу из URL: сначала id, потом слаг (en, затем ru).
// Скрытые работы по прямой ссылке не открываются — как и в галерее.
// Category — категория из URL. Если задана, работа из чужой
// категории не подходит: App.tsx тогда ищет без категории и канонизирует URL.
export function findWork(works: Work[], key: string, category?: string): Work | undefined {
  return works.find(w => w.status !== 'hidden' && (!category || w.category === category) && (String(w.id) === key || workSlug(w) === key || slugifyTitle(w.title_ru) === key));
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
// Navigate с { replace: true } — replaceState вместо pushState.
// Для модалок: канонизация диплинка и закрытие карточки не должны плодить
// шаги истории, иначе «Назад» после закрытия снова открывает карточку.
export function navigate(path: string, opts?: { replace?: boolean }): void {
  if (window.location.pathname !== path){
    if(opts?.replace) window.history.replaceState({}, '', path);
    else window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}
