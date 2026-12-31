// Cloudflare Worker entry point for SEO, dynamic Open Graph, Schema.org JSON-LD, and sitemap.xml.
// Public page, artwork, and sitemap URLs reach this handler first (see wrangler.jsonc);
// static files (/assets/*, /robots.txt, /og.jpg) and /admin stay directly on Static Assets.
import {
  buildSitemapXml,
  renderArtworkHtml,
  renderStaticPageHtml,
  resolveArtwork,
  SITE_ORIGIN,
  type OgWork,
} from './workerSeo.ts';
import { DEFAULT_CURRENCY, normalizeCurrency, type SiteCurrency } from '@/shared/lib/price.ts';

export { buildSitemapXml, renderArtworkHtml, renderStaticPageHtml, resolveArtwork };
export type { OgWork };

interface Env {
  ASSETS: { fetch: (input: RequestInfo | URL) => Promise<Response> };
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

const DEFAULT_SUPABASE_URL = 'https://giepcxbhvbeeksaclgbd.supabase.co';
const PAGE_SIZE = 1000;
const MAX_WORKS = 10000;

function edgeCache(): Cache {
  return (
    globalThis as typeof globalThis & {
      caches: CacheStorage & { default: Cache };
    }
  ).caches.default;
}

async function loadPublicWorks(env: Env): Promise<OgWork[]> {
  const cache = edgeCache();
  const cacheKey = new Request(`${SITE_ORIGIN}/__azart-og-data-v3`);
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
      'id,title_ru,title_en,category,description_ru,description_en,price,status,image_url,thumb_url,width_cm,height_cm,depth_cm,created_at',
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

async function loadSiteCurrency(env: Env): Promise<SiteCurrency> {
  const cache = edgeCache();
  const cacheKey = new Request(`${SITE_ORIGIN}/__azart-site-currency-v1`);
  const cached = await cache.match(cacheKey);
  if (cached) return normalizeCurrency(await cached.text());

  const apiUrl = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '');
  const apiKey = env.SUPABASE_ANON_KEY;
  if (!apiKey) return DEFAULT_CURRENCY;

  const url = new URL(apiUrl + '/rest/v1/site_settings');
  url.searchParams.set('select', 'value');
  url.searchParams.set('key', 'eq.currency');
  url.searchParams.set('limit', '1');
  const response = await fetch(url, {
    headers: {
      apikey: apiKey,
      Authorization: 'Bearer ' + apiKey,
      Accept: 'application/json',
    },
  });
  if (!response.ok) return DEFAULT_CURRENCY;
  const rows = (await response.json()) as Array<{ value?: string | null }>;
  const currency = normalizeCurrency(rows[0]?.value);
  await cache.put(
    cacheKey,
    new Response(currency, {
      headers: { 'Cache-Control': 'public, max-age=300' },
    }),
  );
  return currency;
}

function artworkRoute(pathname: string): { category: string; key: string } | null {
  const match = pathname.match(new RegExp('^/(paintings|stones|art-objects)/([^/]+)/?$'));
  if (!match) return null;
  try {
    return { category: match[1], key: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

async function handleSitemap(env: Env): Promise<Response> {
  const cache = edgeCache();
  const cacheKey = new Request(`${SITE_ORIGIN}/__azart-sitemap-v2.xml`);
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    const works = await loadPublicWorks(env);
    const xml = buildSitemapXml(works);
    const response = new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
      },
    });
    await cache.put(cacheKey, response.clone());
    return response;
  } catch {
    // Fallback sitemap with static routes only (never cached so recovery is immediate).
    return new Response(buildSitemapXml([]), {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
}

function htmlResponse(asset: Response, html: string, cacheControl: string): Response {
  const headers = new Headers(asset.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', cacheControl);
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  return new Response(html, {
    status: asset.status,
    statusText: asset.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request);
    }

    const url = new URL(request.url);
    // Permanent redirect for legacy /various URLs -> /art-objects.
    if (url.pathname === '/various' || url.pathname === '/various/') {
      return Response.redirect(`${url.origin}/art-objects${url.search}`, 301);
    }
    if (url.pathname.startsWith('/various/')) {
      const rest = url.pathname.slice('/various/'.length);
      return Response.redirect(`${url.origin}/art-objects/${rest}${url.search}`, 301);
    }
    if (url.pathname === '/sitemap.xml') {
      return handleSitemap(env);
    }

    const route = artworkRoute(url.pathname);
    if (route) {
      const cache = edgeCache();
      const pageCacheKey = new Request(`${SITE_ORIGIN}/__azart-og-page-v5` + url.pathname);
      const cached = await cache.match(pageCacheKey);
      if (cached) return cached;

      try {
        const [works, currency] = await Promise.all([
          loadPublicWorks(env),
          loadSiteCurrency(env).catch(() => DEFAULT_CURRENCY),
        ]);
        const resolved = resolveArtwork(works, route.key, route.category);
        if (!resolved) return env.ASSETS.fetch(request);

        const asset = await env.ASSETS.fetch(new URL('/', request.url));
        if (!asset.ok) return env.ASSETS.fetch(request);

        const html = renderArtworkHtml(
          await asset.text(),
          resolved.work,
          resolved.canonicalPath,
          currency,
        );
        const response = htmlResponse(
          asset,
          html,
          'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
        );
        await cache.put(pageCacheKey, response.clone());
        return response;
      } catch {
        // OG generation must never take the gallery offline.
        return env.ASSETS.fetch(request);
      }
    }

    try {
      const asset = await env.ASSETS.fetch(new URL('/', request.url));
      if (!asset.ok) return env.ASSETS.fetch(request);
      const html = renderStaticPageHtml(await asset.text(), url.pathname);
      if (!html) return env.ASSETS.fetch(request);
      return htmlResponse(asset, html, 'no-cache, must-revalidate');
    } catch {
      return env.ASSETS.fetch(request);
    }
  },
};
