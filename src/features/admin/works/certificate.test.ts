import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Work } from '@/shared/core/types.ts';
import {
  buildCertificateData,
  canonicalWorkUrl,
  defaultCertYear,
  formatCertDate,
  formatCertDims,
  shortCertId,
  todayIsoDate,
} from '@/features/admin/works/certificate.ts';

const baseWork: Work = {
  id: 'a1b2c3d4-9999-4444-8888-000000000000',
  title_ru: 'Тихий берег',
  title_en: 'Quiet Shore',
  category: 'paintings',
  status: 'sold',
  width_cm: 60,
  height_cm: 40,
  depth_cm: 2,
  image_url: 'https://example.com/work.webp',
  created_at: '2025-07-12T10:00:00Z',
};

test('certificate: formatCertDims handles 2D, 3D, decimals, and missing values', () => {
  assert.equal(
    formatCertDims({ width_cm: 60, height_cm: 40, depth_cm: 2 }, 'cm'),
    '60 × 40 × 2 cm',
  );
  assert.equal(formatCertDims({ width_cm: 60, height_cm: 40, depth_cm: null }, 'см'), '60 × 40 см');
  assert.equal(
    formatCertDims({ width_cm: 30.25, height_cm: 20.0, depth_cm: 0 }, 'cm'),
    '30.3 × 20 cm',
  );
  assert.equal(formatCertDims({}, 'cm'), '');
});

test('certificate: defaultCertYear extracts valid year or falls back', () => {
  assert.equal(defaultCertYear({ created_at: '2025-07-12T10:00:00Z' }, 2026), '2025');
  assert.equal(defaultCertYear({ created_at: undefined }, 2026), '2026');
  assert.equal(defaultCertYear({ created_at: '1899-01-01T00:00:00Z' }, 2026), '2026');
});

test('certificate: shortCertId strips punctuation and prefixes AZ-', () => {
  assert.equal(shortCertId('a1b2c3d4-9999'), 'AZ-A1B2C3D4');
  assert.equal(shortCertId('42'), 'AZ-42');
});

test('certificate: todayIsoDate pads month and day', () => {
  assert.equal(todayIsoDate(new Date(2026, 0, 5)), '2026-01-05');
});

test('certificate: formatCertDate localizes valid ISO date and preserves raw fallback', () => {
  const en = formatCertDate('2026-12-26', 'en');
  assert.match(en, /2026/);
  assert.match(en, /26/);
  const ru = formatCertDate('2026-12-26', 'ru');
  assert.match(ru, /2026/);
  assert.match(ru, /26/);
  assert.equal(formatCertDate('not-a-date', 'en'), 'not-a-date');
});

test('certificate: canonicalWorkUrl and buildCertificateData combine fields cleanly', () => {
  const url = canonicalWorkUrl(baseWork, [baseWork]);
  assert.equal(url, 'https://annazubar.com/paintings/quiet-shore');

  const enData = buildCertificateData({
    work: baseWork,
    allWorks: [baseWork],
    certLang: 'en',
    unitLabel: 'cm',
    collector: '  Elena  ',
    medium: 'Acrylic on canvas',
    year: '2025',
    issueDate: '2026-12-26',
  });
  assert.equal(enData.titlePrimary, 'Quiet Shore');
  assert.equal(enData.titleSecondary, 'Тихий берег');
  assert.equal(enData.collectorText, 'Elena');
  assert.equal(enData.mediumText, 'Acrylic on canvas');
  assert.equal(enData.idCode, 'AZ-A1B2C3D4');
  assert.equal(enData.dimsText, '60 × 40 × 2 cm');

  const ruData = buildCertificateData({
    work: { ...baseWork, title_en: '' },
    allWorks: [baseWork],
    certLang: 'ru',
    unitLabel: 'см',
    collector: '',
    medium: '',
    year: '2025',
    issueDate: '2026-12-26',
  });
  assert.equal(ruData.titlePrimary, 'Тихий берег');
  assert.equal(ruData.titleSecondary, '');
});
