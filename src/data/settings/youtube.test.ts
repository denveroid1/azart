import { test } from 'node:test';
import assert from 'node:assert/strict';
import { youtubeIdFromUrl, youtubeEmbedUrl, parseSettings } from '@/data/settings/settings.ts';

test('youtubeIdFromUrl: watch, youtu.be, embed, shorts, bare ID', () => {
  assert.equal(youtubeIdFromUrl('https://www.youtube.com/watch?v=gZAvULA5Ssg'), 'gZAvULA5Ssg');
  assert.equal(youtubeIdFromUrl('https://youtu.be/gZAvULA5Ssg'), 'gZAvULA5Ssg');
  assert.equal(youtubeIdFromUrl('https://www.youtube.com/embed/gZAvULA5Ssg'), 'gZAvULA5Ssg');
  assert.equal(youtubeIdFromUrl('https://www.youtube.com/shorts/gZAvULA5Ssg'), 'gZAvULA5Ssg');
  assert.equal(youtubeIdFromUrl('gZAvULA5Ssg'), 'gZAvULA5Ssg');
  assert.equal(
    youtubeIdFromUrl('https://www.youtube.com/watch?v=gZAvULA5Ssg&t=42s'),
    'gZAvULA5Ssg',
  );
});
test('youtubeIdFromUrl: invalid and empty input -> null', () => {
  assert.equal(youtubeIdFromUrl(''), null);
  assert.equal(youtubeIdFromUrl('   '), null);
  assert.equal(youtubeIdFromUrl('https://example.com/video'), null);
  assert.equal(youtubeIdFromUrl('не ссылка'), null);
});
test('youtubeEmbedUrl: nocookie + rel=0; invalid input -> null', () => {
  assert.equal(
    youtubeEmbedUrl('https://youtu.be/gZAvULA5Ssg'),
    'https://www.youtube-nocookie.com/embed/gZAvULA5Ssg?rel=0',
  );
  assert.equal(youtubeEmbedUrl(''), null);
});

test('youtubeIdFromUrl: strict host and exactly 11 characters', () => {
  // evil.example with youtu.be in the query/path previously passed as a "valid" URL
  assert.equal(youtubeIdFromUrl('https://evil.example/?x=youtu.be/gZAvULA5Ssg'), null);
  assert.equal(youtubeIdFromUrl('https://evil.example/youtu.be/gZAvULA5Ssg'), null);
  assert.equal(youtubeIdFromUrl('https://notyoutube.com/watch?v=gZAvULA5Ssg'), null);
  // Short and long IDs previously produced an empty player without a warning
  assert.equal(youtubeIdFromUrl('https://youtu.be/abc'), null);
  assert.equal(youtubeIdFromUrl('https://youtu.be/gZAvULA5SsgX'), null);
  assert.equal(youtubeIdFromUrl('https://www.youtube.com/watch?v=abc'), null);
  assert.equal(youtubeIdFromUrl('abc'), null);
  assert.equal(youtubeIdFromUrl('gZAvULA5SsgX'), null);
  // Valid cases: nocookie embed, youtu.be with parameters, watch with extra parameters
  assert.equal(
    youtubeIdFromUrl('https://www.youtube-nocookie.com/embed/gZAvULA5Ssg'),
    'gZAvULA5Ssg',
  );
  assert.equal(youtubeIdFromUrl('https://youtu.be/gZAvULA5Ssg?t=42'), 'gZAvULA5Ssg');
  assert.equal(
    youtubeIdFromUrl('https://www.youtube.com/watch?list=PL1&v=gZAvULA5Ssg'),
    'gZAvULA5Ssg',
  );
  assert.equal(youtubeIdFromUrl('https://www.youtube.com/live/gZAvULA5Ssg'), 'gZAvULA5Ssg');
});

test('parseSettings: reads about_video_url and ignores everything else', () => {
  assert.deepEqual(parseSettings([{ key: 'about_video_url', value: 'https://youtu.be/abc' }]), {
    about_video_url: 'https://youtu.be/abc',
  });
  assert.deepEqual(parseSettings([{ key: 'other', value: 'x' }]), { about_video_url: '' });
  assert.deepEqual(parseSettings(null), { about_video_url: '' });
});
