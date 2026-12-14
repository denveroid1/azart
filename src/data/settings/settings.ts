// Site settings: key-value entries from the site_settings table.
// A new field requires one entry in SETTINGS_FIELDS and one key in DEFAULT_SETTINGS.
// No migrations are needed: the key is created on the first save.
// kind 'url' is a validated YouTube link; kind 'text' is a text block (textarea).
import type { Texts } from '@/shared/i18n/i18n.ts';

export type SiteSettings = { about_video_url: string };
export const DEFAULT_SETTINGS: SiteSettings = { about_video_url: '' };
export type SettingKind = 'url' | 'text';
// Only string translation keys: Texts also contains functions (selectedCount),
// and t[functionKey] is neither a string nor a ReactNode. Typecheck fails without this narrowing.
export type TextKey = { [K in keyof Texts]: Texts[K] extends string ? K : never }[keyof Texts];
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
];
export function parseSettings(
  rows: { key: string; value: string }[] | null | undefined,
): SiteSettings {
  const s: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows || []) {
    // Use an `in` guard + Object.assign instead of a cast (s as Record<...>):
    // unknown keys are ignored, while known keys are assigned without a type cast.
    if (r.key in s) Object.assign(s, { [r.key]: r.value || '' });
  }
  return s;
}
// YouTube IDs are exactly 11 characters. Validate the host strictly: previously,
// https://evil.example/?x=youtu.be/abcdef passed as a "valid" link
// (youtu.be appeared in the query), and IDs as short as 6 characters produced an empty player.
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
export function youtubeIdFromUrl(url: string): string | null {
  const u = (url || '').trim();
  if (!u) return null;
  if (YOUTUBE_ID_RE.test(u)) return u;
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  }
  if (!YOUTUBE_HOSTS.has(host)) return null;
  if (parsed.pathname === '/watch' || parsed.pathname === '/watch/') {
    const v = parsed.searchParams.get('v');
    return v && YOUTUBE_ID_RE.test(v) ? v : null;
  }
  const m = parsed.pathname.match(/^\/(embed|v|shorts|live)\/([^/]+)/);
  if (m && YOUTUBE_ID_RE.test(m[2])) return m[2];
  return null;
}
export function youtubeEmbedUrl(url: string): string | null {
  const id = youtubeIdFromUrl(url);
  return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}
