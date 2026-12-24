import { useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import { MAX_PHOTOS_PER_WORK } from '@/shared/core/config.ts';
import type { DraftPhoto } from '@/features/admin/works/photoDraft.ts';
import {
  IcoArrowLeft,
  IcoArrowRight,
  IcoImage,
  IcoRoom,
  IcoSparkles,
  IcoTrash,
  IcoUpload,
} from '@/shared/ui/icons.tsx';

// Left studio column photo controls: unified hero dropzone when empty,
// compact 3-slot grid (drag-and-drop, ←/→, icon trash) when photos exist,
// compact add-more dropzone below MAX_PHOTOS_PER_WORK, and calm secondary AI button.
interface Props {
  t: Texts;
  draftPhotos: DraftPhoto[];
  fileUrls: string[];
  onAddFiles: (files: File[]) => void;
  onMovePhoto: (fromIndex: number, toIndex: number) => void;
  onMovePhotoByUid: (sourceUid: string, targetUid: string) => void;
  onRemovePhoto: (uid: string) => void;
  onTogglePhotoRoom: (uid: string) => void;
  showRoomToggle: boolean;
  hasPreview: boolean;
  describing: boolean;
  describeMessage: string;
  onDescribe: () => void;
}

export default function PhotosSection({
  t,
  draftPhotos,
  fileUrls,
  onAddFiles,
  onMovePhoto,
  onMovePhotoByUid,
  onRemovePhoto,
  onTogglePhotoRoom,
  showRoomToggle,
  hasPreview,
  describing,
  describeMessage,
  onDescribe,
}: Props) {
  const [dragOverZone, setDragOverZone] = useState(false);
  const [draggingUid, setDraggingUid] = useState<string | null>(null);
  const [dragOverUid, setDragOverUid] = useState<string | null>(null);
  const totalPhotos = draftPhotos.length;
  let newFileCursor = 0;

  return (
    <section className="workFormPhotosCol">
      {totalPhotos > 0 && (
        <div className="workFormPhotos">
          {draftPhotos.map((slot, index) => {
            const src =
              slot.kind === 'kept'
                ? slot.image.thumb_url || slot.image.image_url
                : fileUrls[newFileCursor++] || '';
            const isCover = index === 0;
            const isDragging = draggingUid === slot.uid;
            const isDropTarget = dragOverUid === slot.uid && draggingUid !== slot.uid;
            return (
              <div
                key={slot.uid}
                className={`workFormPhotoItem${isDragging ? ' dragging' : ''}${isDropTarget ? ' dragOver' : ''}`}
                draggable={totalPhotos > 1}
                onDragStart={(e) => {
                  setDraggingUid(slot.uid);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', slot.uid);
                }}
                onDragOver={(e) => {
                  if (!draggingUid || draggingUid === slot.uid) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverUid !== slot.uid) setDragOverUid(slot.uid);
                }}
                onDragLeave={() => {
                  if (dragOverUid === slot.uid) setDragOverUid(null);
                }}
                onDrop={(e) => {
                  if (!draggingUid) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onMovePhotoByUid(draggingUid, slot.uid);
                  setDraggingUid(null);
                  setDragOverUid(null);
                }}
                onDragEnd={() => {
                  setDraggingUid(null);
                  setDragOverUid(null);
                }}
              >
                <div className="workFormPhotoTop">
                  <span className={`workFormPhotoBadge${isCover ? ' cover' : ''}`}>
                    {isCover ? t.coverPhoto : `#${index + 1}`}
                  </span>
                  {totalPhotos > 1 && (
                    <span className="dragHandle" aria-hidden="true">
                      ⋮⋮
                    </span>
                  )}
                </div>
                <img src={src} alt="" draggable={false} />
                {showRoomToggle && (
                  <button
                    type="button"
                    className={`workFormPhotoRoomToggle${slot.showInRoom ? ' active' : ''}`}
                    aria-pressed={slot.showInRoom}
                    title={t.photoShowInRoomTitle}
                    onClick={() => onTogglePhotoRoom(slot.uid)}
                  >
                    <IcoRoom />
                    <span>{t.photoShowInRoom}</span>
                  </button>
                )}
                <div className="workFormPhotoActions">
                  {totalPhotos > 1 ? (
                    <div className="workFormPhotoArrows">
                      <button
                        type="button"
                        className="workFormPhotoMoveBtn"
                        aria-label={t.movePhotoLeft}
                        title={t.movePhotoLeft}
                        disabled={index === 0}
                        onClick={() => onMovePhoto(index, index - 1)}
                      >
                        <IcoArrowLeft />
                      </button>
                      <button
                        type="button"
                        className="workFormPhotoMoveBtn"
                        aria-label={t.movePhotoRight}
                        title={t.movePhotoRight}
                        disabled={index === totalPhotos - 1}
                        onClick={() => onMovePhoto(index, index + 1)}
                      >
                        <IcoArrowRight />
                      </button>
                    </div>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    className="workFormPhotoRemoveBtn"
                    aria-label={t.removePhoto}
                    title={t.removePhoto}
                    onClick={() => onRemovePhoto(slot.uid)}
                  >
                    <IcoTrash />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {totalPhotos < MAX_PHOTOS_PER_WORK ? (
        <label
          className={`workFormDropzone${totalPhotos === 0 ? ' isEmpty' : ''}${dragOverZone ? ' dragOver' : ''}`}
          onDragOver={(e) => {
            if (draggingUid) return;
            e.preventDefault();
            setDragOverZone(true);
          }}
          onDragLeave={() => setDragOverZone(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverZone(false);
            if (draggingUid) return;
            onAddFiles([...(e.dataTransfer.files || [])]);
          }}
        >
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              onAddFiles([...(e.target.files || [])]);
              e.target.value = '';
            }}
          />
          <span className="workFormDropIcon" aria-hidden="true">
            {totalPhotos === 0 ? <IcoImage /> : <IcoUpload />}
          </span>
          {totalPhotos === 0 && <strong className="workFormDropTitle">{t.photoNotChosen}</strong>}
          <span>{t.photoDrop}</span>
          <small>{t.photoHint}</small>
        </label>
      ) : (
        <p className="workFormPhotosMeta">{t.photosMax}</p>
      )}
      <div className="workFormAiBlock">
        <button
          type="button"
          className="workFormAiBtn"
          disabled={describing || !hasPreview}
          onClick={onDescribe}
        >
          {describing ? <span className="btnSpinner btnSpinnerDark" /> : <IcoSparkles />}
          <span>{describing ? t.describingAi : t.describeAi}</span>
        </button>
        {!hasPreview && <p className="workFormAiHint">{t.describeNoPhoto}</p>}
        {describeMessage && <p className="workFormAiHint">{describeMessage}</p>}
      </div>
    </section>
  );
}
