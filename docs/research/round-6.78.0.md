# Round 6.78.0 - UCB exploration, time-aware rates, source layout and CI pins checks

Date: 2026-12-30. Scope: make the slither-wraith repo agent learn better and
do more real work, as asked by Esteban: the agents must work really well and
each round keeps improving them. The agent still has no LLM and is not a
chatbot. It runs OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks. No
live game was played and no real service was called by the tests. The web
search and fetch limit was reached before this round, so no page was fetched;
the note uses the local repo sources and the shared crew agent spec.

## What was missing or wrong

- **A known action always won a close call.** The score only used the learned
  rate, so a kind with many tries and a mediocre rate could beat a close,
  fresh or stale action forever. The agent never explored an uncertain option
  when the top action was allowed.
- **The rate ignored the clock.** The recency rate weighted outcomes by their
  position in history only. A win from a week ago counted as much as a win
  from today, and an action not tried for days looked as known as one tried
  every cycle.
- **The README source layout could go stale.** The README table lists every
  `src/` file, but no check compared that table with the real files. A new
  source file or a removed one could leave the docs wrong.
- **Workflow actions were not checked.** The workflows pin actions to full
  commit SHAs on purpose, but nothing checked that an edit did not slip back
  to a floating tag like `@v4`.
- **Observation read the same files several times.** The `line_endings`
  check, the `secrets` check, the English check, the build plan and the test
  fingerprint each read `src/`, `tests/` and the docs again in one cycle.

## What changed

- **UCB exploration in `run_cycle`.** New core helpers `totalTries`,
  `candidateTries`, `effectiveTries`, `ucbBonus`, `ucbScore` and
  `pickAllowed`. The allowed action with the best UCB score wins:
  `score + 0.1 * base * sqrt(ln(total tries + 2) / (effective tries + 1))`.
  Ties keep the `decide()` order, which already prefers the higher base and
  fewer tries. The cycle report adds `explore_reason` (`blocked` when the top
  action is blocked, `ucb` when a close action wins the exploration bonus) and
  `chosen_ucb`. The contract score `base * (0.25 + 0.75 * rate)` and the
  candidate shape stay the same.
- **Time-aware tries and rate.** `TIME_HALF_LIFE_MS` is 3 days. `effectiveTries`
  decays the tries of a kind or context by wall-clock age, so a stale action
  gets a bigger UCB bonus again. `timeRecentRate(kind, memory, atIso)` and
  `contextTimeRecentRate(kind, context, memory, atIso)` weight the newest 12
  outcomes by `0.5^(age / half-life)` (falling back to the positional decay
  when a timestamp is missing) and return a Laplace rate. `status` adds
  `time_rate` for every kind and context, and the CLI `status` text prints it
  after the existing fields.
- **New check `source_layout` and action `fix_source_layout`.** The check reads
  the README `## Source layout` table and compares it with the real `src/`
  files in build order (`agent.js` before `280-boot.js`). It flags missing and
  stale rows. The action rebuilds the table in order, keeps the existing
  descriptions, derives a description from the first section comment for a new
  file and drops stale rows. It also adds the whole section when the README
  has no Source layout table. `fix_agent_docs` runs the same repair so a
  repaired README is clean.
- **New check `ci_pins`.** It scans `.github/workflows/*.yml` for `uses:` lines
  (skipping local `./` and `docker://` actions) and requires a 40-character
  lowercase hex commit SHA after `@`. A finding lists `file:line: action@ref`
  and the agent writes a check report in the `ci_pins` scope.
- **Faster observation.** `makeReader()` keeps each text file in memory for
  one `observe()` call. The version lines, build files, checksums, docs,
  memory, test fingerprint, line endings, secrets, source layout, CI pins and
  English check share the reader, and the line endings and secrets checks
  share one file list. `build.plan` still reads `src/` once to plan the build.
- **Sharper rules and docs.** New rules score `fix_source_layout` at 0.6 and
  the `ci_pins` report at 0.55. The tests check report base is now 0.72 (was
  0.5), so a failing suite is reported before a stale README test count.
  `agent_docs` now requires the new notes in
  README, `docs/PANEL.md` and `SECURITY.md`, and `fix_agent_docs` repairs them
  from the shared note lists. README, `CHANGELOG.md`, `docs/PANEL.md` and
  `SECURITY.md` are updated in simple English. The failure streak, the
  cooldown with backoff, the confidence score and the test cache stay as they
  were in 6.77. Memory schema stays version 1, so 6.77 memory files still
  load.

## Real run

An early cycle caught two stale version-pin tests in old files (the
`newerVersion` test still used `6.77.1` and the update stage test still
tagged `v6.77.1`), so the agent's `tests` check did its job. After fixing
those two pins the suite passed 624/624. The CLI then ran on the real repo
with the new tests in place:

```
agent: fix README version and test count · hit rate 100% (6/6) · 0 blocked
```

The action updated the README unit test count to 624. The next cycle found
nothing to fix:

```
agent: nothing to do · hit rate 100% (6/6) · 0 blocked
```

It reused the test cache, ran in 93 ms with all 17 checks ok, and kept the
last observation (with `ms`), the test cache and the `ci_cache` CI cache in
`.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning (UCB exploration,
  time-aware recency, per-kind confidence), faster observation, real run and
  tests.
- UCB1 exploration rule and exponential forgetting for non-stationary bandits
  from the standard multi-armed bandit literature (knowledge; the web search
  limit was reached this round, so no page was fetched).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `tests/features675.test.js`, `tests/features676.test.js`,
  `tests/features677.test.js`.
- Prior research notes `docs/research/round-6.76.0.md` and
  `round-6.77.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features678.test.js` proves the UCB bonus and `pickAllowed` choice,
  the clear-gap guard, the time-decayed tries, `timeRecentRate` and
  `contextTimeRecentRate` (old win fades, invalid timestamps fall back,
  status carries `time_rate`), the CLI `status` text with `time`, the
  `source_layout` check and `fix_source_layout` (missing row, stale row,
  missing section and idempotence), the `ci_pins` check and its report,
  the failing tests report outranking a stale README count, the full repo
  copy cycle with the new checks and the test cache, and the browser adapter
  with the shared core.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 624 unit tests pass at 6.78.0 (11 checks in
  `tests/features678.test.js`).
