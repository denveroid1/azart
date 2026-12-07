// Чистый хелпер describe-artwork: вырезает первый JSON-объект из ответа Gemini.
// Gemini часто оборачивает JSON в ```json- fences или предваряет текстом,
// поэтому JSON.parse напрямую по всему ответу не сработает.
// Вынесен отдельно ради Deno-тестов (см. extract-json.test.ts).
export function extractJson(raw: string): string {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return "";
  return raw.slice(a, b + 1);
}
