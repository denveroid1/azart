import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSettings } from './settings.ts';

test('parseSettings: reads about_video_url and ignores everything else', () => {
  assert.deepEqual(parseSettings([{ key: 'about_video_url', value: 'https://youtu.be/abc' }]), {
    about_video_url: 'https://youtu.be/abc',
  });
  assert.deepEqual(parseSettings([{ key: 'other', value: 'x' }]), { about_video_url: '' });
  assert.deepEqual(parseSettings(null), { about_video_url: '' });
});
