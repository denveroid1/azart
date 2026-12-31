import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROOM_PRESETS,
  ROOM_WALL,
  computeRoomPlacement,
  getRoomPreset,
} from '@/features/gallery/roomScale.ts';

test('roomScale: only returns placement for paintings with valid positive dimensions', () => {
  assert.equal(
    computeRoomPlacement({ category: 'stones', width_cm: 20, height_cm: 15, depth_cm: 10 }),
    null,
  );
  assert.equal(
    computeRoomPlacement({ category: 'art-objects', width_cm: 40, height_cm: 40, depth_cm: null }),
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

test('roomScale: preserves real aspect ratio and hangs standard works at eye-level center across all rooms', () => {
  for (const room of ROOM_PRESETS) {
    assert.equal(room.widthCm, room.heightCm);
    const p = computeRoomPlacement(
      { category: 'paintings', width_cm: 60, height_cm: 40, depth_cm: 4 },
      room,
    );
    assert.ok(p);
    assert.equal(p.clamped, false);
    assert.ok(Math.abs(p.bottomPct + p.heightPct / 2 - room.targetCenterPct) < 1e-6);
    assert.equal(p.depthShadowPx, 6);
    const renderedRatio = (p.widthPct * room.widthCm) / (p.heightPct * room.heightCm);
    assert.ok(Math.abs(renderedRatio - 60 / 40) < 1e-6);
  }
});

test('roomScale: hangs small works higher than tall ones and uniformly scales oversized works', () => {
  const consoleRoom = getRoomPreset('console');
  const small = computeRoomPlacement(
    { category: 'paintings', width_cm: 30, height_cm: 30, depth_cm: 2 },
    consoleRoom,
  );
  const tall = computeRoomPlacement(
    { category: 'paintings', width_cm: 60, height_cm: 100, depth_cm: null },
    consoleRoom,
  );
  assert.ok(small && tall);
  assert.equal(small.clamped, false);
  assert.equal(tall.clamped, false);
  assert.ok(small.bottomPct > tall.bottomPct);
  assert.ok(tall.bottomPct >= consoleRoom.minBottomPct);
  assert.ok(tall.bottomPct + tall.heightPct <= consoleRoom.maxTopPct + 1e-6);

  const huge = computeRoomPlacement(
    { category: 'paintings', width_cm: 200, height_cm: 120, depth_cm: 6 },
    consoleRoom,
  );
  assert.ok(huge);
  assert.equal(huge.clamped, true);
  assert.ok(huge.widthPct <= consoleRoom.maxWidthPct + 1e-6);
  assert.ok(huge.bottomPct + huge.heightPct <= consoleRoom.maxTopPct + 1e-6);
  const hugeRatio = (huge.widthPct * consoleRoom.widthCm) / (huge.heightPct * consoleRoom.heightCm);
  assert.ok(Math.abs(hugeRatio - 200 / 120) < 1e-6);
  assert.equal(getRoomPreset('light'), ROOM_WALL);
});
