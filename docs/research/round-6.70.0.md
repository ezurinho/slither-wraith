# Round 6.70.0 - stop at champion, daily kills, minimap death marks and game view filter

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The champion screen always pressed Save Message.** With champion continue
  on, the bot pressed the game Save Message button after a short wait so the
  loop kept going. Some players want to stop on a win and keep the champion
  screen open. The new `stop at champion` row in the play tab (`stopChampion`,
  off by default, visible in simple mode) stops the autopilot instead: it sets
  `S.halted`, the state tag, loop line and tab title say `champion`, the join
  timers are cleared and the log reads `champion: stop at champion, autopilot
  stopped`. The win is still counted, the saved message still fills the box
  and Save Message is never pressed. Start goes again.
- **The today card counted runs, best and minutes but not kills.** The session
  card and the HUD already showed kills, and the game counts kills in
  `slither.kill_count`, but the day totals in `sl.daily` dropped them. Days now
  keep `kills` (only when a run has kills, so old days keep their shape) and
  the today card adds a `today kills N · X/min` line (`.sob-daykills`,
  `data-kills`) between the goals and the seven day bars. Old days without
  kills read `today kills 0`.
- **The minimap only showed the last death spot.** The radar and the minimap
  drew one red cross for the newest death, but the bot already keeps up to
  eight recent death zones for five minutes (`S.deadZones`). The minimap now
  draws dim red crosses for those zones before the bright cross of the last
  death spot, so you can see where the last few runs ended.
- **Very bright or very dark screens had no quick fix.** Some mods ship
  graphic presets and zoom helpers. The new `filter` setting (`none` default,
  `bright`, `night`, `warm`) with a `filter none` line (`.sob-skin-now`) and
  four buttons (`.sob-srv-row`) in the play tab sets a CSS filter on the game
  canvas only (`window.mc` or the first canvas): `brightness(1.15)`,
  `brightness(0.85) contrast(1.1)` or `sepia(0.25) saturate(1.15)`. Junk falls
  back to `none`; export/import and backup carry it.

## What was left out

- A session goal mode for runs was left out: the session goal card test pins
  exactly three mode buttons (length, time and kills). The loop cap already
  stops full auto after N runs in one page load.
- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  party codes, controller support, instant respawn hack, border assist, skin
  peek, nameless snakes, nick filter, custom cursor, unlock-all cosmetics,
  mobile support, a custom background image URL, an FPS limiter and a peek key
  were left out again for the same reasons as last round.
- A daily kills goal was left out because the today card test pins exactly
  three goal rows (runs, best, play).
- The game script was checked again and is the same file as last round
  (224092 bytes, sha256 starts `5ad8aa8f06d1e71bad29`). No new safe game
  global or flag showed up that the script does not already cover.

## Sources

- slither.io page and current game script (same file as round 6.69.0).
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus, bots and tools,
  including Instant Respawn, Free Cosmetics, Rattlesnake controller, Precise
  slither, Slither.io Zoom, Zoom Control, Mod Menu Zoom+FPS, Best Mod Menu +
  Bot by Cat, 143X, NTL MOD and Frontier Slither).
  https://greasyfork.org/en/scripts/by-site/slither.io
- NTL MOD for Slither.io v9.79: WebGL graphics, skin builder, cosmetics,
  stealth mode, FPS limiter, leaderboards, circle bot, assist, border assist,
  skin peek, nameless snakes, nick filter, settings search, export and restore
  all settings, favorites in the server list, team tools and many controls.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
  https://ntl-slither.com/slither/
- Frontier Slither v6.4.2: skin editor, party codes, server browser with
  search and filters, bot and circle bot, auto-coiling, assist laser, peek
  key, zoom wheel and hotkey, Zoom Smoothing, graphic presets, FPS/ping/kills/
  play time HUD, F1 settings with Ctrl+K search and export backup file and
  restore.
  https://chromewebstore.google.com/detail/frontier-slither/jkfiikecahagonfbnjfhjphocjlaacmc
- Best Slither.io Mod Menu + Bot by Cat v1.0.9: stable zoom, smooth zoom
  indicator, FPS display, server IP display, custom server box with saved
  servers, dark menu UI, adjustable UI scale, custom background, screenshot,
  circle helper, neon cursor line, editable hotkeys with duplicate hotkey
  protection and saved settings.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- SLITHER.IO MOD MENU - DSC.GG/143X: zoom, auto respawn, auto boost, orbit bot,
  circle restriction, AFK mode, chat, profiles, REP and a server browser.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Rattlesnake controller: a slither.io bot controller with a simple steering
  loop and a small control panel.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Precise slither: a small steering helper for slither.io.
  https://greasyfork.org/en/scripts/by-site/slither.io
- Slither.io Zoom and Zoom Control: zoom helpers for the game view.
  https://greasyfork.org/en/scripts/by-site/slither.io
- SlitherPlus: zoom, skin creator, background changer, respawn and bots.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
