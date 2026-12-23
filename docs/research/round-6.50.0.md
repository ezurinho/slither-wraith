# Round 6.50.0 - Zoom controls, screenshot, server pill and fixes

Date: 2026-12-22. Scope: research what popular slither.io scripts have that
slither-wraith still missed, add the useful parts, and fix the small bugs found
in the code. No live game was played and no real service was called by the
tests. The unit suite runs the real script in a stub DOM with a fake socket,
fake canvas and fake storage; the browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **Zoom had only a slider.** The 6.49.0 zoom slider worked, but every popular
  slither.io mod also has mouse wheel zoom and keys. The zoom value was not
  visible in the diagnostics row when the panel was closed.
- **No screenshot.** Many mod menus have a screenshot button. The game canvas
  is already in the page (`window.mc`), so saving a PNG is small and local.
- **No server info.** Players often want to know which server they are on.
  The game keeps the chosen server in `window.bso` (`ip` and `po`), and the
  script did not show it.
- **No HUD switch.** The stats strip toggle only hides the strip after the
  6.49.0 fix, but there was still no way to hide the whole HUD for a clean view.
- **The break timer row did nothing.** `CFG.breaks` was saved and shown in the
  panel, but `humanTick` never read it, so the bot always took breaks.
- **Auto reconnect missed one case.** Auto join clears `S.wasLive` when it
  presses Play Again. If the new socket closed before the game went live right
  after that click, the close handler saw `wsLive` and `wasLive` both false and
  did not mark the socket closed.
- **The join countdown was hidden for full auto and auto restart.** The
  diagnostics pill only showed `game menu · join N.Ns` when `S.wasLive` was
  true, so the full auto first join and auto restart showed a plain `game menu`.
- **The stealth chip lost its dot.** `applyVisibility` always wrote `wraith`
  into the chip, so a later panel toggle replaced the stealth dot.
- **Hotkeys fired while typing.** The key listener did not check the event
  target, so F9 and the new letter keys could fire inside the config box.
- **The mode button started a panel drag.** The header drag guard skipped the
  close and theme buttons but not the mode button.

## Sources

- Greasy Fork, *User scripts for slither.io*: the current listing shows zoom,
  auto respawn, server selector, skin rotator, FPS, chat and leaderboard
  scripts. Zoom, screenshot and server info are common view tools.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Best Slither.io Mod Menu + Bot by Cat: features list and default keys for
  zoom (`z` / `x` / `c`), screenshot (`p`), server IP display and saved
  settings.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- Hoobs Slither Mod 2 - Threat Radar/Zoom/Bot Edition: mouse scroll zoom and
  persistent settings.
  https://greasyfork.org/en/scripts/558413-hoobs-slither-mod-2-threat-radar-zoom-bot-edition-zoom-with-mouse-scroll
- Slither.io Zoom Hack WORKING 2025: wheel zoom that writes `window.gsc` and
  resets to 1.0.
  https://greasyfork.org/en/scripts/559138-slither-io-zoom-hack-working-2025/code
- Slither.io Zoom Control: `+` / `-` keys, a zoom step of 0.05, min 0.3 and
  max 3, and an input guard so typing in a field does not zoom.
  https://greasyfork.org/en/scripts/578630-slither-io-zoom-control/code
- Slither.io Excalibur Mod Menu V6: small food, simplify skins, background
  colour and auto play. These change the game look or food size, so they were
  left out; the food size is used by the bot's value-food score.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6/code
- Slither.io Server Picker: reads `window.bso.ip` and `window.bso.po` for the
  current server and uses `window.forceServer` for a picker. The picker was
  left out because forcing a server needs a reconnect flow; the read-only
  server pill is safe.
  https://greasyfork.org/en/scripts/26464-slither-io-server-picker/code
- slitherio-bot docs, *Game variables*: `gsc` is the general scale, `mc` is
  the game canvas, `playing` is the race state.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html
- SlitherNuker (a copy of the slither.io client code), Greasy Fork: the client
  keeps the chosen server in `bso` and uses `connect()` to reconnect.
  https://greasyfork.org/en/scripts/469095-slithernuker/code
- HTML5 Game Devs forum, *slither.io, is it a html5 game?*: the client loop
  retries `connect()` while `connecting` is true.
  https://www.html5gamedevs.com/topic/21978-slitherio-is-it-a-html5-game/

## What changed

- **Zoom (`140-output.js`, `260-keys.js`, `180-panel.js`, `220-paint.js`).**
  `zoomValue` clamps to 0.50x-1.50x in 0.05 steps. `setZoom`, `zoomStep` and
  `resetZoom` save the value, sync the slider and flash `zoom N.NNx`. The wheel
  listener ignores the panel, form controls and ctrl/meta/alt. `z` / `x` / `c`
  change and reset the zoom; `p` takes a screenshot. A `zoom N.NNx` diagnostics
  pill shows while the zoom is not 1.00x. New `wheelZoom` row and `reset zoom`
  button.
- **Screenshot (`140-output.js`, `180-panel.js`).** `takeScreenshot` reads
  `window.mc` (or the first canvas), calls `toDataURL("image/png")`, and clicks
  a temporary link named `slither-<time>.png`. A throw or a non-image URL
  returns false and the panel says `no screenshot`.
- **Server pill (`080-api.js`, `220-paint.js`).** `serverLabel` reads
  `window.bso.ip` plus `window.bso.po`, with `window.server_ip` as a fallback.
  The diagnostics pill shows `server ip:port` only while the game is live.
- **HUD toggle (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `220-paint.js`).** New `hud` row (on by default).
  `applyVisibility` sets the HUD display from `CFG.hud`; `drawRadar` and
  `drawMinimap` return early while the HUD is hidden. The stats strip, radar
  and minimap keep their own switches.
- **Break timer fix (`150-human.js`).** `humanTick` checks `CFG.breaks`. When
  off it clears `breakUntil` and moves the session window forward if it passed;
  when on it takes the break as before.
- **Reconnect fix (`050-background.js`, `070-state.js`, `230-auto-join.js`,
  `250-loop.js`).** New `S.everLive` is set when the game is live and never
  cleared by auto join. The close handler marks a socket closed when `wsLive`,
  `wasLive` or `everLive` is true, and `reconnectNeeded` accepts `everLive`.
- **Join countdown fix (`220-paint.js`).** The menu pill uses
  `S.joinAt || S.restartAt` and no longer requires `S.wasLive`, so full auto
  first join and auto restart show `game menu · join N.Ns`.
- **Stealth chip fix (`210-stats-strip.js`).** `applyVisibility` writes the
  dot when `CFG.human.stealth` is true.
- **Typing and drag guards (`030-utils.js`, `260-keys.js`, `210-stats-strip.js`).**
  `typingTarget` ignores INPUT, TEXTAREA, SELECT and contentEditable targets.
  The header drag guard also skips the mode button.
- **UX (`180-panel.js`).** The config tab has a keys line; the footer adds
  `p shot` and `z/x/c zoom`; a waiting game pill reads `warn`.

## Tests

- `tests/features650.test.js` (14 checks): version pins and helpers, break
  timer, reconnect everLive, join countdown, HUD toggle, wheel and keys zoom,
  typing guard, screenshot, server pill, stealth chip, rows and keys line,
  config sanitize, waiting pill, zoom clamp and reset.
- `tools/browser-e2e.js` block 10t: wheel zoom, panel wheel ignored, z/x/c
  keys, typing guard, zoom pill, screenshot stub (no file written), server
  pill, HUD toggle, join countdown and break timer.
- `npm run check`: 292 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
