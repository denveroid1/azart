// Deno-тесты extractJson: `deno test supabase/functions/describe-artwork/`
import { assertEquals } from "jsr:@std/assert";
import { extractJson } from "./extract-json.ts";
Deno.test("extractJson: чистый JSON возвращается как есть", () => {
  assertEquals(extractJson('{"title_ru":"Ночь"}'), '{"title_ru":"Ночь"}');
});
Deno.test("extractJson: markdown-fence ```json срезается", () => {
  assertEquals(extractJson('```json\n{"title_ru":"Ночь"}\n```'), '{"title_ru":"Ночь"}');
});
Deno.test("extractJson: текст вокруг JSON срезается", () => {
  assertEquals(extractJson('Вот результат: {"a":1} надеюсь, подойдёт'), '{"a":1}');
});
Deno.test("extractJson: вложенные скобки сохраняются", () => {
  assertEquals(extractJson('{"a":{"b":2}}'), '{"a":{"b":2}}');
});
Deno.test("extractJson: без скобок — пустая строка", () => {
  assertEquals(extractJson('нет никакого json'), '');
  assertEquals(extractJson(''), '');
});
Deno.test("extractJson: незакрытая скобка — пустая строка", () => {
  assertEquals(extractJson('{"a":1'), '');
});
