// Pure site settings parsing and field definitions. Extracted from useWorks (12.9).
// Adding a new setting = one line in SETTINGS_FIELDS + a default value + parseSettings.
import type { Texts } from '@/shared/i18n/i18n.ts';
import { DEFAULT_CURRENCY, normalizeCurrency, type SiteCurrency } from '@/shared/lib/price.ts';

export const GALLERY_PAGE_SIZE_OPTIONS = ['12', '24', '36', '48', '0'] as const;
export type GalleryPageSize = (typeof GALLERY_PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_GALLERY_PAGE_SIZE: GalleryPageSize = '24';

export function normalizeGalleryPageSize(raw?: string | null): GalleryPageSize {
  const trimmed = (raw || '').trim();
  return (GALLERY_PAGE_SIZE_OPTIONS as readonly string[]).includes(trimmed)
    ? (trimmed as GalleryPageSize)
    : DEFAULT_GALLERY_PAGE_SIZE;
}

export const SESSION_IDLE_TIMEOUT_OPTIONS = ['0', '15', '30', '60', '120'] as const;
export type SessionIdleTimeout = (typeof SESSION_IDLE_TIMEOUT_OPTIONS)[number];
export const DEFAULT_SESSION_IDLE_TIMEOUT: SessionIdleTimeout = '30';

export function normalizeSessionIdleTimeout(raw?: string | null): SessionIdleTimeout {
  const trimmed = (raw || '').trim();
  return (SESSION_IDLE_TIMEOUT_OPTIONS as readonly string[]).includes(trimmed)
    ? (trimmed as SessionIdleTimeout)
    : DEFAULT_SESSION_IDLE_TIMEOUT;
}

export type SiteSettings = {
  about_video_url: string;
  currency: SiteCurrency;
  gallery_page_size: GalleryPageSize;
  session_idle_timeout_minutes: SessionIdleTimeout;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  about_video_url: '',
  currency: DEFAULT_CURRENCY,
  gallery_page_size: DEFAULT_GALLERY_PAGE_SIZE,
  session_idle_timeout_minutes: DEFAULT_SESSION_IDLE_TIMEOUT,
};

type SettingKind = 'url' | 'currency' | 'pageSize' | 'idleTimeout' | 'text';
// Only string translation keys: Texts also contains functions (selectedCount),
// and t[functionKey] is neither a string nor a ReactNode. Typecheck fails without this narrowing.
type TextKey = { [K in keyof Texts]: Texts[K] extends string ? K : never }[keyof Texts];
export interface SettingFieldDef {
  key: keyof SiteSettings;
  kind: SettingKind;
  labelKey: TextKey;
  hintKey: TextKey;
  invalidKey?: TextKey;
  placeholder: string;
}

export const SETTINGS_FIELDS: SettingFieldDef[] = [
  {
    key: 'about_video_url',
    kind: 'url',
    labelKey: 'settingsVideoLabel',
    hintKey: 'settingsVideoHint',
    invalidKey: 'settingsVideoInvalid',
    placeholder: 'https://youtu.be/…',
  },
  {
    key: 'currency',
    kind: 'currency',
    labelKey: 'settingsCurrencyLabel',
    hintKey: 'settingsCurrencyHint',
    placeholder: '',
  },
  {
    key: 'gallery_page_size',
    kind: 'pageSize',
    labelKey: 'settingsPageSizeLabel',
    hintKey: 'settingsPageSizeHint',
    placeholder: '',
  },
  {
    key: 'session_idle_timeout_minutes',
    kind: 'idleTimeout',
    labelKey: 'settingsIdleTimeoutLabel',
    hintKey: 'settingsIdleTimeoutHint',
    placeholder: '',
  },
];

export function parseSettings(
  rows: { key: string; value: string }[] | null | undefined,
): SiteSettings {
  const s: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows || []) {
    if (r.key === 'about_video_url') s.about_video_url = r.value || '';
    else if (r.key === 'currency') s.currency = normalizeCurrency(r.value);
    else if (r.key === 'gallery_page_size') s.gallery_page_size = normalizeGalleryPageSize(r.value);
    else if (r.key === 'session_idle_timeout_minutes')
      s.session_idle_timeout_minutes = normalizeSessionIdleTimeout(r.value);
  }
  return s;
}
