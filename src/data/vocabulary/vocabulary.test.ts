import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadVocabulary,
  upsertVocabularyEntry,
  updateVocabularyEntry,
  deleteVocabularyEntry,
  vocabularyKeyFor,
} from './vocabulary.ts';
import { makeFake } from '@/data/works/api/fakeClient.ts';

test('vocabularyKeyFor: slug from the English label, suffix on collision', () => {
  assert.equal(vocabularyKeyFor('Цветы', 'Flowers', new Set()), 'flowers');
  assert.equal(vocabularyKeyFor('Цветы', '', new Set()), 'tsvety');
  assert.equal(vocabularyKeyFor('Цветы', 'Flowers', new Set(['flowers'])), 'flowers-2');
  assert.equal(vocabularyKeyFor('', '', new Set()), 'entry');
});

test('vocabulary: upsert, update, delete round-trip', async () => {
  const f = makeFake();
  const up = await upsertVocabularyEntry(f.client, {
    id: 'attr-1',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  assert.equal(up.error, null);
  let loaded = await loadVocabulary(f.client);
  assert.equal(loaded.error, null);
  assert.equal(loaded.entries.length, 1);
  assert.equal(loaded.entries[0].label_ru, 'Цветы');
  // Same key again: upsert replaces, no duplicate row.
  await upsertVocabularyEntry(f.client, {
    id: 'attr-1',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветочки',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  loaded = await loadVocabulary(f.client);
  assert.equal(loaded.entries.length, 1);
  assert.equal(loaded.entries[0].label_ru, 'Цветочки');
  const upd = await updateVocabularyEntry(f.client, 'attr-1', { is_active: false });
  assert.equal(upd.error, null);
  loaded = await loadVocabulary(f.client);
  assert.equal(loaded.entries[0].is_active, false);
  const del = await deleteVocabularyEntry(f.client, 'attr-1');
  assert.equal(del.error, null);
  loaded = await loadVocabulary(f.client);
  assert.equal(loaded.entries.length, 0);
});

test('vocabulary: deleting an entry strips its key from works, by kind', async () => {
  const f = makeFake();
  await upsertVocabularyEntry(f.client, {
    id: 'attr-1',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  await upsertVocabularyEntry(f.client, {
    id: 'attr-2',
    kind: 'style',
    key: 'landscape',
    label_ru: 'Пейзаж',
    label_en: 'Landscape',
    sort_order: 10,
    is_active: true,
  });
  f.db.gallery.push({
    id: 'w1',
    title_ru: 'А',
    category: 'paintings',
    status: 'available',
    style_key: 'flowers',
    tag_keys: ['flowers', 'sea'],
  });
  f.db.gallery.push({
    id: 'w2',
    title_ru: 'Б',
    category: 'paintings',
    status: 'available',
    style_key: 'landscape',
    tag_keys: ['sea'],
  });
  // Deleting the 'flowers' TAG strips it from tag_keys only: the style_key 'flowers'
  // (a different kind) stays, and the other work is untouched.
  assert.equal((await deleteVocabularyEntry(f.client, 'attr-1')).error, null);
  assert.equal(f.db.gallery[0].style_key, 'flowers');
  assert.deepEqual(f.db.gallery[0].tag_keys, ['sea']);
  assert.equal(f.db.gallery[1].style_key, 'landscape');
  // Deleting the 'landscape' STYLE clears style_key on its work.
  assert.equal((await deleteVocabularyEntry(f.client, 'attr-2')).error, null);
  assert.equal(f.db.gallery[1].style_key, null);
  assert.deepEqual(f.db.gallery[1].tag_keys, ['sea']);
  // Deleting an unknown id is a no-op, not an error.
  assert.equal((await deleteVocabularyEntry(f.client, 'nope')).error, null);
});

test('vocabulary: a failed strip keeps the entry', async () => {
  const f = makeFake();
  await upsertVocabularyEntry(f.client, {
    id: 'attr-1',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  f.flags.rpcError = true;
  assert.equal((await deleteVocabularyEntry(f.client, 'attr-1')).error, 'rpc boom');
  const loaded = await loadVocabulary(f.client);
  assert.equal(loaded.entries.length, 1);
});

test('vocabulary: same key may exist as a style and as a tag', async () => {
  const f = makeFake();
  await upsertVocabularyEntry(f.client, {
    id: 'attr-1',
    kind: 'tag',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  await upsertVocabularyEntry(f.client, {
    id: 'attr-2',
    kind: 'style',
    key: 'flowers',
    label_ru: 'Цветы',
    label_en: 'Flowers',
    sort_order: 10,
    is_active: true,
  });
  const loaded = await loadVocabulary(f.client);
  assert.equal(loaded.error, null);
  assert.equal(loaded.entries.length, 2);
});
