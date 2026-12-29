# Round 6.72.0 - champion start, live today kills, weekly kills and server refresh

Date: 2026-12-28. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the real problems found in the last
rounds and add the small useful parts that fit this autopilot. No live game
was played and no real service was called by the tests. The unit suite runs
the real script in a stub DOM with fake storage and fake page hooks.

## What was missing or wrong

- **Start after `stop at champion` stopped again.** Pressing Start while the
  champion screen was still open cleared the halt, then the next tick saw
  `stopChampion` on and halted again right away. New `S.champContinue` flag:
  Start sets it when `championInfo(window)` is truthy, so the bot presses Save
  Message and keeps going. Leaving the champion screen or a new champion
  screen clears it, so the next win still stops.
- **Today kills waited for death.** The `today kills` line only read the saved
  `sl.daily` record, so kills from the open run did not show until the run
  ended. The line now adds `S.runOpen ? S.kills : 0`; `recordDaily` still saves
  the run kills once on death, so nothing is counted twice. The seven day bar
  titles add `· N kills` when the day has kills.
- **No weekly kills.** `weekRecap` now sums `kills` for the last seven local
  days and the weekly recap card adds a `week kills N · X/min` line
  (`.sob-week-kills`, `data-kills`, also on `.sob-week`). The one-line recap
  text stays the same. `lastDays` rows keep `kills` and the last 14 days bar
  titles add `· N kills` when above zero.
- **Server refresh did nothing while a forced server was set.** The game
  `loadSos` returns early while `window.forcing` is true, so the `refresh`
  button loaded nothing for a forced server. `requestServerList` now turns
  `window.forcing` off around `loadSos` and puts it back after, even when the
  load throws. The server count and `bestServer` read up to 1000 servers
  instead of 64, so the footer count is not capped.

## Sources

- Current slither.io game script and the Greasy Fork slither.io list.
- NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat,
  SLITHER.IO MOD MENU 143X, Viros XL Slither Toolkit, Slither.io Autoplay,
  Slither.io Instant Respawn and Free Slither.io Cosmetics.

## Tests

- `tests/features672.test.js` (7 checks): the version and hooks, the champion
  start fix, live today kills without double count, weekly kills and the week
  kills line, last 14 days and day bar kills titles, server refresh while
  forced with the full count, and the docs.
- 529 unit tests in total. The build wrote the script, the meta and
  SHA256SUMS.txt at 6.72.0.
