# Round 6.73.0 - daily kills goal, live week kills, run kills and server count

Date: 2026-12-29. Scope: close the small gaps left by rounds 6.70 to 6.72
around kills, the daily goals and the server filter, and fix two small state
bugs. No live game was played and no real service was called by the tests.
The unit suite runs the real script in a stub DOM with fake storage and fake
page hooks.

The live slither.io page and game script were not re-fetched this round: the
web fetch limit was reached (500 requests per day, resets at 00:00 UTC on
2026-12-30). The sources below are the ones checked in round 6.72.0. No page
hook or game value changed in this round, so the older check still covers the
hooks the new code reads (`slither.kill_count`, `window.sos`, the local
`sl.*` keys).

## What was missing or wrong

- **No daily kills goal.** The today card had goals for runs, best length and
  play minutes, but kills were only a readout. New `goalDayKills` setting
  (1-50, default 5) and a `daily kills` slider in tuning. The `kills` goal row
  lives in its own small box `.sob-goals-kills` under the three pinned goal
  rows, so the old three-row `.sob-goals` box keeps its shape. It counts the
  saved day kills plus the open run kills (`S.runOpen ? S.kills : 0`), shows
  `3 / 5`, turns `done` at the target, and both boxes carry `data-kills` and
  `data-goal-kills`. The row shows in simple mode.
- **Week kills and the last 14 days waited for death.** Round 6.72 made the
  today kills line live, but the weekly recap kills line and the last 14 days
  bar still read only saved `sl.daily` totals. Both now add the open run
  kills; the week rate also adds the open run time. `recordDaily` still saves
  the run kills once on death, so nothing is counted twice.
- **Run history lost the kills.** `finishRun` saved `{ len, peak, ms, cause,
  at }` with no kill count, so a finished run could not show how many kills
  it had. Saved runs now keep `kills`; old runs read as zero. History rows,
  run timeline bars (`data-kills` and title), records bar titles and the
  diagnostics `last` pill add `· N kills` only when above zero. The CSV keeps
  its five columns so old exports and tests stay valid.
- **Server filter count showed only the listed rows.** With a filter the
  count line read `12 of 25 servers` even when 20 servers matched, because it
  counted the capped list. The count now names every match (`20 of 25
  servers`), the box still lists the top 12, and the title says `Showing the
  top 12 of 20 matches` while matches are hidden. The list signature includes
  the match count, so a new matching server updates the count. The empty box
  clears the title too.
- **HUD length delta stayed stale.** The HUD `+500` / `-100` delta was only
  rewritten when there were four history samples. A new run with an empty
  history kept the old delta on screen. It now clears when there are fewer
  than four samples.
- **Reset runs broke the kills goal.** `reset runs` set `S.killSession` to
  zero but left `S.goalKillBase` at the old session kills, so the kills
  session goal could not be reached again until reset goal. It now clears
  `S.goalKillBase` too.

## Sources

- Current slither.io game script and the Greasy Fork slither.io list (checked
  in round 6.72.0, not re-fetched this round).
- NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat,
  SLITHER.IO MOD MENU 143X, Viros XL Slither Toolkit, Slither.io Autoplay,
  Slither.io Instant Respawn and Free Slither.io Cosmetics (same round 6.72.0
  source list).
- Local source and docs in this repo: `src/020-config.js`,
  `src/030-utils.js`, `src/040-sound.js`, `src/180-panel.js`,
  `src/210-stats-strip.js`, `src/220-paint.js`, `src/250-loop.js`.

## Tests

- `tests/features673.test.js` (8 checks): the version and hooks, the daily
  kills goal row and slider with clamp, import and reset, live week kills and
  last 14 days kills with the open run and no double count, saved run kills in
  history, bars, records and the last pill with the CSV unchanged, the HUD
  delta clear fix, the reset runs kills base fix, the server filter count with
  the 12-row cap, and the docs.
- 537 unit tests in total. The build wrote the script, the meta and
  SHA256SUMS.txt at 6.73.0.
