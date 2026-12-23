# Round 6.61.0 - real Play button, joining state, champion message and win record

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for wrong hooks and missing useful parts, fix the real bugs, and add the small
features that fit this autopilot. No live game was played and no real service
was called by the tests. The unit suite runs the real script in a stub DOM with
a fake socket, fake canvas and fake storage; the browser suite runs the replica
page in headless Chrome.

## What was missing or wrong

- **Auto join ignored the game's own Play button state.** The live client keeps
  its Play button in the global `play_btn` object (`elem`, `disabled`,
  `setEnabled`, `setText`). Clicking it sets `want_play = true` and disables
  the button until the next death. The script only looked for `#playh .btnt`
  and checked `b.disabled` on the DOM node, which is always undefined for the
  game `div`. A slow join could be clicked again and count extra loops, and a
  disabled button was never detected.
- **The state tag said `menu` while the game was joining.** Between the Play
  click and the first live frame the game sets `want_play` and `connecting`.
  The tag and the `game` pill only knew `menu`, `live` and `waiting`.
- **The menu guard missed the code entry box and the skin builder.** The game
  sets `entering_code` while the code box is open (Play ignores clicks then)
  and `building_skin` while the skin builder is open. The guard did not check
  either flag.
- **No champion message and no win record.** The champion screen has a
  `#victory` text box (`window.victory`) that Save Message sends (up to 140
  chars). The script pressed Save Message with an empty box and kept no record
  of champion wins.
- **No champion sound cue.** Death, goal and danger had cues, but the win
  screen was silent for an away player.
- **Boost fallback could miss.** `setBoost` used `window.setAcceleration` or a
  mouse event. The live game loop reads `slither.wmd` directly, so writing
  `slither.wmd` is a better fallback when `setAcceleration` is missing.
- **The reset panel button sat below the fold.** In round 13 it was added
  under `reset defaults` and needed a scroll to see at 1080p.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history and an auto join wait slider. These are big features, need more game
  hooks, or do not fit the small and safe design of this script.

## Sources

- slither.io current game script: `play_btn` (`elem`, `disabled`,
  `setEnabled`), `want_play`, `connecting`, `connected`, `entering_code`,
  `checking_code`, `building_skin`, `ending_build_skin`, `window.victory`
  (`#victory`), `victory.value`, `save_btn`, `setAcceleration(mode)` sets
  `slither.wmd = mode == 1`, the game loop sends the boost packet when
  `slither.md != slither.wmd`, `slither.md`, `slither.wmd`.
  https://slither.io/s/game1107249518.js
- NTL MOD for Slither.io help page: mod menu, minimap, server by ping, low
  graphics.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu: menu color, UI scaling, circle restriction, zoom
  controls, FPS display.
  https://github.com/DXXTHLY/SlitherModMenu
- SLITHER.IO MOD MENU - DSC.GG/143X: menu color, UI scale, zoom, FPS and ping
  display, keybinds.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Hoobs Slither Mod 2: auto respawn, auto boost, skin and background tools.
  https://greasyfork.org/ne/scripts/558413-hoobs-slither-mod-2
- Slither Pro game mods: zoom, skin tools, menu options.
  https://chromewebstore.google.com/detail/slither-pro-game-mods/enmfiochppnjpbfjfadankojkcngpgjm
- Slither.io Excalibur Mod Menu V6: orbit bot, circle restriction, AFK mode,
  chat, neon line, skin builder, nick history, border assist.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
- SlitherNuker and SLITio by szymy: check `w.play_btn` and `window.snake`
  before clicking or changing skin.
  https://greasyfork.org/en/scripts/469095-slithernuker/code
  https://greasyfork.org/en/scripts/18696-slitio-by-szymy/code
- Slither.io Autoplay Bot: food hunting, hunter mode, path prediction.
  https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot
- dermv/slitherify, CRZX1337/slithermind, xzendercage/slitherbot: bot and mod
  feature lists.
  https://github.com/dermv/slitherify
  https://github.com/CRZX1337/slithermind
  https://github.com/xzendercage/slitherbot

## What changed

- **Real Play button and joining state (`080-api.js`, `230-auto-join.js`,
  `220-paint.js`).** `playButton()` uses `window.play_btn` (`elem`,
  `disabled`) first and keeps the DOM fallback. New `gameJoining(win)` reads
  `want_play` and `connecting`. `autoJoinTick` and `autoRestartTick` wait while
  `want_play` is true. The header tag shows `joining` and the `game` pill
  `game joining`.
- **Menu guard (`080-api.js`).** `menuOpen(win)` adds `building_skin` as
  `skin` and `entering_code` as `code`.
- **Champion message and win record (`020-config.js`, `030-utils.js`,
  `040-sound.js`, `070-state.js`, `080-api.js`, `180-panel.js`,
  `210-stats-strip.js`, `220-paint.js`, `230-auto-join.js`).** New
  `normChampionMsg`, `championInput`, `applyChampionMsg`, `emptyChamp`,
  `readChamp` and `writeChamp`. New config `championMsg` and panel row with
  `save message` and `clear message`. New `sl.champ` key and lifetime line
  `champion wins N · best X`. Reset lifetime clears both.
- **Champion cue (`040-sound.js`).** New `champion` tones played on the first
  champion frame.
- **Boost fallback (`140-output.js`).** `setBoost` writes `slither.wmd` when
  `setAcceleration` is missing.
- **Reset row (`180-panel.js`).** `reset defaults` and `reset panel` are half
  width buttons on one row.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note, and all `docs/renders` PNGs regenerated.
- **Tests.** `tests/features661.test.js` (12 checks) and browser e2e block
  10ae; 437 unit tests.
