# Changelog

## 6.87.0 - 2026-12-30

- **Retry bonus for a ready block.** `retryBonus(candidate, memory, atIso)` adds a small score bonus (`RETRY_BONUS`, 5%) when a scope is still in the `blocked` list but its cooldown has ended (`until` is in the past, or a legacy block is past its 6 hour default). `ucbScore` adds it, `pickAllowed` reports it as `retry`, `summarize` adds `retry` to every kind and context (the kind shows the highest ready bonus), the CLI `status` prints `retry +5%`, and `run_cycle` adds `chosen_retry` on normal and dry runs. A fresh failure re-blocks the scope and a win clears the entry, so the bonus never stacks and never fakes a win.
- **New check `gitignore` and action `fix_gitignore`.** `scanGitignore` checks that `.gitignore` keeps `node_modules/`, `.agent/memory.archive-*.json`, `.agent/check-report.md`, `*.log` and `*.tmp`. `fixGitignoreText` and the new action `fix_gitignore` (base 0.55, context `.gitignore`) create the file or add only the missing lines and keep every existing line; the report rule only fires when the check is not fixable, so a `.gitignore` that is not a file writes a check report (scope `gitignore`, base 0.5) and a fixable file never turns into a report. The repo now has 35 checks.
- **Sharper rules and the same pinned contracts.** The new rules keep the existing bases: `fix_gitignore` 0.55 and the `gitignore` report 0.5, below `readme_truth` 0.7 and the other high rules. The score formula stays `base * (0.25 + 0.75 * rate)`, the effective rate stays 55% context, 30% recent and 15% kind, the UCB bonus stays `UCB_C = 0.1`, the caution stays 15% for one failure, the Wilson bound stays 95% and the cooldown stays 6 hours with backoff up to 7 days. Memory schema stays version 1, so older memory files still load. The 6.86 checks and learning stay: `workflow_concurrency`, `fix_workflow_concurrency`, `momentumBonus`, `chosen_momentum`, `recoveries`, `blocks`, `package_meta`, `fix_package_meta`, `research_notes`, `last_fail_detail`, `last_ok_detail`, `docs_research`, `chosen_margin` and `chosen_explore_scale`.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.87.0.md` cover the new learning, check and action (the README momentum note now says 1% per extra win, matching the code). `tests/features687.test.js` (14 checks) proves `retryBonus` and its timing, `retry` in `pickAllowed`, `summarize` and `status`, `chosen_retry` in the cycle report, `gitignore` with `fix_gitignore`, the non-file check report, `fix_agent_docs` for the new notes, the clean fixture cycle with 35 checks, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features687.test.js` (14 checks); 742 unit tests. Version bumped to 6.87.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (16/16) · 0 blocked`, then `agent: fix the .gitignore patterns · hit rate 100% (17/17) · 0 blocked`, then `agent: nothing to do · hit rate 100% (17/17) · 0 blocked`.

## 6.86.0 - 2026-12-30

- **Momentum bonus on a win streak.** `momentumBonus(candidate, memory, atIso)` adds a small score bonus when a scope has 2 or more wins in a row: 1% per extra win (`MOMENTUM_STEP`), up to 2 steps (`MOMENTUM_CAP`), and the bonus fades with wall-clock age (3 day half-life) like the caution. A loss resets the streak and the bonus. `ucbScore` adds it, `pickAllowed` reports it, `summarize` adds `momentum` to every kind and context, the CLI `status` prints `momentum +N%`, and the cycle report adds `chosen_momentum` on normal and dry runs.
- **Block and recovery counts.** `applyOutcome` now counts every block (`blocks`, when a scope reaches 2 failures in a row and becomes blocked) and every recovery (`recoveries`, when a win clears a blocked entry) per kind and context. `sanitizeMemory`, `validateMemory` and `summarize` keep and check the new counters, and `status` prints `blocks N` and `recoveries N` when they are above zero. Memory schema stays version 1, so older memory files still load.
- **New check `workflow_concurrency` and action `fix_workflow_concurrency`.** `scanWorkflowConcurrency` requires a top-level `concurrency` block in `check.yml` with a `group` that uses `github.ref` and `cancel-in-progress: true`, and reports a `release.yml` that cancels a running release. The new action `fix_workflow_concurrency` (base 0.55, context `check.yml`) adds or repairs only that `check.yml` block; a release workflow problem writes a check report (scope `workflow_concurrency`, base 0.5). The repo now has 34 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.86.0.md` cover the new learning, check and action. `tests/features686.test.js` (14 checks) proves the momentum bonus, the block and recovery counts, `workflow_concurrency` with `fix_workflow_concurrency`, the release cancel report, the clean fixture cycle with 34 checks, the status lines, the dry-run report, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features686.test.js` (14 checks); 728 unit tests. Version bumped to 6.86.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (15/15) · 0 blocked`, then `agent: nothing to do · hit rate 100% (15/15) · 0 blocked`.

## 6.85.0 - 2026-12-30

- **Last outcome details per scope.** `lastOutcomeDetails(history, kind, context)` returns the newest ok and failed detail for a kind and optional context, each cut to `BLOCK_DETAIL_MAX` (160) chars. `summarize` adds `last_ok_detail` and `last_fail_detail` to every kind and context entry; a later win keeps the newest failure detail and an empty detail stays empty. The CLI `status` prints the detail in parentheses after the `last_ok` and `last_fail` time.
- **New check `package_meta` and action `fix_package_meta`.** `scanPackageMeta` checks the package.json `name`, `license`, `author`, `repository.type`, `repository.url`, `engines.node` and `private` fields. `fix_package_meta` (base 0.55, context `package.json`) rewrites only the stale fields with the 2 space JSON style; an unreadable package.json writes a check report (scope `package_meta`, base 0.5).
- **New check `research_notes`.** `scanResearchNotes` checks that every `docs/research/round-<version>.md` note names its version and that every CHANGELOG version from 6.75.0 on has its note; a missing note, a bad note name or a note that does not name its version writes a check report (scope `research_notes`, base 0.5). The repo now has 33 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.85.0.md` cover the new learning, check and action. `tests/features685.test.js` (14 checks) proves the last outcome details, `package_meta` with `fix_package_meta`, `research_notes`, the clean fixture cycle with 33 checks, the status detail lines, the dry-run report, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features685.test.js` (14 checks); 714 unit tests. Version bumped to 6.85.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (14/14) · 0 blocked`, then `agent: nothing to do · hit rate 100% (14/14) · 0 blocked`.

## 6.84.0 - 2026-12-30

- **Blocked entries keep the failure detail.** `applyOutcome` saves the failure `detail` (cut to `BLOCK_DETAIL_MAX` 160 chars) on the blocked entry when it blocks or updates it, `sanitizeMemory` and `validateMemory` keep and check it, and `summarize` adds `detail` only when the entry has one. The CLI `status` prints ` · <detail>` between `since ...` and `until ...`.
- **Cycle report shows the decision margin and explore scale.** `run_cycle` adds `chosen_margin` (the UCB score gap between the chosen action and the runner-up, 0 when no action is chosen) and `chosen_explore_scale` (the `exploreScaleFor` scale of the chosen action) to the normal and dry-run reports.
- **New check `docs_research`.** `scanDocsResearch` reads the newest 3 unique `## X.Y.Z` versions in CHANGELOG.md and requires `docs/research/round-<version>.md` for each; a missing note writes a check report (scope `docs_research`, base 0.5). The repo now has 31 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.84.0.md` cover the new learning, report fields and check. `tests/features684.test.js` (14 checks) proves the blocked detail, the report fields, `docs_research`, the clean fixture cycle with 31 checks, the status blocked line, the dry-run report, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features684.test.js` (14 checks); 700 unit tests. Version bumped to 6.84.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (13/13) · 0 blocked`, then `agent: nothing to do · hit rate 100% (13/13) · 0 blocked`.

## 6.83.0 - 2026-12-30

- **Scope-aware exploration.** The UCB exploration bonus now follows the action scope hit rate (`exploreScaleFor(kind, context, memory)`): the context hit rate when that scope has tries, then the kind hit rate, then the overall hit rate, with no tries at x1. A 0% hit rate gets x1.25 (more exploration), 50% gets x1.0 and 100% gets x0.75 (more exploitation), clamped to 0.75..1.25. `ucbBonus` uses the scope scale; `pickAllowed` reports the picked scope's `explore_scale`; `summarize` adds `explore_scale` to every kind and context (the top level keeps the overall scale) and the CLI prints `, explore NN%` on the kind and context lines.
- **Sharper `tool_paths` and new action `fix_tool_paths`.** `scanToolPaths` now also returns `broken` entries with the file, line, raw path and `next`: the same tool path with the other extension (.js or .mjs) when that file exists, otherwise an empty string. The new rule `fix_tool_paths` (base 0.6) rewrites the path in the README, the workflows or the package.json scripts when that sibling exists; a missing tool with no sibling still writes a check report (scope `tool_paths`, base 0.5).
- **New check `changelog_format`.** Every `## ` heading in CHANGELOG.md must be `## X.Y.Z` or `## X.Y.Z - YYYY-MM-DD`, a date when given must be a real calendar day, versions must be unique and go from newest to oldest. A failure writes a check report (scope `changelog_format`, base 0.5).
- **New check `check_workflow`.** `.github/workflows/check.yml` must keep the push and pull request triggers, `npm run build`, `npm run check`, `git diff --exit-code`, `npm run test:e2e` and `npm run test:domains`. A failure writes a check report (scope `check_workflow`, base 0.5). The repo now has 30 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.83.0.md` cover the new checks and learning. `tests/features683.test.js` (14 checks) proves the scope-aware exploration scale, `fix_tool_paths` for a README command and a package.json script, the workflow tool report, `changelog_format`, `check_workflow`, the clean fixture cycle with 30 checks, the status explore lines, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features683.test.js` (14 checks); 686 unit tests. Version bumped to 6.83.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (12/12) · 0 blocked`, then `agent: nothing to do · hit rate 100% (12/12) · 0 blocked`.

## 6.82.0 - 2026-12-30

- **Adaptive exploration.** The UCB exploration bonus in `ucbBonus` is now scaled by the overall hit rate (`exploreScale(memory)`, exported with `EXPLORE_SPREAD = 0.5`): x1.25 at a 0% hit rate (more exploration after misses), x1.0 at 50%, x0.75 at 100% (more exploitation after wins) and x1 with no tries, clamped to 0.75..1.25. `pickAllowed` adds `explore_scale` to its result and `summarize` adds it to the summary.
- **Status shows `last_ok` and `last_fail`.** `lastOutcomeTimes(history, kind, context)` finds the newest ok and failed time for a kind and for a context; `summarize` adds `last_ok` and `last_fail` to every kind and context entry. The CLI prints `, last ok YYYY-MM-DD HH:MM` and `, last fail YYYY-MM-DD HH:MM` on those lines and an `explore: NN% bonus scale` line.
- **New check `tool_paths`.** `scanToolPaths` reports every `node tools/<file>.m?js` command in the README, the workflows and the npm scripts that points to a missing file. It only writes a check report (scope `tool_paths`, base 0.5).
- **New check `release_workflow`.** `scanReleaseWorkflow` reports a `release.yml` that lost the `v*` tag trigger, `npm run build`, `npm run check`, the tag version check against `package.json`, `sha256sum -c SHA256SUMS.txt`, `gh release upload` or one of the three release assets. It only writes a check report (scope `release_workflow`, base 0.5).
- **Sharper `docs_links` and new action `fix_docs_links`.** `scanDocLinks` now also returns `broken` entries with the raw link and the relative path (`next`) to the one file in the repo with that file name (anchor kept), or an empty string when zero or more than one file matches. `fix_docs_links` (base 0.6) rewrites `](raw)` to `](next)` in the doc files when a unique match exists; a link with no unique match still writes a check report (scope `docs_links`, base 0.55). The repo now has 28 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.82.0.md` cover the new checks and learning. `tests/features682.test.js` (12 checks) proves the adaptive exploration scale, `last_ok`/`last_fail`/`explore_scale` in summarize and status, `tool_paths`, `release_workflow`, `docs_links` with `fix_docs_links` and the report fallback, the clean fixture cycle with 28 checks, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features682.test.js` (12 checks); 672 unit tests. Version bumped to 6.82.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked`, then `agent: nothing to do · hit rate 100% (11/11) · 0 blocked`.

## 6.81.0 - 2026-12-30

- **Scope-aware recent rate.** The 30% recent part of the learned rate in `effectiveRate` now follows the action's own scope: `contextRecentRate(kind, context, memory)` is blended in when that scope has outcomes, so a fresh win or loss in one scope lifts or lowers that scope without dragging every other scope of the same kind; a scope without history still uses the kind `recentRate`. The 55/30/15 weights, the single-scope blend and the 0.5 prior stay the same.
- **Status shows `checks_ms` and `left_ms`.** `observationSummary` records `checks_ms` (observation time minus `tests_ms`) next to `ms` and `tests_ms`; memory sanitize and validate keep and check it, and the CLI prints `(tests N ms) · checks N ms`. `summarize` adds `left_ms` to every blocked entry when a time is given, and the CLI prints `(in 5h 59m)` or `(ready)` after `until ...`.
- **New check `docs_links`.** Every relative Markdown link in README, CHANGELOG, SECURITY, `docs/PANEL.md` and the research notes must point to a file that exists (external links, mail links, anchors and data links are skipped). A broken link writes a check report (scope `docs_links`, base 0.55).
- **New check `package_scripts` and action `fix_package_scripts`.** `package.json` must define the four standard scripts (`build`, `check`, `test:e2e`, `test:domains`) and every `npm run <name>` command in README and the workflows must exist in `scripts`. `fix_package_scripts` adds only a missing standard script with its known command (base 0.65) and never overwrites an existing one; a missing non-standard reference writes a check report (scope `package_scripts`).
- **New check `test_focus`.** Reports focused or skipped tests in `tests/*.test.js` (`.only(` and `.skip(` calls and `{ only: true }` / `{ skip: true }` options) and writes a check report (scope `test_focus`, base 0.55). The repo now has 26 checks.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.81.0.md` cover the new checks and learning and keep the 6.80.0 notes (`userscript_meta` with `fix_meta_urls`, `workflow_safety`, `whitespace` with `fix_whitespace`, `hit_trend` and the recent hit rate). `tests/features681.test.js` proves the scope-aware recent rate, `checks_ms`, `left_ms`, `docs_links`, `package_scripts`, `fix_package_scripts`, `test_focus`, the clean fixture cycle with 26 checks, the real repo copy cycle, the browser adapter and the docs.
- Tests: `tests/features681.test.js` (13 checks); 660 unit tests. Version bumped to 6.81.0 everywhere; script, meta and SHA256SUMS.txt rebuilt. Real run: `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`, then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`.

## 6.80.0 - 2026-12-30

- **Time-decayed caution.** `cautionPenalty` now fades with wall-clock age (the same 3 day half-life as the rates): the 15% one-strike penalty is full right after a failure and halves every 3 days, so an old one-off failure does not keep a fresh try down forever. `ucbScore`, `pickAllowed` and `chosen_caution` pass the cycle time and use the aged value; a blocked action is still handled by the cooldown, not caution.
- **Status shows the recent hit rate and the trend.** `summarize` adds `recent_hit_rate` over the newest 12 outcomes, the `recent_tries` count and `hit_trend` (`up` when the recent rate is 5 points over the all-time rate, `down` when it is 5 points under, else `flat`). `recentOutcomes(history, window)` is exported, and the CLI prints `recent: NN% hit (last N) · trend up`.
- **New check `userscript_meta` and action `fix_meta_urls`.** The check reads `src/000-header.js` and requires the exact `@updateURL` and `@downloadURL` release files for this repo plus the required keys (`@name`, `@namespace`, `@version`, `@description`, `@author`, `@license`, `@run-at document-idle`, `@grant none`, `@noframes` and the four slither.io and slither.com `@match` lines). `fix_meta_urls` rewrites or adds only the two URL lines; a missing header key writes a check report.
- **New check `workflow_safety`.** It reports a `pull_request_target` trigger or a `github.event` / `github.head_ref` value placed straight inside a `run:` line (inline or block), and writes a check report. A `github.token` env value is not flagged.
- **New check `whitespace` and action `fix_whitespace`.** Text files must have no trailing spaces or tabs and must end with a newline; `fix_whitespace` trims trailing spaces and adds the missing final newline (idempotent, safe).
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.80.0.md` cover the new checks and learning. `tests/features680.test.js` proves the aged caution, `recentOutcomes` and the trend, `userscript_meta` with `fix_meta_urls` and its report, `workflow_safety`, `whitespace` with `fix_whitespace`, status output, the full repo copy cycle with the 23 checks and the browser adapter. Memory schema stays version 1, so 6.79 memory files still load. Real run: `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`, then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`.
- Tests: `tests/features680.test.js` (10 checks); 647 unit tests. Version bumped to 6.80.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.79.0 - 2026-12-30

