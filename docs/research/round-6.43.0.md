# Round 6.43.0 - Audit fixes for daily stats, records and exports

Date: 2026-12-22. Scope: fix the three real bugs and the two minor issues
found in the HOME-3 audit of this repository. No live game was played; every
fix is covered by offline unit tests over the real userscript in a stubbed
DOM.

## Verified bugs

1. **`recordDaily` never wrote `last`.** `recordDaily` saved `{runs, best,
   ms}` and `readDaily` rebuilt only those three fields, so `lastDays` always
   read `null`: the fourteen-day strip never got `win`/`loss` classes and
   `lastDaysLine` always printed `avg last —`. Reproduced with a node script
   against the real script: two runs stored `{"runs":2,"best":1234,"ms":160000}`
   with no `last` and `lastDays` returned `last: null`.
2. **Records highlight was mirrored.** `recordsOf` reverses the newest-first
   run log and stores oldest-first indexes; `paintRecords` compared them with
   the newest-first loop index `i`, so with four or more runs the highlight
   landed on the wrong bar and `run N` was numbered backwards. Reproduced with
   four runs where the record is the second oldest.
3. **`runsCsv` and `statsJson` threw on corrupt timestamps.** `new
   Date(1e20).toISOString()` raises `RangeError: Invalid time value`;
   `readRuns` kept any positive `at` without an upper bound. Reproduced with
   `at: 1e20` and `when: 1e20`.
4. **Minor:** `weekRecap` returned a dead `avgLen: runs ? 0 : 0` field, and
   `paint` divided by `CFG.boostDuty` when it was 0 (config import allows 0).

## Fixes

- `recordDaily` sets `r.last` to the newest run length; `readDaily` keeps
  `last` when it is a finite number and leaves it absent on legacy days so
  they stay `null` instead of averaging as zero.
- `paintRecords` maps the newest-first index to the oldest-first index
  (`runs.length - 1 - i`), numbers bars oldest to newest (`run 1` is the
  oldest) and paints the newest ten when the log is longer.
- `readRuns` clamps `at` to `0..Date.now() + 1 day`; `safeIso` leaves an
  out-of-range time empty in CSV; `safeWhenMs` falls back to now in
  `statsJson`/`statsLine`; `dayStamp` falls back to today on an invalid date.
- `weekRecap` drops `avgLen`; `paint` uses `budget = 0` when the boost cap is
  zero.

## Not verified

- No live slither.io game was played and `tools/browser-e2e.js` was not run
  in this round; the fixes are covered by `tests/features643.test.js` (9
  checks) and the full `node --test tests/*.test.js` suite (198 tests).
