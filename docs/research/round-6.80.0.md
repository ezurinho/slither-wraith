# Round 6.80.0 - header and workflow safety, whitespace clean-up, time-decayed caution and recent trend

Date: 2026-12-30. Scope: keep improving the slither-wraith repo agent as asked
by Esteban: the agents must work really well and each round keeps improving
them. The agent still has no LLM and is not a chatbot. It runs OBSERVE ->
DECIDE -> ACT -> LEARN on real repo checks. No live game was played and no
real service was called by the tests. The shared web search limit was reached
before this round, so no page was fetched; the note uses the local repo
sources, the shared crew agent spec and standard GitHub Actions security
knowledge.

## What was missing or wrong

- **The one-strike caution never aged.** After one failure the action lost 15%
  of its score forever until the next outcome for that kind and scope, even if
  the failure was weeks old. The rates and the tries fade with wall-clock age,
  but the caution did not.
- **Status could not show if the agent is getting better or worse.** It showed
  the all-time hit rate, confidence and a time-aware rate per kind, but not the
  hit rate over the newest outcomes or a simple trend.
- **The userscript header update URLs were not checked.** Auto-update depends
  on `@updateURL` and `@downloadURL` pointing at this repo's release files and
  on the `@match` lines covering both game domains. `build_fresh` only compares
  the built files with `src/`, so a wrong URL in `src/000-header.js` would ship
  with no error.
- **Workflow triggers and run lines were not checked for unsafe input.** The
  workflows already set permissions and timeouts, but nothing flagged a
  `pull_request_target` trigger or a `github.event` value placed straight in a
  `run:` line (a known script injection path).
- **Trailing spaces and missing final newlines were not checked.** A real file
  (`src/030-utils.js`) had no final newline and the agent did not notice.

## What changed

- **Time-decayed caution in the core.** `cautionPenalty(candidate, memory,
  atIso)` keeps the full `CAUTION_PENALTY` (0.15) for a failure streak of
  exactly one and, when a time is given, fades it with the same 3 day
  half-life as the rates (`0.15 * 0.5 ** (age / 3 days)`). `ucbScore`,
  `pickAllowed` and `chosen_caution` pass the cycle time and use the aged
  value. Without a time the old contract stays: full 0.15 for one failure and
  0 for a blocked action (the cooldown handles blocks). `cautionPenalty`
  already reads `CAUTION_PENALTY` and `TIME_HALF_LIFE_MS`, so no new constant
  is needed. The caution fades with wall-clock age (3 day half-life), so an
  old one-off failure does not keep a fresh try down forever.
- **Recent hit rate and trend in status.** New `recentOutcomes(history,
  windowSize)` returns `{wins, tries}` over the newest outcomes (default 12).
  `summarize` adds `recent_hit_rate`, `recent_tries` and `hit_trend` (`up`
  when the recent rate is more than 5 points over the all-time hit rate,
  `down` when it is more than 5 points under, else `flat`; no history keeps
  `flat`). The CLI status prints `recent: NN% hit (last N) · trend up`.
- **New check `userscript_meta` and action `fix_meta_urls`.** `parseMetaHeader`
  reads the `// @key value` lines of `src/000-header.js`. `scanUserscriptMeta`
  requires the exact `@updateURL`
  (`https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.meta.js`)
  and `@downloadURL`
  (`https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js`),
  plus `@name`, `@namespace`, `@version`, `@description`, `@author`,
  `@license`, `@run-at document-idle`, `@grant none`, `@noframes` and the four
  `@match` lines for slither.io and slither.com. The check exposes `url_bad`
  and `key_bad`. The `fix_meta_urls` rule (base 0.75) fires when a URL is
  wrong or missing, and `fixMetaUrlsText` rewrites or inserts only those two
  lines inside the header block; a missing header key fires a check report
  (`write_check_report`, scope `userscript_meta`, base 0.55) because the agent
  does not guess matches or keys. A fixed header makes the build stale, so the
  next cycle runs `build_bundle`.
- **New check `workflow_safety`.** `scanWorkflowSafety` reads every
  `.github/workflows/*.yml` and reports a `pull_request_target` trigger (in
  the `on:` block or an inline list) and any `${{ ... github.event ... }}` or
  `${{ ... github.head_ref ... }}` expression inside a `run:` line, inline or
  in a block scalar. A `github.token` env value is not flagged. A failure
  writes a check report (scope `workflow_safety`, base 0.55).
