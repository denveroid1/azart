import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_FORM, workToForm, parseDimension } from '@/data/works/form.ts';
import type { Work } from '@/shared/core/types.ts';

test('EMPTY_FORM: blank form', () => {
  assert.deepEqual(EMPTY_FORM, {
    title_ru: '',
    title_en: '',
    category: 'paintings',
    description_ru: '',
    description_en: '',
    price: '',
    status: 'available',
    youtube_url: '',
    width_cm: '',
    height_cm: '',
    depth_cm: '',
    is_category_main: false,
    is_on_main_page: false,
    style_key: '',
    tag_keys: [],
  });
});

const WORK: Work = {
  id: '7',
  title_ru: 'Т',
  title_en: 'E',
  category: 'stones',
  description_ru: 'Д',
  description_en: 'D',
  price: '100',
  status: 'sold',
  youtube_url: 'https://youtu.be/abcdefghijk',
  width_cm: 12.5,
  height_cm: null,
  depth_cm: undefined,
  is_category_main: true,
  is_on_main_page: false,
  style_key: 'fluid-art',
  tag_keys: ['flowers', 'sea'],
};

test('workToForm: numbers become strings; null/undefined become empty strings', () => {
  assert.deepEqual(workToForm(WORK), {
    title_ru: 'Т',
    title_en: 'E',
    category: 'stones',
    description_ru: 'Д',
    description_en: 'D',
    price: '100',
    status: 'sold',
    youtube_url: 'https://youtu.be/abcdefghijk',
    width_cm: '12.5',
    height_cm: '',
    depth_cm: '',
    is_category_main: true,
    is_on_main_page: false,
    style_key: 'fluid-art',
    tag_keys: ['flowers', 'sea'],
  });
});

test('workToForm: empty work maps to EMPTY_FORM field by field', () => {
  const f = workToForm({ id: 'x', title_ru: '', category: 'paintings', status: 'available' });
  assert.deepEqual(f, { ...EMPTY_FORM, category: 'paintings', status: 'available' });
});

test('parseDimension: comma, empty, zero, negative, invalid input', () => {
  assert.equal(parseDimension('1,5'), 1.5);
  assert.equal(parseDimension('2'), 2);
  assert.equal(parseDimension(''), null);
  assert.equal(parseDimension('  '), null);
  assert.equal(parseDimension('0'), null);
  assert.equal(parseDimension('-3'), null);
  assert.equal(parseDimension('abc'), null);
});
