import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderReply,
  defaultReplyTemplate,
  normalizeOrderLang,
  normalizeOrderStatus,
} from './orderReplies.ts';

test('normalizeOrderStatus: accepts known statuses and falls back to new', () => {
  assert.equal(normalizeOrderStatus('new'), 'new');
  assert.equal(normalizeOrderStatus('replied'), 'replied');
  assert.equal(normalizeOrderStatus('done'), 'done');
  assert.equal(normalizeOrderStatus('unknown'), 'new');
  assert.equal(normalizeOrderStatus(undefined), 'new');
});

test('normalizeOrderLang: respects order lang and falls back properly', () => {
  assert.equal(normalizeOrderLang('en', 'ru'), 'en');
  assert.equal(normalizeOrderLang('ru', 'en'), 'ru');
  assert.equal(normalizeOrderLang(undefined, 'en'), 'en');
  assert.equal(normalizeOrderLang('de', 'ru'), 'ru');
});

test('defaultReplyTemplate: custom when no artwork is attached', () => {
  assert.equal(defaultReplyTemplate({ work_id: null, work_title: '' }), 'custom');
  assert.equal(defaultReplyTemplate({ work_id: 'w1', work_title: '' }), 'received');
  assert.equal(defaultReplyTemplate({ work_id: null, work_title: 'Sea' }), 'received');
});

test('buildOrderReply: builds localized RU/EN replies with client name and title', () => {
  const ru = buildOrderReply(
    { name: 'Мария', work_title: 'Закат', message: 'Можно доставку?' },
    'available',
    'ru',
  );
  assert.equal(ru.subject, 'Re: AZart — Закат');
  assert.match(ru.body, /Здравствуйте, Мария!/);
  assert.match(ru.body, /«Закат»/);
  assert.match(ru.body, /в наличии/);
  assert.match(ru.body, /Анна Зубарь, AZart/);

  const en = buildOrderReply({ name: 'Alex', work_title: '', message: '' }, 'custom', 'en');
  assert.equal(en.subject, 'Re: AZart — custom work');
  assert.match(en.body, /Hello Alex!/);
  assert.match(en.body, /preferred size/);

  const soldEn = buildOrderReply({ name: '', work_title: 'Wave' }, 'sold', 'en');
  assert.match(soldEn.body, /Hello!/);
  assert.match(soldEn.body, /"Wave"/);
  assert.match(soldEn.body, /already sold/);
});
