// Слой доступа к Supabase для работ галереи: загрузка, сохранение,
// удаление, удаление файлов из Storage. Вынесен из App.tsx.
//
// Клиент — параметром и только структурный тип GalleryClient:
// реальный SupabaseClient ему удовлетворяет, а в тестах передаётся
// fake-клиент (см. galleryApi.test.ts) — как уже сделано для
// probeFilesExist в storage.ts. Никакого импорта supabaseClient здесь:
// модуль не знает, откуда клиент, и не решает, DEMO-режим или нет
// (это решает useWorks: при supabase === null он показывает DEMO).
//
// Импорты — реальные расширения (.ts/.tsx) везде в src: единый стиль.
import { GALLERY_IMAGES_PAGE_SIZE, SORT_ORDER_STEP, STORAGE_BUCKET } from './config.ts';
import { reportError, reportWarning } from './errors.ts';
import { unsafeCast } from './cast.ts';
import { parseSettings, type SiteSettings } from './settings.ts';
import type { Work, WorkForm, WorkImage } from './types.ts';
import { storagePathsForWork, queuePendingStorageCleanup, readPendingStorageCleanup, clearPendingStorageCleanup, isStorageRemoveComplete, splitGoneAlive, probeFilesExist, type PendingStore } from './storage.ts';
import { parseDimension } from './form.ts';

// Минимальный структурный тип: только то, что реально вызывается ниже.
// Postgrest-билдеры supabase-js — thenable, поэтому запросы типизированы
// как PromiseLike, а не Promise: так и реальный клиент, и fake подходят.
// upload здесь НЕТ намеренно: galleryApi ничего не загружает
// (загрузка файлов — в useWorkEditor), а сигнатура upload
// supabase-js (FileBody) несовместима с (file: unknown) и ломала
// присваивание SupabaseClient -> GalleryClient во всём App.
export type DbResult<T> = { data: T | null; error: { message: string } | null };
export interface GalleryQuery extends PromiseLike<DbResult<unknown>> {
  select: (columns: string) => GalleryQuery;
  order: (column: string, opts: { ascending: boolean }) => GalleryQuery;
  range: (from: number, to: number) => GalleryQuery;
  eq: (column: string, value: unknown) => GalleryQuery;
  in: (column: string, values: unknown[]) => GalleryQuery;
  maybeSingle: () => PromiseLike<DbResult<unknown>>;
}
export interface GalleryTableBuilder {
  select: (columns: string) => GalleryQuery;
  update: (values: Record<string, unknown>) => GalleryQuery;
  delete: () => GalleryQuery;
  upsert: (rows: unknown[], opts?: { onConflict: string }) => PromiseLike<DbResult<unknown>>;
}
export interface GalleryStorageBucket {
  upload: (path: string, file: unknown) => PromiseLike<{ error: { message: string } | null }>;
  remove: (paths: string[]) => PromiseLike<{ error: { message: string } | null }>;
  getPublicUrl: (path: string) => { data: { publicUrl: string } };
  list: (path: string, opts: { limit: number; search: string }) => PromiseLike<{ data: Array<{ name: string }> | null; error: unknown }>;
}
export interface GalleryClient {
  from: (table: string) => GalleryTableBuilder;
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { message: string } | null }>;
  storage: { from: (bucket: string) => GalleryStorageBucket };
  auth?: { getSession: () => PromiseLike<{ data: { session: unknown } }> };
}

// Фото работ — отдельной таблицей work_images (до 3 на работу).
// При ошибке возвращается failed + ПУСТОЙ список, а не частичный:
// частичный список опаснее пустого — форма показала бы «0 фото» у части
// работ. При failed редактирование блокируется (imagesFailed).
export async function loadWorkImages(client: GalleryClient): Promise<{ images: WorkImage[]; failed: boolean }> {
  const out: WorkImage[] = [];
  for(let from = 0; ; from += GALLERY_IMAGES_PAGE_SIZE){
    const { data, error } = await client.from('work_images').select('id,work_id,image_url,thumb_url,sort_order').order('sort_order', { ascending: true }).order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, from + GALLERY_IMAGES_PAGE_SIZE - 1);
    if(error){ reportError(error, 'loadWorkImages'); return { images: [], failed: true }; }
    const page = unsafeCast<WorkImage[] | null>(data);
    if(page) out.push(...page);
    if(!page || page.length < GALLERY_IMAGES_PAGE_SIZE) break;
  }
  return { images: out, failed: false };
}

