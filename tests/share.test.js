// A player's level survives the trip through a link, and a bad link is refused, whatever is in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OBJ_CHARS, TEXT_CHARS, loadLevel, step } from '../src/engine.js';
import {
  TILES, VERSION, MIN_SIDE, MAX_W, MAX_H, MAX_TITLE, MAX_CODE,
  cleanTitle, isLevel, encodeLevel, decodeLevel, toMap, tileOf, linkFor, codeFromHash,
} from '../src/share.js';

// Small seeded generator, so a failure can be repeated.
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const LETTERS = [...'абвгґдеєжзиіїйклмнопрстуфхцчшщьюяАБВГҐЇЄІ abcXYZ 0123456789 ’«»—!?.,<>&"№ 🦔🍎'];
function randomLevel(rand) {
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const w = int(MIN_SIDE, MAX_W), h = int(MIN_SIDE, MAX_H);
  const empty = rand(); // from crowded to nearly empty boards
  let cells = '';
  while (cells.length < w * h) {
    const ch = rand() < empty ? '.' : TILES[int(0, TILES.length - 1)];
    cells += ch.repeat(rand() < 0.2 ? int(1, 40) : 1);
  }
  const title = cleanTitle(Array.from({ length: int(0, MAX_TITLE + 5) }, () => LETTERS[int(0, LETTERS.length - 1)]).join(''));
  return { title, w, h, cells: cells.slice(0, w * h) };
}
const LEVELS = (() => { const rand = rng(20261222); return Array.from({ length: 100 }, () => randomLevel(rand)); })();
const SMALL = { title: 'Їжак', w: 5, h: 5, cells: 'H=1..' + 'A=2..' + '.....' + 'h...a' + '.....' };

test('the tile list is exactly the map legend, once each', () => {
  assert.deepEqual([...TILES].sort(), ['.', ...Object.keys(OBJ_CHARS), ...Object.keys(TEXT_CHARS)].sort());
  for (const ch of TILES.slice(1)) {
    const [o] = loadLevel({ map: [ch] }).objs;
    assert.deepEqual(tileOf(ch), { kind: o.kind, name: o.name, dir: o.dir }, ch);
  }
  assert.equal(tileOf('.'), null);
});

test('100 random levels come back unchanged', () => {
  for (const level of LEVELS) {
    assert.ok(isLevel(level));
    const code = encodeLevel(level);
    assert.match(code, /^1\.[0-9A-Za-z]+$/);
    assert.ok(code.length <= MAX_CODE);
    assert.deepEqual(decodeLevel(code), { ok: true, level });
  }
});

test('the largest level with the longest title fits the limit', () => {
  const cells = Array.from({ length: MAX_W * MAX_H }, (_, i) => TILES[1 + (i % 40)]).join('');
  const level = { title: 'Щ'.repeat(MAX_TITLE), w: MAX_W, h: MAX_H, cells };
  assert.equal(encodeLevel(level).length, MAX_CODE);
  assert.deepEqual(decodeLevel(encodeLevel(level)), { ok: true, level });
});

// Links already sent must keep working. If this fails, the format changed: make it version 2 instead.
test('a version 1 link from the day it shipped still opens', () => {
  assert.deepEqual(decodeLevel('1.5540Gd0HO0HI0HSIXZ00LXa0s10o40qZJx'), { ok: true, level: SMALL });
  // Long runs of one tile are written with the biggest repeats there are: a link is refused unless it is spelled so
  const big = { title: 'Порожньо', w: 15, h: 14, cells: 'h' + '.'.repeat(208) + 'w' };
  assert.equal(encodeLevel(big), '1.FE80H10HW0HY0HW0HO0HV0Hk0HW10zzzzzzzzzzzzzzzy2f2R');
  assert.deepEqual(decodeLevel('1.FE80H10HW0HY0HW0HO0HV0Hk0HW10zzzzzzzzzzzzzzzy2f2R'), { ok: true, level: big });
});

test('a cut, changed or padded link is broken, never a different level', () => {
  for (const level of LEVELS.slice(0, 25)) {
    const code = encodeLevel(level);
    for (let n = 0; n < code.length; n++) assert.equal(decodeLevel(code.slice(0, n)).ok, false, `cut to ${n}`);
    for (let i = 2; i < code.length; i++) {
      const other = code.slice(0, i) + (code[i] === 'a' ? 'b' : 'a') + code.slice(i + 1);
      assert.equal(decodeLevel(other).ok, false, `character ${i} changed`);
    }
    assert.equal(decodeLevel(code + '0').ok, false);
  }
  for (const junk of ['', '.', '1', '1.', '1.000', '0.abc', '01.abc', '1.%%%', '1.<script>', '__proto__', null, undefined, 7, {}]) {
    assert.deepEqual(decodeLevel(junk), { ok: false, error: 'broken' }, String(junk));
  }
});

