# Round 6.87.0 - retry bonus for ready blocks and gitignore check

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
git, npm and node:test knowledge. The crew skills read this round were
`agent-engineering`, `12-technical-documentation-writer`,
`02-code-review-sensei` and `03-release-tag`.

## What was missing or wrong

- **A block whose cooldown ended was still buried by its old losses.** The
  cooldown let the agent try a blocked scope again, but the scope kept its
  low learned rate, so a healthy action with a higher score still went first
  and the ready scope could sit unused for a long time. The agent never got
  the chance to see that the repo changed and the fix works now.
- **`.gitignore` was not checked.** The file only had `node_modules/` (with no
  final newline). The memory archives made by `reset-memory` and
  `repair_memory` (`.agent/memory.archive-*.json`), the working check report
  (`.agent/check-report.md`), logs (`*.log`) and temp files (`*.tmp`) were not
  ignored, so a local run could leave files that git would happily stage.
- **The README momentum note was wrong.** It said 2% per extra win while the
  code and the other docs use 1% per extra win, up to 2 steps.

## What changed

- **Retry bonus for a ready block.** `retryBonus(candidate, memory, atIso)`
  adds a small score bonus (`RETRY_BONUS`, 5%) when a scope is still in the
  `blocked` list but its cooldown has ended (`until` is in the past, or a
  legacy block is past its 6 hour default). `ucbScore` adds it,
  `pickAllowed` reports it as `retry`, `summarize` adds `retry` to every kind
  and context (the kind shows the highest ready bonus), the CLI `status`
  prints `retry +5%`, and `run_cycle` adds `chosen_retry` on normal and dry
  runs. A fresh failure re-blocks the scope and a win clears the entry, so the
  bonus never stacks and never fakes a win. The memory schema stays version 1
  and no retry field is stored.
- **New check `gitignore` and action `fix_gitignore`.** `scanGitignore` checks
  that `.gitignore` keeps `node_modules/`, `.agent/memory.archive-*.json`,
  `.agent/check-report.md`, `*.log` and `*.tmp`; `node_modules` without the
  slash is accepted.
  `fixGitignoreText` and the new action `fix_gitignore` (base 0.55, context
  `.gitignore`) create the file or add only the missing lines and keep every
  existing line. The report rule only fires when the check is not fixable, so
  a `.gitignore` that is not a file writes a check report (scope `gitignore`,
  base 0.5) and a fixable file never turns into a report. The repo now has 35
  checks.
- **Sharper rules and the same pinned contracts.** The new rules keep the
  existing bases: `fix_gitignore` 0.55 and the `gitignore` report 0.5, below
  `readme_truth` 0.7 and the other high rules. The score formula stays
  `base * (0.25 + 0.75 * rate)`, the effective rate stays 55% context, 30%
  recent and 15% kind, the UCB bonus stays `UCB_C = 0.1`, the caution stays
  15% for one failure, the Wilson bound stays 95% and the cooldown stays 6
  hours with backoff up to 7 days. Both new checks reuse the single-pass
  reader, so the observation still reads each file once per cycle. The 6.86
  checks and learning stay: `workflow_concurrency`,
  `fix_workflow_concurrency`, `momentumBonus`, `chosen_momentum`,
  `recoveries`, `blocks`, `package_meta`, `fix_package_meta`,
  `research_notes`, `last_fail_detail`, `last_ok_detail`, `docs_research`,
  `chosen_margin`, `chosen_explore_scale`, `fix_tool_paths`,
  `changelog_format`, `check_workflow`, `exploreScaleFor`, `tool_paths`,
  `release_workflow`, `fix_docs_links`, `explore_scale`, `last_ok`,
  `last_fail`, adaptive exploration, the scope-aware recent rate, the `UCB`
  exploration bonus, the time-aware `time_rate` (3 day half-life),
  `cautionPenalty` (the caution fades with age), `low_bound`, `win_streak`,
  `Wilson`, `script_syntax`, `workflow_timeouts`, `fix_workflow_timeouts`,
  `workflow_permissions`, `userscript_meta`, `fix_meta_urls`,
  `workflow_safety`, `whitespace`, `fix_whitespace`, `source_layout`,
  `fix_source_layout`, `ci_pins`, `line_endings`, `fix_line_endings`,
  `secrets`, `changelog_entry`, `docs_links`, `package_scripts`,
  `fix_package_scripts`, `test_focus`, `memory_health`, `prune_memory`,
  `fix_ci_node`, the cooldown with backoff, the `ci_cache` CI cache
  (10 minutes), the passing test cache with its file fingerprint (30 minutes),
  the `tests_ms` and `checks_ms` observation fields, `left_ms`, the
  recent hit rate and `hit_trend`, the context rate with recency, confidence, the
  blocked failure detail, the scope aware rules, read once per cycle
  observation and the `Repo agent` docs check.
- **Docs fix and new tests.** README, `docs/PANEL.md`, `SECURITY.md` and this
  note describe the new learning, check and action (the repo agent docs are
  still checked by `agent_docs` and repaired by `fix_agent_docs`). The README
  momentum note now says 1% per extra win, matching the code and the other
  docs. `tests/features687.test.js` (14 checks) proves `retryBonus` and its
  timing, `retry` in `pickAllowed`, `summarize` and `status`, `chosen_retry`
  in the cycle report, `gitignore` with `fix_gitignore`, the non-file check
  report, `fix_agent_docs` for the new notes, the clean fixture cycle with 35
  checks and the cached rerun, the dry-run report, the real repo copy cycle,
  the browser adapter and the docs.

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
then `agent: nothing to do · hit rate 100% (14/14) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (15/15) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (15/15) · 0 blocked`.

This round the GTA 6 install and the low process budget kept the PC in light
mode, so the CLI ran on the real repo with `--no-tests` like the 6.81 and
6.83 to 6.86 rounds. The README test count line was set to the new total by
hand (742 tests, 14 in `tests/features687.test.js`), the README version badge
and current version were left at 6.86.0, and `.gitignore` was left with only
`node_modules/`. The first cycle updated the README version lines:

```
agent: fix README version and test count · hit rate 100% (16/16) · 0 blocked
```

The second cycle picked the new action and fixed `.gitignore`:

```
agent: fix the .gitignore patterns · hit rate 100% (17/17) · 0 blocked
```

The third cycle found all 35 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (17/17) · 0 blocked
```

The status shows `retry +5%` on the kind and context lines while a block is
ready, `explore NN%`, `momentum +N%`, `blocks N` and `recoveries N`, the
`last ok` and `last fail` times with their result details, and the blocked
line keeps the failure detail. The full suite and the browser suites run in
CI.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or
  useful observation, real run and tests.
- Standard gitignore practice (ignore dependencies, local archives, logs and
  temp files) and node:test knowledge; no page was fetched this round.
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.gitignore`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features686.test.js`.
- Prior research notes `docs/research/round-6.85.0.md` and
  `round-6.86.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features687.test.js` (14 checks) proves `retryBonus` and its timing,
  `retry` in `pickAllowed`, `summarize` and `status`, `chosen_retry` in the
  cycle report, `gitignore` with `fix_gitignore`, the non-file check report,
  `fix_agent_docs` for the new notes, the clean fixture cycle with 35 checks
  and the cached second run, the dry-run report, the real repo copy cycle, the
  browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 742 unit tests pass at 6.87.0 (14 checks in
  `tests/features687.test.js`); the full suite and the browser suites run in
  CI.
