import { loadLevel, step, parseRules, describeRules, WORDS } from './engine.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { Renderer, clearCssCache } from './render.js';
import { sfx, setMuted, isMuted } from './sound.js';
import { MUTE_KEY, isProgressKey, readProgress, mergeStored, saveWin, saveMuted } from './progress.js';
import { newAttempt, recordMove, undoMove, restartAttempt, attemptDirs } from './attempt.js';
import { codeFromHash, decodeLevel, toMap } from './share.js';
import { boardOf } from './own.js';
import { createWorkshop, untitled } from './workshop.js';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#board');
const renderer = new Renderer(canvas);

// ---------- persistence ----------

const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const FIRST = CHAPTERS[0].levels;
const progress = readProgress(storage, FIRST);

// index: a campaign level, or null for a player's own level; then `custom` is
// { level, id, board } (made here) or { level } (opened from someone's link).
let game = null; // { index, custom, initial, state, moves, history, rules, won, lost }

setMuted(progress.muted);

// Another tab saved: take its completions (never drop ours), or its sound choice. A sound change leaves
// the menu alone; a win updates the open menu in place, so focus and scroll stay where the player left them.
window.addEventListener('storage', (e) => {
  if (!isProgressKey(e.key)) return;
  if (e.key === MUTE_KEY || e.key === null) {
    const { muted } = readProgress(storage, FIRST);
    if (muted !== isMuted()) { setMuted(muted); progress.muted = muted; updateMuteButton(); }
    if (e.key === MUTE_KEY) return;
  }
  const before = progress.done.size;
  mergeStored(storage, progress, FIRST);
  if (progress.done.size !== before && !$('#menu').hidden) refreshMenu();
});

// ---------- game flow ----------

function startLevel(index) {
  const level = LEVELS[index];
  const chapter = CHAPTERS[level.chapter];
  begin(level, { index, custom: null }, {
    num: `Розділ ${level.chapter + 1} «${chapter.name}» · ${level.inChapter + 1} / ${chapter.levels.length}`,
    name: level.name,
    hint: level.hint,
  });
}

const workshop = createWorkshop({
  storage,
  onPlay: ({ id, level }) => begin(toMap(level), { index: null, custom: { level, id, board: boardOf(level) } }, {
    num: 'Мій рівень',
    name: untitled(level),
    hint: 'Пройди рівень, і ним можна буде поділитися.',
  }),
});

// A level from a link: straight into play, whatever was on screen. It is never written to the player's progress.
function startShared(level) {
  workshop.closeAll();
  $('#notice').close();
  begin(toMap(level), { index: null, custom: { level } }, {
    num: 'Рівень від іншого гравця',
    name: untitled(level),
    hint: 'Цей рівень склав інший гравець. На твій прогрес у грі він не впливає.',
  });
}

const LINK_ERRORS = {
  newer: 'Його створено в новішій версії гри. Онови сторінку й відкрий посилання ще раз.',
  big: 'Він завеликий для цієї гри. Попроси автора надіслати інше посилання.',
  broken: 'Посилання пошкоджене або неповне. Попроси автора скопіювати його ще раз.',
};

/** Opens the level in the page's address, if there is one. Returns whether a level started. */
function openLink() {
  const code = codeFromHash(location.hash);
  if (code === null) return false;
  const r = decodeLevel(code);
  if (r.ok) { startShared(r.level); return true; }
  dropLink();
  $('#notice-text').textContent = LINK_ERRORS[r.error];
  if (!$('#notice').open) $('#notice').showModal();
  return false;
}
// The address keeps the link while its level is in play, so a reload stays on it.
function dropLink() {
  if (codeFromHash(location.hash) !== null) history.replaceState(null, '', location.pathname + location.search);
}
window.addEventListener('hashchange', openLink);

function begin(map, which, text) {
  if (which.index !== null || which.custom.id) dropLink();
  const initial = loadLevel(map);
  game = { ...which, ...newAttempt(initial), rules: parseRules(initial), won: false, lost: false };
  renderer.layout(game.state);
  renderer.reset(game.state);
  $('#level-num').textContent = text.num;
  $('#level-name').textContent = text.name;
  $('#hint').textContent = text.hint;
  $('#edit-own').hidden = !game.custom?.id;
  hideBanner();
  showMenu(false);
  toggleRules(false);
  updateRules();
  updateRotateTip();
  updateGoalTip();
}

