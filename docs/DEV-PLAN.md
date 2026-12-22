# Слово — закон: development plan for a better look

Written 22 December 2026 from `e0c82cb`. A small change in progress adds one-line help for property words in the editor and buttons of at least 40 px: do not redo it.

## 1. In one line
A puzzle in Ukrainian words: push the words, change the rules. 101 levels in 9 chapters plus a level editor, played on a phone and on a PC, in the browser.
**The look we want:** a small forest world at dusk, cut from felt and paper, where the word tiles are the brightest and most touchable things.

## 2. How it looks now
![before](dev-plan/before.jpg)

Phone: chapters 1, 3, 7, 9 and the level menu. PC: chapters 1, 6 and 9. The rules read well when lit, the hedgehog is friendly, the layout is clean. What a stranger notices first:

1. **Nine chapters, one place.** Узлісся, Річка, Вогонь і лід, Гроза, Майстерня, Сутінки all look the same: grey blocks on a near-black board. No level looks like its name.
2. **The board is an empty dark table.** No ground, no edge, no light; walls are separate grey squares with a gap between them, and water and fire are plain rectangles.
3. **Words that are not in a rule almost vanish** (42% opacity on black). They are the pieces you must find and push. (phone, chapter 3 and 9)
4. **Everything is small on a phone.** Tiles are 26 px wide at a typical level (14 columns) and 21 px at the widest (17), the hero about 20 px, while a third of the screen above and below the board is empty.
5. **Nothing celebrates a new rule.** Lighting up is a change of opacity, the heart of the game passes like a button press.
6. **It looks like a tool.** Dark panels, thin borders and grey buttons, as in a settings page; the menu is a list of numbered boxes with emoji locks. (menu, PC side panel)

## 3. Look rules
There is no style guide yet; first step of V1: copy these to `docs/look.md`.
1. **Paper and felt:** flat shapes with a slightly darker lower edge, as if cut out and laid down. One soft shadow, down and to the right, cool blue-violet, never grey.
2. **Three layers:** ground (dark, quiet), things (middle), words (brightest, with a clear thickness). Squint: the words are found first, the hero second.
3. **One hue per chapter** for ground and walls; the colours of words and of `ПЕРЕМОГА` never change between chapters.
4. **Tiles that touch join:** walls, water, ice and fire are one mass with a drawn outer edge, not a row of squares.
5. **Letters:** Rubik 800, capitals, always full contrast; "not in a rule" is shown by a lying, unlit tile, not by fading the word away.
6. **The hero has a face at every size:** at 21 px two shapes and an eye are enough.
7. **Motion:** a step is 0.1 s with a small squash; a rule that forms or breaks is an event (section 4, V3); the rest breathes slowly.
8. **Forbidden:** glow on everything, gradients as decoration, photo textures, emoji as art, characters or tiles that resemble *Baba Is You*'s wobbling line drawings.

## 4. Tasks
All of it can be drawn in code on the canvas. An image model may help with a mood sketch per chapter and with V7; nothing else needs it.