export type LoadWorksResult = { works: Work[]; imagesFailed: boolean; settings: SiteSettings; settingsError: string | null; galleryError: string | null };

// Gallery + work_images + site_settings — параллельно.
// При ошибке gallery — galleryError, works пустой, настройки не трогаем:
// useWorks в этом случае показывает ошибку загрузки и не чистит очередь Storage.
export async function loadWorks(client: GalleryClient): Promise<LoadWorksResult> {
  const [gRes, imgsRes, sRes] = await Promise.all([
    client.from('gallery').select('id,title_ru,title_en,category,description_ru,description_en,price,status,youtube_url,image_url,thumb_url,sort_order,is_category_main,is_on_main_page,created_at,width_cm,height_cm,depth_cm').order('sort_order', { ascending:false }).order('created_at', { ascending:false }),
    loadWorkImages(client),
    client.from('site_settings').select('key,value'),
  ]);
  const { data, error } = gRes;
  if(error){ reportError(error, 'loadWorks'); return { works: [], imagesFailed: imgsRes.failed, settings: parseSettings(null), settingsError: null, galleryError: error.message }; }
  const worksArr = (unsafeCast<Work[]>(data) || []);
  // Фото работ — отдельной таблицей work_images (до 3 на работу).
  // При failed images НЕ трогаем (остаются undefined) — редактирование
  // заблокировано флагом imagesFailed, а не «пустым списком».
  const imgs = imgsRes.images;
  if(imgs.length){
    const byWork = new Map<string, WorkImage[]>();
    for(const im of imgs){ const arr = byWork.get(im.work_id) || []; arr.push(im); byWork.set(im.work_id, arr); }
    for(const w of worksArr) w.images = byWork.get(String(w.id)) || [];
  }
  const settingsError = sRes.error ? sRes.error.message : null;
  if(sRes.error) reportError(sRes.error, 'loadWorks settings');
  return { works: worksArr, imagesFailed: imgsRes.failed, settings: sRes.error ? parseSettings(null) : parseSettings(unsafeCast<Array<{ key: string; value: string }>>(sRes.data)), settingsError, galleryError: null };
}

// Порядок внутри категории: новая работа — max + SORT_ORDER_STEP.
// Редактирование в той же категории сохраняет sort_order;
// смена категории — max + 10 в новой (в старой порядок не пересобирается).
export function computeSortOrder(works: Work[], form: WorkForm, editing: Work | null): number {
  const maxIn = (cat: string) => works.filter(w => w.category === cat).reduce((m, w) => Math.max(m, w.sort_order || 0), 0) || 0;
  const categoryChanged = editing && editing.category !== form.category;
  if(categoryChanged) return maxIn(form.category) + SORT_ORDER_STEP;
  return editing?.sort_order ?? (maxIn(form.category) + SORT_ORDER_STEP);
}

export type SaveWorkInput = { form: WorkForm; editing: Work | null; works: Work[]; images: Array<{ image_url: string; thumb_url: string }> };

