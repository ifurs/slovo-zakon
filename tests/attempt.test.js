// The victory banner shows the current attempt's moves: a restart starts the count again,
// and undo (also across a restart) brings back the count that went with the state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLevel, step } from '../src/engine.js';
import { LEVELS } from '../src/levels.js';
import { newAttempt, recordMove, undoMove, restartAttempt } from '../src/attempt.js';

const DIR = { U: 'up', D: 'down', L: 'left', R: 'right', W: 'wait' };

function play(a, moves) {
  let r;
  for (const c of moves) {
    r = step(a.state, DIR[c]);
    if (r.changed) recordMove(a, r.state);
  }
  return r;
}

test('one move, restart, then the solution: the count is the solution\'s length', () => {
  const level = LEVELS[0];
  const a = newAttempt(loadLevel(level));
  play(a, 'R');
  assert.equal(a.moves, 1);
  restartAttempt(a);
  assert.equal(a.moves, 0);
  const r = play(a, level.solution);
  assert.ok(r.won, 'the stored solution wins');
  assert.equal(a.moves, level.solution.length);
});

test('undo restores the count, also back across a restart', () => {
  const a = newAttempt(loadLevel(LEVELS[0]));
  play(a, 'RR');
  restartAttempt(a);
  play(a, 'R');
  assert.ok(undoMove(a));
  assert.equal(a.moves, 0);
  assert.equal(a.state, a.initial);
  assert.ok(undoMove(a)); // undo the restart
  assert.equal(a.moves, 2);
  assert.ok(undoMove(a) && undoMove(a));
  assert.equal(a.moves, 0);
  assert.equal(undoMove(a), false);
});

test('restart at the start adds nothing to undo', () => {
  const a = newAttempt(loadLevel(LEVELS[0]));
  restartAttempt(a);
  assert.equal(a.history.length, 0);
});
