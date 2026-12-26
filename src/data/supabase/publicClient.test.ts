import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicGallery, invokePublicFunctionWith } from '@/data/supabase/publicClient.ts';
import { httpStatusOf } from '@/shared/core/errors.ts';

function captureFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init });
    return handler(url, init);
  };
  return { calls, fetchImpl };
}

test('createPublicGallery builds PostgREST query params for select, order, filters and range', async () => {
  const { calls, fetchImpl } = captureFetch(
    () =>
      new Response(JSON.stringify([{ id: '1' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  const client = createPublicGallery('https://demo.supabase.co/', 'anon-key', fetchImpl);
  const res = await client
    .from('gallery')
    .select('id,title_ru')
    .eq('category', 'paintings')
    .in('status', ['available', 'sold'])
    .order('sort_order', { ascending: false })
    .order('id', { ascending: true })
    .range(10, 19);

  assert.deepEqual(res, { data: [{ id: '1' }], error: null });
  assert.equal(calls.length, 1);
  const parsed = new URL(calls[0].url);
  assert.equal(parsed.pathname, '/rest/v1/gallery');
  assert.equal(parsed.searchParams.get('select'), 'id,title_ru');
  assert.equal(parsed.searchParams.get('category'), 'eq.paintings');
  assert.equal(parsed.searchParams.get('status'), 'in.(available,sold)');
  assert.equal(parsed.searchParams.get('order'), 'sort_order.desc,id.asc');
  assert.equal(parsed.searchParams.get('offset'), '10');
  assert.equal(parsed.searchParams.get('limit'), '10');
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers.apikey, 'anon-key');
  assert.equal(headers.Authorization, 'Bearer anon-key');
});

test('createPublicGallery maybeSingle returns first row or null', async () => {
  const first = captureFetch(() => new Response(JSON.stringify([{ id: 'a' }]), { status: 200 }));
  const c1 = createPublicGallery('https://demo.supabase.co', 'k', first.fetchImpl);
  assert.deepEqual(await c1.from('gallery').select('id').eq('id', 'a').maybeSingle(), {
    data: { id: 'a' },
    error: null,
  });

  const empty = captureFetch(() => new Response(JSON.stringify([]), { status: 200 }));
  const c2 = createPublicGallery('https://demo.supabase.co', 'k', empty.fetchImpl);
  assert.deepEqual(await c2.from('gallery').select('id').eq('id', 'missing').maybeSingle(), {
    data: null,
    error: null,
  });
});

test('createPublicGallery surfaces PostgREST error message on non-2xx responses', async () => {
  const { fetchImpl } = captureFetch(
    () => new Response(JSON.stringify({ message: 'permission denied' }), { status: 403 }),
  );
  const client = createPublicGallery('https://demo.supabase.co', 'k', fetchImpl);
  assert.deepEqual(await client.from('gallery').select('id'), {
    data: null,
    error: { message: 'permission denied' },
  });
});

test('createPublicGallery blocks write methods without calling fetch', async () => {
  const { calls, fetchImpl } = captureFetch(() => new Response('{}', { status: 200 }));
  const client = createPublicGallery('https://demo.supabase.co', 'k', fetchImpl);
  assert.equal(
    (await client.from('gallery').update({ status: 'sold' }).eq('id', '1')).error?.message,
    'Admin client required',
  );
  assert.equal(
    (await client.from('gallery').delete().eq('id', '1')).error?.message,
    'Admin client required',
  );
  assert.equal(
    (await client.from('gallery').upsert([{}], { onConflict: 'id' })).error?.message,
    'Admin client required',
  );
  assert.equal((await client.rpc('reorder_works', {})).error?.message, 'Admin client required');
  assert.equal(calls.length, 0);
});

test('invokePublicFunctionWith handles success and non-2xx responses with error.context', async () => {
  const ok = captureFetch(
    () => new Response(JSON.stringify({ ok: true, email: 'sent' }), { status: 200 }),
  );
  const okRes = await invokePublicFunctionWith(
    'https://demo.supabase.co/',
    'anon-key',
    'send-order-email',
    { body: { name: 'Anna' } },
    ok.fetchImpl,
  );
  assert.deepEqual(okRes, { data: { ok: true, email: 'sent' }, error: null });
  assert.equal(ok.calls[0].url, 'https://demo.supabase.co/functions/v1/send-order-email');

  const fail = captureFetch(
    () => new Response(JSON.stringify({ error: 'turnstile failed' }), { status: 403 }),
  );
  const failRes = await invokePublicFunctionWith(
    'https://demo.supabase.co',
    'anon-key',
    'send-order-email',
    { body: { name: 'Anna' } },
    fail.fetchImpl,
  );
  assert.equal(failRes.data, null);
  assert.equal(httpStatusOf(failRes.error), 403);
  assert.equal(failRes.error instanceof Error ? failRes.error.message : '', 'turnstile failed');
});
