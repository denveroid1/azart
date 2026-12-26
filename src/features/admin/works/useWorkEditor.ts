// Add/edit work form: form state, unified ordered draft photos, dirty tracking,
// editing, and saving. Extracted from useWorks (12.9).
import { useMemo, useState } from 'react';
import type { Work, WorkForm } from '@/shared/core/types.ts';
import { isSupabaseConfigured, loadFullSupabase } from '@/data/supabase/publicClient.ts';
import { safeRemoveItem } from '@/shared/lib/localStorage.ts';
import { compressImage } from '@/shared/lib/image.ts';
import { EMPTY_FORM, workToForm } from '@/data/works/form.ts';
import { uploadWorkPhotos } from '@/features/admin/works/workUpload.ts';
import {
  appendDraftFiles,
  createInitialDraftPhotos,
  hasWorkFormChanges,
  moveDraftPhoto,
  moveDraftPhotoByUid,
  removeDraftPhoto,
  splitDraftPhotos,
  toggleDraftPhotoRoom,
  type DraftPhoto,
} from '@/features/admin/works/photoDraft.ts';
import { FORM_DRAFT_STORAGE_KEY, MAX_PHOTOS_PER_WORK } from '@/shared/core/config.ts';
import { notifyUser, errorMessage } from '@/shared/core/errors.ts';

type EditorT = {
  noSupabase: string;
  imagesFailedAlert: string;
  noPhoto: string;
  photosMax: string;
  fileTooBig: string;
  unsupportedImage: string;
  imageProcessFailed: string;
  saved: string;
};

export function useWorkEditor({
  t,
  works,
  imagesFailed,
  adminCat,
  onSaved,
}: {
  t: EditorT;
  works: Work[];
  imagesFailed: boolean;
  adminCat: 'all' | Work['category'];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<Work | null>(null);
  const [form, setForm] = useState<WorkForm>({ ...EMPTY_FORM });
  const [initialForm, setInitialForm] = useState<WorkForm>({ ...EMPTY_FORM });
  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([]);
  const [initialKeptIds, setInitialKeptIds] = useState<string[]>([]);
  const [initialShowInRoom, setInitialShowInRoom] = useState<Record<string, boolean>>({});
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [showForm, setShowForm] = useState(false);

  const { keptIds, files, photoOrder } = useMemo(
    () => splitDraftPhotos(draftPhotos),
    [draftPhotos],
  );

  const hasChanges = useMemo(
    () =>
      hasWorkFormChanges({
        form,
        initialForm,
        draftPhotos,
        initialKeptIds,
        initialShowInRoom,
      }),
    [form, initialForm, draftPhotos, initialKeptIds, initialShowInRoom],
  );

  function addFiles(incoming: File[]) {
    setDraftPhotos((prev) => appendDraftFiles(prev, incoming, MAX_PHOTOS_PER_WORK));
  }

  function movePhoto(fromIndex: number, toIndex: number) {
    setDraftPhotos((prev) => moveDraftPhoto(prev, fromIndex, toIndex));
  }

  function movePhotoByUid(sourceUid: string, targetUid: string) {
    setDraftPhotos((prev) => moveDraftPhotoByUid(prev, sourceUid, targetUid));
  }

  function removePhoto(uid: string) {
    setDraftPhotos((prev) => removeDraftPhoto(prev, uid));
  }
  function togglePhotoRoom(uid: string) {
    setDraftPhotos((prev) => toggleDraftPhotoRoom(prev, uid));
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      notifyUser(t.noSupabase);
      return;
    }
    const { supabase, gallery } = await loadFullSupabase();
    if (!supabase || !gallery) {
      notifyUser(t.noSupabase);
      return;
    }
    // Editing is blocked if photos have not loaded (see openEditForm).
    // Adding a new work is safe: it has no photos in the database yet.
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
        photoOrder,
        compress: compressImage,
      });
      if (!res.ok) {
        if ('reason' in res) {
          notifyUser(
            res.reason === 'noPhoto'
              ? t.noPhoto
              : res.reason === 'photosMax'
                ? t.photosMax
                : res.reason === 'unsupportedImage'
                  ? t.unsupportedImage
                  : t.fileTooBig,
          );
        } else {
          notifyUser(t.imageProcessFailed + errorMessage(res.error));
        }
        return;
      }
      setMsg(t.saved);
      setEditing(null);
      setDraftPhotos([]);
      setInitialKeptIds([]);
      setInitialShowInRoom({});
      setShowForm(false);
      setForm({ ...EMPTY_FORM });
      setInitialForm({ ...EMPTY_FORM });
      onSaved();
    } finally {
      setUploading(false);
    }
  }

  function openAddForm() {
    setEditing(null);
    // Start with a clean form every time; also remove any legacy draft
    // left in this browser by older versions.
    safeRemoveItem(FORM_DRAFT_STORAGE_KEY);
    const nextForm = { ...EMPTY_FORM, category: adminCat === 'all' ? 'paintings' : adminCat };
    setForm(nextForm);
    setInitialForm({ ...nextForm, tag_keys: [...nextForm.tag_keys] });
    setMsg('');
    setDraftPhotos([]);
    setInitialKeptIds([]);
    setInitialShowInRoom({});
    setShowForm(true);
  }

  function openEditForm(w: Work) {
    // If photos failed to load, the form would show "0 photos" and saving
    // would overwrite the entire list. Editing stays blocked until a reload.
    if (imagesFailed) {
      notifyUser(t.imagesFailedAlert);
      return;
    }
    setEditing(w);
    const initialDraft = createInitialDraftPhotos(w);
    const nextForm = workToForm(w);
    setDraftPhotos(initialDraft);
    setInitialKeptIds(
      initialDraft.map((item) => (item.kind === 'kept' ? String(item.image.id) : '')),
    );
    const roomMap: Record<string, boolean> = {};
    for (const item of initialDraft) {
      if (item.kind === 'kept') roomMap[String(item.image.id)] = item.showInRoom;
    }
    setInitialShowInRoom(roomMap);
    setForm(nextForm);
    setInitialForm({ ...nextForm, tag_keys: [...nextForm.tag_keys] });
    setMsg('');
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
    setMsg('');
    setDraftPhotos([]);
    setInitialKeptIds([]);
    setInitialShowInRoom({});
  }

  return {
    editing,
    form,
    setForm,
    draftPhotos,
    addFiles,
    movePhoto,
    movePhotoByUid,
    removePhoto,
    togglePhotoRoom,
    hasChanges,
    uploading,
    msg,
    showForm,
    handleUpload,
    openAddForm,
    openEditForm,
    closeForm,
  };
}

export type WorkEditorState = ReturnType<typeof useWorkEditor>;
