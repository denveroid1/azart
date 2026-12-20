// Tests for the gallery filters (13.1, extended in 13.6.2 with style/tags,
// 13.6.3 with applyAttrFilter and the ?style=... / ?tag=... mapping):
// size buckets, bilingual name search, style/tag filters, and the combined
// filter.
// The size tests read the thresholds from config.ts and check only the
// boundaries — below small, at small, at medium, above medium. That way the
// tests keep passing when the thresholds in config change: the numbers live
// in exactly one place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAttrFilter,
  attrFilterToQuery,
  readAttrFiltersFromSearch,
  readFiltersFromSearch,
  filterWorks,
  filtersToQuery,
  largestSide,
  matchesName,
  sizeBucket,
  type VocabularyLabels,
} from '@/features/gallery/galleryFilters.ts';
import { SIZE_THRESHOLDS } from '@/shared/core/config.ts';
import type { CategoryId, Work } from '@/shared/core/types.ts';

const mk = (overrides: Partial<Work> = {}): Work =>
  ({
    id: 'w1',
    category: 'paintings',
    sort_order: 0,
    title_ru: 'Ночь',
    title_en: 'Night',
    status: 'available',
    width_cm: 60,
    height_cm: 40,
    ...overrides,
  }) as Work;

test('largestSide: max of width/height/depth, null without dimensions', () => {
  assert.equal(largestSide(mk({ width_cm: 60, height_cm: 40 })), 60);
  assert.equal(largestSide(mk({ width_cm: 10, height_cm: 10, depth_cm: 90 })), 90);
  assert.equal(
    largestSide(mk({ width_cm: undefined, height_cm: undefined, depth_cm: undefined })),
    null,
  );
});

test('sizeBucket: no dimensions means no bucket', () => {
  assert.equal(
    sizeBucket(mk({ width_cm: undefined, height_cm: undefined, depth_cm: undefined })),
    null,
  );
});

test('sizeBucket: boundaries follow SIZE_THRESHOLDS for every category', () => {
  for (const [category, t] of Object.entries(SIZE_THRESHOLDS)) {
    // height_cm: 1 keeps the width the largest side in every case.
    const at = (width: number) =>
      sizeBucket(mk({ category: category as CategoryId, width_cm: width, height_cm: 1 }));
    assert.equal(at(t.small - 1), 'small');
    assert.equal(at(t.small), 'medium');
    assert.equal(at(t.medium), 'medium');
    assert.equal(at(t.medium + 1), 'large');
  }
});

test('filterWorks: work without dimensions stays in every size bucket', () => {
  const noDims = mk({
    id: 'nodims',
    width_cm: undefined,
    height_cm: undefined,
    depth_cm: undefined,
  });
  for (const size of ['small', 'medium', 'large'] as const) {
    assert.deepEqual(
      filterWorks([noDims], { status: 'all', size, query: '', style: 'all', tags: [] }).map(
        (w) => w.id,
      ),
      ['nodims'],
    );
  }
});

test('matchesName: searches both languages', () => {
  assert.equal(matchesName(mk(), 'ночь'), true);
  assert.equal(matchesName(mk(), 'night'), true);
  assert.equal(matchesName(mk(), 'день'), false);
  assert.equal(matchesName(mk(), '  '), true);
});

test('filterWorks: combines status, size and search', () => {
  // Widths are derived from the paintings thresholds, not hardcoded.
  const p = SIZE_THRESHOLDS.paintings;
  const works = [
    mk({ id: 'a', status: 'available', width_cm: p.small - 1, height_cm: 1 }),
    mk({ id: 'b', status: 'sold', width_cm: p.small - 1, height_cm: 1 }),
    mk({ id: 'c', status: 'available', width_cm: p.medium + 1, height_cm: 1, title_en: 'Sea' }),
  ];
  assert.deepEqual(
    filterWorks(works, { status: 'available', size: 'all', query: '', style: 'all', tags: [] }).map(
      (w) => w.id,
    ),
    ['a', 'c'],
  );
  assert.deepEqual(
    filterWorks(works, { status: 'all', size: 'small', query: '', style: 'all', tags: [] }).map(
      (w) => w.id,
    ),
    ['a', 'b'],
  );
  assert.deepEqual(
    filterWorks(works, { status: 'all', size: 'all', query: 'sea', style: 'all', tags: [] }).map(
      (w) => w.id,
    ),
    ['c'],
  );
});

