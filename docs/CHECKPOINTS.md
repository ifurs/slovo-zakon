# Слово — закон: checkpoints

Newest on top.

## 2026-12-14 · Second review fixes · S1.5

- Two-tab save loss: new `src/progress.js` merges completions with the stored copy on every write; `main.js` listens for `storage` and merges the other tab's wins (and its sound setting). Repro before: win in tab A, toggle sound in tab B → stored `done: []`; after: `done: ["Перші кроки"]`, `muted: true`, and tab B's menu shows the win.
- Service worker: only `./` and `./index.html` navigations are stored as the start page `./`; others keep their own URL. Repro before: after opening `style.css`, the cached `./` was `text/css` and the offline launch showed CSS; after: `text/html`, offline launch boots the game. `CACHE` `v5` → `v6`; `src/progress.js` and `src/attempt.js` added to `CORE`.
- Move count: new `src/attempt.js` keeps the attempt's count; restart resets it, undo restores it. Repro before: 1 move, restart, 10-move solution → «Ходів: 12»; after: «Ходів: 10», 9 after one undo.
- Tests: `tests/progress.test.js` (5), `tests/attempt.test.js` (3), `tests/sw.test.js` +3 fetch cases (the style.css case fails on the old `sw.js`).
- Check: `npm test` → `ℹ pass 245`, `ℹ fail 0`.

## 2026-12-13 · v1.0 finish pass · S1.1–S1.4

- `sw.js`: activate deletes only `slovo-zakon-*` caches other than the current one, so Kit the Cat and other games on `ifurs.github.io` keep their offline copies. `CACHE` `slovo-zakon-v4` → `v5` (hand bump; Pages still serves the branch).
- New `tests/sw.test.js`: runs the real activate handler in a `vm` sandbox with one own obsolete cache and two sibling caches; only the own one goes. Fails on the old `sw.js`.
- Two `ʼ` apostrophes in level hints (ch1, ch3) → `’`, the project's style.
- Playtest (headless Playwright, 375×812 touch and 1280×800 keyboard): levels 1–3 by d-pad taps, swipe, undo, rules sheet, menu, reload, offline reload, landscape, desktop keys; no errors, no overflow, no bugs found. Real-browser SW check: `["kit-sibling","slovo-zakon-v5"]` left after activation.
- Ukrainian: `uk-text-check` 0 errors.
- Check: `npm test` → `ℹ pass 234`, `ℹ fail 0`.
- Open (held for Ivan): push the branch; switch Settings → Pages → Source to "GitHub Actions".
