import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSitemapXml,
  renderArtworkHtml,
  renderStaticPageHtml,
  resolveArtwork,
  type OgWork,
} from './worker.ts';
import { buildArtworkJsonLd, buildPriceOffer } from './workerSeo.ts';

const painting: OgWork = {
  id: 'abc-123',
  title_ru: 'Морской бриз',
  title_en: 'Sea Breeze',
  category: 'paintings',
  description_en: 'Blue and white fluid art',
  price: 240,
  status: 'available',
  image_url: 'https://images.example.test/sea.jpg',
  width_cm: 60,
  height_cm: 80,
  depth_cm: 2,
  created_at: '2026-11-10T12:00:00.000Z',
};

const BASE_HTML = [
  '<!doctype html><html><head>',
  '<title>AZart</title>',
  '<meta name="description" content="Generic" />',
  '<meta property="og:type" content="website" />',
  '<meta property="og:url" content="https://old.example/" />',
  '<meta property="og:image" content="https://old.example/og.jpg" />',
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  '<meta property="og:title" content="Generic" />',
  '<meta property="og:description" content="Generic" />',
  '<meta name="twitter:card" content="summary_large_image" />',
  '<meta name="twitter:title" content="Generic" />',
  '<meta name="twitter:description" content="Generic" />',
  '<meta name="twitter:image" content="https://old.example/og.jpg" />',
  '</head><body></body></html>',
].join('\n');

test('artwork lookup supports ID, English slug, Russian slug and canonical category', () => {
  const works = [painting];
  assert.equal(
    resolveArtwork(works, 'abc-123', 'paintings')?.canonicalPath,
    '/paintings/sea-breeze',
  );
  assert.equal(resolveArtwork(works, 'sea-breeze', 'paintings')?.work, painting);
  assert.equal(resolveArtwork(works, 'morskoj-briz', 'paintings')?.work, painting);
  assert.equal(resolveArtwork(works, 'abc-123', 'stones')?.canonicalPath, '/paintings/sea-breeze');
});

test('hidden works are not exposed and duplicate slugs use IDs as canonical keys', () => {
  const hidden = { ...painting, id: 'hidden', status: 'hidden' };
  assert.equal(resolveArtwork([hidden], 'hidden', 'paintings'), null);

  const duplicate: OgWork = { ...painting, id: 'other', title_ru: 'Другой', status: 'sold' };
  assert.equal(
    resolveArtwork([painting, duplicate], 'sea-breeze', 'paintings')?.canonicalPath,
    '/paintings/abc-123',
  );
  assert.equal(
    resolveArtwork([painting, duplicate], 'other', 'paintings')?.canonicalPath,
    '/paintings/other',
  );
});

test('artwork HTML receives escaped per-work OG, Twitter, canonical, and VisualArtwork JSON-LD', () => {
  const result = renderArtworkHtml(
    BASE_HTML,
    {
      ...painting,
      title_en: 'Sea & <Breeze>',
      description_en: 'A "blue" </script><script>alert(1)</script> painting',
    },
    '/paintings/sea-breeze',
    'EUR',
  );

  assert.ok(result.includes('<title>Sea &amp; &lt;Breeze&gt; — AZart</title>'));
  assert.ok(
    result.includes('property="og:url" content="https://annazubar.com/paintings/sea-breeze"'),
  );
  assert.ok(result.includes('property="og:image" content="https://images.example.test/sea.jpg"'));
  assert.ok(result.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(result.includes('rel="canonical" href="https://annazubar.com/paintings/sea-breeze"'));
  assert.ok(!result.includes('og:image:width'));
  assert.ok(!result.includes('og:image:height'));

  const jsonLdMatch = result.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch, 'expected JSON-LD script block');
  assert.equal(jsonLdMatch[1].includes('</script>'), false);

  const parsed = JSON.parse(jsonLdMatch[1]) as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.equal(parsed['@graph'][0]['@type'], 'VisualArtwork');

  const withThumb = renderArtworkHtml(
    BASE_HTML,
    { ...painting, thumb_url: 'https://images.example.test/sea-thumb.jpg' },
    '/paintings/sea-breeze',
    'USD',
  );
  assert.ok(
    withThumb.includes('property="og:image" content="https://images.example.test/sea-thumb.jpg"'),
  );
  assert.ok(
    withThumb.includes('name="twitter:image" content="https://images.example.test/sea-thumb.jpg"'),
  );
  assert.ok(withThumb.includes('"image":"https://images.example.test/sea.jpg"'));
  assert.equal(parsed['@graph'][0].artform, 'Painting');
  assert.deepEqual(parsed['@graph'][0].offers, {
    '@type': 'Offer',
    url: 'https://annazubar.com/paintings/sea-breeze',
    availability: 'https://schema.org/InStock',
    price: '240',
    priceCurrency: 'EUR',
  });
  assert.equal(parsed['@graph'][1]['@type'], 'BreadcrumbList');
});

test('VisualArtwork JSON-LD handles sold status, dimensions and unparseable price safely', () => {
  const soldStone: OgWork = {
    id: 'stone-1',
    title_ru: 'Камень',
    title_en: 'Amber Stone',
    category: 'stones',
    status: 'sold',
    price: null,
    width_cm: 12,
    height_cm: 9,
    depth_cm: null,
  };
  const ld = buildArtworkJsonLd(soldStone, '/stones/amber-stone') as {
    '@graph': Array<Record<string, unknown>>;
  };
  const art = ld['@graph'][0];
  assert.equal(art.artform, 'Painted Stone');
  assert.deepEqual(art.width, {
    '@type': 'QuantitativeValue',
    value: 12,
    unitCode: 'CMT',
    unitText: 'cm',
  });
  assert.equal(art.depth, undefined);
  assert.deepEqual(art.offers, {
    '@type': 'Offer',
    url: 'https://annazubar.com/stones/amber-stone',
    availability: 'https://schema.org/SoldOut',
  });
});

