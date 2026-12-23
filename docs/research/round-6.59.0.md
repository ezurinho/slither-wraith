# Round 6.59.0 - real turn rate and heading, minimap size and custom accent color

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for wrong game hooks and missing useful parts, fix the real bugs, and add the
small features that fit this autopilot. No live game was played and no real
service was called by the tests. The unit suite runs the real script in a stub
DOM with a fake socket, fake canvas and fake storage; the browser suite runs
the replica page in headless Chrome.

## What was missing or wrong

- **The planner turned far too fast.** The game turns the body by
  `mang = mamu * vfr * scang * spang` each frame, where `vfr = (ctm - ltm) / 8`
  is the frame time in 8 ms units, `mamu` is `0.033`, `spang` is
  `o.sp / spangdv` (`2 / 4.8 = 0.4167`) and `scang` is
  `0.13 + 0.87 * ((7 - sc) / 6)^2` with `sc = min(6, 1 + (sct - 2) / 106)`.
  At 125 fps that is `0.033 * 125 * scang * spang`, about 1.72 rad/s for a
  small snake and lower for a big one. The script used a fixed
  `CFG.human.turnRate = 6.2` rad/s in `simTurnCap`, so the planner thought the
  snake could turn about 3.6x faster than it can. It now reads the game values
  and keeps the human rate only as a fallback.
- **The planner used the mouse angle, not the body angle.** The game keeps
  `slither.ang` as the real body angle (it moves toward `wang` at `mang` per
  frame), `slither.wang` as the wanted angle from the mouse and `slither.eang`
  as the eye angle. The script set `S.cursor` from `wang` or `xm`/`ym` and
  used it as the starting heading in `simulate`, as the base in `plan`, as the
  back direction in the map and as the radar arrow. It now stores `S.heading`
  from `slither.ang` in `perceive` and falls back to `S.cursor` on old pages.
- **The minimap was fixed at 140 px.** The game has `setMinimapSize(sz, force)`
  with `mmsz`, `mmrad` and `mmgad`, and mod menus offer a minimap size or
  scale control. The script drew a fixed 140 px canvas. New `minimapSize`
  config and `minimap size` slider set it from 100 to 220 px.
- **No custom accent color.** Mod menus (DXXTHLY SlitherModMenu, 143X mod
  menu) let the player pick the menu color. The script had six fixed themes
  and no way to override the accent. The theme picker now has an `accent`
  color input and a `theme accent` reset button.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, panel reset position and
  an auto join wait slider. These are big features, need more game hooks, or
  do not fit the small and safe design of this script.

## Sources

- slither.io current game script: `mamu = 0.033`, `spangdv = 4.8`, `o.sp = 2`,
  `o.spang = o.sp / spangdv`, `o.sc = Math.min(6, 1 + (o.sct - 2) / 106)`,
  `o.scang = 0.13 + 0.87 * Math.pow((7 - o.sc) / 6, 2)`,
  `mang = mamu * vfr * scang * spang`, `vfr = (ctm - ltm) / 8`,
  `slither.ang`, `slither.wang`, `slither.eang`, `setMinimapSize(sz, force)`,
  `mmsz`, `mmrad`, `mmgad`.
  https://slither.io/s/game1107249518.js
- NTL MOD for Slither.io help page: minimap, UI resizing, server by ping,
  dynamic slow zoom release, low graphics.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu: menu color, UI scaling, circle restriction, zoom
  controls, FPS display, performance modes.
  https://github.com/DXXTHLY/SlitherModMenu
- SLITHER.IO MOD MENU - DSC.GG/143X: menu color, UI scale, zoom, FPS and ping
  display, performance modes, keybinds.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- SlitherPlus - Zoom, Skin Creator, Mod, Bots: zoom controls and mod menu.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
- slitherio-bot docs, *Game variables*: `slither`, `slithers`, `foods`,
  `preys`, `playing`, `xm`, `ym`.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html

## What changed

- **Real turn rate (`080-api.js`, `120-planning.js`).** New
  `gameTurnRate(win)` reads `window.mamu`, `slither.scang` and
  `slither.spang` and returns `mamu * 125 * scang * spang` radians per second.
  Missing or junk values return `null`. `simTurnCap` uses
  `gameTurnRate(window) || CFG.human.turnRate`, so pages without the game
  values keep the old behavior.
- **Real body heading (`070-state.js`, `090-perception.js`, `120-planning.js`,
  `100-map.js`, `220-paint.js`, `250-loop.js`).** New `S.heading` (default
  `null`). `perceive` sets it from `self.ang` (wrapped) and falls back to
  `S.cursor`. The run start sets it from `w.self.ang`. `simulate` starts from
  `S.heading`, `plan` uses it as the base, the map back direction and both
  radar arrows use it, with `S.cursor` as the fallback.
- **Minimap size (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `220-paint.js`).** New `minimapSize` config (default
  140, clamped 100-220, rounded) and a `minimap size` slider in tuning.
  `drawMinimap` uses the size for the canvas and sets the inline width and
  height. Export/import and reset defaults carry it.
- **Custom accent color (`030-utils.js`, `020-config.js`, `040-sound.js`,
  `180-panel.js`, `210-stats-strip.js`, `160-css.js`).** New `normAccent`,
  `themeAccent` and `accentVars` helpers. New `accent` config (default empty).
  The theme picker adds `.sob-pick-accent` with a color input and a
  `theme accent` button. `applyTheme` sets the five accent variables on the
  panel, HUD, stats strip, chip, recap and goal toast when a color is set and
  removes them when it is empty. Export/import and reset defaults carry it.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note, and all 33 `docs/renders` PNGs regenerated.
- **Tests.** `tests/features659.test.js` (16 checks) and browser e2e block
  10ac; 413 unit tests.
