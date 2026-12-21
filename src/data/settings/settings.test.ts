import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSettings } from './settings.ts';

test('parseSettings: reads about_video_url and currency, defaults currency to USD, ignores unknown keys', () => {
  assert.deepEqual(
    parseSettings([
      { key: 'about_video_url', value: 'https://youtu.be/abc' },
      { key: 'currency', value: 'EUR' },
    ]),
    {
      about_video_url: 'https://youtu.be/abc',
      currency: 'EUR',
    },
  );
  assert.deepEqual(parseSettings([{ key: 'currency', value: 'GBP' }]), {
    about_video_url: '',
    currency: 'USD',
  });
  assert.deepEqual(parseSettings([{ key: 'other', value: 'x' }]), {
    about_video_url: '',
    currency: 'USD',
  });
  assert.deepEqual(parseSettings(null), { about_video_url: '', currency: 'USD' });
});
