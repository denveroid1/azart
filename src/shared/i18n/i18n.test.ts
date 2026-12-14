import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T } from '@/shared/i18n/i18n.ts';

// Texts is typeof T.ru, so TypeScript already requires every key of RU to exist in EN where
// T[lang] is used as Texts. These tests make a missing or mistyped translation a plain
// failing test with the key names in the message, and pin the dimension unit.

const ruKeys = Object.keys(T.ru).sort();
const enKeys = Object.keys(T.en).sort();

test('i18n: RU and EN define exactly the same keys', () => {
  assert.deepEqual(
    ruKeys.filter((k) => !enKeys.includes(k)),
    [],
    'keys missing in EN',
  );
  assert.deepEqual(
    enKeys.filter((k) => !ruKeys.includes(k)),
    [],
    'keys missing in RU',
  );
});

test('i18n: a key is a string in both languages or a function in both', () => {
  const ru = T.ru as Record<string, unknown>;
  const en = T.en as Record<string, unknown>;
  const mismatched = ruKeys.filter((k) => typeof ru[k] !== typeof en[k]);
  assert.deepEqual(mismatched, []);
});

test('i18n: no empty text values', () => {
  for (const lang of ['ru', 'en'] as const) {
    const texts = T[lang] as Record<string, unknown>;
    const empty = Object.keys(texts).filter((k) => typeof texts[k] === 'string' && texts[k] === '');
    assert.deepEqual(empty, [], 'empty values in ' + lang);
  }
});

test('i18n: the dimension unit follows the language (regression: it was hardcoded as "см")', () => {
  assert.equal(T.ru.unitCm, 'см');
  assert.equal(T.en.unitCm, 'cm');
});
