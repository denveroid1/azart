import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGalleryPageSize, parseSettings } from './settings.ts';

test('parseSettings: reads about_video_url, currency, and gallery_page_size with safe defaults', () => {
  assert.deepEqual(
    parseSettings([
      { key: 'about_video_url', value: 'https://youtu.be/abc' },
      { key: 'currency', value: 'EUR' },
      { key: 'gallery_page_size', value: '36' },
    ]),
    {
      about_video_url: 'https://youtu.be/abc',
      currency: 'EUR',
      gallery_page_size: '36',
    },
  );
  assert.deepEqual(
    parseSettings([
      { key: 'currency', value: 'GBP' },
      { key: 'gallery_page_size', value: '99' },
    ]),
    {
      about_video_url: '',
      currency: 'USD',
      gallery_page_size: '24',
    },
  );
  assert.deepEqual(parseSettings([{ key: 'other', value: 'x' }]), {
    about_video_url: '',
    currency: 'USD',
    gallery_page_size: '24',
  });
  assert.deepEqual(parseSettings(null), {
    about_video_url: '',
    currency: 'USD',
    gallery_page_size: '24',
  });
});

test('normalizeGalleryPageSize: accepts allowed presets including 0 (show all)', () => {
  assert.equal(normalizeGalleryPageSize('12'), '12');
  assert.equal(normalizeGalleryPageSize(' 0 '), '0');
  assert.equal(normalizeGalleryPageSize('48'), '48');
  assert.equal(normalizeGalleryPageSize('15'), '24');
  assert.equal(normalizeGalleryPageSize(null), '24');
});
