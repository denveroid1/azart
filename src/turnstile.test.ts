import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TURNSTILE_SITE_KEY, loadTurnstileScript, getTurnstileApi, type TurnstileApi } from './turnstile.ts';
import { unsafeCast } from './cast.ts';

type FakeScript = { src: string; async: boolean; defer: boolean; onload: (() => void) | null; onerror: (() => void) | null };
type FakeWin = Window & { turnstile?: TurnstileApi };

function makeEnv() {
  const scripts: FakeScript[] = [];
  const doc = { createElement: (_tag: string) => { const el: FakeScript = { src: '', async: false, defer: false, onload: null, onerror: null }; scripts.push(el); return el; }, head: { appendChild: (_el: unknown) => {} } };
  const win: FakeWin = {} as FakeWin;
  return { scripts, doc: unsafeCast<Document>(doc), win };
}

test('loadTurnstileScript: один script, src/api.js, async+defer, resolve по onload', async () => {
  const { scripts, doc, win } = makeEnv();
  const p = loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
  assert.equal(scripts[0].async, true);
  assert.equal(scripts[0].defer, true);
  scripts[0].onload?.();
  await p;
  await loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 1);
});

test('loadTurnstileScript: onerror -> reject', async () => {
  const { scripts, doc, win } = makeEnv();
  const p = loadTurnstileScript(win, doc);
  scripts[0].onerror?.();
  await assert.rejects(p, /turnstile load failed/);
});

test('loadTurnstileScript: уже загружен -> без script', async () => {
  const { scripts, doc, win } = makeEnv();
  win.turnstile = {} as TurnstileApi;
  await loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 0);
});

test('getTurnstileApi: возвращает window.turnstile или undefined', () => {
  const api: TurnstileApi = { render: () => 'w', reset: () => {}, remove: () => {} };
  const { win } = makeEnv();
  assert.equal(getTurnstileApi(win), undefined);
  win.turnstile = api;
  assert.equal(getTurnstileApi(win), api);
});

test('TURNSTILE_SITE_KEY: под Node (без import.meta.env) импорт не падает, ключ — пустая строка', () => {
  assert.equal(TURNSTILE_SITE_KEY, '');
});
