import type { Work, WorkForm, WorkImage } from '@/shared/core/types.ts';

export type DraftPhoto =
  | { kind: 'kept'; uid: string; image: WorkImage; showInRoom: boolean }
  | { kind: 'new'; uid: string; file: File; showInRoom: boolean };

export type UploadPhotoOrderItem =
  | { kind: 'kept'; id: string; showInRoom: boolean }
  | { kind: 'new'; newIndex: number; showInRoom: boolean };

let uidSeq = 0;

export function nextDraftPhotoUid(): string {
  uidSeq += 1;
  return `new:${uidSeq}`;
}

export function createInitialDraftPhotos(work: Work | null): DraftPhoto[] {
  if (!work?.images?.length) return [];
  return work.images.map((image) => ({
    kind: 'kept',
    uid: `kept:${String(image.id)}`,
    image,
    showInRoom: image.show_in_room !== false,
  }));
}

export function appendDraftFiles(
  current: DraftPhoto[],
  incoming: File[],
  maxPhotos: number,
  makeUid: () => string = nextDraftPhotoUid,
): DraftPhoto[] {
  const room = maxPhotos - current.length;
  if (room <= 0 || incoming.length === 0) return current;
  const added: DraftPhoto[] = incoming.slice(0, room).map((file) => ({
    kind: 'new',
    uid: makeUid(),
    file,
    showInRoom: true,
  }));
  return [...current, ...added];
}

export function moveDraftPhoto(
  items: DraftPhoto[],
  fromIndex: number,
  toIndex: number,
): DraftPhoto[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveDraftPhotoByUid(
  items: DraftPhoto[],
  sourceUid: string,
  targetUid: string,
): DraftPhoto[] {
  if (!sourceUid || !targetUid || sourceUid === targetUid) return items;
  const fromIndex = items.findIndex((item) => item.uid === sourceUid);
  const toIndex = items.findIndex((item) => item.uid === targetUid);
  return moveDraftPhoto(items, fromIndex, toIndex);
}

export function removeDraftPhoto(items: DraftPhoto[], uid: string): DraftPhoto[] {
  return items.filter((item) => item.uid !== uid);
}

export function toggleDraftPhotoRoom(items: DraftPhoto[], uid: string): DraftPhoto[] {
  return items.map((item) => (item.uid === uid ? { ...item, showInRoom: !item.showInRoom } : item));
}

export function splitDraftPhotos(items: DraftPhoto[]): {
  keptImages: WorkImage[];
  keptIds: string[];
  files: File[];
  photoOrder: UploadPhotoOrderItem[];
} {
  const keptImages: WorkImage[] = [];
  const keptIds: string[] = [];
  const files: File[] = [];
  const photoOrder: UploadPhotoOrderItem[] = [];

  for (const item of items) {
    if (item.kind === 'kept') {
      const id = String(item.image.id);
      keptImages.push(item.image);
      keptIds.push(id);
      photoOrder.push({ kind: 'kept', id, showInRoom: item.showInRoom });
    } else {
      const newIndex = files.length;
      files.push(item.file);
      photoOrder.push({ kind: 'new', newIndex, showInRoom: item.showInRoom });
    }
  }

  return { keptImages, keptIds, files, photoOrder };
}

function sameTagKeys(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

export function hasWorkFormChanges(args: {
  form: WorkForm;
  initialForm: WorkForm;
  draftPhotos: DraftPhoto[];
  initialKeptIds: string[];
  initialShowInRoom?: Record<string, boolean>;
}): boolean {
  const { form, initialForm, draftPhotos, initialKeptIds, initialShowInRoom } = args;

  const textFieldsChanged =
    form.title_ru !== initialForm.title_ru ||
    form.title_en !== initialForm.title_en ||
    form.category !== initialForm.category ||
    form.description_ru !== initialForm.description_ru ||
    form.description_en !== initialForm.description_en ||
    form.price !== initialForm.price ||
    form.status !== initialForm.status ||
    form.youtube_url !== initialForm.youtube_url ||
    form.width_cm !== initialForm.width_cm ||
    form.height_cm !== initialForm.height_cm ||
    form.depth_cm !== initialForm.depth_cm ||
    form.is_category_main !== initialForm.is_category_main ||
    form.is_on_main_page !== initialForm.is_on_main_page ||
    form.style_key !== initialForm.style_key ||
    !sameTagKeys(form.tag_keys, initialForm.tag_keys);

  if (textFieldsChanged) return true;

  if (draftPhotos.some((item) => item.kind === 'new')) return true;

  const currentKept = draftPhotos.filter(
    (item): item is Extract<DraftPhoto, { kind: 'kept' }> => item.kind === 'kept',
  );

  if (currentKept.length !== initialKeptIds.length) return true;
  if (currentKept.some((item, idx) => String(item.image.id) !== initialKeptIds[idx])) return true;
  if (initialShowInRoom) {
    return currentKept.some((item) => {
      const id = String(item.image.id);
      return item.showInRoom !== (initialShowInRoom[id] ?? true);
    });
  }
  return false;
}
