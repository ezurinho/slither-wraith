# Slither Wraith

A Tampermonkey autopilot for [slither.io](https://slither.io). It reads the
canvas and the game state, predicts where bodies will be, plans a short path
and steers with human-shaped input. It does not inject into the page bundle or
open a socket of its own.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [slither-wraith.user.js](https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js) and confirm the install.
3. Open `https://slither.io` and start a game. The panel docks on the right; the compact HUD sits top-left.

## Panel and hotkeys

| Key | Action |
|---|---|
| `F6` | Show or hide the log |
| `F7` | Show or hide the panel |
| `F8` | Start or stop the autopilot |
| `F9` | Toggle boost |
| `F10` | Stop now |

Three presets: **safe**, **normal** and **aggro**. They change caution distance,
look-ahead, turn weight and boost duty. Any manual change switches the preset
to `custom` and is saved in `localStorage` under `sl.ui`.

The session card tracks play time, breaks, the daily budget and deaths per
minute. When the session budget runs out the autopilot stops instead of
continuing.

## How it drives

- **Perception** samples the minimap and the play area, keeps a short memory of
  enemy heads and bodies, and builds an occupancy grid.
- **Planning** scores candidate headings by reward, body danger, wall distance
  and turn cost, with hysteresis so the snake does not twitch between two
  equal options.
- **The human model** adds reaction delay, overshoot, settle time and burst
  pauses. Steering is rate-limited; the script does not teleport the heading.
- **Boost** is a duty cycle with a reserve, not a permanent sprint.

## Updates

The footer shows the running version. Once per six hours the script asks the
GitHub releases API for the latest tag; when it is newer the footer turns into
**update vX.Y.Z**, and the link opens the release. Tampermonkey also reads
`@updateURL`, so its own update check lands on the same install page. A failed
check stays silent and leaves the plain version.

## Limits

- The script needs the normal desktop page. A mobile client, an embedded
  webview or a browser that blocks `localStorage` is not supported.
- It reads what the page already exposes. A game update that renames the
  canvas or changes the minimap layout can break perception until offsets are
  updated.
- Automating an account can violate the game's terms and put the account at
  risk. That risk is yours.

## Development

```bash
npm run build   # writes the meta file and SHA256SUMS.txt
npm run check   # syntax, version sync, metadata tests
```

The userscript is the source of truth. `tools/build.js` reads its header,
checks `@version` against `package.json`, writes `slither-wraith.meta.js` and
`SHA256SUMS.txt`.

## License

MIT. See [LICENSE](LICENSE).
