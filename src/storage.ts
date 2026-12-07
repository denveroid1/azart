// Pure helpers for Supabase Storage paths. Covered by storage.test.ts
// Uploads store files at the BUCKET ROOT (full_<stamp>.jpg / thumb_<stamp>.jpg),
// so the object key is the part after '/paintings/' in the public URL —
// NOT 'paintings/' + key (that would point at paintings/paintings/... and remove() would miss).
export function storagePathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/${STORAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  // Битый % — decodeURIComponent бросает URIError; возвращаем null,
  // как и для любого URL, из которого путь не извлекается.
  let path: string;
  try { path = decodeURIComponent(url.slice(i + marker.length).split('?')[0].split('#')[0]); }
  catch { return null; }
  return path || null;
}
// Работа может иметь до 3 фото (work_images) — их файлы тоже сюда,
// иначе удаление работы оставило бы сирот, а cleanup посчитал бы их чужими.
export function storagePathsForWork(w: {
  image_url?: string;
  thumb_url?: string;
  images?: Array<{ image_url?: string; thumb_url?: string }>;
}): string[] {
  const out: string[] = [];
  const urls: Array<string | undefined> = [w.image_url, w.thumb_url];
  for (const im of w.images || []) urls.push(im.image_url, im.thumb_url);
  for (const u of urls) {
    const p = storagePathFromUrl(u);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

// Отложенная очистка Storage (pending cleanup).
// Удаление — две операции без общей транзакции (PostgreSQL + Storage), поэтому
// идеального порядка нет. Выбран: запись — первой (если DELETE упадёт, работа
// останется с фото), а файлы, не удалившиеся с первого раза, складываются сюда
// и добиваются при следующей загрузке (flush в App.tsx). Хранилище — localStorage;
// тесты передают свой fake-store вторым аргументом (в node localStorage нет).
import {
  PENDING_CLEANUP_STORAGE_KEY as PENDING_KEY,
  STORAGE_BUCKET,
  STORAGE_LIST_LIMIT,
} from './config.ts';

export type PendingStore = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

// localStorage — единственный модуль, который трогает его напрямую.
// Доступ к localStorage в приватном режиме Safari бросает исключение,
// поэтому try/catch для localStorage живёт РОВНО ЗДЕСЬ — остальной код
// пользуется только safeGetItem/safeSetItem/safeRemoveItem
// и никогда не ловит исключения localStorage сам.
export function getLocalStorage(): PendingStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
export function safeGetItem(
  key: string,
  store: PendingStore | null = getLocalStorage(),
): string | null {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}
export function safeSetItem(
  key: string,
  value: string,
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!store) return;
  try {
    store.setItem(key, value);
  } catch { /* localStorage недоступен — запись потеряна, приложение работает дальше */ }
}
export function safeRemoveItem(key: string, store: PendingStore | null = getLocalStorage()): void {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // removeItem не удался (приватный режим Safari, квота): ключ очереди
    // останется, и следующий flush попробует удалить те же файлы ещё раз —
    // remove() отсутствующих ключей безвреден, а сама очередь — best-effort.
  }
}
function readPending(store: PendingStore | null): string[] {
  if (!store) return [];
  const v = safeGetItem(PENDING_KEY, store);
  if (!v) return [];
  try {
    const parsed: unknown = JSON.parse(v);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}
export function queuePendingStorageCleanup(
  paths: string[],
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!paths.length || !store) return;
  safeSetItem(PENDING_KEY, JSON.stringify([...new Set([...readPending(store), ...paths])]), store);
}
export function readPendingStorageCleanup(
  store: PendingStore | null = getLocalStorage(),
): string[] {
  return readPending(store);
}
export function clearPendingStorageCleanup(
  paths: string[],
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!store) return;
  const left = readPending(store).filter(p => !paths.includes(p));
  if (left.length) safeSetItem(PENDING_KEY, JSON.stringify(left), store);
  else safeRemoveItem(PENDING_KEY, store);
}

