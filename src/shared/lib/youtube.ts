// YouTube link parsing for the about-page video and the work cards. Pure functions, no React.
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
