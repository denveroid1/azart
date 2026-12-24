import type { Work } from '@/shared/core/types.ts';

export type RoomId = 'light' | 'navy' | 'console';

export interface RoomPreset {
  id: RoomId;
  src: string;
  widthCm: number;
  heightCm: number;
  refKind: 'sofa' | 'console';
  refCm: number;
  targetCenterPct: number;
  minBottomPct: number;
  maxTopPct: number;
  maxWidthPct: number;
}

// Measured geometry of the three square (1024x1024) room previews.
// Works are hung by their vertical center (gallery eye level) rather than a fixed bottom
// edge so small paintings do not sink right onto the sofa pillows or sideboard vase:
// - light: cream minimal living room; 230 cm sofa spans ~72.2% width (top at ~40% from bottom).
// - navy: deep slate-navy living room; 230 cm sofa spans ~68.8% width (top at ~40% from bottom).
// - console: warm blush plaster wall; 180 cm walnut sideboard spans ~82.4% width (top at ~36% from bottom).
export const ROOM_PRESETS: readonly RoomPreset[] = [
  {
    id: 'light',
    src: '/room-wall-light.jpg',
    widthCm: 318,
    heightCm: 318,
    refKind: 'sofa',
    refCm: 230,
    targetCenterPct: 59,
    minBottomPct: 44,
    maxTopPct: 88,
    maxWidthPct: 78,
  },
  {
    id: 'navy',
    src: '/room-wall-navy.jpg',
    widthCm: 334,
    heightCm: 334,
    refKind: 'sofa',
    refCm: 230,
    targetCenterPct: 59,
    minBottomPct: 44,
    maxTopPct: 91,
    maxWidthPct: 78,
  },
  {
    id: 'console',
    src: '/room-wall-console.jpg',
    widthCm: 218,
    heightCm: 218,
    refKind: 'console',
    refCm: 180,
    targetCenterPct: 64,
    minBottomPct: 42,
    maxTopPct: 90,
    maxWidthPct: 78,
  },
] as const;

export const ROOM_WALL: RoomPreset = ROOM_PRESETS[0];

export function getRoomPreset(id: RoomId): RoomPreset {
  return ROOM_PRESETS.find((r) => r.id === id) ?? ROOM_WALL;
}

export interface RoomPlacement {
  widthCm: number;
  heightCm: number;
  depthCm: number | null;
  widthPct: number;
  heightPct: number;
  bottomPct: number;
  depthShadowPx: number;
  clamped: boolean;
}

function positiveFinite(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

export function computeRoomPlacement(
  work: Pick<Work, 'category' | 'width_cm' | 'height_cm' | 'depth_cm'>,
  room: RoomPreset = ROOM_WALL,
): RoomPlacement | null {
  if (work.category !== 'paintings') return null;
  if (!positiveFinite(work.width_cm) || !positiveFinite(work.height_cm)) return null;

  const widthCm = work.width_cm;
  const heightCm = work.height_cm;
  const depthCm = positiveFinite(work.depth_cm) ? work.depth_cm : null;

  const rawWidthPct = (widthCm / room.widthCm) * 100;
  const rawHeightPct = (heightCm / room.heightCm) * 100;
  const maxAvailHeightPct = room.maxTopPct - room.minBottomPct;

  const fitScale = Math.min(
    1,
    room.maxWidthPct / rawWidthPct,
    maxAvailHeightPct / rawHeightPct,
  );

  const clamped = fitScale < 1;
  const widthPct = rawWidthPct * fitScale;
  const heightPct = rawHeightPct * fitScale;
  const idealBottomPct = room.targetCenterPct - heightPct / 2;
  const bottomPct = Math.max(
    room.minBottomPct,
    Math.min(idealBottomPct, room.maxTopPct - heightPct),
  );
  const depthShadowPx = depthCm ? Math.min(18, Math.max(4, Math.round(depthCm * 1.5))) : 6;

  return {
    widthCm,
    heightCm,
    depthCm,
    widthPct,
    heightPct,
    bottomPct,
    depthShadowPx,
    clamped,
  };
}
