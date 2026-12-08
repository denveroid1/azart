// Сохранение работы с фото: чистая логика handleUpload из useWorkEditor (12.10).
// Хук остался тонкой обёрткой (guards про Supabase + тексты + сброс формы),
// а всё, что можно сломать, живёт здесь и покрыто тестами:
// проверка лимитов, сжатие, загрузка пар full+thumb, одна транзакция
// save_work_with_images, удаление старых фото, откат при ошибке.
//
// compress — параметром: в браузере это настоящий compressImage из image.ts,
// в тестах — подмена, возвращающая файл без canvas/createImageBitmap
// (DOM API в node нет). Клиент — GalleryClient, как в galleryApi:
// реальный SupabaseClient или fake-клиент из теста.
//
// Откат: при любой ошибке после начала загрузки уже загруженные файлы
// чистятся через cleanupUnreferencedUploads — она удаляет только те,
// на которые нет ссылок в work_images. Storage чистим ТОЛЬКО после
// успеха RPC: при падении RPC старые фото остаются и в БД, и в Storage.
import {
  MAX_PHOTOS_PER_WORK,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  IMAGE_FULL_MAX_SIDE_PX,
  IMAGE_FULL_JPEG_QUALITY,
  IMAGE_THUMB_MAX_SIDE_PX,
  IMAGE_THUMB_JPEG_QUALITY,
} from './config.ts';
import {
  saveWork,
  uploadWorkImagePair,
  removePaintingFiles,
  cleanupUnreferencedUploads,
  type GalleryClient,
} from './galleryApi.ts';
import { storagePathsForWork } from './storage.ts';
import { reportWarning } from './errors.ts';
import type { Work, WorkForm } from './types.ts';

// Уникальный «штамп» в имени файла (full_<stamp>.jpg). randomUUID есть во всех
// браузерах на https и на localhost; без него (старый браузер, http) раньше
// брался Date.now() — два файла в одну миллисекунду получали одно имя и затирали
// друг друга. Теперь запасной вариант тоже уникален: время + случайный суффикс.
// Параметр — для теста (подмена crypto без randomUUID).
export function newFileStamp(c: { randomUUID?: () => string } | undefined = globalThis.crypto): string {
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

export type CompressFn = (f: File, maxSide: number, quality: number) => Promise<File>;

export interface WorkUploadInput {
  client: GalleryClient;
  form: WorkForm;
  editing: Work | null;
  works: Work[];
  files: File[];
  keptIds: string[];
  compress: CompressFn;
}

export type WorkUploadResult =
  | { ok: true }
  | { ok: false; reason: 'noPhoto' | 'photosMax' | 'fileTooBig' }
  | { ok: false; error: Error };

export async function uploadWorkPhotos(input: WorkUploadInput): Promise<WorkUploadResult> {
  const { client, form, editing, works, files, keptIds, compress } = input;
  // До MAX_PHOTOS_PER_WORK фото на работу: kept (старые, не удалённые) + files (новые).
  const kept = (editing?.images || []).filter((im) => keptIds.includes(String(im.id)));
  const totalPhotos = kept.length + files.length;
  if (totalPhotos === 0) return { ok: false, reason: 'noPhoto' };
  if (totalPhotos > MAX_PHOTOS_PER_WORK) return { ok: false, reason: 'photosMax' };
  // Размеры — ВСЕХ файлов ДО начала загрузки: раньше проверка была внутри
  // цикла, и если второй файл был больше лимита, первый уже лежал в Storage
  // (его подбирал только крон через 6 часов). Теперь отказ — до единого байта.
  for (const f of files) {
    if (f.size > MAX_UPLOAD_FILE_SIZE_BYTES) return { ok: false, reason: 'fileTooBig' };
  }
  const uploadedPaths: string[] = [];
  try {
    const newImages: Array<{ image_url: string; thumb_url: string }> = [];
    for (const f of files) {
      const full = await compress(f, IMAGE_FULL_MAX_SIDE_PX, IMAGE_FULL_JPEG_QUALITY);
      const thumb = await compress(f, IMAGE_THUMB_MAX_SIDE_PX, IMAGE_THUMB_JPEG_QUALITY);
      const stamp = newFileStamp();
      // Пара full+thumb — в galleryApi.uploadWorkImagePair: bucket только там,
      // литералов 'paintings' для Storage здесь больше нет.
      const up = await uploadWorkImagePair(client, full, thumb, stamp);
      // Пути — ДО проверки ошибки: при падении thumb пара возвращает
      // paths=[full], и если бросить throw раньше push, full останется
      // сиротой в Storage до крона (поймано тестом 12.10.2: bucket был 1, а не 0).
      // Именно для этого uploadWorkImagePair возвращает paths отдельно от error.
      uploadedPaths.push(...up.paths);
      if (up.error) throw up.error;
      newImages.push(...up.images);
    }
    // Обложка = первое фото (kept идут первыми, новые — после них).
    // Обложку из finalImages[0] берёт сервер внутри save_work_with_images.
    const finalImages = [
      ...kept.map((im) => ({ image_url: im.image_url, thumb_url: im.thumb_url || '' })),
      ...newImages,
    ];
    // ОДНА транзакция save_work_with_images — см. galleryApi.saveWork:
    // галерея + флаги + фото, при ошибке RPC в базе не меняется ничего.
    const { error } = await saveWork(client, { form, editing, works, images: finalImages });
    if (error) throw error;
    // Storage чистим ТОЛЬКО после успеха RPC: при падении RPC старые
    // фото остаются и в БД, и в Storage — catch их не трогает.
    const removed = (editing?.images || []).filter((im) => !keptIds.includes(String(im.id)));
    if (removed.length) {
      const toRemove = removed.reduce<string[]>(
        (acc, im) => acc.concat(storagePathsForWork(im)),
        [],
      );
      // Работа уже сохранена в БД. Сбой удаления старых файлов (исключение, а не
      // только false) не должен превращать успех в «ошибку сохранения»: файлы
      // без ссылок подберёт крон cleanup-storage-orphans.
      if (toRemove.length) {
        try {
          await removePaintingFiles(client, toRemove);
        } catch (removeErr) {
          reportWarning('uploadWorkPhotos: старые файлы не удалены, их подберёт крон', removeErr);
        }
      }
    }
    return { ok: true };
  } catch (err) {
    // Файлы чистит отдельная функция — она возвращает false,
    // если проверка ссылок не удалась, и тогда не удаляется ничего.
    // cleanupUnreferencedUploads сама ловит все исключения и возвращает false,
    // поэтому отдельный try/catch здесь не нужен (тест «исключение при откате»).
    if (uploadedPaths.length) await cleanupUnreferencedUploads(client, uploadedPaths);
    return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
  }
}
