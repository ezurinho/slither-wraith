# Slither Wraith panel map

One userscript (`slither-wraith.user.js`) mounts three roots plus a chip and a death recap
on `slither.io` and `slither.com/io` (both hostnames plus `www.` are in `@match`;
each root exposes `data-host`). Everything is lowercase on purpose and nothing has gradients or
glows. Motion is 140-180 ms on transform and opacity only, and every transition
stops under `prefers-reduced-motion` (the rgb hue holds at teal; the running
dot pulse stops too, including on pseudo-elements).

## roots

| root | class | where | what |
|---|---|---|---|
| stats strip | `.sob-stats` | top left | fps (game `window.fps`/`lrd_mtm` rate, script fallback; title says which), game server ping (`window.bso.ptm`, page probe fallback), real length (game `fpsls`/`fmlts`/`fam` formula), session peak, rank (`#3 / 412` from the game leaderboard packet, title adds `· best #N` and `· biggest N`, local fallback), hide `x` |
| hud | `.sob-hud` | bottom left | state, length, fps (game rate when present), sparkline (line and soft fill follow the `--acc` accent, fallback `#3ddc8f`), threat radar, minimap `.sob-minimap` (140 px default, `minimapSize` 100-220 px, real arena wall + enemies + food + amber moving food dots + the last death spot as a red cross + dim red crosses for the recent death zones (up to 8, 5 minutes each), toggle `minimap`), danger badge (`data-near` / `data-near-state`), threat/boost/session gauges, the `goal` line (`current / target`, `goal off` when the session goal is off, `done` when reached) and the `kills` line (session kills and kills per minute, `0` before the first kill); the `hud` row hides the whole HUD |
| panel | `.sob-panel` | top right, draggable by the header (drop position saved in `sl.panel`) | state tag, theme button, mode button, command bar, workspace tabs, stats cards, tuning |
| death recap | `.sob-recap` | bottom centre, 6 s after a life ends | length, peak, kills, time, cause, `new best` badge, click to dismiss |
| chip | `.sob-chip` | bottom right | `wraith`; opens the panel again when closed |

## keys

| key | action |
|---|---|
| `F6` | download the telemetry log as JSON |
| `F7` | show or hide the panel |
| `F8` | start or stop the autopilot |
| `F9` | toggle boost |
| `F10` | stop now and ignore the mouse for 5 s |
| `z` / `x` / `c` | zoom in / zoom out / reset zoom to 1.00x |
| `p` | save the game canvas as a PNG screenshot |
| mouse wheel | zoom in or out over the game (the `wheel zoom` row turns it off) |
| `/` or Ctrl+K | put the cursor in the settings search box (advanced mode, panel open) |
| `1` / `2` / `3` / `4` | switch tabs in advanced mode: play, stats, tune, config (panel open, key not bound to an action) |
| Escape | close the theme picker first, then the open panel; a waiting rebind cancels first |

Hotkeys and the wheel zoom are ignored while typing in the config box, the
session goal input or any other form control. Every key except the wheel can be
changed in the `keys` card on the config tab. The defaults are in the table
above; a key already in use swaps with the old key, Escape cancels a rebind and
`reset keys` puts every key back. Escape closes the panel when it is open;
when the theme picker is open, Escape closes the picker first. A waiting
rebind cancels first and form controls keep their own Escape. In advanced mode with the panel open, `1`, `2`, `3` and
`4` switch tabs (play, stats, tune, config); a key bound to an action keeps
its action and typing in a box is never touched. A
trackpad sends many small wheel events, so the wheel collects them until
`WHEEL_STEP` (60) before one zoom step; a mouse wheel notch (100 or 120) steps
at once, and line-mode wheels count about 33 px per line.

## panel sections

1. **header**: status dot (pulses while running), `autopilot`, theme button
   (shows the current skin; opens the picker), mode button (`.sob-mode`:
   `simple` / `advanced`), close button (`.sob-x`, `aria-label="Close the panel"`),
   and the state tag (`.sob-state-tag`: `live` / `joining` / `menu` / `off` /
   `halted`). `joining` shows while the game sets `window.want_play` or
   `window.connecting` (Play was pressed and the next race is loading).
   Simple is the default and hides every node marked `data-adv` (the tab bar,
   play toggles, lifetime, run history, insights, session goal, health, steer
   trace, tuning, kill, config, reset). Advanced shows all of them in four
   tabs. The mode is saved in `sl.ui` (`mode`), carried by export/import and
   reset to simple by reset defaults.
2. **main button**: `stop` / `start`.
3. **theme picker** (`.sob-pick`): `carbon` (default), `ember`, `moss`, `tide`,
   `light`, `rgb`, each chip with its accent dot. The picker is flat; the
   choice is saved in `sl.ui`. Under the chips, the `accent` row
   (`.sob-pick-accent`) has a color input (`.sob-accent-color`, `#rrggbb`) and
   a `theme accent` button. A custom color sets the `--acc`, `--acc-2`,
   `--acc-bg`, `--acc-line` and `--acc-hover` variables on the panel, HUD,
   stats strip, chip, recap and goal toast; `theme accent` clears them and
   goes back to the skin accent. The input shows the skin accent when no
   custom color is set; picking another theme updates the swatch right away,
   and a custom color still wins over the theme.
3b. **tabs** (`.sob-tabs`, advanced only, sticky under the header):
   `play`, `stats`, `tune`, `config`. Every tab node is a direct child of the
   panel body with `data-tab="<id>"`. CSS hides nodes whose `data-tab` is not
   the active tab while `data-mode="advanced"`. The command bar (main button,
   picker, presets, assist, diagnostics) and the footer have no `data-tab` and
   stay visible on every tab. The active tab lives in memory (`panelTab`,
   default `play`) and is copied to `body.dataset.tab`. Each tab remembers its
   own `body.scrollTop` while the page is open; switching tabs saves the old
   position and restores the new one, and clicking the current tab keeps it.
   - `play`: `play` section with `test sound` and `screenshot`, then sub-headers
     `boost`, `hunting`, `loop`, `safety`, `hud and sound`, `server` and `skin`
     over the behaviour toggles and the server and skin cards.
   - `stats`: session, today, run history, insights, weekly recap, records,
     last 14 days, lifetime, session goal.
   - `tune`: tuning sliders (including `zoom` 0.50x-1.50x, `wake wait`,
     `radar range` and `daily budget`), `wheel zoom` row, `smooth zoom` row,
     `reset zoom` button, kill, health, steer trace.
   - `config`: config export/import/download box with `backup`, `restore` and
     `load file` in a second row (`.sob-cfg-row`), `keys` card, keys line,
     reset defaults and the `reset panel` button side by side (docks the panel
     back to the top right and clears `sl.panel`).
