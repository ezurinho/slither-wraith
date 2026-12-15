# Slither Wraith

A Tampermonkey autopilot for [slither.io](https://slither.io). It reads the
canvas, predicts where bodies will be and steers with human-shaped input.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [slither-wraith.user.js](https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js) and confirm the install.
3. Open `https://slither.io` and start a game. The panel docks on the right and
   the HUD sits bottom-left. The diagnostics row says `game live` when the
   script sees the race; `game menu` means the game has not started yet.

## Use

| Key | Action |
|---|---|
| `F6` | Show or hide the log |
| `F7` | Show or hide the panel |
| `F8` | Start or stop the autopilot |
| `F9` | Toggle boost |
| `F10` | Stop now |

Three presets change caution distance, look-ahead, turn weight and boost duty:
**safe**, **normal** and **aggro**. A manual change switches the preset to
`custom` and is saved in `localStorage` under `sl.ui`. The session card tracks
play time, breaks, the daily budget and deaths per minute; when the budget runs
out the autopilot stops.

- The theme button in the panel header cycles **dark**, **light** and **rgb**.
  A fresh install starts dark and the choice is saved with the rest of the
  settings. The rgb skin animates its hue across the border, title, buttons and
  dots; reduced motion holds it at one teal tone.
- `assist off` / `assist on` arms the safe steering assist. While armed and
  the autopilot is off, it only moves the cursor toward the escape heading
  when a body is close. It never presses the mouse, never boosts and never
  starts a race; moving the mouse over the game disarms it.
- The **stats strip** shows fps, ping, length, session peak and rank. The `x` on the strip
  or the **Stats strip** row in the panel hides it.
- **Radar** (on by default): a small map in the HUD shows you as an arrow in
  the centre, enemies as amber dots that turn red within 320 px, food as dim
  pixels and the arena wall circle when it is close. The **Radar** row turns it off.
- **Auto join** (on by default): after a death the script waits 1.4-3.8 s and then
  presses Play Again once, so the next game starts without a manual click. The
  first game still starts by hand; the diagnostics row says `game menu · join N.Ns`
  while it waits. The **Auto join** row turns it off.
- **Run stats** in the panel (`session`): **runs**, **last** and **best** length of
  the session. A life is counted once when it ends, either back at the menu or
  after the snake stops moving for 2.5 s. **reset runs** clears the three cells.
- **Wall warning**: when the snake is within half the arena radius the
  diagnostics row adds a `wall 1.5k` pill, amber near the edge and red when
  very close. The threat radar also draws the arena wall circle when it enters
  the radar window.
- **Food cluster** (on by default): steers toward the densest side of the food
  around the head instead of single dots, with a soft bonus that scales with
  how coherent the cluster is. The **Food cluster** row turns it off.
- **Spawn shield** (on by default): for the first 1.8 s after a respawn the
  planner keeps open water from the nearest enemy head. A `spawn shield` pill
  shows in diagnostics while it is up and the **Spawn shield** row turns it off.
- **Edge guard** (on by default): inside the last 6% of the arena radius the
  planner drops food and prey and turns straight inward; boost stops until the
  head is back in open water. A red `edge guard` pill shows in the diagnostics
  row and the **Edge guard** row in the panel turns it off.
- **Lag guard** (on by default, 24 fps floor): when the frame rate falls below
  the limit the boost stops and the safety pad used by the body and wall model
  grows by a quarter, so the snake keeps more room while samples are late. A
  `lag guard · N fps` pill shows the rate and the **Lag guard** row turns it off.

## Features

- **Perception**: samples the minimap and the play area, keeps a short memory of
  enemy heads and bodies, and builds an occupancy grid.
- **Planning**: scores headings by reward, body danger, wall distance and turn
  cost, with hysteresis so the snake does not twitch between equal options.
- **Human model**: adds reaction delay, overshoot, settle time and burst pauses,
  and rate-limits steering. It does not teleport the heading.
- **Boost**: a duty cycle with a reserve, not a permanent sprint.
- **Update badge**: the footer shows the version; once per six hours it asks the
  releases API and turns into an **update vX.Y.Z** pill when a newer tag exists,
  with up to two lines of the release notes under it. Tampermonkey also reads
  `@updateURL` and lands on the same install page.
- **Stats strip**: a compact bar with fps, ping to the page origin, length, session peak and
  rank by length among the snakes loaded in the tab.
- **Safe steering assist**: an armed guard that only points the cursor toward
  the escape heading while the autopilot is off. A real mouse move on the game
  disarms it.
- **Dark by default**: dark carbon surfaces with one accent green, a light
  theme behind one header toggle, lowercase labels and 140 ms
  transform/opacity motion that stops under `prefers-reduced-motion`.
- **Flat panel**: text labels and one accent colour, readable at 360 px.

## Limits

- Needs the normal desktop page. A mobile client, an embedded webview or a
  browser that blocks `localStorage` is not supported.
- It reads what the page exposes. A game update that renames the canvas or
  changes the minimap can break perception until offsets are updated.
- Automating an account can break the game's terms and put the account at risk.
  That risk is yours.

## Build

```sh
npm run build   # writes the meta file and SHA256SUMS.txt
npm run check   # syntax, version sync and metadata tests
```

The userscript is the source of truth. `tools/build.js` reads its header, checks
`@version` against `package.json`, then writes `slither-wraith.meta.js` and
`SHA256SUMS.txt`.
