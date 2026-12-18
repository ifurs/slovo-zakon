// The service worker runs on a shared origin (ifurs.github.io hosts other games too):
// activation must delete only this game's older caches and leave sibling games' caches alone.
// Its fetch handler must store only the game itself as the offline start page "./".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ownCache = src.match(/^const CACHE = '([^']+)';$/m)[1];
const SW_URL = 'https://ifurs.github.io/slovo-zakon/sw.js';

class FakeRequest {
  constructor(url, init = {}) { this.url = new URL(url, SW_URL).href; this.mode = init.mode || 'cors'; this.method = 'GET'; }
}
// A Cache keyed by absolute URL; string keys resolve against sw.js like the real Cache API.
class FakeCache {
  constructor() { this.entries = new Map(); }
  #key(k, ignoreSearch) {
    const u = new URL(typeof k === 'string' ? k : k.url, SW_URL);
    if (ignoreSearch) u.search = '';
    return u.href;
  }
  async put(k, res) { this.entries.set(this.#key(k), res); }
  async match(k, opts = {}) {
    if (!opts.ignoreSearch) return this.entries.get(this.#key(k));
    const want = this.#key(k, true);
    for (const [u, res] of this.entries) if (this.#key(u, true) === want) return res;
    return undefined;
  }
}

function loadWorker(initialCaches, net = {}) {
  const store = new Map(initialCaches.map((k) => [k, new FakeCache()]));
  const handlers = {};
  const caches = {
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
    open: async (k) => { if (!store.has(k)) store.set(k, new FakeCache()); return store.get(k); },
  };
  const self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    location: new URL(SW_URL),
  };
  // net.online falsy: every fetch fails; otherwise the response body is the requested path.
  const fetch = async (req) => {
    if (!net.online) throw new Error('offline');
    const body = new URL(req.url).pathname;
    return { ok: true, body, clone() { return this; } };
  };
  vm.runInNewContext(src, { self, caches, URL, Request: FakeRequest, Response: class { constructor(b) { this.body = b; } }, fetch });
  return { store, handlers };
}

async function activate(w) {
  let done;
  w.handlers.activate({ waitUntil: (p) => { done = p; } });
  await done;
}

async function navigate(w, url) {
  let res;
  w.handlers.fetch({ request: new FakeRequest(url, { mode: 'navigate' }), respondWith: (p) => { res = p; } });
  return res;
}

test('activate deletes this game\'s obsolete cache and keeps a sibling game\'s cache', async () => {
  const w = loadWorker([ownCache, 'slovo-zakon-v1', 'kit-abc123', 'those-games-v2']);
  await activate(w);
  assert.deepEqual([...w.store.keys()].sort(), [ownCache, 'kit-abc123', 'those-games-v2'].sort());
});

test('the build\'s cache name keeps the slovo-zakon- prefix the cleanup relies on', () => {
  assert.match(ownCache, /^slovo-zakon-/);
});

test('opening a file other than the game does not replace the offline start page', async () => {
  const w = loadWorker([ownCache], { online: true });
  await navigate(w, './');
  await navigate(w, './style.css');
  const cache = w.store.get(ownCache);
  assert.equal((await cache.match('./')).body, '/slovo-zakon/', 'start page is still the game');
  assert.equal((await cache.match('./style.css')).body, '/slovo-zakon/style.css');
});

test('"./index.html" and "./?query" are stored as the start page', async () => {
  const w = loadWorker([ownCache], { online: true });
  await navigate(w, './index.html');
  assert.equal((await w.store.get(ownCache).match('./')).body, '/slovo-zakon/index.html');
  await navigate(w, './?from=home');
  assert.equal((await w.store.get(ownCache).match('./')).body, '/slovo-zakon/');
});

test('offline, opening the game with a query string gets the cached start page', async () => {
  const w = loadWorker([ownCache], { online: false });
  await w.store.get(ownCache).put('./', { body: 'game' });
  assert.equal((await navigate(w, './?utm=x')).body, 'game');
  assert.equal((await navigate(w, './index.html')).body, 'game');
});
