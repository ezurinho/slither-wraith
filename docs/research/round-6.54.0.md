# Round 6.54.0 - Best on join, server refresh and leaderboard card

Date: 2026-12-23. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and fix a small server save
bug. No live game was played and no real service was called by the tests. The
unit suite runs the real script in a stub DOM with a fake socket, fake canvas
and fake storage; the browser suite runs the replica page in headless Chrome.

## What was missing or wrong

- **No automatic best server.** The server card had a `best` button, but the
  player had to press it. Popular mods pick the closest server for you.
- **No server list refresh.** The server list read `window.sos` on a timer and
  had no button to read it again at once.
- **No leaderboard card.** NTL MOD and Enhanced Slither.io Leaderboard show the
  live top players. The game already writes the leaderboard into `lbn` (names),
  `lbp` (scores) and `lbs` (ranks), but the script did not show it.
- **Save ignored a typed server while live.** `save` always took the current
  server first, so a typed `ip:port` was lost while a race was live.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background, custom cursor, UI scale and mobile support. These are big
  features, need more game hooks, or do not fit the small and safe design of
  this script.

## Sources

- slither.io current game script: `sos`, `forceOnce`, `forceServer`, `bso`,
  `lbn`, `lbp`, `lbs`, `setSkin`, `max_skin_cv`, `snakercv`,
  `want_custom_skin`, `gw2k16`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat and leaderboard scripts.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Best Slither.io Mod Menu + Bot by Cat: server box with saved servers, clean
  dark menu, adjustable UI scale, custom background, black background mode,
  visual filters, screenshot, circle helper, neon cursor line and editable
  hotkeys.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- SLITHER.IO MOD MENU - DSC.GG/143X: server browser with favorites, orbit bot,
  circle restriction, AFK mode, neon line, chat, profiles, REP, global
  leaderboard, draggable UI and performance modes.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- NTL MOD for Slither.io: realtime leaderboards, favorite servers, remap keys,
  low graphics and skinless rendering, IPv6 ping, server hostnames, auto
  screenshots and skin picker.
  https://ntl-slither.com/slither/
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- SlitherPlus: zoom, skin creator and skin picker.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
- Frontier Slither: custom skins, party feature, server selection, bots and
  zoom.
  https://chromewebstore.google.com/detail/frontier-slither/jkfiikecahagonfbnjfhjphocjlaacmc?hl=en
- Hoobs Slither Mod 2: mouse scroll zoom, auto-eat, collision avoidance,
  threat radar, custom background and customisable cursor.
  https://greasyfork.org/en/scripts/558413-hoobs-slither-mod-2-threat-radar-zoom-bot-edition-zoom-with-mouse-scroll
- Slither.io Server Picker: pings available servers and lets the player pick
  one.
  https://greasyfork.org/en/scripts/26464-slither-io-server-picker
- Slither.io skin rotator: changes the skin through `localStorage.snakercv`
  and `setSkin`.
  https://greasyfork.org/en/scripts/31652-slither-io-skin-rotator
- Slither.io auto respawn (evergreen): auto respawn, server selector, skin
  rotator, zoom, remember name and settings, warn on tab close.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- Slither.io Lag Reducer: low graphics and view options.
  https://greasyfork.org/en/scripts/502423-slither-io-lag-reducer/code
- Enhanced Slither.io Leaderboard: leaderboard overlay.
  https://greasyfork.org/en/scripts/427588-enhanced-slither-io-leaderboard/code
- Slither.io Autoplay Bot: autoplay and auto respawn.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Slither.io Excalibur Mod Menu V6: ESP, zoom, auto curl, auto play, FPS,
  background color, small food and simplify skins.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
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

- **Best on join (`020-config.js`, `040-sound.js`, `080-api.js`,
  `180-panel.js`, `230-auto-join.js`, `280-boot.js`).** New `autoBestServer`
  config key (off by default) and `best on join` row in the server card.
  `applyBestServer` picks the lowest ping active server from `window.sos` and
  calls `setServer`; it returns null when a forced server is set or no server
  has a ping. `autoJoinTick` and `autoRestartTick` call it before pressing
  play. `serverNowText` shows `server auto · best on join` while the row is on
  and no server is set.
- **Server refresh (`180-panel.js`).** New `refresh` button in the server card
  calls `refreshServerList(true)` and flashes `servers N` or `no servers`.
  `refreshServerList(true)` now rebuilds even when the list signature is the
  same.
- **Leaderboard card (`080-api.js`, `160-css.js`, `180-panel.js`,
  `220-paint.js`, `280-boot.js`).** New `leaderboardRows` reads the game's
  `lbn`, `lbp` and `lbs` spans and marks the bold self row. New
  `leaderboardLine` builds `top N · you #R` or `leaderboard — no data`.
  `paintLeaderboard` rebuilds the card only when the rows change.
- **Save fix (`180-panel.js`).** `save` now uses a valid typed `ip:port` first,
  falls back to the current or forced server when the box is empty or bad, and
  clears the box after a save.
- **UX (`160-css.js`, `180-panel.js`).** The server card adds `refresh` next to
  `save` and `clear saved`. The stats tab adds the leaderboard card after the
  session card.

## Tests

- `tests/features654.test.js` (13 checks): version pins and helpers, config
  default and sanitize, applyBestServer, serverNowText, auto join best server,
  auto join off and forced server, auto restart best server, refresh button,
  leaderboardRows, leaderboardLine, leaderboard card paint, tab wiring, save
  typed first.
- `tools/browser-e2e.js` block 10x: refresh, best on join, apply best,
  leaderboard rows and update. New render
  `docs/renders/panel-leaderboard-1920x1080-carbon.png`.
- `npm run check`: 344 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
