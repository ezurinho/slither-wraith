# Round 6.68.0 - settings search, backup and restore, trackpad wheel zoom and Escape close

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The panel had no way to find a setting.** Advanced mode has four tabs and
  more than a hundred rows, sliders and cards. Frontier Slither and NTL MOD
  both ship a settings search. A `find a setting` box now sits under the tabs
  and filters every tab at once: matching rows and their section headers stay
  visible, the rest hide, and the count reads `3 hits`, `1 hit` or `no hits`.
  The `×` button or Escape clears it; a tab click, a switch to simple mode,
  config import and reset defaults clear it too. `/` or Ctrl+K focuses the box
  while the panel is open in advanced mode.
- **Only the settings could be saved, not the stats.** The config card could
  export, import and download `slither-config.json`, but runs, daily totals,
  lifetime stats, goal history, names, saved servers, pace, champion wins and
  the panel position stayed in the browser. Frontier Slither ships an export
  backup file and a restore. The config card now adds `backup` and `restore`:
  `backup` saves `slither-backup.json` with every `sl.*` key, and `restore`
  (two clicks, `press again`) writes them back and refreshes every card, the
  name box, the name chips, the saved servers and the panel dock. A restore
  keeps the run switch as it was. Junk files say `bad backup` and change
  nothing.
- **A trackpad swipe jumped the zoom.** Every wheel event stepped the zoom by
  0.05, and a trackpad sends dozens of small events per swipe, so one flick
  went from 1.00x to 1.50x. Small deltas now collect until `WHEEL_STEP` (60)
  before one step. A mouse wheel notch (100 or 120) still steps at once, and
  line-mode wheels count about 33 px per line.
- **Reset defaults started a stopped bot.** The reset handler copied
  `DEFAULTS` over the config, and `DEFAULTS.enabled` is true, so resetting the
  settings on a stopped bot turned the autopilot on. The handler now keeps the
  run switch as it was and saves it. It also cancels a waiting key rebind.
- **Escape did nothing on the open panel.** Escape now closes the open panel.
  A waiting rebind still cancels first, and form controls keep their own
  Escape.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  party codes, controller support, instant respawn hack, border assist, skin
  peek, nameless snakes, nick filter, custom cursor, unlock-all cosmetics,
  mobile support and a peek key. A peek key would add a tenth key action, and
  the pinned key test expects exactly nine.
- The game script was checked again and is the same file as last round
  (224092 bytes, sha256 starts `5ad8aa8f06d1e71bad29`). Its globals `want_e`,
  `want_etm_s`, `want_seq`, `want_session_id`, `render_mode`, `want_quality`,
  `high_quality`, `gla`, `qsm`, `wdfg`, `want_open_cosmetics`,
  `want_hide_victory`, `want_victory_focus`, `want_close_socket`, `play_count`,
  `dead_mtm`, `sos_loaded_at_mtm`, `sos_ready_after_mtm` and
  `start_connect_mtm` were checked and left alone: the script already covers
  quality, joins, deaths and the server list with its own state, and no safe
  boost effect or graphic preset flag exists in the game.

## Sources

- slither.io page and current game script (same file as round 6.67.0).
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus, bots and tools,
  including Instant Respawn, Free Cosmetics, Autonomous Vector-Pathfinding
  Bot, Rattlesnake, Autoplay Bot, Slither.com Mod Menu, Slither.io Zoom,
  Mobile Mod, Zoom Control, Best Mod Menu + Bot by Cat, 143X, Viros XL
  Toolkit, Precise slither and FPS Booster).
  https://greasyfork.org/en/scripts/by-site/slither.io
- NTL MOD for Slither.io v9.79: WebGL graphics, skin builder, cosmetics,
  stealth mode, FPS limiter, leaderboards, circle bot, assist, border assist,
  skin peek, nameless snakes, nick filter, settings search, export and restore
  all settings, team tools and many controls.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- Frontier Slither v7.0.0: skin editor, party codes, server browser with
  search and filters, bot and circle bot, auto-coiling, assist laser, peek
  key, zoom wheel and hotkey, smooth zoom, graphic presets, FPS/ping/kills/play
  time HUD, F1 settings with Ctrl+K search and export backup file and restore.
  https://chromewebstore.google.com/detail/frontier-slither/jkfiikecahagonfbnjfhjphocjlaacmc
- SLITHER.IO MOD MENU - DSC.GG/143X: zoom, auto respawn, auto boost, orbit bot,
  circle restriction, AFK mode, chat, profiles and REP.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Slither.io auto respawn (evergreen): server selector, skin rotator, no skin,
  reduce lag, remember name and settings, and warn on tab close and reload.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- Slither.io Autoplay Bot (dillyboyha): auto play, hunter mode, smart avoidance
  and smart boost.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Best Slither.io Mod Menu + Bot by Cat: zoom, FPS, server tools, bot
  utilities, editable hotkeys and clean UI.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- Hoobs Slither Mod (iteacher/slither-bot): auto-eat, collision avoidance,
  threat radar, custom cursor and persistent settings.
  https://github.com/iteacher/slither-bot
- SlitherPlus: zoom, skin creator, background changer, respawn and bots.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