// ОДНА транзакция save_work_with_images: галерея + флаги + фото.
// Раньше было две (save_work, потом save_work_images): падение второй
// оставляло обложку новой, а список фото старым, а catch откатывал
// галерею отдельным запросом, который сам мог упасть. Теперь при
// ошибке RPC в базе не меняется ничего — откат в catch не нужен.
// Загрузка файлов в Storage — НЕ здесь: её делает useWorkEditor,
// сюда приходят уже загруженные URL. Обложка = первое фото
// (kept идут первыми, новые — после них); её из images[0] берёт сервер.
export async function saveWork(client: GalleryClient, input: SaveWorkInput): Promise<{ error: Error | null }> {
  const { form, editing, works, images } = input;
  const { error } = await client.rpc('save_work_with_images', {
    p_id: editing?.id ?? null,
    p_title_ru: form.title_ru, p_title_en: form.title_en, p_category: form.category,
    p_description_ru: form.description_ru, p_description_en: form.description_en,
    p_price: form.price, p_status: form.status, p_youtube_url: form.youtube_url,
    p_sort_order: computeSortOrder(works, form, editing),
    p_width_cm: parseDimension(form.width_cm), p_height_cm: parseDimension(form.height_cm), p_depth_cm: parseDimension(form.depth_cm),
    p_is_category_main: form.is_category_main, p_is_on_main_page: form.is_on_main_page,
    p_images: images,
  });
  return { error: error ? new Error(error.message) : null };
}

// Загрузка пары full+thumb для одного фото. Раньше жила в useWorkEditor
// с четырьмя литералами 'paintings' — теперь bucket только здесь,
// через STORAGE_BUCKET. Возвращает загруженные пути отдельно от URL:
// при падении thumb вызывающий код чистит уже загруженный full
// (иначе он оставался сиротой до крона).
export async function uploadWorkImagePair(client: GalleryClient, full: File, thumb: File, stamp: string): Promise<{
  error: Error | null;
  paths: string[];
  images: Array<{ image_url: string; thumb_url: string }>;
}> {
  const bucket = client.storage.from(STORAGE_BUCKET);
  const fullPath = `full_${stamp}.jpg`;
  const up1 = await bucket.upload(fullPath, full);
  if (up1.error) return { error: new Error(up1.error.message), paths: [], images: [] };
  // Регистрируем full СРАЗУ: если thumb упадёт, вызывающий код удалит
  // уже загруженный full в catch — иначе он оставался сиротой.
  const thumbPath = `thumb_${stamp}.jpg`;
  const up2 = await bucket.upload(thumbPath, thumb);
  if (up2.error) return { error: new Error(up2.error.message), paths: [fullPath], images: [] };
  return {
    error: null,
    paths: [fullPath, thumbPath],
    images: [{
      image_url: bucket.getPublicUrl(fullPath).data.publicUrl,
      thumb_url: bucket.getPublicUrl(thumbPath).data.publicUrl,
    }],
  };
}

// Единое удаление файлов из Storage с проверкой результата.
// Отсутствие error — НЕ успех: Storage может вернуть пустой список
// без ошибки. Подтверждаем исчезновение через list() (isStorageRemoveComplete)
// и только тогда считаем удаление успешным. Неподтверждённые файлы уходят
// в отложенную очистку (localStorage) и добиваются при следующей загрузке.
// store — для тестов (fake-store); по умолчанию реальный localStorage через getLocalStorage.
export async function removePaintingFiles(client: GalleryClient, paths: string[], opts: { store?: PendingStore | null } = {}): Promise<boolean> {
  if(!paths.length) return true;
  const { error } = await client.storage.from(STORAGE_BUCKET).remove(paths);
  if(error){ reportWarning('Storage remove failed, queued for retry', { paths, message: error?.message }); queuePendingStorageCleanup(paths, opts.store); return false; }
  const exists = await probeFilesExist(client, paths);
  if(isStorageRemoveComplete(paths, exists)) return true;
  const { alive: stillAlive } = splitGoneAlive(paths, exists);
  reportWarning('Storage remove unverified, queued for retry', { stillAlive, exists });
  queuePendingStorageCleanup(stillAlive, opts.store);
  return false;
}

