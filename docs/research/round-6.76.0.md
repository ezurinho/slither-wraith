# Round 6.76.0 - repo agent learning, new checks and faster observation

Date: 2026-12-29. Scope: make the slither-wraith repo agent learn better and
do more real work each round, as asked by Esteban (20:28Z): the agents must
work really well, keep improving and never sit idle. The agent still has no
LLM and is not a chatbot. It runs OBSERVE -> DECIDE -> ACT -> LEARN on real
repo checks. No live game was played and no real service was called by the
tests. The web search and fetch limit was reached before this round, so no
page or game script was re-fetched; the note uses the local repo sources and
the shared crew agent spec from 2026-12-29.

## What was missing or wrong

- **The rate was blind to scope.** One number per action kind treated a win
  on `README.md` the same as a loss on `SHA256SUMS.txt`. A fix that worked in
  one file could fail in another and the score never noticed.
- **The rate was slow.** With the Laplace prior, a kind with many old wins
  kept a high score after a fresh run of losses. The agent needed a recent
  signal that reacts in a few cycles.
- **A block was forever.** Two failures blocked an action for good. A real
  fix (for example a file that changed later) could never be tried again,
  and the memory kept old blocks with no expiry.
- **The agent could go idle with no record.** When every check passed,
  `run_cycle` chose nothing and wrote nothing. The last observation was lost
  and `status` could not say what the last cycle saw.
- **Observation reran the whole test suite every time.** The CLI ran
  `node --test` on every cycle even when nothing in the tests or source had
  changed since the last pass.
- **No memory upkeep.** A long history (over 150 entries) and expired blocks
  stayed in `.agent/memory.json` with no check and no safe action to clean
  them.
- **CI Node version was not checked.** The workflows use `node-version: 22`,
  but no check compared it with `engines.node` in `package.json`.

## What changed

- **Context-aware rates.** Memory schema stays version 1 and gains an
  optional `contexts` map keyed by `kind::context` with `wins`, `losses`,
  `tries`, `streak` and `last`. `contextRate(kind, context)` uses the Laplace
  rate for that scope and falls back to the kind rate when the scope has no
  tries. Old 6.75 memory files still validate and load.
- **Recency-weighted rate.** `recentRate(kind)` walks the newest 20 outcomes
  of that kind in `history` with weight `0.7^age` and returns a Laplace rate
  over those weights, so a fresh loss streak pulls the score down faster and
  a fresh win lifts it again. `effectiveRate(kind, context)` blends 55%
  context rate, 30% recent rate and 15% kind rate. The score stays
  `base * (0.25 + 0.75 * rate)` with the blended rate; a fresh kind still
  scores with the exact 0.5 prior.
- **Failure streak that resets on success.** `stats[kind].streak` and
  `contexts[kind::context].streak` count consecutive failures and reset to 0
  on a win. Old memory without the field derives the streak from the history
  tail.
- **Cooldown before retrying a blocked action.** A block now stores `until`
  (`since + 6 hours` by default; `createAgent({cooldownMs})` and
  `applyOutcome(..., {cooldownMs})` can change it for tests). `isBlocked`
  without a time keeps the old "is it listed?" contract; with a time it
  respects the cooldown. A failed retry raises `failures`, moves `since` and
  starts a new cooldown; a win clears the block. A legacy block without
  `until` uses `since + COOLDOWN_MS`; a block with no real time stays blocked.
- **Exploring a lower-ranked action.** `run_cycle` marks blocked candidates,
  skips them and picks the best allowed one. The report adds `explored`,
  `explored_from` and `skipped_blocked` so an exploration is visible. Equal
  scores and bases prefer the kind with fewer tries.
- **Per-kind confidence in status.** `confidence = tries / (tries + 4)` with
  a `low` (0-1 tries), `medium` (2-4) or `high` (5+) label. `status` now
  shows `rate`, `recent_rate`, `confidence`, `confidence_label`, `streak`,
  the per-context rates, `blocked_active`, the `until` time of each block and
  the last observation. The CLI `status` text prints all of them.
