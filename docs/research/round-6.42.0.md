# Round 6.42.0 - Slither.io tool landscape and what Wraith takes from it

Date: 2026-12-22. Scope: compare the free and paid slither.io mods, bots and
userscripts people actually install, see what they do for the player, and use
that to pick one new feature and the fixes for this round. All sources were
read on 2026-12-22.

## The field

| Tool | Price | Platform | Bot / automation | Other notable features | Source |
|---|---|---|---|---|---|
| **Slither Pro** | Free tier; Pro **$2.99/month** after a free trial | Chrome, Firefox extension | Pro only: multi-goal scored AI, 16-sector predictive avoidance, kill detection (cut-offs, head traps, coils), coil survival, adaptive strategy, auto boost / auto play / input lock, toggle with `T` | 40+ skins with aura and trails, live in-game chat, smart zoom, HUD (score, FPS, ping, kills, timer, coords), minimap, death recap, grid, themes | https://slitherpro.xyz/ , https://addons.mozilla.org/en-US/firefox/addon/slither-pro-game-mods , https://chromewebstore.google.com/detail/slither-pro-game-mods/enmfiochppnjpbfjfadankojkcngpgjm |
| **NTL MOD** | Free; team auth keys by donation | Chrome, Edge extension | Circle bot with border recognition (`T` twice), assist (`R`), border assist (drive along the wall) | WebGL renderer, IPv6, skins, up to 240 FPS cap and limiter, screenshots of kills and death, real-time leaderboards, ping-sorted servers, team sharing, stealth mode | https://chromewebstore.google.com/detail/ntl-mod-for-slitherio/hpgaehmokjbdfkbgkeifbfogjalkpfgb , https://microsoftedge.microsoft.com/addons/detail/aaennlfbcfpjgoogpigbamjeaegcnenh , https://ntl-slither.com/slither/modhelp.php , https://extwise.com/extension/ntl-mod-for-slither-io |
| **Stellar Mod** | Free | Chrome extension | Bot mode with path visualizer and adjustable circling distance; laser aim | Skins, zoom, minimap, FPS boost, teams with live map and SOS, leaderboards, server selection | https://chromewebstore.google.com/detail/stellar-mod-for-slitherio/mbecjoeblefjbagpdeleghnmlnmhejid , https://www.stellarslither.com/ |
| **Slither.io Autoplay Bot** (dillyboyha & ENI) | Free | Tampermonkey userscript (GreasyFork) | Full auto-play, "Hunter Mode" intercepts enemy heads, ~15-frame path prediction, smart boost | Custom draggable neon UI panel | https://greasyfork.org/en/scripts/583368-slither-io-autoplay-bot |
| **humaidan/slither_bot** | Free, MIT-style open source | Standalone scripts / Tampermonkey | `autopilot-ai.js` with EVADE, CUT, TRAP, FEAST, FARM, ROAM modes; `assisted-ai.js` only intervenes when a crash is imminent | `manual-recorder.js` observes manual play and prints a strategy report | https://github.com/humaidan/slither_bot |
| **j-c-m/Slither.io-bot** | Free, open source (2016) | Browser script | Classic bot with collision radius multiplier, auto respawn, visual debug, overlays | Hotkeys for overlays, zoom, quick respawn | https://github.com/j-c-m/Slither.io-bot |
| **BlueCannonBall/Slither.io-ML-Bot** | Free, open source (2020) | Browser script | ML bot with approach/avoid radius toggle, auto respawn | Leaderboard overlay, visual debug, mobile rendering | https://github.com/BlueCannonBall/Slither.io-ML-Bot |
| **iteacher/slither-bot** (Hoobs Slither Mod) | Free, open source (2025-12) | `mod.js` | Auto-eat and collision avoidance | Glassmorphic UI, scroll zoom, polar threat radar, persistent settings | https://github.com/iteacher/slither-bot |
| **Slither Wraith** (this repo) | Free, MIT | Tampermonkey userscript (slither.io, slither.com/io) | Full auto with loop cap, auto join/restart, hunt assist, boost guard, edge/lag/stuck/spawn-shield guards, predictive body model | 6 themes (carbon default), simple/advanced mode, radar, minimap, stats, run history, insights, records, weekly recap, session goal, death recap, verified updates (SHA-256) | this repository |

