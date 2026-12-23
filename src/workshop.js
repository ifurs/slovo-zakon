// «Мої рівні»: the list of the player's own levels, the level editor and the share window.
// The board model is share.js's level ({ title, w, h, cells }); storage is own.js. main.js plays the levels.
import { loadLevel, parseRules, has, WORDS, NOUN_BY_OBJ } from './engine.js';
import { Renderer, drawTile } from './render.js';
import { MIN_SIDE, MAX_W, MAX_H, cleanTitle, linkFor, tileOf, toMap } from './share.js';
import { MAX_OWN, OWN_PREFIX, newId, boardOf, isSolved, movesText, winsWith, readOwn, listOwn, saveOwn, deleteOwn } from './own.js';

const $ = (sel) => document.querySelector(sel);

// A new level starts playable: two rules, a hedgehog and an apple. The third rule makes the wall, the brush in hand, stop someone.
const STARTER = {
  title: '', w: 9, h: 9,
  cells: ['.........', '.H=1.....', '.........', '.........', '.h.....a.', '.........', '.........', '.....A=2.', '.W=3.....'].join(''),
};

// ЦЕ and І are on both word tabs: every rule needs them.
const TABS = {
  objects: 'hwca~fkdtrmilx',
  nouns: '=&HWCAVFKDTRXGISL',
  props: '=&123456789ZMBNEP',
};
// What a property does to the object that has it: one line under the palette, so that the editor can be used before
// the campaign has taught the word. tests/workshop.test.js wants a line for every property.
export const PROP_HELP = {
  YOU: 'цим керуєш ти.',
  WIN: 'стань на це, і рівень пройдено.',
  STOP: 'крізь це не пройти.',
  PUSH: 'це можна штовхати.',
  HURT: 'станеш на це — зникнеш.',
  SINK: 'зникає разом з усім, що на нього потрапить.',
  OPEN: 'відчиняє ЗАМОК, і зникають обоє.',
  SHUT: 'його відчиняє ВІДМИЧКА, і зникають обоє.',
  MOVE: 'щоходу йде сам, а перед перешкодою розвертається.',
  HOT: 'розтоплює все, що ТАНЕ.',
  MELT: 'зникає там, де ЖАР.',
  EXPLODE: 'щось стане на нього — і зникне все довкола.',
  FLOCK: 'рушить один — за ним усі такі самі.',
  ECHO: 'повторює твій попередній хід.',
  TRAIL: 'лишає листок на кожній клітинці, з якої йде.',
};
const FOX_TURN = { x: 'v', v: 'y', y: '^', '^': 'x' };
const ERASER = '.';
const UNDO_LIMIT = 200;

export const untitled = (level) => level.title || 'Без назви';

const NOTES = {
  full: `Уже є ${MAX_OWN} рівнів. Щоб зберегти новий, видали якийсь зі старих.`,
  failed: 'Браузер не дає зберегти рівень. Він пропаде, коли закриєш сторінку.',
};

