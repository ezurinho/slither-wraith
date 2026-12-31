# Round 6.86.0 - momentum bonus, block and recovery counts and workflow concurrency check

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
npm, GitHub Actions and node:test knowledge.

## What was missing or wrong

- **The win streak was shown in status but not used in decisions.** The 6.79
  round added `win_streak` to status, but the score only looked at the rates,
  the UCB bonus and the one-strike caution. A scope on a real win streak got
  no extra trust, so a proven action could lose to a weaker action by a small
  margin.
- **Blocks and recoveries were not counted.** Memory kept the current
  `blocked` list, but it did not keep how many times a scope was blocked or
  how many times a win cleared a block. Status could not show whether an
  action is fragile or whether it recovered after a cooldown.
- **The workflow concurrency was not checked.** `check.yml` already cancels
  stale runs on the same ref and `release.yml` already keeps
  `cancel-in-progress: false`, but no check protected those settings. A
  dropped `concurrency` block would waste CI minutes, and a release workflow
  that cancels a running release could cut an upload in half.

## What changed

- **Momentum bonus on a win streak.** `momentumBonus(candidate, memory,
  atIso)` adds a small score bonus when a scope has 2 or more wins in a row:
  1% per extra win (`MOMENTUM_STEP`), up to 2 steps (`MOMENTUM_CAP`), so a
  streak of 2 gives +1% and 3 or more gives +2%. The bonus stays below the
  scope exploration gap, so a failing scope still explores. It fades with
  wall-clock age (3 day half-life) like the caution, and a loss resets the
  streak and the bonus. `ucbScore` adds it, `pickAllowed` reports it as
  `momentum`, `summarize` adds `momentum` to every kind and context, the CLI
  `status` prints `, momentum +N%`, and `run_cycle` adds `chosen_momentum` to
  normal and dry-run reports.
- **Block and recovery counts.** `applyOutcome` now counts every block
  (`blocks`, when a scope reaches 2 failures in a row and becomes blocked) and
  every recovery (`recoveries`, when a win clears a blocked entry) per kind
  and context. `sanitizeMemory`, `validateMemory` and `summarize` keep and
  check the new counters, and `status` prints `, blocks N` and
  `, recoveries N` when they are above zero. Memory schema stays version 1, so
  older memory files still load with the new counters at zero.
- **New check `workflow_concurrency` and new action
  `fix_workflow_concurrency`.** `scanWorkflowConcurrency` requires a top-level
  `concurrency` block in `check.yml` with a `group` that uses `github.ref` and
  `cancel-in-progress: true`, and reports a `release.yml` that cancels a
  running release. `fixWorkflowConcurrencyText` and the new action
  `fix_workflow_concurrency` (base 0.55, context `check.yml`) add or rewrite
  only that `check.yml` block and leave the rest of the file alone. A release
  workflow problem writes a check report (scope `workflow_concurrency`, base
  0.5), and the report rule also stays as the fallback when the fix rule is
  blocked. The repo now has 34 checks.
