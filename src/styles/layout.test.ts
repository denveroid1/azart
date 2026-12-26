import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
// Layout is tested against styles/global.css only. Do NOT read App.tsx as a string:
// that test broke whenever JSX was reformatted. The placement of emptyState
// inside the catPage section is verified by visual QA and typecheck, not by a string-based test.
function readCssWithImports(filePath: string): string {
  const baseDir = path.dirname(filePath);
  return readFileSync(filePath, 'utf-8').replace(/@import\s+['"](.+?)['"];/g, (_m, rel: string) =>
    readCssWithImports(path.join(baseDir, rel)),
  );
}

const css = readCssWithImports(path.join(dir, 'global.css'));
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
