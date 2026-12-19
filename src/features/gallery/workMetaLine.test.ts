import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WorkAttribute } from '@/shared/core/types.ts';
import { formatWorkMetaLine } from '@/features/gallery/workMetaLine.ts';

const entries: WorkAttribute[] = [
  {
    id: '1',
    kind: 'style',
    key: 'fluid-art',
    label_ru: 'Флюид-арт',
    label_en: 'Fluid art',
    sort_order: 10,
    is_active: true,
  },
  {
    id: '2',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  },
  {
    id: '3',
    kind: 'tag',
    key: 'sea',
    label_ru: 'Море',
    label_en: 'Sea',
    sort_order: 20,
    is_active: true,
  },
];

test('formatWorkMetaLine joins style, tags and dimensions in order', () => {
  assert.equal(
    formatWorkMetaLine(
      {
        style_key: 'fluid-art',
        tag_keys: ['flowers', 'sea'],
        width_cm: 60,
        height_cm: 40,
        depth_cm: 2,
      },
      entries,
      'ru',
      'см',
    ),
    'Флюид-арт · Цветы, Море · ↔ 60 ↕ 40 ↗ 2 см',
  );
  assert.equal(
    formatWorkMetaLine(
      {
        style_key: 'fluid-art',
        tag_keys: ['flowers'],
        width_cm: 60,
        height_cm: 40,
        depth_cm: null,
      },
      entries,
      'en',
      'cm',
    ),
    'Fluid art · Flowers · ↔ 60 ↕ 40 cm',
  );
});

test('formatWorkMetaLine omits missing fields and skips unknown vocabulary keys', () => {
  assert.equal(
    formatWorkMetaLine(
      {
        style_key: 'unknown-style',
        tag_keys: ['missing-tag'],
        width_cm: 30,
        height_cm: 30,
        depth_cm: null,
      },
      entries,
      'en',
      'cm',
    ),
    '↔ 30 ↕ 30 cm',
  );
  assert.equal(
    formatWorkMetaLine(
      { style_key: null, tag_keys: [], width_cm: null, height_cm: null, depth_cm: null },
      entries,
      'ru',
      'см',
    ),
    '',
  );
});
