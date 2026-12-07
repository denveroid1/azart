// Настройки сайта: ключ-значение из таблицы site_settings.
// Новое поле = одна запись в SETTINGS_FIELDS + один ключ в DEFAULT_SETTINGS.
// Никаких миграций: ключ создаётся первым сохранением.
// kind 'url' — ссылка YouTube с проверкой, kind 'text' — текстовый блок (textarea).
import type { Texts } from './i18n.ts';

export type SiteSettings = { about_video_url: string };
export const DEFAULT_SETTINGS: SiteSettings = { about_video_url: '' };
export type SettingKind = 'url' | 'text';
// Только строковые ключи переводов: Texts содержит и функции (selectedCount),
// а t[ключ-функция] — не строка и не ReactNode. Без этого сужения typecheck падает.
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
  { key: 'about_video_url', kind: 'url', labelKey: 'settingsVideoLabel', hintKey: 'settingsVideoHint', invalidKey: 'settingsVideoInvalid', placeholder: 'https://youtu.be/…' },
];
export function parseSettings(rows: { key: string; value: string }[] | null | undefined): SiteSettings {
  const s: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows || []) {
    // `in`-гвард + Object.assign вместо каста (s as Record<...>):
    // чужой ключ не запишется, известный — запишется без приведения типа.
    if (r.key in s) Object.assign(s, { [r.key]: r.value || '' });
  }
  return s;
}
// YouTube ID — ровно 11 символов. Хост проверяется строго: раньше
// https://evil.example/?x=youtu.be/abcdef проходил как «верная» ссылка
// (youtu.be находился в query), а ID от 6 символов давал пустой плеер.
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
export function youtubeIdFromUrl(url: string): string | null {
  const u = (url || '').trim();
  if (!u) return null;
  if (YOUTUBE_ID_RE.test(u)) return u;
  let parsed: URL;
  try { parsed = new URL(u); } catch { return null; }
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