function turn(dir) {
  if (!game || game.won || game.lost) return;
  const prev = game.state;
  const r = step(prev, dir);
  if (!r.changed) { if (dir !== 'wait') sfx('bump'); return; }
  recordMove(game, r.state, dir);
  game.rules = r.rules;
  renderer.sync(game.state, false, prev);

  const rulesBefore = ruleSignature(parseRules(prev));
  const rulesAfter = ruleSignature(r.rules);
  if (r.events.includes('boom')) { sfx('boom'); renderer.shake = 1; }
  else if (r.events.length) { sfx('poof'); renderer.shake = 0.4; }
  else if (rulesBefore !== rulesAfter) sfx('rule');
  else sfx('step');

  updateRules();
  if (game.history.length === 1) { updateRotateTip(); updateGoalTip(); }
  game.lost = r.lost;
  if (r.won) win();
  else if (r.lost) showBanner('lost');
  else hideBanner();
}

function undo() {
  if (!game || !undoMove(game)) return;
  // undoMove brings back the board's outcome too: undoing a restart of a lost board is lost again.
  game.rules = parseRules(game.state);
  renderer.sync(game.state);
  if (game.won) showBanner('won');
  else if (game.lost) showBanner('lost');
  else hideBanner();
  updateRules();
  sfx('undo');
}

function restart() {
  if (!game) return;
  restartAttempt(game);
  game.rules = parseRules(game.state);
  game.won = false;
  game.lost = false;
  renderer.reset(game.state);
  hideBanner();
  updateRules();
  sfx('undo');
}

function win() {
  game.won = true;
  if (!game.custom) saveWin(storage, progress, LEVELS[game.index].name);
  else if (game.custom.id) workshop.solved(game.custom.id, game.custom.board, attemptDirs(game));
  sfx('win');
  renderer.confetti(game.state);
  setTimeout(() => { if (game?.won) showBanner('won'); }, 450);
}

function next() {
  if (!game) return;
  if (game.custom?.id) workshop.edit(game.custom.id);
  else if (game.custom) showMenu(true);
  else if (game.index + 1 < LEVELS.length) startLevel(game.index + 1);
  else showMenu(true);
}

function ruleSignature(rs) {
  return rs.rules.map((r) => r.subject + '>' + r.target).sort().join(',');
}

// ---------- UI ----------

function chip(key) {
  const w = WORDS[key];
  const el = document.createElement('span');
  el.className = `chip chip-${w.kind}`;
  el.style.setProperty('--c', w.color);
  el.textContent = w.label;
  return el;
}

function updateRules() {
  const list = $('#rules');
  list.replaceChildren();
  const rules = describeRules(game.rules);
  if (!rules.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Жодного правила';
    list.append(li);
    return;
  }
  for (const r of rules) {
    const li = document.createElement('li');
    li.append(chip(r.subject), chip('IS'));
    r.targets.forEach((tg, i) => {
      if (i) li.append(chip('AND'));
      li.append(chip(tg));
    });
    list.append(li);
  }
}

function showBanner(kind) {
  const b = $('#banner');
  b.hidden = false;
  b.dataset.kind = kind;
  const last = game.index + 1 >= LEVELS.length;
  if (kind === 'won' && game.custom) {
    // Fixed text and a number only: the level's title comes from a stranger and never goes into innerHTML.
    const main = !game.custom.id ? '<button class="btn primary" data-act="next">До меню</button><button class="btn" data-act="own">Скласти свій рівень</button>'
      : workshop.canShare(game.custom.id) ? '<button class="btn primary" data-act="share-own">Поділитися</button><button class="btn" data-act="next">Змінити</button>'
      : '<button class="btn primary" data-act="next">Змінити</button>';
    b.innerHTML = `
      <h2>Рівень пройдено!</h2>
      <p>Ходів: ${game.moves}</p>
      <div class="row">${main}<button class="btn" data-act="undo">Скасувати хід</button></div>`;
    focusBanner('.primary');
  } else if (kind === 'won') {
    b.innerHTML = `
      <h2>Рівень пройдено!</h2>
      <p>${last ? 'Це був останній рівень. Чудова робота!' : `Ходів: ${game.moves}`}</p>
      <div class="row">
        <button class="btn primary" data-act="next">${last ? 'До меню' : 'Далі →'}</button>
        <button class="btn" data-act="undo">Скасувати хід</button>
      </div>
      <small>Enter — далі</small>`;
    focusBanner('[data-act=next]');
  } else {
    b.innerHTML = `
      <h2>Нікого немає під правилом «ТИ»</h2>
      <p>Скасуй хід або почни рівень заново.</p>
      <div class="row">
        <button class="btn primary" data-act="undo">Скасувати (Z)</button>
        <button class="btn" data-act="restart">Заново (R)</button>
      </div>`;
  }
}
// The banner comes a moment after the win; the player may have opened the menu or a window by then.
function focusBanner(sel) {
  if ($('#menu').hidden && !document.querySelector('dialog[open]')) $('#banner').querySelector(sel).focus({ preventScroll: true });
}
function hideBanner() { $('#banner').hidden = true; }

