import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_WALL, computeRoomPlacement } from '@/features/gallery/roomScale.ts';

test('roomScale: only returns placement for paintings with valid positive dimensions', () => {
  assert.equal(
    computeRoomPlacement({ category: 'stones', width_cm: 20, height_cm: 15, depth_cm: 10 }),
    null,
  );
  assert.equal(
    computeRoomPlacement({ category: 'various', width_cm: 40, height_cm: 40, depth_cm: null }),
    null,
  );
  assert.equal(
    computeRoomPlacement({ category: 'paintings', width_cm: null, height_cm: 50, depth_cm: null }),
    null,
  );
  assert.equal(
    computeRoomPlacement({ category: 'paintings', width_cm: 60, height_cm: 0, depth_cm: 2 }),
    null,
  );
});

test('roomScale: preserves real aspect ratio and places standard paintings above the sofa', () => {
  const p = computeRoomPlacement({
    category: 'paintings',
    width_cm: 60,
    height_cm: 40,
    depth_cm: 4,
  });
  assert.ok(p);
  assert.equal(p.clamped, false);
  assert.equal(p.bottomPct, ROOM_WALL.defaultBottomPct);
  assert.equal(p.depthShadowPx, 6);

  const renderedRatio = (p.widthPct * ROOM_WALL.widthCm) / (p.heightPct * ROOM_WALL.heightCm);
  assert.ok(Math.abs(renderedRatio - 60 / 40) < 1e-6);
});

test('roomScale: lowers bottom for tall paintings and uniformly scales oversized works', () => {
  const tall = computeRoomPlacement({
    category: 'paintings',
    width_cm: 60,
    height_cm: 75,
    depth_cm: null,
  });
  assert.ok(tall);
  assert.equal(tall.clamped, false);
  assert.ok(tall.bottomPct < ROOM_WALL.defaultBottomPct);
  assert.ok(tall.bottomPct >= ROOM_WALL.minBottomPct);
  assert.ok(tall.bottomPct + tall.heightPct <= ROOM_WALL.maxTopPct + 1e-6);

  const huge = computeRoomPlacement({
    category: 'paintings',
    width_cm: 200,
    height_cm: 120,
    depth_cm: 6,
  });
  assert.ok(huge);
  assert.equal(huge.clamped, true);
  assert.ok(huge.widthPct <= ROOM_WALL.maxWidthPct + 1e-6);
  assert.ok(huge.bottomPct + huge.heightPct <= ROOM_WALL.maxTopPct + 1e-6);

  const hugeRatio = (huge.widthPct * ROOM_WALL.widthCm) / (huge.heightPct * ROOM_WALL.heightCm);
  assert.ok(Math.abs(hugeRatio - 200 / 120) < 1e-6);
});
