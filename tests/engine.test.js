import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLevel, step, parseRules, has, MAX_OBJS } from '../src/engine.js';

const lvl = (...map) => loadLevel({ map });
const find = (s, name) => s.objs.find((o) => o.name === name);
const play = (s, moves) => {
  let r;
  for (const m of moves) { r = step(s, m); s = r.state; }
  return r;
};

test('horizontal and vertical rules are read', () => {
  const s = lvl(
    'H=1..',
    '.....',
    'C....',
    '=....',
    '4....',
  );
  const rs = parseRules(s);
  assert.ok(rs.props.hedgehog.has('YOU'));
  assert.ok(rs.props.crate.has('PUSH'));
});

test('І joins subjects and properties', () => {
  const s = lvl('H&C=1&3');
  const rs = parseRules(s);
  for (const o of ['hedgehog', 'crate']) {
    assert.ok(rs.props[o].has('YOU'));
    assert.ok(rs.props[o].has('STOP'));
  }
});

test('pushing a chain of words moves them all, blocked by STOP', () => {
  const s = lvl(
    'H=1....',
    '.h=4..w',
    'W=3....',
  );
  let r = step(s, 'right');
  assert.equal(find(r.state, 'hedgehog').x, 2);
  r = play(r.state, ['right', 'right', 'right']); // words hit the wall
  assert.equal(find(r.state, 'hedgehog').x, 3);
  assert.equal(r.changed, false);
});

test('pushing ТИ out of its rule loses', () => {
  const s = lvl('...', 'H=1', '..h');
  assert.ok(parseRules(s).props.hedgehog.has('YOU'));
  const r = step(s, 'up');
  assert.equal(r.lost, true);
});

test('reaching ПЕРЕМОГА wins', () => {
  const r = step(lvl('H=1', 'A=2', 'ha.'), 'right');
  assert.equal(r.won, true);
});

test('ВИР destroys itself and what falls in', () => {
  const s = lvl('H=1....', 'V=6C=4.', 'hc~....');
  const r = step(s, 'right');
  assert.equal(find(r.state, 'crate'), undefined);
  assert.equal(find(r.state, 'water'), undefined);
  assert.ok(find(r.state, 'hedgehog'));
});

test('СМЕРТЬ kills ТИ', () => {
  const r = step(lvl('H=1....', 'F=5....', 'hf.....'), 'right');
  assert.equal(r.lost, true);
});

test('ВІДМИЧКА enters ЗАМОК that is СТОП and both vanish', () => {
  const s = lvl('H=1.......', 'K=4&7.....', 'D=8&3.....', 'hkd.......');
  const r = step(s, 'right');
  assert.equal(find(r.state, 'key'), undefined);
  assert.equal(find(r.state, 'door'), undefined);
});

test('noun ЦЕ noun transforms objects', () => {
  const s = lvl('H=1...', 'W=A...', 'h.w...');
  assert.equal(s.objs.filter((o) => o.name === 'wall').length, 0);
  assert.equal(s.objs.filter((o) => o.name === 'apple').length, 1);
});

test('РУХ objects bounce off walls', () => {
  const s = lvl('H=1...', 'X=9...', 'W=3...', 'wx.w.h');
  let r = step(s, 'wait');
  assert.equal(find(r.state, 'fox').x, 2);
  r = step(r.state, 'wait');
  assert.equal(find(r.state, 'fox').x, 1);
  assert.equal(find(r.state, 'fox').dir, 'left');
});

test('text is always pushable', () => {
  const s = lvl('H=1');
  for (const o of s.objs) assert.ok(has(parseRules(s), o, 'PUSH'));
});

test('ЖАР melts ТАНЕ', () => {
  const s = lvl('H=1....', 'F=Z....', 'I=M&4..', 'hif....');
  const r = step(s, 'right');
  assert.equal(find(r.state, 'ice'), undefined);
  assert.ok(find(r.state, 'fire'));
});

test('СЛОВО ЦЕ ТИ moves every word tile', () => {
  const s = lvl('S=1..', '.....');
  const r = step(s, 'down');
  assert.ok(r.state.objs.every((o) => o.y === 1));
});

test('СЛОВО ЦЕ ВИР: words sink what touches them', () => {
  const s = lvl('H=1&4.', 'S=6...', '...h..');
  // hedgehog is also ШТОВХ; walking onto nothing is fine, rules still exist
  assert.ok(parseRules(s).props.__text.has('SINK'));
});

test('words never transform', () => {
  const s = lvl('S=H', 'H=1');
  assert.ok(s.objs.every((o) => o.kind === 'text'));
});

test('extra objects stack and take a direction', () => {
  const s = loadLevel({ map: ['H=1', 'X=9', '.h.'], extra: [['x', 1, 2, 'up'], ['~', 1, 2]] });
  const fox = find(s, 'fox');
  assert.equal(fox.dir, 'up');
  assert.equal(s.objs.filter((o) => o.x === 1 && o.y === 2).length, 3);
});

// ---------- our own mechanics ----------

test('ВИБУХ destroys the 3x3 area, words included', () => {
  // crate is ВИБУХ; pushing it onto the rock sets it off
  const s = lvl('H=1.......', 'C=4&B.....', '..........', '...C......', '.hcr......', '....w.w...');
  const r = step(s, 'right');
  const left = (n) => r.state.objs.filter((o) => o.name === n).length;
  assert.equal(left('crate'), 0);
  assert.equal(left('rock'), 0);
  assert.equal(left('hedgehog'), 0, 'standing next to the blast is deadly');
  assert.equal(left('wall'), 1, 'the wall two cells away survives');
  assert.ok(!r.state.objs.some((o) => o.kind === 'text' && o.x === 3 && o.y === 3), 'word in the blast is gone');
  assert.ok(r.events.includes('boom'));
  assert.equal(r.lost, true);
});

