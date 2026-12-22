# Round 6.46.0 - Background play, net guard and pace vs best

Date: 2026-12-22. Scope: keeping the autopilot alive in a hidden tab, handling
game data silence, and showing a live pace line against the best saved run. No
live game was played and no real service was called by the tests. The unit
suite runs the real script in a stub DOM with a fake worker and a fake socket;
the browser suite runs the replica page in headless Chrome.

## What was wrong or missing

- **Hidden tab = blind snake.** The script's frame loop and the game's own
  loop both run on `requestAnimationFrame`. Chrome pauses rAF in a hidden tab
  and clamps window timers to about one call per second. The script also
  returned early when `document.hidden` was true. So a tab switch or a
  minimized window stopped all steering while the snake kept its last heading.
- **Quiet socket was invisible.** The lag guard watched fps and the ping probe
  watched the local origin, but nothing noticed the game WebSocket going
  silent. A 250 ms+ gap means the snake positions on screen are stale.
- **No live pace feedback.** The panel had the best saved run and a run history
  but nothing compared the open run with the best run at the same elapsed time.

## Sources

- Chrome for Developers, *Heavy throttling of chained JS timers beginning in
  Chrome 88*: hidden pages get timers checked once per second and, after five
  minutes, once per minute; `requestAnimationFrame` is paused in hidden tabs.
  https://developer.chrome.com/blog/timer-throttling-in-chrome-88
- Stack Overflow, *Does Web Worker throttles setTimeout() / setInterval()?*:
  window timers are clamped in background tabs, worker timers are not.
  https://stackoverflow.com/questions/61364663/does-web-worker-throttles-settimeout-setinteval
- chrisguttandin/worker-timers, *Motivation*: window timers are throttled to
  once per second when the site loses focus; a dedicated worker keeps the full
  rate.
  https://github.com/chrisguttandin/worker-timers/
- Mayank Kuthar, *Teaching a Snake to Survive* (DEV, 2026-12-09): slither.io
  moves, draws and sends steering only inside its rAF loop (`oef`); a frame
  pump (`window.no_raf = true; window.oef(); window.no_raf = false`) plus
  worker and WebSocket ticks kept the game running in a hidden window; a
  socket silence over 250 ms counted as an outage and kept more distance for
  15 s.
  https://dev.to/mayankkuthar/teaching-a-snake-to-survive-building-and-tuning-a-slitherio-bot-from-its-own-death-traces-231m
- mayankkuthar/slither-bot: lists the client globals it reads (`slither`,
  `slithers`, `foods`, `xm`/`ym`, `setAcceleration`, `oef`).
  https://github.com/mayankkuthar/slither-bot
- slither.io client file `https://slither.io/s/game1107249518.js`, read on
  2026-12-22 (static file only): `var oef=function(){ ... redraw(); ... if(!no_raf)raf(oef) };`,
  `var no_raf=false;` and `window.ws=ws;`. `redraw()` sends the steering packet
  when `xm`/`ym` change (at most every 33 ms) and the boost packet when `wmd`
  changes (at most every 50 ms), so a manual `oef()` call while hidden still
  steers and boosts the snake.
- Phaser, *Ghost Racing* tutorial: compare progress at the same time against
  the recorded best run (`sampleGhostAt(lapTime)`), show a live ahead/behind
  delta and overwrite the ghost when the new run beats it.
  https://phaser.io/tutorials/game-mechanics/ghost-racing
- Openplanet *DeltaSplit*: a live gap-to-PB timer, automatic PB recording and
  replacement when beaten.
  https://openplanet.dev/plugin/deltasplit
- Airtime docs, *Competing with yourself and with ghosts*: personal best ghost
  with a continuous live delta.
  https://playairtime.com/docs/gameplay/ghosts/

## What changed

- **Background play (`bgPlay`, on by default).** When the tab is hidden, the
  script starts a 30 ms Web Worker timer. Each tick calls `window.oef()` with
  `window.no_raf` set to true (so the game does not schedule a second rAF
  chain), restores the old value, counts the frame and runs one bot tick.
  `window.ws` message events drive the same tick as a fallback when a Worker
  cannot start or fails, and a main-thread 30 ms interval is the last fallback.
  The pump stays off when the bot is off, halted, or the page has no `oef` plus
  a boolean `no_raf`; in that case the old pause stays. Showing the tab stops
  the worker and removes the socket listener. The frame loop is split into
  `frame()` (rAF) and `tick()` (the body), so the worker can call `tick()`
  without queuing extra rAF callbacks. The diagnostics row shows
  `bg play · N` for 30 s after the last pump. New row: `background play`.
- **Net guard (`netGuard`, on by default).** `tick()` hooks `window.ws` once
  and records the last message time. A silence over 250 ms arms a 15 s hold:
  the safety pad grows by a quarter, boost stops, and hunts, hunt assist, food
  clusters and hot spots are skipped. A `net guard` diagnostics pill shows
  while the hold is active. New row: `net guard`. Missing `window.ws` means the
  guard stays off.
- **Pace vs best (`sl.pace`).** Each open run records `[elapsedMs, length]`
  every 2 s (up to 600 points). When a run beats the lifetime best, the
  timeline is saved to `sl.pace` with the run end as the last point. The
  session card gains a `.sob-pace` line: `pace +240 vs best`, `pace -80 vs
  best`, `pace even` or `pace —`, green when ahead and red when behind.
  `reset lifetime` clears `sl.pace` too.
- **Tests.** `tests/features646.test.js` adds 15 offline checks: helper
  contract, `bgSupported`/`bgPump`, worker pump and dedupe, timer and socket
  fallbacks, no-loop and row-off cases, worker failure fallback, diagnostics
  pill window, net guard helpers, pad/boost/plan effects and pill, row toggle,
  pace helpers, storage cleanup, new-best save and lifetime reset, session line
  states, and 2 s sample recording. `tools/browser-e2e.js` drives the replica
  page for background play, net guard and pace; `npm run check` is 239 tests.
