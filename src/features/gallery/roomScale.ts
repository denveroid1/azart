import type { Work } from '@/shared/core/types.ts';

// Measured geometry of public/room-wall.jpg (1376x768) for proportional painting placement.
// The grey 3-seat sofa spans ~84.5% of the frame width (~230 cm), giving a ~272 x 152 cm wall view.
export const ROOM_WALL = {
  widthCm: 272,
  heightCm: 152,
  sofaCm: 230,
  defaultBottomPct: 55,
  minBottomPct: 44,
  maxTopPct: 95,
  maxWidthPct: 86,
} as const;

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
): RoomPlacement | null {
  if (work.category !== 'paintings') return null;
  if (!positiveFinite(work.width_cm) || !positiveFinite(work.height_cm)) return null;

  const widthCm = work.width_cm;
  const heightCm = work.height_cm;
  const depthCm = positiveFinite(work.depth_cm) ? work.depth_cm : null;

  const rawWidthPct = (widthCm / ROOM_WALL.widthCm) * 100;
  const rawHeightPct = (heightCm / ROOM_WALL.heightCm) * 100;
  const maxAvailHeightPct = ROOM_WALL.maxTopPct - ROOM_WALL.minBottomPct;

  const fitScale = Math.min(
    1,
    ROOM_WALL.maxWidthPct / rawWidthPct,
    maxAvailHeightPct / rawHeightPct,
  );
  const clamped = fitScale < 1;
  const widthPct = rawWidthPct * fitScale;
  const heightPct = rawHeightPct * fitScale;
  const bottomPct = Math.max(
    ROOM_WALL.minBottomPct,
    Math.min(ROOM_WALL.defaultBottomPct, ROOM_WALL.maxTopPct - heightPct),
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