3c. **settings search** (`.sob-search-row`, advanced only): sits right under
   the tabs with no `data-tab`, so it stays on every tab; simple mode hides it
   with CSS. The box (`.sob-search`, placeholder `find a setting`,
   `aria-label="Find a setting"`) filters every tab by the text, title,
   placeholder and aria label of each row. While a query is active the panel
   gets `data-search="1"`, matching rows and their section headers keep the
   current tab, and the rest get `data-tab="__none"` so the tab CSS hides
   them. The count (`.sob-search-n`) reads `3 hits`, `1 hit` or `no hits`. The
   `×` button (`.sob-search-x`) or Escape in the box clears the search, and so
   do a tab click, a switch to simple mode, config import and reset defaults.
   `/` or Ctrl+K focuses the box while the panel is open in advanced mode.
4. **presets**: `safe`, `normal`, `aggro` (caution, look-ahead, turn weight, boost duty).
5. **assist**: `assist off` / `assist on`; only moves the cursor toward the escape
   heading while the autopilot is off, never presses a button or boosts.
6. **diagnostics** (`.sob-diag`): `game joining/menu/live/waiting` (while
   `window.want_play` or `window.connecting` is true the pill reads `game
   joining`; the menu pill adds `· join N.Ns` while full auto or auto restart
   waits, or `game menu · break Ns` while the human model is on a break
   (`onBreak()`)), `inject ok`, `run ok` or
   `halted`, `server <ip:port>` while live (plus `· #N` from `window.real_sid`
   when known), `wall <dist>` (distance to the real
   arena border), `border <r>` / `border <r> · shrink` while the dynamic border
   is smaller than its start radius, `zoom N.NNx` while
   the view zoom is not 1.00x, `low graphics` while the low quality row is on,
   `edge guard`, `lag guard · N fps`, `net guard`
   while game data is quiet, `game lag` / `game lag · x0.6` while the game
   itself reports lag (`window.lagging`, `window.lag_mult`), `anti-stuck`,
   `spawn shield`, `hunt assist`,
   `boost guard` while the guard holds a boost back, `prey N` while moving food
   orbs are in range, `last <len> · <time> ·
   <cause>` for the newest finished run (plus `· N kills` when it had kills), `danger <dist>` when the nearest enemy
   head is inside `warnDist`, `goal done` while the session goal is reached,
   `bg play · N` for 30 s after the last game frame pumped in a hidden tab,
   `reconnect in N.Ns` / `reconnect try N` / `reconnect failed` for auto
   reconnect, `awake` / `awake denied` / `awake unsupported` for keep awake,
   `champion` / `champion · <score>` while the game shows the victory screen
   (`want_victory_message`, score from `window.victory_score`), `menu open ·
   skin` / `menu open · server` / `menu open · cosmetic` / `menu open · code`
   while `menuOpen(win)` names a game menu (the skin picker `choosing_skin` or
   the skin builder `building_skin`, the server picker `choosing_server`, the
   cosmetic picker `selecting_cosmetic`, the code entry box `entering_code`;
   the champion screen wins over the others), `team <a> · <b>` / `team mode`
   from `teamInfo(win)` while `window.team_mode` is on, and `script error · N`
   for a minute after a caught frame or paint error. While `menuOpen(win)` is
   truthy, the champion screen is up, or `window.want_play` is true, auto join
   and auto restart wait and schedule nothing; while the human model is on a
   break (`onBreak()`: `CFG.breaks` is on and `S.breakUntil` is still in the
   future) auto join, auto restart and auto reconnect wait and schedule
   nothing, and starting a break clears `S.joinAt`, `S.restartAt`,
   `S.backoffMs` and `S.reconnectAt`; the Play button comes from the
   game `window.play_btn` object (`elem`, `disabled`) and a disabled button is
   never clicked.