const doneIn = (c) => CHAPTERS[c].levels.filter((l) => progress.done.has(l.name)).length;

// A chapter opens when ~70% of the previous one is solved; inside a chapter you may
// skip ahead up to two unsolved levels.
function isUnlocked(level) {
  const c = level.chapter;
  if (c > 0 && doneIn(c - 1) < Math.ceil(CHAPTERS[c - 1].levels.length * 0.7)) return false;
  return level.inChapter < doneIn(c) + 3;
}

// On a phone (narrow, or a short landscape screen) the nine chapters are folded: only the chapter of the
// level in play (or of the next level to solve) is open, the others are one-line headers to tap.
const FOLD_MENU = '(max-width: 700px), (max-height: 500px)';

function showMenu(open) {
  const menu = $('#menu');
  menu.hidden = !open;
  if (!open) return;
  const grid = $('#level-grid');
  grid.replaceChildren();
  const fold = matchMedia(FOLD_MENU).matches;
  const next = LEVELS.find((l) => isUnlocked(l) && !progress.done.has(l.name));
  const openChapter = game && !game.custom ? LEVELS[game.index].chapter : (next ? next.chapter : 0);
  CHAPTERS.forEach((chapter, ci) => {
    const head = document.createElement('h3');
    head.className = 'chapter-head';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'chapter-toggle';
    toggle.dataset.toggle = ci;
    const title = document.createElement('span');
    title.textContent = `Розділ ${ci + 1}. ${chapter.name}`;
    const count = document.createElement('small');
    count.dataset.chapter = ci;
    count.textContent = `${doneIn(ci)} / ${chapter.levels.length}`;
    toggle.append(title, count);
    head.append(toggle);
    grid.append(head);
    const row = document.createElement('div');
    row.className = 'level-row';
    row.id = `chapter-${ci}`;
    toggle.setAttribute('aria-controls', row.id);
    const expanded = !fold || ci === openChapter;
    toggle.setAttribute('aria-expanded', String(expanded));
    row.hidden = !expanded;
    toggle.addEventListener('click', () => {
      const show = row.hidden;
      row.hidden = !show;
      toggle.setAttribute('aria-expanded', String(show));
      if (show) head.scrollIntoView({ block: 'nearest' });
    });
    grid.append(row);
    LEVELS.forEach((lvl, i) => {
      if (lvl.chapter !== ci) return;
      const b = document.createElement('button');
      b.className = 'level-card';
      const locked = !isUnlocked(lvl);
      b.disabled = locked;
      if (progress.done.has(lvl.name)) b.classList.add('done');
      if (game && game.index === i) b.classList.add('current');
      const num = document.createElement('span');
      num.className = 'n';
      num.textContent = locked ? '🔒' : lvl.inChapter + 1;
      const name = document.createElement('span');
      name.className = 't';
      name.textContent = lvl.name;
      b.append(num, name);
      b.dataset.level = i;
      // The level in play: its card goes back to the attempt (restart is «Почати рівень заново»).
      const inPlay = game && game.index === i;
      if (inPlay) b.title = 'Повернутися до цього рівня';
      b.addEventListener('click', () => (game && game.index === i ? showMenu(false) : startLevel(i)));
      row.append(b);
    });
  });
  $('#menu-close').hidden = !game;
  $('#menu-restart').hidden = !game;
  const first = grid.querySelector('.level-card.current') || grid.querySelector('.level-card:not(:disabled):not(.done)') || grid.querySelector('.level-card');
  first?.focus({ preventScroll: true });
  first?.scrollIntoView({ block: 'center' });
}

