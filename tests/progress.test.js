// Saved progress with two tabs open: a tab holding an old copy must not erase another tab's wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_KEY, OLD_STORE_KEY, readProgress, mergeStored, writeProgress } from '../src/progress.js';

const FIRST = [{ name: 'Перші кроки' }, { name: 'Двері' }, { name: 'Ключ' }];

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}
const stored = (s) => JSON.parse(s.getItem(STORE_KEY));

test('a stale tab toggling sound keeps the level another tab just completed', () => {
  const s = memoryStorage();
  const tabA = readProgress(s, FIRST);
  const tabB = readProgress(s, FIRST); // opened at the same time, sees no wins
  tabA.done.add('Перші кроки');
  writeProgress(s, tabA, FIRST);
  tabB.muted = true; // tab B toggles sound
  writeProgress(s, tabB, FIRST);
  assert.deepEqual(stored(s), { done: ['Перші кроки'], muted: true });
  assert.ok(tabB.done.has('Перші кроки'), 'tab B now knows about the win too');
});

test('wins in two tabs at once both survive', () => {
  const s = memoryStorage();
  const tabA = readProgress(s, FIRST);
  const tabB = readProgress(s, FIRST);
  tabA.done.add('Двері');
  writeProgress(s, tabA, FIRST);
  tabB.done.add('Ключ');
  writeProgress(s, tabB, FIRST);
  assert.deepEqual(stored(s).done.sort(), ['Двері', 'Ключ']);
});

test('mergeStored (the storage event) adds the other tab\'s wins without saving', () => {
  const s = memoryStorage({ [STORE_KEY]: JSON.stringify({ done: ['Ключ'], muted: false }) });
  const tab = { done: new Set(['Двері']), muted: false };
  mergeStored(s, tab, FIRST);
  assert.deepEqual([...tab.done].sort(), ['Двері', 'Ключ']);
  assert.deepEqual(stored(s).done, ['Ключ']);
});

test('v1 saves (level indices) still load', () => {
  const s = memoryStorage({ [OLD_STORE_KEY]: JSON.stringify({ done: [0, 2], muted: true }) });
  const p = readProgress(s, FIRST);
  assert.deepEqual([...p.done], ['Перші кроки', 'Ключ']);
  assert.equal(p.muted, true);
});

test('no storage (blocked or private mode): empty progress, writes do not throw', () => {
  const p = readProgress(null, FIRST);
  assert.equal(p.done.size, 0);
  p.done.add('Двері');
  assert.doesNotThrow(() => writeProgress(null, p, FIRST));
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.doesNotThrow(() => writeProgress(full, p, FIRST));
});
