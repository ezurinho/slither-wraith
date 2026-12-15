# Changelog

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