| ID | What changes on screen | Where | How | Size | Done when |
|---|---|---|---|---|---|
| **V1** | The board becomes a place: ground with quiet tufts and stones, walls joined into one hedge or stone mass with a lit top edge, water and ice with a shore, one shadow under every thing | `src/render.js` (`draw`, `SPRITES.wall`, `water`, `ice`, `fire`), new `src/tiles.js` | Code: look at the four neighbours of the same kind, draw edges only where the mass ends; ground painted once per level into a second canvas, picked by a hash of the cell | M | Chapters 1, 5, 6: no gaps between wall cells; `node --test` green; redraw under 4 ms at 17×12 cells |
| **V2** | Words you want to push: thick tiles with a lower edge and shadow; unlit ones lie flat but stay fully readable; long words get a better break | `drawText`, `splitWord`, `LINES` | Code. Unlit: darker tile, word at 85% or more, no glow; lit: raised by 2 px with a coloured edge | S | Every word reads at 21 px on a phone in both states; contrast at least 4.5:1 |
| **V3** | A new rule is a moment: the words click together, a line of light runs through them, everything they name jumps once; a broken rule drops and dims | `src/render.js` `sync`, `src/main.js` after a move, `src/sound.js` | Code. Beats: touch 0 s, click and light 0.08 s, the named things answer 0.2 s, calm by 0.5 s. Never blocks the next move | M | 5 stills on one sheet; ten quick moves lose no input; nothing moves with reduced motion |
| **V4** | Nine places: forest edge, river, fog, fire and ice, letters, storm, echo cave, workshop, dusk | a table `THEMES` in `src/tiles.js` (ground, wall, water, light, two decorations, weather), chapter index from `LEVELS` | Code: one hue each, slow leaves, drops, snow or sparks behind the play | M | One sheet of nine boards: a player can match them to the names |
| **V5** | The phone screen is used: bigger board, controls close to the thumb, less black | `style.css` phone layout, `Renderer.layout` | Code: cut the padding, put the rules line into the free space above, let the ground run past the board to the screen edges | M | 375×812: tile at least 21 px as now, the empty bands filled; 360×640 and 812×375 fit without scrolling |
| **V6** | Characters with life: hedgehog and fox get four directions, blink, a push pose, a small fall for the loss, a dance for the win | `SPRITES.hedgehog`, `SPRITES.fox`, `banner` in `main.js` | Code | M | Sheet of poses at 21, 40 and 80 px |
| **V7** | The menu is a path through the forest: nine chapter cards with their own colours and a small picture, levels as stones, drawn locks and ticks | `src/main.js` `showMenu`, `style.css`, `index.html` | Code; the pictures are real boards drawn small with `Renderer` | M | Current chapter and next level found at once; keyboard, focus and phone folding work as before |
| **V8** | Panels, buttons and the editor in the same paper style; drawn icons instead of ↶ ⟳ ☰ 🔊 🔒 and the 🦔 in the corner | `style.css`, `index.html`, `src/workshop.js` | SVG icons in the page, CSS | S | No emoji in the interface; targets at least 40 px |
| **V9** | A new icon and link picture from the finished board | `tools/make-icons.py`, `icons/`, `<head>` | Script | S | Icon readable at 48 px |

**Order:** V1, V2, V3 make most of the difference; V1 is one sitting. V4 needs V1. V9 last.
**Parallel sessions:** V7 and V8 (page) can run beside V1 to V4 (canvas) if only one of them edits `sw.js`.

## 5. Clean up first
- `src/render.js:158` (the glow behind `ПЕРЕМОГА`) repeats the body of `glow()` at line 191. Call `glow()` there before changing either.
- Colours are written inside each sprite (about 40 hex values) and again in `tools/make-icons.py`, which copies the hedgehog by hand. Move the shared ones to one `PALETTE` in `src/tiles.js` in V1, or
  V4 will have to touch every drawing.
- `Renderer.draw` paints everything again 60 times a second, even when nothing moves. With V1's richer ground this would cost battery: paint the ground once per level, and stop when there is nothing to animate.
- Browser tests are skipped when `playwright-core` is missing, also in CI: install it (section 7), or a broken screen passes as green.

## 6. Limits
- **Size today:** the published folder is 424 KB, with 70 KB of letters. Keep it under 700 KB. No build step, no dependencies in the game, no requests to other sites.
- **Speed:** 60 fps on a mid-range phone at 17×12 cells; still boards should not redraw.
- **Screens:** 375×812, 360×640, 812×375, 1280×800; notch areas free; works by touch, mouse and keyboard.
- **Must survive:** `slovo-zakon:won:*`, `slovo-zakon:own:*`, `slovo-zakon:muted`, the older records, and every shared link: never reorder `TILES` or change version 1 in `src/share.js`.
- **Offline:** a new file goes into `CORE` in `sw.js` and, at the top level, into `SHIP` in `tools/build-site.mjs`; raise `CACHE` by one for every published change.
- **Text** is Ukrainian, with the correct ’, no Russian. The words on the tiles and the level maps do not change.
- **Licences:** code and levels MIT, Rubik OFL. Nothing from FLUX-dev. A picture made with an image model gets a line in the README with the model's name.
- **Public repository:** no private notes, names, tokens or paths in any file or commit message. A title from a shared link is a stranger's text: `textContent` only.

