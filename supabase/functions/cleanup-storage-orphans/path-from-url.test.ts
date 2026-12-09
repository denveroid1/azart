// Deno tests for pathFromUrl: `deno test supabase/functions/cleanup-storage-orphans/`
import { assertEquals } from 'jsr:@std/assert';
import { pathFromUrl } from './path-from-url.ts';
const BASE = 'https://xyz.supabase.co/storage/v1/object/public/paintings/';
Deno.test('pathFromUrl: full URL -> file path', () => {
  assertEquals(pathFromUrl(BASE + 'full_abc.jpg'), 'full_abc.jpg');
});
Deno.test('pathFromUrl: query and hash are stripped', () => {
  assertEquals(pathFromUrl(BASE + 'thumb_x.jpg?v=2#frag'), 'thumb_x.jpg');
});
Deno.test('pathFromUrl: %20 is decoded', () => {
  assertEquals(pathFromUrl(BASE + 'my%20file.jpg'), 'my file.jpg');
});
Deno.test('pathFromUrl: null/undefined/empty -> null', () => {
  assertEquals(pathFromUrl(null), null);
  assertEquals(pathFromUrl(undefined), null);
  assertEquals(pathFromUrl(''), null);
});
Deno.test('pathFromUrl: URL without /paintings/ -> null', () => {
  assertEquals(pathFromUrl('https://example.com/other/file.jpg'), null);
});
Deno.test('pathFromUrl: empty path after marker -> null', () => {
  assertEquals(pathFromUrl(BASE), null);
});
Deno.test('pathFromUrl: nested directory is preserved', () => {
  assertEquals(pathFromUrl(BASE + 'sub/dir/file.jpg'), 'sub/dir/file.jpg');
});

Deno.test('pathFromUrl: malformed % -> null, not URIError', () => {
  assertEquals(pathFromUrl(BASE + 'bad%2.jpg'), null);
  assertEquals(pathFromUrl(BASE + 'bad%.jpg'), null);
});