// Критерий успеха удаления —
// существование файлов, а не длина ответа remove(). storage.remove() может
// вернуть пустой список без ошибки при отсутствии разрешённых для удаления
// объектов, а повторное удаление уже исчезнувшего файла тоже даёт пустой
// ответ — поэтому длина ответа ни о чём не говорит. Подтверждение —
// probeFilesExist ниже (Storage API list()): файл исчез тогда и только
// тогда, когда записи о нём нет. true — файл есть, false — исчез,
// null — ошибка проверки / неизвестно: считаем файл живым, очередь не чистим.
// Используется в removePaintingFiles и flushPendingStorageCleanup (App.tsx).
export function isStorageRemoveComplete(
  paths: string[],
  exists: Array<boolean | null>,
): boolean {
  return exists.length === paths.length && exists.every(e => e === false);
}

// Разбивка файлов по флагу
// существования. false — исчез, всё остальное (true, null при ошибке) — жив.
// Та же логика используется в App.tsx (removePaintingFiles,
// flushPendingStorageCleanup); вынесена сюда, чтобы полный цикл
// очередь -> проверка -> очистка покрывался интеграционным тестом.
export function splitGoneAlive(
  paths: string[],
  exists: Array<boolean | null>,
): { gone: string[]; alive: string[] } {
  const gone: string[] = [];
  const alive: string[] = [];
  paths.forEach((p, i) => { if (exists[i] === false) gone.push(p); else alive.push(p); });
  return { gone, alive };
}

// Разбивка пути файла для list(). Storage list() ищет только внутри
// ОДНОЙ директории: list('', { search: 'legacy/full_1.jpg' }) вложенный файл
// не найдёт — поиск в корне по имени с '/' не совпадает. Поэтому путь делим:
// директория -> в list(), имя файла -> в search + точное сравнение o.name.
// Корневой файл: directory = '' (как раньше).
export function splitStoragePath(p: string): {
  directory: string;
  fileName: string;
} {
  const parts = p.split('/');
  const fileName = parts.pop() || '';
  return { directory: parts.join('/'), fileName };
}
// Проверка существования файлов через Storage API list().
// Вынесена из App.tsx ради тестов: client — структурный тип, в тестах
// передаётся fake-клиент (см. storage.test.ts). Возврат: true — есть,
// false — исчез, null — ошибка проверки / неизвестно (считаем живым).
export type StorageListClient = {
  storage: {
    from: (bucket: string) => {
      list: (
        path: string,
        opts: { limit: number; search: string },
      ) => PromiseLike<{ data: Array<{ name: string }> | null; error: unknown }>;
    };
  };
  // Опционально — реальный supabase-клиент его даёт, fake в тестах нет.
  auth?: { getSession: () => PromiseLike<{ data: { session: unknown } }> };
};
export async function probeFilesExist(
  client: StorageListClient | null,
  paths: string[],
): Promise<Array<boolean | null>> {
  if (!client) return paths.map(() => null);
  // Без сессии list() под RLS возвращает пустой список без ошибки,
  // и живые файлы посчитались бы «исчезнувшими» (например, сессия админа истекла
  // между удалением и проверкой — очередь очистки сбросилась бы). Нет сессии —
  // неизвестно (null): очередь не чистим, сирот подберёт крон.
  if (client.auth) {
    try {
      const { data } = await client.auth.getSession();
      if (!data.session) return paths.map(() => null);
    } catch { return paths.map(() => null); }
  }
  const out: Array<boolean | null> = [];
  for (const p of paths) {
    const { directory, fileName } = splitStoragePath(p);
    if (!fileName) { out.push(null); continue; }
    try {
      const { data, error } = await client.storage
        .from(STORAGE_BUCKET)
        .list(directory, { limit: STORAGE_LIST_LIMIT, search: fileName });
      if (error) { out.push(null); continue; }
      out.push((data || []).some((o) => o.name === fileName));
    } catch { out.push(null); }
  }
  return out;
}