/** @param {{ storage: Storage|null, onPlay: (rec) => void }} options */
export function createWorkshop({ storage, onPlay }) {
  const own = $('#own'), editor = $('#editor'), shareBox = $('#share');

  let draft = null; // the level open in the editor: { id, level, proof }
  // Levels that could not be stored: id → { rec, why: 'full' | 'failed' }. They stay in the list and playable while
  // the page is open, and are stored as soon as there is room.
  const unsaved = new Map();
  let undoStack = [];
  let brush = 'w', tab = 'objects';

  const get = (id) => unsaved.get(id)?.rec ?? readOwn(storage, id);

  function persist(rec) {
    const result = saveOwn(storage, rec);
    if (result === 'ok') unsaved.delete(rec.id);
    else unsaved.set(rec.id, { rec, why: result });
  }

  function allLevels() {
    const stored = listOwn(storage).filter((r) => !unsaved.has(r.id));
    return [...stored, ...[...unsaved.values()].map((u) => u.rec)].sort((a, b) => (a.id < b.id ? 1 : -1));
  }

  // ---------- the list ----------

  function button(act, text, primary = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = primary ? 'btn primary' : 'btn';
    b.dataset.own = act;
    b.textContent = text;
    return b;
  }

  function drawList() {
    for (const { rec } of [...unsaved.values()]) persist(rec); // there may be room now
    const levels = allLevels();
    const items = levels.map((rec) => {
      const li = document.createElement('li');
      li.dataset.id = rec.id;
      const solved = isSolved(rec);
      const name = document.createElement('b');
      name.textContent = untitled(rec.level);
      const state = document.createElement('small');
      state.textContent = (solved ? `✓ Пройдено, ходів: ${rec.proof.moves.length}` : 'Ще не пройдено') + (unsaved.has(rec.id) ? ' · Не збережено' : '');
      const row = document.createElement('div');
      row.className = 'own-actions';
      const share = button('share', 'Поділитися');
      share.disabled = !solved;
      if (!solved) share.title = 'Спершу пройди рівень';
      row.append(button('play', 'Грати', true), button('edit', 'Змінити'), share);
      li.append(name, state, row, button('delete', 'Видалити'));
      return li;
    });
    $('#own-list').replaceChildren(...items);
    const full = levels.length >= MAX_OWN;
    own.querySelector('[data-own=new]').disabled = full;
    $('#own-note').textContent = full ? NOTES.full : levels.length ? `Рівнів: ${levels.length} з ${MAX_OWN}` : 'Тут поки порожньо.';
  }

  function openList() {
    drawList();
    if (!own.open) own.showModal();
  }

  own.addEventListener('click', (e) => {
    const b = e.target.closest('[data-own]');
    if (!b) return;
    const act = b.dataset.own;
    if (act === 'close') return own.close();
    if (act === 'new') return edit({ id: newId(), level: STARTER, proof: null });
    const rec = get(b.closest('li').dataset.id);
    if (!rec) return drawList(); // deleted in another tab
    if (act === 'play') play(rec);
    else if (act === 'edit') edit(rec);
    else if (act === 'share') share(rec);
    else if (act === 'delete') {
      // The second tap deletes, but not a double tap; anything else calls it off.
      if (b.dataset.sure) {
        if (e.timeStamp - b.dataset.sure < 500) return;
        unsaved.delete(rec.id);
        deleteOwn(storage, rec.id);
        drawList();
        own.querySelector('[data-own=new]').focus();
        return;
      }
      b.dataset.sure = e.timeStamp;
      b.textContent = 'Точно видалити?';
      b.addEventListener('blur', () => { delete b.dataset.sure; b.textContent = 'Видалити'; }, { once: true });
      b.focus();
    }
  });

  // Another tab changed the list (null: the whole storage was cleared), or the very level open here: show its
  // version, or the next change here would overwrite it.
  window.addEventListener('storage', (e) => {
    if (e.key !== null && !e.key.startsWith(OWN_PREFIX)) return;
    if (own.open) drawList();
    if (!editor.open || e.key !== OWN_PREFIX + draft.id) return;
    const rec = readOwn(storage, draft.id);
    if (!rec) return update('Рівень видалено в іншій вкладці. Будь-яка зміна збереже його знову.');
    load(rec);
    update('Рівень змінено в іншій вкладці.');
  });

  // ---------- the editor ----------

  const board = $('#ed-board');
  const renderer = new Renderer(board);
  let view = null; // { state, rules } of the cells on screen, not yet played: no transformations

  // One object per cell with the cell's number as its id.
  function show(cells, { w, h } = draft.level) {
    const objs = [];
    [...cells].forEach((ch, i) => {
      const t = tileOf(ch);
      if (t) objs.push({ id: i + 1, ...t, x: i % w, y: Math.floor(i / w) });
    });
    const resized = !view || view.state.w !== w || view.state.h !== h;
    const state = { w, h, objs };
    view = { state, rules: parseRules(state) };
    if (resized) { renderer.layout(state); renderer.reset(state); } else renderer.sync(state);
  }

  let last = 0;
  function frame(now) {
    if (!editor.open) return;
    renderer.draw(view.state, view.rules, now / 1000, Math.min(0.05, (now - last) / 1000));
    last = now;
    drawGrid();
    requestAnimationFrame(frame);
  }

  function drawGrid() {
    const { ctx, tile: t, ox, oy } = renderer;
    const { w, h, objs } = view.state;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x++) { ctx.moveTo(x * t, 0); ctx.lineTo(x * t, h * t); }
    for (let y = 0; y <= h; y++) { ctx.moveTo(0, y * t); ctx.lineTo(w * t, y * t); }
    ctx.stroke();
    // A fox looks left or right only; the arrow shows all four ways it can set off (it matters for РУХ).
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(t * 0.34)}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    for (const o of objs) if (o.name === 'fox') ctx.fillText({ up: '↑', down: '↓', left: '←', right: '→' }[o.dir], (o.x + 1) * t - 2, o.y * t + 1);
    if (stroke?.at != null) {
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 2;
      ctx.strokeRect((stroke.at % w) * t + 1, Math.floor(stroke.at / w) * t + 1, t - 2, t - 2);
    }
    ctx.restore();
  }

  function load(rec) {
    draft = rec;
    undoStack = [];
    view = null;
    stroke = null;
    $('#ed-title').value = rec.level.title;
    show(rec.level.cells);
    update();
  }

  function edit(rec) {
    if (!editor.open) editor.showModal();
    drawPalette();
    renderer.resize();
    load(rec);
    board.focus({ preventScroll: true }); // not the title: on a phone that would open the keyboard
    requestAnimationFrame(frame);
  }

  function commit(next) {
    undoStack.push(draft.level);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    apply(next);
  }
  function apply(next) {
    draft = { ...draft, level: { ...next, title: draft.level.title } };
    show(draft.level.cells);
    persist(draft);
    update();
  }
  function undo() {
    if (stroke || !undoStack.length) return;
    apply(undoStack.pop());
  }

  function resizeBoard(axis, by) {
    if (stroke) return;
    const { w, h, cells } = draft.level;
    const nw = axis === 'w' ? w + by : w, nh = axis === 'h' ? h + by : h;
    if (nw < MIN_SIDE || nw > MAX_W || nh < MIN_SIDE || nh > MAX_H) return;
    let out = '';
    for (let y = 0; y < nh; y++) out += (y < h ? cells.slice(y * w, (y + 1) * w) : '').slice(0, nw).padEnd(nw, '.');
    commit({ ...draft.level, w: nw, h: nh, cells: out });
  }

  /** On the properties tab: what the chosen word does. */
  function wordHelp() {
    if (tab !== 'props') return '';
    const { name } = tileOf(brush) || {};
    return PROP_HELP[name] ? `${WORDS[name].label}: ${PROP_HELP[name]}` : 'Обери слово, і тут буде сказано, що воно робить.';
  }

  function update(message = '') {
    const { w, h } = draft.level;
    const solved = isSolved(draft);
    $('#ed-w').textContent = w;
    $('#ed-h').textContent = h;
    const size = (axis, by, off) => { editor.querySelector(`[data-size="${axis}${by}"]`).disabled = off; };
    size('w', '-', w <= MIN_SIDE); size('w', '+', w >= MAX_W);
    size('h', '-', h <= MIN_SIDE); size('h', '+', h >= MAX_H);
    editor.querySelector('[data-ed=undo]').disabled = !undoStack.length;
    editor.querySelector('[data-ed=share]').disabled = !solved;
    $('#ed-status').textContent = message || NOTES[unsaved.get(draft.id)?.why] || wordHelp()
      || (solved ? 'Рівень пройдено, можна ділитися.' : 'Щоб поділитися, спершу пройди рівень.');
  }

  function drawPalette() {
    for (const b of editor.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    const size = 40, dpr = window.devicePixelRatio || 1;
    $('#ed-palette').replaceChildren(...[...TABS[tab]].map((ch) => {
      const t = tileOf(ch);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-tile';
      b.dataset.tile = ch;
      const label = t.kind === 'text' ? `слово ${WORDS[t.name].label}` : WORDS[NOUN_BY_OBJ[t.name]].label.toLowerCase();
      b.title = PROP_HELP[t.name] ? `${label}: ${PROP_HELP[t.name]}` : label;
      b.setAttribute('aria-label', label);
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(size * dpr);
      const ctx = c.getContext('2d');
      ctx.scale(dpr, dpr);
      drawTile(ctx, t, 0, 0, size);
      b.append(c);
      return b;
    }));
    markBrush();
  }
  function markBrush() {
    for (const b of editor.querySelectorAll('[data-tile]')) b.setAttribute('aria-pressed', String(b.dataset.tile === brush));
  }

  // Drawing. An object or the eraser paints every cell the finger crosses. A word is placed once: while the finger
  // is down it follows it, so a missed cell can be corrected before letting go. One stroke is one undo step.
  let stroke = null; // { pointer, before, cells, at, brush }

  function cellAt(e) {
    const r = board.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - renderer.ox) / renderer.tile);
    const y = Math.floor((e.clientY - r.top - renderer.oy) / renderer.tile);
    const { w, h } = draft.level;
    return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : null;
  }
  const put = (cells, i, ch) => cells.slice(0, i) + ch + cells.slice(i + 1);

  function strokeTo(at) {
    const { w } = draft.level;
    const from = stroke.at;
    stroke.at = at;
    if (stroke.word) stroke.cells = at === null ? stroke.before : put(stroke.before, at, stroke.brush);
    else if (at !== null) {
      // Fill the cells between two pointer events, or a quick swipe leaves gaps.
      const x1 = at % w, y1 = Math.floor(at / w);
      const x0 = from === null ? x1 : from % w, y0 = from === null ? y1 : Math.floor(from / w);
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) {
        stroke.cells = put(stroke.cells, Math.round(y0 + ((y1 - y0) * i) / n) * w + Math.round(x0 + ((x1 - x0) * i) / n), stroke.brush);
      }
    }
    show(stroke.cells);
  }

  board.addEventListener('pointerdown', (e) => {
    if (stroke || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    const at = cellAt(e);
    if (at === null) return;
    try { board.setPointerCapture(e.pointerId); } catch { /* still works without it */ }
    const { cells } = draft.level;
    // The right mouse button erases. Tapping a fox with the fox turns it.
    let ch = e.button === 2 ? ERASER : brush;
    if (ch === 'x' && FOX_TURN[cells[at]]) ch = FOX_TURN[cells[at]];
    stroke = { pointer: e.pointerId, before: cells, cells, at: null, brush: ch, word: tileOf(ch)?.kind === 'text' };
    strokeTo(at);
  });
  board.addEventListener('pointermove', (e) => {
    if (stroke?.pointer !== e.pointerId) return;
    const at = cellAt(e);
    if (at !== stroke.at) strokeTo(at);
  });
  board.addEventListener('pointerup', (e) => {
    if (stroke?.pointer !== e.pointerId) return;
    const { before, cells } = stroke;
    stroke = null;
    if (cells !== before) commit({ ...draft.level, cells });
  });
  for (const ev of ['pointercancel', 'lostpointercapture']) {
    board.addEventListener(ev, (e) => {
      if (stroke?.pointer !== e.pointerId) return;
      stroke = null;
      show(draft.level.cells);
    });
  }
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  // Drawing is not a scroll gesture. Otherwise, after a quick stroke, the browser takes the next tap (on a palette
  // button, say) for the one that stops the scrolling, and it does nothing.
  board.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  $('#ed-title').addEventListener('input', (e) => {
    draft = { ...draft, level: { ...draft.level, title: cleanTitle(e.target.value) } };
    persist(draft);
    update();
  });
  $('#ed-title').addEventListener('change', (e) => { e.target.value = draft.level.title; });
  $('#ed-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

  editor.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tile) { brush = b.dataset.tile; markBrush(); update(); return; }
    if (b.dataset.tab) { tab = b.dataset.tab; drawPalette(); update(); return; }
    if (b.dataset.size) { resizeBoard(b.dataset.size[0], b.dataset.size[1] === '+' ? 1 : -1); return; }
    const act = b.dataset.ed;
    if (act === 'close') editor.close();
    else if (act === 'undo') undo();
    else if (act === 'share') share(draft);
    else if (act === 'play') play(draft);
  });
  editor.addEventListener('keydown', (e) => {
    if (e.code === 'KeyZ' && e.target !== $('#ed-title')) { e.preventDefault(); undo(); }
  });
  editor.addEventListener('close', () => { stroke = null; if (own.open) drawList(); });

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { if (editor.open && view) renderer.resize(view.state); }).observe(board.parentElement);
  }

  // ---------- play and share ----------

  function play(rec) {
    const state = loadLevel(toMap(rec.level));
    const rules = parseRules(state);
    if (!state.objs.some((o) => has(rules, o, 'YOU'))) {
      if (!editor.open) edit(rec);
      update('Немає ким грати: склади на полі правило з «ТИ», наприклад «ЇЖАК ЦЕ ТИ».');
      return;
    }
    if (!get(rec.id)) persist(rec); // a new level played before any change
    closeAll();
    onPlay(rec);
  }

  /** The author won: the level can be shared. `board` is the board that was played (boardOf). */
  function solved(id, board, dirs) {
    const rec = get(id);
    if (!rec || boardOf(rec.level) !== board) return false; // deleted or changed since
    persist({ ...rec, proof: { board, moves: movesText(dirs) } });
    return true;
  }

  const canShare = (id) => { const rec = get(id); return !!rec && isSolved(rec); };

  function share(rec) {
    // The stored moves have to win in this version of the game too, not only in the one they were made in.
    if (!isSolved(rec) || !winsWith(rec.level, rec.proof.moves)) {
      if (!editor.open) edit(rec);
      draft = { ...draft, proof: null };
      persist(draft);
      update('Пройди рівень ще раз, і ним можна буде поділитися.');
      return;
    }
    $('#share-name').textContent = untitled(rec.level);
    $('#share-link').value = linkFor(rec.level, location.href);
    $('#share-note').textContent = 'Увесь рівень міститься в посиланні.';
    $('#share-send').hidden = !navigator.share;
    shareBox.showModal();
  }

  async function copyLink() {
    const input = $('#share-link');
    let ok = false;
    try { await navigator.clipboard.writeText(input.value); ok = true; } catch {
      input.select();
      try { ok = document.execCommand('copy'); } catch { /* the note below says what to do */ }
    }
    $('#share-note').textContent = ok ? 'Посилання скопійовано.' : 'Не вдалося скопіювати. Виділи посилання й скопіюй його.';
  }
  shareBox.addEventListener('click', (e) => {
    const act = e.target.closest('[data-share]')?.dataset.share;
    if (act === 'close') shareBox.close();
    else if (act === 'copy') copyLink();
    else if (act === 'send') {
      navigator.share({ title: 'Слово — закон', text: `Рівень «${$('#share-name').textContent}»`, url: $('#share-link').value }).catch(() => {});
    }
  });
  $('#share-link').addEventListener('focus', (e) => e.target.select());

  function closeAll() {
    for (const d of [shareBox, editor, own]) if (d.open) d.close();
  }

  return {
    openList,
    closeAll,
    solved,
    canShare,
    edit(id) { const rec = get(id); if (rec) edit(rec); else openList(); },
    share(id) { const rec = get(id); if (rec) share(rec); else openList(); },
  };
}