7. **play** rows: `boost`, `boost guard` (on), `farm boost` (off),
   `hunt small snakes`, `hunt assist` (off), `value food` (on), `moving food`
   (on), `sound cues`
   (off), `break timer` (on, `CFG.breaks`: starts a break after a random session; the break pauses auto join, auto restart and auto reconnect and clears the pending join, restart, backoff and reconnect timers), `shot on death` (off), `shot on kill` (off),
   `shot on best` (off), `shot on champion` (off), `shot on goal` (off, `CFG.autoShotGoal`),
   `tab title` (off, `CFG.tabTitle`: puts length and goal progress in the browser tab title while live, shows `menu` / `stopped` / `goal done` / `off` on the other states and `break` while on a break, and restores the page title when off),
   `close warning` (off, `CFG.closeWarn`: asks the browser before closing or reloading the tab while the bot is on and a race is open; the menu, a stopped bot and a halted bot never ask),
   `stats strip`, `full auto`, `loop cap` slider (0-50 runs, `no cap` at 0, `CFG.fullAutoMaxLoops`), `tilt guard` row and `tilt limit` slider (2-12 short runs, `CFG.tiltMax`, `CFG.tiltGuard`),
   `auto join`, `join wait` slider (1.5-10 s, `CFG.joinMaxMs` / `CFG.joinMinMs`, step 0.1), `auto restart`, `champion continue` (on), `champion message` row (advanced: `.sob-champ-msg` with `.sob-champ-input`, `save message` and `clear message`; saves `championMsg` and fills `#victory` / `window.victory` on a win; when empty, text typed by hand in the box is kept), `stop at champion` (off, `CFG.stopChampion`: on the champion screen the autopilot stops instead of pressing Save Message; the state tag, loop line and tab title say `champion`; pressing Start while the champion screen is still open sets `S.champContinue` so the bot presses Save Message and keeps going, and leaving the screen or a new champion screen clears it; visible in simple mode), `auto reconnect` (on), `background play` (on),
   `keep awake` (off), `hud` (on), `radar`, `minimap`,
   `danger alert` (on), `session goal` (on), `stop at goal` (off, `CFG.stopAtGoal`), `edge guard`, `lag guard`,
   `low graphics` (off, writes `qual`, `want_quality`, `high_quality`, `gla`, `qsm` and `wdfg`), `auto low graphics` (off, `CFG.autoLowGraphics`: turns low graphics on after `lagHoldMs` under `lagMinFps` fps, even with the lag guard row off), `net guard` (on), `anti-stuck`, `food cluster` (on; reset defaults and import sync the row box),
   `spawn shield`. Toggling a non-steering row keeps the play preset; the
   boost, boost guard, farm boost and hunt rows still mark it `custom`. The play
   header carries the **test sound**
   button (`.sob-mini`), which plays the goal cue once even while the toggle is
   off and confirms `cue played` or `no audio` in the footer, and the
   **screenshot** button, which saves the game canvas as a PNG or says
   `no screenshot`.
   The **server** card (`.sob-srv-now`, `.sob-srv-box`, `.sob-srv-row`) shows
   the current server, a forced server for the next join, or `server auto`.
   The list reads `window.sos` (active, non-tainted servers only, sorted by
   ping then players) and each `.sob-srv` button joins that server. The
   `filter servers` box (`.sob-srv-filter`, `aria-label="Filter servers"`) in
   the `.sob-srv-filter-row` searches the full active list by ip, port or
   `#id` and shows up to 12 matches; the count line (`.sob-srv-count`) names
   every match (`20 of 25 servers`), `48 servers` with no filter, or
   `0 of 48 servers` with `no server matches` in the box. Its title reads
   `Showing the top 12 of 20 matches` while some matches are hidden and clears
   when every match is listed or none match. The filter text lives in `S.srvFilter` and
   stays across list refreshes. Each row
   title adds `· server #N` from the game `sid` when it is above zero. The `ip:port` input
   with `join`, `auto` and `best` buttons joins a custom server, clears the
   forced one, or joins the active server with the lowest ping. Pressing Enter
   in the input runs `join`. While a race is
   live, `join` sets the server for the next join and does not cut the current
   race. The `save` button saves the typed server, or the current or forced
   server when the box is empty, to `sl.srv` (up to 8) and clears the box.
   `clear saved` removes them all, `refresh` asks the page for a fresh list
   (`requestServerList`: the page `getData` and `loadSos` hooks for
   `https://slither.io/i80124.txt`, with the local `window.sos` list as
   fallback; it turns `window.forcing` off around `loadSos` and puts it back
   after, even on a throw, so a forced server does not block the refresh, and
   the count and `bestServer` read up to 1000 servers), `copy` (`serverCopyText`) puts the current server, or the forced
   next server on the menu, on the clipboard (`copied` / `no server`), and
   each saved row (`.sob-srv-saved`) joins or removes one server; when the
   saved server is in the current `window.sos` list its row shows live ping and
   players (`42ms · 120`) and its title adds `· server #N`, else it reads
   `saved`. The
   **best on join** row picks the active, non-tainted server with the lowest
   ping before each auto join, auto restart or auto reconnect; a server picked
   by hand is kept. The **sort by players** row (`serverSortPlayers`, off by
   default) sorts the server list box by players, with ping as the tie breaker,
   and saves in `sl.ui`. IPv6
   servers show with brackets, like `[2001:db8::1]:443`, in the pill, list,
   forced line and saved list. The **skin** card
   (`.sob-skin-now`) shows the current skin, the `prev skin` and `next skin`
   buttons skip skin 42 and wrap at `max_skin_cv`, the `skin` input with `set`
   (or Enter) jumps to a skin number, and the `random skin` row picks a random skin
   before each run. Skin changes write the game's `localStorage.snakercv` and
   `want_custom_skin` keys and call `setSkin` while live. The **cosmetic**
   card (`.sob-sub` `cosmetic`, `.sob-skin-now`) shows the current accessory
   and adds `prev cosmetic`, `next cosmetic` and `none`. It cycles the
   unlocked items from `window.actco` and `window.accessories`, writes
   `localStorage.cosmetic` and sets `slither.accessory` while live. The
   `random cosmetic` row (`cosmeticRandom`, off by default, title `Pick a
   random unlocked cosmetic before each run`) picks one unlocked item before
   each run.
   The **background** card (`.sob-sub` `background`, `.sob-skin-now`,
   `.sob-srv-row`) shows `background game` or the chosen color and adds
   `game`, `black`, `slate`, `navy`, `moss` and a `custom` row with a color
   input (`.sob-bg-color`). A flat color or any `#rrggbb` color replaces the
   game background pattern through `window.bgp2`; `game` restores the saved
   pattern. The active button has class `on`.
   The **filter** card (`.sob-skin-now` line `filter none`, `.sob-srv-row` with
   `none`, `bright`, `night` and `warm` buttons) sets a CSS filter on the game
   canvas only (`window.mc` or the first canvas): `brightness(1.15)`,
   `brightness(0.85) contrast(1.1)` or `sepia(0.25) saturate(1.15)`. The active
   button has class `on` and `aria-pressed="true"`, the line reads `filter <name>`,
   and the choice is saved in `sl.ui` (`filter`). Under the filter buttons sits the
   `death zones` row (`CFG.deathZones`, on by default, visible in simple mode): off
   skips the dim crosses for the recent death zones on the minimap, while the last
   death spot keeps its bright cross.
   The **name** card (`.sob-sec` `name`, `.sob-name-row`, `.sob-name-input`,
   `.sob-name-now`, `.sob-name-hist`) sits on the config tab. `set` (or Enter) saves the trimmed
   name in `sl.name` (up to 24 chars) and fills the game `#nick` box; `clear` forgets
   the name and empties the box. The `.sob-name-hist` row shows the last five
   saved names from `sl.names` as `.sob-name-chip` buttons, newest first; one
   click fills the box, saves the name and moves it to the front. Clearing the
   name keeps the history. The `.sob-name-now` line reads `name <saved>`
   and adds `· live <nick>` when `window.my_nick` differs. The **keys** card (`.sob-keybox`, `.sob-key-row`, `.sob-key-btn`)
   sits on the config tab with one button per action: log, panel, start/stop,
   boost, stop now, screenshot, zoom in, zoom out and zoom reset. Click a
   button, then press a key; Escape cancels and `reset keys` restores the
   defaults. The keys line and the footer key help follow the current keys.
8. **session**: `runs`, `last`, `best`, `kills` for this page load, the last-run score rate line `.sob-rate` (`data-kmin`, `data-khh`, `fast` at 40K/min or more), the survival line `.sob-survive` (`best time` and `avg length` from the saved runs; `data-best-ms`, `data-avg-len`, `data-runs`), the kills-per-minute line `.sob-kpm` (`kills/min` and `kills/hh` from the session kills and elapsed time; `data-kpm`, `data-khh`, `data-kills`), the boost budget line `.sob-boost` (`boost 3.5s / 20s · 34% cap · 3.3s left` or `· held`, class `full`; `data-used`, `data-cap`, `data-left` from the logged bursts against `boostDuty`/`boostWindowMs`), the loop line `.sob-loop` (rejoin count and phase, break countdown `fullauto: break 42 s · loop N` / `loop N · break` with `data-code="break"`, stop reasons including `fullauto: stopped: goal · loop N`; `data-code`, `data-loops`, `data-full`, `data-backoff`), the FPS pill `.sob-fpsrow` (`fps 60 · ok`, `low N.N s`, `lag N.N s · backoff x2`; `data-code`, `data-fps`, `data-backoff`), the session summary card `.sob-sesscard` (runs, best, time, kills, avg, session peak, loops and average time per run; `data-runs`, `data-best`, `data-ms`, `data-kills`, `data-avg-len`, `data-peak`, `data-loops`, `data-per-run`, `data-delta`), the tilt guard line `.sob-tilt` (`tilt 2/4 short runs`, `tilt off` when disabled, `tilt —` before the first short run; `data-streak`, `data-max`, `data-on`, class `bad` at the limit), the pace line `.sob-pace` (`pace +240 vs best`, `pace -80 vs best`, `pace even`, `pace —`; `data-delta`, `data-best`, classes `up`/`down`), the daily budget line `.sob-budget` (`budget 34m left` from `sl.sess` and `S.playedMs`, or `budget —` before the first budget; `data-left`, `data-cap`), the run-to-run change (`· +120 vs prev` / `· -80 vs prev` from `runDeltaText`, newest two saved runs) and `reset runs`.
8b. **leaderboard** (`.sob-lb`, `.sob-lb-row`, `.sob-lb-line`): live top five
    players from the game leaderboard (`lbn` names, `lbp` scores, `lbs`
    ranks). Each row shows rank, name and score; the self row has class `self`.
    The line reads `top 5 · you #3` or `leaderboard — no data`.
