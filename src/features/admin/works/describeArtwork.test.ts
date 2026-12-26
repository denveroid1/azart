import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDescription,
  describeFailureMessage,
  requestDescription,
  workPhotoSourceUrl,
  type DescribeDeps,
  type DescribeInput,
  type DescribeInvoke,
  type DescribeMessages,
} from '@/features/admin/works/describeArtwork.ts';
import { EMPTY_FORM } from '@/data/works/form.ts';
import type { Work, WorkImage } from '@/shared/core/types.ts';

const T: DescribeMessages = {
  describeNoPhoto: 'NO_PHOTO',
  describeNoSupabase: 'NO_SUPABASE',
  describeError: 'ERROR',
  describeQuota: 'QUOTA',
  describeNoKey: 'NO_KEY',
  describeNoAccess: 'NO_ACCESS',
  describeTooLarge: 'TOO_LARGE',
};

const img = (id: string, image_url: string, thumb_url?: string) =>
  ({ id, work_id: 'w1', image_url, thumb_url }) as WorkImage;
const work = (over: Partial<Work> = {}) =>
  ({ id: 'w1', title_ru: 'Т', category: 'paintings', status: 'available', ...over }) as Work;
const file = (name = 'a.jpg') => new File(['x'], name, { type: 'image/jpeg' });

type Call = { name: string; body: Record<string, unknown> };