test('filterWorks: style filter matches exact style; no style only in all', () => {
  const works = [
    mk({ id: 'a', style_key: 'abstract' }),
    mk({ id: 'b', style_key: 'fluid-art' }),
    mk({ id: 'c', style_key: null }),
  ];
  const base = { status: 'all' as const, size: 'all' as const, query: '', tags: [] as string[] };
  assert.deepEqual(
    filterWorks(works, { ...base, style: 'abstract' }).map((w) => w.id),
    ['a'],
  );
  assert.deepEqual(
    filterWorks(works, { ...base, style: 'all' }).map((w) => w.id),
    ['a', 'b', 'c'],
  );
});

test('filterWorks: tags filter requires ANY selected tag (OR)', () => {
  const works = [
    mk({ id: 'a', tag_keys: ['sea', 'flowers'] }),
    mk({ id: 'b', tag_keys: ['sea'] }),
    mk({ id: 'c', tag_keys: ['flowers'] }),
    mk({ id: 'd', tag_keys: [] }),
  ];
  const base = { status: 'all' as const, size: 'all' as const, query: '', style: 'all' };
  assert.deepEqual(
    filterWorks(works, { ...base, tags: ['sea'] }).map((w) => w.id),
    ['a', 'b'],
  );
  // OR: 'sea' + 'flowers' shows works with either, not only works with both.
  assert.deepEqual(
    filterWorks(works, { ...base, tags: ['sea', 'flowers'] }).map((w) => w.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    filterWorks(works, { ...base, tags: [] }).map((w) => w.id),
    ['a', 'b', 'c', 'd'],
  );
});

test('matchesName: searches style and tag labels in both languages', () => {
  const labels: VocabularyLabels = new Map([
    ['style:abstract', ['Абстракция', 'Abstract']],
    ['tag:sea', ['Море', 'Sea']],
  ]);
  const w = mk({ style_key: 'abstract', tag_keys: ['sea'] });
  assert.equal(matchesName(w, 'абстракция', labels), true);
  assert.equal(matchesName(w, 'abstract', labels), true);
  assert.equal(matchesName(w, 'море', labels), true);
  assert.equal(matchesName(w, 'sea', labels), true);
  assert.equal(matchesName(w, 'горы', labels), false);
  // Without labels the keys themselves are not searchable.
  assert.equal(matchesName(w, 'abstract'), false);
  assert.equal(matchesName(w, 'sea'), false);
});

test('applyAttrFilter: a style chip keeps only that style, resets the rest', () => {
  assert.deepEqual(applyAttrFilter({ kind: 'style', key: 'landscape' }), {
    status: 'all',
    size: 'all',
    query: '',
    style: 'landscape',
    tags: [],
  });
});

test('applyAttrFilter: a tag chip keeps only that tag, resets the rest', () => {
  assert.deepEqual(applyAttrFilter({ kind: 'tag', key: 'sea' }), {
    status: 'all',
    size: 'all',
    query: '',
    style: 'all',
    tags: ['sea'],
  });
});

test('attrFilterToQuery: a style request becomes ?style=...', () => {
  assert.equal(attrFilterToQuery({ kind: 'style', key: 'fluid-art' }), '?style=fluid-art');
});

test('attrFilterToQuery: a tag request becomes ?tag=...', () => {
  assert.equal(attrFilterToQuery({ kind: 'tag', key: 'sea' }), '?tag=sea');
});

test('readAttrFiltersFromSearch: style and repeated tags round-trip', () => {
  assert.deepEqual(readAttrFiltersFromSearch('?style=fluid-art&tag=sea&tag=tree'), {
    style: 'fluid-art',
    tags: ['sea', 'tree'],
  });
  assert.deepEqual(readAttrFiltersFromSearch(''), { style: 'all', tags: [] });
});

test('filtersToQuery: only non-default filters and trimmed search go into the query', () => {
  assert.equal(
    filtersToQuery({ status: 'all', size: 'all', style: 'all', tags: [], query: '   ' }),
    '',
  );
  assert.equal(
    filtersToQuery({
      status: 'sold',
      size: 'large',
      style: 'fluid-art',
      tags: ['sea', 'tree'],
      query: '  sunset  ',
    }),
    '?status=sold&size=large&style=fluid-art&tag=sea&tag=tree&q=sunset',
  );
});

test('readFiltersFromSearch: full filter state and search query round-trip, unknown values fall back to all', () => {
  assert.deepEqual(
    readFiltersFromSearch('?status=sold&size=large&style=fluid-art&tag=sea&q=sunset'),
    {
      status: 'sold',
      size: 'large',
      style: 'fluid-art',
      tags: ['sea'],
      query: 'sunset',
    },
  );
  assert.deepEqual(readFiltersFromSearch('?status=soon&size=huge'), {
    status: 'all',
    size: 'all',
    style: 'all',
    tags: [],
    query: '',
  });
});
