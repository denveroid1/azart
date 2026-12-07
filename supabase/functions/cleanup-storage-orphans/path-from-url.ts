// Чистый хелпер cleanup-storage-orphans: путь файла в бакете paintings из URL.
// Вынесен отдельно ради Deno-тестов (см. path-from-url.test.ts).
// Возвращает null, если из URL путь не извлекается: такой URL не должен
// помешать очистке (иначе живой файл могли бы удалить как «сироту»).
export function pathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = "/paintings/";
  const i = url.indexOf(marker);
  if (i < 0) return null;
  // Битый % в URL ронял decodeURIComponent с URIError и обрывал
  // всю очистку. Комментарий обещал null для такого URL — теперь так и есть.
  let p: string;
  try { p = decodeURIComponent(url.slice(i + marker.length).split("?")[0].split("#")[0]); }
  catch { return null; }
  return p || null;
}