// Удаление файлов после неудачного сохранения. supabase-js при
// сетевой ошибке НЕ бросает исключение, а возвращает { data: null, error } —
// поэтому error проверяем явно у обоих запросов. Если хотя бы один запрос
// не удался, мы не знаем, есть ли ссылки, и не удаляем ничего: сирот
// подберёт крон. Возвращает false, если проверка не удалась.
export async function cleanupUnreferencedUploads(client: GalleryClient, paths: string[], opts: { store?: PendingStore | null } = {}): Promise<boolean> {
  try {
    const urls = paths.map(p => client.storage.from(STORAGE_BUCKET).getPublicUrl(p).data.publicUrl);
    const r1 = await client.from('work_images').select('image_url').in('image_url', urls);
    const r2 = await client.from('work_images').select('thumb_url').in('thumb_url', urls);
    if(r1.error || r2.error) return false;
    const referenced = new Set([...(unsafeCast<Array<{ image_url: string }> | null>(r1.data) || []).map(r => r.image_url), ...(unsafeCast<Array<{ thumb_url: string }> | null>(r2.data) || []).map(r => r.thumb_url)]);
    const toDelete = paths.filter((_, i) => !referenced.has(urls[i]));
    if(toDelete.length){
      const removed = await removePaintingFiles(client, toDelete, opts);
      if(!removed) return false;
    }
    return true;
  } catch { return false; }
}

// Добиваем файлы, не удалившиеся при прошлых удалениях.
// Сначала отфильтровываем уже исчезнувшие файлы (list()): remove() их не вернёт,
// и без этого фильтра повтор считался бы «неполным» вечно.
// Очередь чистим только после list-подтверждения, что файлы
// действительно исчезли. Без этого запись могла удалиться из очереди,
// хотя файл остался, — и сирота терялась навсегда.
export async function flushPendingStorageCleanup(client: GalleryClient, opts: { store?: PendingStore | null } = {}): Promise<void> {
  const pending = readPendingStorageCleanup(opts.store);
  if(!pending.length) return;
  const preExists = await probeFilesExist(client, pending);
  const { gone, alive } = splitGoneAlive(pending, preExists);
  if(gone.length) clearPendingStorageCleanup(gone, opts.store);
  if(!alive.length) return;
  const { error } = await client.storage.from(STORAGE_BUCKET).remove(alive);
  if(error){ reportWarning('Pending storage cleanup incomplete, will retry next load', { message: error?.message }); return; }
  const postExists = await probeFilesExist(client, alive);
  const { gone: confirmedGone, alive: stillAlive } = splitGoneAlive(alive, postExists);
  if(confirmedGone.length) clearPendingStorageCleanup(confirmedGone, opts.store);
  if(confirmedGone.length < alive.length) reportWarning('Pending storage cleanup unverified, will retry next load', { stillAlive, postExists });
}

// Порядок работ: один RPC reorder_works = одна транзакция — либо весь
// порядок сохранён, либо ничего. Возвращает ошибку БД; оптимистичный
// откат и alert — в useWorks (persistOrder), там же persistSeq-защита.
export async function reorderWorks(client: GalleryClient, orderedIds: string[]): Promise<{ error: Error | null }> {
  const { error } = await client.rpc('reorder_works', { ordered_ids: orderedIds });
  return { error: error ? new Error(error.message) : null };
}

// Удаление одной работы: запись — ПЕРВОЙ. Если DELETE упадёт, работа
// останется с фото (обратный порядок давал хуже: фото удалены,
// запись осталась без изображений). Файлы, не удалившиеся с первого
// раза, уйдут в отложенную очистку (removePaintingFiles).
// Возвращает ошибку БД; при ней useWorks не трогает локальный список.
export async function deleteWork(client: GalleryClient, work: Work): Promise<{ error: Error | null }> {
  const { error } = await client.from('gallery').delete().eq('id', work.id);
  if(error) return { error: new Error(error.message) };
  const files = storagePathsForWork(work);
  if(files.length) await removePaintingFiles(client, files);
  return { error: null };
}

// То же для нескольких работ: один .in()-запрос вместо N delete.
// При ошибке БД ничего не удалено — Storage не трогаем.
export async function deleteWorks(client: GalleryClient, works: Work[]): Promise<{ error: Error | null }> {
  const { error } = await client.from('gallery').delete().in('id', works.map(w => w.id));
  if(error) return { error: new Error(error.message) };
  for(const w of works){
    const files = storagePathsForWork(w);
    if(files.length) await removePaintingFiles(client, files);
  }
  return { error: null };
}
