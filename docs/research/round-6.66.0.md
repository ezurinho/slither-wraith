# Round 6.66.0 - kills goal, close warning, HUD kills line and name chips

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The session goal only knew length and time.** Players who hunt for kills
  had no way to set a kill target. The game already counts kills in
  `slither.kill_count` and the script keeps `S.killSession`, so a third goal
  mode `kills` fits with no new game hooks.
- **Closing the tab lost a live run with no warning.** The evergreen script
  has "Warn on tab close & reload". A small `close warning` row now asks the
  browser before leaving while the bot is on and a run is open.
- **The HUD had no kills line.** The session card shows kills, but the HUD
  showed only threat, boost, session and goal. A `kills` line shows the
  session count and the kills per minute.
- **The name card forgot old names.** The script saves one name in `sl.name`.
  A player who switches names had to type each one again. The last five names
  now sit as chips under the name box, newest first.
- **The server list did not refresh when only the server id changed.** The
  list signature in `refreshServerList` used label, ping and players, so a new
  `sid` from the game list left the old `server #N` title on the row.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history across browsers, an auto join wait slider, a no-skin toggle, skin
  peek and a tab close warning on the menu. These are big features, need more
  game hooks, or do not fit the small and safe design of this script.
- A new best sound cue was tried and dropped: the pinned death cue test expects
  the death cue on every run end, including a new best.

## Sources

- slither.io page and current game script: `slither.kill_count` counts kills
  and `window.my_nick` keeps the name sent on connect; the server list parser
  `loadSos` builds `window.sos` rows with `ip`, `po`, `sid`, `ptm`, `ac`,
  `active`, `tainted` and `clu`.
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus, bots and tools).
  https://greasyfork.org/en/scripts/by-site/slither.io
- Slither.io auto respawn (evergreen): server selector, skin rotator, no skin,
  no background, reduce lag, remember name and settings, and warn on tab close
  and reload.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- SLITHER.IO MOD MENU - DSC.GG/143X: zoom, auto respawn, auto boost, orbit bot,
  circle restriction, AFK mode, chat, profiles and REP.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Slither.io Autoplay Bot (dillyboyha): auto play, hunter mode, smart avoidance
  and smart boost.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Best Slither.io Mod Menu + Bot by Cat: zoom, FPS, server tools, bot
  utilities, editable hotkeys and clean UI.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- Hoobs Slither Mod (iteacher/slither-bot): auto-eat, collision avoidance,
  threat radar, custom cursor and persistent settings.
  https://github.com/iteacher/slither-bot
- NTL MOD for Slither.io: server tools, ping sorted list, screenshots of kills
  and death, border assist, skin peek and cosmetics support.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- SlitherPlus: zoom, skin creator, background changer, respawn and bots.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
