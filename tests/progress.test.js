// Saved progress with two tabs open: a tab holding an old copy must not erase another tab's wins,
// and a win must not touch the sound setting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_KEY, OLD_STORE_KEY, WON_PREFIX, MUTE_KEY, readProgress, mergeStored, saveWin, saveMuted } from '../src/progress.js';

const FIRST = [{ name: 'Перші кроки' }, { name: 'Двері' }, { name: 'Ключ' }];

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    map: m,
  };
}
const doneIn = (s) => [...readProgress(s, FIRST).done].sort();

test('two tabs that both read an empty save, then both win: both wins survive', () => {
  const s = memoryStorage();
  const tabA = readProgress(s, FIRST);
  const tabB = readProgress(s, FIRST); // read before either tab wrote
  saveWin(s, tabA, 'Двері');
  saveWin(s, tabB, 'Ключ'); // B's write must not be built on B's stale copy
  assert.deepEqual(doneIn(s), ['Двері', 'Ключ']);
  // A write is one key with one value: no read-modify-write of a shared record anywhere.
  assert.deepEqual([...s.map.keys()].sort(), [WON_PREFIX + 'Двері', WON_PREFIX + 'Ключ']);
});

test('a stale tab toggling sound keeps the level another tab just completed', () => {
  const s = memoryStorage();
  const tabA = readProgress(s, FIRST);
  const tabB = readProgress(s, FIRST);
  saveWin(s, tabA, 'Перші кроки');
  saveMuted(s, tabB, true);
  assert.deepEqual(doneIn(s), ['Перші кроки']);
  assert.equal(readProgress(s, FIRST).muted, true);
});

test('a win in a tab that has not seen the other tab\'s mute leaves the mute alone', () => {
  const s = memoryStorage();
  const tabA = readProgress(s, FIRST);
  const tabB = readProgress(s, FIRST); // muted: false in B's memory
  saveMuted(s, tabA, true);
  saveWin(s, tabB, 'Двері');
  assert.equal(readProgress(s, FIRST).muted, true);
  assert.equal(s.getItem(MUTE_KEY), '1');
});

test('mergeStored (the storage event) adds the other tab\'s wins without saving', () => {
  const s = memoryStorage({ [WON_PREFIX + 'Ключ']: '1' });
  const tab = { done: new Set(['Двері']), muted: false };
  mergeStored(s, tab, FIRST);
  assert.deepEqual([...tab.done].sort(), ['Двері', 'Ключ']);
  assert.equal(s.map.size, 1);
});

test('v2 combined saves and v1 saves (level indices) still load, under the new keys', () => {
  const v2 = memoryStorage({ [STORE_KEY]: JSON.stringify({ done: ['Ключ'], muted: true }), [WON_PREFIX + 'Двері']: '1' });
  assert.deepEqual(doneIn(v2), ['Двері', 'Ключ']);
  assert.equal(readProgress(v2, FIRST).muted, true);
  saveMuted(v2, readProgress(v2, FIRST), false);
  assert.equal(readProgress(v2, FIRST).muted, false, 'the sound key wins over the old record');
  const v1 = memoryStorage({ [OLD_STORE_KEY]: JSON.stringify({ done: [0, 2], muted: true }) });
  const p = readProgress(v1, FIRST);
  assert.deepEqual([...p.done], ['Перші кроки', 'Ключ']);
  assert.equal(p.muted, true);
});

test('no storage (blocked or private mode): empty progress, writes do not throw', () => {
  const p = readProgress(null, FIRST);
  assert.equal(p.done.size, 0);
  assert.equal(p.muted, false, 'a game that cannot read its settings still has sound');
  assert.doesNotThrow(() => saveWin(null, p, 'Двері'));
  assert.ok(p.done.has('Двері'), 'the win still counts for this session');
  const full = { getItem: () => null, key: () => null, length: 0, setItem: () => { throw new Error('QuotaExceededError'); } };
  assert.doesNotThrow(() => saveWin(full, p, 'Ключ'));
  assert.doesNotThrow(() => saveMuted(full, p, true));
});
