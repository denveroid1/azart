// Pure SEO, Open Graph, Schema.org JSON-LD, and XML sitemap builders shared by the Cloudflare Worker
// and unit tests. Dependency-free except for shared/lib/slug.ts so URLs match the SPA router.
import { slugifyTitle } from '@/shared/lib/slug.ts';

export interface OgWork {
  id: string;
  title_ru: string;
  title_en?: string | null;
  category: 'paintings' | 'stones' | 'various';
  description_ru?: string | null;
  description_en?: string | null;
  price?: string | null;
  status: string;
  image_url?: string | null;
  thumb_url?: string | null;
  width_cm?: number | null;
  height_cm?: number | null;
  depth_cm?: number | null;
  created_at?: string | null;
}

export const SITE_ORIGIN = 'https://annazubar.com';
const ARTIST_URL = `${SITE_ORIGIN}/about`;
const HOME_TITLE = 'AZart - Art works - Acrylic · Fluid art · Stones · DIY';

interface StaticPageSeo {
  canonicalPath: string;
  title: string;
  description: string;
  ogType: 'website' | 'profile';
  image: string;
  jsonLd: Record<string, unknown>;
}

const STATIC_PAGES: Record<string, StaticPageSeo> = {
  '/': {
    canonicalPath: '/',
    title: HOME_TITLE,
    description:
      'Anna Zubar — fluid art and acrylic: paintings, stones, original works. Gallery and custom orders.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ArtGallery',
          '@id': `${SITE_ORIGIN}/#gallery`,
          name: 'AZart — Anna Zubar Gallery',
          url: `${SITE_ORIGIN}/`,
          image: `${SITE_ORIGIN}/og.jpg`,
          description:
            'Original fluid art and acrylic paintings, hand-painted stones, and decorative works by Anna Zubar.',
          founder: { '@id': `${SITE_ORIGIN}/#artist` },
        },
        {
          '@type': 'Person',
          '@id': `${SITE_ORIGIN}/#artist`,
          name: 'Anna Zubar',
          url: ARTIST_URL,
          image: `${SITE_ORIGIN}/about-anna.jpg`,
          jobTitle: 'Artist',
        },
      ],
    },
  },
  '/catalog': {
    canonicalPath: '/catalog',
    title: 'Catalog — AZart',
    description:
      'Browse all original acrylic paintings, fluid art, painted stones, and decorative works by Anna Zubar.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: collectionPageJsonLd(
      '/catalog',
      'Catalog — AZart',
      'Complete gallery of original fluid art and acrylic paintings, painted stones, and decorative pieces by Anna Zubar.',
      'Catalog',
    ),
  },
  '/paintings': {
    canonicalPath: '/paintings',
    title: 'Paintings — AZart',
    description:
      'Original acrylic and fluid art paintings on canvas by Anna Zubar. Available works and custom commissions.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: collectionPageJsonLd(
      '/paintings',
      'Paintings — AZart',
      'Original acrylic and fluid art paintings on canvas by Anna Zubar.',
      'Paintings',
    ),
  },
  '/stones': {
    canonicalPath: '/stones',
    title: 'Painted Stones — AZart',
    description:
      'Hand-painted natural stones with acrylic and protective finish by Anna Zubar. Unique interior accents and gifts.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: collectionPageJsonLd(
      '/stones',
      'Painted Stones — AZart',
      'Hand-painted natural stones with acrylic by Anna Zubar.',
      'Painted Stones',
    ),
  },
  '/various': {
    canonicalPath: '/various',
    title: 'Decorative Works — AZart',
    description: 'Hand-painted vases, bottles, and decorative fluid art objects by Anna Zubar.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: collectionPageJsonLd(
      '/various',
      'Decorative Works — AZart',
      'Hand-painted decorative objects, vases, and fluid art accents by Anna Zubar.',
      'Decorative Works',
    ),
  },
  '/about': {
    canonicalPath: '/about',
    title: 'About Anna Zubar — AZart',
    description:
      'Learn about artist Anna Zubar, her acrylic and fluid art technique, materials, and studio story.',
    ogType: 'profile',
    image: `${SITE_ORIGIN}/about-anna.jpg`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ProfilePage',
          url: ARTIST_URL,
          name: 'About Anna Zubar — AZart',
          mainEntity: {
            '@type': 'Person',
            '@id': `${SITE_ORIGIN}/#artist`,
            name: 'Anna Zubar',
            url: ARTIST_URL,
            image: `${SITE_ORIGIN}/about-anna.jpg`,
            jobTitle: 'Artist',
            description:
              'Contemporary artist working with acrylic fluid art on canvas, natural stones, and decorative objects.',
          },
        },
        breadcrumbListJsonLd([
          { name: 'AZart', url: `${SITE_ORIGIN}/` },
          { name: 'About', url: ARTIST_URL },
        ]),
      ],
    },
  },
  '/order': {
    canonicalPath: '/order',
    title: 'Commission & Order — AZart',
    description:
      'Inquire about an available artwork or request a custom fluid art painting or painted stone by Anna Zubar.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ContactPage',
          url: `${SITE_ORIGIN}/order`,
          name: 'Commission & Order — AZart',
          description: 'Request an available artwork or custom commission from artist Anna Zubar.',
        },
        breadcrumbListJsonLd([
          { name: 'AZart', url: `${SITE_ORIGIN}/` },
          { name: 'Order', url: `${SITE_ORIGIN}/order` },
        ]),
      ],
    },
  },
  '/privacy': {
    canonicalPath: '/privacy',
    title: 'Privacy Policy — AZart',
    description:
      'Privacy notice for AZart (annazubar.com): how order inquiries, email confirmations, and browser preferences are handled.',
    ogType: 'website',
    image: `${SITE_ORIGIN}/og.jpg`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebPage',
          url: `${SITE_ORIGIN}/privacy`,
          name: 'Privacy Policy — AZart',
          description:
            'Privacy notice for AZart (annazubar.com): inquiry data handling, third-party processors, and deletion requests.',
        },
        breadcrumbListJsonLd([
          { name: 'AZart', url: `${SITE_ORIGIN}/` },
          { name: 'Privacy Policy', url: `${SITE_ORIGIN}/privacy` },
        ]),
      ],
    },
  },
};

