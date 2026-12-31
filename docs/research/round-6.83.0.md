# Round 6.83.0 - scope-aware exploration, tool path fixes, changelog format and CI workflow checks

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
npm, GitHub Actions and node:test knowledge.

## What was missing or wrong

- **Exploration ignored the action scope.** The 6.82 adaptive exploration
  scaled the UCB bonus by the overall hit rate only, so a scope that kept
  failing explored exactly as much as a scope that kept winning when the
  overall rate was near 50%. The scope hit rate was already learned for the
  rate blend and the status lines, but not for the exploration bonus.
- **A wrong tool extension left a dead command.** `tool_paths` reported a
  `node tools/<file>.js` command whose file was renamed to `.mjs` (or the
  other way around), but the agent could only write a check report even when
  the sibling file with the other extension was right there.
- **The changelog headings were not checked.** `changelog_entry` only looked
  at the top entry. A bad date, a duplicate version or an entry out of order
  in an older line would go unnoticed.
- **The CI workflow steps were not checked.** `ci_workflows` only checked that
  `check.yml` and `release.yml` exist, and `release_workflow` only guarded
  `release.yml`. A dropped trigger or test step in `check.yml` would quietly
  weaken every push.

## What changed

- **Scope-aware exploration in the core.** `scopeHitRate(kind, context,
  memory)` returns the context hit rate when that scope has tries, then the
  kind hit rate, then the overall hit rate (or null with no tries).
  `exploreScaleFor(kind, context, memory)` turns it into the same x1.25 at 0%,
  x1.0 at 50% and x0.75 at 100% scale, clamped to 0.75..1.25, with no tries
  at x1. `ucbBonus` multiplies the bonus by the scope scale, `pickAllowed`
  reports the picked scope's `explore_scale`, and `summarize` adds
  `explore_scale` to every kind and context while the top level keeps the
  overall `exploreScale` (the 6.82 `explore_scale`). `UCB_C` stays 0.1, the
  rank score stays `base * (0.25 + 0.75 * rate)`, and an untried scope falls
  back to the overall scale, so a memory at a 50% hit rate keeps the old
  bonus.
- **Sharper `tool_paths` and new action `fix_tool_paths`.** `scanToolPaths`
  now also returns `broken` entries with `{file, line, raw, target, next}`:
  `next` is the same tool path with the other extension (.js or .mjs) when
  that file exists, otherwise an empty string. The new rule `fix_tool_paths`
  (base 0.6) fires when `tool_paths` fails and some broken link has a `next`;
  the action recomputes the scan and rewrites the path in the README, the
  workflows or `package.json` (the script command) for each file. A missing
  tool with no sibling still writes a check report (scope `tool_paths`, base
  0.5), so the agent never guesses a tool file.
- **New check `changelog_format`.** `scanChangelogFormat` reads CHANGELOG.md
  and checks every `## ` heading: it must be `## X.Y.Z` or
  `## X.Y.Z - YYYY-MM-DD`, a date when given must be a real calendar day,
  versions must be unique and go from newest to oldest. The oldest legacy
  `## 6.0.0` entry without a date stays valid. A failure writes a check
  report (scope `changelog_format`, base 0.5).
- **New check `check_workflow`.** `scanCheckWorkflow` requires
  `.github/workflows/check.yml` to keep the push and pull request triggers,
  `npm run build`, `npm run check`, `git diff --exit-code`,
  `npm run test:e2e` and `npm run test:domains`. A failure writes a check
  report (scope `check_workflow`, base 0.5). The repo now has 30 checks.
- **Sharper rules and faster observation.** The new rules keep the existing
  bases: `fix_tool_paths` 0.6, the `changelog_format` and `check_workflow`
  reports 0.5, below `readme_truth` 0.7 and the other high rules. All new
  scans reuse the single-pass reader and the repo file list, so every text
  file is still read once per cycle. The 6.82 checks and learning stay:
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
  cache (10 minutes), the passing test cache with its file fingerprint (30
  minutes), the `tests_ms` and `checks_ms` observation fields, `left_ms`, the
  recent hit rate and `hit_trend`, the context rate with recency, confidence
  and the `Repo agent` docs check.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new rules (the repo agent docs are still checked by
  `agent_docs` and repaired by `fix_agent_docs`). `tests/features683.test.js`
  (14 checks) proves the scope-aware exploration scale, `fix_tool_paths` for
  a README command and a package.json script, the workflow tool report,
  `changelog_format`, `check_workflow`, the clean fixture cycle with 30
  checks and the cached rerun, the status explore lines, the real repo copy
  cycle and the browser adapter. Memory schema stays version 1, so 6.82
  memory files still load.

## Real run

The repo agent is the same CLI: `node tools/agent-cli.mjs run`. The earlier
run lines stay in the record: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (11/11) · 0 blocked`.

This round Roblox was running on the PC (game load rule: light work only), so
the CLI ran on the real repo with `--no-tests` like the 6.81 round. The README
test count line was set to the new total by hand (686 tests, 14 in
`tests/features683.test.js`) and the README version badge and current version
were left at 6.82.0 for the agent to fix. The first cycle updated them:

```
agent: fix README version and test count · hit rate 100% (12/12) · 0 blocked
```

The next cycle found all 30 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (12/12) · 0 blocked
```

The status shows the overall `explore: NN% bonus scale` line and `explore NN%`
on every kind and context line, plus the `last ok` and `last fail` times. The
full suite and the browser suites run in CI.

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
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features682.test.js`.
- Prior research notes `docs/research/round-6.81.0.md` and
  `round-6.82.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features683.test.js` (14 checks) proves the scope hit rate and its
  kind and overall fallbacks, the scope-scaled `ucbBonus`, `pickAllowed` and
  `summarize` values, `fix_tool_paths` on the README and on a package.json
  script, the workflow tool report, `changelog_format` with a bad date and a
  duplicate or out of order entry, `check_workflow`, the clean fixture cycle
  with 30 checks and the cached second run, the status explore lines, the
  real repo copy cycle, the browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 686 unit tests pass at 6.83.0 (14 checks in
  `tests/features683.test.js`); the full suite and the browser suites run in
  CI.
