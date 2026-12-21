import type { Lang } from '@/shared/core/types.ts';

export const SITE_CURRENCIES = ['USD', 'EUR', 'ILS'] as const;
export type SiteCurrency = (typeof SITE_CURRENCIES)[number];
export const DEFAULT_CURRENCY: SiteCurrency = 'USD';

export const CURRENCY_SYMBOL: Record<SiteCurrency, string> = {
  USD: '$',
  EUR: '€',
  ILS: '₪',
};

export function normalizeCurrency(raw?: string | null): SiteCurrency {
  const code = (raw || '').trim().toUpperCase();
  if (code === 'EUR' || code === 'ILS' || code === 'USD') return code;
  return DEFAULT_CURRENCY;
}

// Parse a whole positive price from an input field.
// Empty, zero, negative, decimal, or non-numeric input becomes null (NULL in DB = on request).
export function parsePrice(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// Format a numeric price using the site currency and current UI language.
export function formatPrice(
  amount: number | null | undefined,
  currency: SiteCurrency = DEFAULT_CURRENCY,
  lang: Lang = 'en',
): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return '';
  return new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}
