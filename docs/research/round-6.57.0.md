# Round 6.57.0 - real length, real kills, tainted servers, game ping, best rank, moving food and custom background

Date: 2026-12-23. Scope: check the live slither.io client and popular scripts
for wrong game hooks and missing useful parts, fix the real bugs, and add the
small features that fit this autopilot. No live game was played and no real
service was called by the tests. The unit suite runs the real script in a stub
DOM with a fake socket, fake canvas and fake storage; the browser suite runs
the replica page in headless Chrome.

## What was missing or wrong

- **The length was wrong.** The game does not show `sct * 10`. It builds two
  tables on connect from the server `mscps` value: `fmlts[i] = (1 - i / mscps) ^ 2.25`
  and `fpsls[i] = fpsls[i - 1] + 1 / fmlts[i - 1]`. The HUD and the game over
  screen show `Math.floor((fpsls[sct + rsc] + fam / fmlts[sct + rsc] - 1) * 15 - 5)`.
  The script used `sct * 10`, so the stats strip, peak, best run, goals,
  history, records, recap, HUD and pace were all lower than the number the
  player sees in the game. At `sct = 100` the real length is about 2,300 while
  `sct * 10` says 1,000.
- **Kills were local only.** The script counted a kill when an enemy head
  vanished on its body. The game already counts kills for every snake in
  `slither.kill_count` (the "k" packet). A kill that happened between samples
  or after the enemy left the nearby list was missed.
- **Tainted servers were offered.** The game marks a server `tainted` when a
  connect to it stalls and skips it when it picks a server. The server picker
  and `best on join` did not skip it, so the lowest ping row could be a server
  the game itself refuses.
- **The ping was a page probe.** The stats strip measured a `favicon.ico`
  round trip to the page origin, not the game server. The game keeps the
  measured ping of each server in `window.sos[].ptm` and the chosen server in
  `window.bso`.
- **No best rank.** The game keeps the best rank of the session in
  `window.best_rank` and the biggest lobby in `window.biggest_slither_count`.
  The rank cell only showed the current rank.
- **Moving food was ignored.** The game keeps moving food orbs in
  `window.preys` (the "y" and "j" packets). They are worth much more than a
  pellet (about 50-100 length against 1-20), but the script only read
  `window.foods`.
- **No custom background color.** The background card had five fixed choices.
  The game paints `window.bgp2`, so any flat `#rrggbb` color works.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, UI scale, unlock-all cosmetics,
  mobile support, controller support and the instant respawn hack. These are
  big features, need more game hooks, or do not fit the small and safe design
  of this script.

## Sources

- slither.io current game script: `setMscps`, `fpsls`, `fmlts`, `slither.sct`,
  `slither.rsc`, `slither.fam`, `slither.kill_count`, `window.preys`,
  `newPrey`, `window.best_rank`, `window.biggest_slither_count`,
  `window.sos[].tainted`, `window.bso.ptm`, `window.bgp2`, `window.grd`,
  `flux_grd`, `real_flux_grd`.
  https://slither.io/s/game1107249518.js
- ClitherProject, *Slither.io Protocol*: `mscps` (maximum snake length in body
  parts, hard-coded 300, typical 411), `sct` in `[2 .. mscps]`, `fpsls` and
  `fmlts` tables, the score formula `Math.floor(15 * (fpsls[snake.sct] + snake.fam / fmlts[snake.sct] - 1) - 5)`,
  `fam` in `[0 .. 1]`, and the prey packets "j" (update prey) and "y"
  (add/remove prey).
  https://github.com/ClitherProject/Slither.io-Protocol/blob/master/Protocol.md
- slither.io Wiki, *Slither* properties: `kill_count`, `accessory`, `sct`,
  `fam`, `rsc`, `rcv`, `sc`, `pts`.
  https://slitherio.fandom.com/wiki/Slither
- slither.io Wiki, *Length*: the score called length is not the true body
  length; the relation is not linear.
  https://slitherio.fandom.com/wiki/Length
- Arqade, *What are the moving glowing balls in slither.io?*: the mobile balls
  are called prey and are worth 50-100 length, while food is worth 1-20.
  https://gaming.stackexchange.com/questions/262290/what-are-the-moving-glowing-balls-in-slither-io