9. **lifetime**: `best ever`, `total runs`, `played`, `kills` (persisted in `sl.life`) and
   `reset lifetime`; a **causes** line below it counts saved runs by `wall`,
   `enemy` and `menu`; a `.sob-champ-line` reads `champion wins N · best X`
   (or `champion wins —`) from `sl.champ`; reset lifetime clears it.
10. **today**: `runs`, `best` and `play` goals (`goalRuns` / `goalBest` /
    `goalMin`) with flat bars, plus a fourth `kills` goal row in its own box
    `.sob-goals-kills` (`data-goal="kills"`, `goalDayKills`, 1-50, default 5,
    visible in simple mode) that counts the day kills plus the open run kills
    and reads `3 / 5`, class `done` at the target. Both `.sob-goals` boxes
    carry `data-kills` and `data-goal-kills`. `reset today`, and seven
    `.sob-bday` columns for
    the last seven local days (height is runs against `goalRuns`, today has
    `.on`); totals live in `sl.daily` and a live run counts towards best,
    minutes and kills. A `.sob-daykills` line under the goals reads `today kills N ·
    X/min` (or `today kills 0`) with `data-kills` from the day totals plus the
    open run kills (`S.runOpen ? S.kills : 0`), so kills show before the run
    ends and are saved once on death. Each `.sob-bday` title adds `· N kills`
    when that day has kills.
11. **session goal**: `.sob-sgoal` with mode buttons `length` / `time` /
    `kills` (`.sob-sgoal-mode`, `aria-pressed`), an editable `.sob-sgoal-input`
    (1-50 for kills), a flat progress bar and `current / target` readout, a
    `.sob-sgoal-eta` line (remaining clock in time mode; length mode measures
    the growth rate from the 2 s `S.hist` samples and shows `eta m:ss · N/s`
    only with eight samples and a positive gain, else `eta —`; kills mode
    stays `eta —`), plus `reset goal` in the section header. It exposes
    `data-mode`, `data-current`, `data-target`, `data-progress`, `data-reached`
    and `data-on`. Length tracks the session peak; time tracks
    `Date.now() - S.goalStartAt`; kills tracks `S.killSession` since the last
    reset (`S.goalKillBase`). Reaching the target opens `.sob-goal-alert.on`
    once (`length goal · 5,000 reached` / `time goal · 15 min reached` /
    `kill goal · 3 kills reached`), adds the `goal done` pill and stays
    dismissed until reset or edit. A length reset starts from the current size
    and a kills reset starts from the current session kills; `reset runs`
    clears `S.goalKillBase` too, so the kills goal can be reached again. A
    `.sob-sgoal-hist` line reads `done N` (or `done N · last length 2,000 ·
    14:05`, `last time 15 min`, `last kills 3`) from `sl.goalhist`; each arm
    counts once and `data-goal-done` repeats the count.
12. **run history**: last ten finished runs (length, cause, duration, local
    time and kills) from `sl.runs` (`{ len, peak, ms, cause, at, kills }`;
    old runs read as zero), `clear history` and `export csv` (downloads
    `slither-runs-<yyyymmdd>.csv` with `cause,at,len,peak,ms`, ISO-8601 time,
    `exported` or `no export` in the footer; the CSV keeps its five columns).
    A history row adds `· N kills` when the run had kills. Above the rows, `.sob-runbars`
    draws the last ten runs oldest to newest as `.sob-rbar` bars (`data-cause`,
    `data-len`, `data-best`, `data-kills`, `.best`, cause colour, range tooltip
    with `· N kills` when above zero) and
    `.sob-runline` reads `last N · longest X · median Y`; an empty log says
    `no runs yet`. The `.sob-filters` row has
    `.sob-filter` buttons `all`, `wall`, `enemy`, `menu` with
    `data-filter` and `aria-pressed`; a filter hides non-matching rows
    (`.sob-hist .empty` says `no <cause> runs yet`) and `clear history`
    resets to `all`.
13. **insights**: `.sob-insight` grid with `avg length`, `avg time` and
    `trend` (`data-runs` and `data-trend`; newest half against older half,
    requires four saved runs, `up`/`down` class), a `.sob-focus` line with
    `data-focus` (`wall` / `enemy` / `menu`) naming the setting to adjust,
    `copy summary`, which copies a one-line plain-text summary of those totals
    (lifetime, focus and today), `export json` which downloads `slither-stats-<yyyymmdd>.json`
    (`version`, `exportedAt`, `lifetime`, `daily`, `runs`), and `export days`
    (`.sob-mini`, `daysCsv(S.daily)`), which downloads
    `slither-days-<yyyymmdd>.csv` with the header `date,runs,best,ms,kills,last`
    and one row per saved day, oldest first; `last` is the length of the
    newest run of that day and stays empty on old days, and the footer says
    `exported` or `no export`.
14. **health**: `fps avg`, `fps min` (last 60 one-second samples), `ping avg`,
    `ping max` (last 16 local favicon probes, one every 15 s), a
    `health good/fair/poor/waiting · jitter N ms · ping N probes` line and
    `reset health`.