// Another tab's win, while the menu is open: the same marks and locks as showMenu draws, changed in place.
function refreshMenu() {
  for (const count of document.querySelectorAll('#level-grid [data-chapter]')) {
    const ci = +count.dataset.chapter;
    count.textContent = `${doneIn(ci)} / ${CHAPTERS[ci].levels.length}`;
  }
  for (const b of document.querySelectorAll('#level-grid [data-level]')) {
    const lvl = LEVELS[+b.dataset.level];
    const locked = !isUnlocked(lvl);
    b.disabled = locked;
    b.classList.toggle('done', progress.done.has(lvl.name));
    b.querySelector('.n').textContent = locked ? '🔒' : lvl.inChapter + 1;
  }
}

// ---------- input ----------

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'wait',
};
let lastKeyTime = 0;

window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return; // the editor and the other windows have their own keys
  if (document.body.classList.contains('rules-open') && e.code === 'Escape') { toggleRules(false); e.preventDefault(); return; }
  if (!$('#menu').hidden) {
    if (e.code === 'Escape' && game) { showMenu(false); e.preventDefault(); }
    return;
  }
  if (game?.won && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
    // a banner button the player moved focus to (Tab) does its own job: Enter on «Скасувати хід» undoes
    const f = document.activeElement;
    if (f?.closest?.('#banner [data-act]') && f.dataset.act !== 'next') return;
    e.preventDefault(); next(); return;
  }
  const dir = KEYMAP[e.code];
  if (dir) {
    e.preventDefault();
    const now = performance.now();
    if (e.repeat && now - lastKeyTime < 110) return;
    lastKeyTime = now;
    turn(dir);
    return;
  }
  if (e.code === 'KeyZ' || e.code === 'Backspace') {
    e.preventDefault();
    const now = performance.now();
    if (e.repeat && now - lastKeyTime < 70) return;
    lastKeyTime = now;
    undo();
  } else if (e.code === 'KeyR') { e.preventDefault(); restart(); }
  else if (e.code === 'Escape') { e.preventDefault(); showMenu(true); }
  else if (e.code === 'KeyM') { toggleMute(); }
});

// swipe on the board
let touchStart = null;
canvas.addEventListener('pointerdown', (e) => { touchStart = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!touchStart) return;
  const dx = e.clientX - touchStart.x, dy = e.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
});

canvas.addEventListener('pointercancel', () => { touchStart = null; });

// On-screen buttons. Moves and undo fire on press and repeat while held;
// their click (which follows the press) is ignored unless it came from the keyboard.
function press(el) {
  if (el.dataset.dir) turn(el.dataset.dir);
  else if (el.dataset.act === 'undo') undo();
}
let holdTimer = null;
function stopHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  document.querySelectorAll('.dpad .held').forEach((b) => b.classList.remove('held'));
}
// Undo (and any other single .rep button outside the cross) repeats while held.
document.querySelectorAll('.dpad .pad-side.rep').forEach((el) => {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    stopHold();
    el.classList.add('held');
    press(el);
    const repeat = (delay) => { holdTimer = setTimeout(() => { press(el); repeat(140); }, delay); };
    repeat(380);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, stopHold);
});

