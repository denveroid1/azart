import { assertEquals } from 'jsr:@std/assert';
import { createCorsHeaders } from './cors.ts';

Deno.test('CORS headers reflect an allowlisted browser origin and set Vary: Origin', () => {
  assertEquals(createCorsHeaders('POST, OPTIONS', [], 'https://annazubar.com'), {
    'Access-Control-Allow-Origin': 'https://annazubar.com',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  });
});

Deno.test('CORS headers omit Access-Control-Allow-Origin for disallowed or missing origins', () => {
  const disallowed = createCorsHeaders('POST, OPTIONS', [], 'https://evil.example');
  assertEquals(disallowed['Access-Control-Allow-Origin'], undefined);
  assertEquals(disallowed.Vary, 'Origin');

  const missing = createCorsHeaders('POST, OPTIONS');
  assertEquals(missing['Access-Control-Allow-Origin'], undefined);
});

Deno.test('CORS headers support custom allowlists and extra headers', () => {
  const headers = createCorsHeaders('POST, OPTIONS', ['x-cron-secret'], 'https://preview.example', [
    'https://preview.example/',
  ]);
  assertEquals(headers['Access-Control-Allow-Origin'], 'https://preview.example');
  assertEquals(
    headers['Access-Control-Allow-Headers'],
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
  );
});
