import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TURNSTILE_SITE_KEY,
  loadTurnstileScript,
  getTurnstileApi,
  type TurnstileApi,
} from '@/features/orders/turnstile.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';

type FakeScript = {
  src: string;
  async: boolean;
  defer: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  remove: () => void;
};
type FakeWin = Window & { turnstile?: TurnstileApi };

function makeEnv() {
  const scripts: FakeScript[] = [];
  const doc = {
    createElement: (_tag: string) => {
      const el: FakeScript = {
        src: '',
        async: false,
        defer: false,
        onload: null,
        onerror: null,
        remove: () => {},
      };
      scripts.push(el);
      return el;
    },
    head: { appendChild: (_el: unknown) => {} },
  };
  const win: FakeWin = {} as FakeWin;
  return { scripts, doc: unsafeCast<Document>(doc), win };
}

test('loadTurnstileScript: one script, src/api.js, async+defer, resolves onload', async () => {
  const { scripts, doc, win } = makeEnv();
  const p = loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 1);
  assert.equal(
    scripts[0].src,
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  );
  assert.equal(scripts[0].async, true);
  assert.equal(scripts[0].defer, true);
  scripts[0].onload?.();
  await p;
  await loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 1);
});

test('loadTurnstileScript: onerror -> reject and a later call retries', async () => {
  const { scripts, doc, win } = makeEnv();
  const first = loadTurnstileScript(win, doc);
  scripts[0].onerror?.();
  await assert.rejects(first, /turnstile load failed/);

  const second = loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 2);
  scripts[1].onload?.();
  await second;
});

test('loadTurnstileScript: already loaded -> no script added', async () => {
  const { scripts, doc, win } = makeEnv();
  win.turnstile = {} as TurnstileApi;
  await loadTurnstileScript(win, doc);
  assert.equal(scripts.length, 0);
});

test('getTurnstileApi: returns window.turnstile or undefined', () => {
  const api: TurnstileApi = { render: () => 'w', reset: () => {}, remove: () => {} };
  const { win } = makeEnv();
  assert.equal(getTurnstileApi(win), undefined);
  win.turnstile = api;
  assert.equal(getTurnstileApi(win), api);
});

test('TURNSTILE_SITE_KEY: Node import does not fail without import.meta.env; key is an empty string', () => {
  assert.equal(TURNSTILE_SITE_KEY, '');
});