function deps(
  answer: { data: unknown; error: { message?: string; context?: unknown } | null } | Error,
  over: Partial<DescribeDeps> = {},
) {
  const calls: Call[] = [];
  const fetched: string[] = [];
  const scaled: Blob[] = [];
  const invoke: DescribeInvoke = async (name, opts) => {
    calls.push({ name, body: opts.body });
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const d: DescribeDeps = {
    invoke,
    fetchBlob: async (url) => {
      fetched.push(url);
      return new Blob(['fetched:' + url]);
    },
    scale: async (blob) => {
      scaled.push(blob);
      return { image: 'BASE64', mimeType: 'image/jpeg' };
    },
    ...over,
  };
  return { d, calls, fetched, scaled };
}

const OK_ANSWER = {
  data: {
    ok: true,
    title_ru: 'Паутина',
    title_en: 'Web',
    description_ru: 'Описание',
    description_en: 'Description',
    style_key: 'landscape',
    tag_keys: ['sea'],
  },
  error: null,
};

const input = (over: Partial<DescribeInput> = {}): DescribeInput => ({
  files: [],
  keptImages: [],
  editing: null,
  category: 'paintings',
  ...over,
});

test('workPhotoSourceUrl: first kept photo (thumb first), else the cover, else empty', () => {
  assert.equal(
    workPhotoSourceUrl([img('1', 'full1', 'thumb1'), img('2', 'full2')], work()),
    'thumb1',
  );
  assert.equal(workPhotoSourceUrl([img('1', 'full1')], work({ thumb_url: 'ct' })), 'full1');
  assert.equal(workPhotoSourceUrl([], work({ image_url: 'cover', thumb_url: 'cthumb' })), 'cthumb');
  assert.equal(workPhotoSourceUrl([], work({ image_url: 'cover' })), 'cover');
  assert.equal(workPhotoSourceUrl([], work()), '');
  assert.equal(workPhotoSourceUrl([], null), '');
});

test('describeFailureMessage: server detail first, then the error code, then the generic text', () => {
  assert.equal(
    describeFailureMessage({ ok: false, detail: 'model overloaded' }, T),
    'Gemini: model overloaded',
  );
  // detail wins even when a code is present
  assert.equal(describeFailureMessage({ error: 'quota', detail: 'x' }, T), 'Gemini: x');
  assert.equal(describeFailureMessage({ error: 'quota' }, T), 'QUOTA');
  assert.equal(describeFailureMessage({ error: 'no_key' }, T), 'NO_KEY');
  assert.equal(describeFailureMessage({ error: 'unauthorized' }, T), 'NO_ACCESS');
  assert.equal(describeFailureMessage({ error: 'forbidden' }, T), 'NO_ACCESS');
  assert.equal(describeFailureMessage({ error: 'too_large' }, T), 'TOO_LARGE');
  assert.equal(describeFailureMessage({ error: 'bad_image' }, T), 'ERROR');
  assert.equal(describeFailureMessage({ error: 'upstream' }, T), 'ERROR');
  for (const nonObject of [null, undefined, 'text', 42]) {
    assert.equal(describeFailureMessage(nonObject, T), 'ERROR');
  }
});

test('applyDescription: generated text fills the fields, empty answers keep the form values', () => {
  const form = {
    ...EMPTY_FORM,
    title_ru: 'Моё',
    title_en: 'Mine',
    description_ru: 'Д',
    description_en: 'D',
  };
  assert.deepEqual(
    applyDescription(form, {
      title_ru: 'A',
      title_en: 'B',
      description_ru: 'C',
      description_en: 'E',
      style_key: '',
      tag_keys: [],
    }),
    { ...form, title_ru: 'A', title_en: 'B', description_ru: 'C', description_en: 'E' },
  );
  assert.deepEqual(
    applyDescription(form, {
      title_ru: '',
      title_en: 'B',
      description_ru: '',
      description_en: '',
      style_key: '',
      tag_keys: [],
    }),
    { ...form, title_en: 'B' },
  );
  assert.deepEqual(form.title_ru, 'Моё', 'the input form is not mutated');
});

test('applyDescription: a returned style replaces the form style, returned tags replace the form tags', () => {
  const form = { ...EMPTY_FORM, style_key: 'abstract', tag_keys: ['flowers'] };
  assert.deepEqual(
    applyDescription(form, {
      title_ru: '',
      title_en: '',
      description_ru: '',
      description_en: '',
      style_key: 'landscape',
      tag_keys: ['sea', 'cat'],
    }),
    { ...form, style_key: 'landscape', tag_keys: ['sea', 'cat'] },
  );
  // no style / no tags returned — the form keeps its own picks
  assert.deepEqual(
    applyDescription(form, {
      title_ru: '',
      title_en: '',
      description_ru: '',
      description_en: '',
      style_key: '',
      tag_keys: [],
    }),
    { ...form },
  );
  assert.deepEqual(form.tag_keys, ['flowers'], 'the input form is not mutated');
});

test('requestDescription: no photo at all — error, nothing is downloaded or sent', async () => {
  const x = deps(OK_ANSWER);
  assert.deepEqual(await requestDescription(input(), x.d, T), {
    kind: 'error',
    message: 'NO_PHOTO',
  });
  assert.equal(x.fetched.length + x.scaled.length + x.calls.length, 0);
  // a work whose cover has no URL counts as "no photo", the same as in the form preview
  assert.deepEqual(await requestDescription(input({ editing: work() }), x.d, T), {
    kind: 'error',
    message: 'NO_PHOTO',
  });
});

test('requestDescription: a newly chosen file is used directly, without downloading', async () => {
  const x = deps(OK_ANSWER);
  const f = file();
  const res = await requestDescription(
    input({ files: [f], keptImages: [img('1', 'full1')], editing: work({ id: 'w9' }) }),
    x.d,
    T,
  );
  assert.equal(res.kind, 'ok');
  assert.equal(x.fetched.length, 0);
  assert.equal(x.scaled[0], f);
  assert.equal(x.calls.length, 1);
  assert.equal(x.calls[0].name, 'describe-artwork');
  assert.deepEqual(x.calls[0].body, {
    image: 'BASE64',
    mimeType: 'image/jpeg',
    medium: 'paintings',
    excludeId: 'w9',
  });
});

test('requestDescription: a stored photo is downloaded (thumb first); a new work sends excludeId null', async () => {
  const x = deps(OK_ANSWER);
  await requestDescription(
    input({ keptImages: [img('1', 'full1', 'thumb1')], editing: work() }),
    x.d,
    T,
  );
  assert.deepEqual(x.fetched, ['thumb1']);

  const y = deps(OK_ANSWER);
  await requestDescription(
    input({ editing: work({ image_url: 'cover' }), category: 'stones' }),
    y.d,
    T,
  );
  assert.deepEqual(y.fetched, ['cover']);
  assert.equal(y.calls[0].body.medium, 'stones');

  const z = deps(OK_ANSWER);
  await requestDescription(input({ files: [file()] }), z.d, T);
  assert.equal(z.calls[0].body.excludeId, null);
});

test('requestDescription: success returns the fields; missing or non-string values become empty', async () => {
  const x = deps(OK_ANSWER);
  assert.deepEqual(await requestDescription(input({ files: [file()] }), x.d, T), {
    kind: 'ok',
    fields: {
      title_ru: 'Паутина',
      title_en: 'Web',
      description_ru: 'Описание',
      description_en: 'Description',
      style_key: 'landscape',
      tag_keys: ['sea'],
    },
  });
  const y = deps({
    data: { ok: true, title_ru: 'Только имя', title_en: 5, description_ru: null },
    error: null,
  });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), y.d, T), {
    kind: 'ok',
    fields: {
      title_ru: 'Только имя',
      title_en: '',
      description_ru: '',
      description_en: '',
      style_key: '',
      tag_keys: [],
    },
  });
  const z = deps({
    data: { ok: true, title_ru: 'T', tag_keys: ['sea', 5, null, 'cat'] },
    error: null,
  });
  const zRes = await requestDescription(input({ files: [file()] }), z.d, T);
  assert.equal(zRes.kind, 'ok');
  if (zRes.kind === 'ok') assert.deepEqual(zRes.fields.tag_keys, ['sea', 'cat']);
});

