# Слово — закон: roadmap

Baba Is You-like puzzle with Ukrainian words, 9 chapters, PWA on GitHub Pages (`ifurs.github.io/slovo-zakon`). Status per row: `todo` / `doing` / `done`.

## v1.0 "done"

v1.0 means: no known bugs in the shipped game, the offline cache is safe on the shared `ifurs.github.io` origin, and it is checked on a phone screen with touch and on a desktop screen.

| ID | Row | Status | Notes |
|---|---|---|---|
| S1.1 | Service worker deletes other games' caches (Codex HIGH, 2026-12-11) | done | `sw.js` activate deleted every cache except its own; `ifurs.github.io` also hosts Kit the Cat. Now only `slovo-zakon-*` caches other than the current one go (same pattern as `kit-the-cat/web/sw.js`). `tests/sw.test.js` runs the real handler against one own obsolete cache and two sibling caches; it fails on the old code. `CACHE` bumped `v4` → `v5`. |
| S1.2 | Fresh-eyes playtest at 375×812 with touch and at 1280×800 | done | Headless Playwright (Chromium, touch): levels 1–3 solved by d-pad taps, a swipe on the board moves, undo button, rules sheet opens and closes, level menu, progress survives a reload, an offline reload boots from the cache, landscape 812×375 has no overflow; desktop: levels 1–2 by arrow keys, Enter for next, Esc opens and closes the menu. In a real browser with a sibling cache present, the new worker kept `kit-sibling` and dropped `slovo-zakon-v1`. No console errors, no horizontal overflow. |
| S1.3 | Ukrainian check | done | `uk-text-check`: 0 errors. Two apostrophes were `ʼ` (U+02BC) in a project that uses `’`; both now `’`. Latin hits are English test names only. |
| S1.4 | Real bugs found in S1.2 | done | None found. Noted, not a bug: on a portrait phone wide levels get small tiles; the game already shows «Поверни телефон» for them. |
| S1.5 | Second Codex review of the v1.0 branch (3 findings) | done | All three reproduced in headless Chromium first. (a) Two tabs: a win in one tab was erased when the other (stale) tab toggled sound. Saves now go through `src/progress.js`, which merges completions with the latest stored copy on every write, and a `storage` listener pulls the other tab's wins and sound setting in. (b) Opening `style.css` directly while online stored it as the start page `./`, so the next offline launch showed CSS. Only `./` and `./index.html` navigations use the `./` key now; other navigations keep their own URL. `CACHE` `v5` → `v6`. (c) One move, restart, then a 10-move solution reported «Ходів: 12». `src/attempt.js` keeps the attempt's move count: restart resets it, undo restores it. Tests: `progress.test.js`, `attempt.test.js`, two new cases in `sw.test.js` (the style.css case fails on the old `sw.js`). |

## Codex round 4 (2026-12-15)

Codex reviewed the S1.5 diff (5 findings). Each was confirmed in the code first.

| ID | Finding | Result |
|---|---|---|
| R4.1 | Two tabs that both read the save before either writes keep only one win (read-merge-write of one record) | done: each win is its own key, `slovo-zakon:won:<level name>`, written once and never read back to be rewritten. The old `slovo-zakon:v2` record and v1 are still read, never written. `progress.test.js`: both tabs read first, then both win → both wins, and only per-level keys were written. |
| R4.2 | A win copied this tab's sound setting into the save and could undo another tab's mute | done: the sound setting is its own key, `slovo-zakon:muted`, written only by the sound button; a win never touches it. Test: A mutes, stale B wins → still muted. |
| R4.3 | Undoing a restart of a lost board brought it back playable, with no banner | done: each undo entry keeps the board's outcome (won, lost) with its move count; undo restores it and shows the matching banner. `attempt.test.js` + `browser.test.js` (lose on «Стіна не вічна», R, Z → lost banner, no moves). |
| R4.4 | Another tab's save rebuilt the open menu and moved focus to the current level | done: a sound change leaves the menu alone; a win updates marks, locks and chapter counts in place (`refreshMenu`), so focus and scroll stay. `browser.test.js`: focus level 3, the other tab mutes and wins, Enter opens level 3. |
| R4.5 | The move-count test checked `a.moves`, not what the player sees | done: `browser.test.js` presses → , R and the 10-move solution in Chromium and reads «Ходів: 10» from the banner. Skipped where `playwright-core` is missing (CI). |

