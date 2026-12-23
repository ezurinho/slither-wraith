# Round 6.64.0 - auto low graphics, sort by players, shot on goal, Enter to apply and reconnect cue

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **Low graphics only worked by hand.** The game drops `high_quality` on its
  own when fps stays at 24 or below, but the saved `low graphics` row still had
  to be clicked. A low-end machine can sit at a bad frame rate for a whole
  session unless the player notices and turns it on.
- **The server list had one order only.** `window.sos` holds active servers
  with a ping and a player count. The card always sorted by ping, so a player
  who wants a busy server had no quick way to see the four biggest active ones.
- **No screenshot for the session goal.** Shots exist for death, kill, best
  and champion, but not for the moment the session goal is reached.
- **Text boxes were not consistent.** The champion message box applied on
  Enter, but the server, skin, name and session goal boxes needed a mouse click
  or an extra blur.
- **Reconnect was silent.** Sound cues covered death, kill, goal, champion and
  danger, but an AFK player got no sound when auto reconnect came back into the
  game.
- **Fix: the best on join box could lie.** `syncPanel` did not update that
  checkbox, so reset defaults or a config import could change `autoBestServer`
  while the box kept the old state.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history, an auto join wait slider, a no-skin toggle and skin peek. These are
  big features, need more game hooks, or do not fit the small and safe design
  of this script.

## Sources

- slither.io page and current game script: the game frame rate counter
  (`window.fps`, `window.lrd_mtm`), the automatic quality drop at 24 fps
  (`want_quality`, `high_quality`, `wdfg`), the low quality start values
  (`qual`, `want_quality`, `high_quality`, `gla`, `qsm`, `wdfg`) and the
  `window.sos` server rows with `ptm` and `ac`.
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus, bots and tools).
  https://greasyfork.org/en/scripts/by-site/slither.io
- Slither.io Autoplay Bot (dillyboyha): auto play, hunter mode, smart
  avoidance and smart boost list.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Best Slither.io Mod Menu + Bot by Cat: zoom, FPS, server tools, bot
  utilities, editable hotkeys and clean UI.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- Slither.io Excalibur Mod Menu V6: ESP, zoom, anti-stuck, small food and
  simplify skins.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
- Slither.io auto respawn (evergreen): server selector, skin rotator, reduce
  lag, name and settings.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- NTL MOD for Slither.io help page and Slitherio-Org mod list.
  https://ntl-slither.com/slither/modhelp.php
  https://github.com/Slitherio-Org/Slither.io-Mods
- Free Slither.io Cosmetics and SlitherPlus (Chrome Web Store): cosmetic and
  custom skin tools.
  https://greasyfork.org/en/scripts/517092-free-slither-io-cosmetics
  https://chromewebstore.google.com/

## What changed

- **Auto low graphics (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `250-loop.js`, `280-boot.js`).** New config
  `autoLowGraphics` (off by default), new row `auto low graphics`, and new
  helper `autoLowTick()`. The frame rate check now tracks low fps even when the
  lag guard row is off; after `lagHoldMs` under `lagMinFps`, `autoLowTick()`
  turns `CFG.lowGraphics` on, calls `applyLowGraphics(true, true)`, saves the
  config, syncs the panel and logs the reason. It fires once per low stretch.
- **Sort by players (`020-config.js`, `040-sound.js`, `080-api.js`,
  `180-panel.js`, `210-stats-strip.js`).** New config `serverSortPlayers` (off
  by default), new row `sort by players`, and a third `byPlayers` argument on
  `serverList(win, limit, byPlayers)`. On, the list sorts by `ac` (players)
  then ping; off, the old ping then players order stays. `refreshServerList`
  uses the row value and redraws as soon as the row changes.
- **Shot on goal (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`).** New config `autoShotGoal` (off by default) and row
  `shot on goal`. `showGoalAlert` calls `takeScreenshot()` once when the row is
  on and says `screenshot` or `no screenshot`.
- **Enter to apply (`180-panel.js`).** `keydown` Enter handlers call the same
  buttons for the server input, skin input and name input. The session goal
  input now shares one `applyGoalInput()` function for its change event and
  Enter key.
- **Reconnect cue (`040-sound.js`, `050-background.js`).** New `reconnect` cue
  tones and a `playCue("reconnect")` call when auto reconnect marks the game
  back in.
- **Fix: best on join sync (`210-stats-strip.js`).** `syncPanel` now updates
  `rBestJoin` and the three new checkboxes.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note and all `docs/renders` PNGs are updated.
- **Tests.** `tests/features664.test.js` (11 checks) and browser e2e block
  10ah; 472 unit tests.
