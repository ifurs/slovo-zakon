// The activate handler runs on a shared origin (ifurs.github.io hosts other games too):
// it must delete only this game's older caches and leave sibling games' caches alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ownCache = src.match(/^const CACHE = '([^']+)';$/m)[1];

function loadWorker(initialCaches) {
  const store = new Map(initialCaches.map((k) => [k, new Map()]));
  const handlers = {};
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
    open: async (k) => { if (!store.has(k)) store.set(k, new Map()); return store.get(k); },
  };
  const self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    location: { origin: 'https://ifurs.github.io' },
  };
  vm.runInNewContext(src, { self, caches, URL, Request: class {}, Response: class {}, fetch: async () => { throw new Error('offline'); } });
  return { store, handlers };
}

async function activate(w) {
  let done;
  w.handlers.activate({ waitUntil: (p) => { done = p; } });
  await done;
}

test('activate deletes this game\'s obsolete cache and keeps a sibling game\'s cache', async () => {
  const w = loadWorker([ownCache, 'slovo-zakon-v1', 'kit-abc123', 'those-games-v2']);
  await activate(w);
  assert.deepEqual([...w.store.keys()].sort(), [ownCache, 'kit-abc123', 'those-games-v2'].sort());
});

test('the build\'s cache name keeps the slovo-zakon- prefix the cleanup relies on', () => {
  assert.match(ownCache, /^slovo-zakon-/);
});
