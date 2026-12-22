# Round 6.45.0 - Self update

Date: 2026-12-22. Scope: the update check, download, checksum check and boot
path of the userscript. No live game was played and no real update service was
called by the tests. The unit suite runs the real script in a stub DOM with
mocked `fetch` and `localStorage`.

## What was wrong

- **The download could not work in a browser.** The old path fetched
  `https://github.com/ezurinho/slither-wraith/releases/download/vX/...`.
  On 2026-12-22 the final response from `release-assets.githubusercontent.com`
  had no `Access-Control-Allow-Origin` header, so a page `fetch` from
  `slither.io` is blocked by CORS. The old script fell back to opening GitHub,
  which is a manual install.
- **The update was not automatic.** The user had to click `download vX.Y.Z`
  and then install the saved file by hand. Nothing was staged for the next
  load.
- **No rollback.** A saved file was never tried and reverted. A broken build
  could only be fixed by hand.
- **No anti-rollback.** Nothing stopped an older copy from running over a
  newer installed script.
- **Broken third check source.** The fallback URL was
  `releases/download/vlatest/slither-wraith.meta.js` (wrong path).
- **The checksum came from one place only.** The old check read
  `SHA256SUMS.txt` from raw at the tag. It did not use the GitHub release
  asset digest.

## Sources

- GitHub Changelog, *Releases now expose digests for release assets*
  (2025-06-03): GitHub computes an immutable SHA-256 digest for every uploaded
  release asset and exposes it in the UI, the REST API, GraphQL and `gh`.
  https://github.blog/changelog/2025-06-03-releases-now-expose-digests-for-release-assets/
- GitHub REST API, *REST API endpoints for release assets*: the asset object
  carries `digest` as `sha256:<64 hex>`.
  https://docs.github.com/en/rest/releases/assets
- The Update Framework (TUF) specification: signed metadata, role separation,
  rollback and freeze protection. A client must persist the highest trusted
  version it has accepted instead of starting from empty state every time.
  https://theupdateframework.github.io/specification/latest/
- Android Open Source Project, *A/B (seamless) system updates*: keep the
  working slot bootable, boot the new slot as a trial, and fall back to the old
  slot when the trial fails.
  https://source.android.com/docs/core/ota/ab
- softwaresecurity.com, *Design firmware updates that can recover safely*:
  check the expected digest before activating, trial boot with limited
  attempts, confirm only after health checks, and fail closed on a digest
  mismatch or expired metadata.
  https://softwaresecurity.com/domains/appsec/platform-security/embedded-update-security/
- Tampermonkey documentation: `@updateURL` is the check URL, `@downloadURL`
  is the file URL, and `@version` is required for update checks.
  https://www.tampermonkey.net/documentation.php
- Measured headers on 2026-12-22 with `curl -I`:
  `raw.githubusercontent.com/ezurinho/slither-wraith/v6.42.0/slither-wraith.user.js`
  returns `Access-Control-Allow-Origin: *`; the release asset download URL
  redirects to `release-assets.githubusercontent.com` and the final `200`
  response has no `Access-Control-Allow-Origin` header.

## What changed

- **Download from raw at the tag.** The script downloads
  `raw.githubusercontent.com/ezurinho/slither-wraith/vTAG/slither-wraith.user.js`
  (CORS `*`) and keeps the release asset URL as a fallback. The manual
  `download vX.Y.Z` link uses the same order.
- **Two hash sources must agree.** The expected SHA-256 list holds the GitHub
  release asset `digest` (`sha256:...`) and the `SHA256SUMS.txt` line from raw
  at the tag. Every hash in the list must equal the download hash. No hash at
  all means `checksum missing`. The `@version` header must equal the tag
  (strict: a missing header fails too).
- **Verified stage in `localStorage`.** `stageVerifiedUpdate` downloads,
  verifies and saves `{ v, sha256, at, from, code }` under `sl.upd.stage`.
  `checkUpdate` runs it with no clicks when the API lists the asset and its
  digest. The pill reads `update vX.Y.Z ready` with a `reload` link.
- **Trial boot and rollback.** At the top of the script, before the guard is
  set, `runStagedUpdate` checks the stage again (version newer than installed,
  header version, SHA-256 over the UTF-8 code) and runs it with
  `new Function(code)`. The staged copy must set `document[Symbol.for("f7a4")]`
  at the end of its boot. If it throws or leaves no marker, the script drops
  the stage, records the hash in `sl.upd.failed`, resets the guard, removes
  partial `.sob` nodes and boots the installed copy. A failed hash is never
  staged or run again. A staged copy older than or equal to the installed
  version is dropped without running (no downgrade).
- **Recursion guard.** `document[Symbol.for("f7a3")]` stops the staged copy's
  own bootstrap from reading or dropping the stage while the outer copy runs
  it. The stage stays for the next load until Tampermonkey updates the
  installed copy.
- **Fail closed everywhere.** Missing checksum, mismatch, wrong version, bad
  URL, full storage and a failed boot all save nothing and keep the installed
  copy running. On a failed auto-stage the check cache is cleared so the next
  load retries.
- **Fixed fallback URL.** The third check source is now
  `releases/latest/download/slither-wraith.meta.js`.
- **Release workflow.** The release job runs `sha256sum -c SHA256SUMS.txt`
  before upload.
- **Tests.** `tests/features645.test.js` adds 20 offline checks: digest
  parsing, UTF-8 helpers, hash and version checks, staging, raw-first download
  and fallback, auto-stage flow, fail-closed notes, no auto-download without
  the API digest, cached ready paint and reload click, staged full-script
  boot, rollback on throw, rollback on missing marker, tamper and mislabel,
  no downgrade, manual verified download and the raw meta fallback.
