import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugifyTitle } from './slug.ts';

test('slugifyTitle: Cyrillic is transliterated, Latin is lowercased', () => {
  assert.equal(slugifyTitle('Морской бриз'), 'morskoj-briz');
  assert.equal(slugifyTitle('Sea Breeze!'), 'sea-breeze');
  assert.equal(slugifyTitle(''), '');
});

test('slugifyTitle: multi-letter and silent letters (ё, ж, щ, ъ, ь, ю, я)', () => {
  assert.equal(slugifyTitle('Ёжик'), 'yozhik');
  assert.equal(slugifyTitle('Щука'), 'schuka');
  assert.equal(slugifyTitle('Подъезд'), 'podezd');
  assert.equal(slugifyTitle('Соль'), 'sol');
  assert.equal(slugifyTitle('Юла и яблоко'), 'yula-i-yabloko');
});

test('slugifyTitle: punctuation and symbols collapse into single hyphens, edges are trimmed', () => {
  assert.equal(slugifyTitle('  --Цветы №5 (2024)!  '), 'tsvety-5-2024');
  assert.equal(slugifyTitle('a___b   c'), 'a-b-c');
  assert.equal(slugifyTitle('!!!'), '');
});

test('slugifyTitle: characters without a Latin form (emoji, CJK, accents) are dropped', () => {
  assert.equal(slugifyTitle('🌸 цветы 🌸'), 'tsvety');
  assert.equal(slugifyTitle('日本語'), '');
  assert.equal(slugifyTitle('Café'), 'caf');
});

test('slugifyTitle: result is at most 80 characters', () => {
  assert.equal(slugifyTitle('a'.repeat(200)).length, 80);
  assert.equal(slugifyTitle('Я'.repeat(100)).length, 80);
});
