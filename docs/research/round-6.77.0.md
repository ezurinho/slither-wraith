# Round 6.77.0 - faster repo agent learning, new checks and a CI cache

Date: 2026-12-29. Scope: make the slither-wraith repo agent learn faster and
do more real work, as asked by Esteban. The agent still has no LLM and is not
a chatbot. It runs OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks. No
live game was played and no real service was called by the tests. The web
search and fetch limit was reached before this round, so no page or game
script was re-fetched; the note uses the local repo sources and the shared
crew agent spec from 2026-12-29.

## What was missing or wrong

- **The recency rate was still slow.** Decay 0.7 over 20 outcomes meant a
  fresh run of losses took many cycles to move the score. The agent needed a
  shorter memory for the recent signal.
- **A blocked action came back on a fixed 6 hour timer.** An action that kept
  failing got the same retry wait every time, so a broken action could burn a
  retry every 6 hours forever.
- **Context confidence was hidden.** `status` showed confidence per kind but
  not per scope, so a kind that worked in one file and failed in another
  looked the same.
- **Observation called `gh` on every cycle.** The test run was cached, but the
  CI lookup still started a `gh` process each time, even right after a fresh
  lookup. The cycle time was not saved, so there was no proof of speed.
- **CRLF could slip back in on a Windows tree.** The release workflow fails
  on CRLF in `SHA256SUMS.txt`, but the agent had no check or fix for line
  endings.
- **No secret scan.** Nothing checked that a token-like string never landed in
  repo text before a push.
- **The changelog top entry was not checked.** `release_docs` only asked that
  the version appeared somewhere in `CHANGELOG.md`. An entry added below an
  old one passed, and a missing date was not flagged.
- **Old caches stayed in memory.** A failed test cache or a stale CI cache
  had no health check and no cleanup action.

## What changed

- **Faster recency weighting.** `RECENT_DECAY` is now 0.6 (was 0.7) and
  `RECENT_WINDOW` is 12 (was 20). `recentRate(kind)` and the new
  `contextRecentRate(kind, context)` walk only the newest 12 outcomes with
  `0.6^age` weights and return a Laplace rate over those weights. The blend
  stays 55% context rate, 30% recent rate and 15% kind rate, so a fresh kind
  keeps the exact 0.5 prior and old tests keep their formula.
- **Cooldown backoff.** `cooldownFor(failures, baseMs)` keeps the 6 hour base
  for the first blocks (2 and 3 failures), then doubles for each later failure
  (12, 24, 48, ...) up to 7 days. `applyOutcome` uses it for new blocks and
  failed retries; `blockUntilOf` uses it for legacy blocks without `until`. A
  win still clears the block and resets the streak.
- **Per-context confidence and overall confidence.** `contextConfidence`,
  `contextConfidenceLabel` and `confidenceFromTries` feed `summarize`, so every
  context in `status` has `recent_rate`, `confidence` and `confidence_label`,
  and the summary adds `confidence` and `confidence_label` for all tries. The
  CLI `status` text prints them and the overall line.
- **CI cache.** The CLI keeps the last good CI run in `ci_cache`
  (`{ repo, at, last }`) for 10 minutes (`CI_CACHE_MS`). A fresh cache skips
  the `gh` call; an old cache calls `gh` again; if `gh` fails, the agent falls
  back to the last good cache instead of `unknown`. `ciCacheOf` builds the
  cache from an observation, `sanitizeMemory` and `validateMemory` accept it
  as an optional field, and `status` prints the cached CI state.
- **Longer test cache and cycle timing.** `TEST_CACHE_MS` is 30 minutes. The
  core measures `observe()` with `Date.now()` and saves the cycle time as
  `last_observation.ms`; `run_cycle` also returns `observe_ms`. Old memory
  without `ms` still validates and reads as 0.
- **New check `line_endings` and action `fix_line_endings`.** The check scans
  every repo text file (docs, source, tools, tests, workflows, built files,
  memory) for `\r`. The action rewrites CRLF (or lone CR) files back to LF and
  reports the count and the first names.
- **New check `secrets`.** The check scans the same text files for GitHub,
  OpenAI-style, Stripe, AWS, Slack and private key patterns. It reports only
  `file:line` and never the value; the scanner skips its own pattern block.
  A finding produces a `write_check_report` action in the `secrets` scope.
- **New check `changelog_entry` and action `fix_changelog_entry`.** The check
  requires the first `##` heading in `CHANGELOG.md` to be
  `## <version> - YYYY-MM-DD`. The action moves an existing lower entry for
  the current version to the top with today's date, or adds a short entry
  after the `# Changelog` header when none exists.
- **Memory health and prune.** `memory_health` now also flags a failed test
  cache and a CI cache older than 24 hours; `prune_memory` clears both.
- **Sharper rules and docs.** New rules score `fix_line_endings` at 0.8,
  `fix_changelog_entry` at 0.6 and the secrets report at 0.6. `agent_docs`
  requires the new notes in README, `docs/PANEL.md` and `SECURITY.md`, and
  `fix_agent_docs` repairs them in place. README, `CHANGELOG.md`,
  `docs/PANEL.md` and `SECURITY.md` are updated in simple English.

## Real run

The CLI ran on the real repo with the new tests in place:

```
agent: fix README version and test count · hit rate 100% (4/4) · 0 blocked
```

The action updated the README unit test count. A second cycle found nothing
to fix:

```
agent: nothing to do · hit rate 100% (4/4) · 0 blocked
```

and kept the last observation (with `ms`), the test cache and the CI cache in
`.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  context-aware rates, recency weighting, failure streak, exploration,
  cooldown, per-kind confidence, faster observation and the idle rule.
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `tests/features675.test.js`,
  `tests/features676.test.js`.
- Prior research notes `docs/research/round-6.75.0.md` and
  `round-6.76.0.md` for the repo agent contract (not re-fetched this round;
  the web limit was reached).

## Tests

- `tests/features677.test.js` proves the faster recency decay and window,
  context recent rates and confidence, overall confidence, cooldown backoff
  and its 7 day cap, CI cache save, validation, stale fallback, health and
  prune, observation timing in `ms`, old memory compatibility, the real CLI
  cycle with the new checks and test cache, `line_endings` and
  `fix_line_endings`, `secrets` and its report without the value,
  `changelog_entry` and `fix_changelog_entry` (move and add), status text
  with context confidence and the CI line, and the browser adapter.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 613 unit tests pass at 6.77.0.
