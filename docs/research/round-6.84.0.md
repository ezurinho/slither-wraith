# Round 6.84.0 - blocked failure detail, decision margin and research notes check

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
npm, GitHub Actions and node:test knowledge.

## What was missing or wrong

- **A blocked action forgot why it failed.** `applyOutcome` saved the failure
  streak, the `since` time and the `until` time on a blocked entry, but not the
  failure `detail`. When an action was blocked for hours, `status` showed the
  cooldown but not the reason, so a person reading `blocked:` could not tell
  whether the README count, a missing tool file or a failing test caused it.
- **The cycle report did not show how close the choice was.** The report had
  `chosen_ucb` and `chosen_caution`, but not the gap between the chosen action
  and the runner-up, and not the exploration scale of the chosen scope. A
  close call and a clear winner looked the same in the report.
- **Research notes were not checked.** `release_docs` only checked that the
  current version has its note. Older recent rounds could lose their
  `docs/research/round-<version>.md` note and no check would notice.

## What changed

- **Blocked entries keep the failure detail in the core.** The new constant
  `BLOCK_DETAIL_MAX` is 160. When `applyOutcome` fails a candidate it cuts the
  failure `detail` to 160 chars and stores it on the blocked entry (new or
  updated). `sanitizeMemory` keeps a string detail (cut to 160 chars) and fills
  an empty string when the entry has none, so old memory files still load.
  `validateMemory` rejects a non-string `detail` with
  `blocked entry N has a bad detail` and still accepts an entry without one.
  `summarize` adds `detail` to a blocked entry only when it is not empty. The
  CLI `status` prints ` \u00b7 <detail>` between `since ...` and `until ...` on
  the blocked line.
- **The cycle report adds `chosen_margin` and `chosen_explore_scale`.** After
  `pickAllowed`, `run_cycle` scores every other allowed candidate with
  `ucbScore` and keeps the best as the runner-up. `chosen_margin` is
  `max(0, chosen_ucb - runner_up)` (0 when no action is chosen, and the full
  score when only one action is allowed). `chosen_explore_scale` is
  `exploreScaleFor(chosen.kind, chosen.context, before)` (0 when no action is
  chosen). Both fields appear in the normal and dry-run reports, and every
  existing report field, score formula, `UCB_C`, `cautionPenalty`, Wilson
  `low_bound`, `win_streak`, `explore_scale`, `last_ok`, `last_fail`, the
  cooldown with backoff and the memory schema version 1 stay the same.
- **New check `docs_research`.** `scanDocsResearch` reads CHANGELOG.md and
  takes up to 3 unique `## X.Y.Z` versions from the headings. Each one needs
  `docs/research/round-<version>.md`. A missing note is listed in the check
  detail and writes a check report (scope `docs_research`, base 0.5); the
  check is report-only and never creates placeholder notes. A missing
  CHANGELOG or a CHANGELOG with no version entries also fails the check. The
  repo now has 31 checks.
- **Sharper rules and faster observation.** The new rule keeps the existing
  base style: `write_check_report` for `docs_research` uses base 0.5, below
  `readme_truth` 0.7 and the other high rules. The scan reuses the single-pass
  reader, so every text file is still read once per cycle. The 6.83 checks and
  learning stay: `fix_tool_paths`, `changelog_format`, `check_workflow`,
  `exploreScaleFor`, `tool_paths`, `release_workflow`, `fix_docs_links`,
  `explore_scale`, `last_ok`, `last_fail`, adaptive exploration, the
  scope-aware recent rate, the `UCB` exploration bonus, the time-aware
  `time_rate` (3 day half-life), `cautionPenalty` (the caution fades with
  age), `low_bound`, `win_streak`, `Wilson`, the `script_syntax`,
  `workflow_timeouts`, `fix_workflow_timeouts`, `workflow_permissions`,
  `userscript_meta`, `fix_meta_urls`, `workflow_safety`, `whitespace`,
  `fix_whitespace`, `source_layout`, `fix_source_layout`, `ci_pins`,
  `line_endings`, `fix_line_endings`, `secrets`, `changelog_entry`,
  `docs_links`, `package_scripts`, `fix_package_scripts`, `test_focus`,
  `memory_health`, `prune_memory`, `fix_ci_node`, the cooldown with backoff,
  the `ci_cache` CI cache (10 minutes), the passing test cache with its file
  fingerprint (30 minutes), the `tests_ms` and `checks_ms` observation fields,
  `left_ms`, the recent hit rate and `hit_trend`, the context rate with
  recency, confidence and the `Repo agent` docs check. The CLI status now also
  prints the blocked failure detail, and the cycle report adds the decision
  margin and explore scale.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new learning, report fields and check (the repo agent docs are
  still checked by `agent_docs` and repaired by `fix_agent_docs`).
  `tests/features684.test.js` (14 checks) proves the blocked failure detail,
  the sanitize and validate rules, the 160 char cut, `summarize` with and
  without detail, `chosen_margin` and `chosen_explore_scale` on normal and dry
  runs, `docs_research` with a missing note and with one version, the clean
  fixture cycle with 31 checks and the cached rerun, the status blocked line,
  the dry-run report, the real repo copy cycle, the browser adapter and the
  docs. Memory schema stays version 1, so 6.83 memory files still load.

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
then `agent: nothing to do · hit rate 100% (12/12) · 0 blocked`.

This round Roblox was running on the PC (game load rule: light work only), so
the CLI ran on the real repo with `--no-tests` like the 6.81 and 6.83 rounds.
The README test count line was set to the new total by hand (700 tests, 14 in
`tests/features684.test.js`) and the README version badge and current version
were left at 6.83.0 for the agent to fix. The first cycle updated them:

```
agent: fix README version and test count · hit rate 100% (13/13) · 0 blocked
```

The next cycle found all 31 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (13/13) · 0 blocked
```

The status shows the overall `explore: NN% bonus scale` line and `explore NN%`
on every kind and context line, plus the `last ok` and `last fail` times, and
the blocked line keeps the failure detail when an action is blocked. The full
suite and the browser suites run in CI.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- Standard UCB exploration (bonus scales with the square root of the log of
  the total tries over the tries of the arm), semantic version ordering and
  GitHub Actions workflow triggers (knowledge, not fetched this round).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features683.test.js`.
- Prior research notes `docs/research/round-6.82.0.md` and
  `round-6.83.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features684.test.js` (14 checks) proves the blocked failure detail
  and its update and clear, `sanitizeMemory` and `validateMemory` for the
  detail, the 160 char cut, `summarize` with and without detail,
  `chosen_margin` and `chosen_explore_scale` on normal and dry runs, the
  single-candidate and no-candidate cases, the winning scope scale,
  `docs_research` with a missing note and with one version, the clean fixture
  cycle with 31 checks and the cached second run, the status blocked line, the
  dry-run report, the real repo copy cycle, the browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 700 unit tests pass at 6.84.0 (14 checks in
  `tests/features684.test.js`); the full suite and the browser suites run in
  CI.
