// Deno tests for extractJson: `deno test supabase/functions/describe-artwork/`
import { assertEquals } from 'jsr:@std/assert';
import { extractJson } from './extract-json.ts';
Deno.test('extractJson: plain JSON is returned unchanged', () => {
  assertEquals(extractJson('{"title_ru":"Ночь"}'), '{"title_ru":"Ночь"}');
});
Deno.test('extractJson: markdown ```json fence is stripped', () => {
  assertEquals(extractJson('```json\n{"title_ru":"Ночь"}\n```'), '{"title_ru":"Ночь"}');
});
Deno.test('extractJson: surrounding text is stripped', () => {
  assertEquals(extractJson('Вот результат: {"a":1} надеюсь, подойдёт'), '{"a":1}');
});
Deno.test('extractJson: nested braces are preserved', () => {
  assertEquals(extractJson('{"a":{"b":2}}'), '{"a":{"b":2}}');
});
Deno.test('extractJson: no braces returns an empty string', () => {
  assertEquals(extractJson('нет никакого json'), '');
  assertEquals(extractJson(''), '');
});
Deno.test('extractJson: unclosed brace returns an empty string', () => {
  assertEquals(extractJson('{"a":1'), '');
});
