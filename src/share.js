// A player's own level as text, for a link: the whole level lives in the link, nothing on a server.
//
//   <version>.<width><height><title length><title><cells><checksum>
//
// Everything after the dot is 0-9 A-Z a-z only, so no messenger breaks the link or reads it as markup.
// width, height, title length: one character each. Title: three characters per UTF-16 unit. Cells, row by
// row: one character per tile (its place in TILES), or a repeat of the tile before it. Checksum: three characters.
//
// Links come from strangers, so decodeLevel trusts nothing: length, checksum, size, tiles, title, and one
// spelling only (the level must encode back to the same text).
// TILES and the digits must never change for version 1: links already sent depend on them (tests/share.test.js
// pins one). New tiles or a bigger board need version 2.
import { OBJ_CHARS, TEXT_CHARS } from './engine.js';

export const VERSION = 1;
export const MIN_SIDE = 5;
export const MAX_W = 15; // 15 cells are ~24 px each on a 375 px phone: the smallest that can still be tapped
export const MAX_H = 14;
export const MAX_TITLE = 30;

// Map characters as in src/levels/README.md; '.' is an empty cell.
export const TILES = '.hwca~fkdtrmilxy^vHWCAVFKDTRXGISL=&123456789ZMBNEP';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const REPEAT = TILES.length; // digits from here on repeat the last tile 2, 3, … more times
const MAX_REPEAT = DIGITS.length - REPEAT + 1;
const CHECK = 3;
export const MAX_CODE = `${VERSION}.`.length + 3 + MAX_TITLE * 3 + MAX_W * MAX_H + CHECK;

const digits = (n, len) => {
  let s = '';
  for (let i = 0; i < len; i++) { s = DIGITS[n % 62] + s; n = Math.floor(n / 62); }
  return s;
};
const number = (s) => [...s].reduce((n, c) => n * 62 + DIGITS.indexOf(c), 0);

function checksum(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return digits(h % 62 ** CHECK, CHECK);
}

/** A title as it is stored and shown: one line of visible characters, at most MAX_TITLE UTF-16 units. */
export function cleanTitle(text) {
  // Spaces are joined last: an invisible character may have stood between two of them. The second NFC joins letters
  // it stood between. So cleaning a clean title changes nothing, which isLevel relies on.
  const visible = String(text ?? '').normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{P}\p{S}\s]/gu, '') // no control, direction, zero-width or combining characters
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim();
  let out = '';
  for (const c of visible) {
    if (out.length + c.length > MAX_TITLE) break;
    out += c;
  }
  return out.trim();
}

/** Whether this is a level the editor could have made: { title, w, h, cells }. */
export function isLevel(l) {
  return !!l && Number.isInteger(l.w) && Number.isInteger(l.h)
    && l.w >= MIN_SIDE && l.w <= MAX_W && l.h >= MIN_SIDE && l.h <= MAX_H
    && typeof l.cells === 'string' && l.cells.length === l.w * l.h && [...l.cells].every((c) => TILES.includes(c))
    && typeof l.title === 'string' && cleanTitle(l.title) === l.title;
}

export function encodeLevel(level) {
  if (!isLevel(level)) throw new Error('not a valid level');
  const { title, w, h, cells } = level;
  let body = digits(w, 1) + digits(h, 1) + digits(title.length, 1);
  for (let i = 0; i < title.length; i++) body += digits(title.charCodeAt(i), 3);
  for (let i = 0; i < cells.length;) {
    body += DIGITS[TILES.indexOf(cells[i])];
    let more = 0;
    while (cells[i + 1 + more] === cells[i]) more++;
    i += 1 + more;
    while (more > 0) {
      if (more === 1) { body += DIGITS[TILES.indexOf(cells[i - 1])]; break; }
      const n = Math.min(more, MAX_REPEAT);
      body += DIGITS[REPEAT + n - 2];
      more -= n;
    }
  }
  return `${VERSION}.${body}${checksum(body)}`;
}

/** Text from a link → { ok: true, level } or { ok: false, error: 'newer' | 'big' | 'broken' }. Never throws. */
export function decodeLevel(text) {
  const fail = (error) => ({ ok: false, error });
  if (typeof text !== 'string') return fail('broken');
  const version = /^([1-9]\d{0,3})\./.exec(text);
  if (version && +version[1] > VERSION) return fail('newer');
  if (text.length > MAX_CODE) return fail('big');
  if (!version || !/^\d+\.[0-9A-Za-z]+$/.test(text)) return fail('broken');
  const body = text.slice(version[0].length, -CHECK);
  if (body.length < 4 || checksum(body) !== text.slice(-CHECK)) return fail('broken');

  const w = number(body[0]), h = number(body[1]), titleLength = number(body[2]);
  if (w > MAX_W || h > MAX_H) return fail('big');
  if (titleLength > MAX_TITLE) return fail('broken');
  let title = '';
  let at = 3;
  for (let i = 0; i < titleLength; i++, at += 3) {
    const unit = number(body.slice(at, at + 3));
    if (unit > 0xffff) return fail('broken');
    title += String.fromCharCode(unit);
  }
  let cells = '';
  for (; at < body.length; at++) {
    const d = number(body[at]);
    if (d < REPEAT) cells += TILES[d];
    else if (cells) cells += cells.at(-1).repeat(d - REPEAT + 2);
    else return fail('broken');
    if (cells.length > w * h) return fail('broken');
  }
  const level = { title, w, h, cells };
  return isLevel(level) && encodeLevel(level) === text ? { ok: true, level } : fail('broken');
}

/** The level in the engine's format (see src/levels/README.md). */
export function toMap(level) {
  return { map: Array.from({ length: level.h }, (_, y) => level.cells.slice(y * level.w, (y + 1) * level.w)) };
}

/** What a map character puts on the board: { kind, name, dir }, or null for an empty cell. */
export function tileOf(ch) {
  if (OBJ_CHARS[ch]) return { kind: 'obj', name: OBJ_CHARS[ch], dir: { y: 'left', '^': 'up', v: 'down' }[ch] || 'right' };
  if (TEXT_CHARS[ch]) return { kind: 'text', name: TEXT_CHARS[ch], dir: 'right' };
  return null;
}

// The level goes after '#', which browsers don't send to the server, and next to the page's own folder: the game
// is served from more than one address, always inside a folder.
export function linkFor(level, pageUrl) {
  return `${new URL('./', pageUrl).href}#level=${encodeLevel(level)}`;
}

/** The level text in a page's `location.hash`, or null when the link has no level. */
export function codeFromHash(hash) {
  let text = String(hash);
  try { text = decodeURIComponent(text); } catch { /* a stray % sign: judge the text as it is */ }
  const m = /^#level=([^&]*)/.exec(text);
  return m && m[1];
}