## 7. Run and check (WSL2 or Linux, Node 24)
```bash
npm install --no-save playwright-core@1.63.0            # the game has no dependencies; this is only for browser tests and screens
npx playwright-core install --with-deps chromium-headless-shell
npm start                                                # http://localhost:8137
node --test                                              # everything; what CI runs, there without the browser tests
node tools/build-site.mjs                                # _site/, the published folder
```
Checked on 22 December: the server, the build (33 files) and the script below. `node --test` is the CI's check and was not run again for this plan; the first two lines were not run as written,
because the browser was already installed. Nothing outside the repository is needed.

The screens of `before.jpg`: save as `shots.mjs` in the repository root (do not commit it), run `node shots.mjs <folder>` while the server runs.
```js
import { chromium } from 'playwright-core';
import { LEVELS } from './src/levels.js';
const [out, base = 'http://127.0.0.1:8137/'] = process.argv.slice(2), b = await chromium.launch();
const phone = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, pc = { viewport: { width: 1280, height: 800 } };
for (const [name, opt, ch, lv, menu] of [['phone-1', phone, 1, 1], ['phone-3', phone, 3, 4], ['phone-7', phone, 7, 3], ['phone-9', phone, 9, 4], ['phone-menu', phone, 4, 3, 1],
  ['pc-1', pc, 1, 1], ['pc-6', pc, 6, 4], ['pc-9', pc, 9, 6]]) {
  const at = LEVELS.findIndex((l) => l.chapter === ch - 1 && l.inChapter === lv - 1), c = await b.newContext({ ...opt, serviceWorkers: 'block' }), p = await c.newPage();
  await p.addInitScript((won) => won.forEach((n) => localStorage.setItem('slovo-zakon:won:' + n, '1')), LEVELS.slice(0, at).map((l) => l.name)); // the game opens the first level not won
  await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  const back = p.locator('#menu-close'); // a returning player starts on the menu
  if (!menu && await back.isVisible()) { await back.click(); await p.waitForTimeout(700); }
  await p.screenshot({ path: `${out}/${name}.png` }); await c.close();
}
await b.close();
```

## 8. Working rules for the PC session
- `git fetch`, start from `origin/main`; one branch `pc/looks-<task>` per task; small commits; push the branch when a task is done; never force-push. No other automatic work runs in this repository meanwhile.
- `node --test` with the browser installed before every merge. Merging to `main` publishes the game, so it needs the author's word, and so do releases.
- Show a before/after sheet with every task. Update the table below and `docs/CHECKPOINTS.md`.

## 9. Prompt to paste
Before you paste this, set the session's permission mode to **Auto**.

> Read `docs/DEV-PLAN.md`, then `CLAUDE.md`. Do task V1 on a branch `pc/looks-v1`: write the look rules to `docs/look.md`, make `src/tiles.js` with the palette, then draw the ground, joined walls, shores and shadows.
> Rules, levels and links stay as they are. Take the screens from section 7 before and after, show me one sheet, run `node --test` with the browser tests, and stop.

## 10. Status
| ID | State | Commit | Notes |
|---|---|---|---|
| V1 | todo | | first |
| V2 | todo | | |
| V3 | todo | | after V2 |
| V4 | todo | | after V1 |
| V5 | todo | | |
| V6 | todo | | |
| V7 | todo | | |
| V8 | todo | | |
| V9 | todo | | last |
