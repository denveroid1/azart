import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionParts, formatDimsText, formatDimValue } from '@/features/gallery/dims.ts';

test('dimensionParts: all three dimensions, W x H x D order', () => {
  assert.deepEqual(dimensionParts({ width_cm: 60, height_cm: 40, depth_cm: 4 }), [
    { key: 'width', glyph: '\u2194', value: 60 },
    { key: 'height', glyph: '\u2195', value: 40 },
    { key: 'depth', glyph: '\u2197', value: 4 },
  ]);
});
test('dimensionParts: without depth, width and height only', () => {
  assert.deepEqual(dimensionParts({ width_cm: 60, height_cm: 40, depth_cm: null }), [
    { key: 'width', glyph: '\u2194', value: 60 },
    { key: 'height', glyph: '\u2195', value: 40 },
  ]);
});
test('dimensionParts: no dimensions returns empty', () => {
  assert.deepEqual(dimensionParts({}), []);
  assert.deepEqual(dimensionParts({ width_cm: null, height_cm: null, depth_cm: null }), []);
});
test('dimensionParts: zero and negative values are rejected', () => {
  assert.deepEqual(dimensionParts({ width_cm: 0, height_cm: -5, depth_cm: 4 }), [
    { key: 'depth', glyph: '\u2197', value: 4 },
  ]);
});
test('formatDimValue: no trailing zeros or floating-point noise', () => {
  assert.equal(formatDimValue(60), '60');
  assert.equal(formatDimValue(60.5), '60.5');
  assert.equal(formatDimValue(60.25), '60.3');
});

test('formatDimsText: arrow-glyph format without × separator', () => {
  assert.equal(
    formatDimsText({ width_cm: 30, height_cm: 30, depth_cm: 2 }, 'см'),
    '↔ 30 ↕ 30 ↗ 2 см',
  );
  assert.equal(
    formatDimsText({ width_cm: 60, height_cm: 40, depth_cm: null }, 'cm'),
    '↔ 60 ↕ 40 cm',
  );
  assert.equal(formatDimsText({}, 'см'), '');
});
