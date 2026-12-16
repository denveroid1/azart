import { ZOOM_MAX_SCALE, ZOOM_MIN_SCALE } from '@/shared/core/config.ts';

export interface Offset {
  x: number;
  y: number;
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return ZOOM_MIN_SCALE;
  return Math.min(ZOOM_MAX_SCALE, Math.max(ZOOM_MIN_SCALE, Math.round(scale * 100) / 100));
}

export function clampOffset(
  offset: Offset,
  stageWidth: number,
  stageHeight: number,
  scale: number,
): Offset {
  if (scale <= ZOOM_MIN_SCALE || stageWidth <= 0 || stageHeight <= 0) {
    return { x: 0, y: 0 };
  }
  const maxX = ((scale - 1) * stageWidth) / 2;
  const maxY = ((scale - 1) * stageHeight) / 2;
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

export function touchDistance(
  a: { clientX: number; clientY: number },
  b: { clientX: number; clientY: number },
): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
