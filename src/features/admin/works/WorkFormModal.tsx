import { useMemo, useRef, useState } from 'react';
import { CATS, catName, workTitle } from '@/shared/i18n/i18n.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, Work, WorkForm } from '@/shared/core/types.ts';
import type { SiteCurrency } from '@/shared/lib/price.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import Modal from '@/shared/ui/Modal.tsx';
import { applyDescription } from '@/features/admin/works/describeArtwork.ts';
import { useDescribeArtwork } from '@/features/admin/works/useDescribeArtwork.ts';
import { useObjectUrls } from '@/features/admin/works/useObjectUrls.ts';
import { splitDraftPhotos, type DraftPhoto } from '@/features/admin/works/photoDraft.ts';
import PreviewColumn from '@/features/admin/works/workForm/PreviewColumn.tsx';
import PublishSection from '@/features/admin/works/workForm/PublishSection.tsx';
import PhotosSection from '@/features/admin/works/workForm/PhotosSection.tsx';
import { StyleField, TagsField } from '@/features/admin/works/workForm/AttributesSection.tsx';
import { IcoCertificate } from '@/shared/ui/icons.tsx';
import CertificateModal from '@/features/admin/works/CertificateModal.tsx';

// WorkFormModal: add/edit artwork modal styled identically to AdminPanel (1240px, --bg, --navy footer).
export interface WorkFormModalProps {
  open: boolean;
  t: Texts;
  lang: Lang;
  currency: SiteCurrency;
  editing: Work | null;
  allWorks?: Work[];
  form: WorkForm;
  setForm: (f: WorkForm) => void;
  draftPhotos: DraftPhoto[];
  onAddFiles: (files: File[]) => void;
  onMovePhoto: (fromIndex: number, toIndex: number) => void;
  onMovePhotoByUid: (sourceUid: string, targetUid: string) => void;
  onRemovePhoto: (uid: string) => void;
  onTogglePhotoRoom: (uid: string) => void;
  uploading: boolean;
  hasChanges: boolean;
  msg: string;
  vocabulary: VocabularyState;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export default function WorkFormModal(props: WorkFormModalProps) {
  const {
    open,
    t,
    lang,
    currency,
    editing,
    allWorks = [],
    form,
    setForm,
    draftPhotos,
    onAddFiles,
    onMovePhoto,
    onMovePhotoByUid,
    onRemovePhoto,
    onTogglePhotoRoom,
    uploading,
    hasChanges,
    msg,
    vocabulary,
    onSubmit,
    onClose,
  } = props;

  const [certOpen, setCertOpen] = useState(false);
  const ai = useDescribeArtwork(t);
  // Keep the latest form state in a ref so async AI responses never overwrite edits typed meanwhile.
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
      onEscape={() => {
        if (document.querySelector('.coaModal')) return;
        onClose();
      }}
    >
      <form className="adminForm workForm workFormLayout" onSubmit={onSubmit}>
        <div className="workFormHead">
          <div className="workFormHeadText">
            <h2>{editing ? t.editWork : t.addWork}</h2>
            <p className="orderNote">{editing ? workTitle(editing, lang) : t.addWorkSubtitle}</p>
          </div>
          <button type="button" className="closeBtn" aria-label={t.closeWindow} onClick={onClose}>
            ✕
          </button>
        </div>

        <aside className="workFormStudio">
          <PreviewColumn
            t={t}
            lang={lang}
            editing={editing}
            previewSrc={previewSrc}
            category={form.category}
            titleHint={lang === 'ru' ? form.title_ru : form.title_en || form.title_ru}
          />
          <PhotosSection
            t={t}
            draftPhotos={draftPhotos}
            fileUrls={fileUrls}
            onAddFiles={onAddFiles}
            onMovePhoto={onMovePhoto}
            onMovePhotoByUid={onMovePhotoByUid}
            onRemovePhoto={onRemovePhoto}
            onTogglePhotoRoom={onTogglePhotoRoom}
            showRoomToggle={form.category === 'paintings'}
            hasPreview={Boolean(previewSrc)}
            describing={ai.describing}
            describeMessage={ai.message}
            onDescribe={handleDescribe}
          />
          {editing && (
            <div className="workFormCoaRow">
              <button
                type="button"
                className="workFormCoaPill"
                onClick={() => setCertOpen(true)}
                title={t.coaTitle}
              >
                <IcoCertificate />
                <span>{t.coaBtn}</span>
              </button>
            </div>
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
              <StyleField
                t={t}
                lang={lang}
                form={form}
                setForm={setForm}
                entries={vocabulary.entries}
              />
            </div>
            <label>
              {t.youtube}
              <input
                value={form.youtube_url}
                onChange={(e) => setForm({ ...form, youtube_url: e.target.value })}
                placeholder={t.youtubePh}
              />
            </label>
            <TagsField
              t={t}
              lang={lang}
              form={form}
              setForm={setForm}
              entries={vocabulary.entries}
              vocabularyLoading={vocabulary.vocabularyLoading}
              vocabularyError={vocabulary.vocabularyError}
            />
          </section>

          <section className="workFormSection">
            <h3 className="workFormSectionTitle">{t.sectionDesc}</h3>
            <div className="formRow2">
              <label>
                {t.descRu}
                <textarea
                  rows={4}
                  value={form.description_ru}
                  placeholder={t.descRuPh}
                  onChange={(e) => setForm({ ...form, description_ru: e.target.value })}
                />
              </label>
              <label>
                {t.descEn}
                <textarea
                  rows={4}
                  value={form.description_en}
                  placeholder={t.descEnPh}
                  onChange={(e) => setForm({ ...form, description_en: e.target.value })}
                />
              </label>
            </div>
          </section>

          <PublishSection t={t} currency={currency} form={form} setForm={setForm} />
        </div>

        <footer className="workFormFooter">
          <button
            type="submit"
            className="workFormSaveBtn"
            disabled={uploading || (Boolean(editing) && !hasChanges)}
          >
            {uploading && <span className="btnSpinner" />}
            <span>{uploading ? t.adding : editing ? t.save : t.addWork}</span>
          </button>
          <button type="button" className="workFormCancelBtn" onClick={onClose}>
            {t.cancelEdit}
          </button>
          {msg && <p className="workFormMsg">{msg}</p>}
        </footer>
      </form>
      <CertificateModal
        work={certOpen ? editing : null}
        allWorks={allWorks.length ? allWorks : editing ? [editing] : []}
        uiLang={lang}
        t={t}
        onClose={() => setCertOpen(false)}
      />
    </Modal>
  );
}
