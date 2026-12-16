import test from 'node:test';
import assert from 'node:assert/strict';
import { clampOffset, clampScale, touchDistance } from './photoZoom.ts';

test('clampScale restricts zoom between min and max', () => {
  assert.equal(clampScale(0.2), 1);
  assert.equal(clampScale(2.125), 2.13);
  assert.equal(clampScale(9), 3);
  assert.equal(clampScale(Number.NaN), 1);
});

test('clampOffset centers image at 1x and bounds pan when zoomed', () => {
  assert.deepEqual(clampOffset({ x: 120, y: -80 }, 1000, 800, 1), { x: 0, y: 0 });
  assert.deepEqual(clampOffset({ x: 900, y: -600 }, 1000, 800, 2), { x: 500, y: -400 });
  assert.deepEqual(clampOffset({ x: 150, y: -120 }, 1000, 800, 2), { x: 150, y: -120 });
});

test('touchDistance computes Euclidean distance between two touch points', () => {
  assert.equal(touchDistance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 }), 5);
});
