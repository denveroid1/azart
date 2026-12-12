import { useEffect, useMemo, useState } from 'react';
import Modal from '../Modal.tsx';
import { supabase } from '../supabaseClient.ts';
import { CATS, catName, workTitle } from '../i18n.ts';
import type { Texts } from '../i18n.ts';
import type { Lang, Work, WorkForm, WorkImage } from '../types.ts';
import './AdminPanel.css';
import { IMAGE_FULL_MAX_SIDE_PX, IMAGE_FULL_JPEG_QUALITY, MAX_PHOTOS_PER_WORK } from '../config.ts';

// WorkFormModal: ONLY the add/edit form. No backend calls, no list state.
// Props come from App: form values, files, keptImages, uploading, msg, callbacks.
// Up to MAX_PHOTOS_PER_WORK photos per work (kept + new), plus width/height/depth in cm.
// Two-column modal: sticky full-image preview (contain) on the left,
// sectioned form on the right, sticky footer below. Adding a work uses the same modal in an empty
// state: a "No photo selected" placeholder and an "Add work" button.
export interface WorkFormModalProps {
  open: boolean;
  t: Texts;
  lang: Lang;
  editing: Work | null;
  form: WorkForm;
  setForm: (f: WorkForm) => void;
  files: File[];
  setFiles: (f: File[]) => void;
  keptImages: WorkImage[];
  onRemoveKept: (id: string) => void;
  uploading: boolean;
  msg: string;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

// Resizes the photo so its longest side is IMAGE_FULL_MAX_SIDE_PX and encodes it as base64 JPEG:
// there is no need to send 5–10 MB phone photos to Gemini; this reduces traffic and speeds up responses.
async function blobToBase64Scaled(blob: Blob): Promise<{ image: string; mimeType: string }> {
  const bmp = await createImageBitmap(blob);
  // Bmp.close() in finally + FileReader instead of a String.fromCharCode loop
  // (the loop created an intermediate string for every byte, which is slow for large photos).
  try {
    const maxSide = IMAGE_FULL_MAX_SIDE_PX;
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(bmp, 0, 0, w, h);
    const out: Blob | null = await new Promise((res) =>
      canvas.toBlob(res, 'image/jpeg', IMAGE_FULL_JPEG_QUALITY),
    );
    if (!out) throw new Error('no blob');
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error ?? new Error('read failed'));
      r.readAsDataURL(out);
    });
    return { image: dataUrl.split(',', 2)[1] ?? '', mimeType: 'image/jpeg' };
  } finally {
    bmp.close();
  }
}