15. **steer trace** (`.sob-trace`, `steer trace`): the last planner decision with `margin`, `danger`, `scored` (`N/total`), `reward`, a `why <reason> · <turn> · N rejected` line and a `recent N · reason count ...` mix, plus **reset trace** in the section header. It exposes `data-reason`, `data-deg`, `data-scored` and `data-rejected`; an empty trace shows `why —` / `recent —`. Reasons stay lowercase and bounded; junk sanitizes to `cruise` or empty.
15b. **weekly recap** (`.sob-week`, `weekly recap`): `days` (`n/7`), `runs`, `best day`, `streak` (with `best N`), the `week N/7 days · N runs · avg N/day · best N (MM-DD) · streak N (best N)` line, a `.sob-week-kills` line (`weekKills`: `week kills N · X/min` or `week kills 0`, `data-kills` on the line and on `.sob-week`) and `copy recap`; the numbers come from the saved daily totals of the last seven local days plus the open run kills and time (`S.runOpen ? S.kills : 0`, `now() - S.runStartAt`), so the line moves during a run and never counts a kill twice after death. `weekRecap` adds a `kills` sum and the one-line recap text stays the same. `lastDays` rows keep `kills`; the last 14 days bar for today adds the open run kills to `data-kills` and its title, and other bar titles add `· N kills` when above zero.
    The chip under it (`.sob-week-delta`, `weekDelta`) compares the current seven days with the seven before: `vs last week · runs +2 (+50%) · time +4m 10s · best 72 → 98` (the time delta is signed `+45s`/`-1m 5s`/`0s`, best stays `best 72` when equal), `↑`/`↓`/`→`, classes `up`/`down`/`flat`, data `data-diff`, `data-pct`, `data-now`, `data-before`, `data-diff-ms`, `data-best-now`, `data-best-before`, and `vs last week — no earlier week yet` without an earlier week.
