# Slither Wraith

A Tampermonkey autopilot for [slither.io](https://slither.io). It reads the
canvas, predicts where bodies will be and steers with human-shaped input.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [slither-wraith.user.js](https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js) and confirm the install.
3. Open `https://slither.io` and start a game. The panel docks on the right.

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

## Features

- **Perception**: samples the minimap and the play area, keeps a short memory of
  enemy heads and bodies, and builds an occupancy grid.
- **Planning**: scores headings by reward, body danger, wall distance and turn
  cost, with hysteresis so the snake does not twitch between equal options.
- **Human model**: adds reaction delay, overshoot, settle time and burst pauses,
  and rate-limits steering. It does not teleport the heading.
- **Boost**: a duty cycle with a reserve, not a permanent sprint.
- **Update badge**: the footer shows the version; once per six hours it asks the
  releases API and turns into **update vX.Y.Z** when a newer tag exists.
  Tampermonkey also reads `@updateURL` and lands on the same install page.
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
