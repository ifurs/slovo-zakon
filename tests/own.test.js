// The player's own levels: stored one per key, at most 20, solved only by a real win on the same board.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeLevel } from '../src/share.js';
import { OWN_PREFIX, MAX_OWN, newId, boardOf, isSolved, movesText, winsWith, readOwn, listOwn, saveOwn, deleteOwn } from '../src/own.js';
import { readProgress, isProgressKey, saveWin } from '../src/progress.js';
import { newAttempt, recordMove, undoMove, restartAttempt, attemptDirs } from '../src/attempt.js';

function fakeStorage(entries = {}) {
  const m = new Map(Object.entries(entries));
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}
const LEVEL = { title: 'Тест', w: 5, h: 5, cells: 'H=1..' + 'A=2..' + '.....' + 'h...a' + '.....' };

test('a level is saved, read back, changed and deleted', () => {
  const s = fakeStorage();
  const rec = { id: newId(), level: LEVEL, proof: null };
  assert.equal(saveOwn(s, rec), 'ok');
  assert.deepEqual(readOwn(s, rec.id), rec);
  const solved = { ...rec, proof: { board: boardOf(LEVEL), moves: 'RRUL.' } };
  assert.equal(saveOwn(s, solved), 'ok');
  assert.deepEqual(readOwn(s, rec.id), solved, "the author's own win is kept with the level");
  const changed = { ...rec, level: { ...LEVEL, title: 'Інша назва' } };
  assert.equal(saveOwn(s, changed), 'ok');
  assert.deepEqual(listOwn(s), [changed]);
  deleteOwn(s, rec.id);
  assert.deepEqual(listOwn(s), []);
});

test('the 21st level is refused, but the 20 can still be changed', () => {
  const s = fakeStorage();
  const ids = Array.from({ length: MAX_OWN }, (_, i) => `level0${String(i).padStart(2, '0')}`);
  for (const id of ids) assert.equal(saveOwn(s, { id, level: LEVEL, proof: null }), 'ok');
  assert.equal(saveOwn(s, { id: 'level099', level: LEVEL, proof: null }), 'full');
  assert.equal(listOwn(s).length, MAX_OWN);
  assert.equal(listOwn(s)[0].id, 'level019', 'newest first');
  assert.equal(saveOwn(s, { id: ids[3], level: { ...LEVEL, title: 'Нова' }, proof: null }), 'ok');
});

test('unreadable records are skipped and left alone', () => {
  const good = { v: 1, code: encodeLevel(LEVEL), proof: null };
  const s = fakeStorage({
    [OWN_PREFIX + 'aaaaaa1']: '{broken',
    [OWN_PREFIX + 'aaaaaa2']: 'null',
    [OWN_PREFIX + 'aaaaaa3']: JSON.stringify({ ...good, v: 2 }),
    [OWN_PREFIX + 'aaaaaa4']: JSON.stringify({ ...good, code: '1.nonsense' }),
    [OWN_PREFIX + '<b>']: JSON.stringify(good),
    [OWN_PREFIX + 'aaaaaa5']: JSON.stringify({ ...good, proof: { board: 5, moves: 'XYZ' } }),
  });
  assert.deepEqual(listOwn(s), [{ id: 'aaaaaa5', level: LEVEL, proof: null }]);
  assert.equal(s.m.size, 6);
});

test('a storage that refuses to write says so instead of throwing', () => {
  const s = { ...fakeStorage(), length: 0, setItem() { throw new Error('QuotaExceededError'); } };
  assert.equal(saveOwn(s, { id: 'aaaaaa1', level: LEVEL, proof: null }), 'failed');
  assert.equal(saveOwn(null, { id: 'aaaaaa1', level: LEVEL, proof: null }), 'failed');
  assert.deepEqual(listOwn(null), []);
});

test('a win counts for the board it was made on; the title may change', () => {
  const rec = { id: 'aaaaaa1', level: LEVEL, proof: { board: boardOf(LEVEL), moves: 'RRRR' } };
  assert.ok(isSolved(rec));
  assert.ok(isSolved({ ...rec, level: { ...LEVEL, title: 'Нова назва' } }));
  assert.ok(!isSolved({ ...rec, level: { ...LEVEL, cells: LEVEL.cells.replace('h', '.') } }));
  assert.ok(!isSolved({ ...rec, proof: null }));
  assert.ok(winsWith(LEVEL, 'RRRR'));
  assert.ok(!winsWith(LEVEL, 'RRR'));
});

test('the moves of an attempt survive undo and restart, and replay to the same win', () => {
  const a = newAttempt('start');
  for (const d of ['up', 'left']) recordMove(a, d + '1', d);
  undoMove(a);
  recordMove(a, 'x', 'wait');
  assert.equal(movesText(attemptDirs(a)), 'U.');
  restartAttempt(a);
  assert.equal(movesText(attemptDirs(a)), '');
  for (const d of ['right', 'right']) recordMove(a, d, d);
  assert.equal(movesText(attemptDirs(a)), 'RR', 'only the attempt since the restart');
  undoMove(a); undoMove(a); undoMove(a); // the last one undoes the restart
  assert.equal(movesText(attemptDirs(a)), 'U.');
});

test('own levels and campaign progress never mix', () => {
  const s = fakeStorage({
    'slovo-zakon:v2': JSON.stringify({ done: ['Перші кроки'], muted: true }),
    'slovo-zakon:won:Слова теж важать': '1',
  });
  const before = [...readProgress(s, []).done].sort();
  saveOwn(s, { id: 'aaaaaa1', level: { ...LEVEL, title: 'Перші кроки' }, proof: null });
  assert.deepEqual([...readProgress(s, []).done].sort(), before);
  assert.equal(isProgressKey(OWN_PREFIX + 'aaaaaa1'), false);
  saveWin(s, readProgress(s, []), 'Стіна не вічна');
  assert.equal(listOwn(s).length, 1);
});
