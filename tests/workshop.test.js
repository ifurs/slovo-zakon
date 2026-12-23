// The level editor and shared links in headless Chromium: a level is built, solved, shared and opened by touch
// on a phone screen, and by mouse on a desktop one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { skip, startGame, stopGame, load } from './browser-env.js';
import { TILES, encodeLevel, decodeLevel, codeFromHash, linkFor } from '../src/share.js';
import { MAX_OWN, OWN_PREFIX } from '../src/own.js';
import { WORDS } from '../src/engine.js';
import { PROP_HELP } from '../src/workshop.js';

let browser, url, folderUrl;
before(async () => { ({ browser, url, folderUrl } = await startGame()); });
after(stopGame);

const PHONE = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
const SMALL = { title: 'Їжак і яблуко', w: 5, h: 5, cells: 'H=1..' + 'A=2..' + '.....' + 'h...a' + '.....' };
const V2_SAVE = { 'slovo-zakon:v2': JSON.stringify({ done: ['Перші кроки', 'Слова теж важать'], muted: true }), 'slovo-zakon:won:Стіна не вічна': '1' };

/** A page with no errors allowed: script errors, console errors (the CSP reports there) and dialogs all count. */
async function open(ctx, address) {
  const page = await ctx.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  page.on('dialog', (d) => { page.problems.push(`dialog: ${d.message()}`); d.dismiss(); });
  await load(page, address);
  return page;
}
const progressKeys = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.startsWith('slovo-zakon:own:')).sort()));
const ownRecords = (page) => page.evaluate((p) => Object.entries(localStorage).filter(([k]) => k.startsWith(p)).map(([, v]) => JSON.parse(v)), OWN_PREFIX);
const seed = (ctx, entries) => ctx.addInitScript((e) => { if (!localStorage.length) for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);

/** Page coordinates of a cell's centre on the editor's board (the renderer centres whole-pixel tiles). */
async function cell(page, x, y) {
  return page.evaluate(([x, y]) => {
    const r = document.querySelector('#ed-board').parentElement.getBoundingClientRect();
    const w = +document.querySelector('#ed-w').textContent, h = +document.querySelector('#ed-h').textContent;
    const pad = Math.min(r.width, r.height) < 520 ? 3 : 12;
    const t = Math.max(12, Math.floor(Math.min((r.width - pad * 2) / w, (r.height - pad * 2) / h)));
    return { x: r.left + Math.floor((r.width - t * w) / 2) + (x + 0.5) * t, y: r.top + Math.floor((r.height - t * h) / 2) + (y + 0.5) * t, t };
  }, [x, y]);
}
const tapCell = async (page, x, y) => { const c = await cell(page, x, y); await page.touchscreen.tap(c.x, c.y); };
/** One finger down on the first cell, across the others, and up. */
async function drag(page, cells) {
  const cdp = await page.context().newCDPSession(page);
  const at = await Promise.all(cells.map(([x, y]) => cell(page, x, y)));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0].x, y: at[0].y }] });
  for (const p of at.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const pick = async (page, tab, tile) => { await page.locator(`[data-tab="${tab}"]`).tap(); await page.locator(`#ed-palette [data-tile="${tile}"]`).tap(); };
const boardNow = async (page) => decodeLevel((await ownRecords(page))[0].code).level;
const row = (level, y) => level.cells.slice(y * level.w, (y + 1) * level.w);

test('by touch at 375×812: build a level, solve it, share it, and open the link as another player', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  await seed(ctx, V2_SAVE);
  const page = await open(ctx, folderUrl);
  const campaign = await progressKeys(page);
  await page.locator('#menu [data-act=own]').tap();
  assert.match(await page.locator('#own-note').textContent(), /порожньо/);
  await page.locator('[data-own=new]').tap();
  assert.equal((await ownRecords(page)).length, 0, 'an untouched new level is not stored');

  await page.locator('#ed-title').fill('<img src=x onerror=alert(1)>');
  await page.locator('#ed-title').press('Enter');
  // A wall across the board (a drag), a gap in it (the eraser), and СТІНА ЦЕ СТОП in the top row.
  await pick(page, 'objects', 'w');
  await drag(page, [[4, 2], [4, 6]]);
  await page.locator('#editor .ed-tools [data-tile="."]').tap();
  await tapCell(page, 4, 2);
  await pick(page, 'nouns', 'W');
  await tapCell(page, 5, 0);
  await pick(page, 'nouns', '=');
  await tapCell(page, 6, 0);
  await pick(page, 'props', '3');
  await drag(page, [[7, 1], [8, 1], [7, 0]]); // a word follows the finger until it is lifted
  let level = await boardNow(page);
  assert.equal(level.title, '<img src=x onerror=alert(1)>');
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((y) => row(level, y)), ['.....W=3.', '.H=1.....', '.........', '....w....', '.h..w..a.', '....w....', '....w....']);

  const shareButton = page.locator('[data-ed=share]');
  assert.equal(await shareButton.isDisabled(), true, 'an unsolved level cannot be shared');
  await page.locator('[data-ed=play]').tap();
  assert.equal(await page.locator('#level-num').textContent(), 'Мій рівень');
  assert.equal(await page.locator('#level-name').textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('#level-name img, #banner img').count(), 0);

  const press = async (dir, n) => { for (let i = 0; i < n; i++) await page.locator(`.cross [data-dir=${dir}]`).tap(); };
  await press('right', 3); // the wall stops the hedgehog at x = 3
  await press('up', 2);
  await press('right', 4);
  await press('down', 2);
  await page.waitForFunction(() => document.querySelector('#banner').dataset.kind === 'won' && !document.querySelector('#banner').hidden);
  await page.locator('#banner [data-act=share-own]').tap();
  const link = await page.locator('#share-link').inputValue();
  assert.ok(link.startsWith(`${folderUrl}#level=1.`), link);
  assert.deepEqual(decodeLevel(codeFromHash(new URL(link).hash)), { ok: true, level: await boardNow(page) });
  await page.locator('[data-share=close]').tap();
  assert.deepEqual(await progressKeys(page), campaign, 'solving an own level is not campaign progress');
  assert.deepEqual(page.problems, []);

  // Another player, with progress of their own, at the game's other address too.
  for (const address of [link, link.replace('/slovo-zakon/', '/')]) {
    const friendCtx = await browser.newContext(PHONE);
    await seed(friendCtx, V2_SAVE);
    const friend = await open(friendCtx, address);
    const theirs = await progressKeys(friend);
    assert.equal(await friend.locator('#menu').isHidden(), true, 'straight into play, no menu');
    assert.equal(await friend.locator('#level-num').textContent(), 'Рівень від іншого гравця');
    assert.equal(await friend.locator('#level-name').textContent(), '<img src=x onerror=alert(1)>');
    assert.equal(await friend.locator('#edit-own').isHidden(), true);
    for (const [dir, n] of [['right', 2], ['up', 2], ['right', 4], ['down', 2]]) {
      for (let i = 0; i < n; i++) await friend.locator(`.cross [data-dir=${dir}]`).tap();
    }
    await friend.waitForFunction(() => document.querySelector('#banner').dataset.kind === 'won' && !document.querySelector('#banner').hidden);
    assert.equal(await friend.locator('#banner p').textContent(), 'Ходів: 10');
    assert.deepEqual(await progressKeys(friend), theirs, 'a shared level never changes progress');
    assert.equal((await ownRecords(friend)).length, 0);
    await friend.locator('#banner [data-act=next]').tap();
    assert.equal(await friend.locator('#level-grid .level-card.done').count(), 3, 'the old save is all there');
    await friend.locator('#level-grid .level-card').first().tap();
    assert.equal(new URL(friend.url()).hash, '', 'the campaign drops the link, so a reload does not jump back');
    assert.deepEqual(friend.problems, []);
    await friendCtx.close();
  }
  await ctx.close();
});

