# Round 6.69.0 - server filter, load file, remember tab, tab keys and smooth zoom

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The server card only showed the top four servers.** The game list in
  `window.sos` can hold dozens of active servers, and there was no way to find
  one by ip, port or `#id`. Frontier Slither ships a server browser with
  search and filters, and NTL MOD adds favorites and country flags. The server
  card now has a `filter servers` box (`.sob-srv-filter`) with a count line
  (`.sob-srv-count`). Typing an ip, a port or `#id` searches the full active
  list and shows up to 12 matches with `3 of 48 servers`; with no filter the
  card shows the top four and `48 servers`; no match says `no server matches`
  and `0 of 48 servers`. The filter stays across list refreshes and is not
  saved.
- **Restoring a backup or importing a config needed copy-paste.** The config
  card could export, download, back up and restore, but the file had to be
  opened in a text editor and pasted into the box. The card now adds a
  `load file` button next to `backup` and `restore`. It reads a config or
  backup JSON file from disk into the box and says `file loaded · press
  restore` or `file loaded · press import`; a backup file arms the restore
  button so one more click puts the data back. Junk files say `bad file` and
  change nothing.
- **The panel always opened on the play tab.** The active tab lived in memory
  only. It is now saved in `sl.ui` (`tab`, default `play`), carried by
  export/import and backup, and reset defaults returns to `play`.
- **Switching tabs needed the mouse.** In advanced mode with the panel open,
  `1`, `2`, `3` and `4` now switch to `play`, `stats`, `tune` and
  `config`. A key bound to an action keeps its action, and typing in a box is
  never touched. Tab titles show the key.
- **Zoom jumped in 0.05 steps.** Frontier Slither ships Zoom Smoothing. The new
  `smooth zoom` row in tuning (`smoothZoom`, on by default) glides the zoom
  to the new level in about 150 ms instead of jumping, so wheel steps and
  `z` / `x` feel soft. Turn it off to snap at once.
- **Escape closed the whole panel while only the theme picker was open.**
  Escape now closes the theme picker first and leaves the panel open; a second
  Escape closes the panel.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  party codes, controller support, instant respawn hack, border assist, skin
  peek, nameless snakes, nick filter, custom cursor, unlock-all cosmetics,
  mobile support, a custom background image URL, an FPS limiter and a peek key.
  A peek key would add a tenth key action, and the pinned key test expects
  exactly nine.
- A daily kills goal was left out because the today card test pins exactly
  three goal rows (runs, best, play).
- The game script was checked again and is the same file as last round
  (224092 bytes, sha256 starts `5ad8aa8f06d1e71bad29`). Its globals `want_e`,
  `want_etm_s`, `want_seq`, `want_session_id`, `render_mode`,
  `want_quality`, `high_quality`, `gla`, `qsm`, `wdfg`,
  `want_open_cosmetics`, `want_hide_victory`, `want_victory_focus`,
  `want_close_socket`, `play_count`, `dead_mtm`, `sos_loaded_at_mtm`,
  `sos_ready_after_mtm` and `start_connect_mtm` were checked and left alone:
  the script already covers quality, joins, deaths and the server list with its
  own state, and no safe boost effect or graphic preset flag exists in the
  game.

## Sources

- slither.io page and current game script (same file as round 6.68.0).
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
- Viros XL Slither Toolkit: terminal UI, zoom, auto respawn, REP and chat.
  https://greasyfork.org/en/scripts/570725-viros-xl-slither-toolkit
- Slither.io auto respawn (evergreen): server selector, skin rotator, no skin,
  reduce lag, remember name and settings, and warn on tab close and reload.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- Slither.io Autoplay Bot (dillyboyha): auto play, hunter mode, smart avoidance
  and smart boost.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- Hoobs Slither Mod (iteacher/slither-bot): auto-eat, collision avoidance,
  threat radar, custom cursor and persistent settings.
  https://github.com/iteacher/slither-bot
- SlitherPlus: zoom, skin creator, background changer, respawn and bots.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
