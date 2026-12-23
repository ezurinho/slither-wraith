# Round 6.49.0 - Review fixes, zoom and error guard

Date: 2026-12-22. Scope: fix every finding from the independent review of
6.48.0, add an optional view zoom, and keep the loop alive when a frame or a
paint throws. No live game was played and no real service was called by the
tests. The unit suite runs the real script in a stub DOM with a fake socket,
fake fetch and fake storage; the browser suite runs the replica page in
headless Chrome.

## What was wrong or missing

- **Auto reconnect only made one real try.** `reconnectTick` cleared
  `S.wsClosed` before calling `win.connect()`. `reconnectNeeded()` needs
  `wsClosed`, so after a throw or a silent failure the next tick found nothing
  to do. The old tests hid this by setting `S.wsClosed = true` by hand.
- **A throwing `connect()` could start a fourth try.** The try cap lived only
  in the scheduling branch. The catch set `reconnectAt = t + 5000`, and the
  next tick ran a try without checking the cap.
- **A new socket that closed before the game was live stopped the retries.**
  `hookSocket` reset `wsClosed` for the new socket, and the close handler only
  marked a socket that was already live.
- **Giving up froze the page for good.** After 3 failed tries the bot stayed
  frozen even when the network came back a minute later.
- **Turning auto join off left a stale join timer.** `autoJoinTick` returned
  early without clearing `S.joinAt`, so `tick()` skipped `autoRestartTick`.
- **Turning boost off did not cut a live burst.** The active-burst branch in
  `updateBoost` ignored `CFG.boost`, so F9 and the panel row waited up to
  1.8 s for `burstEnd`.
- **The stats strip toggle hid the whole HUD.** `applyVisibility` set
  `hud.style.display` from `CFG.stats`, so radar, minimap and gauges vanished
  with the strip.
- **Staged updates accepted oversized assets.** `stageVerifiedUpdate` never
  checked `MAX_STAGE_BYTES`, so it could save code that `readStagedUpdate`
  rejects on the next boot.
- **The simulation turn cap mixed units.** `turnRate` is rad/s and `stepMs`
  is ms, so `turnRate * stepMs` was 1000x too loose.
- **No view zoom.** Zoom is the most common feature in slither.io mods and the
  script had no way to see more of the arena.
- **A throwing frame or paint was invisible.** The loop kept scheduling rAF,
  but the error went only to the console and the user saw nothing.

## Sources

- Independent review of slither-wraith 6.48.0 (commit `fa20220`, 2026-12-22),
  findings 1.1-1.4 and 2.1-2.2, score 5/10. Local report:
  `~/.capy/artifacts/captain-pepe/reports/slither-wraith-review.md`.
- SlitherNuker (a copy of the slither.io client code), Greasy Fork:
  `connect()` calls `resetGame()`, sets `connecting = true`, closes the old
  socket and creates a new `ws`; `ws.onclose` sets `connected = false` and
  `playing = false`.
  https://greasyfork.org/en/scripts/469095-slithernuker/code
- HTML5 Game Devs forum, *slither.io, is it a html5 game?*: the client loop
  retries `connect()` every 3 s while `connecting` is true
  (`connecting && 3E3 < b - start_connect_mtm && (bso && (bso.tainted = !0), connect());`).
  https://www.html5gamedevs.com/topic/21978-slitherio-is-it-an-html5-game/
- Slither.io Zoom Hack WORKING 2025, Greasy Fork: sets
  `window.gsc = window.zoomMultiplier` in a `requestAnimationFrame` loop and
  resets it to 1.0.
  https://greasyfork.org/en/scripts/559138-slither-io-zoom-hack-working-2025/code
- Slither.io Trainer Hack, Greasy Fork: sets `window.gsc` and
  `window.desired_gsc` together to keep the zoom.
  https://greasyfork.org/en/scripts/408656-slither-io-trainer-hack/code
- Slither.io Zoom Control, Greasy Fork: uses `window.gsc` and a canvas scale
  for the same view zoom.
  https://greasyfork.org/en/scripts/578630-slither-io-zoom-control/code
- Greasy Fork, *User scripts for slither.io*: the current listing shows zoom,
  auto respawn, server selector, skin rotator, FPS, chat and leaderboard
  scripts; zoom is the common view feature this autopilot did not have.
  https://greasyfork.org/en/scripts/by-site/slither.io

## What changed

- **Auto reconnect (`050-background.js`).** The try block no longer clears
  `S.wsClosed`; the flag clears when `window.playing === true`. The catch sets
  `S.wsClosed = true` and keeps the 5 s wait. The try cap is checked before
  every try. The close handler marks a socket closed when `S.wsLive ||
  S.wasLive`, so a new socket that closes before the game is live can be
  retried. When the 60 s window has passed after a give-up, the flag and try
  count reset and a new wait is armed.
- **Auto join (`230-auto-join.js`).** The `!CFG.autoJoin || S.halted` branch
  and the `!S.wasLive && !CFG.fullAuto` branch clear `S.joinAt = 0`.
- **Boost (`130-boost.js`).** The active-burst branch stops when
  `!CFG.boost`.
- **HUD visibility (`210-stats-strip.js`).** `applyVisibility` sets
  `hud.style.display = "block"`; the stats strip toggle only hides the strip.
- **Staged update (`270-update.js`).** `stageVerifiedUpdate` refuses a body
  over `MAX_STAGE_BYTES * 3` bytes before fetching checksums and refuses
  decoded code over `MAX_STAGE_BYTES` before hashing or saving, with reason
  `too large`.
- **Planning (`120-planning.js`).** New `simTurnCap(stepMs)` returns
  `Math.min(CFG.turnStep, CFG.human.turnRate * (stepMs / 1000))`; `simulate`
  uses it.
- **Zoom (`140-output.js`, `180-panel.js`, `020-config.js`,
  `040-sound.js`).** New `zoom` config key (default 1, clamped 0.5-1.5) and
  tune slider. `applyZoom` writes `window.gsc` and `window.desired_gsc` when
  the value is not 1 and restores 1 once when it is back. `tick()` calls it
  every frame.
- **Error guard (`030-utils.js`, `250-loop.js`, `280-boot.js`,
  `180-panel.js`, `220-paint.js`).** `noteError` stores the message and
  writes it to the F6 log. `safeTick` wraps `tick()` for the frame loop and
  background play; the paint interval wraps `paint()`. A `script error · N`
  diagnostics pill shows for a minute after the last error.
- **Panel tabs (`180-panel.js`).** The auto reconnect and keep awake rows
  were missing from the play tab list, so they showed on every advanced tab.
  Both now carry `data-tab="play"` and stay visible in simple mode.
- **Tests.** `tests/features649.test.js` (13 checks) and
  `tools/browser-e2e.js` block 10s; 278 unit tests. Version bumped to 6.49.0;
  script, meta, checksums and renders rebuilt.