const CATEGORY_LABELS: Record<OgWork['category'], { label: string; artform: string }> = {
  paintings: { label: 'Paintings', artform: 'Painting' },
  stones: { label: 'Painted Stones', artform: 'Painted Stone' },
  various: { label: 'Decorative Works', artform: 'Decorative Art' },
};

function breadcrumbListJsonLd(
  items: Array<{ name: string; url: string }>,
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function collectionPageJsonLd(
  path: string,
  name: string,
  description: string,
  crumbLabel: string,
): Record<string, unknown> {
  const url = `${SITE_ORIGIN}${path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        url,
        name,
        description,
        isPartOf: { '@id': `${SITE_ORIGIN}/#gallery` },
      },
      breadcrumbListJsonLd([
        { name: 'AZart', url: `${SITE_ORIGIN}/` },
        { name: crumbLabel, url },
      ]),
    ],
  };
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

export function resolveAllArtworkPaths(
  works: OgWork[],
): Array<{ work: OgWork; canonicalPath: string }> {
  const visible = works.filter((work) => work.status !== 'hidden');
  const slugCounts = new Map<string, number>();
  for (const work of visible) {
    const key = `${work.category}:${workSlug(work)}`;
    slugCounts.set(key, (slugCounts.get(key) ?? 0) + 1);
  }
  return visible.map((work) => {
    const slug = workSlug(work);
    const hasCollision = (slugCounts.get(`${work.category}:${slug}`) ?? 0) > 1;
    const canonicalKey = hasCollision ? String(work.id) : slug;
    return { work, canonicalPath: `/${work.category}/${canonicalKey}` };
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}

// Escape characters that could prematurely terminate <script type="application/ld+json">.
function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function safeImageUrl(value?: string | null): string {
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

function safeDirectImageUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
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

function setTitleAndCanonical(html: string, title: string, canonicalUrl: string): string {
  let result = html.replace(
    new RegExp('<title>[\\s\\S]*?</title>', 'i'),
    '<title>' + escapeHtml(title) + '</title>',
  );
  result = result.replace(new RegExp('<link\\s+rel="canonical"[^>]*>\\s*', 'gi'), '');
  return result.replace(
    /<\/head>/i,
    '  <link rel="canonical" href="' + escapeHtml(canonicalUrl) + '" />\n</head>',
  );
}

function setJsonLd(html: string, jsonLd: Record<string, unknown>): string {
  const withoutExisting = html.replace(
    /<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/gi,
    '',
  );
  const tag = '<script type="application/ld+json">' + serializeJsonLd(jsonLd) + '</script>';
  return withoutExisting.replace(/<\/head>/i, '  ' + tag + '\n</head>');
}

export function parsePriceOffer(
  raw?: string | null,
): { price: string; priceCurrency: string } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let currency: string | null = null;
  if (/€|\beur\b/i.test(trimmed)) currency = 'EUR';
  else if (/\$|\busd\b/i.test(trimmed)) currency = 'USD';
  else if (/₽|\brub\b|руб/i.test(trimmed)) currency = 'RUB';
  else if (/£|\bgbp\b/i.test(trimmed)) currency = 'GBP';
  else if (/₴|\buah\b|грн/i.test(trimmed)) currency = 'UAH';
  if (!currency) return null;

  const numMatch = trimmed.match(/(\d+(?:[\s.,]\d{3})*(?:[.,]\d{1,2})?|\d+)/);
  if (!numMatch) return null;
  const rawNum = numMatch[1].replace(/\s+/g, '');
  let normalized: string;
  if (/^\d{1,3}(,\d{3})+$/.test(rawNum)) {
    normalized = rawNum.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(rawNum)) {
    normalized = rawNum.replace(/\./g, '');
  } else {
    normalized = rawNum.replace(/,/g, '.');
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  return { price: String(value), priceCurrency: currency };
}

function dimensionValue(cm?: number | null): Record<string, unknown> | undefined {
  if (typeof cm !== 'number' || !Number.isFinite(cm) || cm <= 0) return undefined;
  return {
    '@type': 'QuantitativeValue',
    value: cm,
    unitCode: 'CMT',
    unitText: 'cm',
  };
}

export function buildArtworkJsonLd(work: OgWork, canonicalPath: string): Record<string, unknown> {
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
  const catMeta = CATEGORY_LABELS[work.category] ?? CATEGORY_LABELS.paintings;
  const width = dimensionValue(work.width_cm);
  const height = dimensionValue(work.height_cm);
  const depth = dimensionValue(work.depth_cm);
  const priceOffer = parsePriceOffer(work.price);

  const artwork: Record<string, unknown> = {
    '@type': 'VisualArtwork',
    '@id': `${canonicalUrl}#artwork`,
    url: canonicalUrl,
    name: title,
    description,
    image: imageUrl,
    artform: catMeta.artform,
    artMedium: 'Acrylic',
    creator: {
      '@type': 'Person',
      name: 'Anna Zubar',
      url: ARTIST_URL,
    },
  };
  if (width) artwork.width = width;
  if (height) artwork.height = height;
  if (depth) artwork.depth = depth;

  if (work.status === 'available' || work.status === 'sold') {
    const offer: Record<string, unknown> = {
      '@type': 'Offer',
      url: canonicalUrl,
      availability:
        work.status === 'available' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
    };
    if (priceOffer) {
      offer.price = priceOffer.price;
      offer.priceCurrency = priceOffer.priceCurrency;
    }
    artwork.offers = offer;
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      artwork,
      breadcrumbListJsonLd([
        { name: 'AZart', url: `${SITE_ORIGIN}/` },
        { name: catMeta.label, url: `${SITE_ORIGIN}/${work.category}` },
        { name: title, url: canonicalUrl },
      ]),
    ],
  };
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

  let result = setTitleAndCanonical(html, `${title} — AZart`, canonicalUrl);
  result = setMeta(result, 'name', 'description', description);
  result = setMeta(result, 'property', 'og:type', 'article');
  result = setMeta(result, 'property', 'og:url', canonicalUrl);
  result = setMeta(result, 'property', 'og:title', `${title} — AZart`);
  result = setMeta(result, 'property', 'og:description', description);
  result = setMeta(result, 'property', 'og:image', imageUrl);
  result = setMeta(result, 'property', 'og:image:alt', title);
  result = removeMeta(result, 'og:image:width');
  result = removeMeta(result, 'og:image:height');
  result = setMeta(result, 'name', 'twitter:card', 'summary_large_image');
  result = setMeta(result, 'name', 'twitter:title', `${title} — AZart`);
  result = setMeta(result, 'name', 'twitter:description', description);
  result = setMeta(result, 'name', 'twitter:image', imageUrl);
  result = setMeta(result, 'name', 'twitter:image:alt', title);
  return setJsonLd(result, buildArtworkJsonLd(work, canonicalPath));
}

export function renderStaticPageHtml(html: string, pathname: string): string | null {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  const meta = STATIC_PAGES[clean];
  if (!meta) return null;
  const canonicalUrl = SITE_ORIGIN + meta.canonicalPath;
  let result = setTitleAndCanonical(html, meta.title, canonicalUrl);
  result = setMeta(result, 'name', 'description', meta.description);
  result = setMeta(result, 'property', 'og:type', meta.ogType);
  result = setMeta(result, 'property', 'og:url', canonicalUrl);
  result = setMeta(result, 'property', 'og:title', meta.title);
  result = setMeta(result, 'property', 'og:description', meta.description);
  result = setMeta(result, 'property', 'og:image', meta.image);
  result = setMeta(result, 'name', 'twitter:card', 'summary_large_image');
  result = setMeta(result, 'name', 'twitter:title', meta.title);
  result = setMeta(result, 'name', 'twitter:description', meta.description);
  result = setMeta(result, 'name', 'twitter:image', meta.image);
  if (meta.image !== `${SITE_ORIGIN}/og.jpg`) {
    result = removeMeta(result, 'og:image:width');
    result = removeMeta(result, 'og:image:height');
  }
  return setJsonLd(result, meta.jsonLd);
}

function formatSitemapDate(raw?: string | null): string | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

const STATIC_SITEMAP_ENTRIES: Array<{ path: string; changefreq: string; priority: string }> = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/catalog', changefreq: 'weekly', priority: '0.9' },
  { path: '/paintings', changefreq: 'weekly', priority: '0.9' },
  { path: '/stones', changefreq: 'weekly', priority: '0.9' },
  { path: '/various', changefreq: 'weekly', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.7' },
  { path: '/order', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.4' },
];

export function buildSitemapXml(works: OgWork[]): string {
  const urls: string[] = [];

  for (const entry of STATIC_SITEMAP_ENTRIES) {
    urls.push(
      [
        '  <url>',
        `    <loc>${escapeXml(SITE_ORIGIN + entry.path)}</loc>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        '  </url>',
      ].join('\n'),
    );
  }

  for (const { work, canonicalPath } of resolveAllArtworkPaths(works)) {
    const loc = escapeXml(SITE_ORIGIN + canonicalPath);
    const lastmod = formatSitemapDate(work.created_at);
    const priority = work.status === 'available' ? '0.8' : '0.6';
    const image = safeDirectImageUrl(work.image_url || work.thumb_url);
    const title = (work.title_en || work.title_ru || 'Original artwork').trim();

    const lines = ['  <url>', `    <loc>${loc}</loc>`];
    if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
    lines.push(`    <changefreq>monthly</changefreq>`);
    lines.push(`    <priority>${priority}</priority>`);
    if (image) {
      lines.push(
        `    <image:image><image:loc>${escapeXml(image)}</image:loc><image:title>${escapeXml(title)}</image:title></image:image>`,
      );
    }
    lines.push('  </url>');
    urls.push(lines.join('\n'));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
