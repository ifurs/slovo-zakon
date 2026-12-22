// One attempt at a level: the current state, its move count and the undo history.
// Restart can be undone too, but it begins a new attempt, so the count goes back to 0.
// Each history entry keeps the count and the outcome (won, lost) that went with its state, and undo
// restores all three, so undoing a restart of a lost board brings it back lost, with its banner.

/** Fields for a fresh attempt; spread them into the game object. */
export function newAttempt(initial) {
  return { initial, state: initial, moves: 0, history: [] };
}

/** A move that changed the board. */
export function recordMove(a, next, dir) {
  a.history.push({ state: a.state, moves: a.moves, won: !!a.won, lost: !!a.lost, dir });
  a.state = next;
  a.moves += 1;
}

/** Steps back one entry; returns false when there is nothing to undo. */
export function undoMove(a) {
  const h = a.history.pop();
  if (!h) return false;
  a.state = h.state;
  a.moves = h.moves;
  a.won = !!h.won;
  a.lost = !!h.lost;
  return true;
}

/** Back to the level's start; the abandoned attempt stays in the undo history. */
export function restartAttempt(a) {
  if (a.state !== a.initial) a.history.push({ state: a.state, moves: a.moves, won: !!a.won, lost: !!a.lost });
  a.state = a.initial;
  a.moves = 0;
  a.won = false;
  a.lost = false;
}

/** The directions of the current attempt, from the level's start to now. */
export function attemptDirs(a) {
  // The entry before these, if any, is a restart or belongs to an earlier attempt.
  return a.history.slice(a.history.length - a.moves).map((h) => h.dir);
}