test('a wall drawn in a brand-new level stops the hedgehog', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  await seed(ctx, V2_SAVE);
  const page = await open(ctx, folderUrl);
  await page.locator('#menu [data-act=own]').tap();
  await page.locator('[data-own=new]').tap();
  await tapCell(page, 3, 4); // the brush in hand is a wall; the hedgehog stands at 1, 4 and the apple at 7, 4
  await page.locator('[data-ed=play]').tap();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  const x = await page.evaluate(() => { const g = window.__game(); return g.state.objs.find((o) => o.name === 'hedgehog')?.x; });
  assert.equal(x, 2, 'stopped in front of the wall');
  await ctx.close();
});

test('any change to the board asks for a new win; undoing it, or a new title, does not', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  const board = encodeLevel({ ...SMALL, title: '' });
  await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: { board, moves: 'RRRR' } }) });
  const page = await open(ctx, url);
  await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
  await page.locator('#menu [data-act=own]').tap();
  assert.match(await page.locator('#own-list small').textContent(), /Пройдено, ходів: 4/);
  await page.locator('[data-own=edit]').tap();
  const shareButton = page.locator('[data-ed=share]');
  assert.equal(await shareButton.isDisabled(), false);
  await pick(page, 'objects', 't');
  await tapCell(page, 2, 4);
  assert.equal(await shareButton.isDisabled(), true);
  await page.locator('[data-ed=undo]').tap();
  assert.equal(await shareButton.isDisabled(), false, 'the solved board is back');
  await page.locator('[data-size="w+"]').tap();
  assert.equal(await shareButton.isDisabled(), true);
  assert.equal(row(await boardNow(page), 0), 'H=1...');
  await page.locator('[data-size="w-"]').tap();
  await page.locator('#ed-title').fill('Інша назва');
  assert.equal(await shareButton.isDisabled(), false);
  assert.equal(await page.locator('[data-size="w-"]').isDisabled(), true, 'five cells is the smallest board');
  // Tapping a fox with the fox turns it: right, down, left, up.
  await pick(page, 'objects', 'x');
  for (const want of ['x', 'v', 'y', '^', 'x']) {
    await tapCell(page, 0, 4);
    assert.equal(row(await boardNow(page), 4), `${want}....`);
  }
  // Without anyone who is ТИ there is nothing to play.
  await page.locator('#editor .ed-tools [data-tile="."]').tap();
  await tapCell(page, 2, 0);
  await page.locator('[data-ed=play]').tap();
  assert.match(await page.locator('#ed-status').textContent(), /«ТИ»/);
  assert.equal(await page.locator('#editor').isVisible(), true);
  assert.deepEqual(page.problems, []);
  await ctx.close();
});