- **Never idle without a record.** An idle (non dry-run) cycle saves a
  compact `last_observation` (`ts`, `version`, `checks_ok`, `checks_failed`,
  `failing`, test counts, error count, `chosen`) in memory without adding a
  history entry or changing stats. An invalid memory file is never
  overwritten by an idle cycle. `--dry-run` still writes nothing.
- **New check `memory_health` and action `prune_memory`.** The check flags
  expired blocks and a history over 150 entries (in both the CLI and the
  browser adapter). `prune_memory` removes expired blocks, keeps active
  blocks and trims history to the newest 100; it is idempotent. The browser
  action writes the cleaned memory back to `localStorage["sl.agent"]`.
- **New check `ci_node` and action `fix_ci_node`.** The check reads every
  `.github/workflows/*.yml` file that uses `actions/setup-node` and compares
  `node-version` with the first number in `engines.node` (22 here). The
  action raises an old version or adds a missing `node-version` line under
  `with:` without touching other workflow steps.
- **Faster observation with a test cache.** The CLI hashes `package.json`,
  `tools/build.js`, `tools/agent-cli.mjs`, `src/*.js` and
  `tests/*.test.js`. A passing run is saved as `test_cache` in memory and
  reused for up to 15 minutes when the fingerprint still matches; the
  observation marks it `tests.cached` and `tests.cached_at`, and the check
  detail says `(cached)`. Any change to those files runs the suite again.
  Failed runs and `--no-tests` runs are never cached.
- **Sharper rules and docs.** `write_check_report` bases are now 0.5 for
  failed tests and 0.45 for the English check. `agent_docs` requires the
  status and reset-memory commands, the cooldown and confidence notes, the
  PANEL `memory_health` and `prune_memory` entries and the SECURITY CLI note;
  `fix_agent_docs` repairs missing notes in place. README, `docs/PANEL.md`,
  `SECURITY.md` and `CHANGELOG.md` are updated in simple English.

## Real run

The CLI ran on the real repo with the new tests in place:

```
agent: fix README version and test count · hit rate 100% (3/3) · 0 blocked
```

The action updated the README version badge, the current version line and
the unit test count. A second cycle found nothing to fix:

```
agent: nothing to do · hit rate 100% (3/3) · 0 blocked
```

and kept the last observation in `.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  context-aware rates, recency weighting, failure streak, exploration,
  cooldown, per-kind confidence, faster observation and the idle rule.
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `src/280-boot.js`,
  `src/180-panel.js`, `src/220-paint.js`, `tests/features675.test.js`.
- Prior research notes `docs/research/round-6.74.0.md` and
  `round-6.75.0.md` for the slither.io game hooks and the repo agent contract
  (not re-fetched this round; the web limit was reached).

## Tests

- `tests/features676.test.js` proves context-aware rates and scores,
  recency-weighted rate and its decay formula, the blended effective rate,
  the failure streak reset, the 6-hour cooldown (including a custom cooldown,
  legacy blocks and a retry after expiry), exploration when the top action is
  blocked, the less-tried tie-break, confidence in status, idle observation
  records, the test cache in memory, memory health and prune, the report
  line, old 6.75 memory compatibility and validation of the new fields.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`: the real cycle writes memory with the test cache and reuses it,
  then reruns after a test change; `fix_ci_node` raises Node 18 and adds a
  missing `node-version`; `prune_memory` removes an expired block and trims
  160 history entries to 100; the cooldown holds a blocked action and retries
  it after expiry; `fix_agent_docs` repairs notes in place; `status` prints
  confidence, context rates, cooldown and the last observation; dry-run
  reports the explored action without writing.
- Browser tests boot the built userscript in a stub DOM: `memory_health` is
  in the checks, context rates and confidence show in status, an idle cycle
  keeps `last_observation`, `prune_memory` cleans an expired block and a long
  history in `sl.agent`, and a stale update win is learned in its own
  context.
- The build check and 599 unit tests pass at 6.76.0.