- **Repo agent adds caution after one failure.** A one-strike action (one failure in a row for the same kind and scope, not blocked yet) loses a small part of its score in `ucbScore`: `cautionPenalty` takes 15% for a streak of exactly one failure, so a healthy action goes first and the failing one is not blocked by a quick retry; a blocked action is handled by the cooldown instead. The cycle report adds `chosen_caution` and `pickAllowed` returns the caution it applied. `UCB` stays the same.
- **Status shows a Wilson lower bound and a win streak.** `wilsonLower(wins, losses)` is the Wilson score 95% lower bound of the success rate (no tries keeps the 0.5 prior), and `winStreak` counts consecutive wins from the history tail. `status` adds `low_bound` and `win_streak` for every kind and context plus an overall `low_bound`, and the CLI prints `low NN%` and `win streak N`.
- **New check `script_syntax`.** It parses the built `slither-wraith.user.js` with `vm.Script` (compile only, never run) and reports a syntax error. A failure writes a check report (`write_check_report` scope `script_syntax`, base 0.78).
- **New checks `workflow_timeouts` and `workflow_permissions`, new action `fix_workflow_timeouts`.** Every workflow job must set `timeout-minutes` (1-120); `fix_workflow_timeouts` adds a safe 15 minute default or clamps an out-of-range value and never touches permissions or other keys. Every workflow must set a top-level `permissions` block; a missing one writes a check report. The secrets report base is now 0.76 so a token-like string is reported before a stale README count.
- **Sharper rules.** While the tests check fails, the README truth action waits, so a failing suite is reported first even when the README action has a high learned rate.
- **Faster, more useful observation.** `last_observation` records `tests_ms` next to `ms`, and the CLI status prints `(tests N ms)`. The new checks share the single-pass reader and add about 30 ms per cycle.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.79.0.md` cover the new checks and learning. `tests/features679.test.js` proves the caution penalty, the Wilson lower bound, the win streak, `tests_ms`, `workflow_timeouts` and `fix_workflow_timeouts`, `workflow_permissions`, `script_syntax`, status output, the failing tests precedence, the full repo copy cycle and the browser adapter. Memory schema stays version 1, so 6.78 memory files still load. Real run: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`, then `agent: write a check report for the tests · hit rate 100% (8/8) · 0 blocked` (a loaded run reported the failing tests first), then `agent: nothing to do · hit rate 100% (8/8) · 0 blocked`.
- Tests: `tests/features679.test.js` (13 checks); 637 unit tests. Version bumped to 6.79.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.78.0 - 2026-12-30

