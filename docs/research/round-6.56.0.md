# Round 6.56.0 - real arena wall, game rank, border pill, shot on best and background picker

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for wrong game hooks and missing useful parts, fix the real bugs, and add the
small features that fit this autopilot. No live game was played and no real
service was called by the tests. The unit suite runs the real script in a stub
DOM with a fake socket, fake canvas and fake storage; the browser suite runs
the replica page in headless Chrome.

## What was missing or wrong

- **The arena wall model was wrong for the real game.** The live client keeps
  the arena center at `(grd, grd)` and the current border radius in
  `flux_grd`. `flux_grd` starts at `grd * 0.98` and shrinks when the server
  sends a new border (`real_flux_grd` is the target). The script used a fixed
  circle of `wallRadius` (21600) around the origin `(0, 0)`. In the real game
  the center `(16384, 16384)` looked like it was outside the wall, so the edge
  guard, inward steering, wall risk, boost wall check, death cause, minimap and
  HUD wall were all off. The old client copy in SlitherNuker shows the same
  center and `grd * .98` radius, so this was never right.
- **The rank was local only.** The stats strip counted snakes ahead in the
  loaded `window.slithers` list, which only holds nearby snakes. The game's
  leaderboard packet already keeps the real rank in `window.rank` and the
  total player count in `window.slither_count`.
- **No dynamic border warning.** NTL MOD shows a border semaphore when the
  arena shrinks. The script had no pill or line for it.
- **No shot on best.** The script could save a PNG on death and on a kill, but
  not when a run beats the saved best.
- **No background picker.** Many scripts (Hoobs, Cat, 143X, Slither.io
  background changer, Slither.io Enhancer, 607ch00 remix) let the player swap
  the game background. The live client draws its background pattern from
  `window.bgp2`, so a flat color can replace it and the saved pattern can come
  back.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, UI scale, unlock-all cosmetics,
  mobile support, controller support and the instant respawn hack. These are
  big features, need more game hooks, or do not fit the small and safe design
  of this script. The background picker only uses flat colors.

## Sources

- slither.io current game script: `grd`, `flux_grd`, `real_flux_grd`,
  `rank`, `slither_count`, `bgp2`, `bgi2`, `bg_hex`, `bg_usa`, `accessories`,
  `actco`, `cosmetic`, `slither.accessory`, `#nick`.
  https://slither.io/s/game1107249518.js
- Greasy Fork, *User scripts for slither.io*: the listing shows server picker,
  skin rotator, zoom, auto respawn, FPS, chat, cosmetics, background changer,
  lag reducer, instant respawn and leaderboard scripts.
  https://greasyfork.org/en/scripts/by-site/slither.io
- NTL MOD for Slither.io help page: dynamic border semaphore, dynamic minimap,
  server by ping with IPv6, nick history, low graphics, remap keys, skin
  picker, histogram, border assist.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu: draggable and scalable UI, theme color, global chat,
  REP, circle restriction, zoom, FPS, cosmetics shop, clans.
  https://github.com/DXXTHLY/SlitherModMenu
- Hoobs Slither Mod (iteacher/slither-bot): auto-eat, collision avoidance,
  mouse scroll zoom, threat radar, custom cursor, custom background.
  https://github.com/iteacher/slither-bot
- Best Slither.io Mod Menu + Bot by Cat: server box with saved servers, dark
  menu, UI scale, custom background, black background mode, visual filters,
  screenshot, circle helper, neon cursor line, editable hotkeys.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- SLITHER.IO MOD MENU - DSC.GG/143X: server browser with favorites, orbit bot,
  circle restriction, AFK mode, neon line, chat, profiles, REP, global
  leaderboard, draggable UI and performance modes.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Slither.io Lag Reducer: low quality settings and FPS display.
  https://greasyfork.org/en/scripts/502423-slither-io-lag-reducer
- slither.io - Instant Respawn: hooks `dead_mtm` and calls `connect()` again.
  https://greasyfork.org/en/scripts/610547-slither-io-instant-respawn
