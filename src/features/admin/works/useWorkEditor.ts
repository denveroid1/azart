// Add/edit work form: form state,
// editing, and saving. Extracted from useWorks (12.9).
// handleUpload is a thin wrapper around workUpload.uploadWorkPhotos (12.10):
// this file handles only guards (Supabase, imagesFailed), messages, and form reset,
// while limits, uploads, transaction, and rollback live in a tested pure function.
// The work list is passed in as the works parameter; this hook does not own it,
// and requests a reload through onSaved after a successful save (load from useWorks).
// All network access goes through data/works/api: saveWork + uploadWorkImagePair
// (the full+thumb pair upload lives in api/files.ts; the bucket is defined there only).
import { useState } from 'react';
import type { Work, WorkForm } from '@/shared/core/types.ts';
import { supabase, isSupabaseConfigured, gallery } from '@/data/supabase/supabaseClient.ts';
import { safeRemoveItem } from '@/shared/lib/localStorage.ts';
import { compressImage } from '@/shared/lib/image.ts';
import { EMPTY_FORM, workToForm } from '@/data/works/form.ts';
import { uploadWorkPhotos } from '@/features/admin/works/workUpload.ts';
import { FORM_DRAFT_STORAGE_KEY } from '@/shared/core/config.ts';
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
  // Up to MAX_PHOTOS_PER_WORK photos per work: files are new files; keptIds are IDs of
  // work_images rows to keep after editing (the rest are deleted).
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
    // Start with a clean form every time; also remove any legacy draft
    // left in this browser by older versions.
    safeRemoveItem(FORM_DRAFT_STORAGE_KEY);
    setForm({ ...EMPTY_FORM, category: adminCat === 'all' ? 'paintings' : adminCat });
    setMsg('');
    setFiles([]);
    setKeptIds([]);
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
    editing,
    form,
    setForm,
    files,
    setFiles,
    keptIds,
    setKeptIds,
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