// The cross works as one touch pad: the direction is taken from where the thumb is relative to the
// centre, so the gaps between buttons count too, and sliding the thumb switches direction like a joystick.
const cross = document.querySelector('.cross');
let padDir = null, padPointer = null;
function padDirAt(e) {
  const r = cross.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
  if (Math.abs(x) < r.width / 6 && Math.abs(y) < r.height / 6) return 'wait';
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}
function padGo(dir) {
  stopHold();
  padDir = dir;
  const btn = cross.querySelector(`[data-dir="${dir}"]`);
  btn?.classList.add('held');
  turn(dir);
  const repeat = (delay) => { holdTimer = setTimeout(() => { turn(dir); repeat(140); }, delay); };
  repeat(380);
}
function padEnd(e) {
  if (padPointer !== e.pointerId) return;
  padPointer = null; padDir = null;
  stopHold();
}
cross.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  try { cross.setPointerCapture(e.pointerId); } catch { /* not capturable: still works without it */ }
  padPointer = e.pointerId;
  padGo(padDirAt(e));
});
cross.addEventListener('pointermove', (e) => {
  if (padPointer !== e.pointerId) return;
  const d = padDirAt(e);
  if (d === padDir) return;
  if (d === 'wait') { stopHold(); padDir = d; return; }   // passing through the centre does not wait
  padGo(d);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cross.addEventListener(ev, padEnd);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act], [data-dir]');
  if (!el) return;
  if (el.classList.contains('rep')) { if (e.detail === 0) press(el); return; }
  if (el.dataset.dir) { turn(el.dataset.dir); return; }
  const act = el.dataset.act;
  if (act === 'install') { installApp(); return; }
  if (act === 'rules') { toggleRules(); return; }
  if (act === 'close-rules') { toggleRules(false); return; }
  if (act === 'restart-from-menu') { restart(); showMenu(false); return; }
  if (act === 'undo') undo();
  else if (act === 'restart') restart();
  else if (act === 'menu') showMenu(true);
  else if (act === 'next') next();
  else if (act === 'mute') toggleMute();
  else if (act === 'close-menu') showMenu(false);
  else if (act === 'own') workshop.openList();
  else if (act === 'edit-own') workshop.edit(game.custom.id);
  else if (act === 'share-own') workshop.share(game.custom.id);
  else if (act === 'close-notice') $('#notice').close();
});

// Phones: rules and hint live in a bottom sheet.
function toggleRules(open = !document.body.classList.contains('rules-open')) {
  document.body.classList.toggle('rules-open', open);
}

// Phones in portrait: a wide board gets tiny tiles; suggest turning the phone.
function updateRotateTip() {
  const tip = $('#rotate-tip');
  const portraitPhone = matchMedia('(max-width: 820px) and (orientation: portrait)').matches;
  tip.hidden = !(game && portraitPhone && game.history.length === 0 && renderer.tile < 27 && game.state.w > game.state.h);
}

// The first level and a level from a friend say what to do on the board itself; the others leave the hint in its sheet.
function updateGoalTip() {
  const shared = game?.custom && !game.custom.id;
  $('#goal-tip').textContent = shared ? 'Рівень від друга. Стань на те, що — ПЕРЕМОГА.' : 'Веди їжака до яблука: свайпом або кнопками.';
  $('#goal-tip').hidden = !(game && game.history.length === 0 && (shared || game.index === 0));
}

function toggleMute() {
  setMuted(!isMuted());
  saveMuted(storage, progress, isMuted());
  updateMuteButton();
}
function updateMuteButton() {
  const b = $('#mute');
  b.textContent = isMuted() ? '🔇' : '🔊';
  b.title = isMuted() ? 'Увімкнути звук (M)' : 'Вимкнути звук (M)';
}

// ---------- loop ----------

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (game) renderer.draw(game.state, game.rules, now / 1000, dt);
  requestAnimationFrame(frame);
}

function onResize() {
  renderer.resize(game?.state);
  updateRotateTip();
}
window.addEventListener('resize', onResize);
// The board area also changes size when the hint or rule list changes length (phone layout).
if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(canvas.parentElement);

// ---------- install / offline ----------

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#install').hidden = false;
});
window.addEventListener('appinstalled', () => { installPrompt = null; $('#install').hidden = true; });
async function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  $('#install').hidden = true;
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => clearCssCache());

async function boot() {
  try { await document.fonts.load('800 20px "Rubik"', 'ЇЖАК ЦЕ ТИ'); } catch { /* fallback font */ }
  updateMuteButton();
  renderer.resize();
  const firstUnfinished = LEVELS.findIndex((l) => !progress.done.has(l.name) && isUnlocked(l));
  if (!openLink()) {
    startLevel(firstUnfinished === -1 ? 0 : firstUnfinished);
    if (progress.done.size) showMenu(true);
  }
  requestAnimationFrame(frame);
}
boot();

// Exposed for debugging in the console.
window.__game = () => game;
window.__level = (i) => startLevel(i);
