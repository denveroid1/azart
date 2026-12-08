import { assertEquals } from 'jsr:@std/assert';
import { createCorsHeaders } from './cors.ts';

Deno.test('CORS headers allow POST preflight for browser Edge Function calls', () => {
  assertEquals(createCorsHeaders('POST, OPTIONS'), {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
});

Deno.test('CORS headers can include the cron secret without changing browser defaults', () => {
  assertEquals(
    createCorsHeaders('POST, OPTIONS', ['x-cron-secret'])['Access-Control-Allow-Headers'],
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
  );
});
