import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  ZOOM_STEP,
  ZOOM_TOGGLE_SCALE,
} from '@/shared/core/config.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import {
  clampOffset,
  clampScale,
  touchDistance,
  type Offset,
} from '@/features/gallery/photoZoom.ts';

interface WorkLightboxProps {
  open: boolean;
  photos: { image_url?: string; thumb_url?: string }[];
  photoIdx: number;
  title: string;
  t: Texts;
  onPhotoChange: (delta: number) => void;
  onClose: () => void;
}

export default function WorkLightbox({
  open,
  photos,
  photoIdx,
  title,
  t,
  onPhotoChange,
  onClose,
}: WorkLightboxProps) {
  const [scale, setScale] = useState(ZOOM_MIN_SCALE);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const dragMovedRef = useRef(false);
  const suppressStageCloseRef = useRef(false);
  const touchSwipeStartXRef = useRef<number | null>(null);
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);

  const currentUrl = photos[photoIdx]?.image_url;

  const resetZoom = useCallback(() => {
    setScale(ZOOM_MIN_SCALE);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    panStartRef.current = null;
    pinchRef.current = null;
  }, []);

  useEffect(() => {
    if (!open) return;
    resetZoom();
  }, [open, photoIdx, resetZoom]);

  const applyScale = useCallback((nextRaw: number) => {
    const next = clampScale(nextRaw);
    setScale(next);
    setOffset((prev) => {
      const rect = stageRef.current?.getBoundingClientRect();
      return clampOffset(prev, rect?.width ?? 0, rect?.height ?? 0, next);
    });
  }, []);

  const stepZoom = useCallback(
    (delta: number) => {
      applyScale(scale + delta);
    },
    [applyScale, scale],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        stepZoom(ZOOM_STEP);
      } else if (e.key === '-') {
        e.preventDefault();
        stepZoom(-ZOOM_STEP);
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.preventDefault();
        onPhotoChange(-1);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.preventDefault();
        onPhotoChange(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, photos.length, onPhotoChange, resetZoom, stepZoom]);

  if (!open || !currentUrl) return null;

  const updateOffsetClamped = (next: Offset, activeScale = scale) => {
    const rect = stageRef.current?.getBoundingClientRect();
    setOffset(clampOffset(next, rect?.width ?? 0, rect?.height ?? 0, activeScale));
  };

  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragMovedRef.current = false;
    suppressStageCloseRef.current = false;
    if (scale <= ZOOM_MIN_SCALE) return;
    e.preventDefault();
    setDragging(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const start = panStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 4) {
      dragMovedRef.current = true;
      suppressStageCloseRef.current = true;
    }
    updateOffsetClamped({ x: start.ox + dx, y: start.oy + dy });
  };

  const endMousePan = () => {
    if (panStartRef.current) {
      panStartRef.current = null;
      setDragging(false);
    }
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    if (dragMovedRef.current) {
      dragMovedRef.current = false;
      return;
    }
    if (scale > ZOOM_MIN_SCALE) resetZoom();
    else applyScale(ZOOM_TOGGLE_SCALE);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 0.25 : -0.25;
    applyScale(scale + factor);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.touches.length === 2) {
      touchSwipeStartXRef.current = null;
      panStartRef.current = null;
      pinchRef.current = {
        distance: touchDistance(e.touches[0], e.touches[1]),
        scale,
      };
      return;
    }
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (scale > ZOOM_MIN_SCALE) {
        setDragging(true);
        panStartRef.current = { x: touch.clientX, y: touch.clientY, ox: offset.x, oy: offset.y };
      } else {
        touchSwipeStartXRef.current = touch.clientX;
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      if (pinchRef.current.distance > 0) {
        applyScale(pinchRef.current.scale * (dist / pinchRef.current.distance));
      }
      return;
    }
    if (e.touches.length === 1 && panStartRef.current) {
      const touch = e.touches[0];
      const dx = touch.clientX - panStartRef.current.x;
      const dy = touch.clientY - panStartRef.current.y;
      updateOffsetClamped({ x: panStartRef.current.ox + dx, y: panStartRef.current.oy + dy });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchRef.current && e.touches.length < 2) {
      pinchRef.current = null;
    }
    if (panStartRef.current && e.touches.length === 0) {
      panStartRef.current = null;
      setDragging(false);
    }
    if (
      touchSwipeStartXRef.current !== null &&
      e.touches.length === 0 &&
      e.changedTouches.length === 1 &&
      scale <= ZOOM_MIN_SCALE &&
      photos.length > 1
    ) {
      const dx = e.changedTouches[0].clientX - touchSwipeStartXRef.current;
      touchSwipeStartXRef.current = null;
      if (dx <= -40) onPhotoChange(1);
      else if (dx >= 40) onPhotoChange(-1);
    }
  };

  const isZoomed = scale > ZOOM_MIN_SCALE;

  return (
    <div
      className="workLightbox"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        if (suppressStageCloseRef.current) {
          suppressStageCloseRef.current = false;
          return;
        }
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="workLightboxBar" onClick={(e) => e.stopPropagation()}>
        <div className="workLightboxMeta">
          <span className="workLightboxTitle">{title}</span>
          {photos.length > 1 && (
            <span className="workLightboxCount">
              {photoIdx + 1} / {photos.length}
            </span>
          )}
        </div>
        <div className="workLightboxTools">
          <button
            type="button"
            className="workLightboxBtn"
            aria-label={t.zoomOut}
            disabled={scale <= ZOOM_MIN_SCALE}
            onClick={() => stepZoom(-ZOOM_STEP)}
          >
            −
          </button>
          <button
            type="button"
            className="workLightboxBtn workLightboxScaleBtn"
            aria-label={t.resetZoom}
            disabled={scale === ZOOM_MIN_SCALE}
            onClick={resetZoom}
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            className="workLightboxBtn"
            aria-label={t.zoomIn}
            disabled={scale >= ZOOM_MAX_SCALE}
            onClick={() => stepZoom(ZOOM_STEP)}
          >
            +
          </button>
          <button
            type="button"
            className="workLightboxBtn workLightboxClose"
            aria-label={t.closeZoom}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="workLightboxStage"
        onWheel={handleWheel}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={endMousePan}
        onMouseLeave={endMousePan}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressStageCloseRef.current) {
            suppressStageCloseRef.current = false;
            return;
          }
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <img
          src={currentUrl}
          alt={title}
          draggable={false}
          className={`workLightboxImg${isZoomed ? ' zoomed' : ''}${dragging ? ' dragging' : ''}`}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          }}
          onClick={handleImageClick}
        />

        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="workLightboxArrow workLightboxPrev"
              aria-label={t.prevPhoto}
              onClick={(e) => {
                e.stopPropagation();
                onPhotoChange(-1);
              }}
            >
              ‹
            </button>
            <button
              type="button"
              className="workLightboxArrow workLightboxNext"
              aria-label={t.nextPhoto}
              onClick={(e) => {
                e.stopPropagation();
                onPhotoChange(1);
              }}
            >
              ›
            </button>
          </>
        )}
      </div>
    </div>
  );
}
