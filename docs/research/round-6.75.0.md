# Round 6.75.0 - repo agent, panel agent line and memory

Date: 2026-12-29. Scope: give slither-wraith its own autonomous repo agent
with no LLM, the same interface as the other ezurinho repos. The agent runs
OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks, saves every decision
with its outcome in `.agent/memory.json`, and shows one line in the panel.
No live game was played and no real service was called by the tests. The web
search and fetch limit was reached before this round, so no page or game
script was re-fetched; the note reuses the local repo sources and the shared
crew agent spec from 2026-12-29.

## What was missing or wrong

- **No repo agent.** The repo had unit tests, a build check, checksums and
  docs, but no single loop that looked at those signals, picked a fix, saved
  the outcome and learned from it. Each round the same checks were run by
  hand and no result was kept between rounds.
- **No agent line in the panel.** The panel showed game state, stats, goals,
  health and update state, but nothing about the repo agent.
- **No shared core for browser and Node.** A browser-only helper could not be
  tested by the CLI, and a Node-only script could not run inside the
  userscript. The round needed one pure core used by both.

## What changed

- **Pure core `src/agent.js`.** It is not numbered, so `tools/build.js` joins
  it right before `280-boot.js` (it uses the shared helpers and exposes
  `window.SlitherWraithAgent`). The Node CLI loads the same file with
  `import core from '../src/agent.js'`. The core has:
  - `observe()`, `decide(observation)`, `act(candidate, options)`,
    `learn(candidate, result)`, `run_cycle(options)`, `status()` and
    `hit_rate()`.
  - The exact memory schema version 1: `stats` per kind
    (`wins`, `losses`, `tries`, `last`), `blocked` entries
    (`kind`, `context`, `failures`, `since`) and `history` (newest 200) with
    `ts`, `kind`, `context`, `score`, `ok` and `detail`.
  - The learned rate `rate(kind) = (wins + 1) / (wins + losses + 2)` (starts
    at 0.5) and the score `base * (0.25 + 0.75 * rate(kind))`.
  - Two failures in a row for the same `kind` + `context` add it to
    `blocked`; `run_cycle` skips blocked candidates; one success removes the
    block and resets the failure streak. The streak is read from the history
    tail, so no extra field is needed.
  - `report_line` in one format everywhere:
    `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.
- **Node CLI `tools/agent-cli.mjs`.** It imports the core and adds the real
  repo checks and actions:
  - Checks: `version_sync` (package.json, header, VERSION const, meta and
    bundle), `build_fresh` (script and meta match `src/`), `checksums`
    (`SHA256SUMS.txt`), `tests` (`node --test --test-reporter=tap`, parsed
    counts), `readme_truth` (version, badge and test count), `agent_docs`
    (README Repo agent section, PANEL, SECURITY), `release_docs` (CHANGELOG
    and research note), `english` (Spanish characters and stopwords in docs
    and code), `memory_valid` (schema check) and `ci_workflows` (check.yml
    and release.yml). `ci` also reads the last `gh run list` row when `gh`
    is available and not offline; `deps` counts declared, pinned and missing
    packages (this repo has no dependencies).
  - Actions: `sync_version`, `build_bundle`, `refresh_checksums`,
    `fix_readme_truth`, `fix_agent_docs`, `repair_memory` (archives a bad
    file to `.agent/memory.archive-<ts>.json`, never deletes it),
    `write_check_report` (`.agent/check-report.md` for checks without a
    dedicated fix). All are safe and idempotent; `--dry-run` writes nothing
    and does not touch memory.
  - Commands: `run [--dry-run] [--json]`, `status [--json]`,
    `reset-memory [--json]`. Memory is written with a temp file and rename.
- **Browser adapter.** Inside the userscript the same core runs one cycle on
  boot with its own memory in `localStorage["sl.agent"]`. Its checks are
  `storage`, `memory_valid`, `update_stage` and `panel_mounted`; its actions
  are `repair_memory` and `drop_stale_update`. It sends no request and
  touches no game value.
- **Panel line.** A `.sob-agent` ledger row sits above the footer, visible in
  simple and advanced mode on every tab. It has its own style: a thin accent
  bar, a status dot, monospace numbers and a soft raise panel, and it follows
  all six skins including light and rgb. It shows the same report line and
  carries `data-agent`, `data-blocked` and `data-hit` for tests. The boot hook
  adds `agentRun`, `agent` and `paintAgent` to `dbg`.
- **Build.** `tools/build.js` now accepts a root folder for the CLI tests,
  keeps `sourceFiles()` numbered (so the old build contract still holds),
  inserts `src/agent.js` before `280-boot.js` and exports `plan()` and
  `build()` for the agent actions.
- **Docs and tests.** README adds the `Repo agent` section and source layout
  row, `docs/PANEL.md` maps `.sob-agent` and `sl.agent`, `SECURITY.md` lists
  the agent memory and its limits, `CHANGELOG.md` has the 6.75.0 entry and
  `tests/features675.test.js` proves the contract.

## Sources

- Shared crew agent spec (2026-12-29): same loop, memory schema, scoring
  formula, CLI commands and panel line for every ezurinho repo.
- Local repo sources: `tools/build.js`, `src/280-boot.js`,
  `src/180-panel.js`, `src/220-paint.js`, `src/160-css.js`, `src/270-update.js`,
  `src/070-state.js`, `tests/build.test.js`, `tests/features674.test.js`.
- Prior research notes `docs/research/round-6.72.0.md` to `round-6.74.0.md`
  for the slither.io game hooks (not re-fetched this round; the web limit was
  reached).

## Tests

- `tests/features675.test.js` covers the core contract: initial rate 0.5 and
  scores using it; wins raise the rate and the score; two failures of the
  same kind and context block the action and `run_cycle` skips it; a success
  clears the block; memory survives a save and reload; the history cap of 200
  works; `--dry-run` writes nothing and keeps memory; `report_line` matches
  the shared format.
- The CLI tests copy the repo files to a temp folder and run the real
  commands with `--root`: a full `run` cycle writes `.agent/memory.json`, a
  second run reports nothing to do, `status --json` shows the stats,
  `reset-memory` archives and resets, and each action (`sync_version`,
  `build_bundle`, `refresh_checksums`, `fix_readme_truth`, `fix_agent_docs`,
  `repair_memory`, `write_check_report`) fixes its own broken copy.
- The panel tests boot the built userscript in a stub DOM: the agent line
  exists, runs the browser cycle on boot, starts its memory on first boot,
  reports `nothing to do` on the second boot, drops a stale staged update,
  follows the light theme, and keeps its own CSS without gradients.
- The browser e2e checks the agent line in the real headless page.
- The build check and 573 unit tests pass at 6.75.0.