export default function WorkFormModal(props: WorkFormModalProps) {
  const {
    open,
    t,
    lang,
    editing,
    form,
    setForm,
    files,
    setFiles,
    keptImages,
    onRemoveKept,
    uploading,
    msg,
    onSubmit,
    onClose,
  } = props;
  const [dragOver, setDragOver] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [describeMsg, setDescribeMsg] = useState('');
  const fileUrls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(
    () => () => {
      for (const u of fileUrls) URL.revokeObjectURL(u);
    },
    [fileUrls],
  );
  // Preview priority: first new file, otherwise first kept photo, otherwise the cover.
  const previewSrc =
    fileUrls[0] ||
    (keptImages[0]
      ? keptImages[0].thumb_url || keptImages[0].image_url
      : editing
        ? editing.thumb_url || editing.image_url
        : null);
  const totalPhotos = keptImages.length + files.length;
  const addFiles = (list: File[]) => {
    const room = MAX_PHOTOS_PER_WORK - totalPhotos;
    if (room <= 0) return;
    setFiles([...files, ...list.slice(0, room)]);
  };

  // AI description: photo -> describe-artwork Edge Function (Gemini) -> draft text in the form fields.
  // Nothing is saved automatically: values are inserted into the fields; editing and saving remain manual.
  async function handleDescribe() {
    setDescribeMsg('');
    if (!previewSrc) {
      setDescribeMsg(t.describeNoPhoto);
      return;
    }
    setDescribing(true);
    try {
      let blob: Blob;
      if (files[0]) blob = files[0];
      else {
        const url = keptImages[0]
          ? keptImages[0].thumb_url || keptImages[0].image_url
          : editing
            ? editing.thumb_url || editing.image_url
            : '';
        if (!url) throw new Error('no image');
        const r = await fetch(url);
        blob = await r.blob();
      }
      const payload = await blobToBase64Scaled(blob);
      if (!supabase) {
        setDescribeMsg(t.describeNoSupabase);
        return;
      }
      const { data, error } = await supabase.functions.invoke('describe-artwork', {
        body: { ...payload, medium: form.category, excludeId: editing ? editing.id : null },
      });
      if (error) {
        setDescribeMsg(error.message || t.describeError);
        return;
      }
      if (!data || !data.ok) {
        if (data?.detail) {
          setDescribeMsg('Gemini: ' + data.detail);
          return;
        }
        setDescribeMsg(
          data?.error === 'quota'
            ? t.describeQuota
            : data?.error === 'no_key'
              ? t.describeNoKey
              : data?.error === 'unauthorized' || data?.error === 'forbidden'
                ? t.describeNoAccess
                : data?.error === 'too_large'
                  ? t.describeTooLarge
                  : t.describeError,
        );
        return;
      }
      setForm({
        ...form,
        title_ru: data.title_ru || form.title_ru,
        title_en: data.title_en || form.title_en,
        description_ru: data.description_ru || form.description_ru,
        description_en: data.description_en || form.description_en,
      });
    } catch {
      setDescribeMsg(t.describeError);
    } finally {
      setDescribing(false);
    }
  }
  if (!open) return null;
  return (
    <Modal
      open={open}
      label={editing ? t.editWork : t.addWork}
      className="formModal"
      boxClassName="workFormBox"
      onEscape={onClose}
    >
      <button className="closeBtn" aria-label={t.closeWindow} onClick={onClose}>
        ✕
      </button>
      <form className="adminForm workForm workFormLayout" onSubmit={onSubmit}>
        <div className="workFormHead">
          <h2>{editing ? t.editWork : t.addWork}</h2>
          <p className="orderNote">{editing ? workTitle(editing, lang) : t.addWorkSubtitle}</p>
        </div>
        <aside className="workFormPreviewCol">
          <div
            className={
              previewSrc ? 'workFormPreviewBox' : 'workFormPreviewBox workFormPreviewEmpty'
            }
          >
            {previewSrc ? (
              <img alt={editing ? workTitle(editing, lang) : t.photo} src={previewSrc} />
            ) : (
              <>
                <span className="workFormPreviewIcon" aria-hidden="true">
                  🖼️
                </span>
                <span>{t.photoNotChosen}</span>
                <small>{t.photoChosenHint}</small>
              </>
            )}
          </div>
          {editing && (
            <span className="workFormPreviewCap">
              {workTitle(editing, lang)} ·{' '}
              {catName(CATS.find((c) => c.id === editing.category) || CATS[0], lang)}
            </span>
          )}
        </aside>
        <div className="workFormScroll">
          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionMain}</h3>
            <div className="formRow2">
              <label>
                {t.titleRu}
                <input
                  required
                  value={form.title_ru}
                  placeholder={t.titleRuPh}
                  onChange={(e) => setForm({ ...form, title_ru: e.target.value })}
                />
              </label>
              <label>
                {t.titleEn}
                <input
                  value={form.title_en}
                  placeholder={t.titleEnPh}
                  onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                />
              </label>
            </div>
            <div className="formRow2">
              <label>
                {t.category}
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as WorkForm['category'] })
                  }
                >
                  {CATS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {catName(c, lang)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.youtube}
                <input
                  value={form.youtube_url}
                  onChange={(e) => setForm({ ...form, youtube_url: e.target.value })}
                  placeholder={t.youtubePh}
                />
              </label>
            </div>
          </section>
          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionDesc}</h3>
            <div className="formRow2">
              <label>
                {t.descRu}
                <textarea
                  rows={6}
                  value={form.description_ru}
                  placeholder={t.descRuPh}
                  onChange={(e) => setForm({ ...form, description_ru: e.target.value })}
                />
              </label>
              <label>
                {t.descEn}
                <textarea
                  rows={6}
                  value={form.description_en}
                  placeholder={t.descEnPh}
                  onChange={(e) => setForm({ ...form, description_en: e.target.value })}
                />
              </label>
            </div>
          </section>
          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionPublish}</h3>
            <div className="formRow2">
              <label>
                {t.price}
                <input
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder={t.pricePh}
                />
              </label>
              <label>
                {t.status}
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as WorkForm['status'] })
                  }
                >
                  <option value="available">{t.available}</option>
                  <option value="sold">{t.sold}</option>
                  <option value="hidden">{t.hidden}</option>
                </select>
              </label>
            </div>
            <div className="formChecks">
              <label className="formCheck">
                <input
                  type="checkbox"
                  checked={form.is_category_main}
                  onChange={(e) => setForm({ ...form, is_category_main: e.target.checked })}
                />
                {t.categoryMain}
              </label>
              <label className="formCheck">
                <input
                  type="checkbox"
                  checked={form.is_on_main_page}
                  onChange={(e) => setForm({ ...form, is_on_main_page: e.target.checked })}
                />
                {t.onMainPage}
              </label>
            </div>
          </section>
          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionSizes}</h3>
            <div className="formRow2">
              <label>
                {t.widthCm}
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={form.width_cm}
                  onChange={(e) => setForm({ ...form, width_cm: e.target.value })}
                />
              </label>
              <label>
                {t.heightCm}
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={form.height_cm}
                  onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                />
              </label>
            </div>
            <label>
              {t.depthCm}
              <input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                value={form.depth_cm}
                onChange={(e) => setForm({ ...form, depth_cm: e.target.value })}
              />
            </label>
          </section>
          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionPhoto}</h3>
            {totalPhotos > 0 && (
              <div className="workFormPhotos">
                {keptImages.map((im) => (
                  <div className="workFormPhotoItem" key={im.id}>
                    <img src={im.thumb_url || im.image_url} alt="" />
                    <button
                      type="button"
                      className="quiet"
                      onClick={() => onRemoveKept(String(im.id))}
                    >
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
              disabled={describing || !previewSrc}
              onClick={handleDescribe}
            >
              {describing && <span className="btnSpinner" />}
              {describing ? t.describingAi : t.describeAi}
            </button>

            {!previewSrc && <p className="workFormMsg">{t.describeNoPhoto}</p>}
            {describeMsg && <p className="workFormMsg">{describeMsg}</p>}
          </section>
        </div>
        <div className="workFormFooter">
          <button type="submit" className="btnDark" disabled={uploading}>
            {uploading && <span className="btnSpinner" />}
            {uploading ? t.adding : editing ? t.save : t.addWork}
          </button>
          <button type="button" className="btnLight" onClick={onClose}>
            {t.cancelEdit}
          </button>

          {msg && <p className="workFormMsg">{msg}</p>}
        </div>
      </form>
    </Modal>
  );
}
