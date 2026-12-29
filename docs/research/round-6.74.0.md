# Round 6.74.0 - break timer pause, champion box while off, accent sparkline, reset fixes, budget flush and days CSV

Date: 2026-12-29. Scope: make the human model break really pause the loop,
keep the victory box alone while the bot is off, make the sparkline and the
theme picker accent swatch follow the accent, re-arm the goal and clear the
filter on reset defaults, flush the play budget on hide and unload, and export
the saved daily totals as CSV. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks.

The live slither.io page and game script were not re-fetched this round; the
sources below are the ones checked in rounds 6.72.0 and 6.73.0. No page hook
or game value changed in this round, so the older checks still cover the
hooks the new code reads (`window.victory`, `window.save_btn`, `window.sos`,
the local `sl.*` keys and the script's own CSS variables).

## What was missing or wrong

- **The break timer did not pause the loop.** The `break timer` row stopped
  the human model for a random break after a session, but auto join, auto
  restart and auto reconnect kept running in the same tick, so the bot could
  press Play Again while the human model was resting. New `onBreak()` helper
  (`CFG.breaks` on and `S.breakUntil` still in the future) now gates
  `reconnectTick`, `autoJoinTick` and `autoRestartTick` in `tick()`.
  Starting a break also clears `S.joinAt`, `S.restartAt`, `S.backoffMs` and
  `S.reconnectAt` so no old timer fires after the break. The loop line reads
  `fullauto: break 42 s · loop 3` (or `loop 3 · break`, `data-code="break"`),
  the tab title says `break` and the diagnostics game pill reads
  `game menu · break 42s`.
- **A win with the bot off overwrote the victory box.** `championTick` filled
  or cleared `#victory` / `window.victory` on the first frame of the champion
  screen even with the bot stopped, so a message typed by hand was lost. The
  fill now runs only while `CFG.enabled` is on; the win is still counted in
  `sl.champ`, the champion cue still plays and `shot on champion` still saves.
- **The sparkline and accent swatch ignored the accent.** `drawSpark` used a
  fixed green (`#3ddc8f` and `rgba(61,220,143,.10)`), and `drawMinimap` /
  `drawRadar` each had their own `getComputedStyle` block. A new `hudAccent`
  helper reads `--acc` from the HUD with the green fallback, and the
  sparkline line and soft fill use it. `applyTheme` now sets the accent color
  input in the theme picker, so picking a theme updates the swatch right away
  (a custom `accent` still wins).
- **Reset defaults left the goal reached and the filter set.** `reset
  defaults` restored settings but did not re-arm the session goal or clear
  the server filter, so a goal reached earlier stayed done and the server box
  kept hiding rows. It now calls `resetGoalState()` (clears `S.goalHit` and
  `S.goalAlert`, starts a kills goal from the current session kills), clears
  `S.srvFilter` and the filter box and refreshes the full server list. Today's
  `sl.sess` play time and cap stay, as round 6.67 pinned.
- **The play budget waited for the 15 s flush.** Up to 15 s of played time
  could be lost on a reload or a closed tab. The open play time now flushes to
  `sl.sess` when the tab is hidden, on `beforeunload` and on `pagehide`; a
  sliver under 0.5 s is ignored.
- **No CSV for the daily totals.** The insights card exported JSON and the
  history card exported runs CSV, but the saved daily totals had no export.
  New `daysCsv(daily)` writes `date,runs,best,ms,kills,last`, one row per
  saved day oldest first, and the insights header adds an `export days`
  button that downloads `slither-days-<yyyymmdd>.csv`.
- **Flaky e2e check on the spawn shield pill.** The replica snake is static,
  so the script declares death after 2.5 s and respawns with a fresh 1.8 s
  spawn shield; that respawn could land inside the 400 ms wait of the spawn
  shield check and leave the pill on. The check now keeps the snake alive
  (`S.alive = true`, `S.lastMove = performance.now()`) and uses the same
  `performance.now()` timebase for the shield window.
- **Flaky e2e check on the pace line.** The pace vs best check set
  `S.runStartAt = performance.now() - 10000` once and then painted three
  times; when a paint landed more than about 5 ms later, the interpolated
  best length rounded up and `pace even` / `pace +400` / `pace -600` shifted
  by one. Each of the three paints now resets the run clock first, so the
  elapsed time is exactly the 10 s sample.
- **Flaky e2e check on the rate line.** The score rate check expected
  `rate —` before setting a run, but a slow boot could let the static replica
  snake count as a finished run first. The check now clears `S.runs`,
  `S.lastRun` and `S.lastRunMs` before reading the empty line.

## Sources

- Current slither.io game script and the Greasy Fork slither.io list (checked
  in round 6.72.0, not re-fetched this round).
- NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat,
  SLITHER.IO MOD MENU 143X, Viros XL Slither Toolkit, Slither.io Autoplay,
  Slither.io Instant Respawn and Free Slither.io Cosmetics (same round 6.72.0
  and 6.73.0 source list).
- Local source and docs in this repo: `src/030-utils.js`, `src/150-human.js`,
  `src/180-panel.js`, `src/210-stats-strip.js`, `src/220-paint.js`,
  `src/230-auto-join.js`, `src/240-actions.js`, `src/250-loop.js`,
  `src/260-keys.js`, `src/280-boot.js`, `tools/browser-e2e.js`.

## Tests

- `tests/features674.test.js` (12 checks): the version and hooks, the break
  pausing auto join, auto restart and auto reconnect and clearing their
  timers, the break countdown in the loop line, game pill and tab title, the
  victory box left alone while the bot is off with the win still counted, the
  sparkline accent and green fallback, the accent swatch following the theme,
  reset defaults re-arming the goal and clearing the server filter while
  keeping today's budget, the budget flush on hide, `beforeunload` and
  `pagehide`, `daysCsv` with junk rows, the `export days` button download and
  the docs.
- The browser e2e also checks the ember theme accent swatch, keeps the
  replica snake alive around the spawn shield pill check, resets the run
  clock before each pace check paint and clears the run counters before the
  rate line check.
- 549 unit tests in total. The build wrote the script, the meta and
  SHA256SUMS.txt at 6.74.0.
