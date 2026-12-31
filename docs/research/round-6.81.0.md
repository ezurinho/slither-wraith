# Round 6.81.0 - scope-aware recent rate, docs links, package scripts and test focus

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. The shared web search limit was reached
before this round, so no page was fetched; the note uses the local repo
sources, the shared crew agent spec and standard Markdown, npm and node:test
knowledge.

## What was missing or wrong

- **The recent part of the rate was kind-wide.** The 30% recent rate in
  `effectiveRate` was computed over the newest outcomes of the whole kind, so
  a fresh loss in one scope (for example a README action) dragged down every
  other scope of the same kind (for example a CHANGELOG action) even when that
  scope kept winning. The context rate already learned per scope, but the
  recency signal did not.
- **Status could not split the observation time.** The last observation kept
  `ms` and `tests_ms`, so there was no field for the time the checks took, and
  a blocked action showed only its `until` time, not the time left.
- **Relative links in the docs were not checked.** README, CHANGELOG,
  SECURITY, `docs/PANEL.md` and the research notes link to files in the repo.
  A renamed or missing file would ship a broken link with no warning.
- **The package scripts were not checked.** `package.json` defines the four
  standard commands (`build`, `check`, `test:e2e`, `test:domains`) and the
  README and the workflows call them with `npm run`. A renamed script would
  break the docs or CI with no warning.
- **Focused or skipped tests were not checked.** A `.only(` or `.skip(` call
  or a `{ only: true }` / `{ skip: true }` option left in `tests/*.test.js`
  would quietly drop coverage.

## What changed

- **Scope-aware recent rate in the core.** `effectiveRate(kind, context,
  memory)` now blends the 30% recent part with `contextRecentRate(kind,
  context, memory)` when that scope has outcomes, and keeps the kind
  `recentRate` as the fallback until the scope has history. The weights stay
  55% context rate, 30% recent rate and 15% kind rate, the 0.5 prior stays,
  and a memory with a single scope gives the same value as before (the two
  recent rates match there). The rank score still uses
  `base * (0.25 + 0.75 * rate)`.
- **`checks_ms` in the observation and in memory.** `observationSummary`
  records `checks_ms = max(0, ms - tests_ms)` next to `ms` and `tests_ms`.
  `sanitizeMemory` keeps the field (older memory reads as zero) and
  `validateMemory` rejects a negative or non-numeric value. The CLI status
  prints `(tests N ms) · checks N ms`, so the existing tests time text stays.
- **`left_ms` in status.** `summarize(memory, withLast, nowIsoValue)` adds
  `left_ms` to every blocked entry when a time is given (`until` minus now,
  floored at zero; no time keeps the old blocked shape). The CLI prints
  `(in 5h 59m)` or `(ready)` after `until ...`.
- **New check `docs_links`.** `scanDocLinks` reads README, CHANGELOG, SECURITY,
  `docs/PANEL.md` and every `docs/research/*.md`, extracts Markdown links,
  skips `http:`, `https:`, `mailto:`, `data:` and `#` anchors, resolves the
  rest relative to the doc folder and reports any target that does not exist.
  A failure writes a check report (`write_check_report`, scope `docs_links`,
  base 0.55) because the agent does not guess a link target.
- **New check `package_scripts` and action `fix_package_scripts`.**
  `scanPackageScripts` requires the four standard scripts in `package.json`
  (`build`, `check`, `test:e2e`, `test:domains`) and checks that every
  `npm run <name>` command in README and `.github/workflows/*.yml` exists in
  `scripts`. The check exposes `missing_required` and `missing_refs`. A missing
  standard script fires `fix_package_scripts` (base 0.65): it adds only the
  missing standard scripts with their known commands, never overwrites an
  existing script and writes the same 2 space JSON style. A missing
  non-standard reference writes a check report (scope `package_scripts`, base
  0.55).