test('requestDescription: the Edge Function error is shown, with a generic text when it has none', async () => {
  const withMessage = deps({
    data: null,
    error: { message: 'Edge Function returned a non-2xx status code' },
  });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), withMessage.d, T), {
    kind: 'error',
    message: 'Edge Function returned a non-2xx status code',
  });
  const noMessage = deps({ data: null, error: {} });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), noMessage.d, T), {
    kind: 'error',
    message: 'ERROR',
  });
  const withQuotaBody = deps({
    data: null,
    error: {
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(JSON.stringify({ ok: false, error: 'quota' }), { status: 429 }),
    },
  });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), withQuotaBody.d, T), {
    kind: 'error',
    message: 'QUOTA',
  });
  const withDetailBody = deps({
    data: null,
    error: {
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(JSON.stringify({ ok: false, error: 'upstream', detail: 'bad key' }), {
        status: 502,
      }),
    },
  });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), withDetailBody.d, T), {
    kind: 'error',
    message: 'Gemini: bad key',
  });
});

test('requestDescription: answers that are not ok map to the right message', async () => {
  const cases: Array<[unknown, string]> = [
    [{ ok: false, error: 'quota' }, 'QUOTA'],
    [{ ok: false, error: 'no_key' }, 'NO_KEY'],
    [{ ok: false, error: 'unauthorized' }, 'NO_ACCESS'],
    [{ ok: false, error: 'too_large' }, 'TOO_LARGE'],
    [{ ok: false, error: 'bad_image' }, 'ERROR'],
    [{ ok: false, detail: 'Gemini returned non-JSON' }, 'Gemini: Gemini returned non-JSON'],
    [{ error: 'quota' }, 'QUOTA'], // no ok flag at all
    [null, 'ERROR'],
    ['plain text', 'ERROR'],
  ];
  for (const [data, expected] of cases) {
    const x = deps({ data, error: null });
    const res = await requestDescription(input({ files: [file()] }), x.d, T);
    assert.deepEqual(res, { kind: 'error', message: expected }, JSON.stringify(data));
  }
});

test('requestDescription: Supabase not configured — message, nothing is sent', async () => {
  const x = deps(OK_ANSWER, { invoke: null });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), x.d, T), {
    kind: 'error',
    message: 'NO_SUPABASE',
  });
  assert.equal(x.calls.length, 0);
});

test('requestDescription: download, scaling or invoke failures never throw — generic error', async () => {
  const failingFetch = deps(OK_ANSWER, {
    fetchBlob: async () => {
      throw new Error('network');
    },
  });
  assert.deepEqual(
    await requestDescription(input({ keptImages: [img('1', 'full1')] }), failingFetch.d, T),
    { kind: 'error', message: 'ERROR' },
  );
  const failingScale = deps(OK_ANSWER, {
    scale: async () => {
      throw new Error('no canvas');
    },
  });
  assert.deepEqual(await requestDescription(input({ files: [file()] }), failingScale.d, T), {
    kind: 'error',
    message: 'ERROR',
  });
  const failingInvoke = deps(new Error('boom'));
  assert.deepEqual(await requestDescription(input({ files: [file()] }), failingInvoke.d, T), {
    kind: 'error',
    message: 'ERROR',
  });
});
