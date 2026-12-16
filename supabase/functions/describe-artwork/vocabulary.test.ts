// Deno tests for the describe-artwork vocabulary helper: `deno test supabase/functions/describe-artwork/`
import { assertEquals } from 'jsr:@std/assert';
import { buildVocabularyBlock, sanitizeAttributes, type VocabularyEntry } from './vocabulary.ts';

const ENTRIES: VocabularyEntry[] = [
  { kind: 'style', key: 'landscape', label_ru: 'Пейзаж', label_en: 'Landscape' },
  { kind: 'style', key: 'abstract', label_ru: 'Абстракция', label_en: 'Abstract' },
  { kind: 'tag', key: 'sea', label_ru: 'Море', label_en: 'Sea' },
  { kind: 'tag', key: 'flowers', label_ru: 'Цветы', label_en: 'Flowers' },
  { kind: 'tag', key: 'cat', label_ru: 'Кот', label_en: 'Cat' },
];

Deno.test('buildVocabularyBlock: styles and tags listed with keys and labels', () => {
  const block = buildVocabularyBlock(ENTRIES);
  assertEquals(block.includes('landscape — Пейзаж / Landscape'), true);
  assertEquals(block.includes('sea — Море / Sea'), true);
  assertEquals(block.includes('style_key'), true);
  assertEquals(block.includes('tag_keys'), true);
});

Deno.test('buildVocabularyBlock: empty vocabulary gives an empty block', () => {
  assertEquals(buildVocabularyBlock([]), '');
});

Deno.test('sanitizeAttributes: valid keys pass, unknown and wrong-kind keys are dropped', () => {
  assertEquals(
    sanitizeAttributes({ style_key: 'landscape', tag_keys: ['sea', 'flowers'] }, ENTRIES),
    { style_key: 'landscape', tag_keys: ['sea', 'flowers'] },
  );
  // a tag key is not a valid style, and a style key is not a valid tag
  assertEquals(sanitizeAttributes({ style_key: 'sea', tag_keys: ['landscape'] }, ENTRIES), {
    style_key: '',
    tag_keys: [],
  });
  // an invented key is dropped, the valid one survives
  assertEquals(
    sanitizeAttributes({ style_key: 'no-such-style', tag_keys: ['sea', 'no-such-tag'] }, ENTRIES),
    { style_key: '', tag_keys: ['sea'] },
  );
});

Deno.test('sanitizeAttributes: duplicates are removed, tags are capped at three', () => {
  assertEquals(
    sanitizeAttributes(
      { style_key: 'landscape', tag_keys: ['sea', 'sea', 'flowers', 'cat', 'sea'] },
      ENTRIES,
    ),
    { style_key: 'landscape', tag_keys: ['sea', 'flowers', 'cat'] },
  );
});

Deno.test('sanitizeAttributes: non-string and non-array values become empty', () => {
  assertEquals(sanitizeAttributes({ style_key: 5, tag_keys: 'sea' }, ENTRIES), {
    style_key: '',
    tag_keys: [],
  });
  assertEquals(sanitizeAttributes({}, ENTRIES), { style_key: '', tag_keys: [] });
  assertEquals(
    sanitizeAttributes({ style_key: 'landscape', tag_keys: [1, null, 'sea'] }, ENTRIES),
    { style_key: 'landscape', tag_keys: ['sea'] },
  );
});
