import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CURRENCY,
  formatPrice,
  normalizeCurrency,
  parsePrice,
} from '@/shared/lib/price.ts';

test('normalizeCurrency: accepts USD/EUR/ILS case-insensitively and falls back to USD', () => {
  assert.equal(normalizeCurrency('usd'), 'USD');
  assert.equal(normalizeCurrency('EUR'), 'EUR');
  assert.equal(normalizeCurrency(' ils '), 'ILS');
  assert.equal(normalizeCurrency('RUB'), DEFAULT_CURRENCY);
  assert.equal(normalizeCurrency(''), DEFAULT_CURRENCY);
  assert.equal(normalizeCurrency(null), DEFAULT_CURRENCY);
});

test('parsePrice: accepts positive integers and turns empty/invalid/non-positive into null', () => {
  assert.equal(parsePrice('200'), 200);
  assert.equal(parsePrice(' 1500 '), 1500);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice('   '), null);
  assert.equal(parsePrice('0'), null);
  assert.equal(parsePrice('-10'), null);
  assert.equal(parsePrice('19.99'), null);
  assert.equal(parsePrice('200$'), null);
  assert.equal(parsePrice('abc'), null);
});

test('formatPrice: formats USD/EUR/ILS cleanly in RU and EN and returns empty for missing values', () => {
  assert.equal(formatPrice(null, 'USD', 'en'), '');
  assert.equal(formatPrice(undefined, 'EUR', 'ru'), '');
  assert.equal(formatPrice(0, 'USD', 'en'), '');
  assert.equal(formatPrice(1250, 'USD', 'en'), '$1,250');
  assert.equal(formatPrice(1250, 'EUR', 'en'), '€1,250');
  assert.equal(formatPrice(1250, 'ILS', 'en'), '₪1,250');
  assert.match(formatPrice(1250, 'USD', 'ru'), /^1\s250\s\$$/);
  assert.match(formatPrice(1250, 'EUR', 'ru'), /^1\s250\s€$/);
  assert.match(formatPrice(1250, 'ILS', 'ru'), /^1\s250\s₪$/);
});