test('buildPriceOffer validates positive integer prices with site currency', () => {
  assert.deepEqual(buildPriceOffer(250, 'EUR'), { price: '250', priceCurrency: 'EUR' });
  assert.deepEqual(buildPriceOffer(1200, 'USD'), { price: '1200', priceCurrency: 'USD' });
  assert.deepEqual(buildPriceOffer(900, 'ILS'), { price: '900', priceCurrency: 'ILS' });
  assert.deepEqual(buildPriceOffer(400), { price: '400', priceCurrency: 'USD' });
  assert.equal(buildPriceOffer(0, 'USD'), null);
  assert.equal(buildPriceOffer(-10, 'EUR'), null);
  assert.equal(buildPriceOffer(12.5, 'USD'), null);
  assert.equal(buildPriceOffer(null, 'USD'), null);
});

test('renderStaticPageHtml customizes canonical, metadata, and Schema.org per public route', () => {
  const home = renderStaticPageHtml(BASE_HTML, '/');
  assert.ok(home);
  assert.ok(home.includes('rel="canonical" href="https://annazubar.com/"'));
  assert.ok(home.includes('"@type":"ArtGallery"'));
  assert.ok(home.includes('property="og:site_name" content="AZart"'));
  assert.ok(home.includes('property="og:image:alt" content="AZart — Anna Zubar Gallery"'));
  assert.ok(home.includes('name="twitter:image:alt" content="AZart — Anna Zubar Gallery"'));

  const paintings = renderStaticPageHtml(BASE_HTML, '/paintings/');
  assert.ok(paintings);
  assert.ok(paintings.includes('<title>Paintings — AZart</title>'));
  assert.ok(paintings.includes('rel="canonical" href="https://annazubar.com/paintings"'));
  assert.ok(paintings.includes('"@type":"CollectionPage"'));
  const artObjects = renderStaticPageHtml(BASE_HTML, '/art-objects/');
  assert.ok(artObjects);
  assert.ok(artObjects.includes('rel="canonical" href="https://annazubar.com/art-objects"'));

  const about = renderStaticPageHtml(BASE_HTML, '/about');
  assert.ok(about);
  assert.ok(about.includes('property="og:image" content="https://annazubar.com/about-anna.jpg"'));
  assert.ok(about.includes('property="og:image:alt" content="Anna Zubar — artist portrait"'));
  assert.ok(about.includes('"@type":"ProfilePage"'));

  const privacy = renderStaticPageHtml(BASE_HTML, '/privacy');
  assert.ok(privacy);
  assert.ok(privacy.includes('<title>Privacy Policy — AZart</title>'));
  assert.ok(privacy.includes('rel="canonical" href="https://annazubar.com/privacy"'));
  assert.ok(privacy.includes('"@type":"WebPage"'));

  assert.equal(renderStaticPageHtml(BASE_HTML, '/admin'), null);
});

test('buildSitemapXml outputs static pages, visible works with resolved slugs, and escaped image tags', () => {
  const hidden: OgWork = {
    ...painting,
    id: 'hidden-1',
    title_en: 'Hidden Piece',
    status: 'hidden',
  };
  const duplicateA: OgWork = {
    ...painting,
    id: 'dup-1',
    title_en: 'Ocean & Sky',
    status: 'available',
    image_url: 'https://images.example.test/a.jpg?w=1600&q=90',
  };
  const duplicateB: OgWork = {
    ...painting,
    id: 'dup-2',
    title_en: 'Ocean & Sky',
    status: 'sold',
    image_url: null,
  };

  const xml = buildSitemapXml([hidden, duplicateA, duplicateB]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/</loc>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/paintings</loc>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/art-objects</loc>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/privacy</loc>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/paintings/dup-1</loc>'));
  assert.ok(xml.includes('<loc>https://annazubar.com/paintings/dup-2</loc>'));
  assert.equal(xml.includes('Hidden Piece'), false);
  assert.ok(
    xml.includes(
      '<image:loc>https://images.example.test/a.jpg?w=1600&amp;q=90</image:loc><image:title>Ocean &amp; Sky</image:title>',
    ),
  );
  assert.ok(xml.includes('<lastmod>2026-11-10</lastmod>'));
});

test("renderArtworkHtml preserves literal replacement sequences ($&, $', $`, $$)", () => {
  const tricky: OgWork = {
    id: 'dollar-1',
    title_ru: 'Цена $$100 $& тест',
    title_en: "Costs $& and $' plus $` and $$",
    category: 'paintings',
    description_en: "Check $& $' $` $$ carefully",
    status: 'available',
    image_url: 'https://example.com/dollar.jpg',
  };
  const baseHtml =
    '<!doctype html><html><head><title>Base</title>' +
    '<meta name="description" content="Old" />' +
    '<meta property="og:description" content="Old OG" />' +
    '</head><body></body></html>';
  const html = renderArtworkHtml(baseHtml, tricky, 'paintings/dollar-1');
  assert.ok(html.includes('<title>Costs $&amp; and $&#39; plus $` and $$ — AZart</title>'));
  assert.ok(html.includes('content="Check $&amp; $&#39; $` $$ carefully"'));
  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch);
  const parsed = JSON.parse(jsonLdMatch[1]) as { '@graph': Array<{ name?: string }> };
  assert.equal(parsed['@graph'][0].name, "Costs $& and $' plus $` and $$");
});
