# Round 6.65.0 - panel polish, tab title, HUD goal line, budget line and server details

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The food cluster box could lie.** `syncPanel` did not update the `food
  cluster` checkbox, so reset defaults or a config import could change
  `clusterFeed` while the box kept the old state. This is the same kind of bug
  as the `best on join` box fixed in 6.64.0.
- **Switching tabs lost your place.** Every tab switch set `body.scrollTop` to
  zero. The play tab is long, so a player who scrolled to the server or skin
  card and checked stats had to scroll down again.
- **The tab title said nothing.** When the game runs in a background tab the
  browser tab only shows the page title. The script already knows the length,
  the session goal and the state, so it can show them in the tab title.
- **The HUD had no goal line.** The session goal card lives in the panel, but
  the HUD showed only threat, boost and session. A small `goal` line shows
  current / target progress while playing.
- **The daily budget was hard to read.** The HUD session gauge shows the
  budget left in minutes, but the session card did not show it. A `budget Nm
  left` line makes the daily limit clear.
- **Server rows had no server id.** The game `window.sos` rows carry `sid`,
  `ptm` and `ac`, but the server card only showed the address, ping and player
  count. Saved servers always said `saved`, even when the server was in the
  current list with fresh ping and players.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history, an auto join wait slider, a no-skin toggle, skin peek and a tab
  close warning. These are big features, need more game hooks, or do not fit
  the small and safe design of this script.

## Sources

- slither.io page and current game script: the server list parser `loadSos`
  builds `window.sos` rows with `ip`, `po`, `sid`, `ptm`, `ac`, `active`,
  `tainted` and `clu`; `recalcPtms` updates ping values and tainted flags; the
  game only calls `getData("https://slither.io/i80124.txt")` at boot, which is
  why the server card has a manual `refresh` button.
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
- SLITHER.IO MOD MENU - DSC.GG/143X: zoom, auto respawn, auto boost, orbit bot,
  circle restriction, AFK mode, chat, profiles and REP.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Slither.io auto respawn (evergreen): server selector, skin rotator, no skin,
  no background, reduce lag and warn on tab close.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- Slither.io Excalibur Mod Menu V6: ESP, zoom, auto curl, anti-stuck, small
  food and simplify skins.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
- NTL MOD for Slither.io: server tools, ping sorted list, screenshots of kills
  and death, border assist, skin peek and cosmetics support.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- SlitherPlus: zoom, skin creator, background changer, respawn and bots.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
