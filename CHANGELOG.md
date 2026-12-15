# Changelog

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
