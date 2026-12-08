// Pure describe-artwork helper: extracts the first JSON object from a Gemini response.
// Gemini often wraps JSON in ```json fences or prefixes it with text,
// so JSON.parse on the entire response will fail.
// Extracted into a separate module for Deno tests (see extract-json.test.ts).
export function extractJson(raw: string): string {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b <= a) return "";
  return raw.slice(a, b + 1);
}