- slitherio-bot docs, *Game variables*: `slither`, `slithers`, `foods`,
  `preys`, `mc`, `playing`, `xm`, `ym`.
  https://slitherio-bot.readthedocs.io/en/stable/game-variables.html
- NTL MOD for Slither.io help page: server by ping, dynamic border, minimap,
  histogram and low graphics.
  https://ntl-slither.com/slither/modhelp.php
- DXXTHLY/SlitherModMenu and SLITHER.IO MOD MENU - DSC.GG/143X: server
  browser, zoom, FPS and ping display, performance modes, keybinds.
  https://github.com/DXXTHLY/SlitherModMenu
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Best Slither.io Mod Menu + Bot by Cat and Hoobs Slither Mod: custom
  background color, server tools, FPS display.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
  https://github.com/iteacher/slither-bot

## What changed

- **Real length (`080-api.js`, `090-perception.js`, `220-paint.js`).** New
  `lengthOf(self, win)` reads `self.sct`, `self.rsc`, `self.fam` and the game
  `window.fpsls` and `window.fmlts` tables and returns the same number the
  game shows. Pages without the tables keep the old `sct * 10` fallback.
  `perceive` stores `S.size` from it, so the stats strip, peak, best run,
  goals, history, records, recap, HUD and pace all use the real length. The
  HUD big number is now labelled `length` instead of `size`.
- **Real kills (`090-perception.js`, `070-state.js`, `250-loop.js`).** When
  `slither.kill_count` is a number, `perceive` compares it with `S.killSeen`
  and calls `recordKill` for each new kill. Local body contact detection is
  only the fallback when the game does not expose `kill_count`. A new run
  resets `S.killSeen`.
- **Tainted servers (`080-api.js`).** `serverList` drops rows with
  `tainted === true`, so the server card and `best on join` never pick a
  server the game itself skips.
- **Game server ping (`080-api.js`, `220-paint.js`).** New `gamePing(win)`
  reads `window.bso.ptm` and falls back to the matching active row in
  `window.sos`. The stats strip shows that ping with the title `Game server
  ping from the server list`; without it the old page probe stays with the
  title `Page probe round trip`.
- **Best rank (`080-api.js`, `220-paint.js`).** `rankInfo` also returns
  `best` (from `window.best_rank`) and `biggest` (from
  `window.biggest_slither_count`). The rank title adds `· best #N` when the
  best rank is better than the current one.
- **Moving food (`080-api.js`, `090-perception.js`, `220-paint.js`,
  `180-panel.js`, `020-config.js`, `040-sound.js`).** `api` exposes
  `window.preys`. `perceive` adds each moving orb to the food grid with a
  higher weight (`4 + sz`) and to the radar list with `prey: true`, and counts
  them in `S.preyFood`. The radar and minimap draw moving food as a larger
  amber dot. A `prey N` diagnostics pill shows while moving food is in range.
  New `moving food` row in the play tab (`movingFood`, default true).
- **Custom background color (`180-panel.js`, `210-stats-strip.js`,
  `160-css.js`).** The background card adds a `custom` row with a color
  input. Any `#rrggbb` color is saved in `CFG.bg`, painted through
  `window.bgp2` and carried by export/import; `game` restores the saved game
  pattern.
- **Tests.** `tests/features657.test.js` (17 checks) and `tools/browser-e2e.js`
  block 10aa. Version bumped to 6.57.0 everywhere; script, meta and
  SHA256SUMS.txt rebuilt; renders refreshed.

## Tests

- `tests/features657.test.js` (17 checks): version pins and helpers,
  `lengthOf` with the game tables and fallback, `perceive` real length and
  peak, stats strip real length, `kill_count` kills and local fallback, run
  reset of the seen kill count, tainted servers, `gamePing`, stats strip game
  ping, `rankInfo` best rank and biggest lobby, rank title best suffix, moving
  food in `api` and `perceive`, moving food off, moving food config and row,
  custom background color input, prey pill, HUD `length` label.
- `tools/browser-e2e.js` block 10aa: real length, real kills, tainted servers,
  game ping, best rank, moving food, custom background.
- `npm run check`: 384 unit tests pass. `npm run test:e2e` and
  `npm run test:domains` pass in headless Chrome.
