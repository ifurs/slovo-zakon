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

## Later (not v1.0)

- L1: Switch Settings → Pages → Source to "GitHub Actions" so `tools/build-site.mjs` names the cache per commit and the hand bump stops (held for Ivan).
- L2: A chapter 10, or a level editor with a share code.
- L3: Hint ladder (a second, stronger hint after N restarts).

## Decisions

- 2026-12-13: Cleanup matches the `slovo-zakon-` prefix, not an exact old-name list: every name the source or the build has ever used starts with it (`tools/build-site.mjs` keeps the prefix), and sibling games use their own prefixes.
- 2026-12-13: `CACHE` hand-bumped to `v5`, since Pages still serves the branch (CLAUDE.md rule).
- 2026-12-13: v1.0 kept to the review finding, one playtest pass and its bugs; new content goes to Later.
- 2026-12-14: Two-tab saves: merge on write plus a `storage` listener, no cross-tab lock. Completions are a set that only grows (the game has no "reset progress"), so a union can't lose anything, and `muted` is last-writer-wins, which is what a user toggling it expects. Kept one `slovo-zakon:v2` key instead of a key per level: the merge already fixes the loss and the save format stays the same.
- 2026-12-14: Offline navigations to a path that was never cached now get the 503 text instead of the start page. Only the game's own pages (`./`, `./index.html`, with any query) are start-page navigations; nothing in the game links elsewhere.
