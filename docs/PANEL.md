# Slither Wraith panel map

One userscript (`slither-wraith.user.js`, 3.4k lines) mounts three roots plus a chip
on `slither.io` and `slither.com/io` (both hostnames plus `www.` are in `@match`;
each root exposes `data-host`). Everything is lowercase on purpose and nothing has gradients or
glows. Motion is 140-180 ms on transform and opacity only, and every transition
stops under `prefers-reduced-motion` (the rgb hue holds at teal).

## roots

| root | class | where | what |
|---|---|---|---|
| stats strip | `.sob-stats` | top left | fps, ping, len, session peak, rank, hide `x` |
| hud | `.sob-hud` | bottom left | state, size, sparkline, threat radar, threat/boost/session gauges |
| panel | `.sob-panel` | top right, draggable by the header | theme button, controls, stats cards, tuning |
| chip | `.sob-chip` | bottom right | `wraith`; opens the panel again when closed |

## keys

| key | action |
|---|---|
| `F6` | download the telemetry log as JSON |
| `F7` | show or hide the panel |
| `F8` | start or stop the autopilot |
| `F9` | toggle boost |
| `F10` | stop now and ignore the mouse for 5 s |

## panel sections

1. **header**: status dot, `autopilot`, theme button (shows the current skin; opens
   the picker), close `x`.
2. **main button**: `stop` / `start`.
3. **theme picker** (`.sob-pick`): `carbon` (default), `ember`, `moss`, `tide`,
   `light`, `rgb`. The picker is flat; the choice is saved in `sl.ui`.
4. **presets**: `safe`, `normal`, `aggro` (caution, look-ahead, turn weight, boost duty).
5. **assist**: `assist off` / `assist on`; only moves the cursor toward the escape
   heading while the autopilot is off, never presses a button or boosts.
6. **diagnostics** (`.sob-diag`): `game menu/live/waiting`, `inject ok`, `run ok` or
   `halted`, `wall <dist>`, `edge guard`, `lag guard · N fps`, `anti-stuck`,
   `spawn shield`, `hunt assist`, and `last <len> · <time> · <cause>` for the
   newest finished run.
7. **play** rows: `boost`, `hunt small snakes`, `hunt assist` (off),
   `value food` (on), `break timer`, `stats strip`, `auto join`, `radar`,
   `edge guard`, `lag guard`, `anti-stuck`, `food cluster`, `spawn shield`.
8. **session**: `runs`, `last`, `best` for this page load and `reset runs`.
9. **lifetime**: `best ever`, `total runs`, `played` (persisted in `sl.life`) and
   `reset lifetime`; a **causes** line below it counts saved runs by `wall`,
   `enemy` and `menu`.
10. **run history**: last ten finished runs (length, cause, duration and local
    time) from `sl.runs`, `clear history` and `export csv` (downloads
    `slither-runs-<yyyymmdd>.csv` with `cause,at,len,peak,ms`, ISO-8601 time,
    `exported` or `no export` in the footer).
11. **tuning**: sliders `careful`, `look ahead`, `turn cost`, `clearance`
    (`padExtra`, 0-240 px); section **kill**:
    `circle prey`, `kill weight`, `hotspot`.
12. **config** (`.sob-io`): `export` writes the live settings as pretty JSON into
    the textarea (and tries the clipboard); `import` loads the JSON in the box
    over the defaults, sanitizes, saves and repaints. Broken JSON shows
    `bad config` and changes nothing.
13. **reset defaults** and the footer: key help, `session m:ss`, version link and the
    update pill with up to two short note lines.

## config keys (`localStorage["sl.ui"]`)

| key | default | meaning |
|---|---|---|
| `theme` | `carbon` | `carbon`, `ember`, `moss`, `tide`, `light`, `rgb` |
| `enabled` | `true` | autopilot on / off |
| `preset` | `normal` | `safe`, `normal`, `aggro`, `custom` |
| `huntAssist` | `false` | intercept heading toward a smaller head; silent near the wall or under the lag guard |
| `huntAssistW` | `26` | weight of the intercept bonus |
| `valueFood` | `true` | square the orb size in food, top-food and cluster scores |
| `clusterFeed` / `clusterW` | `true` / `10` | food cluster steering |
| `spawnShield` | `true` | 1.8 s of open water after a respawn |
| `edgeGuard` | `true` | last 6% of the arena radius turns inward, no boost |
| `lagGuard` / `lagMinFps` | `true` / `24` | low fps stops boost and grows the safety pad by 25% |
| `antiStuck` / `stuckMs` / `stuckHoldMs` | `true` / `1200` / `1800` | no net progress past `stuckMs` locks one escape heading for `stuckHoldMs` and stops boost |
| `radar`, `stats`, `autoJoin`, `boost`, `hunt`, `breaks`, `assist`, `encircle` | on except `Hunt` and `assist` | behaviour toggles |
| `padExtra` | `26` | extra clearance pad around the head (0-240 px, the `clearance` slider); the turn radius still wins when larger |

## storage

| key | shape |
|---|---|
| `sl.ui` | settings object above |
| `sl.sess` | `{ d: yyyymmdd, ms, cap }` daily play budget |
| `sl.runs` | array of up to 10 `{ len, peak, ms, cause, at }`; cause is `wall`, `enemy` or `menu` |
| `sl.life` | `{ runs, best, ms, causes: { wall, enemy, menu } }` totals across page loads |
| `sl.upd.at` | timestamp of the last release check (6 h cache) |

## tests

```sh
npm run build          # meta + SHA256SUMS from the script header
npm run check          # syntax, version sync, 44 unit tests
npm run test:e2e       # headless Chromium replica; add --shots for docs/renders
```

The browser harness runs headless only with a temporary profile. It drives the
real picker, rows, diagnostics, death, auto join and stats clear buttons.