test('a stored win that does not win is not trusted', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  const board = encodeLevel({ ...SMALL, title: '' });
  await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: { board, moves: 'LLL' } }) });
  const page = await open(ctx, url);
  await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
  await page.locator('#menu [data-act=own]').tap();
  await page.locator('#own-list [data-own=share]').tap();
  assert.equal(await page.locator('#share').isVisible(), false);
  assert.match(await page.locator('#ed-status').textContent(), /ще раз/);
  assert.equal(await page.locator('[data-ed=share]').isDisabled(), true);
  await ctx.close();
});

test('broken, oversized and newer links explain themselves, and the game goes on', { skip }, async () => {
  const code = encodeLevel(SMALL);
  for (const [text, says] of [
    [code.slice(0, -4), /пошкоджене або неповне/],
    ['', /пошкоджене або неповне/],
    ['1.<script>alert(1)</script>', /пошкоджене або неповне/],
    ['1.' + 'a'.repeat(20000), /завеликий/],
    ['2.' + code.slice(2), /новішій версії/],
  ]) {
    const ctx = await browser.newContext(PHONE);
    await seed(ctx, V2_SAVE);
    const page = await open(ctx, `${folderUrl}#level=${text}`);
    assert.match(await page.locator('#notice-text').textContent(), says);
    await page.locator('[data-act=close-notice]').tap();
    assert.equal(await page.evaluate(() => window.__game().index), 3, 'the next campaign level is ready');
    assert.equal(await page.locator('#menu').isVisible(), true);
    assert.equal(new URL(page.url()).hash, '');
    assert.deepEqual(page.problems, []);
    await ctx.close();
  }
});

test('a link opened in the running game replaces what is on screen; a reload stays on the level', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  const page = await open(ctx, url);
  await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
  await page.locator('#menu [data-act=own]').tap();
  await page.locator('[data-own=new]').tap();
  await page.evaluate((l) => { location.href = l; }, linkFor(SMALL, url));
  await page.waitForFunction(() => window.__game().custom);
  assert.equal(await page.locator('#editor').isVisible(), false);
  assert.equal(await page.locator('#menu').isHidden(), true);
  await page.reload();
  await page.waitForFunction(() => window.__game?.());
  assert.equal(await page.locator('#level-name').textContent(), SMALL.title);
  await ctx.close();
});