16. **tuning**: sliders `careful`, `look ahead`, `wake wait` (`human.respawnMax` / `human.respawnMin`, 0.4-1.8 s, step 0.1, default 1.8 s), `turn cost`, `clearance`
    (`padExtra`, 0-240 px), `zoom` (0.50x-1.50x, relative to the game zoom),
    `ui scale` (`uiScale`, 0.80x-1.40x, scales the panel, HUD, stats strip,
    chip, recap and goal toast), `minimap size` (`minimapSize`, 100-220 px,
    default 140 px, resizes the HUD minimap canvas), `radar range` (`senseRadius`, 400-1800 px, step 100, default 1000 px, radar span and food sense range), `boost gap` (`boostSafe`, 100-600 px),
    `boost duty` (`boostDuty`, 5-100%), `boost min size` (`boostMinSize`,
    0-2000), `cue volume` (`soundVol`, 0-100%), `danger distance`
    (`warnDist`, 100-600 px),
    `daily runs`, `daily best`, `daily minutes`, `daily kills` (`goalDayKills`, 1-50, step 1, default 5; title `Kills today that fill the daily kills goal bar`), `daily budget` (`sl.sess` cap, 0-240 min, step 1, `auto` at 0 picks a random 55-140 min; any other value is today's play limit); section **kill**:
    `circle prey`, `kill weight`, `hotspot`.
17. **config** (`.sob-io`): `export` writes the live settings as pretty JSON into
    the textarea (and tries the clipboard); `import` loads the JSON in the box
    over the defaults, sanitizes, saves and repaints. Broken JSON shows
    `bad config` and changes nothing; a backup file in the box shows
    `use restore`. `download` saves the same JSON as `slither-config.json` and
    says `config saved` or `no download`. `backup` (in the `.sob-cfg-row` under
    the three buttons) fills the box and saves `slither-backup.json` with
    `{ app: "slither-wraith", version, at, data }`, where `data` holds every
    `sl.*` key as text (`sl.ui`, `sl.sess`, `sl.runs`, `sl.life`, `sl.daily`,
    `sl.goalhist`, `sl.name`, `sl.names`, `sl.srv`, `sl.pace`, `sl.champ`,
    `sl.panel`); it says `backup saved` or `no download`. `restore` arms on the
    first click (`press again`, `press again to restore`) and on the second
    click writes the keys back, then reloads the settings, runs, lifetime,
    daily totals, champion wins, pace, budget left, name box, name chips,
    saved servers and panel dock; it says `restored` or `bad backup`. A
    restore keeps the run switch as it was and saves it. Typing in the box
    disarms a waiting restore. `load file` (the third button in
    `.sob-cfg-row`) opens a hidden file input (`.sob-file`, `accept=".json,application/json"`)
    and reads the picked file into the box: a backup file arms the restore
    and says `file loaded · press restore`, a config file says
    `file loaded · press import`, and junk says `bad file` and leaves the box
    alone.
18. **reset defaults** and the footer: key help, `session m:ss`, version link and the
    **update pill** (`#sob-upd.sob-upd-pill`, `data-state="idle|checking|ok|new|err"`,
    visible outside every card and never inside a menu): `check update` -> `checking` ->
    `up to date` / `update vX.Y.Z` / `retry update`. The pill is hidden (`display:none`)
    in every state except `new` (idle, checking, ok and err are silent), and the anchor
    starts with `style="display:none"`: it shows only when a newer release exists. On `new` the pill links to the
    release page, `#sob-upd-note.sob-note.on` shows ONE short changelog line (first
    bullet of the release body) and `#sob-upd-get.sob-upd-get` (`download vX.Y.Z`)
    points at `releases/download/vX.Y.Z/slither-wraith.user.js`. The check runs once
    per release per six hours (`localStorage["sl.upd.at"]` = `{v, at, latest, note, asset}`,
    6.38.0). A fresh record is painted with no network call (`readUpdateCache` /
    `paintUpdateFromCache`): a newer tag keeps the pill, note and link across reloads,
    an up-to-date tag stays hidden. The download (`saveVerifiedUpdate`) fails closed:
    no `SHA256SUMS.txt` entry, a hash mismatch or a file whose `@version` differs from
    the tag is never saved; the footer says `checksum missing`, `checksum mismatch` or
    `version mismatch` and the release page opens instead. **reset defaults**
    keeps the run switch and today's `sl.sess` play time and cap, restores
    every setting to its default, re-arms the session goal (`resetGoalState`:
    `S.goalHit` and `S.goalAlert` clear and a kills goal starts from the
    current `S.killSession`), clears the server filter (`S.srvFilter` and the
    box) and refreshes the full server list. The open play time flushes to
    `sl.sess` when the tab is hidden, before the page unloads (`beforeunload`)
    and on `pagehide`; a sliver under 0.5 s is ignored.
19. **death recap** (`.sob-recap`): off until a life ends; `.sob-recap.on` opens
    with `data-open="true"`, `data-cause`, title `died · <cause>` or
    `ended · menu`, a `.sob-recap-grid` of `length`, `peak`, `kills`, `time`,
    a `.sob-recap-best` badge when the life beat the saved best, and a click
    dismiss; auto-hides after 6 s. The radar draws the last death spot as a
    small red cross while it is inside the radar window, and the minimap draws
    the same cross while the spot is inside its view. The minimap also draws
    dim red crosses for the recent death zones (`S.deadZones`, up to 8, 5
    minutes each) before the bright cross.

## config keys (`localStorage["sl.ui"]`)

| key | default | meaning |
|---|---|---|
| `theme` | `carbon` | `carbon`, `ember`, `moss`, `tide`, `light`, `rgb` |
| `tab` | `play` | last open tab: `play`, `stats`, `tune` or `config`; junk falls back to `play`; reset defaults returns to `play` |
| `enabled` | `true` | autopilot on / off |
| `preset` | `normal` | `safe`, `normal`, `aggro`, `custom` |
| `huntAssist` | `false` | intercept heading toward a smaller head; silent near the wall or under the lag guard |
| `huntAssistW` | `26` | weight of the intercept bonus |
| `valueFood` | `true` | square the orb size in food, top-food and cluster scores |
| `movingFood` | `true` | read `window.preys`, give moving food orbs a higher food weight, draw them as larger amber dots on the radar and minimap, show the `prey N` pill |
| `clusterFeed` / `clusterW` | `true` / `10` | food cluster steering; reset defaults and import sync the `food cluster` row box |
| `spawnShield` | `true` | 1.8 s of open water after a respawn |
| `edgeGuard` | `true` | last 6% of the arena radius turns inward, no boost |
| `lagGuard` / `lagMinFps` | `true` / `24` | low fps stops boost and grows the safety pad by 25% |
| `netGuard` | `true` | game socket quiet for more than 250 ms: pad grows 25%, boost stops, hunts and clusters are skipped for 15 s |
| `bgPlay` | `true` | hidden tab keeps playing: a worker (or game socket) pumps `oef` with `no_raf` and ticks the bot |
| `autoReconnect` | `true` | when the game socket drops while live, call the game `connect()` again after 1.5-3 s, at most 3 tries in 60 s, then try again in the next minute |
| `autoBestServer` | `false` | before each auto join, auto restart or auto reconnect, force the active server with the lowest ping from `window.sos`; a forced server is kept; reset defaults and import sync the row box |
| `autoChampion` | `true` | on the champion screen, press the game's Save Message button after 1.2-2.4 s so full auto keeps going; off leaves the screen alone; only `false` turns it off |
| `championMsg` | `""` | short message (single line, up to 140 chars, control chars and extra spaces cleaned) filled into the game Save Message box (`#victory` / `window.victory`) on a win; when empty, text typed by hand in the box is kept when Save Message is pressed; reset defaults clears it |
| `keepAwake` | `false` | hold a screen wake lock while the bot runs (needs HTTPS and a visible tab) |
| `zoom` | `1` | game view scale 0.5-1.5 relative to the game zoom for the current length (slider 0.50x-1.50x, wheel, `z` / `x` / `c`); 1 leaves the game scale alone and snaps back to the game target, any other value writes `window.gsc` and `window.desired_gsc` every frame |
| `uiScale` | `1` | scale 0.8-1.4 for the panel, HUD, stats strip, chip, recap and goal toast (slider 0.80x-1.40x); 1 leaves the styles alone |
| `minimapSize` | `140` | HUD minimap size in pixels, 100-220 (slider `minimap size`, step 10); the canvas width and height follow it |
| `senseRadius` | `1000` | radar span and food sense range in pixels, 200-2000 (slider `radar range`, 400-1800, step 100) |
| `joinMinMs` / `joinMaxMs` | `1400` / `3800` | auto join wait in ms (slider `join wait`, 1.5-10 s, step 0.1; sets the max and the min to about a third of it) |
| `human.respawnMin` / `human.respawnMax` | `400` / `1800` | wait after spawn before the bot starts to move in ms (slider `wake wait`, 0.4-1.8 s, step 0.1; sets the max and the min to about a fifth of it, never under 100 ms) |
| `accent` | `""` | custom accent color as `#rrggbb`; empty keeps the skin accent; set from the color input in the theme picker and cleared by `theme accent` |
| `wheelZoom` | `true` | the mouse wheel over the game changes the view zoom; off ignores the wheel |
| `smoothZoom` | `true` | glide zoom changes to the new level in about 150 ms instead of jumping; off snaps at once |
| `autoShot` | `false` | save a PNG when a run ends (not on the menu or an empty run) |
| `autoShotKill` | `false` | save a PNG when a kill is recorded |
| `autoShotBest` | `false` | save one PNG when a run beats the saved best (shares the shot with `autoShot`) |
| `autoShotChampion` | `false` | save one PNG when the champion screen shows (one shot per win); only `true` turns it on |
| `autoShotGoal` | `false` | save one PNG when the session goal is reached; only `true` turns it on |
| `tabTitle` | `false` | put length and goal progress in the browser tab title while live (`menu`, `stopped`, `goal done`, `off` on the other states); off restores the page title; only `true` turns it on |
| `closeWarn` | `false` | ask the browser before closing or reloading the tab while the bot is on and a race is open; only `true` turns it on |
| `bg` | `game` | `game` keeps the game background pattern; `black`, `slate`, `navy`, `moss` or `#rrggbb` paint the game view through `window.bgp2` |
| `skinRandom` | `false` | pick a random skin before each run |
| `cosmeticRandom` | `false` | pick a random unlocked cosmetic before each run (`window.actco` list) |
| `lowGraphics` | `false` | use the game's own low quality mode (`localStorage.qual`, `window.want_quality`, `window.high_quality`, `window.gla`, `window.qsm`, `window.wdfg`); turning it off puts the quality values back and leaves the game quality alone when it was never on |
| `autoLowGraphics` | `false` | turn `lowGraphics` on when fps stays below `lagMinFps` for `lagHoldMs`; logs `auto low graphics` and saves the row on |
| `serverSortPlayers` | `false` | sort the server list box by players (ping breaks ties); off sorts by ping then players |
| `keys` | defaults | map of action to key: `log` F6, `panel` F7, `bot` F8, `boost` F9, `stop` F10, `shot` p, `zoomIn` z, `zoomOut` x, `zoomReset` c |
| `hud` | `true` | show the HUD; off hides only the HUD, never the stats strip or the radar/minimap switches |
| `antiStuck` / `stuckMs` / `stuckHoldMs` | `true` / `1200` / `1800` | no net progress past `stuckMs` locks one escape heading for `stuckHoldMs` and stops boost |
| `radar`, `stats`, `autoJoin`, `boost`, `hunt`, `breaks`, `assist`, `encircle` | on except `Hunt` and `assist` | behaviour toggles; `stats` hides only the stats strip, never the HUD or radar |
| `sound` / `soundVol` | `false` / `0.5` | sound cues for death, kill, goal, champion, reconnect and closing danger; volume 0-1 (slider 0-100%) |
| `padExtra` | `26` | extra clearance pad around the head (0-240 px, the `clearance` slider); the turn radius still wins when larger |
| `warnAlert` / `warnDist` | `true` / `300` | HUD/radar/diagnostics danger alert for the nearest enemy head; distance slider 100-600 px; closing means the gap shrinks faster than 20 px/s |
| `goalRuns` / `goalBest` / `goalMin` / `goalDayKills` | `10` / `8000` / `20` / `5` | daily goals for runs, best length, play minutes and kills shown in the today card (`goalDayKills` 1-50, slider `daily kills`) |
| `sessionGoal` / `goalMode` / `goalLen` / `goalTimeMin` / `goalKills` | `true` / `length` / `5000` / `15` / `3` | one-shot page-session goal by length (500-100000), time (1-240 min) or kills (1-50) with alert and reset |
| `stopAtGoal` | `false` | stop the autopilot once when the session goal is reached (`GOAL` halt, state tag `halted`, loop line `fullauto: stopped: goal · loop N`); start resumes and reset goal arms it again |
| `stopChampion` | `false` | stop the autopilot on the champion screen instead of pressing Save Message (`CHAMP` halt, state tag, loop line and tab title `champion`); only `true` turns it on |
| `filter` | `none` | CSS filter on the game canvas only: `none`, `bright` (`brightness(1.15)`), `night` (`brightness(0.85) contrast(1.1)`) or `warm` (`sepia(0.25) saturate(1.15)`); junk falls back to `none` |
| `deathZones` | `true` | draw the recent death zones as dim crosses on the minimap; off skips them and keeps the last death spot cross; only `false` turns it off |
| `boostGuard` / `boostSafe` | `true` / `260` | hold a boost back while the nearest enemy head is inside the gap (100-600 px); drops a live burst inside 60% of the gap unless escaping |
| `farmBoost` | `false` | boost bursts on a dense food cluster (`strength` >= 0.55) while `threat` < 0.25 |
| `boostDuty` / `boostMinSize` | `0.34` / `320` | boost window share (5-100%) and the smallest length that may boost (0-2000) |

## repo agent line

`.sob-agent` sits above the footer in the panel and stays visible in simple
and advanced mode on every tab. It reads the repo agent memory in
`localStorage["sl.agent"]` and shows one line:
`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.
The line has its own ledger style: a thin accent bar, a status dot and
monospace numbers, and it follows every skin including light and rgb. The
browser agent runs one cycle on boot; when there is nothing to fix it says
`nothing to do` and still saves the last observation in memory. Its checks
are `storage`, `memory_valid`, `memory_health`, `update_stage` and
`panel_mounted`; its actions are `repair_memory`, `prune_memory` and
`drop_stale_update`. `memory_health` flags expired blocks or a long history,
and `prune_memory` removes expired blocks and trims old history. The same core
(`src/agent.js`) learns from every outcome with context rates, a faster recency
rate for the same scope (decay 0.6 over the newest 12 outcomes), a failure
streak that resets on a
win, a cooldown before a blocked action is tried again (6 hours, then longer
after repeated failures), a confidence score per kind and per context, and a
UCB exploration bonus from the time-decayed tries, scaled by
`explore_scale` (adaptive exploration: x1.25 at a 0% hit rate, x1.0 at 50%,
x0.75 at 100% and x1 with no tries) and by the action scope hit rate
(`exploreScaleFor`: the context rate, then the kind rate, then the overall
rate). A one-strike action loses a
small part of its score (`cautionPenalty`, 15% for one failure) that fades
with age (3 day half-life), so a healthy action goes first and an old failure
stops pulling the action down. A scope on a win streak of 2 or more gets a
small momentum bonus (`momentumBonus`, 1% per extra win, up to 2 steps) that
fades with age too. A scope whose block cooldown has ended gets a small retry
bonus (`retryBonus`, 5%) so the agent tries it again; a fresh failure
re-blocks it and a win clears the entry. `status` also shows a recent rate, a time-aware
`time_rate`, a Wilson 95% lower bound (`low_bound`), the `win_streak`, the
`last_ok` and `last_fail` time per kind and context plus an overall confidence
score and low bound, the recent
hit rate over the newest outcomes, the `hit_trend`, the `explore_scale` overall
and per scope (the CLI prints `explore NN%` on the kind and context lines), the last observation time
split into `tests_ms` and `checks_ms`, the `left_ms` left on every blocked
action, the failure `detail` kept on a blocked entry and the `last_ok_detail`
and `last_fail_detail` per kind and context. Memory counts every block and
recovery per kind and context (`blocks` and `recoveries`), and status prints
the `momentum` bonus, the `retry` bonus, the block count and the recovery count too. The cycle
report adds `chosen_margin`, `chosen_explore_scale`, `chosen_momentum` and `chosen_retry`. The Node CLI
is `tools/agent-cli.mjs`; it adds the `line_endings`, `secrets`,
`source_layout` (with `fix_source_layout`), `docs_links` (with
`fix_docs_links` for a link whose file name matches exactly one file in the
repo), `ci_pins`, `script_syntax`,
`workflow_timeouts` (with `fix_workflow_timeouts`), `workflow_permissions`,
`workflow_safety`, `package_scripts` (with `fix_package_scripts`), `test_focus`,
`tool_paths` (with `fix_tool_paths` for a tool path whose file exists with the
other extension), `release_workflow`, `check_workflow`, `changelog_format`,
`docs_research`, `research_notes`, `package_meta` (with `fix_package_meta`),
`workflow_concurrency` (with `fix_workflow_concurrency`), `userscript_meta`
(with `fix_meta_urls`), `whitespace` (with
`fix_whitespace`), `gitignore` (with `fix_gitignore`) and `changelog_entry` checks. When the tests check fails,
the README truth action waits, so the failing suite is reported first. Real
repo cycle line:
`agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (8/8) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (11/11) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (12/12) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (12/12) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (13/13) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (13/13) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (14/14) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (14/14) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (15/15) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (15/15) · 0 blocked`,
then `agent: fix README version and test count · hit rate 100% (16/16) · 0 blocked`,
then `agent: fix the .gitignore patterns · hit rate 100% (17/17) · 0 blocked`,
then `agent: nothing to do · hit rate 100% (17/17) · 0 blocked`.
The line carries `data-agent` (chosen kind or `idle`), `data-blocked` (blocked
count) and `data-hit` (hit rate percent). The boot hook adds `agentRun`,
`agent` and `paintAgent` to `dbg`.

## storage

| key | shape |
|---|---|
| `sl.ui` | settings object above |
| `sl.sess` | `{ d: yyyymmdd, ms, cap }` daily play budget; the `daily budget` slider sets `cap` in ms (0 = auto picks a random 55-140 min) |
| `sl.runs` | array of up to 10 `{ len, peak, ms, cause, at, kills }`; cause is `wall`, `enemy` or `menu`; `kills` is the run kill count (old runs read as zero) |
| `sl.life` | `{ runs, best, ms, kills, causes: { wall, enemy, menu } }` totals across page loads |
| `sl.champ` | `{ wins, best }` champion screens seen and the best champion score across page loads; junk reads as zero; reset lifetime clears it |
| `sl.daily` | `{ days: { "YYYY-MM-DD": { runs, best, ms, last, kills } } }` last 60 local days kept (the strip shows 14) for the today card, the fourteen-day strip and the best streak; `last` is the newest run of that day (absent on old days) and `kills` adds up the run kills of that day (absent when no run had kills) |
| `sl.goalhist` | `{ count, lastAt, lastMode, lastTarget }` reached session goals across reloads; junk reads as zero |
| `sl.panel` | `{ left, top }` saved panel drop position; restored clamped, junk falls back to the default dock |
| `sl.upd.at` | timestamp of the last release check (6 h cache) |
| `sl.pace` | `{ len, ms, pts: [[elapsedMs, len], ...] }` timeline of the best saved run, one sample every 2 s; cleared by reset lifetime |
| `sl.srv` | array of up to 8 saved server labels (`ip:port` or `[ipv6]:port`); junk and duplicates are dropped on load; reset defaults keeps it |
| `sl.name` | saved player name (up to 24 chars); filled into the game `#nick` box on boot; reset defaults keeps it |
| `sl.names` | array of up to 5 recent player names, newest first; junk and duplicates are dropped on load; reset defaults keeps it |
| `cosmetic` | the game's own cosmetic index (`-1` none, `0-31` accessory); the cosmetic card and the `random cosmetic` row write it |
| `sl.agent` | repo agent memory with the same schema as `.agent/memory.json` (`{ version: 1, stats, blocked, history }`); the browser agent reads it on boot and writes the result of its cycle |
| `sl.agent.archive` | last invalid `sl.agent` value kept when the browser agent repairs its memory (never sent anywhere) |

The `backup` button writes every `sl.*` key above (except `sl.upd.*` and the
game keys) into `slither-backup.json` as `{ app: "slither-wraith", version, at,
data }`. `restore` writes a key back only when its value is a string with valid
JSON (the name is a plain string, and `sl.ui` must be an object); it keeps the
run switch. The open play time (`S.playedMs`) flushes into `sl.sess` when the
tab is hidden, before the page unloads (`beforeunload`) and on `pagehide`, so
a reload keeps the played time; a sliver under 0.5 s is ignored. The
`export days` CSV reads `sl.daily` and writes one row per saved day
(`date,runs,best,ms,kills,last`), oldest first.

## tests

```sh
npm run build          # meta + SHA256SUMS (script and meta) from the script header
npm run check          # syntax, version sync, 742 unit tests
npm run test:e2e       # headless Chromium replica; add --shots for docs/renders
```

The browser harness runs headless only with a temporary profile. It drives the
real picker (with colour dots), the header state tag and dot pulse, the four
tabs, rows, diagnostics, danger alert, today goals, session goal alert and
reset, the session card copy button, goal completion history, sound cues row +
test sound button + goal eta, run timeline strip, insights card + cause
filters, steer trace card + reset, health card, boost controls, death, auto
join and stats clear buttons, the kill counter, the death recap, background
play in a hidden tab, the net guard pill, the pace line, auto reconnect, keep
awake, the review fixes (stats strip keeps the HUD and radar, zoom scale,
script error pill), the zoom wheel and keys, screenshot, server pill, HUD
toggle, join countdown, break timer, server picker, skin controls, shot on
death, keybinds, low graphics, best server, shot on kill, saved servers, skin
picker, best on join, server refresh, leaderboard, IPv6 labels, player name,
cosmetic picker, real arena wall, game rank, border pill, shot on best,
background picker, real length, real kills, tainted servers, game ping, best
rank, moving food, custom background, real game fps, game lag pill, relative
zoom, server id, live nick, ui scale, biggest lobby, real turn rate and
heading, minimap size, custom accent color, the saved panel position, the menu
guard, the champion screen, team mode, the reset panel button, the real Play
button, the joining state, the code entry guard, the champion message, the
champion win record, the champion cue, the reset row, stop at goal, the copy
server button, the kill cue, the real server list refresh and the stale
champion message fix. It also checks the full low graphics state (`gla`,
`qsm` and `wdfg`), the hand typed champion message, the random cosmetic row,
the best server before an auto reconnect, auto low graphics, the server list
sort by players, shot on goal, Enter in the text boxes and the reconnect cue.
It also checks the food cluster box sync fix, panel scroll memory per tab, the
tab title row and its states, the HUD goal line, the daily budget line and the
server id plus live saved server details. It also checks the kills goal mode
and its card, HUD line, tab title and goal history, the close warning row and
its beforeunload guard, the HUD kills line, the recent name chips and the
server id refresh fix. It also checks the `join wait`, `wake wait`, `radar
range` and `daily budget` sliders and their saved values, the config
`download` button and its JSON file, the minimap death mark, the skin picker
zoom fix and the name line update fix. It also checks the settings search box
(hits, count, clear, tab switch, simple mode, `/` and Ctrl+K), the backup and
restore buttons with `slither-backup.json` and the two-click restore, the
trackpad wheel step, Escape closing the panel and reset defaults keeping the
run switch. It also checks the server filter (full list search, `#id`, count,
no match, refresh), the `load file` button with a backup and a config file,
the saved tab across import, reset and restore, the `1`-`4` tab keys, smooth
zoom gliding and snapping, and Escape closing the theme picker first. It also
checks the `stop at champion` row and its halt, the `today kills` line and the
daily kills totals, the minimap death zone crosses and the game view filter
line, buttons and canvas filter. It also checks the `death zones` row: the row
saves the choice, syncPanel follows it, export/import and reload carry it, and
the minimap skips the death zone crosses while the last death spot still draws.
The unit suite also checks the champion start fix (`S.champContinue`), live
today kills without double count, the week kills line, the last 14 days and day
bar kills titles, and the server refresh while a forced server is set with the
full 1000 server count. It also checks the daily kills goal row and slider
(`goalDayKills`, clamp, import and reset), live week kills and last 14 days
kills with the open run, saved run kills in history, bars, records and the
last pill (CSV unchanged), the HUD length delta clear fix, the reset runs
`goalKillBase` fix and the server filter count with the 12-row cap. It also
checks the 6.74.0 round: a break pauses auto join, auto restart and auto
reconnect and clears their timers, the break countdown in the loop line, game
pill and tab title, the victory box left alone while the bot is off (the win
still counts), the sparkline accent and `#3ddc8f` fallback, the accent swatch
following the theme, reset defaults re-arming the goal and clearing the server
filter, the budget flush on hide, `beforeunload` and `pagehide`, and `daysCsv`
with the `export days` button. The browser e2e also checks that the accent
swatch follows the ember theme, keeps the replica snake alive around the
spawn shield pill check, resets the run clock before each pace check paint
and clears the run counters before the rate line check.
`--shots` writes 1920, 1440, 1366, 1280, 1024 and 390 renders plus the play,
stats, tune and config tabs, a zoom + server pill frame, a server + skin frame,
a saved server frame, a cosmetic frame, a background frame, a leaderboard
frame, a keys frame, steer trace frames, weekly recap frames, panel cards,
tuning section, light skin, death recap and RGB frames to `docs/renders`.
