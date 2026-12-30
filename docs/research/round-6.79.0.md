# Round 6.79.0 - one-strike caution, Wilson lower bound, win streak and workflow checks

Date: 2026-12-30. Scope: make the slither-wraith repo agent learn better and
check more real repo signals, as asked by Esteban: the agents must work really
well and each round keeps improving them. The agent still has no LLM and is
not a chatbot. It runs OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks.
No live game was played and no real service was called by the tests. The web
search limit was reached before this round, so no page was fetched; the note
uses the local repo sources and the shared crew agent spec.

## What was missing or wrong

- **One failure had no cost until the second one blocked the action.** After a
  single failure the action kept its full score, so the agent could retry it
  right away and turn one failure into a block. There was no "one strike"
  signal between a healthy action and a blocked one.
- **The confidence number ignored how much evidence there is.** `tries /
  (tries + 4)` grows with the try count but does not say how low the true
  success rate can still be. A 2/2 kind and a 20/20 kind showed a similar
  picture.
- **Momentum was invisible.** Status showed the failure streak but not a run
  of wins, so a kind that just started winning looked the same as one that
  wins once in a while.
- **The built script was never parsed.** The `build_fresh` check compared the
  built text with `src/`, and the unit tests load `src/agent.js` and the build
  script, but a syntax error in another `src/` file could reach the bundle
  without a direct check. `npm run check` catches it in CI, not in the agent's
  own observe step.
- **Workflow timeouts and permissions were not checked.** The workflows set
  `timeout-minutes` and a top-level `permissions` block on purpose, but
  nothing stopped an edit from dropping one and leaving a job unbounded or a
  token wider than needed.
- **Observation did not show where the cycle time went.** `last_observation`
  saved `ms` for the whole cycle, so a slow cycle could not be split into the
  check work and the test run.
- **A learned README action could hide a failing test suite.** The 6.78 rule
  gave the tests report base 0.72 and the README truth action base 0.7. On the
  real run the tests check failed (2 of 636 on a loaded machine) while
  `fix_readme_truth` had 6 wins, so the learned rate lifted the README action
  above the untried tests report and the failing suite was not reported first.

## What changed

- **One-strike caution in the core.** New `cautionPenalty(candidate, memory)`
  reads the current failure streak for the kind and scope and returns 0 with
  no streak, `CAUTION_PENALTY` (0.15) when the failure streak is exactly one. `ucbScore` now returns `score * (1 - penalty) + ucbBonus`, so a
  healthy action can pass a one-strike action, and the contract score
  `base * (0.25 + 0.75 * rate)` stays the same. `pickAllowed` returns the
  caution it applied and `run_cycle` adds `chosen_caution` to the report. A
  clear top action still wins, a blocked action stays blocked, and after a
  cooldown expires the blocked action gets its normal score again (the
  cooldown, not the caution, handles a block).
- **Wilson lower bound and win streak in status.** `wilsonLower(wins, losses,
  z)` is the Wilson score 95% lower bound (default `WILSON_Z = 1.96`); no
  tries keeps the 0.5 prior. `winStreak(history, kind, context)` counts
  consecutive wins from the history tail, reset by a loss. `summarize` adds
  `low_bound` and `win_streak` to every kind and context and an overall
  `low_bound`, and the CLI status text prints `low NN%` and `win streak N`.
  Memory schema stays version 1 and no stored fields change.
- **New check `script_syntax`.** `checkScriptSyntax` compiles
  `slither-wraith.user.js` with `new vm.Script(text)` (parse only, the script
  is never run) and reports the first error line. It takes about 30 ms and
  adds no child process. A failure writes a check report (`write_check_report`
  scope `script_syntax`, base 0.78, above the secrets report at 0.76).
