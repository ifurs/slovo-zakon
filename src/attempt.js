// One attempt at a level: the current state, its move count and the undo history.
// Restart can be undone too, but it begins a new attempt, so the count goes back to 0.
// Each history entry keeps the count that went with its state, and undo restores both.

/** Fields for a fresh attempt; spread them into the game object. */
export function newAttempt(initial) {
  return { initial, state: initial, moves: 0, history: [] };
}

/** A move that changed the board. */
export function recordMove(a, next) {
  a.history.push({ state: a.state, moves: a.moves });
  a.state = next;
  a.moves += 1;
}

/** Steps back one entry; returns false when there is nothing to undo. */
export function undoMove(a) {
  const h = a.history.pop();
  if (!h) return false;
  a.state = h.state;
  a.moves = h.moves;
  return true;
}

/** Back to the level's start; the abandoned attempt stays in the undo history. */
export function restartAttempt(a) {
  if (a.state !== a.initial) a.history.push({ state: a.state, moves: a.moves });
  a.state = a.initial;
  a.moves = 0;
}
