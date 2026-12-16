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
