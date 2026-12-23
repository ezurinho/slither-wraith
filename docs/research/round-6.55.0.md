# Round 6.55.0 - IPv6 labels, player name and cosmetic picker

Date: 2026-12-23. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and fix IPv6 server labels.
No live game was played and no real service was called by the tests. The unit
suite runs the real script in a stub DOM with a fake socket, fake canvas and
fake storage; the browser suite runs the replica page in headless Chrome.

## What was missing or wrong

- **IPv6 server labels had no brackets.** `serverLabel`, `serverList` and
  `joinServer` built `ip:port` by hand, so an IPv6 server looked like
  `2001:db8::1:443` and was hard to read or save. NTL MOD supports IPv6
  servers and pings them.
- **No saved player name.** The game reads `#nick` on connect and does not
  save it. Slither Utils, Hoobs Slither Mod 2 and Slither.io auto respawn
  (evergreen) remember the nickname.
- **No cosmetic picker.** The game has 32 accessories and a cosmetic menu, but
  the script had no quick picker. Free Slither.io Cosmetics and Precise slither
  show how `localStorage.cosmetic` and `slither.accessory` work.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background, custom cursor, UI scale, unlock-all cosmetics and mobile
  support. These are big features, need more game hooks, or do not fit the
  small and safe design of this script. The cosmetic picker only cycles items
  the game marks as unlocked in `window.actco`.

## Sources

- slither.io current game script: `sos`, `forceOnce`, `forceServer`, `bso`,
  `lbn`, `lbp`, `lbs`, `setSkin`, `max_skin_cv`, `snakercv`,
  `want_custom_skin`, `gw2k16`, `accessories`, `actco`, `cosmetic`,
  `slither.accessory`, `#nick`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat, cosmetics and leaderboard
  scripts.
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
  threat radar, custom background, customisable cursor and saved nickname.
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
- Free Slither.io Cosmetics: sets `localStorage.cosmetic` and opens the game
  cosmetic menu.
  https://greasyfork.org/en/scripts/517092-free-slither-io-cosmetics/code
- Slither Utils: saves nickname, highscore and last server.
  https://gist.github.com/jurakin/961dffbb72a5ba737ab83c220ef6282f
- Precise slither: simplified client with nickname, skin and cosmetic values.
  https://greasyfork.org/en/scripts/530359-precise-slither/code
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

- **IPv6 labels (`080-api.js`).** New `serverAddr(ip, po)` brackets hosts with
  a colon and keeps IPv4 and hostnames plain. `serverLabel`, `serverList`,
  `joinServer` and `saveServer` use it.
- **Player name (`020-config.js`, `080-api.js`, `180-panel.js`, `280-boot.js`).**
  New `NAME_KEY = "sl.name"`. `readName` and `writeName` trim and cap at 24
  chars. `applyName` fills `#nick` and fires an input event; `clearName` drops
  the key and empties the box. Boot calls `applyName`. The config tab adds a
  `name` card with `set` and `clear`.
- **Cosmetic picker (`080-api.js`, `180-panel.js`, `220-paint.js`,
  `280-boot.js`).** New `cosmeticMax`, `cosmeticUnlocked`, `cosmeticCurrent`,
  `cosmeticApply`, `cosmeticNext`, `cosmeticPrev`, `cosmeticClear` and
  `cosmeticLabel`. The play tab adds a `cosmetic` card with `prev cosmetic`,
  `next cosmetic` and `none`. `paint` updates the line.
- **UX (`160-css.js`, `180-panel.js`).** The name card sits between the config
  box and the keys card. The cosmetic card sits under the skin card.

## Tests

- `tests/features655.test.js` (10 checks): version pins and helpers,
  serverAddr, IPv6 labels, readName/writeName, applyName/clearName, name card,
  cosmeticUnlocked, cosmeticNext/Prev/Clear/Label, cosmetic card, tab wiring.
- `tools/browser-e2e.js` block 10y: IPv6 labels, name card, cosmetic card. New
  render `docs/renders/panel-cosmetic-1920x1080-carbon.png`.
- `npm run check`: 354 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
