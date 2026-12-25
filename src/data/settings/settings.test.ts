import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeGalleryPageSize,
  normalizeSessionIdleTimeout,
  parseSettings,
} from './settings.ts';

test('parseSettings: reads known settings with safe defaults', () => {
  assert.deepEqual(
    parseSettings([
      { key: 'about_video_url', value: 'https://youtu.be/abc' },
      { key: 'currency', value: 'EUR' },
      { key: 'gallery_page_size', value: '36' },
      { key: 'session_idle_timeout_minutes', value: '60' },
    ]),
    {
      about_video_url: 'https://youtu.be/abc',
      currency: 'EUR',
      gallery_page_size: '36',
      session_idle_timeout_minutes: '60',
    },
  );
  assert.deepEqual(
    parseSettings([
      { key: 'currency', value: 'GBP' },
      { key: 'gallery_page_size', value: '99' },
      { key: 'session_idle_timeout_minutes', value: '999' },
    ]),
    {
      about_video_url: '',
      currency: 'USD',
      gallery_page_size: '24',
      session_idle_timeout_minutes: '30',
    },
  );
  assert.deepEqual(parseSettings([{ key: 'other', value: 'x' }]), {
    about_video_url: '',
    currency: 'USD',
    gallery_page_size: '24',
    session_idle_timeout_minutes: '30',
  });
  assert.deepEqual(parseSettings(null), {
    about_video_url: '',
    currency: 'USD',
    gallery_page_size: '24',
    session_idle_timeout_minutes: '30',
  });
});

test('normalizeGalleryPageSize: accepts allowed presets including 0 (show all)', () => {
  assert.equal(normalizeGalleryPageSize('12'), '12');
  assert.equal(normalizeGalleryPageSize(' 0 '), '0');
  assert.equal(normalizeGalleryPageSize('48'), '48');
  assert.equal(normalizeGalleryPageSize('15'), '24');
  assert.equal(normalizeGalleryPageSize(null), '24');
});

test('normalizeSessionIdleTimeout: accepts allowed presets including 0 (disabled)', () => {
  assert.equal(normalizeSessionIdleTimeout('0'), '0');
  assert.equal(normalizeSessionIdleTimeout(' 15 '), '15');
  assert.equal(normalizeSessionIdleTimeout('120'), '120');
  assert.equal(normalizeSessionIdleTimeout('45'), '30');
  assert.equal(normalizeSessionIdleTimeout(null), '30');
});
