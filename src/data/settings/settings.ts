// Site settings: key-value entries from the site_settings table.
// A new field requires one entry in SETTINGS_FIELDS and one key in DEFAULT_SETTINGS.
// No migrations are needed: the key is created on the first save.
// kind 'url' is a validated YouTube link; kind 'currency' selects USD/EUR/ILS;
// kind 'text' is a text block (textarea).
import type { Texts } from '@/shared/i18n/i18n.ts';
import { DEFAULT_CURRENCY, normalizeCurrency, type SiteCurrency } from '@/shared/lib/price.ts';

export type SiteSettings = { about_video_url: string; currency: SiteCurrency };
export const DEFAULT_SETTINGS: SiteSettings = {
  about_video_url: '',
  currency: DEFAULT_CURRENCY,
};
type SettingKind = 'url' | 'currency' | 'text';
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
];
export function parseSettings(
  rows: { key: string; value: string }[] | null | undefined,
): SiteSettings {
  const s: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows || []) {
    if (r.key === 'about_video_url') s.about_video_url = r.value || '';
    else if (r.key === 'currency') s.currency = normalizeCurrency(r.value);
  }
  return s;
}
