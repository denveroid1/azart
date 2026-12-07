// Форма добавления/редактирования работы: состояние формы,
// редактирование, сохранение. Выделено из useWorks (12.9).
// handleUpload — тонкая обёртка над workUpload.uploadWorkPhotos (12.10):
// здесь только guards (Supabase, imagesFailed), тексты и сброс формы,
// а лимиты, загрузка, транзакция и откат — в чистой функции с тестами.
// Список работ сюда приходит параметром (works) — хук его не владеет,
// после успешного сохранения просит перезагрузку через onSaved (load из useWorks).
// Сеть — только через galleryApi: saveWork + uploadWorkImagePair
// (загрузка пары full+thumb живёт в galleryApi, bucket — только там).
import { useState } from 'react';
import type { Work, WorkForm } from '../types.ts';
import { supabase, isSupabaseConfigured, gallery } from '../supabaseClient.ts';
import { safeRemoveItem } from '../storage.ts';
import { compressImage } from '../image.ts';
import { EMPTY_FORM, workToForm } from '../form.ts';
import { uploadWorkPhotos } from '../workUpload.ts';
import { FORM_DRAFT_STORAGE_KEY } from '../config.ts';
import { notifyUser, errorMessage } from '../errors.ts';

type EditorT = {
  noSupabase: string;
  imagesFailedAlert: string;
  noPhoto: string;
  photosMax: string;
  fileTooBig: string;
  saved: string;
};

export function useWorkEditor({ t, works, imagesFailed, adminCat, onSaved }: {
  t: EditorT;
  works: Work[];
  imagesFailed: boolean;
  adminCat: 'all' | Work['category'];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<Work | null>(null);
  const [form, setForm] = useState<WorkForm>({ ...EMPTY_FORM });
  // До MAX_PHOTOS_PER_WORK фото на работу: files — новые файлы, keptIds — id строк
  // work_images, которые остаются после редактирования (остальные удаляются).
  const [files, setFiles] = useState<File[]>([]);
  const [keptIds, setKeptIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [showForm, setShowForm] = useState(false);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase || !gallery) {
      notifyUser(t.noSupabase);
      return;
    }
    // Редактирование при незагруженных фото заблокировано (см. openEditForm).
    // Новая работа безопасна: у неё ещё нет фото в БД.
    if (imagesFailed && editing) {
      notifyUser(t.imagesFailedAlert);
      return;
    }
    setUploading(true);
    try {
      const res = await uploadWorkPhotos({
        client: gallery,
        form,
        editing,
        works,
        files,
        keptIds,
        compress: compressImage,
      });
      if (!res.ok) {
        if ('reason' in res) {
          notifyUser(
            res.reason === 'noPhoto' ? t.noPhoto
              : res.reason === 'photosMax' ? t.photosMax
              : t.fileTooBig,
          );
        } else {
          notifyUser(errorMessage(res.error));
        }
        return;
      }
      setMsg(t.saved);
      setEditing(null);
      setFiles([]);
      setKeptIds([]);
      setShowForm(false);
      setForm({ ...EMPTY_FORM });
      onSaved();
    } finally {
      setUploading(false);
    }
  }

  function openAddForm() {
    setEditing(null);
    // Чистая форма при каждом открытии; заодно стираем legacy-черновик,
    // если он остался в этом браузере от старых версий.
    safeRemoveItem(FORM_DRAFT_STORAGE_KEY);
    setForm({ ...EMPTY_FORM, category: adminCat === 'all' ? 'paintings' : adminCat });
    setMsg('');
    setFiles([]);
    setKeptIds([]);
    setShowForm(true);
  }

  function openEditForm(w: Work) {
    // Фото не загрузились — форма показала бы «0 фото», а сохранение
    // перезаписало бы весь список. Редактирование заблокировано до перезагрузки.
    if (imagesFailed) {
      notifyUser(t.imagesFailedAlert);
      return;
    }
    setEditing(w);
    setFiles([]);
    setKeptIds((w.images || []).map((im) => String(im.id)));
    setForm(workToForm(w));
    setMsg('');
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setMsg('');
    setFiles([]);
    setKeptIds([]);
  }

  return {
    editing, form, setForm, files, setFiles, keptIds, setKeptIds,
    uploading, msg, showForm,
    handleUpload, openAddForm, openEditForm, closeForm,
  };
}

export type WorkEditorState = ReturnType<typeof useWorkEditor>;
