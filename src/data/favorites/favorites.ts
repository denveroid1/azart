import type { Lang, Work } from '@/shared/core/types.ts';
import {
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
  type PendingStore,
} from '@/shared/lib/localStorage.ts';
import { workTitle } from '@/shared/i18n/i18n.ts';
import { DEFAULT_CURRENCY, formatPrice, type SiteCurrency } from '@/shared/lib/price.ts';

export const FAVORITES_STORAGE_KEY = 'azart_favorites_v1';
export const MAX_FAVORITES = 24;

function normalizeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' && typeof item !== 'number') continue;
    const id = String(item).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_FAVORITES) break;
  }
  return out;
}

export function loadFavoriteIds(store?: PendingStore | null): string[] {
  const raw = safeGetItem(FAVORITES_STORAGE_KEY, store);
  if (!raw) return [];
  try {
    return normalizeIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveFavoriteIds(ids: string[], store?: PendingStore | null): void {
  const clean = normalizeIds(ids);
  if (clean.length === 0) {
    safeRemoveItem(FAVORITES_STORAGE_KEY, store);
    return;
  }
  safeSetItem(FAVORITES_STORAGE_KEY, JSON.stringify(clean), store);
}

export function toggleFavoriteId(ids: string[], id: string): string[] {
  const cleanId = String(id).trim();
  if (!cleanId) return normalizeIds(ids);
  if (ids.includes(cleanId)) {
    return ids.filter((x) => x !== cleanId);
  }
  return normalizeIds([...ids, cleanId]);
}

export function pruneFavoriteIds(ids: string[], publicWorks: Work[]): string[] {
  const valid = new Set(publicWorks.filter((w) => w.status !== 'hidden').map((w) => String(w.id)));
  return normalizeIds(ids).filter((id) => valid.has(id));
}

export function resolveFavoriteWorks(ids: string[], publicWorks: Work[]): Work[] {
  const byId = new Map(
    publicWorks.filter((w) => w.status !== 'hidden').map((w) => [String(w.id), w]),
  );
  const out: Work[] = [];
  for (const id of normalizeIds(ids)) {
    const work = byId.get(id);
    if (work) out.push(work);
  }
  return out;
}

export function readSharedFavIdsFromSearch(search: string): string[] | null {
  const params = new URLSearchParams(search);
  if (!params.has('fav')) return null;
  const raw = params.get('fav') || '';
  const ids = normalizeIds(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return ids.length > 0 ? ids : null;
}

export function resolveSharedFavPopstate(args: {
  search: string;
  hadShared: boolean;
  favoritesOpen: boolean;
}): {
  sharedIds: string[] | null;
  resetAutoOpen: boolean;
  closeModal: boolean;
} {
  const next = readSharedFavIdsFromSearch(args.search);
  if (next) {
    return { sharedIds: next, resetAutoOpen: true, closeModal: false };
  }
  return {
    sharedIds: null,
    resetAutoOpen: false,
    closeModal: args.hadShared && args.favoritesOpen,
  };
}

export function stripFavFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.has('fav')) return search;
  params.delete('fav');
  const next = params.toString();
  return next ? `?${next}` : '';
}

export function buildFavoritesShareUrl(origin: string, ids: string[]): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanIds = normalizeIds(ids);
  if (cleanIds.length === 0) return `${cleanOrigin}/catalog`;
  const encoded = cleanIds.map((id) => encodeURIComponent(id)).join(',');
  return `${cleanOrigin}/catalog?fav=${encoded}`;
}

export function buildFavoritesOrderMessage(args: {
  works: Work[];
  lang: Lang;
  currency?: SiteCurrency;
  header: string;
  availableLabel: string;
  soldLabel: string;
  priceRequestLabel: string;
}): string {
  const {
    works,
    lang,
    currency = DEFAULT_CURRENCY,
    header,
    availableLabel,
    soldLabel,
    priceRequestLabel,
  } = args;
  const lines = works.map((w) => {
    const title = workTitle(w, lang).trim() || String(w.id);
    const status = w.status === 'sold' ? soldLabel : availableLabel;
    const price = formatPrice(w.price, currency, lang) || priceRequestLabel;
    return `— «${title}» (${status}, ${price})`;
  });
  return [header, ...lines].join('\n');
}