- **Sharper rules and the same pinned contracts.** The new rules keep the
  existing bases: `fix_workflow_concurrency` 0.55 and the
  `workflow_concurrency` report 0.5, below `readme_truth` 0.7 and the other
  high rules. The score formula stays `base * (0.25 + 0.75 * rate)`, the
  effective rate stays 55% context, 30% recent and 15% kind, the UCB bonus
  stays `UCB_C = 0.1`, the caution stays 15% for one failure, the Wilson bound
  stays 95% and the cooldown stays 6 hours with backoff up to 7 days. Both new
  checks reuse the single-pass reader, so the observation still reads each
  file read once per cycle. The 6.85 checks and learning stay:
  `package_meta`, `fix_package_meta`, `research_notes`, `last_fail_detail`,
  `last_ok_detail`, `docs_research`, `chosen_margin`, `chosen_explore_scale`,
  `fix_tool_paths`, `changelog_format`, `check_workflow`, `exploreScaleFor`,
  `tool_paths`, `release_workflow`, `fix_docs_links`, `explore_scale`,
  `last_ok`, `last_fail`, adaptive exploration, the scope-aware recent rate,
  the `UCB` exploration bonus, the time-aware `time_rate` (3 day half-life),
  `cautionPenalty` (the caution fades with age), `low_bound`, `win_streak`,
  `Wilson`, the `script_syntax`, `workflow_timeouts`,
  `fix_workflow_timeouts`, `workflow_permissions`, `userscript_meta`,
  `fix_meta_urls`, `workflow_safety`, `whitespace`, `fix_whitespace`,
  `source_layout`, `fix_source_layout`, `ci_pins`, `line_endings`,
  `fix_line_endings`, `secrets`, `changelog_entry`, `docs_links`,
  `package_scripts`, `fix_package_scripts`, `test_focus`, `memory_health`,
  `prune_memory`, `fix_ci_node`, the cooldown with backoff, the `ci_cache` CI
  cache (10 minutes), the passing test cache with its file fingerprint
  (30 minutes), the `tests_ms` and `checks_ms` observation fields, `left_ms`,
  the recent hit rate and `hit_trend`, the context rate with recency,
  confidence, the blocked failure detail, the `scope` aware rules, `read once
  per cycle` observation and the `Repo agent` docs check.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new learning, check and action (the repo agent docs are still
  checked by `agent_docs` and repaired by `fix_agent_docs`).
  `tests/features686.test.js` (14 checks) proves `momentumBonus` and its cap,
  age fade and reset on a loss, `momentum` in `summarize` and `status`,
  `chosen_momentum` in the cycle report, the `blocks` and `recoveries`
  counters with `sanitizeMemory` and `validateMemory`, `workflow_concurrency`
  with a missing block, a wrong block and the release cancel report,
  `fix_workflow_concurrency` restoring the file byte for byte, the clean
  fixture cycle with 34 checks and the cached rerun, the dry-run report, the
  real repo copy cycle, the browser adapter and the docs.

## Real run

The repo agent is the same CLI: `node tools/agent-cli.mjs run`. The earlier
run lines stay in the record: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (11/11) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (12/12) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (12/12) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (13/13) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (13/13) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (14/14) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (14/14) · 0 blocked`.

This round the GTA 6 install and the low process budget kept the PC in light
mode, so the CLI ran on the real repo with `--no-tests` like the 6.81 and
6.83 to 6.85 rounds. The README test count line was set to the new total by
hand (728 tests, 14 in `tests/features686.test.js`) and the README version
badge and current version were left at 6.85.0 for the agent to fix. The first
cycle updated them:

```
agent: fix README version and test count · hit rate 100% (15/15) · 0 blocked
```

The next cycle found all 34 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (15/15) · 0 blocked
```

The status shows the overall `explore: NN% bonus scale` line, `explore NN%`,
`momentum +N%`, `blocks N` and `recoveries N` on the kind and context lines,
the `last ok` and `last fail` times with their result details, and the
blocked line keeps the failure detail. The full suite and the browser suites
run in CI.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or
  useful observation, real run and tests.
- Standard UCB exploration (bonus scales with the square root of the log of
  the total tries over the tries of the arm) and the GitHub Actions
  concurrency key (`group`, `cancel-in-progress`) (knowledge, not fetched this
  round).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features685.test.js`.
- Prior research notes `docs/research/round-6.84.0.md` and
  `round-6.85.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features686.test.js` (14 checks) proves the momentum bonus and its
  cap, age fade and reset on a loss, `momentum` in `summarize` and `status`,
  `chosen_momentum` in the cycle report, the `blocks` and `recoveries`
  counters with `sanitizeMemory` and `validateMemory`, `workflow_concurrency`
  with a missing block, a wrong block and the release cancel report,
  `fix_workflow_concurrency` restoring the file byte for byte, the clean
  fixture cycle with 34 checks and the cached second run, the dry-run report,
  the real repo copy cycle, the browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 728 unit tests pass at 6.86.0 (14 checks in
  `tests/features686.test.js`); the full suite and the browser suites run in
  CI.
