import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimensionParts, formatDimValue } from './dims.ts';

test('dimensionParts: все три, порядок Ш x В x Г', () => {
  assert.deepEqual(
    dimensionParts({ width_cm: 60, height_cm: 40, depth_cm: 4 }),
    [{ key: 'width', glyph: '\u2194', value: 60 }, { key: 'height', glyph: '\u2195', value: 40 }, { key: 'depth', glyph: '\u2197', value: 4 }]
  );
});
test('dimensionParts: без глубины — только Ш и В', () => {
  assert.deepEqual(
    dimensionParts({ width_cm: 60, height_cm: 40, depth_cm: null }),
    [{ key: 'width', glyph: '\u2194', value: 60 }, { key: 'height', glyph: '\u2195', value: 40 }]
  );
});
test('dimensionParts: без размеров — пусто', () => {
  assert.deepEqual(dimensionParts({}), []);
  assert.deepEqual(dimensionParts({ width_cm: null, height_cm: null, depth_cm: null }), []);
});
test('dimensionParts: ноль и отрицательные отсекаются', () => {
  assert.deepEqual(dimensionParts({ width_cm: 0, height_cm: -5, depth_cm: 4 }), [{ key: 'depth', glyph: '\u2197', value: 4 }]);
});
test('formatDimValue: без хвостов и шума float', () => {
  assert.equal(formatDimValue(60), '60');
  assert.equal(formatDimValue(60.5), '60.5');
  assert.equal(formatDimValue(60.25), '60.3');
});