test('by mouse at 1280×800: draw, erase with the right button, play with the keys, copy the link', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await open(ctx, url);
  await page.keyboard.press('Escape');
  await page.locator('#menu [data-act=own]').click();
  await page.locator('[data-own=new]').click();
  await page.locator('#ed-title').fill('zzz'); // letters in the title are not shortcuts
  await page.locator('#ed-palette [data-tile=r]').click();
  const a = await cell(page, 0, 8), b = await cell(page, 5, 8), c = await cell(page, 2, 8);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y); // one jump: the cells between are filled
  await page.mouse.up();
  assert.equal(row(await boardNow(page), 8), 'rrrrrr...');
  await page.mouse.click(c.x, c.y, { button: 'right' });
  assert.equal(row(await boardNow(page), 8), 'rr.rrr...');
  await page.keyboard.press('KeyZ');
  assert.equal(row(await boardNow(page), 8), 'rrrrrr...', 'Z undoes');
  await page.keyboard.press('Escape');
  await page.locator('#own-list [data-own=play]').click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => !document.querySelector('#banner').hidden);
  await page.keyboard.press('Enter'); // the focused «Поділитися»
  await page.locator('[data-share=copy]').click();
  await page.waitForFunction(() => /скопійовано/.test(document.querySelector('#share-note').textContent));
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.locator('#share-link').inputValue());
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.__game().custom.level.title), 'zzz', 'Escape closed the window, not the game');
  assert.deepEqual(page.problems, []);
  await ctx.close();
});

test('at 20 levels a new one is refused until one is deleted, and deleting takes two taps', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  const record = JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: null });
  await seed(ctx, Object.fromEntries(Array.from({ length: MAX_OWN }, (_, i) => [`${OWN_PREFIX}level0${String(i).padStart(2, '0')}`, record])));
  const page = await open(ctx, url);
  await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
  await page.locator('#menu [data-act=own]').tap();
  assert.equal(await page.locator('#own-list li').count(), MAX_OWN);
  assert.equal(await page.locator('[data-own=new]').isDisabled(), true);
  assert.match(await page.locator('#own-note').textContent(), /Уже є 20/);
  const del = page.locator('#own-list [data-own=delete]').first();
  await del.tap();
  assert.equal(await page.locator('#own-list li').count(), MAX_OWN, 'one tap deletes nothing');
  await page.waitForTimeout(600); // a double tap does not count as the second one
  await del.tap();
  assert.equal(await page.locator('#own-list li').count(), MAX_OWN - 1);
  assert.equal(await page.locator('[data-own=new]').isDisabled(), false);
  await ctx.close();
});

test('the editor fits a phone: nothing off screen, controls big enough, the largest board still tappable', { skip }, async () => {
  const cells = Array.from({ length: 15 * 14 }, (_, i) => TILES[i % TILES.length]).join('');
  const record = JSON.stringify({ v: 1, code: encodeLevel({ title: 'Щ'.repeat(30), w: 15, h: 14, cells }), proof: null });
  for (const [width, height] of [[375, 812], [360, 640], [812, 375]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: record });
    const page = await open(ctx, url);
    await page.evaluate(() => document.querySelector('header [data-act=menu]').click());
    await page.locator('#menu [data-act=own]').tap();
    await page.locator('[data-own=edit]').tap();
    const m = await page.evaluate(() => {
      const boxes = ['objects', 'nouns', 'props'].flatMap((tab) => {
        document.querySelector(`[data-tab=${tab}]`).click();
        return [...document.querySelectorAll('#editor button, #editor input')].map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent || b.ariaLabel, tile: b.matches('.ed-tile'), l: r.left, r: r.right, w: r.width, h: r.height }; });
      });
      return { boxes, sw: document.querySelector('#editor').scrollWidth, sh: document.querySelector('#editor').scrollHeight };
    });
    assert.ok(m.sw <= width && m.sh <= height, `${width}×${height}: the editor is ${m.sw}×${m.sh}`);
    for (const b of m.boxes) assert.ok(b.l >= 0 && b.r <= width && b.w >= (b.tile ? 36 : 40) && b.h >= 40, `${width}×${height}: ${JSON.stringify(b)}`);
    const { t } = await cell(page, 0, 0);
    assert.ok(t >= { 812: 24, 640: 20, 375: 16 }[height], `${width}×${height}: a cell is ${t} px`);
    await ctx.close();
  }
});

