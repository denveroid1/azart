// Deno-тесты pathFromUrl: `deno test supabase/functions/cleanup-storage-orphans/`
import { assertEquals } from "jsr:@std/assert";
import { pathFromUrl } from "./path-from-url.ts";
const BASE = "https://xyz.supabase.co/storage/v1/object/public/paintings/";
Deno.test("pathFromUrl: полный URL -> путь файла", () => {
  assertEquals(pathFromUrl(BASE + "full_abc.jpg"), "full_abc.jpg");
});
Deno.test("pathFromUrl: query и hash отрезаются", () => {
  assertEquals(pathFromUrl(BASE + "thumb_x.jpg?v=2#frag"), "thumb_x.jpg");
});
Deno.test("pathFromUrl: %20 декодируется", () => {
  assertEquals(pathFromUrl(BASE + "my%20file.jpg"), "my file.jpg");
});
Deno.test("pathFromUrl: null/undefined/пусто -> null", () => {
  assertEquals(pathFromUrl(null), null);
  assertEquals(pathFromUrl(undefined), null);
  assertEquals(pathFromUrl(""), null);
});
Deno.test("pathFromUrl: URL без /paintings/ -> null", () => {
  assertEquals(pathFromUrl("https://example.com/other/file.jpg"), null);
});
Deno.test("pathFromUrl: пустой путь после маркера -> null", () => {
  assertEquals(pathFromUrl(BASE), null);
});
Deno.test("pathFromUrl: подпапка сохраняется", () => {
  assertEquals(pathFromUrl(BASE + "sub/dir/file.jpg"), "sub/dir/file.jpg");
});

Deno.test("pathFromUrl: битый % -> null, а не URIError", () => {
  assertEquals(pathFromUrl(BASE + "bad%2.jpg"), null);
  assertEquals(pathFromUrl(BASE + "bad%.jpg"), null);
});
