# Слово — закон: checkpoints

Newest on top.

## 2026-12-13 · v1.0 finish pass · S1.1–S1.4

- `sw.js`: activate deletes only `slovo-zakon-*` caches other than the current one, so Kit the Cat and other games on `ifurs.github.io` keep their offline copies. `CACHE` `slovo-zakon-v4` → `v5` (hand bump; Pages still serves the branch).
- New `tests/sw.test.js`: runs the real activate handler in a `vm` sandbox with one own obsolete cache and two sibling caches; only the own one goes. Fails on the old `sw.js`.
- Two `ʼ` apostrophes in level hints (ch1, ch3) → `’`, the project's style.
- Playtest (headless Playwright, 375×812 touch and 1280×800 keyboard): levels 1–3 by d-pad taps, swipe, undo, rules sheet, menu, reload, offline reload, landscape, desktop keys; no errors, no overflow, no bugs found. Real-browser SW check: `["kit-sibling","slovo-zakon-v5"]` left after activation.
- Ukrainian: `uk-text-check` 0 errors.
- Check: `npm test` → `ℹ pass 234`, `ℹ fail 0`.
- Open (held for Ivan): push the branch; switch Settings → Pages → Source to "GitHub Actions".
