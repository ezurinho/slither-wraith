# Round 6.53.0 - Saved servers and skin picker

Date: 2026-12-23. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and keep the script small
and safe. No live game was played and no real service was called by the tests.
The unit suite runs the real script in a stub DOM with a fake socket, fake
canvas and fake storage; the browser suite runs the replica page in headless
Chrome.

## What was missing

- **No saved servers.** The server picker could join a server from the active
  list or a typed `ip:port`, but it forgot it on reload. Cat mod, 143X mod menu
  and NTL MOD all keep favorite or saved servers.
- **No skin picker.** The skin card had `next skin` and random skin. It had no
  way to go back one skin or jump to a skin number. SlitherPlus and NTL MOD
  have a skin picker or skin creator.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  leaderboard, custom background and mobile support. These are big features,
  need more game hooks, or do not fit the small and safe design of this script.

## Sources

- slither.io current game script: `sos`, `forceOnce`, `forceServer`, `bso`,
  `setSkin`, `max_skin_cv`, `snakercv`, `want_custom_skin`, `gw2k16`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat and leaderboard scripts.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Best Slither.io Mod Menu + Bot by Cat: server box, saved servers, skin
  picker, keybinds, circle helper, custom background, neon line, food path,
  boost monitor, bot target, screenshot and auto respawn.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat/code
- SLITHER.IO MOD MENU - DSC.GG/143X: server browser with favorites, orbit bot,
  circle restriction, AFK mode, neon line, chat, profiles, REP and leaderboard.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- NTL MOD for Slither.io: favorite servers, remap keys, low graphics and
  skinless rendering, IPv6 ping, server hostnames, auto screenshots and skin
  picker.
  https://ntl-slither.com/slither/
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- Slither.io Server Picker: pings available servers and lets the player pick
  one.
  https://greasyfork.org/en/scripts/26464-slither-io-server-picker
- Slither.io skin rotator: changes the skin through `localStorage.snakercv`
  and `setSkin`.
  https://greasyfork.org/en/scripts/31652-slither-io-skin-rotator
- SlitherPlus: zoom, skin creator and skin picker.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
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

- **Saved servers (`020-config.js`, `080-api.js`, `160-css.js`,
  `180-panel.js`, `280-boot.js`).** New `SRV_KEY = "sl.srv"` and `SRV_MAX = 8`.
  `readSavedServers` accepts strings or `{ip,po}` / `{label}` objects, drops
  junk, removes duplicates and caps at 8. `writeSavedServers` saves the list or
  removes the key when empty. `saveServer` uses `parseServer` on the cleaned
  host and port. `removeSavedServer` and `clearSavedServers` edit the list.
  The server card adds `save`, `clear saved`, a saved row box and
  `refreshSavedServers`. `save` picks the current server, then the forced
  server, then the typed input. Each saved row joins that server or removes it
  with `x`. The footer flashes `server saved`, `no server`, `saved removed` or
  `saved cleared`.
- **Skin picker (`080-api.js`, `160-css.js`, `180-panel.js`, `280-boot.js`).**
  New `skinPrev` skips skin 42 backwards and wraps 0 or unknown to the max
  skin. New `skinSet(n)` rejects empty, bad or out of range numbers and skips
  skin 42 unless `gw2k16` is on. The skin card adds `prev skin`, a `skin`
  number input and a `set` button. The footer flashes `skin N` or `bad skin`.
- **UX (`160-css.js`, `180-panel.js`).** Saved rows sit in a small box under
  the server row. `prev skin` and `next skin` share one row, and the number
  input with `set` sits below them.

## Tests

- `tests/features653.test.js` (11 checks): version pins and helpers, saved
  server load sanitize and cap, save/remove/clear, write saved servers, server
  card save/join/remove, save forced/typed/clear, saved at boot and reset
  defaults keeps, skinPrev, skinSet, skin card prev/next/set, controls wired.
- `tools/browser-e2e.js` block 10w: save current server, saved row join, auto
  clear, save typed, remove, clear saved, prev/next/set skin, bad skin. New
  render `docs/renders/panel-saved-1920x1080-carbon.png`.
- `npm run check`: 331 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
