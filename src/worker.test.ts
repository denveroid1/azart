import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderArtworkHtml, resolveArtwork, slugifyTitle, type OgWork } from './worker.ts';

const painting: OgWork = {
  id: 'abc-123',
  title_ru: 'Морской бриз',
  title_en: 'Sea Breeze',
  category: 'paintings',
  description_en: 'Blue and white fluid art',
  status: 'available',
  image_url: 'https://images.example.test/sea.jpg',
};

test('OG slug generation matches the application transliteration', () => {
  assert.equal(slugifyTitle('Морской бриз'), 'morskoj-briz');
  assert.equal(slugifyTitle('Sea Breeze!'), 'sea-breeze');
  assert.equal(slugifyTitle(''), '');
});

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

test('artwork HTML receives escaped per-work OG, Twitter and canonical metadata', () => {
  const html = [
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
  const result = renderArtworkHtml(
    html,
    { ...painting, title_en: 'Sea & <Breeze>', description_en: 'A "blue" painting' },
    '/paintings/sea-breeze',
  );

  assert.ok(result.includes('<title>Sea &amp; &lt;Breeze&gt; — AZart</title>'));
  assert.ok(
    result.includes('property="og:url" content="https://annazubar.com/paintings/sea-breeze"'),
  );
  assert.ok(result.includes('property="og:image" content="https://images.example.test/sea.jpg"'));
  assert.ok(result.includes('property="og:description" content="A &quot;blue&quot; painting"'));
  assert.ok(result.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(result.includes('rel="canonical" href="https://annazubar.com/paintings/sea-breeze"'));
  assert.ok(!result.includes('og:image:width'));
  assert.ok(!result.includes('og:image:height'));
});
