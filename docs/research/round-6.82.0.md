# Round 6.82.0 - adaptive exploration, last ok and last fail times, tool paths and release workflow

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
npm, GitHub Actions and node:test knowledge.

## What was missing or wrong

- **Exploration did not adapt to the hit rate.** The UCB exploration bonus in
  `ucbBonus` always used the same weight, so a fresh memory with many misses
  explored as little as a steady memory with many wins, and a steady memory
  with a high hit rate still paid the full bonus for uncertain actions.
- **Status could not tell when an action last won or failed.** The summary
  showed rates, a recent rate, a time-aware `time_rate` and a `win_streak`,
  but no timestamp for the newest ok or failed outcome of a kind or a scope.
  A stale success and a fresh success looked the same.
- **Tool commands in the docs and workflows were not checked.** README,
  `.github/workflows/*.yml` and the npm scripts call `node tools/<file>.m?js`.
  A renamed or removed tool file would leave a dead command in the docs or in
  CI with no warning.
- **The release workflow steps were not checked.** `.github/workflows/release.yml`
  must keep the `v*` tag trigger, the build, the tests, the version check
  against `package.json`, the checksum check and the upload of the three
  assets. A dropped step or asset would break a release with no warning.
- **A moved doc file left a broken link with only a report.** The `docs_links`
  check found the broken link, but the agent only wrote a check report even
  when exactly one file in the repo had that file name and the new relative
  path was clear.

## What changed

- **Adaptive exploration in the core.** `EXPLORE_SPREAD = 0.5` and
  `exploreScale(memory)` scale the UCB bonus by the overall hit rate:
  x1.25 at a 0% hit rate (more exploration after misses), x1.0 at 50%,
  x0.75 at 100% (more exploitation after wins) and x1 with no tries, clamped
  to 0.75..1.25. `ucbBonus` multiplies the bonus by that scale, `UCB_C`
  stays 0.1 and the rank score stays `base * (0.25 + 0.75 * rate)`. A memory
  with a 50% hit rate gives the same bonus as before. `pickAllowed` adds
  `explore_scale` to its result and `summarize` adds it to the summary.
- **`last_ok` and `last_fail` in the summary and status.**
  `lastOutcomeTimes(history, kind, context)` returns the newest ok time and
  the newest failed time for a kind or a context (empty string when there is
  none). `summarize` adds `last_ok` and `last_fail` to every kind and context
  entry. The CLI prints `, last ok YYYY-MM-DD HH:MM` and
  `, last fail YYYY-MM-DD HH:MM` on those lines and an
  `explore: NN% bonus scale` line.
- **New check `tool_paths`.** `scanToolPaths(rootDir, reader, pkg)` reads the
  README, `.github/workflows/*.yml` and the `package.json` scripts, finds
  every `node tools/<file>.m?js` command and requires that file to exist. The
  check exposes `refs` and `hits`. A failure writes a check report
  (`write_check_report`, scope `tool_paths`, base 0.5).
- **New check `release_workflow`.** `scanReleaseWorkflow(rootDir, reader)`
  requires `.github/workflows/release.yml` to keep the `tags: ['v*']`
  trigger, `npm run build`, `npm run check`, `GITHUB_REF_NAME` with
  `package.json`, `sha256sum -c SHA256SUMS.txt`, `gh release upload` and the
  three assets `slither-wraith.user.js`, `slither-wraith.meta.js` and
  `SHA256SUMS.txt`. A failure writes a check report (scope
  `release_workflow`, base 0.5).
- **Sharper `docs_links` and new action `fix_docs_links`.** `scanDocLinks`
  now also returns `broken` entries with the file, line, raw link, target and
  `next`: the relative path to the one file in the repo with that file name
  (anchor kept), or an empty string when zero or more than one file matches.
  The new rule `fix_docs_links` (base 0.6) fires when `docs_links` fails and
  some broken link has a unique match; the action recomputes the scan and
  rewrites `](raw)` to `](next)` in each doc file. A link with no unique
  match still writes a check report (scope `docs_links`, base 0.55), so the
  agent never guesses a link target. The repo now has 28 checks.
- **Sharper rules and faster observation.** The new rules keep the existing
  bases: `fix_docs_links` 0.6, the `tool_paths` and `release_workflow`
  reports 0.5, below the existing `readme_truth` 0.7. All new scans reuse the
  single-pass reader and the repo file list (`repoFiles` skips `.git`,
  `node_modules` and `.agent`), so every text file is still read once per
  cycle. The 6.81 checks and learning stay: the scope-aware recent rate, the
  `UCB` exploration bonus, the time-aware `time_rate` (3 day half-life),
  `cautionPenalty` (the caution fades with age), `low_bound`, `win_streak`,
  `Wilson`, the `script_syntax`, `workflow_timeouts`, `fix_workflow_timeouts`,
  `workflow_permissions`, `userscript_meta`, `fix_meta_urls`,
  `workflow_safety`, `whitespace`, `fix_whitespace`, `source_layout`,
  `fix_source_layout`, `ci_pins`, `line_endings`, `fix_line_endings`,
  `secrets`, `changelog_entry`, `docs_links`, `package_scripts`,
  `fix_package_scripts`, `test_focus`, `memory_health`, `prune_memory`,
  `fix_ci_node`, the cooldown with backoff, the `ci_cache` CI cache (10
  minutes), the passing test cache with its file fingerprint (30 minutes),
  the `tests_ms` and `checks_ms` observation fields, `left_ms`, the recent hit rate
  and `hit_trend`, the context rate with recency, confidence and the
  `Repo agent` docs check.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new rules (the repo agent docs are still checked by
  `agent_docs` and repaired by `fix_agent_docs`). `tests/features682.test.js`
  (12 checks) proves the adaptive exploration scale, `last_ok`, `last_fail`
  and `explore_scale` in summarize and status, `tool_paths`, `release_workflow`,
  `docs_links` with `fix_docs_links` and the report fallback, the clean
  fixture cycle with 28 checks and the cached rerun, the real repo copy cycle
  and the browser adapter. Memory schema stays version 1, so 6.81 memory
  files still load.

## Real run

The repo agent is the same CLI: `node tools/agent-cli.mjs run`. The earlier
run lines stay in the record: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`.

This round the CLI ran on the real repo with the full test suite after the
version bump and the docs update. The README version badge and current
version were updated with the docs and the test count line was left at the
old 660. The old test cache fingerprint no longer matched, so the first cycle
ran the whole suite (672 tests passed) and fixed the README test count:

```
agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked
```

The next cycle found all 28 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (11/11) · 0 blocked
```

The status shows `explore: 75% bonus scale` (100% hit rate), the
`last ok` time on the kinds and contexts, and the test cache and the
`ci_cache` CI cache stay in `.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- Standard UCB exploration (bonus scales with the square root of the log of
  the total tries over the tries of the arm), GitHub Actions release workflow
  steps and the npm `scripts` lookup (knowledge, not fetched this round).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features681.test.js`.
- Prior research notes `docs/research/round-6.80.0.md` and
  `round-6.81.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features682.test.js` (12 checks) proves the adaptive exploration
  scale and its clamps, `last_ok`/`last_fail`/`explore_scale` in
  `summarize`, `tool_paths` (README and package.json script, missing file),
  `release_workflow`, `docs_links` with `fix_docs_links` (moved render and a
  link to a moved doc) and the report fallback, the clean fixture cycle with
  28 checks and the cached second run, the real repo copy cycle with a stale
  README badge, the status lines, the browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 672 unit tests pass at 6.82.0 (12 checks in
  `tests/features682.test.js`); the full suite and the browser suites run in
  CI.
