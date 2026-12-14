// Cloudflare Worker entry point for dynamic Open Graph metadata.
// Only artwork detail URLs reach this handler first; all other requests stay on Static Assets.

interface Env {
  ASSETS: { fetch: (input: RequestInfo | URL) => Promise<Response> };
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

export interface OgWork {
  id: string;
  title_ru: string;
  title_en?: string | null;
  category: 'paintings' | 'stones' | 'various';
  description_ru?: string | null;
  description_en?: string | null;
  status: string;
  image_url?: string | null;
  thumb_url?: string | null;
}

const SITE_ORIGIN = 'https://annazubar.com';
const DEFAULT_SUPABASE_URL = 'https://giepcxbhvbeeksaclgbd.supabase.co';
const PAGE_SIZE = 1000;
const MAX_WORKS = 10000;

const CYRILLIC: Record<string, string> = {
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

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .split('')
    .map((char) => CYRILLIC[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function workSlug(work: OgWork): string {
  return slugifyTitle(work.title_en || work.title_ru) || String(work.id);
}

export function resolveArtwork(
  works: OgWork[],
  key: string,
  category: string,
): { work: OgWork; canonicalPath: string } | null {
  const find = (wantedCategory?: string) =>
    works.find(
      (work) =>
        work.status !== 'hidden' &&
        (!wantedCategory || work.category === wantedCategory) &&
        (String(work.id) === key || workSlug(work) === key || slugifyTitle(work.title_ru) === key),
    );

  const work = find(category) ?? find();
  if (!work) return null;

  const slug = workSlug(work);
  const collision = works.some(
    (other) =>
      other.id !== work.id &&
      other.status !== 'hidden' &&
      other.category === work.category &&
      workSlug(other) === slug,
  );
  const canonicalKey = collision ? String(work.id) : slug;
  return { work, canonicalPath: '/' + work.category + '/' + canonicalKey };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeImageUrl(value?: string | null): string {
  if (!value) return SITE_ORIGIN + '/og.jpg';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : SITE_ORIGIN + '/og.jpg';
  } catch {
    return SITE_ORIGIN + '/og.jpg';
  }
}

function setMeta(html: string, attribute: 'property' | 'name', key: string, value: string): string {
  const pattern = new RegExp('<meta\\s+' + attribute + '="' + key + '"[^>]*>', 'i');
  const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(value) + '" />';
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace(/<\/head>/i, '  ' + tag + '\n</head>');
}

function removeMeta(html: string, key: string): string {
  return html.replace(new RegExp('<meta\\s+property="' + key + '"[^>]*>\\s*', 'gi'), '');
}

export function renderArtworkHtml(html: string, work: OgWork, canonicalPath: string): string {
  const title = (work.title_en || work.title_ru || 'Original artwork').trim();
  const description = (
    work.description_en ||
    work.description_ru ||
    'Original artwork by Anna Zubar.'
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
  const canonicalUrl = SITE_ORIGIN + canonicalPath;
  const imageUrl = safeImageUrl(work.image_url || work.thumb_url);

  let result = html.replace(
    new RegExp('<title>[\\s\\S]*?</title>', 'i'),
    '<title>' + escapeHtml(title) + ' — AZart</title>',
  );
  result = setMeta(result, 'name', 'description', description);
  result = setMeta(result, 'property', 'og:type', 'article');
  result = setMeta(result, 'property', 'og:url', canonicalUrl);
  result = setMeta(result, 'property', 'og:title', title + ' — AZart');
  result = setMeta(result, 'property', 'og:description', description);
  result = setMeta(result, 'property', 'og:image', imageUrl);
  result = setMeta(result, 'property', 'og:image:alt', title);
  result = removeMeta(result, 'og:image:width');
  result = removeMeta(result, 'og:image:height');
  result = setMeta(result, 'name', 'twitter:card', 'summary_large_image');
  result = setMeta(result, 'name', 'twitter:title', title + ' — AZart');
  result = setMeta(result, 'name', 'twitter:description', description);
  result = setMeta(result, 'name', 'twitter:image', imageUrl);
  result = setMeta(result, 'name', 'twitter:image:alt', title);
  result = result.replace(new RegExp('<link\\s+rel="canonical"[^>]*>\\s*', 'i'), '');
  return result.replace(
    /<\/head>/i,
    '  <link rel="canonical" href="' + escapeHtml(canonicalUrl) + '" />\n</head>',
  );
}

function edgeCache(): Cache {
  return (
    globalThis as typeof globalThis & {
      caches: CacheStorage & { default: Cache };
    }
  ).caches.default;
}

async function loadPublicWorks(env: Env): Promise<OgWork[]> {
  const cache = edgeCache();
  const cacheKey = new Request('https://annazubar.com/__azart-og-data-v1');
  const cached = await cache.match(cacheKey);
  if (cached) return (await cached.json()) as OgWork[];

  const apiUrl = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '');
  const apiKey = env.SUPABASE_ANON_KEY;
  if (!apiKey) throw new Error('SUPABASE_ANON_KEY is not configured');

  const works: OgWork[] = [];
  for (let offset = 0; offset < MAX_WORKS; offset += PAGE_SIZE) {
    const url = new URL(apiUrl + '/rest/v1/gallery');
    url.searchParams.set(
      'select',
      'id,title_ru,title_en,category,description_ru,description_en,status,image_url,thumb_url',
    );
    url.searchParams.set('status', 'neq.hidden');
    url.searchParams.set('order', 'sort_order.desc,created_at.desc,id.asc');
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('offset', String(offset));

    const response = await fetch(url, {
      headers: {
        apikey: apiKey,
        Authorization: 'Bearer ' + apiKey,
        Accept: 'application/json',
      },
    });
    if (!response.ok) throw new Error('Supabase returned HTTP ' + response.status);
    const page = (await response.json()) as OgWork[];
    works.push(...page);
    if (page.length < PAGE_SIZE) {
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(works), {
          headers: { 'Cache-Control': 'public, max-age=300' },
        }),
      );
      return works;
    }
  }
  throw new Error('Gallery exceeds the OG lookup safety limit of ' + MAX_WORKS + ' works');
}

function artworkRoute(pathname: string): { category: string; key: string } | null {
  const match = pathname.match(new RegExp('^/(paintings|stones|various)/([^/]+)/?$'));
  if (!match) return null;
  try {
    return { category: match[1], key: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const route = artworkRoute(new URL(request.url).pathname);
    if (!route || request.method !== 'GET') return env.ASSETS.fetch(request);

    const cache = edgeCache();
    const pageCacheKey = new Request(
      'https://annazubar.com/__azart-og-page' + new URL(request.url).pathname,
    );
    const cached = await cache.match(pageCacheKey);
    if (cached) return cached;

    try {
      const works = await loadPublicWorks(env);
      const resolved = resolveArtwork(works, route.key, route.category);
      if (!resolved) return env.ASSETS.fetch(request);

      const asset = await env.ASSETS.fetch(new URL('/', request.url));
      if (!asset.ok) return env.ASSETS.fetch(request);

      const html = renderArtworkHtml(await asset.text(), resolved.work, resolved.canonicalPath);
      const headers = new Headers(asset.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
      headers.delete('Content-Length');
      headers.delete('Content-Encoding');
      headers.delete('ETag');
      const response = new Response(html, {
        status: asset.status,
        statusText: asset.statusText,
        headers,
      });
      await cache.put(pageCacheKey, response.clone());
      return response;
    } catch {
      // OG generation must never take the gallery offline.
      return env.ASSETS.fetch(request);
    }
  },
};
