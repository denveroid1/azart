import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T } from '@/shared/i18n/i18n.ts';
import { pageTitle } from '@/shared/routing/pageTitle.ts';
import type { Work } from '@/shared/core/types.ts';

const work = (o: Partial<Work>): Work => ({ id: 1, title_ru: '', title_en: '', ...o }) as Work;

test('pageTitle: home uses the full site title in each language', () => {
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'home' }), T.en.siteTitle);
  assert.equal(pageTitle({ t: T.ru, lang: 'ru', page: 'home' }), T.ru.siteTitle);
});

test('pageTitle: the English home title matches the static <title> in index.html', () => {
  assert.equal(T.en.siteTitle, 'AZart - Art works - Acrylic · Fluid art · Stones · DIY');
});

test('pageTitle: category, about and order pages are localised', () => {
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'paintings' }), 'Paintings — AZart');
  assert.equal(pageTitle({ t: T.ru, lang: 'ru', page: 'paintings' }), 'Картины — AZart');
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'about' }), `${T.en.about} — AZart`);
  assert.equal(pageTitle({ t: T.ru, lang: 'ru', page: 'order' }), `${T.ru.order} — AZart`);
});

test('pageTitle: catalog and privacy pages are localized', () => {
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'catalog' }), 'All works — AZart');
  assert.equal(pageTitle({ t: T.ru, lang: 'ru', page: 'catalog' }), 'Все работы — AZart');
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'privacy' }), `${T.en.privacyTitle} — AZart`);
  assert.equal(pageTitle({ t: T.ru, lang: 'ru', page: 'privacy' }), `${T.ru.privacyTitle} — AZart`);
});

test('pageTitle: an open work is shown in its own language', () => {
  const w = work({ title_ru: 'Весенний букет', title_en: 'Spring Bouquet' });
  assert.equal(
    pageTitle({ t: T.en, lang: 'en', page: 'paintings', work: w }),
    'Spring Bouquet — AZart',
  );
  assert.equal(
    pageTitle({ t: T.ru, lang: 'ru', page: 'paintings', work: w }),
    'Весенний букет — AZart',
  );
});

test('pageTitle: a work without an English title falls back to the Russian one', () => {
  const w = work({ title_ru: 'Весенний букет', title_en: '' });
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'home', work: w }), 'Весенний букет — AZart');
});

test('pageTitle: an untitled work falls back to the page title', () => {
  const w = work({ title_ru: '  ', title_en: '' });
  assert.equal(
    pageTitle({ t: T.en, lang: 'en', page: 'stones', work: w }),
    'Painted Stones — AZart',
  );
  assert.equal(pageTitle({ t: T.en, lang: 'en', page: 'home', work: null }), T.en.siteTitle);
});
