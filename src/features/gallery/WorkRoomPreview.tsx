import DimsLine from '@/features/gallery/DimsLine.tsx';
import {
  ROOM_PRESETS,
  type RoomId,
  type RoomPlacement,
  type RoomPreset,
} from '@/features/gallery/roomScale.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';

export interface WorkRoomPreviewProps {
  imageUrl: string;
  title: string;
  room: RoomPreset;
  onSelectRoom: (id: RoomId) => void;
  placement: RoomPlacement;
  t: Texts;
}

function roomLabel(id: RoomId, t: Texts): string {
  if (id === 'navy') return t.roomNavyLabel;
  if (id === 'console') return t.roomConsoleLabel;
  return t.roomLightLabel;
}

export default function WorkRoomPreview({
  imageUrl,
  title,
  room,
  onSelectRoom,
  placement,
  t,
}: WorkRoomPreviewProps) {
  const refText =
    room.refKind === 'console'
      ? t.roomConsoleRef.replace('{size}', String(room.refCm))
      : t.roomSofaRef.replace('{sofa}', String(room.refCm));

  return (
    <div className="roomPreview" aria-label={`${title} — ${t.viewInRoom}`}>
      <div className="roomStage">
        <img
          className="roomBgImg"
          src={room.src}
          alt={roomLabel(room.id, t)}
          draggable={false}
        />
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
        <div className="roomScaleBadge">
          <DimsLine
            work={{
              width_cm: placement.widthCm,
              height_cm: placement.heightCm,
              depth_cm: placement.depthCm,
            }}
            t={t}
          />{' '}
          · {refText}
        </div>
        <div className="roomSwitcher" role="group" aria-label={t.viewInRoom}>
          {ROOM_PRESETS.map((preset) => {
            const label = roomLabel(preset.id, t);
            const active = preset.id === room.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={active ? 'roomSwatch active' : 'roomSwatch'}
                aria-label={label}
                title={label}
                aria-pressed={active}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRoom(preset.id);
                }}
              >
                <img src={preset.src} alt="" draggable={false} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
