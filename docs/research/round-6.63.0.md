# Round 6.63.0 - full low graphics, hand typed champion message, random cosmetic and reconnect best server

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **Low graphics only changed part of the game state.** The row wrote
  `localStorage.qual`, `window.want_quality` and `window.high_quality`, but the
  game also keeps `window.gla`, `window.qsm` and `window.wdfg`. At game start
  the page sets `qual`, `want_quality`, `high_quality`, `gla` and `qsm` and
  clears `wdfg` together. The game smooth quality value `qsm` only moves toward
  the low value `1.7` over time, so the old row left the view smooth and busy
  for minutes.
- **The champion screen wiped a message typed by hand.** After the 6.62.0 fix
  the script cleared old text on the first win frame, which is right. But when
  no saved champion message was set, the script wrote the empty message again
  right before it pressed Save Message. A player who typed a message during the
  1.2-2.4 s wait lost it.
- **The cosmetic picker could not pick a random look.** Players with many
  unlocked accessories had to click `next cosmetic` many times for a new look.
  The game saves the choice in `localStorage.cosmetic` and reads it at spawn,
  so a random pick before each run is easy and safe.
- **Best on join skipped auto reconnect.** The `best on join` row ran before
  auto join and auto restart, but not before auto reconnect. After a network
  drop the game could connect to a slow server again while the row was on.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history, an auto join wait slider, a no-skin toggle and skin peek. These are
  big features, need more game hooks, or do not fit the small and safe design
  of this script.

## Sources

- slither.io page and current game script: the game start quality block that
  sets `localStorage.qual`, `window.want_quality`, `window.high_quality`,
  `window.gla`, `window.qsm` (`1.7`, with `mqsm` `1.7`) and `window.wdfg`;
  `localStorage.cosmetic` read at spawn; the page `getData` and `loadSos` pair
  for `https://slither.io/i80124.txt`.
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus and tools).
  https://greasyfork.org/en/scripts/by-site/slither.io
- Free Slither.io Cosmetics: cosmetic unlock and pick ideas.
  https://greasyfork.org/en/scripts/517092-free-slither-io-cosmetics
- NTL MOD for Slither.io (Chrome Web Store): skin peek, stealth, low graphics
  and quality options.
  https://chromewebstore.google.com/
- Slither.io Mods, Zoom, Unlock Skins, Bots (Firefox Add-ons): zoom and skin
  toggles.
  https://addons.mozilla.org/
- SlitherPlus (Chrome Web Store): zoom, skin tools, direct connect, saved
  nick.
  https://chromewebstore.google.com/
- NTL MOD for Slither.io help page and Slitherio-Org mod list.
  https://ntl-slither.com/slither/modhelp.php
  https://github.com/Slitherio-Org/Slither.io-Mods
- Slither.io auto respawn (evergreen): server selector, skin rotator, no
  background, reduce lag.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- SLITHER.IO MOD MENU - DSC.GG/143X and Best Slither.io Mod Menu + Bot by Cat:
  server browser, saved servers, keybinds, screenshots.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat

## What changed

- **Full low graphics (`140-output.js`).** `applyLowGraphics` now writes
  `window.gla` (`0` on, `1` off), `window.qsm` (`1.7` on, `1` off) and
  `window.wdfg` (`0`) next to the existing `localStorage.qual`,
  `window.want_quality` and `window.high_quality` values. Turning the row off
  puts the values back and the early return still protects a page that never
  turned low graphics on.
- **Champion message typing kept (`230-auto-join.js`).** `championTick` still
  calls `applyChampionMsg` on the first champion frame so old text is cleared.
  Before the Save Message click it now calls `applyChampionMsg` only when a
  saved `championMsg` is set, so text typed by hand stays when the setting is
  empty.
- **Random cosmetic (`020-config.js`, `040-sound.js`, `070-state.js`,
  `080-api.js`, `180-panel.js`, `210-stats-strip.js`, `250-loop.js`,
  `280-boot.js`).** New config `cosmeticRandom` (off by default, only a real
  `true` turns it on), new state `S.cosmeticRolled`, new helper
  `cosmeticRandom()`, and a `random cosmetic` row in the play tab cosmetic
  card. The loop rolls one random unlocked item on the menu once per visit and
  resets the flag while live. When nothing is unlocked it clears the cosmetic.
- **Best server on auto reconnect (`050-background.js`).** `reconnectTick` runs
  `applyBestServer()` before `win.connect()` when `CFG.autoBestServer` is true
  and no server is forced, and logs `auto best server: <label>`.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note and all `docs/renders` PNGs are updated.
- **Tests.** `tests/features663.test.js` (12 checks) and browser e2e block
  10ag; 461 unit tests.