test('the editor says in one line what each property does, and the line never moves the board', { skip }, async () => {
  const props = Object.entries(WORDS).filter(([, w]) => w.kind === 'prop');
  assert.deepEqual(props.map(([k]) => k).sort(), Object.keys(PROP_HELP).sort(), 'a line for every property, none for a word that is gone');
  for (const [width, height] of [[375, 812], [360, 640], [812, 375]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = await open(ctx, url);
    await toList(page);
    await page.locator('[data-own=new]').tap();
    const status = page.locator('#ed-status');
    const stage = () => page.evaluate(() => { const r = document.querySelector('.ed-stage').getBoundingClientRect(); return [r.width, r.height]; });
    const before = await stage();
    await page.locator('[data-tab=props]').tap();
    assert.match(await status.textContent(), /Обери слово/);
    for (const [key, w] of props) {
      await page.locator(`#ed-palette [aria-label="слово ${w.label}"]`).tap();
      assert.equal(await status.textContent(), `${w.label}: ${PROP_HELP[key]}`);
      const m = await page.evaluate(() => { const e = document.querySelector('#ed-status'), r = e.getBoundingClientRect(); return { bottom: r.bottom, cut: e.scrollWidth > e.clientWidth + 1, over: document.querySelector('#editor').scrollHeight }; });
      assert.ok(m.bottom <= height && !m.cut && m.over <= height, `${width}×${height} ${w.label}: ${JSON.stringify(m)}`);
      assert.deepEqual(await stage(), before, `${width}×${height}: ${w.label} moved the board`);
    }
    await tapCell(page, 4, 4); // still there while the word is being placed
    assert.match(await status.textContent(), new RegExp(`^${props.at(-1)[1].label}: `));
    await page.locator('[data-tab=objects]').tap();
    assert.match(await status.textContent(), /спершу пройди рівень/);
    assert.deepEqual(page.problems, []);
    await ctx.close();
  }
});

test('every button is at least 40 px high on a touch screen', { skip }, async () => {
  const record = JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: { board: encodeLevel({ ...SMALL, title: '' }), moves: 'RRRR' } });
  for (const [width, height] of [[375, 812], [360, 640], [812, 375]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: record });
    const page = await open(ctx, url);
    const small = (where) => page.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].filter((b) => b.getClientRects().length)
      .map((b) => ({ name: b.textContent.trim() || b.ariaLabel, h: b.getBoundingClientRect().height })).filter((b) => b.h < 40), where);
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.deepEqual(await small('header'), [], `${width}×${height}: the header`);
    await page.evaluate(() => { if (document.querySelector('#menu').hidden) document.querySelector('header [data-act=menu]').click(); });
    assert.deepEqual(await small('#menu .menu-actions'), [], `${width}×${height}: the menu`);
    await toList(page);
    assert.deepEqual(await small('#own'), [], `${width}×${height}: the list of levels`);
    await page.locator('#own-list [data-own=share]').tap();
    assert.deepEqual(await small('#share'), [], `${width}×${height}: the share window`);
    assert.equal(await sideways(), false);
    await ctx.close();
  }
});

const toList = async (page) => {
  await page.evaluate(() => { if (document.querySelector('#menu').hidden) document.querySelector('header [data-act=menu]').click(); });
  await page.locator('#menu [data-act=own]').click();
};
const names = (page) => page.locator('#own-list li b').allTextContents();

test('a level that finds the list full waits in it, and is stored once there is room', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  const record = JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: null });
  await seed(ctx, Object.fromEntries(Array.from({ length: MAX_OWN - 1 }, (_, i) => [`${OWN_PREFIX}level0${String(i).padStart(2, '0')}`, record])));
  const page = await open(ctx, url);
  await toList(page);
  await page.locator('[data-own=new]').tap();
  const other = await open(ctx, url); // another tab takes the last place
  await other.evaluate(([k, r]) => localStorage.setItem(k, r), [`${OWN_PREFIX}level099`, record]);
  await page.locator('#ed-title').fill('Двадцять перший');
  assert.match(await page.locator('#ed-status').textContent(), /Уже є 20/);
  await page.locator('[data-ed=close]').tap();
  await page.locator('#own-list li', { hasText: 'Двадцять перший' }).waitFor({ timeout: 5000 });
  assert.equal((await names(page))[0], 'Двадцять перший');
  assert.match(await page.locator('#own-list small').first().textContent(), /Не збережено/);
  const del = page.locator('#own-list li').nth(1).locator('[data-own=delete]');
  await del.tap();
  await page.waitForTimeout(600);
  await del.tap();
  assert.equal((await ownRecords(page)).length, MAX_OWN, 'it took the freed place');
  assert.doesNotMatch(await page.locator('#own-list small').first().textContent(), /Не збережено/);
  assert.deepEqual(page.problems, []);
  await ctx.close();
});

