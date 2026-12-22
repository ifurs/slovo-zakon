// The player's own levels, in localStorage: one key per level, like the wins in progress.js, so two tabs
// editing different levels never overwrite each other. A stored level is read through the same strict decoder as
// a link; a record that can't be read is skipped and left alone.
// Record: { v: 1, code, proof }. proof = { board, moves } is the author's own win: the board it was made on and
// the moves. It counts only while the level still has that board; the title may change.
import { loadLevel, step } from './engine.js';
import { decodeLevel, encodeLevel, toMap } from './share.js';

export const OWN_PREFIX = 'slovo-zakon:own:';
export const MAX_OWN = 20;

const ID = /^[0-9a-z]{6,24}$/;
const LETTER = { up: 'U', down: 'D', left: 'L', right: 'R', wait: '.' };
const MOVE = { U: 'up', D: 'down', L: 'left', R: 'right', '.': 'wait' };

/** Sorts by the time it was made. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0');

/** The board alone, without the title. */
export const boardOf = (level) => encodeLevel({ ...level, title: '' });

export const isSolved = (rec) => !!rec.proof && rec.proof.board === boardOf(rec.level);

/** Direction names → the letters used in level solutions. */
export const movesText = (dirs) => dirs.map((d) => LETTER[d]).join('');

/** Plays the moves from the start: do they win? */
export function winsWith(level, moves) {
  let s = loadLevel(toMap(level));
  for (const m of moves) {
    const r = step(s, MOVE[m]);
    if (r.won) return true;
    s = r.state;
  }
  return false;
}

function parseRecord(id, raw) {
  try {
    const r = JSON.parse(raw);
    const d = r.v === 1 ? decodeLevel(r.code) : { ok: false };
    if (!d.ok) return null;
    const p = r.proof;
    const proof = p && typeof p.board === 'string' && /^[UDLR.]+$/.test(p.moves) ? { board: p.board, moves: p.moves } : null;
    return { id, level: d.level, proof };
  } catch {
    return null;
  }
}

export function readOwn(storage, id) {
  try {
    const raw = storage.getItem(OWN_PREFIX + id);
    return raw === null ? null : parseRecord(id, raw);
  } catch {
    return null;
  }
}

/** Every readable level, newest first. */
export function listOwn(storage) {
  const ids = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(OWN_PREFIX) && ID.test(key.slice(OWN_PREFIX.length))) ids.push(key.slice(OWN_PREFIX.length));
    }
  } catch { /* storage unavailable */ }
  return ids.sort().reverse().map((id) => readOwn(storage, id)).filter(Boolean);
}

/** → 'ok', 'full' (a new level when there are already MAX_OWN) or 'failed' (the browser refused to store it). */
export function saveOwn(storage, rec) {
  if (!readOwn(storage, rec.id) && listOwn(storage).length >= MAX_OWN) return 'full';
  try {
    storage.setItem(OWN_PREFIX + rec.id, JSON.stringify({ v: 1, code: encodeLevel(rec.level), proof: rec.proof || null }));
    return 'ok';
  } catch {
    return 'failed';
  }
}

export function deleteOwn(storage, id) {
  try { storage.removeItem(OWN_PREFIX + id); } catch { /* storage unavailable */ }
}