## Level editor (2026-12-22)

| ID | Row | Status | Notes |
|---|---|---|---|
| E1 | Make your own level and share it as a link | done | «Мої рівні» in the menu: list, editor, share window. The whole level is in the link (`#level=1.…`), checked strictly on opening; sharing needs the author's own win on the same board; a shared level opens straight into play and never touches campaign progress; at most 20 own levels, kept locally. |
| E2 | Engine safe for boards the campaign never has | done | Stacked pushables moved apart and could leave the board; mutual transformations doubled the objects every turn; a row of stacks took exponential time. Every stored campaign solution still wins. |

## Later (not v1.0)

- L1: Switch Settings → Pages → Source to "GitHub Actions" so `tools/build-site.mjs` names the cache per commit and the hand bump stops (held for Ivan).
- L2: A chapter 10. (The level editor is done: E1 above.)
- L3: Hint ladder (a second, stronger hint after N restarts).

## Decisions

- 2026-12-13: Cleanup matches the `slovo-zakon-` prefix, not an exact old-name list: every name the source or the build has ever used starts with it (`tools/build-site.mjs` keeps the prefix), and sibling games use their own prefixes.
- 2026-12-13: `CACHE` hand-bumped to `v5`, since Pages still serves the branch (CLAUDE.md rule).
- 2026-12-13: v1.0 kept to the review finding, one playtest pass and its bugs; new content goes to Later.
- 2026-12-14: Two-tab saves: merge on write plus a `storage` listener, no cross-tab lock. Completions are a set that only grows (the game has no "reset progress"), so a union can't lose anything, and `muted` is last-writer-wins, which is what a user toggling it expects. Kept one `slovo-zakon:v2` key instead of a key per level: the merge already fixes the loss and the save format stays the same.
- 2026-12-14: Offline navigations to a path that was never cached now get the 503 text instead of the start page. Only the game's own pages (`./`, `./index.html`, with any query) are start-page navigations; nothing in the game links elsewhere.
- 2026-12-15: Progress moved from one `slovo-zakon:v2` record to a key per won level plus a sound key (Codex R4.1–R4.2), superseding the 2026-12-14 "one key" call: merge-on-write still raced when two tabs read before either wrote, and a per-level key needs no lock. Old saves still load (v2 and v1 are read, never rewritten), so nobody loses progress.
- 2026-12-15: The browser checks (`tests/browser.test.js`) run under `node --test` when `playwright-core` is found here or in `~/claude/arcade`, and skip otherwise, so CI stays dependency-free.
- 2026-12-15: `CACHE` `v6` → `v7` (main.js, progress.js and attempt.js changed; Pages still serves the branch).
- 2026-12-22: Own levels: one tile per cell, 5×5 to 15×14. 15 columns are 24 px each on a 375 px phone, the smallest that can still be tapped; the campaign's 20 columns would not be.
- 2026-12-22: The level sits after `#`, not in the query: browsers don't send it to the server, and the offline start page keeps working. Letters and digits only, so messengers don't cut the link or read `_` as markup.
- 2026-12-22: The link does not carry the author's solution (it would be a spoiler). So a hand-made link can hold an unsolvable level; the editor can't make one.
- 2026-12-22: A proof is the board plus the winning moves, replayed before sharing. A new title or an undone change keeps it; any other board needs a new win.
- 2026-12-22: The editor is in Ukrainian only, like the rest of the game.
