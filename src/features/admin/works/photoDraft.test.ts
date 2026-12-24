import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Work, WorkImage } from '@/shared/core/types.ts';
import { EMPTY_FORM, workToForm } from '@/data/works/form.ts';
import {
  appendDraftFiles,
  createInitialDraftPhotos,
  hasWorkFormChanges,
  moveDraftPhoto,
  moveDraftPhotoByUid,
  removeDraftPhoto,
  splitDraftPhotos,
  toggleDraftPhotoRoom,
} from './photoDraft.ts';

const img = (id: string): WorkImage => ({
  id,
  work_id: 'w1',
  image_url: `https://example.test/${id}.jpg`,
  thumb_url: `https://example.test/${id}_t.jpg`,
});

const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' });

test('photoDraft: initializes kept photos, appends up to max, reorders, and removes', () => {
  const work = {
    id: 'w1',
    title_ru: 'Море',
    category: 'paintings',
    status: 'available',
    images: [img('a'), img('b')],
  } as unknown as Work;

  let draft = createInitialDraftPhotos(work);
  assert.deepEqual(
    draft.map((d) => d.uid),
    ['kept:a', 'kept:b'],
  );

  let seq = 0;
  draft = appendDraftFiles(draft, [file('c.jpg'), file('d.jpg')], 3, () => `n${++seq}`);
  assert.equal(draft.length, 3);
  assert.equal(draft[2].kind, 'new');

  // Move new photo into position 0 (cover)
  draft = moveDraftPhotoByUid(draft, 'n1', 'kept:a');
  assert.deepEqual(
    draft.map((d) => d.uid),
    ['n1', 'kept:a', 'kept:b'],
  );

  // Move kept:b left by 1
  draft = moveDraftPhoto(draft, 2, 1);
  assert.deepEqual(
    draft.map((d) => d.uid),
    ['n1', 'kept:b', 'kept:a'],
  );

  const split = splitDraftPhotos(draft);
  assert.deepEqual(split.keptIds, ['b', 'a']);
  assert.equal(split.files.length, 1);
  assert.equal(split.files[0].name, 'c.jpg');
  assert.deepEqual(split.photoOrder, [
    { kind: 'new', newIndex: 0, showInRoom: true },
    { kind: 'kept', id: 'b', showInRoom: true },
    { kind: 'kept', id: 'a', showInRoom: true },
  ]);
  draft = toggleDraftPhotoRoom(draft, 'kept:b');
  assert.equal(draft[1].showInRoom, false);
  assert.equal(draft[2].showInRoom, true);

  draft = removeDraftPhoto(draft, 'kept:b');
  assert.deepEqual(
    draft.map((d) => d.uid),
    ['n1', 'kept:a'],
  );
});

test('hasWorkFormChanges: detects untouched forms, text edits, tag resets, and photo reordering', () => {
  const work = {
    id: 'w1',
    title_ru: 'Море',
    title_en: 'Sea',
    category: 'paintings',
    status: 'available',
    style_key: 'fluid',
    tag_keys: ['blue', 'water'],
    images: [img('a'), img('b')],
  } as unknown as Work;

  const initialForm = workToForm(work);
  const initialKeptIds = ['a', 'b'];
  const initialDraft = createInitialDraftPhotos(work);

  assert.equal(
    hasWorkFormChanges({
      form: workToForm(work),
      initialForm,
      draftPhotos: initialDraft,
      initialKeptIds,
    }),
    false,
  );

  // Toggling tags into a different order with identical set still counts as unchanged.
  assert.equal(
    hasWorkFormChanges({
      form: { ...initialForm, tag_keys: ['water', 'blue'] },
      initialForm,
      draftPhotos: initialDraft,
      initialKeptIds,
    }),
    false,
  );

  // Editing title marks dirty; reverting back clears dirty.
  assert.equal(
    hasWorkFormChanges({
      form: { ...initialForm, title_ru: 'Море 2' },
      initialForm,
      draftPhotos: initialDraft,
      initialKeptIds,
    }),
    true,
  );

  // Reordering existing photos marks dirty even when text fields are untouched.
  const reordered = moveDraftPhoto(initialDraft, 0, 1);
  assert.equal(
    hasWorkFormChanges({
      form: initialForm,
      initialForm,
      draftPhotos: reordered,
      initialKeptIds,
    }),
    true,
  );

  // Reordering back clears dirty!
  const restored = moveDraftPhoto(reordered, 0, 1);
  assert.equal(
    hasWorkFormChanges({
      form: initialForm,
      initialForm,
      draftPhotos: restored,
      initialKeptIds,
    }),
    false,
  );

  // Adding a new file marks dirty.
  const withNew = appendDraftFiles(initialDraft, [file('new.jpg')], 3, () => 'n1');
  assert.equal(
    hasWorkFormChanges({
      form: initialForm,
      initialForm,
      draftPhotos: withNew,
      initialKeptIds,
    }),
    true,
  );

  // Toggling per-photo room visibility marks dirty; toggling back clears dirty.
  const initialShowInRoom = { a: true, b: true };
  const toggled = toggleDraftPhotoRoom(initialDraft, 'kept:b');
  assert.equal(
    hasWorkFormChanges({
      form: initialForm,
      initialForm,
      draftPhotos: toggled,
      initialKeptIds,
      initialShowInRoom,
    }),
    true,
  );
  assert.equal(
    hasWorkFormChanges({
      form: initialForm,
      initialForm,
      draftPhotos: toggleDraftPhotoRoom(toggled, 'kept:b'),
      initialKeptIds,
      initialShowInRoom,
    }),
    false,
  );

  // Empty new-work form has no changes until touched.
  assert.equal(
    hasWorkFormChanges({
      form: { ...EMPTY_FORM },
      initialForm: { ...EMPTY_FORM },
      draftPhotos: [],
      initialKeptIds: [],
    }),
    false,
  );
});