- **New checks `workflow_timeouts` and `workflow_permissions`, new action
  `fix_workflow_timeouts`.** `scanWorkflowTimeouts` reads every
  `.github/workflows/*.yml`, walks the jobs under `jobs:` and requires a
  `timeout-minutes` value from 1 to 120. `fixWorkflowTimeoutsText` adds a safe
  `timeout-minutes: 15` as the first key of a job that has none and clamps an
  out-of-range value to 15; it never edits permissions or any other key.
  `scanWorkflowPermissions` requires a top-level `permissions:` line in every
  workflow and reports a missing one through `write_check_report` (scope
  `workflow_permissions`, base 0.55) so the token scope is never guessed.
- **Sharper rules.** New rules score `fix_workflow_timeouts` at 0.55 and the
  `workflow_permissions` report at 0.55. The `secrets` report base is now 0.76
  (was 0.6), so a token-like string is reported before a stale README count.
  The `fix_readme_truth` rule now returns nothing while the tests check fails,
  so a failing suite is reported first even when the README action has a high
  learned rate; the README count is fixed on the next cycle after the tests
  pass. `agent_docs` now requires the new notes in README, `docs/PANEL.md` and
  `SECURITY.md`, and `fix_agent_docs` repairs them from the shared note lists.
- **Faster, more useful observation.** `observe` measures the test run and
  stores `tests.ms`; `last_observation` adds `tests_ms` (schema optional
  field, checked by `validateMemory`) and the CLI status prints
  `(tests N ms)`. A cached test run records `tests_ms` 0. The new checks share
  the existing single-pass reader and the workflow files are read once per
  scan. The caution penalty, Wilson bound and win streak are computed from
  the stored history without new memory fields.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new rules. `tests/features679.test.js` proves the caution
  penalty and pick, the Wilson lower bound and status fields, the win streak,
  `tests_ms` validation, `workflow_timeouts` with `fix_workflow_timeouts`,
  `workflow_permissions` with its report, `script_syntax` with its report,
  status output, the failing tests precedence over a learned README rate, the
  full repo copy cycle and the browser adapter. The 6.78
  checks and learning stay as they were: `UCB` exploration, the time-aware
  `time_rate`, the `source_layout`, `ci_pins` and `line_endings` checks, the
  cooldown with backoff, and the `ci_cache` CI cache.

## Real run

The CLI ran on the real repo after the version bump and the docs update:

```
agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked
```

The action updated the README unit test count to the new total. A later cycle
ran while the machine was busy and 3 of 637 tests failed on process spawn
(the same tests pass alone), so the sharper rule sent the tests report first
even though the README action had 6 wins:

```
agent: write a check report for the tests · hit rate 100% (8/8) · 0 blocked
```

The report went to `.agent/check-report.md` (a runtime file, removed before
the commit) and the README count waited. The next cycle ran all 637 tests
clean with all 20 checks ok, saved the test cache and the last observation
(with `ms` and `tests_ms`) and found nothing to fix:

```
agent: nothing to do · hit rate 100% (8/8) · 0 blocked
```

The test cache and the `ci_cache` CI cache stay in `.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- Wilson score interval for a binomial proportion and the UCB1 exploration
  rule from the standard statistics and multi-armed bandit literature
  (knowledge; the web search limit was reached this round, so no page was
  fetched).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `tests/features677.test.js`, `tests/features678.test.js`.
- Prior research notes `docs/research/round-6.77.0.md` and
  `round-6.78.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features679.test.js` proves the caution penalty and `pickAllowed`
  choice, the Wilson lower bound and status fields, the win streak, `tests_ms`
  in the observation summary and memory validation, `workflow_timeouts` and
  `fix_workflow_timeouts` (missing and out-of-range values), `workflow_permissions`
  and its report, `script_syntax` and its report, status output with `low` and
  `win streak`, the failing tests precedence over a learned README rate, the
  full repo copy cycle with the new checks and the test cache, and the browser
  adapter with the shared core.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 637 unit tests pass at 6.79.0 (13 checks in
  `tests/features679.test.js`).