test('when the browser stores nothing, a level can still be made, solved and shared until the page closes', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  await ctx.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  const page = await open(ctx, url);
  await toList(page);
  await page.locator('[data-own=new]').tap();
  await page.locator('#ed-title').fill('Без сховища');
  assert.match(await page.locator('#ed-status').textContent(), /не дає зберегти/);
  await page.locator('[data-ed=play]').tap();
  await page.locator('#edit-own').tap();
  assert.match(await page.locator('#ed-status').textContent(), /не дає зберегти/, 'still said after coming back');
  await page.locator('[data-ed=close]').tap();
  await page.locator('#edit-own').tap();
  assert.equal(await page.locator('#ed-title').inputValue(), 'Без сховища');
  await page.locator('[data-ed=close]').tap();
  await toList(page);
  await page.locator('[data-own=new]').tap(); // a second one does not push the first out
  await page.locator('#ed-title').fill('Другий');
  await page.locator('[data-ed=close]').tap();
  await page.locator('#own-list li').nth(1).waitFor({ timeout: 5000 });
  assert.deepEqual((await names(page)).sort(), ['Без сховища', 'Другий']);
  await page.locator('#own-list li', { hasText: 'Без сховища' }).locator('[data-own=play]').tap();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.locator('#banner [data-act=share-own]').tap();
  assert.equal(decodeLevel(codeFromHash(new URL(await page.locator('#share-link').inputValue()).hash)).level.title, 'Без сховища');
  assert.deepEqual(page.problems, []);
  await ctx.close();
});

test('one level open in two tabs: the other tab\'s change is shown, not overwritten', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: null }) });
  const a = await open(ctx, url), b = await open(ctx, url);
  for (const p of [a, b]) { await toList(p); await p.locator('[data-own=edit]').click(); }
  await b.bringToFront();
  await pick(b, 'objects', 't');
  await tapCell(b, 4, 4);
  await a.waitForFunction(() => /іншій вкладці/.test(document.querySelector('#ed-status').textContent));
  await a.bringToFront();
  await a.locator('[data-ed=play]').tap();
  assert.equal(row(await boardNow(a), 4), '....t');
  assert.ok(await a.evaluate(() => window.__game().state.objs.some((o) => o.name === 'tree')), 'and it is what gets played');
  await ctx.close();
});

test('a quick double tap on «Видалити» deletes nothing', { skip }, async () => {
  const ctx = await browser.newContext(PHONE);
  await seed(ctx, { [`${OWN_PREFIX}aaaaaa1`]: JSON.stringify({ v: 1, code: encodeLevel(SMALL), proof: null }) });
  const page = await open(ctx, url);
  await toList(page);
  await page.locator('[data-own=delete]').dblclick();
  assert.equal((await ownRecords(page)).length, 1);
  await ctx.close();
});

test('keys during a stroke cannot resize the board under it', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await open(ctx, url);
  await toList(page);
  await page.locator('[data-own=new]').click();
  await page.locator('[data-size="w+"]').click();
  const c = await cell(page, 0, 0);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.locator('[data-size="w+"]').evaluate((b) => b.click());
  await page.mouse.up();
  const level = await boardNow(page);
  assert.deepEqual([level.w, row(level, 0)], [10, 'w.........']);
  await ctx.close();
});

test('Enter right after a shared level is won opens the menu and keeps its focus', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await open(ctx, linkFor(SMALL, url));
  await page.evaluate(() => {
    const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
    for (let i = 0; i < 4; i++) key('ArrowRight');
    key('Enter');
  });
  await page.waitForFunction(() => !document.querySelector('#banner').hidden);
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('#menu')), true);
  await ctx.close();
});
