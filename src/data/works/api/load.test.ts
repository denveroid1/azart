import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorks, loadWorkImages } from './load.ts';
import { URL, makeFake } from './fakeClient.ts';

test('loadWorks: pagination loads all 1,001 gallery records', async () => {
  const f = makeFake();
  for (let i = 0; i < 1001; i++) {
    f.db.gallery.push({
      id: String(i).padStart(4, '0'),
      title_ru: 'Work ' + i,
      category: 'paintings',
      status: 'available',
      sort_order: 1001 - i,
      created_at: new Date(1700000000000 + i).toISOString(),
    });
  }
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, null);
  assert.equal(res.works.length, 1001);
});
test('loadWorks: gallery + photos + settings; photos are linked to works', async () => {
  const f = makeFake();
  f.db.gallery.push({
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    sort_order: 100,
  });
  f.db.gallery.push({
    id: '2',
    title_ru: 'Б',
    category: 'stones',
    status: 'available',
    sort_order: 90,
  });
  f.db.work_images.push({
    id: 'im1',
    work_id: '1',
    image_url: URL,
    thumb_url: URL.replace('full_', 'thumb_'),
    sort_order: 0,
  });
  f.db.site_settings.push({ key: 'about_video_url', value: 'https://youtu.be/abcdefghijk' });
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, null);
  assert.equal(res.imagesFailed, false);
  assert.equal(res.works.length, 2);
  assert.equal(res.works[0].images?.length, 1);
  assert.equal(res.works[1].images?.length, 0);
  assert.equal(res.settings.about_video_url, 'https://youtu.be/abcdefghijk');
  assert.equal(res.settingsError, null);
});
test('loadWorks: gallery error returns galleryError and an empty works list', async () => {
  const f = makeFake();
  f.flags.galleryError = true;
  f.db.gallery.push({ id: '1', title_ru: 'А', category: 'paintings', status: 'available' });
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, 'gallery boom');
  assert.deepEqual(res.works, []);
});
test('loadWorkImages: pagination by 1,000 loads all 1,001 photos', async () => {
  const f = makeFake();
  for (let i = 0; i < 1001; i++)
    f.db.work_images.push({
      id: 'im' + i,
      work_id: '1',
      image_url: URL + i,
      thumb_url: '',
      sort_order: i,
    });
  const res = await loadWorkImages(f.client);
  assert.equal(res.failed, false);
  assert.equal(res.images.length, 1001);
});
test('loadWorkImages: thrown exception returns failed=true and empty list', async () => {
  const f = makeFake();
  f.flags.imagesQueryThrow = true;
  const res = await loadWorkImages(f.client);
  assert.equal(res.failed, true);
  assert.deepEqual(res.images, []);
});
test('loadWorks: thrown work_images or site_settings exception still returns gallery works', async () => {
  const f = makeFake();
  f.db.gallery.push({
    id: '1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    sort_order: 100,
  });
  f.flags.imagesQueryThrow = true;
  f.flags.settingsQueryThrow = true;
  const res = await loadWorks(f.client);
  assert.equal(res.galleryError, null);
  assert.equal(res.works.length, 1);
  assert.equal(res.imagesFailed, true);
  assert.equal(res.works[0].images, undefined);
  assert.equal(res.settingsError, 'site_settings threw');
});
