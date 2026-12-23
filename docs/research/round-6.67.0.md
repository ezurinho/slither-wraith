# Round 6.67.0 - budget and wait sliders, radar range, config download and minimap death mark

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real problems and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **The daily budget had no control.** The human model picks a random cap
  between `human.dailyMin` (55) and `human.dailyMax` (140) minutes and stores
  it in `sl.sess`. A player could see `budget 34m left` but could not set the
  limit. A `daily budget` slider (0 = auto, 30-240 min) now writes today's cap
  in `sl.sess` and the HUD and stats lines follow it right away.
- **The join wait and wake wait were hidden config.** `joinMinMs` /
  `joinMaxMs` (1.4-3.8 s) and `human.respawnMin` / `human.respawnMax`
  (0.4-1.8 s) were saved and sanitized but had no UI. New `join wait` and
  `wake wait` sliders set the long wait and keep the short wait at the same
  ratio (about a third and a fifth).
- **The radar range was fixed at 1000 px.** `senseRadius` drives both the
  radar span and the food sense range. NTL MOD ships a bigger radar (1x, 2x,
  3x). A `radar range` slider (400-1800 px) now sets it.
- **Settings could be copied but not saved as a file.** The config card had
  `export` (textarea plus clipboard) and `import`. Frontier Slither ships an
  export backup file. A `download` button now saves `slither-config.json`.
- **The minimap had no death mark.** The radar draws the last death spot as a
  red cross (NTL MOD calls it the death point), but the minimap did not. The
  minimap now draws the same cross while the spot is inside its view.
- **Zoom broke the skin preview.** The game script sets `gsc = dgsc = 1.3`
  every frame while `choosing_skin` is true (skin picker, skin builder and
  cosmetic picker). The zoom slider wrote `window.gsc` every frame when the
  zoom was not 1.00x, so the preview zoom was wrong. `applyZoom` now leaves
  the game preview alone while `choosing_skin` is true and comes back when the
  picker closes.
- **The name line waited for the next paint.** Pressing `set` or `clear` in
  the name card did not call `syncPanel` / `paint`, so the `name ...` line
  stayed old for up to 250 ms. Both buttons now update it right away.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, skin peek,
  a settings search box and a peek key. A peek key would add a tenth key
  action, and the pinned key test expects exactly nine.
- The game also exposes `play_count`, `play_btn_click_mtm`, `dead_mtm`,
  `sos_loaded_at_mtm` and `want_hide_victory`. They were checked and left
  alone: the script already tracks joins, deaths and the server list with its
  own state and the game flags did not add anything safe.

## Sources

- slither.io page and current game script: `choosing_skin` forces
  `gsc = dgsc = 1.3` in the redraw loop; `play_btn_click_mtm` and `play_count`
  track Play clicks; `dead_mtm` marks the death; `sos_loaded_at_mtm` marks the
  server list load; `kill_count` counts kills.
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus, bots and tools).
  https://greasyfork.org/en/scripts/by-site/slither.io
- NTL MOD for Slither.io: server tools, bigger radar (1x, 2x, 3x), death
  point, border assist, skin peek, custom tags and settings search.
  https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb
- Frontier Slither: auto-coiling, assist laser, peek key, smooth zoom,
  graphic presets, FPS/ping/kills/play time HUD, settings search and export
  backup file.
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
