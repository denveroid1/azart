import DimsLine from '@/features/gallery/DimsLine.tsx';
import { ROOM_WALL, type RoomPlacement } from '@/features/gallery/roomScale.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';

export interface WorkRoomPreviewProps {
  imageUrl: string;
  title: string;
  placement: RoomPlacement;
  t: Texts;
}

export default function WorkRoomPreview({ imageUrl, title, placement, t }: WorkRoomPreviewProps) {
  const sofaText = t.roomSofaRef.replace('{sofa}', String(ROOM_WALL.sofaCm));

  return (
    <div className="roomPreview" aria-label={`${title} — ${t.viewInRoom}`}>
      <div className="roomStage">
        <img className="roomBgImg" src="/room-wall.jpg" alt="" draggable={false} />
        <div
          className="roomArtwork"
          style={{
            width: `${placement.widthPct.toFixed(2)}%`,
            height: `${placement.heightPct.toFixed(2)}%`,
            bottom: `${placement.bottomPct.toFixed(2)}%`,
            boxShadow: `0 ${placement.depthShadowPx}px ${placement.depthShadowPx * 3}px rgba(18, 22, 30, 0.34), 0 2px 6px rgba(18, 22, 30, 0.22)`,
          }}
        >
          <img src={imageUrl} alt={title} draggable={false} />
        </div>
      </div>
      <div className="roomScaleBadge">
        <DimsLine
          work={{
            width_cm: placement.widthCm,
            height_cm: placement.heightCm,
            depth_cm: placement.depthCm,
          }}
          t={t}
        />{' '}
        · {sofaText}
      </div>
    </div>
  );
}
