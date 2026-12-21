# Ideas from the overnight pass (2026-12-20)

Bigger things that need Ivan's call. Nothing here is started.

- **Done 2026-12-21 (`claude/evening-1221`): fold the level menu by chapter on phones.** With nine chapters, the menu is about 5,500 px tall at 375×812. The
  actions now stay pinned at the bottom, but finding a level still takes a long scroll. Showing only the current
  chapter open, with the others as one-line headers to tap, would fix that. It is a layout change, so it needs a look
  on a real phone.
- **Done 2026-12-21: the current level's card now goes back to the attempt.** Was: tapping the current level's card restarts it. In the menu, the highlighted card calls `startLevel`, which
  throws away the attempt. A player may expect it to mean "back to this level". It could resume when it is the level
  in play, with restart kept on the separate «Почати рівень заново» button. That changes behaviour, so it is Ivan's
  call.
- **L1 is still open:** switch Pages to "GitHub Actions" so the hand-bumped `CACHE` stops. This pass bumped it to
  `v8` (and the evening pass to `v9`) because `style.css` and `src/main.js` changed.
