# Round 6.51.0 - Server picker, skin controls, shot on death and fixes

Date: 2026-12-22. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and fix the small bugs found
in the code. No live game was played and no real service was called by the
tests. The unit suite runs the real script in a stub DOM with a fake socket,
fake canvas and fake storage; the browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **No server picker.** 6.50.0 only showed the current server in the
  diagnostics row. Popular mods have a server picker or browser. The current
  game script keeps its server list in `window.sos` (`ip`, `po`, `ptm` ping in
  ms, `ac` active players, `active`) and picks a forced server with
  `window.forceOnce(ip, po, aa)`. Old mods call `window.forceServer(ip, po)`.
- **No skin controls.** Skin rotator and skin changer scripts are common. The
  current game reads `localStorage.snakercv` on connect, calls
  `window.setSkin(slither, cv, null)` while live, caps skins at
  `window.max_skin_cv` (64), and skips skin 42 unless `window.gw2k16` is on.
- **No shot on death.** Many mod menus save a screenshot when a run ends. The
  script had a manual screenshot button and `p` key, but no automatic one.
- **Zoom switched the preset to `custom`.** `setZoom` called the slider setter,
  and every slider setter writes `CFG.preset = "custom"`. Moving the view zoom
  is not a steering change, so it should keep the preset.
- **Held keys repeated.** Holding F6-F10, `p` or `c` fired the action again on
  every key repeat. F9 toggled boost on and off, `p` saved many PNGs, and `c`
  reset the zoom over and over. Only `z` and `x` should repeat for smooth zoom.

## Sources

- slither.io current game script, `window.forceOnce`, `window.sos`,
  `window.setSkin`, `window.max_skin_cv`, `localStorage.snakercv`,
  `window.gw2k16`, `window.bso`, `window.playing`, `window.connecting` and
  `window.slither`. The game loads its server list from
  `https://slither.io/i80124.txt`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat and leaderboard scripts.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Best Slither.io Mod Menu + Bot by Cat: server picker, skin changer, auto
  screenshot and key controls.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat/code
- SLITHER.IO MOD MENU - DSC.GG/143X: server list, skin changer, zoom and
  auto play in one menu.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26/code
- NTL MOD for Slither.io, Chrome Web Store: server picker, skin changer and
  auto play extension.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- Slither.io Server Picker: reads `window.bso` and uses `window.forceServer`.
  https://greasyfork.org/en/scripts/26464-slither-io-server-picker/code
- Slither.io skin rotator: changes the skin through `localStorage.snakercv`
  and `setSkin`.
  https://greasyfork.org/en/scripts/31652-slither-io-skin-rotator
- Slither.io Lag Reducer: low graphics and view options; left out because the
  script already has a lag guard and the game look stays stock.
  https://greasyfork.org/en/scripts/502423-slither-io-lag-reducer/code
- Enhanced Slither.io Leaderboard: leaderboard overlay; left out because the
  script already shows rank in the stats strip.
  https://greasyfork.org/en/scripts/427588-enhanced-slither-io-leaderboard/code
- Slither.io Autoplay Bot: autoplay and auto respawn; the script already has
  full auto and auto join.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Hoobs Slither Mod 2: mouse wheel zoom and saved settings.
  https://greasyfork.org/en/scripts/558413-hoobs-slither-mod-2-threat-radar-zoom-bot-edition-zoom-with-mouse-scroll
- Slither.io Excalibur Mod Menu V6: look changes and auto play; left out
  because they change the game look.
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

## What changed

- **Server picker (`080-api.js`, `180-panel.js`, `160-css.js`, `220-paint.js`,
  `210-stats-strip.js`, `280-boot.js`).** `serverList` reads `window.sos`,
  drops inactive servers and duplicates, sorts by ping then players, and
  returns up to 4 rows with `ip`, `po`, `label`, `ptm` and `ac`.
  `parseServer` accepts `ipv4:port`, `host:port` and `[ipv6]:port` with a port
  from 1 to 65535. `setServer` calls `window.forceOnce(ip, po, null)` first and
  falls back to `window.forceServer(ip, po)`. `joinServer` sets
  `S.forcedServer`, clicks Play or calls `window.connect()` when not live, and
  only sets the next join while live. `clearServer` clears `forcing` and
  `fobso` and the forced server. `serverNowText` shows `server ip:port`,
  `server set ip:port · next join` or `server auto`. The `server` card shows
  the line, the list buttons with ping and players, the `ip:port` input and
  `join` / `auto` buttons. The list refreshes at most every 2 s from paint.
- **Skin controls (`080-api.js`, `180-panel.js`, `220-paint.js`,
  `250-loop.js`, `020-config.js`, `040-sound.js`).** `skinMax` reads
  `window.max_skin_cv` (fallback 64). `skinCurrent` reads `slither.rcv` or
  `localStorage.snakercv`. `skinApply` wraps the number, skips skin 42 unless
  `window.gw2k16`, writes `snakercv` and `want_custom_skin`, and calls
  `window.setSkin` while live. `skinNext` and `skinRandom` use it. The `skin`
  card shows `skin N`, a `next skin` button and a `random skin` row
  (`CFG.skinRandom`). The loop rolls one random skin per menu visit and resets
  the flag while live.
- **Shot on death (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `250-loop.js`).** New `shot on death` row
  (`CFG.autoShot`, off by default). `finishRun` calls `takeScreenshot` when the
  row is on, the cause is not `menu` and the run length is above zero. A
  failed read flashes `no screenshot`.
- **Zoom preset fix (`140-output.js`, `210-stats-strip.js`).** `slider` takes a
  `keepPreset` flag; the zoom slider passes true and `setZoom` no longer sets
  `CFG.preset = "custom"`.
- **Key repeat fix (`260-keys.js`).** `onKeyDown` returns early on `e.repeat`
  unless the key is `z` or `x`.
- **UX (`180-panel.js`, `160-css.js`).** The play tab adds `server` and `skin`
  sub-headers. The server rows show `ip:port`, ping in ms and player count.
  The footer flashes `connecting`, `server set · next join`, `server auto`,
  `bad server`, `no server hook`, `skin N` or `no skin`.

## Tests

- `tests/features651.test.js` (14 checks): version pins and helpers,
  `parseServer`, `serverList`, `setServer`, `joinServer` and `clearServer`,
  `serverNowText`, `skinNext` and `skinRandom`, random skin per run, shot on
  death, zoom preset, key repeat, panel rows and buttons, server list fill and
  lines, config sanitize.
- `tools/browser-e2e.js` block 10u: server list UI, live join, forced and auto
  lines, custom join, bad server, skin next and wrap, random skin row, shot on
  death, zoom preset, held F8 and F9. New render
  `docs/renders/panel-server-1920x1080-carbon.png`.
- `npm run check`: 306 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