- **New check `whitespace` and action `fix_whitespace`.** `scanWhitespace`
  reads the repo text files once through the shared reader and reports trailing
  spaces or tabs and a missing final newline. `fix_whitespace` (base 0.55)
  trims trailing spaces and tabs per line and makes sure the file ends with one
  newline; it is idempotent and safe. The missing newline on `src/030-utils.js`
  is fixed in this round, and `fix_whitespace` is proven on a temp copy.
- **Sharper rules and faster observation.** The new rules keep the existing
  bases: `fix_meta_urls` 0.75 (auto-update is critical, below `secrets` 0.76
  and `checksums` 0.8), the userscript header report 0.55, the workflow
  safety report 0.55 and `fix_whitespace` 0.55 (below `readme_truth` 0.7).
  All three checks reuse the single-pass reader; the header, the workflows and
  the text list are already read for the other checks. The cycle has 23
  checks. The 6.79 checks and learning stay: `UCB` exploration, the time-aware
  `time_rate`, `cautionPenalty`, `low_bound`, `win_streak`, `Wilson`, the
  `script_syntax`, `workflow_timeouts`, `fix_workflow_timeouts` and
  `workflow_permissions` checks, `source_layout`, `ci_pins`, `line_endings`,
  the cooldown with backoff, the `ci_cache` CI cache and the passing test cache
  with its file fingerprint (30 minutes).
- **Docs and tests.** README, `docs/PANEL.md`, `SECURITY.md` and this note
  describe the new rules (the repo agent docs are still checked by
  `agent_docs` and repaired by `fix_agent_docs`). `tests/features680.test.js`
  proves the aged caution, `recentOutcomes` and the trend, `userscript_meta`
  with `fix_meta_urls` (wrong URL and missing line) and its report (missing
  match), `workflow_safety`, `whitespace` with `fix_whitespace`, status output,
  the full repo copy cycle with the 23 checks and the browser adapter. Memory
  schema stays version 1, so 6.79 memory files still load.

## Real run

The repo agent is the same CLI: `node tools/agent-cli.mjs run`. The 6.79 run
lines stay in the record: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: write a check report for the tests · hit rate 100% (8/8) · 0 blocked`
(a loaded run reported the failing tests first), then
`agent: nothing to do · hit rate 100% (8/8) · 0 blocked`. The last observation
keeps `tests_ms` next to `ms`, and the test cache keeps the passing run.

This round the CLI ran on the real repo after the version bump and the docs
update:

```
agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked
```

The action updated the README unit test count to the new total (647 tests
passed in that cycle). The next cycle found all 23 checks ok and nothing to
fix; it skipped the test run on the busy machine, and the test cache keeps the
647/647 pass from the first cycle:

```
agent: nothing to do · hit rate 100% (9/9) · 0 blocked
```

The test cache and the `ci_cache` CI cache stay in `.agent/memory.json`, and
the status shows the recent hit rate and `hit_trend` next to `low_bound` and
`win_streak`.

## Sources

- Shared crew agent spec (2026-12-29), section "Every round after the first":
  real new action or check, sharper rules, better learning, faster or more
  useful observation, real run and tests.
- GitHub Actions security guidance (knowledge, not fetched: the shared web
  search limit was reached this round): untrusted `github.event` and
  `github.head_ref` values must not be interpolated straight into `run:`
  scripts, and `pull_request_target` grants the base repo token and secrets,
  so it must be used with care.
- Wilson score interval and the UCB1 exploration rule from the standard
  statistics and multi-armed bandit literature (already used by the core).
- Local repo sources: `src/agent.js`, `tools/agent-cli.mjs`,
  `tools/build.js`, `.github/workflows/check.yml`,
  `.github/workflows/release.yml`, `package.json`, `README.md`,
  `src/000-header.js`, `src/030-utils.js`, `tests/features679.test.js`.
- Prior research notes `docs/research/round-6.78.0.md` and
  `round-6.79.0.md` for the repo agent contract (not re-fetched this round).

## Tests

- `tests/features680.test.js` (10 checks) proves the aged caution and its
  effect on `ucbScore`, `pickAllowed` and `chosen_caution`, `recentOutcomes`
  and the `recent_hit_rate` / `hit_trend` fields, `userscript_meta` with
  `fix_meta_urls` (wrong URL, missing download line) and its check report,
  `workflow_safety` (unsafe trigger, inline and block run lines, safe token
  line), `whitespace` with `fix_whitespace`, status output with `recent` and
  `trend`, the full repo copy cycle with 23 checks and the cached second run,
  and the browser adapter.
- CLI tests copy the repo to a temp folder and run the real commands with
  `--root`, fully offline.
- The build check and 647 unit tests pass at 6.80.0 (10 checks in
  `tests/features680.test.js`).
