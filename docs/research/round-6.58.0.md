# Round 6.58.0 - real game fps, game lag pill, relative zoom, server id, live nick, ui scale and biggest lobby

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for wrong game hooks and missing useful parts, fix the real bugs, and add the
small features that fit this autopilot. No live game was played and no real
service was called by the tests. The unit suite runs the real script in a stub
DOM with a fake socket, fake canvas and fake storage; the browser suite runs
the replica page in headless Chrome.

## What was missing or wrong

- **The zoom was absolute, not relative.** The game moves `gsc` toward its own
  target zoom for the current length:
  `dgsc = 0.64285 + 0.514285714 / Math.max(1, (slither.sct + 16) / 36)`.
  The script wrote `window.gsc = zoom` as an absolute value, so 0.80x zoomed
  out at small length and zoomed in at large length. Back at 1.00x the script
  wrote `gsc = 1`, and the game then moved it back toward `dgsc` by 0.0002 per
  frame, which takes many seconds. The slider now multiplies the game target
  and 1.00x snaps to the game target.
- **The fps was only the script frame count.** The game counts its own redraw
  calls in `window.fps` and resets the count every second at `window.lrd_mtm`
  (`performance.now()` ms). The script counted its own `requestAnimationFrame`
  calls, which can differ from the game loop. New `gameFps` reads the game
  rate since the last reset and falls back to the script count.
- **No game lag pill.** The game sets `window.lagging` when the server does not
  answer its ping for 750 ms and slows the simulation with `window.lag_mult`
  (0.2-1). The script had its own net guard and lag guard but did not show the
  game's own lag state.
- **No server id.** The game shows `server N` from `window.real_sid`. The
  server pill and server card only showed `ip:port`.
- **No live nick.** The game keeps the name it sent on connect in
  `window.my_nick`. The name card only showed the saved name in the input box.
- **No UI scale.** The panel, HUD and stats strip had fixed sizes. Small
  screens and big monitors could not scale them.
- **No biggest lobby.** `window.biggest_slither_count` holds the biggest lobby
  seen in the session. The rank title only showed the current total and the
  best rank.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support and the instant respawn hack. These are big
  features, need more game hooks, or do not fit the small and safe design of
  this script.

## Sources

- slither.io current game script: `var fps = 0`, `fps++` in `redraw`,
  `fps = 0; lrd_mtm = timeObj.now()`, `lagging`, `lag_mult`, `wfpr`,
  `real_sid`, `my_nick`, `sgsc`, `dgsc`, `gsc`, `biggest_slither_count`,
  `best_rank`, `timeObj = performance`.
  https://slither.io/s/game1107249518.js
- NTL MOD for Slither.io help page: dynamic slow zoom release, server by ping,
  minimap, low graphics, UI resizing.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu: UI scaling, circle restriction, auto circle, zoom
  controls, FPS display, performance modes.
  https://github.com/DXXTHLY/SlitherModMenu
- SLITHER.IO MOD MENU - DSC.GG/143X: UI scale, zoom, FPS and ping display,
  performance modes, keybinds.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- SlitherPlus - Zoom, Skin Creator, Mod, Bots: zoom controls and mod menu.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
- Slither.io auto respawn (evergreen): server selector, skin rotator, unlimited
  zoom, no background.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- slitherio-bot docs, *Game variables*: `slither`, `slithers`, `foods`,
  `preys`, `playing`, `xm`, `ym`.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html

## What changed

- **Real game fps (`080-api.js`, `250-loop.js`, `070-state.js`, `220-paint.js`).**
  New `gameFps(win, nowMs)` reads `window.fps` and `window.lrd_mtm` and returns
  the game rate since the last reset. The loop uses it when present and falls
  back to `S.frames`. `S.fpsSrc` records the source and the stats strip fps
  cell title says `Game fps from the game loop` or `Script frame rate`.
- **Game lag pill (`080-api.js`, `180-panel.js`, `220-paint.js`).** New
  `gameLag(win)` reads `window.lagging` and `window.lag_mult`. The diagnostics
  row shows `game lag` or `game lag · x0.6` in the bad tone while the game
  reports lag.
- **Relative zoom (`080-api.js`, `140-output.js`).** New `gameZoom(win)`
  returns the game target zoom from `slither.sct` (or `sgsc`, or 1).
  `applyZoom` writes `gsc = zoom * gameZoom` while zoom is not 1.00x and snaps
  `gsc` to `gameZoom` when it returns to 1.00x.
- **Server id (`080-api.js`, `220-paint.js`).** New `serverId(win)` reads
  `window.real_sid`. `serverNowText` and the diagnostics server pill add
  `· #N`.
- **Live nick (`080-api.js`, `180-panel.js`, `220-paint.js`, `160-css.js`).**
  New `liveNick(win)` and `nameNowText()`. The name card adds a
  `.sob-name-now` line that reads `name <saved>` and adds `· live <nick>` when
  the game nick differs.
- **UI scale (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`).** New `uiScale` config (default 1, 0.8-1.4) and a
  `ui scale` slider in tuning. `applyUiScale()` writes a CSS `zoom` value on
  the panel, HUD, stats strip, chip, recap and goal toast.
- **Biggest lobby (`220-paint.js`).** The rank title adds `· biggest N` from
  `window.biggest_slither_count` when it is larger than the current lobby.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note, and all 33 `docs/renders` PNGs regenerated.
- **Tests.** `tests/features658.test.js` (13 checks) and browser e2e block
  10ab; 397 unit tests.
