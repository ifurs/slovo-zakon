// The game itself in headless Chromium, driven by the keys a player presses: the victory banner's move
// count after a restart, undoing a restart of a lost board, and another tab's save while the menu is open.
// Needs playwright-core and a cached Chromium (here, or in ~/claude/arcade); skipped when they're missing (CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
function findPlaywright() {
  for (const base of [root, join(homedir(), 'claude/arcade/')]) {
    try { return createRequire(join(base, 'package.json'))('playwright-core'); } catch { /* try the next one */ }
  }
  return null;
}
const pw = findPlaywright();
const skip = pw ? false : 'playwright-core not installed';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
let server, browser, url;
before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = path.endsWith('/') ? path + 'index.html' : path;
    try {
      const body = await readFile(join(root, file));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await pw.chromium.launch();
});
after(async () => {
  await browser?.close();
  await new Promise((r) => (server ? server.close(r) : r()));
});

async function open(ctx) {
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.());
  return page;
}
const keys = async (page, ...codes) => { for (const c of codes) await page.keyboard.press(c); };
const banner = (page) => page.evaluate(() => { const b = document.querySelector('#banner'); return b.hidden ? null : { kind: b.dataset.kind, text: b.querySelector('p')?.textContent }; });

test('one move, restart, the 10-move solution: the banner says «Ходів: 10»', { skip }, async () => {
  const ctx = await browser.newContext();
  const page = await open(ctx);
  await page.evaluate(() => window.__level(0));
  await keys(page, 'ArrowRight', 'KeyR', ...Array(10).fill('ArrowRight'));
  await page.waitForFunction(() => !document.querySelector('#banner').hidden);
  assert.deepEqual(await banner(page), { kind: 'won', text: 'Ходів: 10' });
  await ctx.close();
});

test('lose, restart, undo: the lost board comes back lost, with its banner', { skip }, async () => {
  const ctx = await browser.newContext();
  const page = await open(ctx);
  await page.evaluate(() => window.__level(2)); // «Стіна не вічна»: three steps up push ТИ off the rule
  await keys(page, 'ArrowUp', 'ArrowUp', 'ArrowUp');
  assert.equal((await banner(page))?.kind, 'lost');
  await keys(page, 'KeyR');
  assert.equal(await banner(page), null);
  await keys(page, 'KeyZ');
  assert.equal((await banner(page))?.kind, 'lost', 'the recovery banner is back');
  const g = await page.evaluate(() => ({ lost: window.__game().lost, moves: window.__game().moves }));
  await keys(page, 'ArrowDown');
  assert.ok(g.lost);
  assert.equal(await page.evaluate(() => window.__game().moves), g.moves, 'a lost board takes no moves');
  await ctx.close();
});

test('another tab\'s sound toggle and win leave the menu\'s focused level where it was', { skip }, async () => {
  const ctx = await browser.newContext();
  const a = await open(ctx);
  const b = await open(ctx);
  await keys(a, 'Escape'); // the menu, focused on the current level 1
  await a.evaluate(() => document.querySelector('#level-grid [data-level="2"]').focus());
  const focused = () => a.evaluate(() => document.activeElement?.dataset.level ?? null);
  await keys(b, 'KeyM');
  await a.waitForFunction(() => document.querySelector('#mute').textContent === '🔇');
  assert.equal(await focused(), '2', 'a sound change elsewhere does not move focus');
  await b.evaluate(() => window.__level(0));
  await keys(b, ...Array(10).fill('ArrowRight'));
  await a.waitForFunction(() => document.querySelector('#level-grid [data-level="0"]').classList.contains('done'));
  assert.equal(await focused(), '2', 'a win elsewhere does not move focus');
  assert.equal(await a.evaluate(() => document.querySelector('#level-grid [data-level="3"]').disabled), false, 'the win unlocked level 4 in place');
  await keys(a, 'Enter');
  assert.equal(await a.evaluate(() => window.__game().index), 2, 'Enter opens the level the player had chosen');
  await ctx.close();
});

test('on a phone the level menu keeps «Повернутися до гри» on screen, and a tap on it resumes the same attempt', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const page = await open(ctx);
  await page.evaluate(() => window.__level(0));
  await keys(page, 'ArrowRight', 'ArrowRight');
  await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
  const box = await page.evaluate(() => {
    const r = document.querySelector('#menu-close').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, vh: innerHeight, list: document.querySelector('.menu-inner').scrollHeight };
  });
  assert.ok(box.list > box.vh, 'the level list is longer than the screen (otherwise this proves nothing)');
  assert.ok(box.top >= 0 && box.bottom <= box.vh, `the button is on screen (top ${box.top}, bottom ${box.bottom}, screen ${box.vh})`);
  await page.touchscreen.tap((await page.locator('#menu-close').boundingBox()).x + 20, box.top + (box.bottom - box.top) / 2);
  assert.equal(await page.evaluate(() => document.querySelector('#menu').hidden), true, 'the tap closes the menu');
  assert.equal(await page.evaluate(() => window.__game().moves), 2, 'the attempt goes on where it was');
  await ctx.close();
});

test('on the win banner, Enter on a focused «Скасувати хід» undoes instead of going to the next level', { skip }, async () => {
  const ctx = await browser.newContext();
  const page = await open(ctx);
  await page.evaluate(() => window.__level(0));
  await keys(page, ...Array(10).fill('ArrowRight'));
  await page.waitForFunction(() => !document.querySelector('#banner').hidden);
  await page.evaluate(() => document.querySelector('#banner [data-act=undo]').focus());
  await keys(page, 'Enter');
  const s = await page.evaluate(() => ({ index: window.__game().index, won: window.__game().won, moves: window.__game().moves }));
  assert.deepEqual(s, { index: 0, won: false, moves: 9 }, 'still level 1, one move back');
  await keys(page, ...Array(1).fill('ArrowRight'));
  await page.waitForFunction(() => !document.querySelector('#banner').hidden);
  await keys(page, 'Enter');
  assert.equal(await page.evaluate(() => window.__game().index), 1, 'Enter with the default focus still goes on');
  await ctx.close();
});
