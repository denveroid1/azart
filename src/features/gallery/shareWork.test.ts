import test from 'node:test';
import assert from 'node:assert/strict';
import type { Work } from '@/shared/core/types.ts';
import { buildWorkShareUrl, shareWorkLink } from './shareWork.ts';

function makeWork(overrides: Partial<Work> = {}): Work {
  return {
    id: '42',
    title_ru: 'Морской бриз',
    title_en: 'Sea Breeze',
    description_ru: '',
    description_en: '',
    category: 'paintings',
    price: null,
    status: 'available',
    width_cm: null,
    height_cm: null,
    depth_cm: null,
    image_url: '',
    thumb_url: '',
    youtube_url: '',
    sort_order: 10,
    ...overrides,
  };
}

test('buildWorkShareUrl preserves active canonical work path or falls back to workPath', () => {
  const work = makeWork();
  assert.equal(
    buildWorkShareUrl(work, 'https://azart.example/', '/paintings/42'),
    'https://azart.example/paintings/42',
  );
  assert.equal(
    buildWorkShareUrl(work, 'https://azart.example', '/paintings'),
    'https://azart.example/paintings/sea-breeze',
  );
});

test('shareWorkLink uses navigator.share when supported', async () => {
  let sharedPayload: { title?: string; url?: string } | null = null;
  const result = await shareWorkLink({
    url: 'https://azart.example/paintings/sea-breeze',
    title: 'Sea Breeze',
    navigatorObj: {
      share: async (data) => {
        sharedPayload = data;
      },
    },
  });
  assert.equal(result, 'shared');
  assert.deepEqual(sharedPayload, {
    title: 'Sea Breeze',
    url: 'https://azart.example/paintings/sea-breeze',
  });
});

test('shareWorkLink returns cancelled when user aborts native share sheet', async () => {
  let copied = false;
  const abort = new Error('cancelled');
  abort.name = 'AbortError';
  const result = await shareWorkLink({
    url: 'https://azart.example/paintings/sea-breeze',
    title: 'Sea Breeze',
    navigatorObj: {
      share: async () => {
        throw abort;
      },
      clipboard: {
        writeText: async () => {
          copied = true;
        },
      },
    },
  });
  assert.equal(result, 'cancelled');
  assert.equal(copied, false);
});

test('shareWorkLink falls back to clipboard when share throws non-abort error', async () => {
  let copiedUrl = '';
  const result = await shareWorkLink({
    url: 'https://azart.example/paintings/sea-breeze',
    title: 'Sea Breeze',
    navigatorObj: {
      share: async () => {
        throw new Error('NotAllowedError');
      },
      clipboard: {
        writeText: async (text) => {
          copiedUrl = text;
        },
      },
    },
  });
  assert.equal(result, 'copied');
  assert.equal(copiedUrl, 'https://azart.example/paintings/sea-breeze');
});

test('shareWorkLink uses fallbackCopy when clipboard API fails or is absent', async () => {
  let fallbackUrl = '';
  const result = await shareWorkLink({
    url: 'https://azart.example/paintings/sea-breeze',
    title: 'Sea Breeze',
    navigatorObj: {
      clipboard: {
        writeText: async () => {
          throw new Error('denied');
        },
      },
    },
    fallbackCopy: (text) => {
      fallbackUrl = text;
      return true;
    },
  });
  assert.equal(result, 'copied');
  assert.equal(fallbackUrl, 'https://azart.example/paintings/sea-breeze');
});

test('shareWorkLink returns failed when all share and copy mechanisms fail', async () => {
  const result = await shareWorkLink({
    url: 'https://azart.example/paintings/sea-breeze',
    title: 'Sea Breeze',
    navigatorObj: {},
    fallbackCopy: () => false,
  });
  assert.equal(result, 'failed');
});