- Rattlesnake: controller support for slither.io.
  https://greasyfork.org/en/scripts/590619-rattlesnake
- Slither.io Mods / Slithere.com 6.X: skins and skin creator.
  https://greasyfork.org/en/scripts/412930-slither-io-mods-slithere-com-6-x
- Slither.io background changer: background images.
  https://greasyfork.org/en/scripts/18861-slither-io-background-changer
- Slither.io Enhancer: background color changer, auto play bot, zoom, FPS.
  https://greasyfork.org/en/scripts/538365-slither-io-enhancer-background-changer-auto-play-bot-zoom-fps-counter
- Slither.io - 607ch00 remix: background changer and graphics options.
  https://greasyfork.org/en/scripts/18965-slither-io-607ch00-remix
- Slitherio-Org/Slither.io-Mods: zoom and mod changelogs.
  https://github.com/Slitherio-Org/Slither.io-Mods
- CRZX1337/slithermind: intent-driven bot with escape, panic, coil, attack,
  feast, evade and feed intents.
  https://github.com/CRZX1337/slithermind
- slitherio-bot docs, *Game variables*: `playing`, `connecting`, `slither`,
  `bso` and `mc`.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html
- SlitherNuker (a copy of the slither.io client code): `grd`, `bso`,
  `connect()` and the border at `grd + cos * grd * .98`.
  https://greasyfork.org/en/scripts/469095-slithernuker/code

## What changed

- **Arena wall (`080-api.js`, `090-perception.js`, `100-map.js`,
  `110-scoring.js`, `120-planning.js`, `130-boost.js`, `220-paint.js`,
  `250-loop.js`).** New `arenaInfo(win)` reads `grd`, `flux_grd` and
  `real_flux_grd` and falls back to the old `wallRadius` circle when `grd` is
  missing. `perceive` stores `S.arenaCx`, `S.arenaCy`, `S.arenaR`,
  `S.arenaGrd`, `S.arenaReal` and `S.arenaShrink`, and measures `S.wallDist`
  from the real center and radius. New `wallR()` returns the current radius.
  Edge guard, inward steering, roam and route limits, hunt assist, wall risk,
  boost wall check, death cause, minimap, HUD wall and diagnostics use it.
- **Rank (`080-api.js`, `220-paint.js`).** New `rankInfo` and `rankText` read
  `window.rank` and `window.slither_count` while live and fall back to the
  local snake count. The stats strip shows `#3 / 412` and the title `Rank 3 of
  412 players`.
- **Border pill (`080-api.js`, `180-panel.js`, `220-paint.js`).** New
  `borderState` shows `border 15.0k` when the border is smaller than
  `grd * 0.98 - 50`, adds `· shrink` while `real_flux_grd` is below
  `flux_grd`, and turns red under 70% of `grd`.
- **Shot on best (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `250-loop.js`).** New `autoShotBest` setting and
  `shot on best` row. `finishRun` saves one PNG when the run beats the saved
  best; with `shot on death` on too it still saves one shot.
- **Background picker (`020-config.js`, `030-utils.js`, `040-sound.js`,
  `080-api.js`, `160-css.js`, `180-panel.js`, `210-stats-strip.js`,
  `250-loop.js`).** New `bg` setting, `BG_COLORS`, `normBg`, `bgColorValue`,
  `bgLabel` and `applyBackground`. The play tab adds a `background` card with
  `game`, `black`, `slate`, `navy` and `moss`. `applyBackground` runs each
  tick, saves the game pattern and restores it when `game` is chosen. The
  active button gets class `on`.

## Tests

- `tests/features656.test.js` (13 checks): version pins and helpers, arenaInfo,
  perceive wall distance, edge guard and boost near the real border,
  borderState, rankInfo/rankText, stats strip rank, shot on best,
  normBg/bgColorValue/bgLabel, config sanitize, applyBackground, background
  card, tab wiring.
- `tools/browser-e2e.js` block 10z: real arena wall, game rank, border pill,
  shot on best, background picker. New render
  `docs/renders/panel-background-1920x1080-carbon.png`.
- `npm run check`: 367 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
