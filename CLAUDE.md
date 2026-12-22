# Слово — закон: notes for Claude

Browser puzzle (Baba Is You-like, Ukrainian words). Plain ES modules, no build step for development, no dependencies. PWA on GitHub Pages (repo `ifurs/slovo-zakon`), served from the branch today; a deploy workflow is ready (see Rules).

## Layout
- `index.html`, `style.css`, `manifest.webmanifest`, `sw.js`, `icons/`, `fonts/`.
- Players' own levels: `src/share.js` (level ↔ link text, strict decoder), `src/own.js` (localStorage, one key per level `slovo-zakon:own:<id>`, max 20, the author's winning moves), `src/workshop.js` (list, editor, share window). `main.js` plays them with `game.index = null` and `game.custom`.
- `src/engine.js` (rules + moves), `src/render.js`, `src/sound.js`, `src/main.js`, `src/progress.js` (saved progress: one key per won level plus a sound key, so two tabs can't erase each other's wins or mute), `src/attempt.js` (move count + undo history of one attempt), `src/levels.js` + `src/levels/chN.js` (each level stores its `solution`).
- `tools/solve.mjs` (shortest-solution search), `tools/replay.mjs` (play moves, draw the board), `tools/lib.mjs`.
- `tests/`: engine tests, PWA checks, the service worker's cache cleanup and start-page keying (`sw.test.js`), two-tab saves (`progress.test.js`), move count and outcome across restart/undo (`attempt.test.js`), the real game in headless Chromium (`browser.test.js`: banner move count, undoing a lost restart, another tab's save while the menu is open, the phone menu folded by chapter, the current level's card resuming the attempt), the editor and shared links by touch and mouse (`workshop.test.js`), link format (`share.test.js`), stored own levels (`own.test.js`); the browser tests share `browser-env.js` and are skipped without `playwright-core`, found here or in `~/claude/arcade`, every level's stored solution must win.
- `docs/ROADMAP.md` (rows, v1.0 milestone, decisions) and `docs/CHECKPOINTS.md` (newest on top).

## Commands
- Run: `npm start` (python http.server on 8137; ES modules need a server, not `file://`).
- Test: `node --test` (= `npm test`). CI runs it on every push and PR (`.github/workflows/test.yml`).
- Build the Pages site locally: `node tools/build-site.mjs` → `_site/` (gitignored).
- Solver: `node tools/solve.mjs <chapter> [level] [stateLimit]`, e.g. `node tools/solve.mjs 2 4`. Exits 1 if a level has no solution.
- Replay: `node tools/replay.mjs <chapter> <level> ["UURR..."]`.

## Rules
- Links to players' levels must keep working: never reorder `TILES` or change the version 1 format in `src/share.js`; a new tile or a bigger board means version 2 that still reads version 1.
- Text from a link (the title) is a stranger's: `textContent` only, never `innerHTML`. A shared or own level never writes `slovo-zakon:won:*`.
- After adding or changing a level, update its `solution` and run `node --test`.
- PWA cache: add any new loaded file (new `src/levels/chN.js`, module, font, icon) to `CORE` in `sw.js`; `tests/pwa.test.js` checks the list.
- Cache name: `.github/workflows/pages.yml` builds `_site/` with `node tools/build-site.mjs`, which ships only the game files (`SHIP` list) and sets `CACHE` in the built `sw.js` to `slovo-zakon-<first 12 chars of the commit SHA>`, then deploys with `actions/deploy-pages`. The deploy runs only once Settings → Pages → Source is "GitHub Actions"; until then Pages serves the branch and the hand-set `CACHE` in the source `sw.js` is what players get, so keep bumping it by hand (`v4` → `v5`) until the switch. After the switch the source value no longer matters. Every cache name must start with `slovo-zakon-`: activation deletes only older caches with that prefix, because `ifurs.github.io` also hosts other games (`tests/sw.test.js`).
- A new top-level shipped file or folder must be added to `SHIP` in `tools/build-site.mjs`; `tests/build.test.js` checks the build.
- Public repo on GitHub Pages: never add secrets, tokens, personal data or private notes to any file.
- A new property word needs its line in `PROP_HELP` (`src/workshop.js`): the editor shows it when the word is picked (`tests/workshop.test.js`).
- User-facing text is Ukrainian first. Phone-first layout (also works on desktop).
- Pin GitHub Actions by full commit SHA with a version comment.
