# Round 6.60.0 - menu guard, champion screen, team mode and reset panel

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for missing game states and small useful parts, fix the real bugs, and add the
small features that fit this autopilot. No live game was played and no real
service was called by the tests. The unit suite runs the real script in a stub
DOM with a fake socket, fake canvas and fake storage; the browser suite runs
the replica page in headless Chrome.

## What was missing or wrong

- **Auto join and auto restart could press Play over an open game menu.** The
  live client sets `window.choosing_skin` while the skin picker is open,
  `window.choosing_server` while the server picker is open,
  `window.selecting_cosmetic` while the cosmetic picker is open, and
  `window.want_victory_message` while the champion screen is up. The bot only
  checked `window.playing` and `window.connecting`, so a pending auto join or
  auto restart could click the Play button behind a menu or on the victory
  screen.
- **The champion screen was ignored.** When you are the new champion the game
  shows "You are the new champion!" with a Save Message button
  (`window.save_btn` with `elem` and `disabled`, the `#victory` input,
  `window.victory_score` and `window.victory_nick`). Full auto stopped there
  until a person pressed the button. The script now logs the win, can save a
  PNG, and can press Save Message for you.
- **Team mode had no readout.** The game exposes `window.team_mode`,
  `window.team1_score` and `window.team2_score`. The diagnostics row now shows
  the two team scores while team mode is on.
- **No way to dock the panel back.** A dragged panel saved its position in
  `sl.panel` and there was no button to undo it. The config tab now has a
  `reset panel` button.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history and an auto join wait slider. These are big features, need more game
  hooks, or do not fit the small and safe design of this script.

## Sources

- slither.io current game script: `choosing_skin`, `choosing_server`,
  `selecting_cosmetic`, `want_victory_message`, `victory_score`,
  `victory_nick`, `save_btn` (`elem`, `disabled`), `#victory`,
  `team_mode`, `team1_score`, `team2_score`, `mamu`, `spangdv`, `scang`,
  `spang`, `slither.md`, `slither.wmd`, `setAcceleration`.
  https://slither.io/s/game1107249518.js
- NTL MOD for Slither.io help page: mod menu, minimap, server by ping, low
  graphics.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu: menu color, UI scaling, circle restriction, zoom
  controls, FPS display.
  https://github.com/DXXTHLY/SlitherModMenu
- SLITHER.IO MOD MENU - DSC.GG/143X: menu color, UI scale, zoom, FPS and ping
  display, keybinds.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Hoobs Slither Mod 2: auto respawn, auto boost, skin and background tools.
  https://greasyfork.org/ne/scripts/558413-hoobs-slither-mod-2
- Slither Pro game mods: zoom, skin tools, menu options.
  https://chromewebstore.google.com/detail/slither-pro-game-mods/enmfiochppnjpbfjfadankojkcngpgjm
- Slither.io Excalibur Mod Menu V6: orbit bot, circle restriction, AFK mode,
  chat, neon line, skin builder, nick history, border assist.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
- dermv/slitherify, CRZX1337/slithermind, xzendercage/slitherbot: bot and mod
  feature lists.
  https://github.com/dermv/slitherify
  https://github.com/CRZX1337/slithermind
  https://github.com/xzendercage/slitherbot

## What changed

- **Menu guard (`080-api.js`, `230-auto-join.js`, `220-paint.js`).** New
  `menuOpen(win)` returns `champion`, `skin`, `server` or `cosmetic` (in
  that order) or `null`. `autoJoinTick` and `autoRestartTick` reset their
  timer and return `false` while it is truthy. The diagnostics row adds a
  `menu open · <name>` pill (hidden on the champion screen, which has its own
  pill).
- **Champion screen (`080-api.js`, `020-config.js`, `040-sound.js`,
  `070-state.js`, `230-auto-join.js`, `250-loop.js`, `180-panel.js`,
  `210-stats-strip.js`, `220-paint.js`).** New `championInfo(win)`,
  `saveButton()` and `championTick(t)`. New config `autoChampion` (default
  true) and `autoShotChampion` (default false). New `champion continue` and
  `shot on champion` rows on the play tab. New `champion` diagnostics pill.
  The loop calls `championTick` before auto join.
- **Team mode (`080-api.js`, `220-paint.js`).** New `teamInfo(win)` and a
  `team` diagnostics pill.
- **Reset panel (`210-stats-strip.js`, `240-actions.js`, `180-panel.js`).**
  New `resetPanelPos()` clears `sl.panel` and the inline position; the
  `reset panel` button on the config tab calls it and flashes `panel reset`.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note, and all `docs/renders` PNGs regenerated.
- **Tests.** `tests/features660.test.js` (12 checks) and browser e2e block
  10ad; 425 unit tests.
