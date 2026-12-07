import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
// Вёрстка тестируется только по styles.css. App.tsx как строку НЕ читаем:
// такой тест ломался от любого переформатирования JSX. Размещение emptyState
// внутри секции catPage проверяется визуальным QA и typecheck, а не строковым тестом.
const css = readFileSync(path.join(dir, 'styles.css'), 'utf-8');
function rule(selector: string): string {
  const m = css.match(new RegExp(`\\.${selector}\\s*\\{[^}]*\\}`, 's'));
  assert.ok(m, `${selector} rule exists`);
  return m[0];
}
test('layout: catPage has its own 1240 container', () => {
  const r = rule('catPage');
  assert.match(r, /max-width\s*:\s*1240px/);
  assert.match(r, /margin\s*:[^;}]*auto/);
});
test('layout: catPage adds no side padding (no double 24px offset)', () => {
  const r = rule('catPage');
  assert.doesNotMatch(r, /padding[^:]*:[^;}]*24px/);
});
test('layout: emptyState is not wider than the catPage container', () => {
  const r = rule('emptyState');
  assert.match(r, /max-width\s*:\s*1240px/);
});
