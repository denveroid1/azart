import { assert, assertEquals } from 'jsr:@std/assert';
import { readJsonBody, RequestBodyTooLargeError } from './request-body.ts';

Deno.test('readJsonBody: parses a JSON request within the limit', async () => {
  const request = new Request('https://example.com', {
    method: 'POST',
    body: JSON.stringify({ name: 'Anna' }),
  });
  assertEquals(await readJsonBody(request, 100), { name: 'Anna' });
});

Deno.test('readJsonBody: rejects an oversized Content-Length before reading', async () => {
  const request = new Request('https://example.com', {
    method: 'POST',
    headers: { 'content-length': '100' },
    body: '{}',
  });
  let caught: unknown;
  try {
    await readJsonBody(request, 10);
  } catch (error) {
    caught = error;
  }
  assert(caught instanceof RequestBodyTooLargeError);
});

Deno.test('readJsonBody: rejects oversized chunked bodies without Content-Length', async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"message":"'));
      controller.enqueue(new TextEncoder().encode('this is too large"}'));
      controller.close();
    },
  });
  const request = new Request('https://example.com', { method: 'POST', body });
  let caught: unknown;
  try {
    await readJsonBody(request, 12);
  } catch (error) {
    caught = error;
  }
  assert(caught instanceof RequestBodyTooLargeError);
});

Deno.test('readJsonBody: rejects malformed JSON', async () => {
  const request = new Request('https://example.com', {
    method: 'POST',
    body: '{invalid',
  });
  let caught: unknown;
  try {
    await readJsonBody(request, 100);
  } catch (error) {
    caught = error;
  }
  assert(caught instanceof SyntaxError);
});
