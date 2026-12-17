import { useMemo, useRef } from 'react';
import { CATS, catName, workTitle } from '@/shared/i18n/i18n.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work, WorkForm } from '@/shared/core/types.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import Modal from '@/shared/ui/Modal.tsx';
import { useDescribeArtwork } from '@/features/admin/works/useDescribeArtwork.ts';
import { useObjectUrls } from '@/features/admin/works/useObjectUrls.ts';
import PreviewColumn from '@/features/admin/works/workForm/PreviewColumn.tsx';
import PublishSection from '@/features/admin/works/workForm/PublishSection.tsx';
import PhotosSection from '@/features/admin/works/workForm/PhotosSection.tsx';
import AttributesSection from '@/features/admin/works/workForm/AttributesSection.tsx';
import { applyDescription } from '@/features/admin/works/describeArtwork.ts';
import { splitDraftPhotos, type DraftPhoto } from '@/features/admin/works/photoDraft.ts';

// WorkFormModal: ONLY the add/edit form.
export interface WorkFormModalProps {
  open: boolean;
  t: Texts;
  lang: Lang;
  editing: Work | null;
  form: WorkForm;
  setForm: (f: WorkForm) => void;
  draftPhotos: DraftPhoto[];
  onAddFiles: (files: File[]) => void;
  onMovePhoto: (fromIndex: number, toIndex: number) => void;
  onMovePhotoByUid: (sourceUid: string, targetUid: string) => void;
  onRemovePhoto: (uid: string) => void;
  hasChanges: boolean;
  uploading: boolean;
  msg: string;
  vocabulary: Pick<VocabularyState, 'entries' | 'vocabularyLoading' | 'vocabularyError'>;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export default function WorkFormModal(props: WorkFormModalProps) {
  const {
    open,
    t,
    lang,
    editing,
    form,
    setForm,
    draftPhotos,
    onAddFiles,
    onMovePhoto,
    onMovePhotoByUid,
    onRemovePhoto,
    hasChanges,
    uploading,
    msg,
    vocabulary,
    onSubmit,
    onClose,
  } = props;

  const ai = useDescribeArtwork(t);
  // The request takes seconds: take the form as it is when the answer arrives, not as it was at
  // the click, so text typed in the meantime is not overwritten.
  const formRef = useRef(form);
  formRef.current = form;

  const { keptImages, files } = useMemo(() => splitDraftPhotos(draftPhotos), [draftPhotos]);
  const fileUrls = useObjectUrls(files);

  // Preview priority follows the exact draft photo order (slot #1 = cover).
  const firstSlot = draftPhotos[0];
  const previewSrc = !firstSlot
    ? ''
    : firstSlot.kind === 'new'
      ? fileUrls[0] || ''
      : firstSlot.image.thumb_url || firstSlot.image.image_url;

  // AI description uses whichever photo is currently in position #1 (cover).
  const handleDescribe = () =>
    ai.describe(
      {
        files: firstSlot?.kind === 'new' ? [firstSlot.file] : [],
        keptImages: firstSlot?.kind === 'kept' ? [firstSlot.image] : keptImages,
        editing: firstSlot ? editing : null,
        category: form.category,
      },
      (fields) => setForm(applyDescription(formRef.current, fields)),
    );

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
        <PreviewColumn t={t} lang={lang} editing={editing} previewSrc={previewSrc} />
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
          <AttributesSection
            t={t}
            lang={lang}
            form={form}
            setForm={setForm}
            entries={vocabulary.entries}
            vocabularyLoading={vocabulary.vocabularyLoading}
            vocabularyError={vocabulary.vocabularyError}
          />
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
          <PublishSection t={t} form={form} setForm={setForm} />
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
          <PhotosSection
            t={t}
            draftPhotos={draftPhotos}
            fileUrls={fileUrls}
            onAddFiles={onAddFiles}
            onMovePhoto={onMovePhoto}
            onMovePhotoByUid={onMovePhotoByUid}
            onRemovePhoto={onRemovePhoto}
            hasPreview={Boolean(previewSrc)}
            describing={ai.describing}
            describeMessage={ai.message}
            onDescribe={handleDescribe}
          />
        </div>
        <div className="workFormFooter">
          <button
            type="submit"
            className="btnDark"
            disabled={uploading || (Boolean(editing) && !hasChanges)}
          >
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