## What the comparison says

1. **Automation is the paid hook, safety is nobody's hook.** The only paid tier
   in the set (Slither Pro) gates the AI bot, auto boost and input lock behind
   $2.99/month. Free suites (NTL, Stellar, GreasyFork, humaidan) all ship some
   form of bot, and NTL/Stellar/GreasyFork compete on skins, teams, zoom and
   visual panels. None of the reviewed tools pairs an unattended loop with a
   brake for repeated bad runs: NTL and Stellar have a circle bot and an
   assist, humaidan switches strategy modes, Wraith has human-shaped limits
   (breaks, daily budget, size cap, loop cap) but kept looping after a streak
   of instant deaths.
2. **Trust matters more when login is involved.** ExtWise's review summary of
   NTL (17 positive, 7 neutral, 4 negative mentions analysed) lists connection
   and authentication failures as its main complaint (6 negative mentions:
   login rejections, disconnects during bot usage, high latency, confusing
   server setup) and asks for adjustable bot aggressiveness. Slither Pro
   requires a trial/subscription for its bot. Wraith needs no account, no
   server and no network except the GitHub update check, and verifies the
   update SHA-256 before saving it; keeping it that way is a selling point.
3. **Numbers players can read.** humaidan's `manual-recorder.js` prints a
   strategy report; Slither Pro and NTL list a death recap or kill/death
   screenshots. Wraith already keeps a run log, session summary, insights,
   records and weekly recap, but the 6.41.0 "vs prev" delta compared the two
   **oldest** saved runs instead of the newest two, so the headline number was
   wrong. That is fixed here.

## Decisions for 6.42.0

- **Tilt guard (new feature).** Full auto stops after `tiltMax` (default 4)
  short runs in a row, where a short run is a wall or enemy death below
  `tiltMinLen` (default 1,000 length). A run at or above the floor resets the
  streak; a run that ended because the player left to the menu is not a loss
  and resets it too. The stop reuses the existing halt path, so the loop line
  reads `fullauto: stopped: tilt guard · loop N`, the `run` diagnostic shows
  `halted`, and pressing start clears the halt and the streak. The session card
  gains `tilt 2/4 short runs` (`tilt off` when disabled); the `tilt guard` row
  and `tilt limit` slider (2-12) stay visible in Simple and Advanced like the
  loop cap. This is the Wraith answer to the gap in point 1: unattended play
  with a brake that mirrors the existing human-shaped budget.
- **Fix: stopped bot rejoined games.** `autoJoinTick` and `autoRestartTick`
  ran before the `CFG.enabled` check in the frame loop and never checked it,
  so the main `stop` button and `F10` still pressed Play Again. Both now
  return early when the autopilot is off (their own comments already promised
  "while the bot is on").
- **Fix: stale checkboxes.** `syncPanel` did not refresh `full auto`,
  `auto join`, `auto restart`, `minimap` or `spawn shield`, so reset defaults
  and config import left the panel showing the old ticks. It now refreshes
  them plus the tilt guard row and slider.
- **Fix: "vs prev" compared the oldest saved runs.** The run log is newest
  first (`finishRun` unshifts); `sessionSummary` walked it and overwrote
  `last`/`prev` on every entry, ending on the two oldest entries. It now takes
  the first two valid entries. Tests 6.30, 6.37 and 6.41, which had encoded
  the wrong order, were updated to the real storage order.

## Not verified

- No live game on the public slither.io servers was played in this round. The
  new logic is covered by unit tests over pure helpers and stubbed ticks, and
  the headless replica e2e; live-server behaviour and the game's own canvas
  offsets remain out of scope for this round.
- Competitor feature lists and pricing come from their store pages and sites
  as read on 2026-12-22 and were not installed or bought to test.