- **Repo agent learns with UCB exploration and time-aware rates.** `run_cycle` now picks the allowed action with the best UCB score: the candidate score plus a small exploration bonus from the tries (`UCB_C = 0.1`, `base * sqrt(ln(total tries + 2) / (tries + 1))`). The tries fade with wall-clock age (3 day half-life), so an action that has not run for a while gets a fresh chance. The new `time_rate` in `status` (per kind and context) weights each outcome by wall-clock age instead of only by position. The cycle report adds `explore_reason` (`blocked` or `ucb`) and `chosen_ucb`.
- **New check `source_layout` and action `fix_source_layout`.** The check keeps the README Source layout table on every `src/` file in build order. The action adds missing rows (using the file section comment when there is no row yet), drops stale rows and keeps the existing descriptions. `fix_agent_docs` also repairs the Source layout table when it is missing.
- **New check `ci_pins`.** It checks that every `uses:` action in `.github/workflows/*.yml` is pinned to a full 40-character commit SHA and reports an unpinned action with file and line. The agent writes a check report for it.
- **Faster observation.** Every text file is read once per cycle (`makeReader`), and the line endings, secrets, English check and test fingerprint reuse that reader and the shared file list. The tests check report base is now 0.72 (was 0.5), so a failing suite is reported before a stale README test count.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.78.0.md` cover the new checks and learning. `tests/features678.test.js` proves the UCB bonus, the time-decayed tries, the time-aware rate, `source_layout` and `fix_source_layout`, `ci_pins` and its report, status output, the full repo copy cycle and the browser adapter. Memory schema stays version 1, so 6.77 memory files still load. Real run: `agent: fix README version and test count · hit rate 100% (6/6) · 0 blocked`.
- Tests: `tests/features678.test.js` (11 checks); 624 unit tests. Version bumped to 6.78.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.77.0 - 2026-12-29

- **Repo agent learns faster.** The recency-weighted rate now uses decay 0.6 over the newest 12 outcomes (was 0.7 over 20), so fresh wins and losses move the score sooner, and the failure streak still resets on a win. A blocked action waits for a cooldown that doubles after repeated failures (6 hours at first, then 12, 24 and so on up to 7 days), and a win clears the block. `status` shows a confidence score and a recent rate for every context, plus an overall confidence score; the CLI prints them and `last_observation` records the cycle time in `ms`.
- **New checks and actions.** `line_endings` checks that every repo text file uses LF, and `fix_line_endings` converts CRLF files back to LF. `secrets` scans repo text for token-like strings and reports only the file and line, never the value. `changelog_entry` checks that the top CHANGELOG entry is the current version with a date, and `fix_changelog_entry` moves or adds that entry. `agent_docs` now also requires the new notes in README, `docs/PANEL.md` and `SECURITY.md`, and `fix_agent_docs` repairs them.
- **Faster, more useful observation.** A fresh CI lookup is saved in `ci_cache` for 10 minutes, so the next cycle skips the `gh` call and falls back to the last good cache when `gh` fails. The passing test cache now lasts 30 minutes. `memory_health` flags an old CI cache and a failed test cache, and `prune_memory` cleans them. `status` prints the cached CI state.
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and `docs/research/round-6.77.0.md` cover the new learning rules and checks. `tests/features677.test.js` proves the faster recency decay and window, context recent rates and confidence, cooldown backoff, CI cache save, reuse, refresh and stale fallback, observation timing, `line_endings` and `fix_line_endings`, `secrets` and its report, `changelog_entry` and `fix_changelog_entry`, status output, the real CLI cycle and the browser adapter. Memory schema stays version 1 with an optional `ci_cache` field, so 6.76 memory files still load. Real run: `agent: fix README version and test count · hit rate 100% (4/4) · 0 blocked`.
- Tests: `tests/features677.test.js` (14 checks); 613 unit tests. Version bumped to 6.77.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.76.0 - 2026-12-29

- **Repo agent learns better.** The shared core (`src/agent.js`) now scores each candidate with a blended rate: 55% context rate (same kind and scope), 30% recency-weighted rate (newest outcomes count more, decay 0.7) and 15% kind rate (Laplace prior). Every kind and every context keeps a failure streak that resets on a win. A blocked action waits for a cooldown (6 hours) before it can be tried again; a failed retry raises the failure count and starts a new cooldown, and a win clears the block. When the top action is blocked, `run_cycle` explores the next allowed action and reports `explored`, `explored_from` and `skipped_blocked`. Equal scores prefer the less-tried kind. `status` shows per-kind `recent_rate`, `confidence` (`tries / (tries + 4)` with a low/medium/high label), `streak` and per-context rates. Idle cycles still save a compact `last_observation` in memory, so the agent never goes idle without a record.
- **New checks and actions.** `memory_health` flags expired blocks and a history over 150 entries; `prune_memory` removes expired blocks (keeping active ones) and trims history to the newest 100. `ci_node` checks that every workflow with `actions/setup-node` uses the Node version from `package.json` engines; `fix_ci_node` raises an old `node-version` or adds the missing line under `with:`. The browser adapter also checks `memory_health` and can run `prune_memory`. `agent_docs` now checks the new CLI commands and notes, and `fix_agent_docs` repairs missing notes in place.
- **Faster, more useful observation.** A passing unit test result is saved in memory with a fingerprint of `package.json`, `tools/build.js`, `tools/agent-cli.mjs`, `src/*.js` and `tests/*.test.js`; the next cycle in the same tree reuses it for up to 15 minutes (`tests.cached`, `tests.cached_at`) instead of running the suite again. Any change to those files runs the tests again. Failed runs are never cached.
- **Docs and tests.** README, `docs/PANEL.md` and `SECURITY.md` describe the new learning rules, checks and actions. `tests/features676.test.js` proves context rates, the recency rate, the streak reset, the cooldown, exploration, the less-tried tie-break, confidence in status, idle observations, the test cache, memory health and prune, `fix_ci_node`, `fix_agent_docs`, status output, dry-run exploration and the browser adapter. Memory schema stays version 1 with optional `contexts`, `last_observation` and `test_cache` fields, so 6.75 memory files still load.
- Tests: `tests/features676.test.js` (26 checks); 599 unit tests. Version bumped to 6.76.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.75.0 - 2026-12-29

- **Repo agent.** The repo gets one autonomous agent with no LLM: `src/agent.js` is the pure core built into the userscript (`window.SlitherWraithAgent`) and `tools/agent-cli.mjs` is the Node CLI using the same core. The loop is OBSERVE (version lines, build freshness, checksums, README truth, agent docs, release docs, English check, memory schema, unit tests, CI workflows), DECIDE (rules score candidates with `base * (0.25 + 0.75 * rate)`), ACT (sync version lines, rebuild the bundle, refresh checksums, fix README version or test count, fix agent docs, repair memory, write a check report) and LEARN (`.agent/memory.json`: stats per kind, blocked list, 200-entry history; two failures of the same kind and scope block the action, a success clears it). CLI: `node tools/agent-cli.mjs run [--dry-run] [--json]`, `status [--json]`, `reset-memory`.
- **Agent line in the panel.** A new `.sob-agent` ledger row sits above the footer, visible in simple and advanced mode on every tab and follows every skin including light and rgb. The browser agent runs one cycle on boot with its own memory in `localStorage["sl.agent"]` (checks: storage, memory, staged update, panel; actions: repair memory, drop stale update) and shows `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.
- **Docs and tests.** README adds the `Repo agent` section, `docs/PANEL.md` maps the agent line and `sl.agent`, `SECURITY.md` lists the agent keys and limits, and `docs/research/round-6.75.0.md` records the round. `tests/features675.test.js` proves the contract: initial rate 0.5, scores use it, wins raise the rate and the score, two failures block a kind and scope, a success clears the block, memory survives a reload, dry-run writes nothing, and a real cycle on a repo copy writes `.agent/memory.json`.
- Tests: `tests/features675.test.js` (24 checks); 573 unit tests. Version bumped to 6.75.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.74.0 - 2026-12-29

- **Break timer pauses the loop.** While the human model is on a break (`onBreak()`: `breaks` on and `S.breakUntil` in the future), auto join, auto restart and auto reconnect wait and schedule nothing. Starting a break clears `S.joinAt`, `S.restartAt`, `S.backoffMs` and `S.reconnectAt`. The loop line reads `fullauto: break 42 s · loop 3` (or `loop 3 · break`, `data-code="break"`), the tab title says `break`, and the diagnostics game pill reads `game menu · break 42s`.
- **Champion box left alone while the bot is off.** On a win with the bot off, `championTick` still counts the win in `sl.champ`, plays the cue and saves `shot on champion`, but it no longer fills or clears the Save Message box. With the bot on the box is filled on first sight as before.
- **Accent sparkline and theme swatch.** The HUD sparkline line and soft fill now read `--acc` from the HUD through `getComputedStyle` (`#3ddc8f` fallback), so it matches the theme or custom accent. Picking a theme now updates the accent color input in the picker; a custom accent still wins.
- **Reset defaults re-arms the goal and clears the filter.** `reset defaults` now calls `resetGoalState()` (clears `S.goalHit` and `S.goalAlert`, starts a kills goal from the current session kills), clears `S.srvFilter` and the filter box, and refreshes the full server list. Today's `sl.sess` play time and cap stay.
- **Budget flush on hide and unload.** The open play time (`S.playedMs`) now flushes into `sl.sess` when the tab is hidden, on `beforeunload` and on `pagehide`; a sliver under 0.5 s is ignored.
- **Export days CSV.** The insights header adds an `export days` button (`daysCsv`) that downloads `slither-days-<yyyymmdd>.csv` with `date,runs,best,ms,kills,last` and one row per saved day, oldest first (`exported` / `no export` in the footer).
- **E2E flake fixes.** The spawn shield pill check in `tools/browser-e2e.js` now keeps the replica snake alive around the check and uses the same `performance.now()` timebase for the shield window, so a respawn can no longer leave the pill on. The pace vs best check resets the run clock before each paint so the elapsed time is exactly the 10 s sample and a slow frame cannot shift the rounded delta, and the score rate line check clears the run counters before reading the empty line so a slow boot cannot count the static replica snake as a finished run.
- Research note `docs/research/round-6.74.0.md` lists the sources. The live page and game script were not re-fetched this round; the note reuses the sources from rounds 6.72.0 and 6.73.0.
- Tests: `tests/features674.test.js` (12 checks); 549 unit tests. Version bumped to 6.74.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.73.0 - 2026-12-29

- **Daily kills goal.** New `daily kills` slider in tuning (`goalDayKills`, 1-50, default 5) and a fourth goal row `kills` in its own box under the three daily goals (`.sob-goals-kills`, `data-goal="kills"`). The bar counts the day kills plus the open run kills (`S.runOpen ? S.kills : 0`), shows `3 / 5` and turns `done` at the target; the goals boxes carry `data-kills` and `data-goal-kills`. The row is visible in simple mode and saved in `sl.ui`.
- **Live week kills and last 14 days kills.** The weekly recap card adds the open run kills and time to the saved week, so the `week kills N · X/min` line moves while a run is open and never double counts after death. The last 14 days bar for today adds the open run kills to `data-kills` and its title.
- **Kills in run history.** Each saved run in `sl.runs` keeps `kills` (`finishRun`); old runs read as zero. History rows add `· N kills`, the run timeline bars add `data-kills` and `· N kills` in the title, the records bars add `· N kills`, and the diagnostics `last` pill adds `· N kills`. The CSV keeps its five columns.
- **Server filter count.** With a filter the count line names every match (`20 of 25 servers`) while the box still lists the top 12, with a title `Showing the top 12 of 20 matches`. A new matching server refreshes the count. The empty box clears the title.
- **Fixes.** The HUD length delta clears when a new run has fewer than four samples instead of keeping the old delta. `reset runs` now clears `S.goalKillBase` too, so the kills session goal can be reached again.
- Research note `docs/research/round-6.73.0.md` lists the sources. The live page and game script were not re-fetched this round (the web fetch limit was reached); the note reuses the sources from round 6.72.0.
- Tests: `tests/features673.test.js` (8 checks); 537 unit tests. Version bumped to 6.73.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.72.0 - 2026-12-28

- **Champion start fix.** Pressing Start after a `stop at champion` halt no longer stops again on the same champion screen. New `S.champContinue` flag: Start sets it when the champion screen is open, so the bot presses Save Message and keeps going; leaving the screen or a new champion screen clears it, so the next win still stops.
- **Live today kills.** The `today kills` line now counts the kills of the open run right away (`S.runOpen ? S.kills : 0`), so kills show before the run ends. `recordDaily` still saves them once on death, so nothing is counted twice. The seven day bar titles add `· N kills` when the day has kills.
- **Weekly kills and day titles.** `weekRecap` adds a `kills` sum for the last seven local days and the weekly recap card adds a `week kills N · X/min` line (`.sob-week-kills`, `data-kills`, also on `.sob-week`). The one-line recap text stays the same. `lastDays` rows keep `kills` and the last 14 days bar titles add `· N kills` when above zero.
- **Server refresh while forced.** The `refresh` button now works while a forced server is set: `requestServerList` turns `window.forcing` off around the game `loadSos` call and puts it back after, even when the load throws. The server count and `bestServer` read up to 1000 servers instead of 64, so the footer count is not capped.
- Research note `docs/research/round-6.72.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat, SLITHER.IO MOD MENU 143X, Viros XL Slither Toolkit, Slither.io Autoplay, Slither.io Instant Respawn, Free Slither.io Cosmetics).
- Tests: `tests/features672.test.js` (7 checks); 529 unit tests. Version bumped to 6.72.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.71.0 - 2026-12-28

- **Death zones row.** New `death zones` row in the play tab (`deathZones`, on by default, visible in simple mode) turns the recent death zone crosses on the minimap on or off. The last death spot still draws its bright cross. The choice is saved in `sl.ui`, carried by export/import and backup, and old configs keep the zones on.
- Research note `docs/research/round-6.71.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat, SLITHER.IO MOD MENU 143X, Slither.io Autoplay) and the change.
- Tests: `tests/features671.test.js` (3 checks); 522 unit tests. Version bumped to 6.71.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.70.0 - 2026-12-23

- **Stop at champion.** New `stop at champion` row in the play tab (`stopChampion`, off by default, visible in simple mode) next to `champion continue`. When you are the new champion and the bot is on, the autopilot stops instead of pressing Save Message: `S.halted` is set, the state tag, loop line and tab title say `champion`, the join timers are cleared and the log reads `champion: stop at champion, autopilot stopped`. The win is still counted and the saved message still fills the box. Start goes again.
- **Daily kills.** `sl.daily` days now keep `kills` (only when a run has kills, so old days keep their shape). The today card adds a `today kills N · X/min` line (`.sob-daykills`, `data-kills`) between the goals and the seven day bars; old days without kills read `today kills 0`.
- **Minimap death marks.** The minimap draws dim red crosses for the recent death zones (up to 8, 5 minutes each) before the bright cross of the last death spot, so you can see where the last few runs ended.
- **Game view filter.** New `filter` setting (`none` default, `bright`, `night`, `warm`) with a `filter none` line (`.sob-skin-now`) and four buttons (`.sob-srv-row`) in the play tab. It sets a CSS filter on the game canvas only (`window.mc` or the first canvas): `brightness(1.15)`, `brightness(0.85) contrast(1.1)` or `sepia(0.25) saturate(1.15)`. Junk falls back to `none`; export/import and backup carry it.
- Research note `docs/research/round-6.70.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat, SLITHER.IO MOD MENU 143X, Rattlesnake, Precise slither, Slither.io Zoom and Zoom Control).
- Tests: `tests/features670.test.js` (9 checks) and `tools/browser-e2e.js` block 10an (stop at champion, daily kills, minimap death zones and game filter); 519 unit tests. Version bumped to 6.70.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.69.0 - 2026-12-23

- **Server filter.** The server card adds a `filter servers` box (`.sob-srv-filter`) with a count line (`.sob-srv-count`). Typing an ip, a port or `#id` searches the full active `window.sos` list, not only the top four, and shows up to 12 matches with `3 of 48 servers`. With no filter the card shows the top four and `48 servers`; no match says `no server matches` and `0 of 48 servers`. The filter stays while the list refreshes and is not saved.
- **Load file.** The config card adds a `load file` button next to `backup` and `restore`. It reads a config or backup JSON file from disk into the box and says `file loaded · press restore` or `file loaded · press import`; a backup file arms the restore button so one more click puts the data back. Junk files say `bad file` and change nothing.
- **Remember tab.** The panel opens on the tab you used last. The choice is saved in `sl.ui` (`tab`, default `play`), carried by export/import and backup, and reset defaults returns to `play`.
- **Tab keys.** In advanced mode with the panel open, `1`, `2`, `3` and `4` switch to `play`, `stats`, `tune` and `config`. A key already bound to an action keeps its action, and typing in a box is never touched. Tab titles show the key.
- **Smooth zoom.** New `smooth zoom` row in tuning (`smoothZoom`, on by default). Zoom changes glide to the new level in about 150 ms instead of jumping, so wheel steps and `z` / `x` feel soft. Turn it off to snap at once.
- **Escape closes the picker first.** When the theme picker is open, Escape closes the picker and leaves the panel open; a second Escape closes the panel.
- Research note `docs/research/round-6.69.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, Best Slither.io Mod Menu + Bot by Cat, SLITHER.IO MOD MENU 143X, Viros XL Slither Toolkit, Hoobs Slither Mod and SlitherPlus).
- Tests: `tests/features669.test.js` (8 checks) and `tools/browser-e2e.js` block 10am (server filter, load file, saved tab, tab keys, smooth zoom and Escape picker); 510 unit tests. Version bumped to 6.69.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.68.0 - 2026-12-23

- **Settings search.** Advanced mode adds a `find a setting` box under the tabs (`.sob-search-row`). Typing filters every tab at once: matching rows and their section headers stay visible and the rest hide, with a count (`3 hits`, `1 hit` or `no hits`). The `×` button or Escape clears it; a tab click, a switch to simple mode, config import and reset defaults clear it too. `/` or Ctrl+K focuses the box while the panel is open in advanced mode.
- **Backup and restore.** The config card adds `backup` and `restore` buttons in a second row (`.sob-cfg-row`). `backup` fills the box and saves `slither-backup.json` with every `sl.*` key: settings, today's budget, runs, lifetime, daily totals, goal history, name, name chips, saved servers, pace, champion wins and the panel position. `restore` arms on the first click (`press again`) and on the second click writes the keys back, then reloads the settings, stats, name box, name chips, saved servers and panel dock. It keeps the run switch as it was. Junk files say `bad backup` and change nothing; a backup pasted into the box and imported says `use restore`.
- **Fix: trackpad wheel zoom.** Small wheel deltas now collect until `WHEEL_STEP` (60) before one zoom step, so a trackpad swipe does not jump the zoom from 1.00x to 1.50x in one flick. A mouse wheel notch (100 or 120) still steps at once, and line-mode wheels count about 33 px per line.
- **Fix: reset defaults and the run switch.** `reset defaults` now keeps the run switch as it was, so resetting settings on a stopped bot no longer starts it. It also cancels a waiting key rebind.
- **Escape closes the panel.** Escape closes the open panel; a waiting rebind still cancels first and form controls keep their own Escape.
- Research note `docs/research/round-6.68.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, SLITHER.IO MOD MENU 143X, Slither.io Autoplay Bot, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod and SlitherPlus).
- Tests: `tests/features668.test.js` (7 checks) and `tools/browser-e2e.js` block 10al (settings search, backup and restore, trackpad wheel step, Escape close and reset defaults run switch); 502 unit tests. Version bumped to 6.68.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.67.0 - 2026-12-23

- **Join wait slider.** New `join wait` slider in the loop section (`joinMaxMs`, 1.5-10 s, step 0.1, default 3.8 s). It sets the longest wait before auto join presses Play on the menu; the short wait is about a third of the long one (`joinMinMs`).
- **Wake wait slider.** New `wake wait` slider in tuning (`human.respawnMax`, 0.4-1.8 s, step 0.1, default 1.8 s). It sets the longest wait after spawn before the bot starts to move; the short wait is about a fifth of the long one (`human.respawnMin`), never under 100 ms.
- **Radar range slider.** New `radar range` slider in tuning (`senseRadius`, 400-1800 px, step 100, default 1000 px). It sets the radar span and the food sense range: bigger sees more, smaller sees closer.
- **Daily budget slider.** New `daily budget` slider in tuning (`sl.sess` cap, 0-240 min, step 1, default `auto`). `auto` lets the human model pick a random limit between 55 and 140 minutes; any other value is today's play limit in minutes and the bot stops when it runs out. The stats tab budget line and the HUD session line follow it right away.
- **Config download.** The config card adds a `download` button that saves the current settings as `slither-config.json`, next to `export` and `import`. It says `config saved` or `no download`.
- **Minimap death mark.** The minimap now draws the last death spot as a small red cross, the same mark the radar shows, while the spot is inside its view.
- **Fix: zoom and the skin picker.** The zoom slider no longer overrides the game preview zoom (1.3) while the skin picker, skin builder or cosmetic picker is open (`window.choosing_skin`). The zoom comes back when the picker closes.
- **Fix: name line.** Pressing `set` or `clear` in the name card now updates the `name ...` line right away instead of waiting for the next paint.
- Research note `docs/research/round-6.67.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, NTL MOD, Frontier Slither, SLITHER.IO MOD MENU 143X, Slither.io auto respawn evergreen, Slither.io Autoplay Bot, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod and SlitherPlus).
- Tests: `tests/features667.test.js` (8 checks) and `tools/browser-e2e.js` block 10ak (join wait, wake wait, radar range and daily budget sliders, config download, minimap death mark, skin picker zoom fix and name line fix); 495 unit tests. Version bumped to 6.67.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.66.0 - 2026-12-23

- **Kills goal.** The session goal card adds a third mode `kills` next to `length` and `time` (`goalKills`, default 3, 1-50). The goal counts kills since the last reset, shows `1 / 3` in the card, the HUD goal line and the tab title, and the goal toast says `kill goal · 3 kills reached`. The goal history line reads `done 1 · last kills 3 · 12:34`. The kills ETA stays `eta —`.
- **Close warning.** New `close warning` row in the play tab (`closeWarn`, off by default). When it is on, the bot is on and a race is open, the browser asks before closing or reloading the tab. The menu, a stopped bot and a halted bot never ask.
- **HUD kills line.** The HUD adds a `kills` line with the session kill count and the kills per minute (`3 · 1.5/min`), or `0` before the first kill.
- **Name chips.** The name card keeps the last five saved names in `sl.names`, newest first, and shows them as one-click chips under the name box. A click fills the box, saves the name and moves it to the front. Clearing the name keeps the history.
- **Fix: server id refresh.** The server list signature now includes the server id, so a new `sid` from the game list refreshes the `server #N` row title even when the ping and player count stay the same.
- Research note `docs/research/round-6.66.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, Slither.io auto respawn evergreen, SLITHER.IO MOD MENU 143X, Slither.io Autoplay Bot, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod, NTL MOD and SlitherPlus).
- Tests: `tests/features666.test.js` (8 checks) and `tools/browser-e2e.js` block 10aj (kills goal card, HUD line, tab title and history, close warning row and beforeunload guard, HUD kills line, name chips, server id refresh); 487 unit tests. Version bumped to 6.66.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.65.0 - 2026-12-23

- **Panel scroll memory.** Advanced tabs remember their own scroll position while the page is open. Switching tabs saves the old position and restores the new one; clicking the current tab keeps it.
- **Tab title status.** New `tab title` row in the play tab (`tabTitle`, off by default) puts length and goal progress in the browser tab title while live (`1,200 / 5,000 · slither.io` or `1:30 / 15:00 · slither.io`), shows `menu`, `stopped`, `goal done` or `off` on the other states, and restores the page title when turned off.
- **HUD goal line.** The HUD adds a `goal` line with current / target progress for length or time goals, `goal off` when the session goal is off and `done` when reached.
- **Daily budget line.** The session card adds a `budget Nm left` line from `sl.sess` and the current page play time, with `data-left` and `data-cap`.
- **Server card details.** Server rows add `server #N` from the game `window.sos` `sid` to the row title. Saved servers show live ping and players when they are in the current list, and `saved` otherwise.
- **Fix: food cluster box sync.** `syncPanel` now updates the `food cluster` checkbox after reset defaults or config import, like the other rows.
- Research note `docs/research/round-6.65.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, Slither.io Autoplay Bot, Best Slither.io Mod Menu + Bot by Cat, SLITHER.IO MOD MENU 143X, auto respawn evergreen, Excalibur V6, NTL MOD, SlitherPlus and previous mods).
- Tests: `tests/features665.test.js` (7 checks) and `tools/browser-e2e.js` block 10ai (food cluster sync, scroll memory, tab title, HUD goal line, budget line, server id and saved server live details); 479 unit tests. Version bumped to 6.65.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.64.0 - 2026-12-23

- **Auto low graphics.** New `auto low graphics` row in the play tab (`autoLowGraphics`, off by default) and `autoLowTick()` helper. When fps stays below `lagMinFps` for `lagHoldMs`, the script turns low graphics on by itself, logs `auto low graphics: <fps> fps for <s> s`, and turns the `low graphics` row on so the choice is saved. It works even with the lag guard row off and ignores a shorter dip.
- **Sort server list by players.** New `sort by players` row (`serverSortPlayers`, off by default) in the server card and a third sort mode on `serverList`. On, the list box sorts by player count with ping as the tie breaker; off keeps ping then players. Best server stays on lowest ping.
- **Shot on goal.** New `shot on goal` row (`autoShotGoal`, off by default): saves one PNG when the session goal is reached, like the shot on champion row.
- **Enter applies text boxes.** Pressing Enter in the server `ip:port`, skin, name and session goal boxes now runs the same action as their button (join, set, set and apply). The champion message box already did this.
- **Reconnect sound cue.** New short rising `reconnect` cue plays when auto reconnect is back in the game. The sound cues row title names it too.
- **Fix: best on join box sync.** `syncPanel` now updates the `best on join` checkbox after reset defaults or config import, like the other rows.
- Research note `docs/research/round-6.64.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, Slither.io Autoplay Bot, Best Slither.io Mod Menu + Bot by Cat, Slither.io Excalibur Mod Menu V6, auto respawn evergreen, NTL MOD help page, Slitherio-Org mod list, Free Slither.io Cosmetics, SlitherPlus and FPS Booster).
- Tests: `tests/features664.test.js` (11 checks) and `tools/browser-e2e.js` block 10ah (auto low graphics, server list sort by players, shot on goal, Enter to apply, reconnect cue); 472 unit tests. Version bumped to 6.64.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.63.0 - 2026-12-23

- **Full low graphics.** The `low graphics` row now sets the whole game low quality state at once: `localStorage.qual` `0`, `window.want_quality` `0`, `window.high_quality` false, `window.gla` `0`, `window.qsm` `1.7` and `window.wdfg` `0`. The game uses the same values when a low quality session starts, so the view turns simple without a long wait. Turning the row off puts the values back and leaves the game quality alone when it was never on.
- **Champion message typing kept.** On the champion screen the script still clears old text on the first frame, but with no saved `championMsg` it no longer overwrites text typed by hand when it presses Save Message. A saved message still fills the box before the click.
- **Random cosmetic.** New `random cosmetic` row (`cosmeticRandom`, off by default) in the cosmetic card and a `cosmeticRandom()` helper. It picks one unlocked item from `window.actco` before each run, writes `localStorage.cosmetic` and sets `slither.accessory`, and rolls once per menu visit. When nothing is unlocked it clears the cosmetic.
- **Best server on auto reconnect.** The `best on join` row now also runs inside `reconnectTick` before `win.connect()`, so an auto reconnect picks the active server with the lowest ping. It still skips tainted servers and keeps a server picked by hand.
- Research note `docs/research/round-6.63.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io list, Free Slither.io Cosmetics, NTL MOD for Slither.io, Slither.io Mods, Zoom, Unlock Skins, Bots, SlitherPlus Chrome store, plus previous mods and tools).
- Tests: `tests/features663.test.js` (12 checks) and `tools/browser-e2e.js` block 10ag (full low graphics state, hand typed champion message, random cosmetic row and helper, best server on auto reconnect); 461 unit tests. Version bumped to 6.63.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.62.0 - 2026-12-23

- **Stop at goal.** New `stop at goal` row in the play tab (`stopAtGoal`, off by default). When the session goal is reached while the bot is on, `haltForGoal()` stops the autopilot once with state `GOAL`. The loop line reads `fullauto: stopped: goal · loop N`, the log says `goal: session goal reached, autopilot stopped`, and the state tag shows `halted`. Press start to keep playing; `reset goal` arms it again. Export, import and reset defaults carry the setting.
- **Fix: real server list refresh.** The `refresh` button now calls `requestServerList`, which uses the page own `getData` and `loadSos` hooks to load a fresh `https://slither.io/i80124.txt` server list, the same file the game reads at boot. It shows `refreshing servers` and then `servers N`, `no servers` or `refresh failed`. The old local `window.sos` re-read stays as the fallback when the hooks are missing.
- **Copy server.** New `copy` button in the server card. `serverCopyText` picks the forced next server while on the menu, else the current server, and puts the address on the clipboard to share with friends. It says `copied` or `no server`.
- **Kill cue.** New short rising `kill` sound cue played when a kill is recorded and sound cues are on. The sound cues row title names kills and champion too.
- **Fix: stale champion message.** `applyChampionMsg` now clears the Save Message box when no saved champion message is set, so text typed on an old win screen can never be sent again on the next win.
- Research note `docs/research/round-6.62.0.md` lists the sources (slither.io page and game script, Greasy Fork slither.io list, auto respawn evergreen, 143X mod menu, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod 2, Slither.io Excalibur Mod Menu V6, Viros XL Slither Toolkit, Emulation's Slither Client, Slither Friends, Slither.io With Friends, SlitherPlus, NTL MOD help page, Slitherio-Org mod list).
- Tests: `tests/features662.test.js` (12 checks) and `tools/browser-e2e.js` block 10af (stop at goal, copy server, kill cue, real server refresh, stale champion message); 449 unit tests. Version bumped to 6.62.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.61.0 - 2026-12-23

- **Fix: real Play button.** New `playButton()` reads the game's own `window.play_btn` object (`elem`, `disabled`) first and never clicks a disabled Play button. The DOM fallback stays for old pages. Auto join and auto restart also wait while `window.want_play` is true (Play was pressed and the next race is loading), so a slow join cannot cause extra clicks or extra loop counts.
- **Joining state.** New `gameJoining(win)` reads `window.want_play` and `window.connecting`. The header tag shows `joining` and the diagnostics pill `game joining` while the next race loads, instead of `menu`.
- **Menu guard covers code entry and the skin builder.** `menuOpen(win)` adds `building_skin` -> `skin` and `entering_code` -> `code`; the diagnostics row shows `menu open · code`. Auto join and auto restart wait on both.
- **Champion message and win record.** New `championMsg` config (single line, up to 140 chars) and a `champion message` row in the loop section (advanced) with `save message` and `clear message` buttons. On a win the script fills the game Save Message box (`#victory` / `window.victory`) before pressing Save Message. New `sl.champ` `{ wins, best }` records champion screens and the best champion score; the lifetime card shows `champion wins N · best X`; reset lifetime clears it.
- **Champion sound cue.** New `champion` cue (rising three-tone) plays when the win screen opens if sound cues are on.
- **Boost fallback.** `setBoost` writes `slither.wmd` directly when the page has no `setAcceleration`, so boost still works.
- **UX: reset row.** `reset defaults` and `reset panel` now share one row so both fit on screen without scrolling.
- Research note `docs/research/round-6.61.0.md` lists the sources (current slither.io game script, NTL MOD help page, DXXTHLY SlitherModMenu, 143X mod menu, Hoobs Slither Mod 2, Slither Pro, Slither.io Excalibur Mod Menu V6, SlitherNuker, SLITio by szymy, Slither.io Autoplay Bot, slitherify, slithermind, slitherbot).
- Tests: `tests/features661.test.js` (12 checks) and `tools/browser-e2e.js` block 10ae (real Play button, joining state, code entry guard, champion message, champion wins, champion cue, reset row); 437 unit tests. Version bumped to 6.61.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.60.0 - 2026-12-23

- **Fix: menu guard.** Auto join and auto restart now wait while the game shows the skin picker (`choosing_skin`), server picker (`choosing_server`), cosmetic picker (`selecting_cosmetic`) or the champion screen (`want_victory_message`). Before this, the bot could press Play over an open menu. New `menuOpen(win)` names the open menu and the diagnostics row shows `menu open · skin`, `menu open · server` or `menu open · cosmetic`.
- **Champion screen.** New `championInfo(win)` reads `want_victory_message`, `victory_score` and `victory_nick`. The diagnostics row shows `champion · <score>`, the log notes `champion: you are the new champion`, and with **champion continue** on (default, `autoChampion`) the script presses the game's Save Message button (`window.save_btn.elem` or `#saveh` fallback) after 1.2-2.4 s so full auto keeps going. New **shot on champion** row (`autoShotChampion`, off by default) saves one PNG per win.
- **Team mode pill.** New `teamInfo(win)` reads `team_mode`, `team1_score` and `team2_score`. The diagnostics row shows `team <a> · <b>` or `team mode`.
- **Reset panel.** New `reset panel` button on the config tab docks the panel back to the top right and clears `sl.panel`.
- Research note `docs/research/round-6.60.0.md` lists the sources (current slither.io game script, NTL MOD help page, DXXTHLY SlitherModMenu, 143X mod menu, Hoobs Slither Mod 2, Slither Pro, Slither.io Excalibur Mod Menu V6, slitherify, slithermind, slitherbot).
- Tests: `tests/features660.test.js` (12 checks) and `tools/browser-e2e.js` block 10ad (menu guard, champion screen, team mode, reset panel); 425 unit tests. Version bumped to 6.60.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.59.0 - 2026-12-23

- **Fix: real turn rate.** The game turns the body by `mamu * 125 * scang * spang` radians per second (`mamu` is 0.033, `spang` is 0.4167, `scang` drops as the snake grows). The planner used a fixed 6.2 rad/s human rate, about 3.6x too fast for a small snake. New `gameTurnRate(win)` reads `window.mamu`, `slither.scang` and `slither.spang`; `simTurnCap` uses it when present and keeps the human rate as the fallback.
- **Fix: real body heading.** The game keeps the real body angle in `slither.ang` and the wanted mouse angle in `slither.wang`. The planner, map and radar arrow used the mouse angle. New `S.heading` comes from `slither.ang` in `perceive` (fallback to `S.cursor`), and `simulate`, `plan`, the map and the radar arrow start from it.
- **Minimap size.** New `minimap size` slider in tuning (`minimapSize`, 100-220 px, default 140 px) resizes the HUD minimap canvas and saves the value in `sl.ui`. Export/import carries it.
- **Custom accent color.** The theme picker adds an `accent` row with a color input and a `theme accent` reset button (`accent`, `#rrggbb` or empty). A custom color sets `--acc`, `--acc-2`, `--acc-bg`, `--acc-line` and `--acc-hover` on the panel, HUD, stats strip, chip, recap and goal toast; reset clears them and goes back to the skin accent. Export/import carries it.
- Research note `docs/research/round-6.59.0.md` lists the sources (current slither.io game script, NTL MOD help page, DXXTHLY SlitherModMenu, 143X mod menu, SlitherPlus, slitherio-bot game variables docs).
- Tests: `tests/features659.test.js` (16 checks) and `tools/browser-e2e.js` block 10ac (real turn rate, real heading, minimap size, custom accent color); 413 unit tests. Version bumped to 6.59.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.58.0 - 2026-12-23

- **Fix: real game fps.** The game counts redraw calls in `window.fps` and resets the count every second at `window.lrd_mtm`. New `gameFps(win, nowMs)` returns the game rate since the last reset. The stats strip, health card, fps pill and lag guard use it when it is present, and fall back to the script frame count. The fps cell title says `Game fps from the game loop` or `Script frame rate`.
- **Game lag pill.** New `gameLag(win)` reads `window.lagging` and `window.lag_mult`. A `game lag` diagnostics pill shows while the game itself reports lag, with `· x0.6` when the game slows the simulation.
- **Fix: relative zoom.** The game moves `gsc` toward its own target zoom for the current length (`0.64285 + 0.514285714 / max(1, (sct + 16) / 36)`). New `gameZoom(win)` returns that target. The zoom slider is now relative to it, so 1.00x is the game default at any length and 1.00x snaps back to the game target instead of drifting slowly.
- **Server id.** New `serverId(win)` reads `window.real_sid`. The server pill and server card add `· #N`, like the game's own `server N` label.
- **Live nick.** New `liveNick(win)` and `nameNowText()` read `window.my_nick`. The name card adds a `name <saved> · live <nick>` line.
- **UI scale.** New `ui scale` slider in tuning (`uiScale`, 0.80x-1.40x, default 1.00x) scales the panel, HUD, stats strip, chip, death recap and goal toast. Saved in `sl.ui` and carried by export/import.
- **Biggest lobby.** The rank title adds `· biggest N` from `window.biggest_slither_count` when it is larger than the current lobby.
- Research note `docs/research/round-6.58.0.md` lists the sources (current slither.io game script, NTL MOD help page, DXXTHLY SlitherModMenu, 143X mod menu, SlitherPlus, Slither.io auto respawn, slitherio-bot game variables docs).
- Tests: `tests/features658.test.js` (13 checks) and `tools/browser-e2e.js` block 10ab (real game fps, game lag pill, relative zoom, server id, live nick, ui scale, biggest lobby); 397 unit tests. Version bumped to 6.58.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.57.0 - 2026-12-23

- **Fix: real length.** The game shows `Math.floor((fpsls[sct + rsc] + fam / fmlts[sct + rsc] - 1) * 15 - 5)`, not `sct * 10`. New `lengthOf(self, win)` reads the game `fpsls` and `fmlts` tables, `sct`, `rsc` and `fam` and returns the same number the game shows. The stats strip, peak, best run, goals, history, records, recap, HUD and pace now use the real length. Pages without the tables keep the old fallback. The HUD big number is labelled `length`.
- **Fix: real kills.** When the game exposes `slither.kill_count`, `perceive` records each new kill from it. Local body contact detection is only the fallback. A new run resets the seen count.
- **Fix: tainted servers.** The server card and `best on join` skip servers the game marks `tainted`, like the game does.
- **Fix: game server ping.** The stats strip now shows the game server ping from `window.bso.ptm` (or the matching `window.sos` row) with the title `Game server ping from the server list`. Without it the page probe stays with the title `Page probe round trip`.
- **Best rank.** The rank title adds `· best #N` when `window.best_rank` is better than the current rank.
- **Moving food.** New `moving food` row in the play tab (`movingFood`, default true). The bot reads `window.preys`, gives moving orbs a higher food weight, marks them on the radar and minimap as larger amber dots, and shows a `prey N` diagnostics pill while they are in range.
- **Custom background color.** The background card adds a `custom` row with a color input. Any `#rrggbb` color paints the game view through `window.bgp2` and is carried by export/import.
- Research note `docs/research/round-6.57.0.md` lists the sources (current slither.io game script, ClitherProject Slither.io Protocol, slither.io Wiki Slither and Length pages, Arqade moving food answer, slitherio-bot game variables docs, NTL MOD help page, DXXTHLY SlitherModMenu, 143X mod menu, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod).
- Tests: `tests/features657.test.js` (17 checks) and `tools/browser-e2e.js` block 10aa (real length, real kills, tainted servers, game ping, best rank, moving food, custom background); 384 unit tests. Version bumped to 6.57.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.56.0 - 2026-12-23

- **Fix: real arena wall.** The game keeps the arena center at `(grd, grd)` and the current border radius in `flux_grd` (it starts at `grd * 0.98` and shrinks). The old wall model used a fixed circle of `wallRadius` around the origin, so in the real game the wall distance, edge guard, inward steering, wall risk, boost wall check, death cause, minimap and HUD wall were all off. New `arenaInfo` reads `grd`, `flux_grd` and `real_flux_grd`; pages without them keep the old fallback. `wallR()` returns the current radius.
- **Fix: real rank.** The stats strip now reads `window.rank` and `window.slither_count` from the game leaderboard packet and shows `#3 / 412` with the title `Rank 3 of 412 players`. The local snake count is only a fallback when the game rank is missing.
- **Border pill.** New diagnostics pill `border 15.0k` when the dynamic border has shrunk below its start radius, and `border 15.8k · shrink` while it is still shrinking. It turns red under 70% of `grd`.
- **Shot on best.** New `shot on best` row in the play tab. It saves one PNG when a run beats the saved best. With `shot on death` on too, the run still saves one shot.
- **Background picker.** New `background` card in the play tab with `game`, `black`, `slate`, `navy` and `moss`. The flat colors paint the game view through `window.bgp2`; `game` restores the game background pattern. The choice is saved in `sl.ui` (`bg`) and carried by export/import.
- **UX:** the play tab adds `shot on best` under `shot on kill` and the background card under the cosmetic card. The active background button is highlighted.
- Research note `docs/research/round-6.56.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, NTL MOD help page, DXXTHLY SlitherModMenu, Hoobs Slither Mod, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, Slither.io Lag Reducer, slither.io - Instant Respawn, Rattlesnake, Slither.io Mods / Slithere.com 6.X, Slither.io background changer, Slither.io Enhancer, Slither.io - 607ch00 remix, Slitherio-Org mods, CRZX1337 slithermind, slitherio-bot game variables docs, SlitherNuker).
- Tests: `tests/features656.test.js` (13 checks: version pins and helpers, arenaInfo, perceive wall distance, edge guard and boost near the real border, borderState, rankInfo/rankText, stats strip rank, shot on best, normBg/bgColorValue/bgLabel, config sanitize, applyBackground, background card, tab wiring) and `tools/browser-e2e.js` block 10z (real arena wall, game rank, border pill, shot on best, background picker); 367 unit tests. Version bumped to 6.56.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.55.0 - 2026-12-23

- **IPv6 server labels.** IPv6 servers now show with brackets, like `[2001:db8::1]:443`, in the server pill, server list, forced line and saved list. `serverAddr` builds the label; IPv4 and hostnames stay plain.
- **Player name.** New `name` card in the config tab. `set` saves the trimmed name in `sl.name` (up to 24 chars) and fills the game `#nick` box; `clear` forgets the name and empties the box. The saved name fills the box on boot. Reset defaults keeps it.
- **Cosmetic picker.** New `cosmetic` card in the play tab. `prev cosmetic` and `next cosmetic` cycle the unlocked accessories from `window.actco` and `window.accessories`, and `none` removes the accessory. Changes write `localStorage.cosmetic` and set `slither.accessory` while live. The line shows `cosmetic crown` or `cosmetic none`.
- **UX:** the config tab adds the name card between the config box and the keys card, and the play tab adds the cosmetic card under the skin card.
- Research note `docs/research/round-6.55.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, NTL MOD, SlitherPlus, Frontier Slither, Hoobs Slither Mod 2, Slither.io Server Picker, Slither.io skin rotator, Slither.io auto respawn evergreen, Slither.io Lag Reducer, Enhanced Slither.io Leaderboard, Slither.io Autoplay Bot, Slither.io Excalibur Mod Menu V6, Slither.io Zoom Control, Free Slither.io Cosmetics, Slither Utils, Precise slither, slitherio-bot game variables docs, SlitherNuker, HTML5GameDevs forum, Reddit low graphics thread).
- Tests: `tests/features655.test.js` (10 checks: version pins and helpers, serverAddr, IPv6 labels, readName/writeName, applyName/clearName, name card, cosmeticUnlocked, cosmeticNext/Prev/Clear/Label, cosmetic card, tab wiring) and `tools/browser-e2e.js` block 10y (IPv6 labels, name card, cosmetic card); 354 unit tests. Version bumped to 6.55.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.54.0 - 2026-12-23

- **Best on join.** New `best on join` row in the server card. Before each auto join or auto restart it picks the active server with the lowest ping from `window.sos` and forces it. A server picked by hand is kept. The server line reads `server auto · best on join` while the row is on and no server is set.
- **Server refresh.** New `refresh` button in the server card reads the game server list again and flashes `servers N` or `no servers`.
- **Leaderboard card.** New `leaderboard` card in the stats tab shows the live top five players from the game leaderboard (`lbn`, `lbp`, `lbs`) with rank, name and score. Your own row is marked. The line reads `top 5 · you #3` or `leaderboard — no data`.
- **Fix: save uses the typed server first.** `save` now saves a valid typed `ip:port` even while a race is live, falls back to the current or forced server when the box is empty or bad, and clears the box after a save.
- **UX:** the server card adds `refresh` next to `save` and `clear saved`, and the stats tab adds the live leaderboard card after the session card.
- Research note `docs/research/round-6.54.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, NTL MOD, SlitherPlus, Frontier Slither, Hoobs Slither Mod 2, Slither.io Server Picker, Slither.io skin rotator, Slither.io auto respawn evergreen, Slither.io Lag Reducer, Enhanced Slither.io Leaderboard, Slither.io Autoplay Bot, Slither.io Excalibur Mod Menu V6, Slither.io Zoom Control, slitherio-bot game variables docs, SlitherNuker, HTML5GameDevs forum, Reddit low graphics thread).
- Tests: `tests/features654.test.js` (13 checks: version pins and helpers, config default and sanitize, applyBestServer, serverNowText, auto join best server, auto join off and forced server, auto restart best server, refresh button, leaderboardRows, leaderboardLine, leaderboard card paint, tab wiring, save typed first) and `tools/browser-e2e.js` block 10x (refresh, best on join, apply best, leaderboard rows and update); 344 unit tests. Version bumped to 6.54.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.53.0 - 2026-12-23

- **Saved servers.** The server card adds a `save` button, a `clear saved` button and saved server rows. `save` stores the current server, the forced server or the typed `ip:port` in `sl.srv` (up to 8). Each saved row joins that server or removes it with `x`. `clear saved` removes them all. Junk and duplicate entries are dropped on load. Reset defaults keeps the saved list.
- **Skin picker.** The skin card adds a `prev skin` button and a `skin` number input with a `set` button. `prev skin` skips skin 42 backwards and wraps at the game's max skin. `set` rejects empty, bad or out of range numbers and skips skin 42 unless the game allows it. The footer flashes `skin N` or `bad skin`.
- **UX:** the server card shows saved rows in a small box under the server row, and the skin card keeps `prev skin` and `next skin` on one row with the number input below.
- Research note `docs/research/round-6.53.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, NTL MOD, Slither.io Server Picker, Slither.io skin rotator, SlitherPlus, Slither.io Lag Reducer, Enhanced Slither.io Leaderboard, Slither.io Autoplay Bot, Hoobs Slither Mod 2, Slither.io Excalibur Mod Menu V6, Slither.io Zoom Control, slitherio-bot game variables docs, SlitherNuker, HTML5GameDevs forum, Reddit low graphics thread).
- Tests: `tests/features653.test.js` (11 checks: version pins and helpers, saved server load sanitize and cap, save/remove/clear, write saved servers, server card save/join/remove, save forced/typed/clear, saved at boot and reset defaults keeps, skinPrev, skinSet, skin card prev/next/set, controls wired) and `tools/browser-e2e.js` block 10w (save current server, saved row join, auto clear, save typed, remove, clear saved, prev/next/set skin, bad skin); 331 unit tests. Version bumped to 6.53.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.52.0 - 2026-12-22

- **Keybind remap.** New `keys` card in the advanced config tab. Nine actions can be rebound: log, panel, start/stop, boost, stop now, screenshot, zoom in, zoom out and zoom reset. Click a key button, then press the new key. Escape cancels. A key already in use swaps with the old key. `reset keys` puts every key back. The keys line and the footer key help follow the current keys. The key map is saved in `sl.ui`, carried by export/import and sanitized on load.
- **Low graphics.** New `low graphics` row in the advanced play tab uses the game's own low quality mode (`localStorage.qual`, `window.want_quality` and `window.high_quality`) to raise fps. Off leaves the game quality alone. A `low graphics` diagnostics pill shows while it is on.
- **Best server.** New `best` button in the server card joins the active server with the lowest ping.
- **Shot on kill.** New `shot on kill` row saves a PNG of the game canvas when a kill is recorded.
- **Fix: non-steering rows keep the preset.** Toggling hud, sound, shots, low graphics, zoom, safety and loop rows no longer switches the preset to `custom`. The boost, boost guard, farm boost and hunt rows still mark it `custom`.
- **UX:** the config tab adds the keys card, the footer key help updates with the current keys, and the server row adds the `best` button.
- Research note `docs/research/round-6.52.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, NTL MOD, Slither.io Server Picker, Slither.io skin rotator, Slither.io Lag Reducer, Enhanced Slither.io Leaderboard, Slither.io Autoplay Bot, Hoobs Slither Mod 2, Slither.io Excalibur Mod Menu V6, Slither.io Zoom Control, slitherio-bot game variables docs, SlitherNuker, HTML5GameDevs forum, Reddit low graphics thread).
- Tests: `tests/features652.test.js` (14 checks: version pins and helpers, normKey and keyLabel, setKey swap and reset, config key sanitize, keys card rebind and Escape, key repeat, low graphics on/off and leave alone, low graphics load and sanitize, bestServer, best button, shot on kill, non-steering rows keep preset, keys card and rows in tabs, config export/import/reset) and `tools/browser-e2e.js` block 10v (keys card rebind, Escape cancel, reset keys, low graphics pill, best server, shot on kill); 320 unit tests. Version bumped to 6.52.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.51.0 - 2026-12-22

- **Server picker.** New `server` card in the advanced play tab. It shows the current server, a server set for the next join, or `server auto`. The list reads the game's own `window.sos` list (active servers only, sorted by ping then players) and each button joins that server. The `ip:port` input with `join` and `auto` buttons joins a custom server or clears the forced one. While a race is live, `join` sets the server for the next join and does not cut the current race. It calls the game's `forceOnce` (or old `forceServer`) and clears `forcing` / `fobso` on auto.
- **Skin controls.** New `skin` card in the advanced play tab shows the current skin, adds a `next skin` button that skips skin 42 and wraps at `max_skin_cv`, and a `random skin` row that picks a random skin before each run. Skin changes write the game's `localStorage.snakercv` and `want_custom_skin` keys and call `setSkin` while live.
- **Shot on death.** New `shot on death` row saves a PNG of the game canvas when a run ends, except on the menu or an empty run. A canvas the browser refuses to read says `no screenshot`.
- **Fix: zoom keeps the preset.** The zoom slider, wheel and keys no longer switch the preset to `custom`.
- **Fix: held keys do not repeat.** Holding F6-F10, `p` or `c` fires once. Only `z` and `x` repeat for smooth zoom.
- **UX:** the play tab adds `server` and `skin` sub-headers, the server card shows ping and players per row, and the footer flashes `connecting`, `server set · next join`, `server auto`, `bad server`, `no server hook`, `skin N` or `no skin`.
- Research note `docs/research/round-6.51.0.md` lists the sources (current slither.io game script, Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, 143X mod menu, NTL MOD, Slither.io Server Picker, Slither.io skin rotator and changer, Slither.io Lag Reducer, Enhanced Slither.io Leaderboard, Slither.io Autoplay Bot, Hoobs Slither Mod 2, Slither.io Excalibur Mod Menu V6, Slither.io Zoom Control, slitherio-bot game variables docs, SlitherNuker, HTML5GameDevs forum).
- Tests: `tests/features651.test.js` (14 checks: version pins and helpers, parseServer, serverList, setServer, joinServer and clearServer, serverNowText, skinNext and skinRandom, random skin per run, shot on death, zoom preset, key repeat, panel rows and buttons, server list fill and lines, config sanitize) and `tools/browser-e2e.js` block 10u (server list UI, live join, forced and auto lines, custom join, bad server, skin next and wrap, random skin row, shot on death, zoom preset, held F8 and F9); 306 unit tests. Version bumped to 6.51.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.50.0 - 2026-12-22

- **Zoom controls.** The `zoom` slider (0.50x-1.50x) now has mouse wheel zoom over the game, `z` zoom in, `x` zoom out, `c` reset to 1.00x, a `reset zoom` button in the tuning header and a `wheel zoom` row (on by default). The diagnostics row shows `zoom 0.85x` while the zoom is not 1.00x. Hotkeys and the wheel zoom are ignored while typing in the config box or a number input.
- **Screenshot.** New `screenshot` button in the play header and `p` key save the game canvas as `slither-<time>.png`. A canvas the browser refuses to read shows `no screenshot` and saves nothing.
- **Server pill.** While a race is live the diagnostics row shows `server ip:port` from the game's own `window.bso` (or `window.server_ip`). It hides in the menu and when the page has no server data.
- **HUD toggle.** New `hud` row under `hud and sound` hides or shows the whole HUD. The stats strip, radar and minimap keep their own switches.
- **Fix: the break timer row now works.** `humanTick` respects `CFG.breaks`: off never takes a break and moves the session window forward; turning it off during a break ends the break at once.
- **Fix: auto reconnect after auto join.** A new `everLive` flag keeps the closed socket marked when a new socket closes before the game is live right after auto join pressed Play Again and cleared `wasLive`.
- **Fix: diagnostics join countdown.** The menu pill shows `game menu · join N.Ns` for the full auto first join and for auto restart, not only for auto join after a live race.
- **Fix: stealth chip.** The closed-panel chip keeps its dot after the panel toggles.
- **Fix: typing guard and drag guard.** F6-F10 and the new keys are ignored while typing in a form control, and dragging from the mode button no longer moves the panel.
- **UX:** the config tab lists every key, the footer adds `p shot` and `z/x/c zoom`, and a waiting game pill reads `warn`.
- Research note `docs/research/round-6.50.0.md` lists the sources (Greasy Fork slither.io listing, Best Slither.io Mod Menu + Bot by Cat, Hoobs Slither Mod 2, Slither.io Zoom Hack WORKING 2025, Slither.io Zoom Control, Slither.io Excalibur Mod Menu V6, Slither.io Server Picker, slitherio-bot game variables docs, SlitherNuker client code, HTML5GameDevs client loop).
- Tests: `tests/features650.test.js` (14 checks: version pins and helpers, break timer, reconnect everLive, join countdown, HUD toggle, wheel and keys zoom, typing guard, screenshot, server pill, stealth chip, rows and keys line, config sanitize, waiting pill, zoom clamp and reset) and `tools/browser-e2e.js` block 10t (zoom wheel + keys, screenshot stub, server pill, HUD toggle, join countdown, break timer); 292 unit tests. Version bumped to 6.50.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.49.0 - 2026-12-22

- **Review fix: auto reconnect now really tries three times.** The closed socket stays marked until the game is live, so a `connect()` that throws or does not connect still counts and the next try runs. The try cap is checked before every try, so a throwing `connect()` cannot start a fourth try. A new socket that closes before the game is live is marked closed too. After the 60 s window the bot clears the give-up flag and tries again in the next minute.
- **Review fix: turning auto join off clears a pending join timer.** `autoJoinTick` clears `S.joinAt` when auto join is off, when the bot is halted, or when it waits for a live race. Auto restart runs again instead of waiting on a stale timer.
- **Review fix: turning boost off cuts an active burst at once.** `updateBoost` checks `CFG.boost` in the active-burst branch, so F9, the panel row and config import stop a burst in the same tick.
- **Review fix: the stats strip toggle no longer hides the HUD.** `applyVisibility` keeps the HUD visible; the `x` and the row hide only the strip. Radar, minimap and gauges stay on.
- **Review fix: staged updates refuse oversized assets.** `stageVerifiedUpdate` returns `{ ok: false, reason: "too large" }` when the body is over `MAX_STAGE_BYTES * 3` bytes (before any checksum fetch) or when the decoded code is over `MAX_STAGE_BYTES` (before saving). Nothing is saved and the UI never says ready for a copy that boot would reject.
- **Review fix: simulation turn cap uses the right units.** New `simTurnCap(stepMs)` uses `turnRate` in rad/s and `stepMs / 1000` seconds, so a custom `turnStep` no longer lets the planner turn faster than the human model.
- **Fix: the auto reconnect and keep awake rows stay on the play tab.** Both rows now carry `data-tab="play"`, so they show in simple mode and on the play tab only, not on every advanced tab.
- **Zoom slider (advanced, tune tab).** `zoom` 0.50x-1.50x (default 1.00x) writes the game view scale through `window.gsc` and `window.desired_gsc` every frame; 1.00x leaves the game alone and restores the default. Saved in `sl.ui`, clamped on load and import, carried by export and import.
- **Script error guard.** `safeTick` and the paint interval catch errors, write `script error: ...` into the F6 log and show a `script error · N` diagnostics pill for a minute. The loop keeps running.
- Research note `docs/research/round-6.49.0.md` lists the sources (the independent review, slither.io client `connect()` and `ws.onclose` code, zoom scripts that use `window.gsc` and `window.desired_gsc`, the Greasy Fork slither.io listing).
- Tests: `tests/features649.test.js` (13 checks: version pins, reconnect throws, reconnect no-connect, new socket close, 60 s retry, auto join timer clear, boost off cuts burst, stats strip keeps HUD and radar, oversized stage, turn cap units, zoom apply/restore/clamp, paint and tick error guard, reconnect and awake rows on the play tab) and `tools/browser-e2e.js` block 10s (stats strip keeps HUD and radar, zoom scale, error pill); 278 unit tests. Version bumped to 6.49.0 everywhere; script, meta and SHA256SUMS.txt rebuilt; renders refreshed.

## 6.48.0 - 2026-12-22

- **Auto reconnect: the bot recovers from a dropped game socket.** When the game socket closes while the bot is live, the game leaves the page frozen: the menu stays hidden and the Play button stays disabled, so auto join cannot click it. The bot now waits 1.5-3 s and calls the game's own `connect()` again. It tries at most 3 times in 60 s. The diagnostics row shows `reconnect in 1.2 s`, `reconnect try 1` or `reconnect failed`. New `auto reconnect` row (on by default, saved in `sl.ui`). It does not run when the bot is stopped or halted, on the death menu (Play button enabled), or while the game is already connecting. Auto join and auto restart also stand down while the game is connecting.
- **Keep awake: optional screen wake lock.** New `keep awake` row (off by default, saved in `sl.ui`). While the bot runs, it asks the browser for a screen wake lock so the screen does not dim or lock during an AFK session. A hidden tab releases the lock and the lock comes back when the tab is visible again. The diagnostics row shows `awake`, `awake denied` or `awake unsupported`. It needs HTTPS and a visible tab.
- **Fixes along the way:** start after a tilt guard or loop cap halt no longer wipes today's play budget (only the daily budget halt clears it); the main button reads `start` while halted and one click starts again (loop cap resets the loop count, tilt guard clears the streak); daily history keeps 60 days so the best streak is not capped at 14; `joinMinMs`, `joinMaxMs`, `idleChance` and the auto join/restart/minimap toggles are sanitized on load; `sl.sess` junk is clamped; the debug `log()` calls now write into the F6 log.
- Research note `docs/research/round-6.48.0.md` lists the sources (slither.io client `connect()` and socket close code, other slither.io scripts that call `window.connect()`, MDN Screen Wake Lock API, Chrome wake lock guide).
- Tests: `tests/features648.test.js` (16 checks: helper contract, `reconnectNeeded`, `reconnectState`, dropped socket flow and pill, off cases, 3-try limit and reset, 60 s window, start after halt and budget, 60-day streak, config sanitize, `readBudget`/`flushBudget`, F6 log, connecting guard, wake lock request/release/hidden/stop/row, unsupported/denied, rows and import sync) and `tools/browser-e2e.js` blocks 10q-10r (auto reconnect, keep awake); 265 unit tests. Version bumped to 6.48.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.47.0 - 2026-12-22

- **Source split into modules.** The 7,329-line userscript now lives in `src/` as 29 numbered files (`000-header.js` to `280-boot.js`), one per section: update keys, config, utils, sound, background play, grid, state, api, perception, map, scoring, planning, boost, output, human model, css, hud, panel, recap, goal alert, stats strip, paint, auto join, actions, loop, keys, update and boot. `tools/build.js` joins them in name order into `slither-wraith.user.js`, then writes `slither-wraith.meta.js` and `SHA256SUMS.txt`. The joined script is byte-identical to 6.46.0 except the version strings.
- **Build checks both version lines.** `tools/build.js` checks `@version` in the header and `const VERSION` in the script against `package.json`. `--check` now fails when the userscript, meta file or checksum list is stale.
- **Browser tests in CI.** The new `browser` job in `check.yml` runs `npm run test:e2e` and `npm run test:domains` in headless Chrome on `ubuntu-latest` (Chrome is preinstalled). Both jobs pin `actions/checkout` and `actions/setup-node` to full commit SHAs, set timeouts, and cancel old runs on the same ref.
- **Chrome finder and profile name.** `tools/chrome.js` also looks for Chrome in `PATH` and names its temp profile `slither-wraith-chrome-` (it still said `chess-wraith-chrome-`).
- **Real-storage tests.** `tests/integration.test.js` boots the real script and drives `finishRun` -> `sl.runs` / `sl.daily` / `sl.life` -> `readDaily` / `lastDays` / `weekRecap` / `insightsOf` / `runsCsv` / `statsJson` / `statsLine` -> `paint`, with no synthetic daily or run fixtures. `tests/build.test.js` checks the source order, the joined script, the version checks, the meta file and the checksums.
- Research note `docs/research/round-6.47.0.md` lists the sources (Violentmonkey and userscript bundler layouts, Tampermonkey metadata, GitHub runner images, GitHub Actions SHA pinning, Node test runner).
- Tests: 249 unit tests (6 build + 4 integration + 239 existing). Version bumped to 6.47.0 everywhere; script, meta and SHA256SUMS.txt rebuilt.

## 6.46.0 - 2026-12-22

- **Background play: the bot keeps playing in a hidden tab.** When the tab is hidden or the window is minimized, a 30 ms Web Worker timer pumps the game loop (`window.oef()` with `window.no_raf` set, then restored) and runs one bot tick per frame. Worker timers are not throttled in hidden tabs, and the game sends steering and boost packets inside `oef` -> `redraw()`, so the snake still steers, boosts, eats and rejoins. Game socket messages drive the same tick as a fallback when a Worker cannot start or errors; a main-thread 30 ms interval is the last fallback. The pump stays off when the bot is stopped, halted, or the page has no `oef` loop plus a boolean `no_raf`; those pages keep the old pause. Showing the tab stops the worker and removes the socket listener. The diagnostics row shows `bg play · N` for 30 s after the last pumped frame. New `background play` row (on by default, saved in `sl.ui`).
- **Net guard: quiet game socket means stale data.** `tick()` hooks `window.ws` and records the last message time. A silence over 250 ms arms a 15 s hold: the safety pad grows by a quarter, boost stops, and hunts, hunt assist, food clusters and hot spots are skipped. A `net guard` diagnostics pill shows while the hold is active; the `net guard` row (on by default) turns it off. A page without `window.ws` never arms it.
- **Pace vs best in the session card.** Each open run records `[elapsedMs, length]` every 2 s. When a run beats the lifetime best, the timeline is saved in `sl.pace` with the run end as the last point. The new `.sob-pace` line compares the open run with that timeline at the same time: `pace +240 vs best`, `pace -80 vs best`, `pace even` or `pace —`, green when ahead and red when behind. `reset lifetime` clears `sl.pace` too.
- **Fixes along the way:** the frame loop is split into `frame()` (rAF) and `tick()` (the body) so worker ticks never queue extra rAF callbacks; `readPace` drops junk points, sorts by time and keeps one point per timestamp; a Worker that fails to load falls back to the timer instead of retrying forever.
- Research note `docs/research/round-6.46.0.md` lists the sources (Chrome timer throttling, Web Workers in hidden tabs, the slither-bot frame pump, the current slither.io client loop and socket code, ghost-racing live deltas).
- Tests: `tests/features646.test.js` (15 checks: helper contract, `bgSupported`/`bgPump`, worker pump and dedupe, timer and socket fallbacks, no-loop and row-off cases, worker failure fallback, pill window, net guard helpers, pad/boost/plan effects and pill, row toggle, pace helpers, storage cleanup, new-best save and lifetime reset, session line states, 2 s sample recording) and `tools/browser-e2e.js` blocks 10n-10p (pace, background play in a hidden tab, net guard); 239 unit tests. Version bumped to 6.46.0 everywhere; meta and SHA256SUMS.txt rebuilt.

## 6.45.0 - 2026-12-22

- **Self update with no clicks.** The script checks the latest GitHub release, downloads the new file from raw GitHub at the tag, verifies the SHA-256 against the GitHub asset digest and the release `SHA256SUMS.txt`, checks the `@version` line, and saves the verified code in `localStorage` (`sl.upd.stage`). The next page load runs the saved copy first. The footer pill reads `update vX.Y.Z ready` with a `reload` link.
- **Rollback and fail-closed.** If the saved copy throws or does not finish booting, the script drops it, remembers that hash as failed (`sl.upd.failed`) and boots the installed copy. A saved copy older than or equal to the installed version never runs. A missing checksum, a mismatch, a wrong version or full storage saves nothing. A failed hash is never staged again.
- **Fix: browser download used a CORS-blocked URL.** Release asset URLs (`github.com/.../releases/download/...`) have no `Access-Control-Allow-Origin` header, so `fetch` from the game page failed. The download now uses `raw.githubusercontent.com/.../vTAG/slither-wraith.user.js` (CORS `*`), with the release asset URL as a fallback. The manual `download vX.Y.Z` link uses the same order.
- **Fix: broken release meta fallback URL.** The third check source pointed at `releases/download/vlatest/...`; it now uses `releases/latest/download/slither-wraith.meta.js`.
- **Auto update only on the trusted path.** Auto-download starts only when the GitHub API lists the script asset and its SHA-256 digest. When the API is rate limited, the footer still shows the update pill and the manual verified download works.
- **Release workflow checks the checksums.** The release job runs `sha256sum -c SHA256SUMS.txt` before upload.
- Research note `docs/research/round-6.45.0.md` lists the sources (GitHub asset digests, TUF spec, Android A/B updates, embedded update security, Tampermonkey docs).
- Tests: `tests/features645.test.js` (20 checks: digest parsing, UTF-8 helpers, hash and version checks, staging, auto-stage flow, rollback, tamper, no downgrade, manual path); 224 unit tests. Version bumped to 6.45.0 everywhere; meta and SHA256SUMS.txt rebuilt.

## 6.44.0 - 2026-12-22

- **Panel UI pass: four tabs in advanced mode.** The long settings list is now split into `play`, `stats`, `tune` and `config` tabs under a sticky tab bar. The command bar (start/stop, presets, assist, diagnostics) and the footer stay visible on every tab. Simple mode hides the tab bar and keeps the same basics. Every control stays a direct child of the panel body with a `data-tab` tag, so the old DOM contract still holds.
- **Header state tag and pulse.** The header dot now sits next to a text tag (`live`, `menu`, `off`, `halted`). State is not colour only. The running dot pulses with a ring on transform and opacity. Reduced motion stops it, including on pseudo-elements.
- **Bigger text and better contrast.** Base text is 12.5 px, labels 10-11.5 px, values 13.5 px, with tabular numbers. Carbon, light, ember, moss and tide each get a `--dim` colour at 4.5:1 or better on both surfaces. The light accent is now `#0b7a4c`, the light warn is `#8a5f0c`, and the light start button uses white text. Diagnostics pills get a small dot via `::before`. Play toggles are split by `boost`, `hunting`, `loop`, `safety` and `hud and sound` sub-headers.
- **Theme picker swatches and real buttons.** Each skin chip shows its accent dot. The six chips sit in two rows of three. The close control and the closed-panel chip are `<button>` elements with `aria-label`. The saved flash is a `role="status"` live region. Focus rings are 2 px.
- **Fixes:** the closed-panel chip no longer cuts off the word `wraith` in a 34 px box. Range input rules are scoped to `.sob input[type=range]`, so sliders on the game page are not changed. The sticky footer spans the panel width and no longer cuts off the last rows.
- Research note `docs/research/round-6.44.0.md` lists the sources (NN/g tabs and progressive disclosure, GameDesign.gg HUD rules, Xbox contrast guide, Vercel Web Interface Guidelines) and the common slither.io mod menu look (Orbitron, neon glow, gradients) that this panel does not use.
- Tests: `tests/features644.test.js` (6 checks: version pins and source checks, header state tag, tab switching and coverage, simple-mode basics, palette contrast math, picker swatches and button labels); 204 unit tests. `tools/browser-e2e.js` adds tab, state-tag, pulse, swatch and reduced-motion checks and refreshes the renders.
- Version bumped to 6.44.0 everywhere; meta and SHA256SUMS.txt rebuilt.

## 6.43.0 - 2026-12-22

- **Fix: daily stats never saved the last run.** `recordDaily` wrote `{runs, best, ms}` and `readDaily` dropped any other field, so `last` was always missing: the fourteen-day strip never marked a day as a win or loss and the summary always read `avg last —`. `recordDaily` now stores `last` (the newest run length of that day) and `readDaily` keeps it; old days without `last` stay `null` instead of reading as zero.
- **Fix: records card highlighted the wrong run.** `recordsOf` indexes runs oldest first (it reverses the newest-first log), but `paintRecords` compared that index with the newest-first loop index, so with four or more runs the record highlight landed on another bar. The bars now map the index back (`runs.length - 1 - i`), are numbered oldest to newest (`run 1` is the oldest) and paint the newest ten when the log is longer.
- **Fix: CSV and JSON exports threw on corrupt timestamps.** `runsCsv` and `statsJson` called `toISOString()` on any stored `at`/`when`, so a huge or infinite value raised `RangeError: Invalid time value` and broke the export. `readRuns` now clamps `at` to `0..now + 1 day`, `runsCsv` leaves an out-of-range time empty, `statsJson`/`statsLine` fall back to now, and `dayStamp` falls back to today.
- **Cleanup:** removed the dead `avgLen` field from `weekRecap` and guarded the boost gauge division when `boostDuty` is 0 (config import allows 0).
- Tests: `tests/features643.test.js` (9 checks: version pins and wiring, recordDaily -> readDaily -> lastDays with real data, legacy days without last, finishRun and the win/loss strip, record highlight and bar numbering, newest ten bars, corrupt timestamps in CSV/JSON/statsLine, readRuns clamp and dayStamp fallback, weekRecap field and boostDuty 0); 198 unit tests.
- Version bumped to 6.43.0 everywhere; meta and SHA256SUMS.txt rebuilt.

## 6.42.0 - 2026-12-22

- **Tilt guard: full auto stops after a streak of short runs.** New `tilt guard` row (on by default) and `tilt limit` slider (2-12, default 4) in Simple and Advanced, right under the loop cap. A short run is a wall or enemy death under `tiltMinLen` (1,000 length); a run at or above the floor resets the streak and a run the player ended by leaving to the menu is not a loss and resets it too. At the limit the loop stops through the same halt path as the daily budget: the loop line reads `fullauto: stopped: tilt guard · loop N`, the `run` diagnostic reads `halted`, and pressing start clears the halt and the streak. The session card gains a `tilt 2/4 short runs` line (`tilt off` when the guard is off, `tilt —` before the first short run) with `data-streak`, `data-max`, `data-on`. Pure helpers `tiltShort`, `tiltStep`, `tiltLabel`, `tiltLine` and `haltForTilt`; config keys `tiltGuard`, `tiltMax`, `tiltMinLen` are sanitized and carried by export/import.
- **Fix: a stopped autopilot no longer rejoins games.** `autoJoinTick` and `autoRestartTick` ran before the `CFG.enabled` check in the frame loop and never checked it, so the main `stop` button and `F10` still pressed Play Again and started the next run. Both now return early when the autopilot is off.
- **Fix: stale checkboxes after reset defaults or config import.** `syncPanel` did not refresh the `full auto`, `auto join`, `auto restart`, `minimap` and `spawn shield` rows, so the panel kept showing the old ticks while the config had changed. `syncPanel` now refreshes those five rows plus the new tilt guard row and slider.
- **Fix: session "vs prev" delta compared the oldest saved runs.** The run log is newest first (`finishRun` unshifts), but `sessionSummary` walked every entry and overwrote `last`/`prev`, so the delta in the session card compared the two oldest runs instead of the newest two. It now takes the first two valid entries; the 6.30, 6.37 and 6.41 tests were updated to the real storage order.
- Research note `docs/research/round-6.42.0.md` compares Slither Pro (free tier, Pro $2.99/month), NTL MOD, Stellar Mod, the GreasyFork Autoplay Bot, humaidan/slither_bot, j-c-m/Slither.io-bot, BlueCannonBall/Slither.io-ML-Bot and iteacher/slither-bot, and names which gap each change answers.
- Tests: `tests/features642.test.js` (9 checks: version pins, tilt row and slider wiring, short-run counting, streak reset and halt, tilt label/line wording, loop state stop reason, halt behaviour, stopped join/restart ticks, syncPanel rows, newest-first session summary); 189 unit tests.
- Version bumped to 6.42.0 everywhere; meta and SHA256SUMS.txt rebuilt.

## 6.41.0 - 2026-12-21

- **Session summary: change against the previous run.** When two saved runs exist, the `.sob-sesscard` line now ends with how the newest run compares with the one before it: `runs 3 · best 1,200 · time 1:00 · kills 2 · avg 1,000 · peak 1,200 · per run 0:20 · -200 vs prev` or `· +2,000 vs prev`. `sessionSummary()` returns `last` and `prev` (the two newest saved runs with a numeric length, in save order) and `runDeltaText(last, prev)` returns nothing for one run, equal values or junk, so the existing wording only grows when there is a real change. The card carries the same text in `data-delta`, its tooltip names the new value, and `runDeltaText` is exposed on the debug hook (`dbg`). Research: the open-source slither bots show average and median score (j-c-m Slither.io-bot stats overlay) and per-run performance (YoKarson Slither.io_Bot); the run-to-run delta was the small gap left.
- Tests: `tests/features641.test.js` (4 checks: version pins and wiring, delta wording with thousands, silence without two comparable runs, `last`/`prev` read from saved runs) and the 6.30 and 6.37 summary expectations updated for the new suffix (173 -> 177 tests).

## 6.40.0 - 2026-12-21

- **Session summary: copy button.** The `.sob-sesscard` now has a small `copy` button next to the summary line. It copies the same fields as the card in one plain ASCII line: `slither 6.40.0 session | runs 3 | best 800 | time 3:00 | kills 1 | avg 800 | peak 1,200 | loops 4 | per run 1:00`. Optional fields (peak, loops, per run) are left out when their value is zero, and an empty session copies nothing and flashes `no session to copy`. New pure helper `sessionClipText(v)` in the userscript and in `dbg`.
- Tests: `tests/features640.test.js` (4 checks: version pins and button wiring, one plain ASCII line with the card fields, optional fields left out at zero, empty and junk sessions copy nothing) and version pins bumped to 6.40.0 in the previous suites.

## 6.39.0 - 2026-12-21

- **Session summary: average time per run.** The `.sob-sesscard` line now ends with the page time divided by the runs: `runs 3 · best 8,400 · time 12:04 · kills 2 · avg 3,900 · peak 5,200 · loops 4 · per run 4:01`. `sessionSummary()` returns `perMs` (rounded to the millisecond, zero when there is no run or no page time yet) and `sessionSummaryLine()` appends ` · per run m:ss` only when it is above zero, so an empty session or an object without the field reads exactly as before. The card carries `data-per-run` next to the other attributes, and its tooltip names the new value.
- Tests: `tests/features639.test.js` (4 checks: version pins and wiring, page time divided by runs with rounding, append-only-when-positive wording, empty and junk sessions) and the 6.30 and 6.37 summary expectations updated for the new suffix (169 tests total).

## 6.38.0 - 2026-12-21

- **Update notice: silent unless newer, and it survives reloads.** The pill is now hidden in every state except `new` (idle, checking, ok, err), and the footer anchor starts hidden, so a check in flight or a failed check never shows anything. The finished check is cached in `localStorage["sl.upd.at"]` as `{v, at, latest, note, asset}`: `readUpdateCache()` and `paintUpdateFromCache(saved)` repaint the footer from a fresh record with no network call. Before this release a reload within the six-hour window skipped the check and left the bare `check update` pill instead of the update notice; now a newer release keeps `update vX.Y.Z`, its short changelog line and the `download vX.Y.Z` link across reloads, and an up-to-date record stays hidden.
- **Verified download fails closed.** `saveVerifiedUpdate()` now requires a matching SHA-256 from the release `SHA256SUMS.txt` (missing entry → `checksum missing - opening GitHub`) and checks that the downloaded file's `@version` equals the tag (`version mismatch - opening GitHub`). A file without a matching hash is never saved; the release page opens instead. New `bytesHead(bytes, max)` reads the header for the version check.
- Tests: `tests/features638.test.js` (6 checks: version pins and source contract, idle/checking hidden, cached newer repaint with zero network calls, fresh up-to-date silent plus stale re-check, cache record with tag/note/asset and reload repaint, fail-closed checksum and version paths) and version pins bumped to 6.38.0 in the previous suites (165 tests total).

## 6.37.0 - 2026-12-21

- **Session summary: peak length and loops**: the `.sob-sesscard` line now ends with the highest length reached this session and the number of rejoins in this page load: `runs 3 · best 8,400 · time 12:04 · kills 2 · avg 3,900 · peak 5,200 · loops 4`. `sessionSummary()` reads `peak` from the open run's `peakLen` and from every saved run's `peak`/`len` (the biggest wins), and `loops` from `S.loops`; both are clamped and rounded. `sessionSummaryLine()` appends ` · peak N` and ` · loops N` only when above zero, so an empty or older session reads exactly as before. The card carries `data-peak` and `data-loops` next to the other attributes, and its tooltip names both.
- Tests: `tests/features637.test.js` (4 checks: version pins and wiring, peak from saved runs vs open run, append-only-when-positive wording, junk clamps) and the 6.30 summary expectation updated for the new ` · peak` suffix.


## 6.36.0 - 2026-12-21

- **Loop cap slider** (`.sob-slider` under the full auto row, visible in Simple and Advanced): `loop cap` sets `CFG.fullAutoMaxLoops` from 0 to 50 runs per page load. The readout says `no cap` at 0, `1 loop` at 1 and `N loops` above; at the limit full auto halts with `fullauto: stopped: loop cap · loop N` (classic line: `loop N · stopped: loop cap`). Pure helpers `loopCapReached(loops, cap)` and `loopCapLabel(cap)` replace the inline check in `loopCapHit`; both are exported on the debug hook. The slider is saved in `sl.ui` and carried by export/import. Before this release the cap existed only as a config key with no control in the panel.
- Tests: `tests/features636.test.js` (5 checks: helpers, slider pin, simple-mode visibility, loop line wording) and `tools/browser-e2e.js` block 10m (the real slider in the DOM: visible in simple mode, writes the cap, readout `3 loops` / `1 loop` / `no cap`, cap hit and miss).

## 6.35.0 - 2026-12-20

- **Full auto** (`.sob-loop`, on by default, visible in Simple and Advanced): `CFG.fullAuto` lets auto join start the first game straight from the menu (no live race needed first), so the loop plays with zero manual input. The loop line leads with `fullauto: playing · loop 3`, `fullauto: rejoin in 1.2 s · loop 3`, `fullauto: menu · loop 2`, `fullauto: off · loop 0` or `fullauto: stopped: daily budget | size cap | loop cap | halted · loop N`. The classic `loop N · ...` line stays the same when full auto is off.
- **Rejoin backoff and loop cap**: when the Play Again button is missing, `holdBackoff` doubles the wait (`nextBackoff`: 0.5 s, 1 s, 2 s, 4 s, 8 s, 15 s cap, `CFG.joinBackoffMs`/`joinBackoffMaxMs`) and logs the retry; a click resets it. `CFG.fullAutoMaxLoops` (0 = no cap) stops the loop with `S.halted` and state `LOOPS` when `S.loops` reaches the cap.
- **FPS pill** (`.sob-fpsrow` in the session card, Simple and Advanced): `fpsState(state, t)` / `fpsLine(state, t)` print `fps 60 · ok`, `fps 18 · low 1.2 s`, `fps 14 · lag 4.0 s · backoff x2` or `fps — · guard off / waiting`, with tone classes `ok`/`warn`/`bad` and `data-code`, `data-fps`, `data-backoff`. The loop line also carries `data-full` and `data-backoff`.
- **Sustained-low lag backoff**: the frame sampler tracks how long the rate stays under `lagMinFps`; after `lagHoldMs` (3000 ms) `S.lagBackoff` arms (log `lag guard: N fps for X s, input rate backed off x2`) and `inputInterval(hz, backoff, factor)` doubles the think, perceive and steer intervals until the rate recovers.
- **Full auto row**: `full auto` check row in the play section (saved in `sl.ui`); the lag guard tooltip names the hold time and backoff factor.
- Tests: `tests/features635.test.js` (8 checks: full auto line, classic line, backoff, fps pill, input intervals, tick gates, paint wiring) and `tools/browser-e2e.js` blocks 10k (full auto line + fps pill in the real DOM) and 10l (the real frame loop presses Play Again from the menu with no live race first). `tests/features634.test.js` paint pin and the full-auto-off cases in `tests/boot.test.js` / `tests/features630.test.js` updated. Renders regenerated at 1920/1440/1366/1280/1024/390.

## 6.34.0 - 2026-12-20

- **Endless loop line** (`.sob-loop` in the session card): `loopState(state, t)` and `loopLine(state, t)` read the rejoin count and the current phase and print `loop 3 · live`, `loop 3 · menu`, `loop 3 · menu · rejoin in 1.2 s` (later of auto join and auto restart wins) or `loop 3 · stopped: daily budget` / `stopped: size cap`. Tone classes `ok`, `warn`, `bad`; attributes `data-code`, `data-loops`. Every click from auto join and auto restart adds one to `S.loops`.
- **Update check every 10 minutes**: besides the check on open and on focus, `checkUpdate(false)` now also runs on a 10-minute timer; the pill, the short changelog and the verified download still appear only when a newer release exists.
- Tests: `tests/features634.test.js` (6 checks) and `tools/browser-e2e.js` block 10j (live, countdown, stop reason, tone classes); renders regenerated at 1920/1440/1366/1280/1024/390.

## 6.33.0 - 2026-12-19

- **Boost budget line** (`.sob-boost`, session card): `boostBudget(log, windowMs, duty, t)` adds the logged bursts inside the rolling window against the duty cap (`boost 3.5s / 20s · 34% cap · 3.3s left`, or `· held` once the cap is full; the line turns red), using the same `boostLog`/`boostDuty`/`boostWindowMs` the planner uses. Attributes `data-used`, `data-cap`, `data-left`, class `full`.
- Fix: edge guard now always returns the inward heading (`edgeSteer` returned a candidate heading within 0.6 rad of inward, which made the boot test flaky on Node 22 CI).
- Tests: `tests/features633.test.js` (6 checks) and the `browser-e2e` block 10i (spent, window, cap, left/held, full flag).

## 6.32.0 - 2026-12-19

- **Last 14 days strip** in the records card (`.sob-lastbars`, advanced mode): `lastDays(daily, todayKey, 14)` builds fourteen local-day rows oldest first (runs, best, last, `null` last when not saved), `paintLast14()` draws one `.sob-lbar` per day with the bar height scaled to the best day (win/loss classes, today outlined `.rec`) and a hover title `YYYY-MM-DD · N runs · best X · last Y`. `lastDaysLine(rows)` prints `last 14 days · P/14 played · best N (MM-DD) · avg last X` or `last 14 days — no runs`. Pure helpers exported on the debug hook.
- Tests: `tests/features632.test.js` (5 checks) and the `browser-e2e` block 10h (14 bars, played count, win class, best bar, line and title). Version 6.32.0 in the userscript header, `VERSION`, `package.json`, `slither-wraith.meta.js` and `SHA256SUMS.txt`.

## 6.31.0 - 2026-12-18

- **Records card**: `.sob-records` (advanced mode) counts the saved runs that beat every run saved before them (`recordsOf`), the last record's length and jump over the average before it (`+82% vs avg`), how many runs came since the last record, and the longest gap between two records (`recordsLine`), with a bar list of the last ten runs where the record bars carry `.rec`. Pure helpers `recordsOf` and `recordsLine`, exported in the debug hook.
- `tests/features631.test.js` (3 checks) pins the record walks, the empty/single/falling states and the line text; `tools/browser-e2e.js` paints the card with a four-run history and checks the cells, bars and line; `docs/renders/` regenerated at 1920/1440/1366/1280/1024/390 (`node tools/browser-e2e.js --shots`).

## 6.30.0 - 2026-12-18

- **slither.com/io and the update fix**: the script and manifest match `slither.io`, `www.slither.io`, `slither.com` and `www.slither.com`; the domain check now loads all four hosts and the real `http://slither.com/io` path. The update check asks `api.github.com/repos/ezurinho/slither-wraith/releases/latest` first (CORS `*`), then raw `main` meta, then the release asset URL, because GitHub release asset URLs send no CORS header in browsers. The pill shows only when the tag is newer than this build.
- **Verified download**: the download link fetches with up to three tries (a retry after a partial body asks for the rest with a Range header), checks the SHA-256 against the release `SHA256SUMS.txt` served from raw GitHub and saves the file through a Blob link. A pure JS SHA-256 runs on plain http pages where `crypto.subtle` is absent. Any failure opens the GitHub asset page instead.
- **Minimap**: a 140x140 canvas in the HUD with the arena wall circle, you at the centre, enemies (amber, red inside 320 px) and food. Pure helpers `minimapView` and `minimapPoint`; toggle `minimap` (on by default) in the play rows.
- **Session summary card**: `.sob-sesscard` shows runs, best, time on this page, kills and mean length of the saved runs (`runs 3 · best 1,200 · time 1:00 · kills 2 · avg 1,000`), with `session —` when empty. Pure helpers `sessionSummary` and `sessionSummaryLine`.
- **Auto restart**: `auto restart` (on by default) presses Play Again after a random 0.8-2.2 s wait on the menu; when it handles the menu, auto join stands down. `tests/features630.test.js` and `tools/domains-check.js` pin all of it.

## 6.29.0 - 2026-12-18

- **Kills per minute**: a line under the session card shows the kill pace of this page load: `3.0 kills/min · 90.0 kills/hh` from the session kills over the elapsed session time. Zero kills or no time yet reads `kills —`.
- `tests/features629.test.js` pins the helpers, the edge cases and the painted line; `tools/browser-e2e.js` checks it in headless Chrome.

## 6.28.0 - 2026-12-18

- **Survival record from the saved runs**: a line under the session card shows the longest run time and the mean run length of the last saved runs (`S.runsLog`), e.g. `best time 4m 12s · avg length 900`. With no saved runs it reads `best time — · avg length —`. Pure helpers `bestTimeLine`, `surviveStats` and `surviveLine` (exported in `dbg`); the line is `.sob-survive` with `data-best-ms`, `data-avg-len` and `data-runs`. It stays visible in Simple mode.
- `tests/features628.test.js` pins the helpers, the edge cases and the painted line; `tools/browser-e2e.js` checks it in headless Chrome.

## 6.27.0 - 2026-12-18

- **Score rate of the last run**: a line under the session card shows the pace of the last run: `6.0 K/min · 180.0 K/hh` below 40K/min, `1350.0 K/hh` (K per half hour, the NTL pace unit) at 40K/min and above, and K/min only for runs under a minute. Pure helpers `rateKMin`, `rateHalfHour` and `rateLine` (exported in `dbg`); the line is `.sob-rate` with `data-kmin`, `data-khh` and a `fast` class at 40K/min or more. It stays visible in Simple mode and resets with `reset runs`.
- `tests/features627.test.js` pins the helpers, the edge cases and the painted line; `tools/browser-e2e.js` checks it in headless Chrome.

## 6.26.0 - 2026-12-18

- **Simple / Advanced panel mode**: a `simple`/`advanced` button in the panel header (`.sob-mode`) flips the panel. Simple is the default and keeps the essentials: start/stop, presets, diagnostics, session, today goals, weekly recap with the delta chip and the footer. Advanced shows every card, slider and the config box (`data-adv` nodes). The choice is saved in `sl.ui` (`mode`), carried by config export/import, and reset defaults returns to simple. The advanced body fades in with a 180 ms opacity and translate keyframe (`sob-mode-in`), off under `prefers-reduced-motion`.
- **Update pill only when newer**: `#sob-upd` now hides (`display:none`) when the check says `ok` (up to date) or `err` (check failed). It shows only on `new` (a newer release exists), with the download link and the one-line note.
- `tests/features626.test.js` pins the source contract, the toggle and saved mode, the `data-adv` split, reset/import, and the update pill visibility on ok, err and new. `tools/browser-e2e.js` checks the mode toggle in headless Chrome and writes `panel-simple-1920x1080-carbon.png`, `panel-advanced-1920x1080-carbon.png` and `panel-simple-390x844-carbon.png`.
- Docs: README and `docs/PANEL.md` describe the mode button and the hidden update pill.

## 6.25.0 - 2026-12-17

- The **this week vs last week** chip now also shows the played-time delta and the best-length change: `vs last week · runs +2 (+50%) · time +4m 10s · best 72 → 98` (`best 72` when equal, `0s` when neither week has a duration). New helpers `deltaSpan`, `weekDeltaTime` and `weekDeltaBest` (exported in `dbg`), new data on the chip: `data-diff-ms`, `data-best-now`, `data-best-before`; the 180 ms `sob-delta-in` pop and the `prefers-reduced-motion` rule are unchanged.
- `tests/features625.test.js` pins the source contract, the duration and best formatting, the line for same runs / fewer runs / bare records / empty week, and the painted attributes; `tools/browser-e2e.js --shots` seeds an earlier week, asserts `data-diff-ms`, `data-best-now`, `data-best-before` and the chip text at 1920/1440/390, and regenerates `docs/renders/panel-week-*`; 91 unit tests total.
- Docs: README and `docs/PANEL.md` describe the time and best parts of the chip.

## 6.24.0 - 2026-12-17

- New **this week vs last week** chip in the weekly recap card (`.sob-week-delta`, `.sob-delta-arrow`, `.sob-delta-text`): `weekDelta(daily, todayKey)` adds the seven local days before the current seven and the chip shows the run delta, the percentage and an arrow (`vs last week · runs +2 (+50%) · this week 6 vs 4`). `up`, `down` and `flat` classes colour it; when last week has no data the chip reads `vs last week — no earlier week yet` instead of inventing a zero.
- The chip animates its change with a 180 ms opacity and translate keyframe (`sob-delta-in`), disabled under `prefers-reduced-motion`, and still follows the dark default and the RGB accent.
- `tests/features624.test.js` pins the source contract, the delta math (up, down, flat, junk, empty) and the painted chip; 86 unit tests total.
- Docs: README and `docs/PANEL.md` describe the chip.


## 6.23.0 - 2026-12-17

- New **weekly recap** card (`weekly recap`, `.sob-week`, `.sob-week-line`): the last seven local days from the saved daily totals: days played (`n/7`), runs, best day, current streak and best streak, all from `weekRecap(daily, todayKey)` and the `weekRecapLine` summary. A `copy recap` button copies the one-line recap.
- `tests/features623.test.js` pins the source contract, the recap math (empty, one day, a gap, a seven-day streak, junk fields), the painted card and the copied line; 83 unit tests total.
- Docs: README and `docs/PANEL.md` describe the weekly recap card and the test count.

## 6.22.0 - 2026-12-17

- New **visible update pill** in the footer of every panel (`.sob-upd-pill`, `#sob-upd`): it sits outside every collapsible card, shows `check update`, `checking`, `up to date`, `update vX.Y.Z` or `retry update`, and is a real link when a newer release exists.
- The pill reads `https://api.github.com/repos/ezurinho/slither-wraith/releases/latest` once per release per six hours, keeps a `{v, at}` stamp so a stamp from an older version cannot hide the pill, and a click re-checks immediately.
- A newer release adds **one short changelog line** under the pill (`.sob-note.on`, first bullet of `body`) and a **download link** (`.sob-upd-get`) to `releases/download/vX.Y.Z/slither-wraith.user.js`.
- Fixed while testing: the footer HTML lost the `+` before the note `<div>`, so `#sob-upd-note` never mounted in a real browser; the boot test mock now implements `removeAttribute`/`hasAttribute` like the DOM and `paintUpdate` falls back to `href = ""` when a minimal DOM lacks `removeAttribute`.
- Tests: `npm run check` 80/80 (boot footer test asserts the pill, note and download link for v7.0.0).
- Docs: README and `docs/PANEL.md` describe the pill and the 80-test count.

## 6.21.0 - 2026-12-16

- New **steer trace** card (`.sob-trace`, `steer trace`) under health: records the last planner decision in `S.trace` and a bounded reason-change mix in `S.traceLog` (max 24). It shows the reason (`escape`, `hunt`, `food`, `roam`, `hold`, `bait`, `shield`, `cluster`, `cruise`, `fallback`, `anti-stuck`), the chosen turn in degrees, `scored` candidates, `rejected` count, `margin`, `danger`, `reward`, a one-line `why <reason> · <turn> · N rejected` headline and `recent N · reason count ...`; **reset trace** clears both. Junk values are clamped or fall back to `cruise`/empty, and the card exposes `data-reason`, `data-deg`, `data-scored` and `data-rejected`.
- Fixed the narrow layout: the final `@media (max-width:560px)` rule now overrides the wide panel so the sheet and trace grid stay inside 390 px, with a two-column trace grid.
- Sources compared: SlitherAI's assisted autopilot and offline tests (https://github.com/humaidan/slither_bot), Slither Pro's paid AI/HUD (https://chromewebstore.google.com/detail/slither-pro-game-mods/enmfiochppnjpbfjfadankojkcngpgjm), and Hoobs Slither Mod's polar threat radar (https://github.com/iteacher/slither-bot). None shows a local, bounded explanation of the planner's chosen heading and rejected candidates, so the trace stays local and derived from the live planner.
- Tests: `tests/features621.test.js` adds 3 tests (80 unit tests total) for the source contract, trace sanitizing/paint/reset and the real anti-stuck/normal planner path; `tools/browser-e2e.js` drives reset and the steer trace card and adds 1440x900 and 390x844 renders plus fit checks. `SHA256SUMS.txt` now covers `slither-wraith.user.js` and `slither-wraith.meta.js` on LF.
- Docs: README and `docs/PANEL.md` map the steer trace card, reset, data attributes and the 80-test count.

## 6.20.0 - 2026-12-16

- New **run timeline** strip above the run history rows (`.sob-runbars`): up to ten saved runs, oldest to newest, each `.sob-rbar` scaled to the longest run, coloured by cause and marked `.best` for the longest. Every bar carries `data-cause`, `data-len`, `data-best`, a range tooltip with length, cause, duration and time, and an aria-label. A `.sob-runline` line reads `last 3 · longest 3,000 · median 2,000`, and an empty log says `no runs yet` / `last 0 runs` instead of inventing bars. Pure `runTimeline()` helper exposed in `dbg`.
- New **goal completion history** in the session goal card: `.sob-sgoal-hist` reads `done 0` or `done 2 · last length 2,000 · 14:05` (date added when the last completion was on another local day), persisted in `sl.goalhist` as `{ count, lastAt, lastMode, lastTarget }`. A reach adds exactly one count per arm via `recordGoalDone()`; `reset goal` re-arms the alert without clearing the count; bad JSON or junk fields read as zero. The card exposes `data-goal-done`.
- Sources compared: Slither Pro's death recap and live HUD (https://slitherpro.xyz/), NTL MOD's movable ping/fps histogram (https://ntl-slither.com/slither/modhelp.php), and Slither Bot's session recorder stats (https://github.com/humaidan/slither_bot). None of them keeps a flat per-run bar strip with a median or a persistent session-goal completion count, so both stay local and derived only from saved runs.
- Tests: `tests/features620.test.js` adds 3 tests (77 unit tests total) for the source contract, `runTimeline()` ordering/scaling/median/empty states and the painted strip, and the one-count-per-arm goal history with reset re-arm and junk sanitizing. `tools/browser-e2e.js` drives the real timeline bars and the persisted goal history line.
- Docs: README and `docs/PANEL.md` map the timeline strip, the goal history line, `data-goal-done`, `sl.goalhist` and the 77-test count.

## 6.19.0 - 2026-12-16

- New **sound cues** (off by default, `sound`): short synthesized Web Audio tones with no audio files: a falling two-tone when a run ends (`death`), a rising two-tone when the session goal is reached (`goal`) and one soft tick when the nearest enemy head is closing in (`danger`, edge-triggered with a 3 s cooldown). The AudioContext is created lazily on the first cue and resumed if suspended; a missing Web Audio constructor fails quietly. Cues sound only when the toggle is on, and `cue volume` (`soundVol`, 0-100%, default 50%, slider in tuning) scales them. The **sound cues** row in play saves the choice and the **test sound** button in the play header plays the goal cue once, confirming `cue played` or `no audio` in the footer.
- New **session goal ETA** line (`.sob-sgoal-eta`): time mode shows the remaining clock (`eta 10:00`); length mode reads the growth rate from the 2 s length history (`S.hist`) and shows `eta 1:24 · 50/s` only after eight samples (14 s) with a positive gain, else `eta —`; a completed goal shows `eta 0:00` and turning the card off shows `eta —`. No invented rates.
- Tests: `tests/features619.test.js` adds 4 tests (74 unit tests total) for the source contract, cue tone shapes, the saved row, lazy AudioContext, volume slider and junk clamping, death/goal/danger triggers with the cooldown, and the ETA math and painted card. `tools/browser-e2e.js` drives the real sound cues row, test sound button, AudioContext cue and the eta line, and `--shots` regenerates the 1920/1366/1280/1024 renders. `npm run build`, `npm run check`, `npm run test:e2e -- --shots` and `npm run test:domains` pass.
- Docs: README and `docs/PANEL.md` map the sound cues, `cue volume`, `sound` / `soundVol`, the ETA line and the 74-test count.

## 6.18.0 - 2026-12-16

- New **copy summary** button in the insights header (`copy summary`): copies a single plain-text line with saved lifetime totals (`runs`, `best`, `avg` length, `time`, `kills`), the current `focus` cause with its tip and today's `runs` and time (`slither 6.18.0 · lifetime 4 runs · best 2,000 · avg 1,500 · time 2:00 · kills 0 · focus wall (raise clearance) · today 4 runs · 2:00`). Empty data prints zeros and `focus none`; it never divides by zero or invents values. Uses the clipboard API when available and falls back to a hidden textarea, confirming `copied` or `no copy` in the footer.
- `statsLine(list, life, daily, when)` is pure and exposed in `dbg` so the unit test pins its exact text with fixed inputs; `tests/features617.test.js` adds 1 test (70 unit tests total) for the line, empty state and the real button click.
- Docs: README and `docs/PANEL.md` map the button and the 70-test count.

## 6.17.0 - 2026-12-16

- New **session goal** card (`session goal`): pick **length** (peak length, default 5,000, 500-100000 in steps of 100) or **time** (default 15 minutes, 1-240) with flat mode buttons and an editable number input; the mode and target save in `sl.ui` (`sessionGoal`, `goalMode`, `goalLen`, `goalTimeMin`). A flat bar and `current / target` readout track the page session, `.sob-sgoal` exposes `data-mode`, `data-current`, `data-target`, `data-progress`, `data-reached` and `data-on`, and the **session goal** row turns it off and saves.
- New **one-shot goal alert**: when the target is reached the `.sob-goal-alert` banner slides in at the top centre (`length goal · 5,000 reached` or `time goal · 15 min reached`), the diagnostics pill shows `goal done`, and clicking the banner dismisses it for that goal. **reset goal** clears progress, starts a length reset from the snake's current size so it cannot fire twice in the same life, and re-arms the alert; editing the mode or target also re-arms it.
- Tests: `tests/features617.test.js` adds 4 tests (69 unit tests total) for the source contract, length mode progress/one-shot dismiss/reset/re-arm, time mode through the real mode button and number input with clamping and persistence, and junk sanitizing plus config export/import. `tools/browser-e2e.js` drives the real card, alert, dismiss, reset and time mode in headless Chrome and now disables the frame loop while checking the anti-stuck pill so `--shots` runs are deterministic; renders regenerated.
- Docs: README and `docs/PANEL.md` map the card, alert, config keys, diagnostics pill and new test count.

## 6.16.0 - 2026-12-16

- New **kill counter**: an enemy head that vanishes while its last sample sits on our body (any own body point or the head, within `ownRadius + enemyRadius + 12`) counts one kill and is never counted twice. Kills show in the session card (`kills`), the lifetime card (`kills`, persisted in `sl.life.kills`) and reset with `reset runs` / `reset lifetime`.
- New **death recap** (`.sob-recap`): when a life ends a flat card slides in for 6 s at the bottom centre with the final length, peak, kills, duration and cause (`died · wall` / `ended · menu`), a `new best` badge when the life beat the saved best, and click-to-dismiss. It follows the active theme.
- New **death mark on the radar**: the last death spot is drawn as a small red cross while it sits inside the radar window.
- New **saved panel position**: dragging the header stores `sl.panel` `{ left, top }`; the position comes back on reload, is clamped to the viewport and re-clamped on resize; junk values fall back to the default top-right dock.
- Tests: `tests/features616.test.js` adds 5 tests (65 unit tests total) for the source contract, kill credit (body hit, dead flag, far death, closed run, junk counter), the recap card/new best/reset/old save, the radar death mark and the saved/clamped/junk panel position. `tools/browser-e2e.js` drives the real recap, lifetime/session kills, panel drag + reload restore and the 1024x768 fit; `--shots` adds `page-1024x768-carbon.png` and `recap-1366x768-carbon.png` and refreshes the other renders.
- Docs: README and `docs/PANEL.md` map the kill counter, the recap card, the radar death mark, `sl.panel` and the new test/render counts.

## 6.15.0 - 2026-12-16

- New **insights** card (`insights`): averages the saved runs into **avg length** and **avg time**, adds a **trend** of the newest half against the older half (needs four runs, `up`/`down` colour, `data-runs` and `data-trend`) and a **focus** line naming the cause that ends most runs with the setting to adjust (`wall` -> raise clearance, `enemy` -> keep the boost gap, `menu` -> turn on auto join). Its **export json** button downloads `slither-stats-<yyyymmdd>.json` (`version`, `exportedAt`, `lifetime`, `daily`, `runs`).
- New **cause filters** on **run history**: four flat `.sob-filter` buttons (`all`, `wall`, `enemy`, `menu`) with `data-filter` and `aria-pressed` narrow the rows; an empty cause shows `no <cause> runs yet` and **clear history** resets to `all`.
- Tests: `tests/features615.test.js` adds 5 tests (60 unit tests total) for the source contract, `insightsOf` averages/trend/focus guards, `statsJson` shape, the painted card + JSON download and the filter/empty/reset flow. `tools/browser-e2e.js` drives the real insights card, JSON export, cause filters and the 1280x800 fit; renders regenerated (`--shots`).
- Docs: README and `docs/PANEL.md` map both cards, the JSON shape and the 60-test count.

## 6.14.0 - 2026-12-16

- New **boost guard** (on by default): a new boost is held back while the nearest fresh enemy head is inside the **boost gap** (`boostSafe`, default 260 px, slider 100-600), a live burst is dropped when a head closes inside 60% of the gap, and an escape boost is always allowed. A `boost guard` pill shows in diagnostics while the guard holds a boost, and the **boost guard** row turns it off and saves. Stale head samples never hold a boost back.
- New **farm boost** row (off by default): spends a normal boost burst on a dense food cluster (`S.cluster.strength >= 0.55`) while the water is clear (`threat < 0.25`), so the turbo is used on energy trails while farming.
- New boost tuning sliders in the panel: **boost gap** (`boostSafe`), **boost duty** (`boostDuty`, 5-100%) and **boost min size** (`boostMinSize`, 0-2000), saved, clamped and reset with `reset defaults`.
- Tests: `tests/features614.test.js` adds 5 tests (55 unit tests total) for the source contract, the guard hold/escape/open-water/stale paths, the live-burst drop band, farm boost and the rows/sliders/clamps/pill. The 6.13 contract test now checks the version pattern instead of pinning 6.13.0. `tools/browser-e2e.js` drives the real boost sliders, rows and pill and `--shots` adds `panel-tuning-1366x768-carbon.png`. `npm run build`, `npm run check`, `npm run test:e2e -- --shots` and `npm run test:domains` pass.
- Docs: README and `docs/PANEL.md` map the guard, farm boost, the three sliders and the new config keys.

## 6.13.0 - 2026-12-16

- New **today** card: three saved daily goals (`goalRuns` 10, `goalBest` 8,000, `goalMin` 20) with flat bars and **reset today**; finished runs add real runs, best length and play time to `sl.daily` by local date (last 14 days survive reloads) and a live run counts towards best and minutes. Seven `.sob-bday` columns chart the last week against the runs goal, with date/runs/best/time tooltips. New sliders: `daily runs`, `daily best`, `daily minutes`.
- New **danger alert**: when the nearest enemy head is closer than the selectable `danger distance` (`warnDist`, default 300 px, 100-600 slider) the HUD shows `enemy N px · near`, turns red with `· closing` when the gap shrinks faster than 20 px/s, adds the `danger N` diagnostics pill, a warning ring on the radar and a ring around that enemy; stale samples or the **danger alert** row hide it. HUD exposes `data-near` and `data-near-state`.
- New **health** card: measured `fps avg` / `fps min` from the last 60 one-second frame counts and `ping avg` / `ping max` / jitter from up to 16 local favicon probes, with a `good` / `fair` / `poor` / `waiting` grade, missed-probe count and **reset health**. No synthetic values.
- Fixed: enemy heads are cleared on death/menu so the radar and danger badge cannot keep stale dots.
- Fixed: `tools/build.js` normalizes CRLF before hashing, so a Windows checkout and the Linux CI runner write the same `slither-wraith.meta.js` and LF artifact hash in `SHA256SUMS.txt`.
- Tests: `tests/features613.test.js` adds 6 tests (50 unit tests total) for daily storage, 14-day cap, junk days, goal rows/bars/reset, slider clamps, danger alert states, and health grade/reset. `tools/browser-e2e.js` drives the real today card, goal sliders, danger alert row/badge, health card/reset and asserts the panel fits at 1280x800; `--shots` now writes 1920/1366/1280 renders plus `panel-cards-1366x768-carbon.png` and `panel-bottom-1366x768-carbon.png`. `npm run check`, `npm run test:e2e`, `npm run test:domains` (15 rows on both domains) and `--shots` pass.
- Docs: README and `docs/PANEL.md` map the three features, `sl.daily`, the new config keys and the 50-test count.

## 6.12.0 - 2026-12-16

- New **run history CSV export**: a `export csv` button in the run history card downloads the saved runs as `slither-runs-<yyyymmdd>.csv` (`cause,at,len,peak,ms`, one row per saved run, ISO-8601 time, `text/csv`), and the footer confirms with `exported` or `no export`. Junk rows degrade to `enemy` and zeros instead of failing, and an empty history still writes the header row.
- New **clearance** slider in the tuning section: it drives `padExtra` (0-240 px, default 26) and is saved like any other setting, so the safety pad around the head can be widened without editing the config JSON. The sanitizer now clamps `padExtra` to 0-240 up from 0-80; the turn radius still wins when it is larger.
- The 6.11 snapshot test now normalises CRLF before hashing, so a Windows checkout matches the pinned LF sha256 and `npm run check` passes as-is.
- Tests: new `tests/features612.test.js` checks the CSV header and rows, junk rows, the export button downloading a `text/csv` blob named by day, and the clearance slider driving/saving `padExtra`, clamping out-of-range values and following `reset defaults`. The browser e2e drives the real clearance slider and the real `export csv` button (blob type, name and text). `npm run build`, `npm run check` and `npm run test:e2e` pass.
- Docs: README and `docs/PANEL.md` map the CSV export, the clearance slider and the widened `padExtra` range.

## 6.11.0 - 2026-12-16

- New **anti-stuck recovery** (on by default, 1.2 s window, 1.8 s hold, both tunable and saved): when the head makes no net progress for 1.2 s the planner locks one escape heading (toward open water, or away from the origin if no escape is found), stops boosting, shows the HUD state `UNSTICK` and an `anti-stuck` pill in diagnostics, and counts recoveries. The **anti-stuck** row in play turns it off and on and saves the choice. Works on both `slither.io` and `slither.com/io`.
- New **dual-domain support**: `@match` now covers `slither.io`, `www.slither.io`, `slither.com` and `www.slither.com`; slither.com/io serves the same start page. Each root exposes `data-host` with the stripped hostname.
- Tests: new `tests/features611.test.js` checks the four `@match` lines, the live start-page snapshots (same 14449-byte page, sha256 `86a86bb…5643`), slither.com host detection, the anti-stuck row/defaults/save, pinned-snake detection, escape heading lock, boost cutoff, pill and row off/on. The headless browser e2e now freezes the snake and drives the real anti-stuck row and pill; `npm run test:domains` drives the real start-page snapshots of both domains in headless Chrome.
- Docs: README, `docs/PANEL.md` and the build section map anti-stuck, both domains, `stuckMs` / `stuckHoldMs` and the new `test:domains` script.

## 6.10.0 - 2026-12-15

- New **config export/import** card (`config`) at the bottom of the panel: `export` writes the live settings as pretty JSON into a small textarea and copies it to the clipboard when the browser allows it; `import` loads whatever JSON sits in the box, merges it over the defaults, runs the same sanitizer as a reload and saves it. Missing keys fall back to defaults, `dark` still maps to `carbon`, out-of-range numbers are clamped, and broken JSON shows `bad config` without touching the current settings.
- New **causes** line under the lifetime card: the saved runs are counted by what ended them (`causes wall 3 · enemy 5 · menu 2`) in `sl.life.causes`, so the lifetime totals say where the lives go. Older saved lives without `causes` load as zeros; `reset lifetime` clears the breakdown with the rest of the card.
- Tests are line-ending tolerant now: `tests/*.test.js` normalise CRLF before the source regex checks, so a Windows checkout passes `npm run check` as-is.
- Docs: README and `docs/PANEL.md` map the config card, the causes line and the extended `sl.life` shape.
- Tests: 36 unit tests (new `tests/features610.test.js`: export/import round-trip, partial merge, clamping, `dark` alias, junk refusal; cause counts, persistence, legacy lives and reset) and the browser e2e drives the real config card (export, import, bad config, box and skin sync) and the causes line in the lifetime card. `npm run build`, `npm run check` and `npm run test:e2e` pass.

## 6.9.0 - 2026-12-15

- New **flat theme picker** in the panel header: six skins, `carbon` (default), `ember`, `moss`, `tide`, `light` and `rgb`. Every dark skin has its own flat palette with one accent and no gradient; `rgb` keeps its animated hue and holds teal under reduced motion. The choice is saved and restored after reload; `dark` is accepted as an alias for `carbon`.
- New **run history**: the last ten finished runs (length, cause `wall` / `enemy` / `menu`, duration and local time) are saved in `localStorage` under `sl.runs`, drawn as `run history` rows in the panel, and cleared with `clear history`. A `last 1.2k · 0:12 · enemy` pill joins the diagnostics row for the newest run.
- New **lifetime stats**: `best ever`, `total runs` and `played` are saved in `sl.life`, come back across reloads and reset with `reset lifetime`; the session cells above are untouched by that reset.
- New **hunt assist** row (off by default): adds an intercept heading toward a smaller enemy head, leading it by its own speed, plus two shoulders as planner candidates and a weighted bonus. It stays silent near the wall or while the lag guard is up and shows a `hunt assist` pill while it leads a target.
- New **value food** row (on by default): squares the orb size in the food, top-food and cluster scores, so larger orbs pull harder than pellets.
- Panel labels are now lowercase in the source as well as on screen (`boost`, `radar`, `edge guard`, `value food`, `hunt assist`, sliders, `reset defaults`, `stop` / `start`). Session and new cards reuse the same flat cells.
- Docs: `docs/PANEL.md` maps the panel, hotkeys, storage keys and config keys; README embeds the fresh 1920 render; `picker-1366x768-carbon.png` is added to `docs/renders`.
- Tests: 33 unit tests (new `tests/features69.test.js`: hunt assist lead/guards/row, value food weights and cluster pull, history cap/persistence/lifetime/clear buttons; boot tests cover the six-skin picker, saved skins and `dark` alias; panel contract updated) and the headless browser e2e drives the picker, rows, history/lifetime/pills and labels. `npm run check`, `npm run test:e2e` and `node tools/browser-e2e.js --shots` pass.

## 6.8.0 - 2026-12-15

- New **Food cluster** (on by default, weight 10): the planner measures a weighted direction toward the densest side of the food within 620 px, adds that heading and two shoulders to the candidate set, and scores alignment with it by coherence strength (a scattered field adds nothing). The **Food cluster** row turns it off and saves the choice.
- New **Spawn shield** (on by default, 1.8 s after a respawn): while the shield is up the planner adds the heading directly away from the nearest enemy head with a strong bonus, so a fresh snake does not fly into a body before it can turn. A `spawn shield` pill shows in diagnostics and the **Spawn shield** row turns it off.
- Tests: two new unit tests (cluster direction, strength, plan heading and row; shield direction away from a head, plan heading, pill and row, expiry) and the browser e2e drives both rows in headless Chromium, proves `S.cluster` is built from a dense food side and cleared when off, and proves the shield pill shows in the spawn window and is saved. 30 unit tests pass, renders at 1920x1080 and 1366x768 and the RGB proof regenerated.
- The update-note test uses tag v6.9.0 because 6.8.0 is now current.

## 6.7.0 - 2026-12-15

- New **Edge guard** (on by default): inside the last 6% of the arena radius the planner ignores food and prey, turns the head straight toward the centre and locks that escape side; boost is blocked in the band. A red `edge guard` pill shows in diagnostics and the **Edge guard** row turns it off, saved like any other choice.
- New **Lag guard** (on by default, 24 fps floor): when the measured frame rate drops below the limit, boost stops and the safety pad used by the collision model grows by 25%, so late samples get more room. A `lag guard · N fps` pill shows the rate; the **Lag guard** row turns it off.
- Diagnostics pills now ease in and out with a 150 ms transform/opacity transition, cut under reduced motion.
- Tests: two new unit tests (edge band turns the plan to the centre and hides the pill when off; lag guard grows the pad by a quarter and shows the pill) and the browser e2e now drives the real rows in Chromium and proves `window.xm` turns inward near the wall. 27 unit tests pass, renders at 1920x1080 and 1366x768 regenerated.
- The update-note test uses tag v6.8.0 because 6.7.0 is now current.

## 6.6.0 - 2026-12-15

- New **session run stats** in the panel: when a life ends (back to the menu, or the snake stops moving for 2.5 s) the script counts the run, keeps the last length and the best length of the session, and a **reset runs** button clears the three cells. A life is counted once, not on every frame.
- New **wall warning**: the diagnostics row shows a pill with the distance to the arena wall (`wall 1.5k`) once the snake is inside half the arena radius, amber near the edge and red when very close. The threat radar draws the arena wall circle when it enters the radar window, so the edge is visible before it kills.
- Tests cover the run counters, the reset button, the wall pill at three distances and the radar wall arc; the browser e2e checks the wall pill in the live page and the run cells after a death, then the reset button.

## 6.5.0 - 2026-12-15

- New **RGB skin**: the theme button now cycles dark, light and rgb, and the rgb skin animates a registered hue (`--sl-hue`, 9 s linear) so the border, title, buttons and dots change colour for real while the panel is open; it is saved like any other choice. Under reduced motion the hue stays fixed at teal.
- New **threat radar** in the HUD: a small local map drawn every tick with you as an arrow turned to the cursor heading, enemies as amber dots (red inside 320 px), food as dim pixels, and a range ring that follows `senseRadius`. A **Radar** row in the panel turns it off and is saved.
- The update badge is now a pill button and shows up to two lines of the release notes under it instead of one.
- Tests cover the three-theme cycle, the rgb palette and keyframes, the radar drawing and its row, and the two-line note.

## 6.4.0 - 2026-12-15

- New **Auto join** (on by default): after a death the script waits 1.4-3.8 s and
  then presses the Play Again button once, so the next game starts without a
  manual click. The first game still starts by hand; the diagnostics row shows
  `game menu · join N.Ns` while it waits, and the **Auto join** row turns it off.
- The play button is found through `#playh .btnt` (the current slither.io start
  screen), then `#startbutton`, `#playagain` and `.btnt.sadg1` as fallbacks.

## 6.3.0 - 2026-12-15

- Fix: the panel and the HUD were hidden on load because stealth was on by
  default, so the script looked dead. Stealth is now off; the chip shows
  `wraith` instead of a dot when it is on.
- Fix: closing the panel no longer hides the HUD and the stats strip; the
  **Stats strip** row owns them.
- Fix: a halt (daily budget or size cap) survived START. START now clears
  today's budget, so the bot really restarts.
- New diagnostics row: `game menu/live/waiting`, `inject ok` and `run ok` /
  `halted`, so a silent failure is visible.
- Any boot error paints a chip with the message instead of failing silently.
- Wider panel (300 px), taller controls, one clear step between sections and
  160 ms hover/press on transform and opacity; reduced motion still wins.
- Tested on a local replica of the real page and game script: the panel boots,
  the bot steers (`xm`/`ym` move) and the diagnostics read `game live`.

## 6.2.0 - 2026-12-15

- New **peak** cell in the stats strip: the longest length of the current
  session. It stays on the best value when the body shrinks and resets when a
  new spawn starts the session clock, so it matches `session 0:00`.
- The strip cells lift and press in 160 ms transform/opacity with tabular
  numbers, and the hide control is a real button with a focus ring and an
  aria label. Reduced motion still turns the motion off.
- Tests cover the peak cell in `tests/boot.test.js` and the strip polish in
  `tests/panel.test.js`.

## 6.1.0 - 2026-12-14

- Dark first: the palette lives in CSS variables, a fresh install starts in
  carbon and the panel header has one `light` / `dark` toggle saved with the
  rest of the settings. Every surface repaints at once.
- New stats strip: fps, ping to the page origin, length and rank, with a
  close button and a **Stats strip** row in the panel.
- New safe steering assist with arm and disarm: it only moves the cursor
  toward the escape heading while the autopilot is off, never presses or
  boosts, and a real mouse move over the game disarms it.
- The update badge shows the first line of the release notes under it.
- Lowercase labels, depth on a raised surface, 1 px borders, 140 ms
  transform/opacity motion and a `prefers-reduced-motion` guard.

## 6.0.1 - 2026-12-13

- Publish the script as **Slither Wraith**.
- Add `@updateURL` and `@downloadURL` pointing at the release assets.
- Add a footer version link and a six-hour release check. A newer tag turns the
  link into **update vX.Y.Z**; a failed check stays silent.
- Add the build that keeps the meta file and `SHA256SUMS.txt` in sync, the
  metadata tests and the release workflow.

## 6.0.0

- Predictive body model, cut engine, human input model, session budget and
  telemetry.