test('oversized and newer links say so', () => {
  assert.equal(decodeLevel('1.' + 'a'.repeat(5_000_000)).error, 'big');
  assert.equal(decodeLevel(encodeLevel(SMALL).replace('1.', `${VERSION + 1}.`)).error, 'newer');
  assert.equal(decodeLevel('2.' + 'z_-'.repeat(1000)).error, 'newer', 'a newer format may use other characters');
});

// A crafted link with a correct checksum: each rule has to hold on its own.
function forge(body) {
  let h = 2166136261;
  for (const c of body) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const D = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const n = h % 62 ** 3;
  return `1.${body}${D[Math.floor(n / 3844)]}${D[Math.floor(n / 62) % 62]}${D[n % 62]}`;
}
test('crafted links with a right checksum are still checked', () => {
  const body = encodeLevel(SMALL).slice(2, -3);
  assert.equal(decodeLevel(forge(body)).ok, true, 'the forge itself works');
  const row = '0'.repeat(5);
  assert.equal(decodeLevel(forge('z50' + '0'.repeat(100))).error, 'big', 'too wide');
  assert.equal(decodeLevel(forge('5z0' + '0'.repeat(100))).error, 'big', 'too tall');
  assert.equal(decodeLevel(forge('110' + '0')).error, 'broken', 'too small');
  assert.equal(decodeLevel(forge('550' + row.repeat(4))).error, 'broken', 'too few cells');
  assert.equal(decodeLevel(forge('550' + row.repeat(6))).error, 'broken', 'too many cells');
  assert.equal(decodeLevel(forge('550z' + row.repeat(5))).error, 'broken', 'a repeat with nothing before it');
  assert.equal(decodeLevel(forge('550' + row.repeat(5))).error, 'broken', 'a second spelling of an empty board');
  assert.equal(decodeLevel(forge('55z' + '0'.repeat(200))).error, 'broken', 'title too long');
  assert.equal(decodeLevel(forge('551zzz0z')).error, 'broken', 'not a UTF-16 unit');
  assert.equal(decodeLevel(forge('551' + '00A' + '0z')).error, 'broken', 'a line break in the title');
});

test('titles keep visible characters only', () => {
  assert.equal(cleanTitle('  Мій \n рівень  '), 'Мій рівень');
  assert.equal(cleanTitle('a\u202Eb\u200Bc\u0000d'), 'abcd');
  assert.equal(cleanTitle('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>', 'kept as text: the page never reads a title as HTML');
  assert.equal(cleanTitle('и\u0306жак'), 'йжак', 'composed letters');
  assert.equal(cleanTitle('🦔'.repeat(40)), '🦔'.repeat(15), 'an emoji is never cut in half');
  assert.equal(cleanTitle(undefined), '');
  assert.equal(cleanTitle('   ' + 'я'.repeat(MAX_TITLE)), 'я'.repeat(MAX_TITLE), 'spaces in front take no room');
  assert.equal(cleanTitle('один \u200F два \u00AD\u200B три'), 'один два три', 'an invisible character between spaces');
  const rand = rng(7), odd = [' ', '\n', '\u200B', '\u200F', '\u0306', '\u1100', '\u1161', '\u0958', '\ufeff', 'и', 'a', '\ud83e', '🦔', '\u2126'];
  for (let i = 0; i < 20000; i++) {
    const title = cleanTitle(Array.from({ length: 1 + Math.floor(rand() * 40) }, () => odd[Math.floor(rand() * odd.length)]).join(''));
    assert.ok(isLevel({ ...SMALL, title }), JSON.stringify(title)); // cleaning a clean title changes nothing
  }
  for (const t of ['\ud83e', 'x'.repeat(31), ' x', 'x ', 'a  b']) assert.equal(isLevel({ ...SMALL, title: t }), false, JSON.stringify(t));
});

test('links stay inside the folder the game is served from', () => {
  const code = encodeLevel(SMALL);
  for (const [page, base] of [
    ['https://example.github.io/slovo-zakon/', 'https://example.github.io/slovo-zakon/'],
    ['https://games.example/slovo-zakon/index.html?x=1#level=old', 'https://games.example/slovo-zakon/'],
    ['http://localhost:8137/', 'http://localhost:8137/'],
  ]) {
    const link = linkFor(SMALL, page);
    assert.equal(link, `${base}#level=${code}`);
    assert.equal(codeFromHash(new URL(link).hash), code);
  }
  assert.equal(codeFromHash(''), null);
  assert.equal(codeFromHash('#menu'), null);
  assert.equal(codeFromHash('#level='), '');
  assert.equal(codeFromHash(`#level%3D${code}`), code, 'an app that escaped the "="');
  assert.equal(codeFromHash('#level=%E0%A4%A'), '%E0%A4%A');
});

test('a decoded level loads and takes moves, whatever it holds', () => {
  for (const level of LEVELS) {
    let s = loadLevel(toMap(decodeLevel(encodeLevel(level)).level));
    for (const m of ['right', 'down', 'wait', 'left', 'up', 'right', 'right']) s = step(s, m).state;
    for (const o of s.objs) assert.ok(o.x >= 0 && o.x < level.w && o.y >= 0 && o.y < level.h, 'every object stays on the board');
  }
});