test('ВИБУХ chain reaction', () => {
  // blast at x=2 hits the crate at 3, its blast hits the one at 4; the crate at 7 is too far
  const s = lvl('H=1.....', 'C=4&B...', '........', 'hcrcc..c', '........');
  const r = step(s, 'right');
  const crates = r.state.objs.filter((o) => o.name === 'crate').map((o) => o.x);
  assert.deepEqual(crates, [7]);
  assert.equal(r.events.filter((e) => e === 'boom').length, 3);
});

test('ЗГРАЯ: pushing one crate moves every crate', () => {
  const s = lvl('H=1......', 'C=4&N....', '.........', 'hc.......', '.....c...', '...c....w');
  const r = step(s, 'right');
  const xs = r.state.objs.filter((o) => o.name === 'crate').map((o) => `${o.x},${o.y}`).sort();
  assert.deepEqual(xs, ['2,3', '4,5', '6,4']);
});

test('ЗГРАЯ: a blocked member stays put', () => {
  const s = lvl('H=1.....', 'C=4&N...', 'W=3.....', 'hc......', '......cw');
  const r = step(s, 'right');
  const xs = r.state.objs.filter((o) => o.name === 'crate').map((o) => o.x).sort();
  assert.deepEqual(xs, [2, 6]);
});

test('ЕХО repeats the previous move one turn late', () => {
  const s = lvl('H=1....', 'R=E....', '.......', 'h...r..', '.......');
  let r = step(s, 'right');
  assert.equal(find(r.state, 'rock').x, 4, 'nothing to echo on the first move');
  r = step(r.state, 'down');
  assert.equal(find(r.state, 'rock').x, 5, 'echoes the earlier "right"');
  r = step(r.state, 'wait');
  assert.equal(find(r.state, 'rock').y, 4, 'echoes the earlier "down"');
  r = step(r.state, 'left');
  assert.equal(find(r.state, 'rock').y, 4, 'echoes the wait: stays');
});

test('СЛІД leaves leaves, and ЛИСТ ЦЕ СТОП walls you in', () => {
  const s = lvl('H=1&P..', 'L=3....', '.......', 'h......');
  let r = step(s, 'right');
  r = step(r.state, 'right');
  const leaves = r.state.objs.filter((o) => o.name === 'leaf').map((o) => o.x).sort();
  assert.deepEqual(leaves, [0, 1]);
  r = step(r.state, 'left');
  assert.equal(r.changed, true, 'turning to face the leaf still counts as a turn');
  assert.equal(find(r.state, 'hedgehog').x, 2, 'cannot walk back over a СТОП leaf');
});

test('ЕХО: a blocked move that turns you still counts as your previous move', () => {
  const s = lvl('H=1...', 'R=E...', 'W=3...', 'w.....', 'hr....');
  let r = step(s, 'up'); // blocked by the wall, but the hedgehog turns → a real turn
  assert.equal(r.changed, true);
  r = step(r.state, 'right');
  assert.equal(find(r.state, 'rock').y, 3, 'the rock echoes "up"');
});

test('ЕХО: a no-op input is not remembered', () => {
  const s = lvl('H=1...', 'R=E...', 'W=3...', 'w.....', 'h..r..');
  let r = step(s, 'right');          // real move
  const again = step(r.state, 'wait'); // rock echoes right
  assert.equal(find(again.state, 'rock').x, 4);
});

// Boards the campaign never has, but a player's own level (or a crafted link) can.
test('a stack of pushable objects moves as one and stays on the board', () => {
  const s = lvl('H=1....', 'A=C&R..', 'C=4.R=4', '.......', '...ha..');
  const at = (st, n) => find(st, n).x;
  let r = step(s, 'right');
  assert.deepEqual([at(r.state, 'crate'), at(r.state, 'rock')], [5, 5], 'both move one cell');
  r = step(r.state, 'right');
  assert.deepEqual([at(r.state, 'crate'), at(r.state, 'rock')], [6, 6]);
  r = step(r.state, 'right');
  assert.deepEqual([at(r.state, 'hedgehog'), at(r.state, 'crate'), at(r.state, 'rock')], [5, 6, 6], 'the edge blocks the whole stack');
});

test('objects that keep turning into several others stop multiplying at MAX_OBJS', () => {
  let s = lvl('H=1.A=C&R', 'C=A&R....', 'R=A&C....', 'h.a......');
  for (let i = 0; i < 60; i++) s = step(s, i % 2 ? 'left' : 'right').state;
  assert.ok(s.objs.length <= MAX_OBJS, `${s.objs.length} objects`);
  assert.ok(find(s, 'hedgehog'), 'the game goes on');
});

test('pushing a long row of stacks is not exponential', () => {
  const pad = (x) => x.padEnd(15, '.');
  const s = lvl(pad('H=1'), pad('A=C&R&K&D'), pad('C=4.R=4'), pad('K=4.D=4'), pad('h' + 'a'.repeat(13)));
  const t = performance.now();
  const r = step(s, 'right');
  assert.equal(find(r.state, 'hedgehog').x, 1, 'the row moves');
  assert.ok(performance.now() - t < 500, `one turn took ${Math.round(performance.now() - t)} ms`);
});
