# Round 6.52.0 - Keybind remap, low graphics, best server and shot on kill

Date: 2026-12-22. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and fix the small bugs found
in the code. No live game was played and no real service was called by the
tests. The unit suite runs the real script in a stub DOM with a fake socket,
fake canvas and fake storage; the browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **No keybind remap.** Popular mod menus let players change every hotkey. The
  script had fixed F6-F10, `p`, `z`, `x` and `c` keys.
- **No low graphics row.** Many mods have low graphics or performance modes.
  The game has its own quality flag: `localStorage.qual` (`"0"` low, `"1"`
  high), `window.want_quality` and `window.high_quality`. The script did not
  expose it.
- **No best server button.** The server picker listed active servers sorted by
  ping, but there was no one-click button to join the lowest ping server.
- **No shot on kill.** The script saved a PNG on death, but not when a kill was
  recorded.
- **Non-steering rows marked the preset custom.** `checkRow` always wrote
  `CFG.preset = "custom"`. Toggling HUD, sound, shots, low graphics, zoom,
  safety or loop rows changed the play preset even though presets only change
  caution, hunt, look-ahead, turn weight and boost duty.

## Sources

- slither.io current game script: `localStorage.qual`, `want_quality`,
  `high_quality`, `grq.onclick`, `forceOnce`, `sos`, `setSkin`,
  `max_skin_cv`, `bso`, `playing`, `connecting` and `slither`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat and leaderboard scripts.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Best Slither.io Mod Menu + Bot by Cat: keybinds, circle helper, custom
  background, neon line, food path, boost monitor, bot target, server box,
  screenshot and auto respawn.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat/code
- SLITHER.IO MOD MENU - DSC.GG/143X: rebindable keybinds, performance modes
  low/medium/high, server browser with favorites, orbit bot, circle
  restriction, AFK mode, neon line and chat.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- NTL MOD for Slither.io: remap keys, favorite servers, low graphics and
  skinless rendering, IPv6 ping, server hostnames and auto screenshots.
  https://ntl-slither.com/slither/
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- Slither.io Server Picker: pings available servers and lets the player pick
  one.
  https://greasyfork.org/en/scripts/26464-slither-io-server-picker
- Slither.io skin rotator: changes the skin through `localStorage.snakercv`
  and `setSkin`.
  https://greasyfork.org/en/scripts/31652-slither-io-skin-rotator
- Slither.io Lag Reducer: low graphics and view options.
  https://greasyfork.org/en/scripts/502423-slither-io-lag-reducer/code
- Enhanced Slither.io Leaderboard: leaderboard overlay.
  https://greasyfork.org/en/scripts/427588-enhanced-slither-io-leaderboard/code
- Slither.io Autoplay Bot: autoplay and auto respawn.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Hoobs Slither Mod 2: mouse wheel zoom and saved settings.
  https://greasyfork.org/en/scripts/558413-hoobs-slither-mod-2-threat-radar-zoom-bot-edition-zoom-with-mouse-scroll
- Slither.io Excalibur Mod Menu V6: look changes and auto play.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6/code
- Slither.io Zoom Control: zoom keys and input guard.
  https://greasyfork.org/en/scripts/578630-slither-io-zoom-control/code
- slitherio-bot docs, *Game variables*: `playing`, `connecting`, `slither`,
  `bso` and `mc`.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html
- SlitherNuker (a copy of the slither.io client code): `bso`, `connect()` and
  the skin list.
  https://greasyfork.org/en/scripts/469095-slithernuker/code
- HTML5 Game Devs forum, *slither.io, is it a html5 game?*: client loop and
  `connect()` retry.
  https://www.html5gamedevs.com/topic/21978-slitherio-is-it-a-html5-game/
- Reddit, *Extension that brings back low graphics quality mode*: players still
  want the game's low quality mode.
  https://www.reddit.com/r/Slitherio/comments/advfi4/extension_that_brings_back_low_graphics_quality/

## What changed

- **Keybind remap (`020-config.js`, `040-sound.js`, `070-state.js`,
  `160-css.js`, `180-panel.js`, `210-stats-strip.js`, `260-keys.js`,
  `280-boot.js`).** New `KEY_DEFAULTS` map for nine actions: log, panel,
  start/stop, boost, stop now, screenshot, zoom in, zoom out and zoom reset.
  `normKey` accepts single letters, F1-F10 and named keys, and rejects
  modifiers, Escape, F11 and F12. `setKey` swaps a key already in use and
  saves. `resetKeys` restores the defaults. `sanitizeCfg` drops bad keys and
  resolves duplicates. The config tab adds a `keys` card with one button per
  action; click, then press a key. Escape cancels. The keys line and footer key
  help follow the current keys. `onKeyDown` maps events through `keyAction`;
  only zoom in and zoom out repeat while held.
- **Low graphics (`020-config.js`, `040-sound.js`, `070-state.js`,
  `140-output.js`, `180-panel.js`, `210-stats-strip.js`, `220-paint.js`,
  `280-boot.js`).** New `lowGraphics` config key (off by default) and
  `low graphics` row under safety. `applyLowGraphics` writes
  `localStorage.qual`, `window.want_quality` and `window.high_quality`. Off
  leaves the game alone unless the script turned it on before. A
  `low graphics` diagnostics pill shows while it is on.
- **Best server (`080-api.js`, `180-panel.js`, `280-boot.js`).** New
  `bestServer` picks the active server with the lowest ping, and more players
  on a tie. The server row adds a `best` button that joins it.
- **Shot on kill (`020-config.js`, `040-sound.js`, `090-perception.js`,
  `180-panel.js`, `210-stats-strip.js`).** New `autoShotKill` config key and
  `shot on kill` row. `recordKill` saves a PNG when the row is on and flashes
  `screenshot` or `no screenshot`.
- **Preset fix (`180-panel.js`, `210-stats-strip.js`).** `checkRow` takes a
  `keepPreset` flag. Non-steering rows keep the preset; the boost, boost guard,
  farm boost and hunt rows still mark it `custom`.
- **UX (`180-panel.js`, `160-css.js`).** The config tab adds the keys card and
  the footer key help updates with the current keys. The server row adds the
  `best` button. The diagnostics row adds the `low graphics` pill.

## Tests

- `tests/features652.test.js` (14 checks): version pins and helpers, normKey
  and keyLabel, setKey swap and reset, config key sanitize, keys card rebind
  and Escape, key repeat, low graphics on/off and leave alone, low graphics
  load and sanitize, bestServer, best button, shot on kill, non-steering rows
  keep preset, keys card and rows in tabs, config export/import/reset.
- `tools/browser-e2e.js` block 10v: keys card rebind, Escape cancel, reset
  keys, low graphics pill, best server, shot on kill. New render
  `docs/renders/panel-keys-1920x1080-carbon.png`.
- `npm run check`: 320 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
