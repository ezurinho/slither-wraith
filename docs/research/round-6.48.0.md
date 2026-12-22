# Round 6.48.0 - Auto reconnect, keep awake and small fixes

Date: 2026-12-22. Scope: recover from a dropped game socket, add an optional
screen wake lock, and fix small state bugs. No live game was played and no
real service was called by the tests. The unit suite runs the real script in a
stub DOM with a fake socket and a fake wake lock; the browser suite runs the
replica page in headless Chrome.

## What was wrong or missing

- **A dropped socket froze the page.** The slither.io client sets
  `playing = connected = false` in `ws.onclose`. While the snake is alive,
  `dead_mtm` stays `-1` and the login screen stays hidden (`login_fr` stays 1).
  The Play button was disabled when the game started (`play_btn.setEnabled(!1)`)
  and is only enabled again by the death message. So after a network drop or a
  server kick, the menu never shows, the Play button is disabled, and auto join
  backs off forever on a button it cannot click.
- **The screen could lock during an AFK session.** The bot kept playing in a
  hidden tab, but a visible tab still let the OS dim or lock the screen after
  the idle timeout.
- **Start after a halt wiped the daily budget.** `toggleBot` cleared `sl.sess`
  for every halt, including the tilt guard and loop cap halts. It also toggled
  the bot off when the main button was pressed while halted, so the button
  read `stop` and needed two clicks to start again.
- **Daily history was pruned to 14 days.** `weekRecap` counts the best streak
  over all saved days, so the best streak could never pass 14.
- **Some config keys were not sanitized.** `joinMinMs`, `joinMaxMs`,
  `idleChance`, `autoJoin`, `autoRestart` and `minimap` were missing from
  `sanitizeCfg`. Junk `sl.sess` values were trusted as numbers.
- **The debug `log()` calls went nowhere.** Auto join, tilt guard, loop cap
  and lag guard called `log(...)`, but no `log` function existed.

## Sources

- SlitherNuker (a copy of the slither.io client code), Greasy Fork:
  `connect()` is a top-level function and sets `connecting = true`; it retries
  every 3.3 s while connecting; `ws.onclose` sets `playing = connected = false`;
  the death message sets `dead_mtm` and enables the Play button; the "v" code 2
  path closes the socket with `dead_mtm` still `-1`; `want_play` calls
  `connect()`.
  https://greasyfork.org/en/scripts/469095-slithernuker/code
- Slither.io Trainer Hack, Greasy Fork: calls `window.connect()` directly to
  reconnect.
  https://greasyfork.org/en/scripts/408656-slither-io-trainer-hack/code
- SLITio by szymy, Greasy Fork: calls `w.connect()` after setting `dead_mtm`
  and `login_fr`.
  https://greasyfork.org/en/scripts/18696-slitio-by-szymy/code
- Slither.io - 607ch00 remix, Greasy Fork: `customConnect` calls
  `unsafeWindow.connect()` and checks `unsafeWindow.connecting`.
  https://greasyfork.org/en/scripts/18965-slither-io-607ch00-remix/code
- MDN, *Screen Wake Lock API*: `navigator.wakeLock.request("screen")` returns a
  `WakeLockSentinel`; only visible documents can hold it; the system releases
  it when the document is hidden; re-request on `visibilitychange` when the
  page is visible again.
  https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
- MDN, *WakeLock: request() method*: `NotAllowedError` when the document is
  hidden, the feature is blocked, or the platform refuses the lock.
  https://developer.mozilla.org/en-US/docs/Web/API/WakeLock/request
- Chrome for Developers, *Stay awake with the Screen Wake Lock API*: Chrome 84+
  and Safari 16.4+ support; release the sentinel when the lock is not needed.
  https://developer.chrome.com/docs/capabilities/web-apis/wake-lock

## What changed

- **Auto reconnect (`050-background.js`).** `hookSocket` now tracks whether the
  socket was live (`wsLive`) and whether it closed (`wsClosed`), with a
  `readyState === 3` fallback. `reconnectNeeded` checks the game state:
  `playing === false`, `connected !== true`, `connecting !== true`,
  `dead_mtm === -1`, `typeof window.connect === "function"`, and the bot was
  live on that socket. `reconnectTick` runs at the top of `tick()`, stands down
  when the bot is stopped or halted, when the row is off, when the game is
  connecting, or when an enabled Play button exists (the death menu owns that
  case). It waits 1.5-3 s, calls `window.connect()`, and allows 3 tries in
  60 s. A live game resets the try count. The diagnostics row shows
  `reconnect in N.Ns`, `reconnect try N` or `reconnect failed`. New
  `auto reconnect` row (on by default). Auto join and auto restart return
  early while `window.connecting === true`.
- **Keep awake (`055-wake.js`).** `syncWake` asks for `navigator.wakeLock.request("screen")`
  only when `keepAwake` is on, the bot is enabled, it is not halted, and the
  tab is visible. A hidden tab releases the lock; showing the tab requests it
  again. A request token drops late promises. The diagnostics row shows
  `awake`, `awake denied` or `awake unsupported`. New `keep awake` row (off by
  default). `paint()` and `visibilitychange` keep the lock in sync.
- **Fixes.** `toggleBot` starts with one click after a halt; only the `DONE`
  halt clears `sl.sess`; the `LOOPS` halt resets `S.loops`; the `TILT` halt
  clears the streak; the main button reads `start` while halted. `writeDaily`
  keeps 60 days. `sanitizeCfg` covers `joinMinMs`, `joinMaxMs`, `idleChance`,
  `autoJoin`, `autoRestart`, `autoReconnect`, `minimap` and `keepAwake`.
  `readBudget` clamps junk numbers. `log()` writes `{ t, msg }` into `S.log`,
  so the F6 download carries the auto join, lag guard and reconnect lines.
- **Tests.** `tests/features648.test.js` (16 checks) and
  `tools/browser-e2e.js` blocks 10q-10r; 265 unit tests.
