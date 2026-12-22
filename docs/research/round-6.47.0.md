# Round 6.47.0 - Source modules, browser CI and real-storage tests

Date: 2026-12-22. Scope: the shape of the repository, not the bot logic. The
userscript is split into source files, the build joins them, CI runs the
headless Chrome suites, and new tests drive the real functions through
localStorage. No live game was played and no real service was called by the
tests. The built script is byte-identical to 6.46.0 except the version strings.

## What was wrong or missing

- **One 7,329-line file held the whole script.** The audit asked for modules.
  Finding a function, reviewing a change or splitting work meant scrolling a
  single file with 28 section markers.
- **The browser suites never ran in CI.** `tools/browser-e2e.js` and
  `tools/domains-check.js` existed and passed locally, but `check.yml` only ran
  `node --check`, the build check and the unit tests. A UI or domain break
  could merge green.
- **Tests leaned on synthetic fixtures.** The 6.43 audit bug in the daily save
  path slipped past tests that fed hand-built `{runs, best, last}` objects
  instead of calling `recordDaily` and `readDaily`.
- **CI actions used moving tags.** `check.yml` used `actions/checkout@v4` and
  `actions/setup-node@v4`; the release workflow already pinned full commit
  SHAs.
- **Small copy-paste leftovers in the browser helper.** The temp profile name
  was `chess-wraith-chrome-`, and `findBrowser()` only checked fixed paths, not
  `PATH`.

## Sources

- Violentmonkey, *Modern Syntax*: source files live in `src/` and compile to
  `dist/index.user.js`; `src/meta.js` holds the metadata block and no code.
  https://violentmonkey.github.io/guide/using-modern-syntax/
- cvzi/rollup-userscript-template: bundles everything from `src/` into
  `dist/bundle.user.js`; the metadata block is generated, not hand-copied.
  https://github.com/cvzi/rollup-userscript-template
- kellnerd/userscript-bundler: userscript sources live under
  `src/userscripts/` and build to `dist/`.
  https://github.com/kellnerd/userscript-bundler/
- Tampermonkey documentation: the userscript header holds `@version`,
  `@updateURL` and `@downloadURL`; the version line drives update checks.
  https://www.tampermonkey.net/documentation.php
- GitHub Actions runner images, *Ubuntu 24.04*: Google Chrome and Chromium are
  preinstalled on `ubuntu-latest`.
  https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md
- GitHub Docs, *Secure use reference*: pin third-party actions to a full-length
  commit SHA and add a comment with the version; a tag can move.
  https://docs.github.com/en/actions/reference/security/secure-use
- Node.js documentation, *Test runner*: `node:test` is stable and runs with
  `node --test`.
  https://nodejs.org/api/test.html

## What changed

- **Source in `src/`.** The userscript is now 29 numbered files, from
  `000-header.js` to `280-boot.js`, one per section. The files are fragments of
  one IIFE: they share one scope and are joined in name order. The build joins
  them with one newline between files, so the output matches the old single
  file byte for byte (except the version strings).
- **`tools/build.js` builds the script too.** It joins `src/*.js`, checks
  `@version` in the header and `const VERSION` in the script against
  `package.json`, writes `slither-wraith.user.js`, `slither-wraith.meta.js` and
  `SHA256SUMS.txt`, and `--check` fails when any of the three is stale. The
  helpers are exported so tests can check the build contract.
- **Browser job in CI.** `check.yml` has a second job, `browser`, that runs
  `npm run test:e2e` and `npm run test:domains` on `ubuntu-latest` with the
  preinstalled Chrome. Both jobs pin `actions/checkout` and
  `actions/setup-node` to full commit SHAs, set timeouts, and cancel old runs
  on the same ref.
- **Chrome helper.** `tools/chrome.js` also looks for Chrome in `PATH` and
  names its temp profile `slither-wraith-chrome-`.
- **Tests.** `tests/build.test.js` (6 checks) covers source order, the joined
  script, the version checks, the meta file, the checksums and the `--check`
  run. `tests/integration.test.js` (4 checks) boots the real script and drives
  `finishRun` -> `sl.runs` / `sl.daily` / `sl.life` -> `readDaily` /
  `lastDays` / `weekRecap` / `insightsOf` / `runsCsv` / `statsJson` /
  `statsLine` -> `paint`, plus corrupt storage and config export/import. The
  suite is 249 tests.