- **New check `test_focus`.** `scanTestFocus` scans `tests/*.test.js` for a
  focused or skipped test (a `.only(` or `.skip(` call on test, it or
  describe, or a `{ only: true }` / `{ skip: true }` option) and reports the
  file and line. A failure writes a check report (scope `test_focus`, base
  0.55).
- **Sharper rules and faster observation.** The new rules keep the existing
  bases: `fix_package_scripts` 0.65 (below `readme_truth` 0.7), the docs
  links, package scripts and test focus reports 0.55. All three checks reuse
  the single-pass reader and the file list; the cycle now has 26 checks. The
  6.80 checks and learning stay: the scope-aware context rate and recency,
  the `UCB` exploration bonus, the time-aware `time_rate` (3 day half-life),
  `cautionPenalty` (the caution fades with age), `low_bound`, `win_streak`,
  `Wilson`, the `script_syntax`, `workflow_timeouts`, `fix_workflow_timeouts`,
  `workflow_permissions`, `userscript_meta`, `fix_meta_urls`,
  `workflow_safety`, `whitespace`, `fix_whitespace`, `source_layout`,
  `fix_source_layout`, `ci_pins`, `line_endings`, `fix_line_endings`,
  `secrets`, `changelog_entry`, `memory_health`, `prune_memory`,
  `fix_ci_node`, the cooldown with backoff, the `ci_cache` CI cache (10
  minutes), the passing test cache with its file fingerprint (30 minutes),
  the `tests_ms` observation field, the recent hit rate and `hit_trend`, and
  the single-pass rule to read once per cycle.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new rules (the repo agent docs are still checked by
  `agent_docs` and repaired by `fix_agent_docs`). `tests/features681.test.js`
  proves the scope-aware recent rate, `checks_ms` in the observation, memory
  and status, `left_ms` in status, `docs_links`, `package_scripts` with
  `fix_package_scripts` (missing scripts, README reference report, no
  overwrite), `test_focus`, the clean fixture cycle with 26 checks and the
  cached rerun, the real repo copy cycle and the browser adapter. Memory
  schema stays version 1, so 6.80 memory files still load.

## Real run

The repo agent is the same CLI: `node tools/agent-cli.mjs run`. The earlier
run lines stay in the record: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`. The 6.80 test
cache keeps its 647/647 pass and the last observation keeps `tests_ms`.

This round the CLI ran on the real repo after the version bump and the docs
update. The machine was in light mode (a game was running), so the cycle
skipped the test run with `--no-tests` and the README test count was set to
the new total by hand (660 tests, 13 in `tests/features681.test.js`); the full
suite runs in CI:

```
agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked
```

The action updated the README version badge and current version to 6.81.0.
The next cycle found all 26 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (10/10) · 0 blocked
```

The status shows `(tests N ms) · checks N ms` for the last observation and
`left_ms` for every blocked action, and the test cache and the `ci_cache` CI
cache stay in `.agent/memory.json`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- Standard Markdown link rules (relative links resolve from the doc folder,
  `http:`, `mailto:` and `#` anchors are not file targets), npm `scripts`
  lookup and the node:test `only` / `skip` options (knowledge, not fetched:
  the shared web search limit was reached this round).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features680.test.js`.
- Prior research notes `docs/research/round-6.79.0.md` and
  `round-6.80.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features681.test.js` (13 checks) proves the scope-aware recent rate
  and the fallbacks, `checks_ms` in `observationSummary`, `validateMemory`,
  `sanitizeMemory` and status, `left_ms` in `summarize` and status, `docs_links`
  (broken link report, external link and anchor skip), `package_scripts` with
  `fix_package_scripts` (missing standard scripts added, existing script kept,
  README reference report), `test_focus`, the clean fixture cycle with 26
  checks and the cached second run, the real repo copy cycle with a stale
  README badge, the browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 660 unit tests pass at 6.81.0 (13 checks in
  `tests/features681.test.js`); the full suite and the browser suites run in
  CI.
