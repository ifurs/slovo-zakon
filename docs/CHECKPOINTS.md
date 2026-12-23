# Слово — закон: checkpoints

Newest on top.

## 2026-12-23 · What a stranger tripped over on the live site

- A brand-new level in the editor now has «СТІНА ЦЕ СТОП»: the wall is the brush in hand, and without the rule the hedgehog walked through the walls a new player drew.
- On a phone the goal was only in the «правила» sheet. The first level and a level from a link now say what to do on the board, until the first move. The other campaign levels stay as they were.
- `CACHE` `v11` → `v12`. New tests in `tests/workshop.test.js` and `tests/browser.test.js`; all 294 pass.

## 2026-12-22 · The editor explains its words, bigger buttons · B18 (branch `claude/week-b18`)

- On «Властивості» the line under the palette says what the chosen word does («ВИР: зникає разом з усім, що на нього потрапить.»); before a choice it says to pick one. A new player can open the editor before the campaign has taught the words. The texts are `PROP_HELP` in `src/workshop.js`, checked against the engine's rules.
- On a touch screen every button is at least 40 px high (it was 33 px on «+ Новий рівень» and «Закрити», 37 px on «Мої рівні»); ↶, − and + are 40 px wide.
- Two new tests in `tests/workshop.test.js`: a line for every property, seen by touch at 375×812, 360×640 and 812×375 without moving the board; button heights in the header, the menu, the list and the share window. `CACHE` `v10` → `v11`.
- Check: `npm test` → `ℹ pass 292`, `ℹ fail 0`. On the old `style.css` two tests fail, without the word line one. Not checked: a real phone.

## 2026-12-22 · Level editor and shared links · E1, E2 (branch `claude/week-1222`)

- «Мої рівні» in the level menu: list (play, change, share, delete), editor (tiles by tap or drag, a word follows the finger, eraser, undo, 5×5 to 15×14), share window. New modules `src/share.js` (level ↔ link), `src/own.js` (storage), `src/workshop.js` (windows).
- Sharing needs the author's win on the same board; the moves are stored and replayed before the link is shown. A shared level opens straight into play as «Рівень від іншого гравця» and writes nothing to the campaign's progress. Broken, oversized and newer links get their own message, then the game goes on.
- Engine, for boards the campaign never has: a pushed stack moves as one (one object used to jump two cells, even off the board), `MAX_OBJS` = 1000 stops transformations that double every turn, and a row of stacks no longer takes exponential time.
- An independent review found seven problems, all fixed with tests: a level the browser couldn't store was lost on closing the editor; the same level in two tabs was overwritten; an invisible character between spaces in a title blocked saving; a double tap on «Видалити» deleted; resizing during a stroke; focus behind the menu after a quick Enter; a wrong word in the roadmap.
- `CACHE` `v9` → `v10`, three modules added to `CORE`. `tests/browser-env.js` now holds the server and browser that `browser.test.js` and `workshop.test.js` share.
- Check: `npm test` → `ℹ pass 290`, `ℹ fail 0`. 100 random levels survive encode and decode; the build-solve-share-open test runs by touch at 375×812 under `/slovo-zakon/` and `/`. A link also opens offline. Not checked: a real phone, the system share sheet (`navigator.share`), Safari.

## 2026-12-21 · Evening pass (branch `claude/evening-1221`)

- Phone menu folded by chapter (IDEAS): on a narrow (≤ 700 px) or short (≤ 500 px) screen only the chapter of the level in play (or of the next level to solve) is open; the other eight are one-line headers (`button[aria-expanded]`, ▸/▾) that open and close with a tap. Wide screens keep every chapter open. At 375×812 the menu is ~1500 px tall instead of ~5500; at 844×390 ~980 px.
- The current level's card goes back to the attempt instead of restarting it (IDEAS); restart stays on «⟲ Почати рівень заново». The menu's default focus now looks only at level cards, not the new chapter headers.
- Tests: three new cases in `tests/browser.test.js` (folded at 375×812 with the chapter in play open and headers toggling; all nine open at 1280×800; tapping the current card keeps the 3 moves) and the sticky «Повернутися до гри» case now opens three chapters first so the list is still longer than the screen. On the old `main.js`/`style.css` the fold and card cases fail. `CACHE` `v8` → `v9`.
- Check: `npm test` → `ℹ pass 256`, `ℹ fail 0`. Screenshots of the menu at 375×812 and 844×390 look right. Not checked: a real phone.

## 2026-12-15 · Codex round 4 fixes · R4.1–R4.5

- Saves (R4.1, R4.2): `src/progress.js` now writes one key per won level (`slovo-zakon:won:<name>`) and a separate sound key (`slovo-zakon:muted`) that only the sound button writes. No write reads and rewrites a shared record, so two tabs that read before either wrote keep both wins, and a win can't undo another tab's mute. The old `slovo-zakon:v2` and v1 records are still read.
- Undo (R4.3): undo entries keep the board's outcome; lose on «Стіна не вічна» (↑↑↑), R, Z → the lost banner is back and the board takes no moves.
- Menu (R4.4): another tab's sound change leaves the menu alone; a win updates the open menu in place (`refreshMenu`), so the focused level stays focused and Enter opens it.
- Tests (R4.5 and the above): new `tests/browser.test.js` drives the real game in headless Chromium (banner «Ходів: 10» after → R and the solution; the lost restart undo; two tabs with the menu open). Each of its three tests went red on a copy with its fix reverted. `progress.test.js` rewritten for the per-level keys (interleaved reads, stale mute), one new `attempt.test.js` case. `CACHE` `v6` → `v7`.
- Check: `npm test` → `ℹ pass 250`, `ℹ fail 0`.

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
