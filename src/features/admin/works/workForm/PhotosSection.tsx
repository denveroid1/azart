import { useState } from 'react';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { WorkImage } from '@/shared/core/types.ts';
import { MAX_PHOTOS_PER_WORK } from '@/shared/core/config.ts';

// "Photo" section of the work form: kept and new photos, the drop zone (up to
// MAX_PHOTOS_PER_WORK photos in total), and the "generate title and description" button.
// fileUrls[i] is the preview URL of files[i]. hasPreview: there is any photo to describe.
interface Props {
  t: Texts;
  keptImages: WorkImage[];
  onRemoveKept: (id: string) => void;
  files: File[];
  setFiles: (f: File[]) => void;
  fileUrls: string[];
  hasPreview: boolean;
  describing: boolean;
  describeMessage: string;
  onDescribe: () => void;
}

export default function PhotosSection({
  t,
  keptImages,
  onRemoveKept,
  files,
  setFiles,
  fileUrls,
  hasPreview,
  describing,
  describeMessage,
  onDescribe,
}: Props) {
  const [dragOver, setDragOver] = useState(false);
  const totalPhotos = keptImages.length + files.length;
  const addFiles = (list: File[]) => {
    const room = MAX_PHOTOS_PER_WORK - totalPhotos;
    if (room <= 0) return;
    setFiles([...files, ...list.slice(0, room)]);
  };

  return (
    <section className="workFormSection">
      <h3 className="workFormSectionTitle">{t.sectionPhoto}</h3>
      {totalPhotos > 0 && (
        <div className="workFormPhotos">
          {keptImages.map((im) => (
            <div className="workFormPhotoItem" key={im.id}>
              <img src={im.thumb_url || im.image_url} alt="" />
              <button type="button" className="quiet" onClick={() => onRemoveKept(String(im.id))}>
                {t.removePhoto}
              </button>
            </div>
          ))}
          {files.map((f, i) => (
            <div className="workFormPhotoItem" key={fileUrls[i] || f.name}>
              <img src={fileUrls[i]} alt="" />
              <button
                type="button"
                className="quiet"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
              >
                {t.removePhoto}
              </button>
            </div>
          ))}
        </div>
      )}
      {totalPhotos < MAX_PHOTOS_PER_WORK ? (
        <label
          className={dragOver ? 'workFormDropzone dragOver' : 'workFormDropzone'}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles([...(e.dataTransfer.files || [])]);
          }}
        >
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              addFiles([...(e.target.files || [])]);
              e.target.value = '';
            }}
          />
          <span className="workFormDropIcon" aria-hidden="true">
            ⬆️
          </span>
          <span>{t.photoDrop}</span>
          <small>{t.photoHint}</small>
        </label>
      ) : (
        <p className="workFormMsg">{t.photosMax}</p>
      )}
      <button
        type="button"
        className="btnDark"
        disabled={describing || !hasPreview}
        onClick={onDescribe}
      >
        {describing && <span className="btnSpinner" />}
        {describing ? t.describingAi : t.describeAi}
      </button>

      {!hasPreview && <p className="workFormMsg">{t.describeNoPhoto}</p>}
      {describeMessage && <p className="workFormMsg">{describeMessage}</p>}
    </section>
  );
}
