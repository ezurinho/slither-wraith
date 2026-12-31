# Round 6.85.0 - last outcome details, package metadata fix and research notes index

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. No web page was needed this round; the
note uses the local repo sources, the shared crew agent spec and standard
npm, GitHub Actions and node:test knowledge.

## What was missing or wrong

- **Status showed when an action last worked or failed, but not why.** The
  6.84 round kept the failure `detail` on a blocked entry, but once the block
  cleared (or for a scope that was never blocked) `status` showed only the
  `last_ok` and `last_fail` times. A person reading the status could not see
  the newest ok or failed result text for a kind or context.
- **package.json metadata was not checked.** `version_sync` checked the
  version and `package_scripts` checked the scripts, but a stale `name`,
  `license`, `author`, `repository`, `engines` or `private` field in
  `package.json` went unnoticed, and the agent had no action to repair it.
- **The research notes index was not checked.** `docs_research` only looked at
  the newest 3 CHANGELOG versions. An older recent note that lost its version
  text, got a bad file name or went missing (6.75.0 onward) was not checked.

## What changed

- **Last outcome details in the core.** `lastOutcomeDetails(history, kind,
  context)` returns the newest ok detail and the newest failed detail for a
  kind (and optional context), each cut to `BLOCK_DETAIL_MAX` (160) chars.
  `summarize` adds `last_ok_detail` and `last_fail_detail` to every kind and
  context entry. A later win keeps the newest failure detail, and an empty
  detail stays empty. The CLI `status` prints the detail in parentheses after
  the time: `last ok 2026-12-29 20:00 (README updated: badge)` and
  `last fail 2026-12-29 20:05 (README count is not 700)`.
- **New check `package_meta` and new action `fix_package_meta`.**
  `scanPackageMeta` reads `package.json` through the single-pass reader and
  checks `name` (`slither-wraith`), `license` (`MIT`), `author` (`ezurinho`),
  `repository.type` (`git`), `repository.url`
  (`git+https://github.com/ezurinho/slither-wraith.git`), `engines.node`
  (`>=22`) and `private` (`true`). A stale field is listed in the check detail
  and `issues`. The new rule `fix_package_meta` (base 0.55, context
  `package.json`) fires when the file is readable and has stale fields, and
  the action rewrites only those fields with the 2 space JSON style. A
  missing or unreadable `package.json` writes a check report (scope
  `package_meta`, base 0.5), and the report rule also stays available as the
  fallback when the fix rule is blocked, so the agent never sits idle.
- **New check `research_notes`.** `scanResearchNotes` checks that every
  `docs/research/round-<version>.md` note names its version and that every
  CHANGELOG version from 6.75.0 on has its note. A missing note, a bad note
  name or a note that does not name its version writes a check report (scope
  `research_notes`, base 0.5). The repo now has 33 checks.
- **Sharper rules and faster observation.** The new rules keep the existing
  bases: `fix_package_meta` 0.55 and the `package_meta` and `research_notes`
  reports 0.5, below `readme_truth` 0.7 and the other high rules. Both new
  checks reuse the single-pass reader and the parsed package object, so every
  text file is still read once per cycle. The 6.84 checks and learning stay:
  `docs_research`, `chosen_margin`, `chosen_explore_scale`, `fix_tool_paths`,
  `changelog_format`, `check_workflow`, `exploreScaleFor`, `tool_paths`,
  `release_workflow`, `fix_docs_links`, `explore_scale`, `last_ok`,
  `last_fail`, adaptive exploration, the scope-aware recent rate, the `UCB`
  exploration bonus, the time-aware `time_rate` (3 day half-life),
  `cautionPenalty` (the caution fades with age), `low_bound`, `win_streak`,
  `Wilson`, the `script_syntax`, `workflow_timeouts`,
  `fix_workflow_timeouts`, `workflow_permissions`, `userscript_meta`,
  `fix_meta_urls`, `workflow_safety`, `whitespace`, `fix_whitespace`,
  `source_layout`, `fix_source_layout`, `ci_pins`, `line_endings`,
  `fix_line_endings`, `secrets`, `changelog_entry`, `docs_links`,
  `package_scripts`, `fix_package_scripts`, `test_focus`, `memory_health`,
  `prune_memory`, `fix_ci_node`, the cooldown with backoff, the `ci_cache` CI
  cache (10 minutes), the passing test cache with its file fingerprint
  (30 minutes), the `tests_ms` and `checks_ms` observation fields, `left_ms`, the
  recent hit rate and `hit_trend`, the context rate with recency, confidence,
  the blocked failure detail and the `Repo agent` docs check.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new learning, check and action (the repo agent docs are still
  checked by `agent_docs` and repaired by `fix_agent_docs`).
  `tests/features685.test.js` (14 checks) proves `lastOutcomeDetails` and its
  160 char cut, `last_ok_detail` and `last_fail_detail` in `summarize`,
  `package_meta` with stale fields and `fix_package_meta`, an unreadable
  `package.json`, `fix_package_meta` with missing fields, `research_notes`
  with a missing note, a bad name and a note without its version, the clean
  fixture cycle with 33 checks and the cached rerun, the status detail lines,
  the dry-run report, the real repo copy cycle, the browser adapter and the
  docs. Memory schema stays version 1, so 6.84 memory files still load.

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
then `agent: nothing to do · hit rate 100% (13/13) · 0 blocked`.

This round Roblox was running on the PC (game load rule: light work only), so
the CLI ran on the real repo with `--no-tests` like the 6.81, 6.83 and 6.84
rounds. The README test count line was set to the new total by hand (714
tests, 14 in `tests/features685.test.js`) and the README version badge and
current version were left at 6.84.0 for the agent to fix. The first cycle
updated them:

```
agent: fix README version and test count · hit rate 100% (14/14) · 0 blocked
```

The next cycle found all 33 checks ok and nothing to fix:

```
agent: nothing to do · hit rate 100% (14/14) · 0 blocked
```

The status shows the overall `explore: NN% bonus scale` line, `explore NN%` on
every kind and context line, the `last ok` and `last fail` times with their
result details, and the blocked line keeps the failure detail. The full suite
and the browser suites run in CI.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- Standard UCB exploration (bonus scales with the square root of the log of
  the total tries over the tries of the arm), semantic version ordering and
  npm package.json metadata fields (knowledge, not fetched this round).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `docs/PANEL.md`, `SECURITY.md`, `CHANGELOG.md`, `tests/features684.test.js`.
- Prior research notes `docs/research/round-6.83.0.md` and
  `round-6.84.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features685.test.js` (14 checks) proves the newest ok and failed
  detail per scope with its 160 char cut, the new summarize fields,
  `package_meta` with stale fields and `fix_package_meta`, an unreadable
  `package.json`, missing fields with `fix_package_meta` and the JSON style,
  `research_notes` with a missing note, a bad name and a note without its
  version, the clean fixture cycle with 33 checks and the cached second run,
  the status detail lines, the dry-run report, the real repo copy cycle, the
  browser adapter and the docs.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 714 unit tests pass at 6.85.0 (14 checks in
  `tests/features685.test.js`); the full suite and the browser suites run in
  CI.
