# Slither Wraith

A Tampermonkey autopilot for [slither.io](https://slither.io) and
[slither.com/io](https://slither.com/io). It reads the
canvas, predicts where bodies will be and steers with human-shaped input.

![panel](docs/renders/page-1920x1080-carbon.png)

[![Download the latest release](https://img.shields.io/badge/Download-v6.87.0-2ea44f?style=for-the-badge&logo=github)](https://github.com/ezurinho/slither-wraith/releases/latest)

Current version: **6.87.0** (see [CHANGELOG.md](CHANGELOG.md)).

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [slither-wraith.user.js](https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js) and confirm the install.
3. Open `https://slither.io` or `https://slither.com/io` and start a game. The
   panel docks on the right and the HUD sits bottom-left. The diagnostics row says `game live` when the
   script sees the race; `game menu` means the game has not started yet.

## Use

| Key | Action |
|---|---|
| `F6` | download the log as JSON |
| `F7` | show or hide the panel |
| `F8` | start or stop the autopilot |
| `F9` | toggle boost |
| `F10` | stop now |

Three presets change caution distance, look-ahead, turn weight and boost duty:
**safe**, **normal** and **aggro**. A manual change switches the preset to
`custom` and is saved in `localStorage` under `sl.ui`. The session card tracks
play time, breaks, the daily budget and deaths per minute; when the budget runs
out the autopilot stops.

- **Break timer**: while the human model is on a break (`break timer` row on),
  auto join, auto restart and auto reconnect wait and schedule nothing.
  Starting a break clears any pending join, restart, backoff or reconnect
  timer. The loop line reads `fullauto: break 42 s · loop 3` (or
  `loop 3 · break`), the tab title says `break`, and the game pill reads
  `game menu · break 42s`.
- **Champion box while the bot is off**: the win is still counted in
  `sl.champ`, the champion cue still plays and `shot on champion` still saves
  its PNG, but the Save Message box is left alone when the bot is off, so a
  message typed by hand stays as it is.
- **Sparkline and accent swatch**: the HUD sparkline now follows the accent
  color of the HUD instead of a fixed green (`#ff8a4c` on ember, `#3ddc8f`
  when the page has no computed styles). The accent swatch in the theme
  picker follows the theme you pick, and a custom accent still wins over the
  theme.
- **Reset defaults**: it now re-arms the session goal (`S.goalHit` clears and
  a kills goal starts from the current session kills) and clears the server
  filter, so the full server list shows again. Today's play time and budget
  cap stay as they are.
- **Budget flush**: the open play time is saved to `sl.sess` when the tab is
  hidden, before the page unloads and on `pagehide`, so a reload or a closed
  tab does not lose up to 15 s of played time. A sliver under 0.5 s is
  ignored.
- **Export days**: the insights header adds an `export days` button that
  downloads `slither-days-<yyyymmdd>.csv` with one row per saved day, oldest
  first: `date,runs,best,ms,kills,last`.
- **Simple / Advanced mode**: the header `simple` button flips the panel to
  `advanced` and back. Simple (default) keeps the basics: start/stop,
  presets, diagnostics, session, today goals, weekly recap and the footer.
  Advanced mode shows four tabs under a sticky tab bar:
  `play` (boost, hunting, loop, safety, hud and sound toggles), `stats`
  (session, today, history, insights, weekly recap, records, last 14 days,
  lifetime and session goal), `tune` (sliders, kill, health and steer trace)
  and `config` (export, import, reset defaults and `reset panel`). The command bar
  and the footer stay visible on every tab. The choice is saved in `sl.ui` and reset
  defaults returns to simple. Each tab remembers its own scroll position while
  the page is open, so switching tabs does not lose your place.
- **Panel polish**: the HUD adds a `goal` line with current / target progress
  (`goal off` when the session goal is off, `done` when reached). The session
  card adds a `budget 34m left` line from the daily play budget. The server
  card shows the server id in each row title and saved servers show live ping
  and players when they are in the current list. The new `tab title` row
  (`tabTitle`, off by default) puts length and goal progress in the browser
  tab title while live, shows `menu`, `stopped`, `goal done` or `off` on the
  other states, and restores the page title when turned off. Fix: the `food
  cluster` box now follows reset defaults and config import.
- **Kills goal**: the session goal card adds a third mode `kills` next to
  `length` and `time` (`goalKills`, default 3, 1-50). The goal counts kills
  since the last reset, shows `1 / 3` in the card, the HUD goal line and the
  tab title, and the goal toast says `kill goal · 3 kills reached`. The goal
  history line reads `done 1 · last kills 3 · 12:34`. The kills ETA stays
  `eta —` because there is no honest rate to show.
- **Close warning**: new `close warning` row in the play tab (`closeWarn`, off
  by default). When it is on, the bot is on and a race is open, the browser
  asks before closing or reloading the tab. The menu, a stopped bot and a
  halted bot never ask.
- **HUD kills line**: the HUD adds a `kills` line with the session kill count
  and the kills per minute (`3 · 1.5/min`), or `0` before the first kill.
- **Name chips**: the name card keeps the last five saved names in
  `sl.names`, newest first, and shows them as chips under the name box. One
  click fills the box, saves the name and moves it to the front. Clearing the
  name keeps the history.
- **Fix: server id refresh**: the server list signature now includes the
  server id, so a new `sid` from the game list refreshes the `server #N` row
  title even when the ping and player count stay the same.
- **Join wait**: new `join wait` slider in the loop section (`joinMaxMs`,
  1.5-10 s, step 0.1, default 3.8 s). It sets the longest wait before auto join presses
  Play on the menu; the short wait is about a third of the long one
  (`joinMinMs`).
- **Wake wait**: new `wake wait` slider in tuning (`human.respawnMax`,
  0.4-1.8 s, default 1.8 s). It sets the longest wait after spawn before the
  bot starts to move; the short wait is about a fifth of the long one
  (`human.respawnMin`).
- **Radar range**: new `radar range` slider in tuning (`senseRadius`,
  400-1800 px, default 1000 px). It sets the radar span and the food sense
  range: bigger sees more, smaller sees closer.
- **Daily budget**: new `daily budget` slider in tuning (`sl.sess` cap,
  0-240 min, step 1, default `auto`). `auto` lets the human model pick a
  random limit between 55 and 140 minutes; any other value is today's play
  limit in minutes and the bot stops when it runs out. The stats tab budget
  line and the HUD session line follow it right away.
- **Config download**: the config card adds a `download` button that saves the
  current settings as `slither-config.json`, next to `export` and `import`.
- **Minimap death mark**: the minimap now draws the last death spot as a small
  red cross, the same mark the radar shows, so the next lap does not repeat
  it.
- **Fix: zoom and the skin picker**: the zoom slider no longer overrides the
  game preview zoom (1.3) while the skin picker, skin builder or cosmetic
  picker is open. The zoom comes back when the picker closes.
- **Fix: name line**: pressing `set` or `clear` in the name card now updates
  the `name ...` line right away instead of waiting for the next paint.
- **Settings search**: advanced mode adds a `find a setting` box under the
  tabs (`.sob-search-row`). Typing filters every tab at once: only the
  matching rows and their section headers stay visible, and the count reads
  `3 hits` or `no hits`. The `×` button or Escape clears it, and switching
  tabs or going back to simple mode clears it too. `/` or Ctrl+K puts the
  cursor in the box while the panel is open in advanced mode.
- **Backup and restore**: the config card adds `backup` and `restore` buttons.
  `backup` fills the box and saves `slither-backup.json` with every `sl.*`
  key: settings, today's budget, runs, lifetime, daily totals, goal history,
  name, name chips, saved servers, pace, champion wins and the panel
  position. `restore` asks for a second click (`press again`), then puts all
  data back and refreshes every card, the name box, the saved servers and the
  panel dock. A restore never flips the run switch. Junk files say
  `bad backup` and change nothing.
- **Fix: trackpad wheel zoom**: small wheel deltas now collect before one
  zoom step (`WHEEL_STEP` 60), so a trackpad swipe does not jump the zoom
  from 1.00x to 1.50x in one flick. A mouse wheel notch still steps at once,
  and line-mode wheels count about 33 px per line.
- **Fix: reset defaults and the run switch**: `reset defaults` now keeps the
  run switch as it was, so resetting settings on a stopped bot no longer
  starts it. It also cancels a waiting key rebind.
- **Escape closes the panel**: Escape closes the open panel (a waiting rebind
  still cancels first, and form controls keep their own Escape).
- **Server filter**: the server card adds a `filter servers` box
  (`.sob-srv-filter`) with a count line (`.sob-srv-count`). Typing an ip, a
  port or `#id` searches the full active server list, not only the top four,
  and shows up to 12 matches with `3 of 48 servers`. With no filter the card
  shows the top four and `48 servers`; no match says `no server matches` and
  `0 of 48 servers`. The filter stays while the list refreshes and is not
  saved.
- **Load file**: the config card adds a `load file` button next to `backup`
  and `restore`. It reads a config or backup JSON file from disk into the box
  and says `file loaded · press restore` or `file loaded · press import`; a
  backup file arms the restore button so one more click puts the data back.
  Junk files say `bad file` and change nothing.
- **Remember tab**: the panel opens on the tab you used last. The choice is
  saved in `sl.ui` (`tab`, default `play`), carried by export/import and
  backup, and reset defaults returns to `play`.
- **Tab keys**: in advanced mode with the panel open, `1`, `2`, `3` and `4`
  switch to `play`, `stats`, `tune` and `config`. A key already bound to an
  action keeps its action, and typing in a box is never touched.
- **Smooth zoom**: new `smooth zoom` row in tuning (`smoothZoom`, on by
  default). Zoom changes glide to the new level in about 150 ms instead of
  jumping, so wheel steps and `z` / `x` feel soft. Turn it off to snap at
  once.
- **Escape closes the picker first**: when the theme picker is open, Escape
  closes the picker and leaves the panel open; a second Escape closes the
  panel.
- **Header state tag**: the dot next to `autopilot` has a text tag
  (`live`, `menu`, `off`, `halted`), so state is not colour only.
  The running dot pulses with a ring; reduced motion stops the pulse.
- **Theme picker**: the header button shows the current skin and opens a flat
  picker with six: `carbon` (default), `ember`, `moss`, `tide`, `light` and
  `rgb`, each with its accent swatch. Every dark skin is flat with one accent
  colour; `rgb` animates its hue across border, title, buttons and dots, and
  under reduced motion it holds teal. The picker also has an `accent` row with
  a color input and a `theme accent` button: pick any `#rrggbb` color to
  override the accent on the panel, HUD, stats strip, chip, recap and goal
  toast, or reset to the theme accent. The choice is saved and comes back after
  a reload.
- `assist off` / `assist on` arms the safe steering assist. While armed and
  the autopilot is off, it only moves the cursor toward the escape heading
  when a body is close. It never presses the mouse, never boosts and never
  starts a race; moving the mouse over the game disarms it.
- The **stats strip** shows fps, ping, length, session peak and rank. The `x` on the strip
  or the **stats strip** row in the panel hides only the strip; the HUD, radar and
  minimap stay visible.
- **Radar** (on by default): a small map in the HUD shows you as an arrow in
  the centre, enemies as amber dots that turn red within 320 px, food as dim
  pixels and the arena wall circle when it is close. The **radar** row turns it off.
- **Auto join** (on by default): after a death the script waits 1.4-3.8 s and then
  presses Play Again once, so the next game starts without a manual click. With
  **full auto** on it also starts the first game from the menu, so no click is
  needed at all; the diagnostics row says `game menu · join N.Ns` while it waits.
  The **auto join** row turns it off. Auto join and auto restart wait while the
  game shows the skin picker, server picker, cosmetic picker, code entry box or
  the champion screen (the **menu guard**); the diagnostics row says `menu open ·
  skin`, `menu open · server`, `menu open · cosmetic` or `menu open · code`.
- **Joining state**: after Play is pressed the game sets `want_play` and
  `connecting` while the next race loads. The header tag and diagnostics row
  show `joining` / `game joining` then, auto join and auto restart wait
  meanwhile, and the script uses the real game Play button (`play_btn`) so a
  disabled button is never clicked.
- **Champion screen**: when you win, the game shows `You are the new champion!`
  with a Save Message button. The diagnostics row shows `champion · <score>` and
  the log notes the win. With **champion continue** on (default) the script
  presses Save Message after 1.2-2.4 s so full auto keeps going. **shot on
  champion** (off by default) saves one PNG of the win. The **champion message**
  row in the loop section (140 chars) is filled into the game Save Message box
  on a win. When the saved message is empty, text typed by hand on the win
  screen is kept when Save Message is pressed; a saved message replaces it.
  The lifetime card keeps `champion wins N · best X`, and with sound
  cues on a rising champion cue plays when the win screen opens. When the bot
  is off the win is still counted and the cue still plays, but the Save
  Message box is left alone. The rows sit in the loop section.
- **Team mode**: when the game is in team mode the diagnostics row shows
  `team <a> · <b>` from the game team scores, or `team mode` before a score.
- **Reset panel**: the config tab adds a `reset panel` button next to `reset
  defaults` that docks the panel back to the top right and clears `sl.panel`.
- **Full auto** (on by default, Simple and Advanced): the loop runs with zero
  manual input. It starts from the menu by itself, rejoins after every death,
  doubles the wait (0.5 s up to 15 s) whenever the Play Again button is missing,
  and stops on the daily budget, the size cap or an optional loop cap. The
  session card reads `fullauto: playing · loop 3`, `fullauto: rejoin in 1.2 s ·
  loop 3`, `fullauto: break 42 s · loop 3` or `fullauto: stopped: daily budget ·
  loop 3`. While the human model is on a break the loop waits and schedules
  nothing. The **full auto** row
  turns it off. A **loop cap** slider right under it (0-50 runs, default `no cap`)
  sets how many runs one page load may play; at the limit the loop stops with
  `fullauto: stopped: loop cap · loop N`.
- **Tilt guard** (on by default, Simple and Advanced): full auto also stops
  after a streak of short runs (`tilt limit` slider, 2-12, default 4). A short
  run is a wall or enemy death under 1,000 length; a longer run, or leaving to
  the menu, resets the streak. At the limit the loop line reads
  `fullauto: stopped: tilt guard · loop N`, the session card shows
  `tilt 2/4 short runs` and pressing start clears the halt. A stopped
  autopilot (`stop` or `F10`) never auto joins or presses Play Again.
- **Background play** (on by default, Simple and Advanced): the game and the
  bot keep running when the tab is hidden or the window is minimized. A Web
  Worker ticks every 30 ms (worker timers are not throttled in hidden tabs) and
  calls the game loop (`oef`) with `no_raf` set, so the snake still steers,
  boosts, eats and rejoins. Game socket messages drive the same tick as a
  fallback when a Worker cannot start. If the page has no `oef` loop, nothing
  is pumped and the old pause stays. The diagnostics row shows `bg play · 42`
  for 30 s after the last pumped frame. The **background play** row turns it off.
- **Auto reconnect** (on by default, Simple and Advanced): a network drop or a
  server kick closes the game socket. The game then leaves the page frozen: the
  menu stays hidden and the Play button stays disabled, so auto join cannot
  click it. When the bot was live on that socket, it waits 1.5-3 s and calls
  the game's own `connect()` again. It tries at most 3 times in 60 s, then
  waits for the next minute and tries again. A new socket that closes before
  the game is live also counts as a closed socket, even right after auto join
  pressed Play Again, and a `connect()` that throws still counts as a try. The
  diagnostics row shows `reconnect in 1.2 s`, `reconnect try 1` or `reconnect
  failed`. The **auto reconnect** row turns it off. It does not run when the
  bot is stopped or halted, on the death menu (the Play button is enabled), or
  while the game is already connecting.
- **Keep awake** (off by default, Simple and Advanced): asks the browser for a
  screen wake lock while the bot runs, so the screen does not dim or lock during
  an AFK session. It needs HTTPS and a visible tab. A hidden tab releases the
  lock, and the lock comes back when the tab is visible again. The diagnostics
  row shows `awake` while the lock is held, or `awake denied` / `awake
  unsupported` when the browser says no. The **keep awake** row turns it on.
- **Zoom** (advanced, tune tab): a `zoom` slider (0.50x-1.50x, default 1.00x)
  sets the game view scale through the game's own `gsc` and `desired_gsc`
  values. The slider is relative to the game's own zoom for the current length
  (`0.64285 + 0.514285714 / max(1, (sct + 16) / 36)`), so 1.00x is the game
  default at any length and 0.50x sees twice as far. 1.00x leaves the game
  alone and snaps back to the game target. The mouse wheel
  over the game also changes the zoom, and `z` zooms in, `x` zooms out and `c`
  resets to 1.00x. The **wheel zoom** row turns the wheel off. A `reset zoom`
  button sits in the tuning header, and the diagnostics row shows `zoom 0.85x`
  while the zoom is not 1.00x. The choice is saved in `sl.ui` and carried by
  export/import. Moving the zoom no longer switches the preset to `custom`.
- **UI scale** (advanced, tune tab): a `ui scale` slider (0.80x-1.40x, default
  1.00x) scales the panel, HUD, stats strip, chip, death recap and goal toast
  together, so the controls fit small screens. 1.00x leaves the styles alone.
  The choice is saved in `sl.ui` (`uiScale`) and carried by export/import.
- **Screenshot**: the `screenshot` button in the play header and the `p` key
  save the game canvas as `slither-<time>.png`. A canvas the browser refuses to
  read shows `no screenshot` and saves nothing. The **shot on death** row saves
  one more PNG when a run ends, except on the menu or an empty run. The **shot
  on kill** row saves a PNG when a kill is recorded. The **shot on best** row
  saves one PNG when a run beats the saved best. The **shot on goal** row
  (`autoShotGoal`, off by default) saves one PNG when the session goal is
  reached. With shot on death on too, a new best still saves one shot.
- **Server pill**: while a race is live the diagnostics row shows `server
  ip:port` from the game's own server object (`window.bso`), plus `· #N` from
  `window.real_sid` when the game knows the server id. It hides in the
  menu and when the page has no server data.
- **Arena wall**: the game keeps the arena center at `(grd, grd)` and the
  current border radius in `flux_grd` (it starts at `grd * 0.98` and shrinks).
  The wall distance, edge guard, inward steering, wall risk, boost wall check,
  death cause, minimap and HUD wall all use that real center and radius. Pages
  without `grd` keep the old circle of `wallRadius` around the origin.
- **Border pill**: when the dynamic border has shrunk below its start radius
  the diagnostics row shows `border 15.0k`, and `border 15.8k · shrink` while
  it is still shrinking. It turns red under 70% of `grd`.
- **Server picker** (advanced, play tab, `server` card): shows the current
  server, a server set for the next join, or `server auto`. The list reads the
  game's own `window.sos` list (active servers only, sorted by ping then
  players) and each button joins that server. The `ip:port` input with `join`,
  `auto` and `best` buttons joins a custom server, clears the forced one, or
  joins the active server with the lowest ping. While a race is live, `join`
  sets the server for the next join and does not cut the current race. The
  `save` button saves the typed server, or the current or forced server when
  the box is empty, to `sl.srv` (up to 8). Saved rows join or remove one
  server, `clear saved` removes them all, and `refresh` asks the page for a
  fresh server list. It calls the page own `getData` and `loadSos` hooks for
  `https://slither.io/i80124.txt`, the same file the game reads at boot, and
  falls back to the local `window.sos` list when those hooks are missing. The
  refresh works while a forced server is set: it turns `window.forcing` off
  around `loadSos` and puts it back after, and counts up to 1000 servers. The
  **best on join** row picks the active server with the lowest
  ping before each auto join, auto restart or auto reconnect. A server you
  picked by hand is kept. The **sort by players** row (`serverSortPlayers`, off
  by default) sorts the server list box by player count instead of ping; equal
  counts fall back to ping. IPv6 servers show with brackets, like
  `[2001:db8::1]:443`.
- **Copy server** (`copy` in the server card): copies the current server
  address, or the forced next server while on the menu, to the clipboard so
  you can share it with friends. The address comes from `serverCopyText`.
  With no server to copy the footer says `no server`. Nothing is sent
  anywhere; the address only goes to your own clipboard.
- **Leaderboard** (advanced, stats tab): shows the live top five players from
  the game leaderboard with rank, name and score. Your own row is marked. The
  line under the rows reads `top 5 · you #3` or `leaderboard — no data`.
- **Skin controls** (advanced, play tab, `skin` card): shows the current skin,
  the `prev skin` and `next skin` buttons skip skin 42 and wrap at the game's
  max skin, the `skin` input with `set` jumps to a skin number, and the
  **random skin** row picks a random skin before each run. Skin changes write
  the game's `localStorage.snakercv` and `want_custom_skin` keys and call the
  game `setSkin` while live.
- **Cosmetic picker** (advanced, play tab, `cosmetic` card): shows the current
  accessory, the `prev cosmetic` and `next cosmetic` buttons cycle the
  unlocked items from the game's `actco` list, and `none` removes it. The
  **random cosmetic** row (`cosmeticRandom`, off by default) picks a random
  unlocked item before each run, so every race can look different. Changes
  write `localStorage.cosmetic` and set `slither.accessory` while live.
- **Background picker** (advanced, play tab, `background` card): shows the
  current background and adds `game`, `black`, `slate`, `navy` and `moss`. The
  flat colors paint the game view through `window.bgp2`; `game` restores the
  game background pattern. The choice is saved in `sl.ui` (`bg`) and carried
  by export/import.
- **Player name** (advanced, config tab, `name` card): saves a player name in
  `sl.name` (up to 24 chars) and fills the game `#nick` box on boot. `set`
  saves and fills the box; `clear` forgets the name and empties the box. A line
  under the row reads `name <saved>` and adds `· live <nick>` when the name the
  game sent on connect (`window.my_nick`) is different.
- **Keybind remap** (advanced, config tab, `keys` card): nine actions can be
  rebound: log, panel, start/stop, boost, stop now, screenshot, zoom in, zoom
  out and zoom reset. Click a key button, then press the new key. Escape
  cancels. A key already in use swaps with the old key. The keys line and the
  footer follow the current keys. `reset keys` puts every key back. Keys are
  saved in `sl.ui` and carried by export/import.
- **Low graphics** (advanced, play tab, `low graphics` row): uses the game's
  own low quality mode to raise fps. Turning it on sets `localStorage.qual`
  to `0`, `window.want_quality` to `0`, `window.high_quality` to false,
  `window.gla` to `0`, `window.qsm` to `1.7` and `window.wdfg` to `0` at once,
  the same values the game uses when a low quality session starts. Turning it
  off puts `qual`, `want_quality`, `high_quality`, `gla` and `qsm` back and
  keeps `wdfg` at `0`. When the row is off and was never turned on, the script
  leaves the game quality alone. A `low graphics` diagnostics pill shows while
  it is on. The **auto low graphics** row (`autoLowGraphics`, off by default)
  turns low graphics on by itself when the frame rate stays under `lagMinFps`
  (24 fps) for `lagHoldMs` (3 s), even with the lag guard row off. It logs
  `auto low graphics: 18 fps for 3.0 s` and turns the `low graphics` row on so
  the choice is saved. A shorter dip does nothing.
- **HUD toggle** (advanced, play tab): the **hud** row hides or shows the whole
  HUD (state, length, sparkline, radar, minimap and gauges). The stats strip and
  the radar and minimap rows keep their own switches.
- **Script error guard**: if a frame or a paint throws, the script catches it,
  writes `script error: ...` into the F6 log and shows a `script error · N`
  diagnostics pill for a minute. The loop keeps running.
- **FPS pill and lag backoff** (Simple and Advanced): the session card shows the
  live frame rate (`fps 60 · ok`). When the game exposes its own frame counter
  (`window.fps` and `window.lrd_mtm`), the script uses the game rate; otherwise
  it counts its own frames. A short dip reads `fps 18 · low 1.2 s`; when
  the rate stays under `lagMinFps` for 3 s the pill turns to `fps 14 · lag 4.0 s
  · backoff x2`, boost stops and the think, perceive and steer intervals double
  until the frame rate recovers. A `game lag` diagnostics pill shows while the
  game itself reports lag (`window.lagging`), with `· x0.6` when the game slows
  the simulation (`window.lag_mult`).
- **Run stats** in the panel (`session`): **runs**, **last**, **best** length and
  **kills** of the session. The **score rate** line shows `K/min` and `K/hh`
  (K per half hour) for the last run, and turns fast at 40K/min or more. The
  **survival** line shows `best time` and `avg length` from the last saved runs.
  The **kills per minute** line shows `kills/min` and `kills/hh` from the
  session kills over the elapsed session time. A life is counted once when it
  ends: back at the menu, or after the snake stops moving for 2.5 s. **reset
  runs** clears the four cells. The **pace** line compares the open run with the
  best saved run at the same time. The best run keeps a length sample every 2 s
  in `sl.pace`. The line reads `pace +240 vs best`, `pace -80 vs best`, `pace
  even` or `pace —`. It turns green when ahead and red when behind. **reset
  lifetime** clears the reference too.
- **Lifetime** (`lifetime`): **best ever**, **total runs**, **played** time and
  **kills** saved across reloads; **reset lifetime** clears them. The **causes** line under
  the card counts every saved run by what ended it (`wall`, `enemy`, `menu`)
  and resets with the same button. **run history** keeps the
  last ten finished runs (length, cause `wall` / `enemy` / `menu`, duration,
  time and kills); **clear history** empties it and **export csv** downloads the
  saved runs as `slither-runs-<yyyymmdd>.csv` (`cause,at,len,peak,ms`, one row
  per run, the time in ISO-8601) with `exported` in the footer. Each saved run
  keeps its `kills`; old runs read as zero. A row adds `· 2 kills` when the run
  had kills, and the run bar title and `data-kills` carry the same count.
  Below the header, the four
  flat cause filters (`all`, `wall`, `enemy`, `menu`) narrow the rows and show
  `no <cause> runs yet` when that cause has none; `clear history` resets the
  filter to `all`. The diagnostics row adds a `last 1.2k · 0:12 · enemy · 2 kills`
  pill for the newest run (the kills part is left out at zero).
- **Kill counter and death recap**: an enemy that disappears while its last
  sample sat on your body adds one kill to the session card and to **lifetime**
  (`sl.life.kills`). When a life ends, a **death recap** card slides in for six
  seconds at the bottom centre with length, peak, kills, duration and cause
  (`died · wall`, `ended · menu`), plus a `new best` badge when the life beat
  your saved best; click it to dismiss. The last death spot is drawn as a red
  cross on the radar while it is inside the radar window.
- **Panel position**: the panel header is draggable and the drop position is
  saved in `sl.panel`, restored after a reload and clamped to the viewport.
- **Insights** (`insights`): aggregates the saved runs with no invented
  numbers: **avg length**, **avg time** and a **trend** comparing the newest
  half against the older half (needs four runs, `up`/`down` colour). A **focus**
  line names the cause that ends most saved runs and the setting to adjust
  (`focus wall · raise clearance`, `focus enemy · keep the boost gap`,
  `focus menu · turn on auto join`). **export json** downloads
  `slither-stats-<yyyymmdd>.json` with `version`, `exportedAt`, `lifetime`,
  `daily` totals and `runs`. **export days** downloads
  `slither-days-<yyyymmdd>.csv` with one row per saved day, oldest first:
  `date,runs,best,ms,kills,last` (`last` is the length of the newest run of
  that day, empty on old days), with `exported` or `no export` in the footer.
- **Steer trace** (`steer trace`): the card under health shows why the planner
  picked the last heading. It lists the reason (`escape`, `hunt`, `food`,
  `roam`, `hold`, `bait`, `shield`, `cluster`, `cruise`, `fallback`,
  `anti-stuck`), the turn in degrees, `scored`/`rejected` counts, `margin`,
  `danger` and `reward`. It also shows a compact recent reason mix (`S.traceLog`,
  last 24 changes). **reset trace** clears the current trace and mix. Junk
  values never invent a heading or score.
- **Today** (`today`): four daily goals saved in `sl.ui` and shown with flat
  bars: **runs** (`goalRuns`, 10), **best** length (`goalBest`, 8,000),
  **play** minutes (`goalMin`, 20) and **kills** (`goalDayKills`, 1-50,
  default 5). The daily kills goal sits in its own box (`.sob-goals-kills`)
  right under the other three, reads `3 / 5`, turns `done` at the target and
  shows in simple mode. It counts the saved day kills plus the open run kills
  (`S.runOpen ? S.kills : 0`), so the bar moves while the run is open and the
  kills are saved once on death. A finished run adds its real length,
  duration and kills to the local day in `sl.daily`. The last 60 days are
  kept; the strip shows 14. Each day keeps `runs`, `best`, `ms`, `kills` and
  the newest run `last`. A live run counts towards best, minutes and kills.
  **reset today** clears only the current day. Below the goals, seven day
  columns show the last week against the runs goal. Their tooltip names date,
  runs, best, played time and kills.
- **Session goal** (`session goal`): one length or time target for the page
  session, saved in `sl.ui` (`sessionGoal`, `goalMode`, `goalLen` 5,000,
  `goalTimeMin` 15). Flat mode buttons and a number input edit it. A bar and
  `current / target` track progress. A measured **eta** line (`.sob-sgoal-eta`)
  shows the remaining clock in time mode, or the estimate from the length
  growth rate once 14 s of samples back it up (`eta 1:24 · 50/s`, else `eta —`).
  Reaching the target once shows a dismissible `.sob-goal-alert` banner and a
  `goal done` diagnostics pill. **reset goal** clears progress, re-arms the
  alert and never touches run history. A `.sob-sgoal-hist` line (`done 2 · last
  length 2,000 · 14:05`) counts reached goals across reloads in `sl.goalhist`.
  Resetting re-arms the alert without clearing that count. With **stop at
  goal** on (`stopAtGoal`, off by default, play tab) the autopilot stops by
  itself when the goal is reached: the state tag shows `halted`, the loop line
  reads `fullauto: stopped: goal · loop N`, and the log says `goal: session
  goal reached, autopilot stopped`. Press start to keep playing; **reset
  goal** arms it again.
- **Run timeline**: above the run history rows, `.sob-runbars` draws the last
  ten saved runs oldest to newest as flat bars scaled to the longest run,
  coloured by cause and outlined for the best; hovering names length, cause,
  time and duration. `.sob-runline` reads `last 3 · longest 3,000 · median
  2,000`; an empty log says `no runs yet`.
- **Sound cues** (off by default): short synthesized Web Audio tones with no
  audio files: a falling two-tone when a run ends, a short rising blip when a
  kill lands, a rising two-tone when the session goal is reached, a rising
  three-tone on the champion screen, a rising two-tone when auto reconnect is
  back in the game, and one soft tick when the nearest enemy
  head is closing in (edge-triggered, 3 s cooldown). The **sound cues** row saves the
  choice, **test sound** in the play header plays the goal cue once, and the
  **cue volume** slider in tuning scales it (`soundVol`, 0-100%).
- **Danger alert** (on by default): when the nearest enemy head is closer than
  the **danger distance** (`warnDist`, 300 px, slider 100-600) the HUD shows
  `enemy 240 px · near`, turns red with `· closing` when the distance is
  shrinking by more than 20 px/s, adds the `danger <dist>` diagnostics pill and
  draws a radar ring plus a ring around that enemy. A stale sample or the
  **danger alert** row hides it. **danger distance** is also in tuning.
- **Health** (`health`): rolling measurements, never invented numbers: **fps
  avg** and **fps min** from the last 60 one-second frame counts, **ping avg**
  and **ping max** from the last 16 local favicon probes (one every 15 s), plus
  a jitter line and a `good` / `fair` / `poor` / `waiting` grade. **reset
  health** clears the samples.
- **Clearance** slider in the tuning section: drives `padExtra` (0-240 px,
  default 26) and is saved like any other setting. Widening it gives the body
  and wall model more room around the head; the turn radius still wins when it
  is larger.
- **Config** (`config`): **export** writes the current settings as JSON into a
  small box (and copies it to the clipboard when the browser allows); **import**
  applies the JSON in the box, filling missing keys from the defaults, clamping
  out-of-range numbers and saving the result. Broken JSON shows `bad config` and
  leaves the current settings alone. Press Enter in the server, skin, name,
  session goal or champion message box to apply the value.
- **Wall warning**: when the snake is within half the arena radius the
  diagnostics row adds a `wall 1.5k` pill, amber near the edge and red when
  very close. The threat radar also draws the arena wall circle when it enters
  the radar window.
- **Food cluster** (on by default): steers toward the densest side of the food
  around the head instead of single dots, with a soft bonus that scales with
  how coherent the cluster is. The **food cluster** row turns it off.
- **Value food** (on by default): squares the size of each orb in the food,
  top-food and cluster scores, so a fat orb beats a trail of pellets. The
  **value food** row turns it off.
- **Moving food** (on by default): the game keeps moving food orbs in
  `window.preys`. They are worth much more than a pellet, so the bot adds
  them to the food grid with a higher weight, marks them on the radar and
  minimap as larger amber dots, and shows a `prey N` diagnostics pill while
  they are in range. The **moving food** row turns it off.
- **Hunt assist** (off by default): adds an intercept heading toward a smaller
  enemy head, leading it by its own speed. It stays silent near the arena wall
  and while the lag guard is up, shows a `hunt assist` pill while it leads a
  target, and the **hunt assist** row saves the choice.
- **Spawn shield** (on by default): for the first 1.8 s after a respawn the
  planner keeps open water from the nearest enemy head. A `spawn shield` pill
  shows in diagnostics while it is up and the **spawn shield** row turns it off.
- **Edge guard** (on by default): inside the last 6% of the arena radius the
  planner drops food and prey and turns straight inward; boost stops until the
  head is back in open water. A red `edge guard` pill shows in the diagnostics
  row and the **edge guard** row in the panel turns it off.
- **Lag guard** (on by default, 24 fps floor): when the frame rate falls below
  the limit the boost stops and the safety pad used by the body and wall model
  grows by a quarter, so the snake keeps more room while samples are late. A
  `lag guard · N fps` pill shows the rate and the **lag guard** row turns it off.
- **Net guard** (on by default): when the game socket goes quiet for more than
  0.25 s the bot treats the data as stale. For the next 15 s the safety pad
  grows by a quarter, boost stops and hunts, hot spots and food clusters are
  skipped. A `net guard` pill shows while it is active and the **net guard**
  row turns it off.
- **Anti-stuck** (on by default, 1.2 s window, 1.8 s hold): when the head makes
  no net progress for 1.2 s the planner locks one escape heading toward open
  water, stops boosting and lets the planner breathe again after the hold. An
  `anti-stuck` pill shows in diagnostics and the **anti-stuck** row turns it off.

All panel labels are lowercase. `docs/PANEL.md` has the panel map, keys and
every config key.

## Features

- **Records** (`.sob-records`, advanced): runs that beat every saved run before them, the last record's length and gain over the average, runs since, the longest gap between two records, and a bar list of the last ten runs, oldest to newest, with the record ones highlighted.
- **Weekly recap** (`weekly recap`): the last seven local days from the saved daily totals: days played, runs, best day, current and best streak, a `week kills N · X/min` line (`.sob-week-kills`) and a `copy recap` button. The kills line and the last 14 days bar for today add the open run kills and time right away, so they move during a run and never count a kill twice after death.
- **This week vs last week** (`.sob-week-delta`): the weekly recap card also compares the last seven local days with the seven before: run delta, percentage, played-time delta, best-length change (`best 72 → 98`), arrow and an honest `no earlier week yet` state.
- **Perception**: samples the minimap and the play area, keeps a short memory of
  enemy heads and bodies, and builds an occupancy grid.
- **Planning**: scores headings by reward, body danger, wall distance and turn
  cost, with hysteresis so the snake does not twitch between equal options.
- **Human model**: adds reaction delay, overshoot, settle time and burst pauses,
  and rate-limits steering. It does not teleport the heading.
- **Boost**: a duty cycle with a reserve, not a permanent sprint. **Boost
  guard** (on by default) holds a new boost back while the nearest enemy head is
  inside the **boost gap** (`boostSafe`, 260 px, slider 100-600) and drops a
  live burst when a head closes inside 60% of the gap, unless the snake is
  escaping; a `boost guard` pill shows in diagnostics while it holds. **Farm
  boost** (off by default) spends boost bursts on a dense food cluster while
  the water is clear. Tuning adds **boost gap**, **boost duty**
  (`boostDuty`, 5-100%) and **boost min size** (`boostMinSize`, 0-2000).
- **Boost budget line**: the session card shows the time spent boosting in the rolling window against the duty cap: `boost 3.5s / 20s · 34% cap · 3.3s left`, or `· held` in red when the cap is full (`boostBudget`, `boostBudgetLine`).
- **Self update**: the footer checks `api.github.com/.../releases/latest` at open and every 10 minutes (CORS `*`). Raw `main` meta and the release meta URL are fallbacks. It stays silent unless a newer tag exists. When the API lists the script asset and its SHA-256 digest, the script downloads the file from raw GitHub at the tag (CORS `*`). It checks the SHA-256 against the GitHub asset digest and the release `SHA256SUMS.txt`, checks the `@version` line, and saves the code in `localStorage` (`sl.upd.stage`). No clicks: the pill reads `update vX.Y.Z ready` with a `reload` link. The next page load runs the saved copy first. If the saved copy throws or does not finish booting, the script drops it, remembers that hash as failed (`sl.upd.failed`) and boots the installed copy (rollback). A saved copy older than or equal to the installed version never runs. A missing checksum, a mismatch, a wrong version or full storage saves nothing (fail closed). The finished check is cached per release for six hours. The manual `download vX.Y.Z` link verifies and saves the file the same way. On any failure it opens the GitHub release instead. Tampermonkey's `@updateURL` and `@downloadURL` stay as a second update path.
- **Minimap and session summary**: a minimap in the HUD (arena wall, you, enemies, food; `minimap` toggle) and a `.sob-sesscard` with runs, best, time, kills and mean length. The minimap is 140x140 by default and the `minimap size` slider in tuning sets it from 100 to 220 px. **Auto restart** (on) presses Play Again after a 0.8-2.2 s wait on the menu.
- **Stats strip**: a compact bar with fps, game server ping, real length, session peak and
  rank. Fps uses the game's own frame counter (`window.fps` and `window.lrd_mtm`)
  when it is present, with the title `Game fps from the game loop`; otherwise it
  counts the script frames with the title `Script frame rate`. Length uses the
  game's own formula (`fpsls`, `fmlts` and `fam` with the
  server `mscps`), so it matches the number the game shows. Ping reads the game
  server ping (`window.bso.ptm`) with the title `Game server ping from the
  server list`, and falls back to a page probe round trip with the title `Page
  probe round trip` when there is no server. The rank reads the game
  leaderboard packet (`window.rank` and `window.slither_count`) and shows
  `#3 / 412` with the title `Rank 3 of 412 players · best #2` when
  `window.best_rank` is better, plus `· biggest 430` when
  `window.biggest_slither_count` is larger than the current lobby. The local
  snake count is only a fallback when the game rank is missing.
- **Both entry domains**: the script and manifest match `slither.io`, `www.slither.io`,
  `slither.com` and `www.slither.com`; both domains serve the same start page and
  `tools/domains-check.js` proves the panel mounts on all four, including `http://slither.com/io`.
  Each mounted root carries `data-host` with the stripped hostname so diagnostics
  and tests can tell which domain loaded it. The HUD carries `data-near` and
  `data-near-state` (`clear`, `near`, `closing`) for the danger alert.
- **Today, session goal, insights and health cards**: persistent local-day goals with a
  seven-day column history, a one-shot length or time session goal with alert, saved-run
  aggregates with JSON export, and measured performance/latency grades.
- **Safe steering assist**: an armed guard that only points the cursor toward
  the escape heading while the autopilot is off. A real mouse move on the game
  disarms it.
- **Endless loop line**: the session card shows how many times the bot rejoined and what the loop is doing now (`loop 3 · live`, `loop 3 · menu · rejoin in 1.2 s`, or `stopped: daily budget` / `size cap` / `loop cap`). With full auto on the same line leads with `fullauto:` (`playing`, `rejoin in 1.2 s`, `stopped: ...`) followed by the loop count. Auto restart starts the first game from the menu and every later one; auto join rejoins after a death with a short random wait; a missing Play Again button backs off 0.5 s, 1 s, 2 s, 4 s, 8 s, 15 s; a size cap, a loop cap or the daily budget stops the loop with that reason on the line.
- **Session summary with copy button**: `.sob-sesscard` in Simple and Advanced reads `runs 3 · best 8,400 · time 12:04 · kills 2 · avg 3,900 · peak 5,200 · loops 4 · per run 4:01`. The `copy` button puts the same fields on the clipboard as one plain line (`slither 6.61.0 session | runs 3 | best 800 | time 3:00 | kills 1 | avg 800 | peak 1,200 | loops 4 | per run 1:00`). An empty session copies nothing and flashes `no session to copy`. `peak` is the highest length reached this session (the open run plus every saved run). `loops` is how many times the bot rejoined in this page load. Both are left out until they are above zero, so a fresh page still says `session —`. The card carries `data-peak` and `data-loops`.
- **Tilt guard** (Simple and Advanced): `tilt guard` row and `tilt limit` slider (2-12 short runs under 1,000 length) under the loop cap; the session card shows `tilt 2/4 short runs` (`tilt off` when off) and the loop line names `tilt guard` as the stop reason. Full auto ranges (`tiltGuard`, `tiltMax`, `tiltMinLen`) are saved and carried by export/import.
- **6.42.0 fixes**: `autoJoinTick` and `autoRestartTick` return early when `CFG.enabled` is false, so `stop` / `F10` no longer presses Play Again; `syncPanel` refreshes `full auto`, `auto join`, `auto restart`, `minimap`, `spawn shield` and the tilt rows after reset defaults or config import; `sessionSummary` compares the newest two saved runs (the log is newest first) instead of the two oldest.
- **6.43.0 fixes**: `recordDaily` stores the day's newest run as `last` and `readDaily` keeps it. The fourteen-day strip now marks wins and losses, and the summary shows a real `avg last`. The records bars highlight the real record run and number runs oldest to newest. `runsCsv`, `statsJson`, `statsLine`, `readRuns` and `dayStamp` survive corrupt timestamps instead of throwing. `weekRecap` drops the dead `avgLen` field, and the boost gauge no longer divides by a zero `boostDuty`.
- **6.44.0 UI pass**: advanced mode gets four tabs (`play`, `stats`, `tune`, `config`) under a sticky tab bar. The header dot has a `live` / `menu` / `off` / `halted` tag and pulses while running. Diagnostics pills have a small dot. Text is 10-13.5 px with tabular numbers. Every skin's `--dim` colour passes 4.5:1 contrast. The light start button uses white text. The theme picker shows a colour dot per skin. Close and chip are labelled buttons. Range input styles only touch the panel. The closed-panel chip no longer cuts off `wraith`.
- **6.46.0 background play, net guard and pace**: hidden tabs keep playing through a worker-driven game loop pump; a quiet game socket arms the net guard; the session card shows the live pace against the best saved run.
- **6.61.0 real Play button, joining state, champion message and win record**: auto join and auto restart now use the game's own `play_btn` button object and wait while `want_play` or `connecting` is true, so a disabled Play button is never clicked and a slow join does not count extra loops. The header tag and diagnostics row say `joining` / `game joining` while the next race loads. The menu guard also covers the code entry box (`entering_code`, `menu open · code`) and the skin builder (`building_skin`). New `champion message` row (`championMsg`, 140 chars) fills the game Save Message box (`#victory` / `window.victory`) on a win, and `sl.champ` keeps `champion wins N · best X` on the lifetime card. Sound cues add a rising `champion` cue. The `reset defaults` and `reset panel` buttons now share one row so both fit on screen. `setBoost` writes `slither.wmd` directly when the page has no `setAcceleration`. Tests: `tests/features661.test.js` (12 checks) and browser e2e block 10ae; 437 unit tests. Research note `docs/research/round-6.61.0.md` lists the sources.
- **6.87.0 repo agent: retry bonus for ready blocks and gitignore check**: a scope whose block cooldown has ended gets a small retry bonus (`retryBonus`, 5%) so the agent tries it again; a fresh failure re-blocks it, a win clears the entry, `ucbScore` adds the bonus, `pickAllowed` reports it as `retry`, `summarize` adds `retry` to every kind and context, the CLI `status` prints `retry +5%`, and the cycle report adds `chosen_retry` on normal and dry runs. New check `gitignore`: `.gitignore` must keep `node_modules/`, `.agent/memory.archive-*.json`, `.agent/check-report.md`, `*.log` and `*.tmp`; new action `fix_gitignore` adds only the missing lines (or creates the file), and a non-file `.gitignore` writes a check report. The repo now has 35 checks. Tests: `tests/features687.test.js` (14 checks); 742 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (16/16) · 0 blocked`, then `agent: fix the .gitignore patterns · hit rate 100% (17/17) · 0 blocked`, then `agent: nothing to do · hit rate 100% (17/17) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.87.0.md`.
- **6.86.0 repo agent: momentum bonus, block and recovery counts and workflow concurrency check**: a scope on a win streak of 2 or more gets a small momentum bonus (`momentumBonus`, 1% per extra win, up to 2 steps) that fades with age (3 day half-life), and the cycle report adds `chosen_momentum`. Memory now counts every block and recovery per kind and context (`blocks`, `recoveries`), and `status` prints the `momentum` bonus, the block count and the recovery count next to the existing rates and streaks. New check `workflow_concurrency`: `check.yml` must keep a top-level `concurrency` block with a `group` that uses `github.ref` and `cancel-in-progress: true`, and `release.yml` must never cancel a running release. New action `fix_workflow_concurrency` adds or repairs the `check.yml` concurrency block; a release workflow problem writes a check report. The repo now has 34 checks. Tests: `tests/features686.test.js` (14 checks); 728 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (15/15) · 0 blocked`, then `agent: nothing to do · hit rate 100% (15/15) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.86.0.md`.
- **6.85.0 repo agent: last outcome details, package metadata fix and research notes index**: memory now keeps the newest ok and failed result `detail` per kind and context (`last_ok_detail`, `last_fail_detail` in `summarize`), and the CLI `status` prints it after the `last_ok` and `last_fail` time. New check `package_meta` reports a stale package.json name, license, author, repository, engines or private field, and the new action `fix_package_meta` repairs only those fields with the 2 space JSON style; an unreadable package.json writes a check report. New report-only check `research_notes` checks that every `docs/research/round-<version>.md` note names its version and every CHANGELOG version from 6.75.0 on has its note. The repo now has 33 checks. Tests: `tests/features685.test.js` (14 checks); 714 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (14/14) · 0 blocked`, then `agent: nothing to do · hit rate 100% (14/14) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.85.0.md`.
- **6.84.0 repo agent: blocked failure detail, decision margin and research notes check**: a blocked entry now keeps the failure `detail` (up to 160 chars) in memory, `summarize` adds it to the blocked list and `status` prints it next to `left_ms` and `until`. The cycle report adds `chosen_margin` (the UCB score gap to the runner-up) and `chosen_explore_scale` (the explore scale of the chosen action) on normal and dry runs. New report-only check: `docs_research` requires a `docs/research/round-<version>.md` note for the newest 3 CHANGELOG versions; a missing note writes a check report. The repo now has 31 checks. Tests: `tests/features684.test.js` (14 checks); 700 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (13/13) · 0 blocked`, then `agent: nothing to do · hit rate 100% (13/13) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.84.0.md`.
- **6.83.0 repo agent: scope-aware exploration, tool path fixes, changelog format and CI workflow checks**: the UCB exploration bonus now follows the action scope hit rate (`exploreScaleFor`): the context rate, then the kind rate, then the overall rate, with x1.25 at 0% hit rate, x1.0 at 50%, x0.75 at 100% and x1 with no tries. `pickAllowed` reports the picked scope's `explore_scale`, `summarize` adds `explore_scale` to every kind and context, and the CLI prints `explore NN%` on the kind and context lines. `tool_paths` now returns `broken` entries with a `next` path (the same tool with the other extension, .js or .mjs), and the new `fix_tool_paths` action rewrites the README, workflow or package.json command when that sibling exists. New report-only checks: `changelog_format` (every CHANGELOG heading is well formed, a date when given is real, versions are unique and newest first) and `check_workflow` (`check.yml` keeps both triggers, the build, the tests, the build diff check, e2e and domains). The repo now has 30 checks. Tests: `tests/features683.test.js` (14 checks); 686 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (12/12) · 0 blocked`, then `agent: nothing to do · hit rate 100% (12/12) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.83.0.md`.
- **6.82.0 repo agent: adaptive exploration, last ok and last fail times, tool paths and release workflow checks**: the UCB exploration bonus is now scaled by the overall hit rate (`explore_scale`): more exploration after misses (x1.25 at 0% hit rate) and more exploitation after wins (x0.75 at 100%, x1.0 at 50%, no tries at x1). Status adds `last_ok` and `last_fail`, the newest ok and failed time for every action kind and context, and the CLI prints `last ok 2026-12-29 20:00` and `explore: 88% bonus scale`. New checks: `tool_paths` reports `node tools/<file>` commands in the README, workflows and npm scripts that point to a missing file; `release_workflow` reports a `release.yml` that lost the tag check, build, tests, checksum check or one of the three assets. New action: `fix_docs_links` rewrites a moved doc link when exactly one file in the repo has that file name, so a renamed or moved doc file no longer leaves a broken link (otherwise a check report is written). Tests: `tests/features682.test.js` (12 checks); 672 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (11/11) · 0 blocked`, then `agent: nothing to do · hit rate 100% (11/11) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.82.0.md`.
- **6.81.0 repo agent: scope-aware recent rate, docs links, package scripts and test focus checks**: the 30% recent part of the learned rate now follows the action's own scope (`contextRecentRate`), so a fresh win or loss in one scope lifts or lowers that scope without dragging every other scope of the same kind; a scope without history still falls back to the kind recent rate. The observation records `checks_ms` next to `ms` and `tests_ms`, and `status` splits `(tests N ms) · checks N ms` and shows `left_ms` for every blocked action with the time left (`(in 5h 59m)` or `(ready)`). New checks: `docs_links` keeps every relative link in README, CHANGELOG, SECURITY, PANEL and the research notes on an existing file and writes a check report; `package_scripts` keeps the standard npm scripts and every `npm run` command in the docs and workflows defined, and `fix_package_scripts` adds only a missing standard script (never overwrites one); `test_focus` reports focused or skipped tests in `tests/`. Tests: `tests/features681.test.js` (13 checks); 660 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (10/10) · 0 blocked`, then `agent: nothing to do · hit rate 100% (10/10) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.81.0.md`.
- **6.80.0 repo agent: header and workflow safety checks, whitespace clean-up, time-decayed caution and recent trend**: the one-strike caution (`cautionPenalty`, 15%) now fades with wall-clock age (3 day half-life), so an old one-off failure does not keep a fresh try down forever. Status adds the recent hit rate over the newest 12 outcomes, the `recent_tries` count and the `hit_trend` (`up`, `down` or `flat`), and the CLI prints `recent: NN% hit (last N) · trend up`. New checks: `userscript_meta` keeps the userscript header update and download URLs on this repo's release files and `fix_meta_urls` repairs them (a missing header key writes a check report); `workflow_safety` reports a `pull_request_target` trigger or a `github.event` value used in a run line; `whitespace` keeps text files free of trailing spaces and makes sure each file ends with a newline, and `fix_whitespace` cleans them. Tests: `tests/features680.test.js` (10 checks); 647 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (9/9) · 0 blocked`, then `agent: nothing to do · hit rate 100% (9/9) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.80.0.md`.
- **6.79.0 repo agent: one-strike caution, Wilson lower bound, win streak, workflow timeouts and script syntax checks**: a one-strike action (one failure, not blocked yet) loses a small part of its score (`cautionPenalty`, 15% for one failure), so a healthy action goes first and the failing one is not blocked by a quick retry. `status` adds a Wilson 95% lower bound (`low_bound`) and the `win_streak` for every kind and context, and the cycle report adds `chosen_caution`. New checks: `script_syntax` parses the built userscript with `vm.Script` without running it; `workflow_timeouts` keeps `timeout-minutes` (1-120) on every workflow job and `fix_workflow_timeouts` adds a safe 15 minute default; `workflow_permissions` requires a top-level `permissions` block and writes a check report when it is missing. The secrets check report base is now 0.76, and observation records `tests_ms` next to `ms`. When the tests check fails, the README truth action waits so the failing suite is reported first. Tests: `tests/features679.test.js` (13 checks); 637 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`, then `agent: write a check report for the tests · hit rate 100% (8/8) · 0 blocked` (a loaded run reported the failing tests first), then `agent: nothing to do · hit rate 100% (8/8) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.79.0.md`.
- **6.78.0 repo agent: UCB exploration, time-aware rates, source layout and CI pins checks**: the repo agent now picks the allowed action with the best UCB score (the score plus a small exploration bonus from the time-decayed tries), so a close, uncertain action gets a fair chance; the tries fade with wall-clock age (3 day half-life). `status` adds a time-aware `time_rate` for every kind and context, and the cycle report adds `explore_reason` and `chosen_ucb`. New checks: `source_layout` keeps the README Source layout table on every `src/` file and `fix_source_layout` repairs missing or stale rows; `ci_pins` keeps every workflow action pinned to a full commit SHA. Observation reads every text file once per cycle, the tests report base is 0.72 so a failing suite is reported before a stale README count, and `agent_docs` requires the new notes. Tests: `tests/features678.test.js` (11 checks); 624 unit tests. Real run: `agent: fix README version and test count · hit rate 100% (6/6) · 0 blocked`, then `agent: nothing to do · hit rate 100% (6/6) · 0 blocked`. See the `Repo agent` section and `docs/research/round-6.78.0.md`.
- **6.77.0 repo agent: faster learning, line endings, secrets and changelog checks**: the repo agent learns faster: the recency rate now uses decay 0.6 over the newest 12 outcomes, so fresh wins and losses move the score sooner, and a failure streak still resets on a win. A blocked action waits for a cooldown that doubles after repeated failures (6 hours at first, then 12, 24 and so on up to 7 days) and a win clears the block. `status` now shows a confidence score and a recent rate for every context and an overall confidence score; the CLI prints them. New checks: `line_endings` keeps LF line endings and `fix_line_endings` converts CRLF files back to LF; `secrets` scans repo text for token-like strings and reports only the file and line; `changelog_entry` keeps the top CHANGELOG entry on the current version and date and `fix_changelog_entry` moves or adds it. Observation is faster and more useful: a fresh CI lookup is kept in `ci_cache` for 10 minutes so the next cycle skips the `gh` call (and falls back to the last good cache when `gh` fails), the passing test cache lasts 30 minutes, and `last_observation` records the cycle time in `ms`. `memory_health` and `prune_memory` also clean an old CI cache and a failed test cache. Tests: `tests/features677.test.js` (14 checks); 613 unit tests. See the `Repo agent` section and `docs/research/round-6.77.0.md`.
- **6.76.0 repo agent learning, new checks and faster observation**: the repo agent now scores actions with a blended rate (55% context rate, 30% recency-weighted rate, 15% kind rate), keeps a failure streak per kind and per context that resets on a win, and puts a blocked action on a 6-hour cooldown before it can be tried again. When the top action is blocked, `run_cycle` explores the next allowed action (`explored`, `explored_from`, `skipped_blocked`), and equal scores prefer the less-tried kind. `status` adds `recent_rate`, `confidence` (with a low/medium/high label), `streak`, per-context rates, `blocked_active` and the last observation; idle cycles still save `last_observation` in memory. New checks `memory_health` and `ci_node` come with new actions `prune_memory` (removes expired blocks, trims history over 150 to 100) and `fix_ci_node` (raises an old workflow Node version); the browser adapter also checks `memory_health` and runs `prune_memory`. Observation is faster: a passing test run is cached in memory with a file fingerprint for up to 15 minutes and reruns when tests, source or tools change. Tests: `tests/features676.test.js` (26 checks); 599 unit tests. See the `Repo agent` section and `docs/research/round-6.76.0.md`.
- **6.75.0 repo agent and panel agent line**: the repo gets one autonomous agent with no LLM (`src/agent.js`, built into the userscript as `window.SlitherWraithAgent`, plus the Node CLI `tools/agent-cli.mjs` using the same core). It runs OBSERVE (version lines, build freshness, checksums, README truth, agent docs, release docs, English check, memory schema, unit tests, CI workflows), DECIDE (rules score actions with `base * (0.25 + 0.75 * rate)`), ACT (sync version lines, rebuild the bundle, refresh checksums, fix README version or test count, fix agent docs, repair memory, write a check report) and LEARN (`.agent/memory.json`: stats per kind, blocked list and 200-entry history; two failures of the same kind and scope block the action, a success clears it). The panel adds a `.sob-agent` ledger line above the footer in every tab and every skin including light, showing `agent: <last decision> · hit rate NN% (wins/tries) · N blocked`; the browser copy keeps its memory in `localStorage["sl.agent"]` and only repairs its memory or drops a stale staged update. Tests: `tests/features675.test.js` (24 checks); 573 unit tests. See the `Repo agent` section and `docs/research/round-6.75.0.md`.
- **6.74.0 break timer pause, champion box while off, accent sparkline, reset fixes, budget flush and days CSV**: while the human model is on a break, auto join, auto restart and auto reconnect wait; the loop line reads `fullauto: break 42 s · loop 3` (or `loop 3 · break`), the tab title says `break`, and the diagnostics game pill reads `game menu · break 42s`; starting a break clears pending join, restart, backoff and reconnect timers. On the champion screen the win is still counted, the cue plays and `shot on champion` still saves, but the Save Message box is only filled while the bot is on. The HUD sparkline uses the accent color from the HUD styles (`#ff8a4c` on ember, `#3ddc8f` fallback), the theme picker accent swatch follows the picked theme, `reset defaults` re-arms the session goal and clears the server filter, and the open play time flushes to `sl.sess` on tab hide, `beforeunload` and `pagehide`. The insights header adds `export days` (`slither-days-<yyyymmdd>.csv`, `date,runs,best,ms,kills,last`, oldest first). Also fixes flaky e2e checks: the spawn shield pill check keeps the replica snake alive around the check, the pace check resets the run clock before each paint so a slow frame cannot shift the rounded delta, and the rate line check clears the run counters before reading the empty line. Tests: `tests/features674.test.js` (12 checks); 549 unit tests. Research note `docs/research/round-6.74.0.md` lists the sources.
- **6.73.0 daily kills goal, live week kills, kills in run history, server filter count and fixes**: the today card adds a fourth daily goal row `kills` in its own box (`.sob-goals-kills`) with a new `daily kills` slider in tuning (`goalDayKills`, 1-50, default 5); the bar counts the day kills plus the open run kills and turns `done` at the target. The weekly recap kills line and the last 14 days bar for today add the open run kills and time, and saved runs keep `kills` in `sl.runs` so history rows, run bars, records titles and the `last` diagnostics pill add `· N kills` (the CSV keeps its five columns). The server filter count names every match (`20 of 25 servers`) while the box still lists the top 12, with a `Showing the top 12 of 20 matches` title. Fixes: the HUD length delta clears when a new run has fewer than four samples, and `reset runs` clears `S.goalKillBase` so the kills session goal can be reached again. Tests: `tests/features673.test.js` (8 checks); 537 unit tests. Research note `docs/research/round-6.73.0.md` lists the sources.
- **6.72.0 champion start fix, live today kills, weekly kills and server refresh**: pressing Start after a `stop at champion` halt now continues past the same champion screen (`S.champContinue`) instead of stopping again; the `today kills` line counts the open run right away and still saves each kill once on death; the weekly recap card adds a `week kills N · X/min` line (`.sob-week-kills`) and the day bar and last 14 days titles add `· N kills`; the server `refresh` button now works while a forced server is set (it turns `window.forcing` off around `loadSos` and puts it back) and counts up to 1000 servers instead of 64. Tests: `tests/features672.test.js` (7 checks); 529 unit tests. Research note `docs/research/round-6.72.0.md` lists the sources.
- **6.71.0 death zones row**: new `death zones` row in the play tab (`deathZones`, on by default, visible in simple mode) turns the recent death zone crosses on the minimap on or off; the last death spot still draws its bright cross. The choice is saved in `sl.ui`, carried by export/import and backup, and old configs keep the zones on. Tests: `tests/features671.test.js` (3 checks); 522 unit tests. Research note `docs/research/round-6.71.0.md` lists the sources.
- **6.70.0 stop at champion, daily kills, minimap death marks and game view filter**: new `stop at champion` row in the play tab (`stopChampion`, off by default) stops the autopilot on the champion screen instead of pressing Save Message, with `champion` in the state tag, loop line and tab title; the today card adds a `today kills N · X/min` line (`.sob-daykills`) and `sl.daily` days now keep `kills`; the minimap draws dim red crosses for the last few death zones (up to 8, 5 minutes each); new `filter` setting (`none`, `bright`, `night`, `warm`) with a `filter none` line and four buttons in the play tab sets a CSS filter on the game canvas only. Tests: `tests/features670.test.js` (9 checks) and browser e2e block 10an; 519 unit tests. Research note `docs/research/round-6.70.0.md` lists the sources.
- **6.69.0 server filter, load file, remember tab, tab keys and smooth zoom**: the server card adds a `filter servers` box that searches the full `window.sos` list by ip, port or `#id` and shows `3 of 48 servers`; the config card adds a `load file` button that reads a config or backup JSON file into the box and arms the restore for a backup; the panel opens on the last tab used (`tab` in `sl.ui`); `1`-`4` switch tabs in advanced mode; the new `smooth zoom` row glides zoom changes; Escape closes the theme picker before the panel. Tests: `tests/features669.test.js` (8 checks) and browser e2e block 10am; 510 unit tests. Research note `docs/research/round-6.69.0.md` lists the sources.
- **6.68.0 settings search, backup and restore, trackpad wheel zoom and Escape close**: advanced mode adds a `find a setting` box under the tabs that filters every tab by text, shows `N hits` or `no hits`, clears on Escape, the `×` button, a tab switch or simple mode, and focuses with `/` or Ctrl+K. The config card adds `backup` and `restore` buttons: `backup` saves `slither-backup.json` with every `sl.*` key, and `restore` (two clicks) puts them back, refreshes every card, the name box, the saved servers and the panel dock, and keeps the run switch. Fix: small trackpad wheel deltas collect before one zoom step (`WHEEL_STEP` 60) while a mouse notch steps at once. Fix: `reset defaults` keeps the run switch and cancels a waiting rebind. Escape closes the open panel. Tests: `tests/features668.test.js` (7 checks) and browser e2e block 10al; 502 unit tests. Research note `docs/research/round-6.68.0.md` lists the sources.
- **6.67.0 budget and wait sliders, radar range, config download and minimap death mark**: new `join wait` slider (`joinMaxMs` / `joinMinMs`, 1.5-10 s) in the loop section, `wake wait` slider (`human.respawnMax` / `human.respawnMin`, 0.4-1.8 s) and `radar range` slider (`senseRadius`, 400-1800 px) in tuning, and a `daily budget` slider (`sl.sess` cap, 0-240 min, `auto` picks a random 55-140 min) that sets today's play limit right away. The config card adds a `download` button that saves `slither-config.json`. The minimap draws the last death spot as a red cross. Fix: the zoom slider leaves the game preview zoom (1.3) alone while the skin picker is open. Fix: the name line updates right away after set or clear. Tests: `tests/features667.test.js` (8 checks) and browser e2e block 10ak; 495 unit tests. Research note `docs/research/round-6.67.0.md` lists the sources.
- **6.66.0 kills goal, close warning, HUD kills line and name chips**: the session goal card adds a `kills` mode (`goalKills`, default 3, 1-50) next to `length` and `time`; the card, HUD goal line, tab title and goal toast show kills progress and the goal history line names the kills goal. New `close warning` row (`closeWarn`, off by default) asks the browser before closing or reloading the tab while the bot is on and a race is open. The HUD adds a `kills` line with the session count and kills per minute. The name card keeps the last five names in `sl.names` as one-click chips. Fix: the server list signature includes the server id, so a new `sid` refreshes the `server #N` row title. Tests: `tests/features666.test.js` (8 checks) and browser e2e block 10aj; 487 unit tests. Research note `docs/research/round-6.66.0.md` lists the sources.
- **6.65.0 panel polish, tab title, HUD goal line, budget line and server details**: advanced tabs remember their scroll position while the page is open. The HUD adds a `goal` line with current / target progress for length or time goals, `goal off` when the session goal is off and `done` when reached. The session card adds a `budget Nm left` line from `sl.sess`. The server card adds the server id (`#sid` from `window.sos`) to each row title, and saved servers show live ping and players when they are in the current list. New `tab title` row (`tabTitle`, off by default) puts length and goal progress in the browser tab title while live, shows `menu` / `stopped` / `goal done` / `off` on the other states, and restores the page title when off. Fix: the `food cluster` checkbox now syncs after reset defaults and config import. Tests: `tests/features665.test.js` (7 checks) and browser e2e block 10ai; 479 unit tests. Research note `docs/research/round-6.65.0.md` lists the sources.
- **6.64.0 auto low graphics, sort by players, shot on goal, Enter to apply and reconnect cue**: new `auto low graphics` row (`autoLowGraphics`, off by default) turns low graphics on when fps stays under the lag floor for 3 s, even with the lag guard row off. New `sort by players` row (`serverSortPlayers`, off by default) sorts the server card list by player count, with ping as the tie breaker. New `shot on goal` row (`autoShotGoal`, off by default) saves a PNG when the session goal is reached. Pressing Enter now applies the server, skin, name and session goal boxes (the champion message box already did). Sound cues add a short rising `reconnect` cue when auto reconnect is back in the game. Fix: config reset and import now sync the `best on join` box too. Tests: `tests/features664.test.js` (11 checks) and browser e2e block 10ah; 472 unit tests. Research note `docs/research/round-6.64.0.md` lists the sources.
- **6.63.0 full low graphics, hand typed champion message, random cosmetic and reconnect best server**: turning on `low graphics` now sets the whole game low quality state at once (`window.gla` 0, `window.qsm` 1.7 and `window.wdfg` 0, on top of `localStorage.qual`, `window.want_quality` and `window.high_quality`), so the game slows its smooth quality at once instead of after a long wait. The champion screen keeps the message you type by hand when no saved champion message is set; a saved message still fills the box before Save Message is pressed. New `random cosmetic` row (`cosmeticRandom`, off by default) in the cosmetic card picks a random unlocked accessory before each run. The `best on join` row now also picks the best server before an auto reconnect. Tests: `tests/features663.test.js` (12 checks) and browser e2e block 10ag; 461 unit tests. Research note `docs/research/round-6.63.0.md` lists the sources.
- **6.62.0 stop at goal, real server refresh, copy server, kill cue and stale champion fix**: the play tab adds a `stop at goal` row (`stopAtGoal`, off by default). When the session goal is reached while the bot is on, the autopilot halts once with state `GOAL` and the loop line reads `fullauto: stopped: goal · loop N`; start keeps playing and reset goal arms it again. The server `refresh` button now calls the page own `getData` and `loadSos` hooks to load a fresh `https://slither.io/i80124.txt` server list (local list as fallback), and the new `copy` button (`serverCopyText`) puts the current or forced server address on the clipboard to share with friends. Sound cues add a short rising `kill` cue, and the champion message box now clears old text when no saved message is set. Tests: `tests/features662.test.js` (12 checks) and browser e2e block 10af; 449 unit tests. Research note `docs/research/round-6.62.0.md` lists the sources.
- **6.60.0 menu guard, champion screen, team mode and reset panel**: auto join and auto restart now stand down while the game shows the skin picker (`choosing_skin`), server picker (`choosing_server`), cosmetic picker (`selecting_cosmetic`) or the champion screen (`want_victory_message`), so the bot never presses Play over a menu. The champion screen shows a `champion · <score>` pill, logs `champion: you are the new champion`, and with `champion continue` on (default) presses the game's Save Message button after 1.2-2.4 s; `shot on champion` (off by default) saves one PNG of the win. Team mode shows a `team <a> · <b>` pill from `team1_score` / `team2_score`. The config tab adds a `reset panel` button that docks the panel back to the top right and clears `sl.panel`. Tests: `tests/features660.test.js` (12 checks) and browser e2e block 10ad; 425 unit tests. Research note `docs/research/round-6.60.0.md` lists the sources.
- **6.59.0 real turn rate and heading, minimap size and custom accent color**: the planner now uses the game's own turn rate (`window.mamu`, `slither.scang`, `slither.spang`, about 1.72 rad/s for a small snake and lower for a big one) instead of the old 6.2 rad/s human rate, and starts from the real body heading (`slither.ang`) instead of the mouse angle, so turn cost, bait, the map and the radar arrow match the real snake. Pages without these values keep the old fallback. New `minimap size` slider in tuning (`minimapSize`, 100-220 px, default 140 px) resizes the HUD minimap. New `accent` row in the theme picker with a color input and a `theme accent` reset button (`accent`, `#rrggbb` or empty) overrides the accent color on the panel, HUD, stats strip, chip, recap and goal toast. Tests: `tests/features659.test.js` (16 checks) and browser e2e block 10ac; 413 unit tests. Research note `docs/research/round-6.59.0.md` lists the sources.
- **6.58.0 real game fps, game lag pill, relative zoom, server id, live nick, ui scale and biggest lobby**: the stats strip, health card, fps pill and lag guard use the game's own frame counter (`window.fps` and `window.lrd_mtm`) when it is present, and fall back to the script frame count. New `game lag` diagnostics pill shows while the game itself reports lag (`window.lagging`), with `· x0.6` when the game slows the simulation (`window.lag_mult`). The zoom slider is now relative to the game's own zoom for the current length, so 1.00x is the game default at any length and 1.00x snaps back to the game target. The server pill and server card add `· #N` from `window.real_sid`. The name card adds a `name <saved> · live <nick>` line from `window.my_nick`. New `ui scale` slider in tuning (`uiScale`, 0.80x-1.40x, default 1.00x) scales the panel, HUD, stats strip, chip, recap and goal toast. The rank title adds `· biggest N` from `window.biggest_slither_count`. Tests: `tests/features658.test.js` (13 checks) and browser e2e block 10ab; 397 unit tests. Research note `docs/research/round-6.58.0.md` lists the sources.
- **6.57.0 real length, real kills, tainted servers, game ping, best rank, moving food and custom background**: length now uses the game's own formula (`fpsls`, `fmlts`, `fam`, `sct`, `rsc`), so the stats strip, HUD, peak, best run, goals, history, records and recap show the same number the game shows. Kills come from the game `slither.kill_count` when it exists, and local body contact is only the fallback. The server card and `best on join` skip servers the game marks `tainted`. The stats strip shows the game server ping from `window.bso.ptm` (or the matching `window.sos` row). The rank title adds `· best #N` from `window.best_rank`. New `moving food` row (`movingFood`, default true) reads `window.preys`, gives moving orbs a higher food weight, marks them on the radar and minimap as larger amber dots, and shows a `prey N` diagnostics pill. The background card adds a `custom` row with a color input for any `#rrggbb` color. The HUD big number is labelled `length`. Tests: `tests/features657.test.js` (17 checks) and browser e2e block 10aa; 384 unit tests. Research note `docs/research/round-6.57.0.md` lists the sources.
- **6.56.0 real arena wall, game rank, border pill, shot on best and background picker**: the wall model now reads the game arena center `(grd, grd)` and the dynamic border radius `flux_grd`, so edge guard, inward steering, wall risk, boost wall check, death cause, minimap and HUD wall match the real game. The stats strip reads `window.rank` and `window.slither_count` and shows `#3 / 412`. New `border` diagnostics pill shows when the dynamic border shrinks. New `shot on best` row saves one PNG on a new best. New `background` card paints the game view `black`, `slate`, `navy` or `moss` through `window.bgp2` and restores the game pattern with `game`. Tests: `tests/features656.test.js` (13 checks) and browser e2e block 10z; 367 unit tests. Research note `docs/research/round-6.56.0.md` lists the sources.
- **6.55.0 IPv6 labels, player name and cosmetic picker**: IPv6 servers show with brackets in the pill, list, forced line and saved list. The config tab adds a `name` card that saves the player name in `sl.name` and fills the game `#nick` box on boot. The play tab adds a `cosmetic` card with `prev cosmetic`, `next cosmetic` and `none` for the unlocked accessories. Tests: `tests/features655.test.js` (10 checks) and browser e2e block 10y; 354 unit tests. Research note `docs/research/round-6.55.0.md` lists the sources.
- **6.54.0 best on join, server refresh and leaderboard**: the server card adds a `refresh` button and a `best on join` row that picks the lowest ping active server before each auto join or auto restart. The stats tab adds a live `leaderboard` card with the top five players and your own row marked. `save` now uses a typed server first and clears the box after a save. Tests: `tests/features654.test.js` (13 checks) and browser e2e block 10x; 344 unit tests. Research note `docs/research/round-6.54.0.md` lists the sources.
- **6.53.0 saved servers and skin picker**: the server card adds `save`, `clear saved` and saved server rows (join or remove one, up to 8 in `sl.srv`). The skin card adds `prev skin` and a `skin` number input with `set`. Tests: `tests/features653.test.js` (11 checks) and browser e2e block 10w; 331 unit tests. Research note `docs/research/round-6.53.0.md` lists the sources.
- **6.52.0 keybind remap, low graphics, best server and shot on kill**: new `keys` card in the config tab rebinds nine actions, swaps a key already in use, cancels with Escape, resets to defaults and updates the keys line and footer. New `low graphics` row uses the game's own low quality mode and adds a `low graphics` diagnostics pill. New `best` button in the server card joins the active server with the lowest ping. New `shot on kill` row saves a PNG when a kill is recorded. Fix: toggling non-steering rows (hud, sound, shots, low graphics, zoom, safety and loop rows) no longer switches the preset to `custom`. Tests: `tests/features652.test.js` (14 checks) and browser e2e block 10v; 320 unit tests. Research note `docs/research/round-6.52.0.md` lists the sources.
- **6.51.0 server picker, skin controls, shot on death and fixes**: new `server` card lists the game's active servers with ping and players, joins one on click, takes a custom `ip:port` and clears back to auto; while live it sets the server for the next join. New `skin` card shows the current skin, adds `next skin` (skips skin 42, wraps at the max) and a `random skin` row for one random skin per run. New `shot on death` row saves a PNG when a run ends. Fixes: the zoom slider, wheel and keys no longer switch the preset to `custom`; held keys no longer repeat F6-F10, `p` or `c` (only `z` and `x` repeat). Tests: `tests/features651.test.js` (14 checks) and browser e2e block 10u; 306 unit tests. Research note `docs/research/round-6.51.0.md` lists the sources.
- **6.50.0 zoom controls, screenshot, server pill and fixes**: the zoom slider now has mouse wheel zoom, `z` / `x` / `c` keys, a `reset zoom` button, a `wheel zoom` row and a `zoom 0.85x` diagnostics pill. New `screenshot` button and `p` key save the game canvas as a PNG. New `server ip:port` diagnostics pill reads the game's chosen server. New `hud` row hides only the HUD; the stats strip, radar and minimap keep their own switches. Fixes: the **break timer** row now works (`humanTick` respects `CFG.breaks`); auto reconnect still catches a new socket that closes before live right after auto join pressed Play Again; the diagnostics join countdown shows for the full auto first join and for auto restart; the stealth chip keeps its dot after the panel toggles; typing in the config box or a number input no longer fires hotkeys or wheel zoom; dragging from the mode button no longer moves the panel. The config tab lists every key, and the footer adds `p shot` and `z/x/c zoom`.
- **6.49.0 review fixes, zoom and error guard**: fixes every finding from the independent review. Auto reconnect keeps the closed socket marked so all 3 tries run when `connect()` throws or does not connect, checks the try cap before a try, marks a new socket that closes before the game is live, and tries again after the 60 s window. Turning auto join off clears a pending join timer so auto restart runs. Turning boost off cuts an active burst at once. Turning the stats strip off keeps the HUD, radar and minimap visible. `stageVerifiedUpdate` refuses an asset over `MAX_STAGE_BYTES` before saving. `simulate` caps the turn per step with `turnRate` in rad/s and `stepMs` in seconds. New `zoom` slider in tuning (0.50x-1.50x, default 1.00x). New script error guard: a throwing frame or paint is caught, logged and shown as a `script error · N` pill for a minute. The auto reconnect and keep awake rows stay on the play tab in advanced mode.
- **6.48.0 auto reconnect and keep awake**: a dropped live socket calls the game `connect()` again after a short wait (3 tries in 60 s, with a diagnostics pill). The optional **keep awake** row holds a screen wake lock while the bot runs. Fixes: start after a tilt guard or loop cap halt no longer wipes today's play budget. The main button reads `start` while halted and one click starts again (loop cap resets the loop count, tilt guard clears the streak). Daily history keeps 60 days so the best streak is not capped at 14. Join timings, idle chance and the auto join/restart/minimap toggles are sanitized on load. `sl.sess` junk is clamped. The debug `log()` calls now write into the F6 log.
- **6.47.0 source modules and browser CI**: the userscript is built from 30 numbered files in `src/`. `tools/build.js` joins them in name order and checks both version lines. CI runs the replica e2e and the real start-page domain check in headless Chrome. New build and real-storage integration tests.
- **6.45.0 self update**: the script now updates itself with no clicks. It checks the latest GitHub release, downloads from raw at the tag (release asset URLs have no CORS header in browsers), verifies the SHA-256 against the GitHub asset digest and `SHA256SUMS.txt`, checks `@version`, and stages the verified code for the next load. A failed boot rolls back to the installed copy and blocks that hash. The old download path could not work in a browser because release asset URLs lack CORS; the manual link now uses raw at the tag too. The release meta fallback URL was fixed (`vlatest` was wrong).
- **Loop cap slider** (Simple and Advanced): the optional stop at N runs per page load is a slider (`loop cap`, 0-50) under the full auto row instead of a hidden config key. `0` reads `no cap` and never stops the loop; `1` reads `1 loop`; `3 loops` stops full auto after the third run with `fullauto: stopped: loop cap · loop 3`. The cap is saved in `sl.ui` and carried by export/import.
- **FPS line in the session card**: `.sob-fpsrow` (`data-code`, `data-fps`, `data-backoff`) next to the loop line, fed by the `requestAnimationFrame` sampler every second. Under `lagMinFps` for `lagHoldMs` (3 s) it arms the backoff and the think, perceive and steer intervals grow by `lagBackoffFactor` (2).
- **Dark by default**: carbon surfaces with one accent green, five more skins in
  the picker, lowercase labels and 140-180 ms transform/opacity motion that stops
  under `prefers-reduced-motion`.
- **Flat panel**: text labels and one accent colour, readable at 360 px, with a 10-13.5 px type floor and 4.5:1 contrast on every skin.

## Limits

- Needs the normal desktop page. A mobile client, an embedded webview or a
  browser that blocks `localStorage` is not supported.
- It reads what the page exposes. A game update that renames the canvas or
  changes the minimap can break perception until offsets are updated.
- Auto reconnect needs the game's own `window.connect()` function. If the game
  renames it, reconnect stays off and the bot waits for the menu.
- Keep awake needs HTTPS and a visible tab. On an old browser or a page that
  blocks wake locks, the row shows `awake unsupported` or `awake denied`.
- The server picker needs the game's own `window.sos` list and `forceOnce` /
  `forceServer` functions. The skin card needs `window.setSkin` and
  `window.max_skin_cv`. If the game renames them, the cards say `no servers`
  or leave the skin alone.
- Low graphics uses the game's own `localStorage.qual`, `window.want_quality`
  and `window.high_quality` flags. If the game renames them, the row does
  nothing.
- Saved servers live in `localStorage["sl.srv"]` as up to 8 `ip:port` labels.
  Junk entries are dropped on load. Reset defaults keeps them.
- `best on join` reads the game's own `window.sos` list. If the list is empty
  or has no ping yet, it leaves the game choice alone. It also runs before an
  auto reconnect. The `sort by players` row only reorders the same list and
  writes nothing.
- The leaderboard card reads the game's own `lbn`, `lbp` and `lbs` rows. If the
  game renames them, the card says `leaderboard — no data`.
- The player name lives in `localStorage["sl.name"]` (up to 24 chars). Reset
  defaults keeps it. The cosmetic picker and the `random cosmetic` row read
  `window.accessories` and `window.actco` and write the game's own
  `localStorage.cosmetic` key. The random row only picks unlocked items. If
  `actco` is missing, it lists all 32 accessories; if `actco` has no unlocked
  item, it only offers `none`.
- `auto low graphics` only writes the same game quality values as the `low
  graphics` row when fps stays low and its row is on. The `shot on goal` row
  saves a local PNG like the other shot rows. Both send nothing.
- The `kills` goal counts kills since the last goal reset and never invents an
  ETA; `reset runs` clears its base too. The daily `kills` goal (`goalDayKills`)
  counts the local `sl.daily` kills plus the open run kills and never invents
  one. Saved runs keep `kills` in `localStorage["sl.runs"]`; old runs read as
  zero and the CSV stays `cause,at,len,peak,ms`. The `close warning` row only
  adds a browser `beforeunload` prompt while
  the bot is on and a run is open; it sends nothing. The HUD kills line reads
  the local session kills and session time. The name chips live in
  `localStorage["sl.names"]` as up to 5 names; reset defaults keeps them.
- The `join wait`, `wake wait`, `radar range` and `daily budget` sliders only
  change local config and `sl.sess`; they send nothing. `auto` on the daily
  budget lets the human model pick the cap again. The `download` button saves a
  local JSON file like the other exports. The minimap death mark reads the last
  local death spot.
- The settings search only filters the panel rows by their own text and
  titles; it sends nothing and saves nothing. The backup file holds the local
  `sl.*` keys as text, and the restore only writes keys with valid JSON (the
  name is a plain string) and keeps the run switch. The wheel step only
  changes how the local zoom steps.
- The server filter only reads the game's own `window.sos` list and keeps the
  text in memory; it sends nothing and saves nothing. Its count line names
  every match while the box lists the top 12, and the title says
  `Showing the top 12 of N matches` when some matches are hidden. The `load file` button
  reads one local JSON file into the config box; nothing is uploaded. The
  saved tab lives in `sl.ui` (`tab`). The tab keys only switch the panel tabs
  and never fire while a form control has focus or when the key is bound to an
  action. Smooth zoom only changes how the local zoom value is written to the
  game scale.
- The `tab title` row only changes the local browser tab title and restores the
  page title when off. The HUD goal line and the session budget line read the
  local session state and `sl.sess`; they send nothing. The server card reads
  the game's own `window.sos` rows for the server id, ping and player count;
  saved servers show those values only when the server is in the current list.
  Panel scroll memory lives in memory for the page load and is not saved.
- The `export days` button saves a local CSV file like the other exports
  (`date,runs,best,ms,kills,last`, oldest first) and sends nothing. The play
  budget flush only writes the local `sl.sess` key on tab hide,
  `beforeunload` and `pagehide`. A break pauses auto join, auto restart and
  auto reconnect only while the `break timer` row is on and the break has not
  run out; after the break the human model checks the daily budget as usual.
  The sparkline reads the `--acc` CSS variable from the HUD (fallback
  `#3ddc8f`). Reset defaults clears the server filter and re-arms the session
  goal, but keeps today's `sl.sess` play time and cap.
- The repo agent line only reads its own memory in `localStorage["sl.agent"]`
  and the local staged update record; it sends nothing and touches no game
  value. The Node CLI (`tools/agent-cli.mjs`) only edits repo files and never
  publishes a release. Its memory lives in `.agent/memory.json`.
- The e2e suite runs on a local replica of the game page. The domain check
  runs the real start-page snapshot under both hostnames in headless Chrome.
  Neither plays a live game on the public servers.
- Automating an account can break the game's terms and put the account at risk.
  That risk is yours.

## Build

Node.js 22 or newer is required (`engines` in `package.json`).

```sh
npm run build   # joins src/ into the userscript, then writes meta and SHA256SUMS.txt
npm run check   # syntax, version sync and 742 unit tests
npm run test:e2e  # headless Chromium replica; --shots refreshes docs/renders
npm run test:domains  # real slither.io and slither.com/io snapshots in headless Chrome
```

The source lives in `src/` as numbered files plus the repo agent core
`src/agent.js`. `tools/build.js` joins the numbered files in name order into
`slither-wraith.user.js`, inserts `src/agent.js` right before `280-boot.js`,
checks `@version` and `const VERSION` against `package.json`, then writes
`slither-wraith.meta.js` and `SHA256SUMS.txt` with LF hashes for both the
script and the meta file.
`node tools/build.js --check` fails when any of the three files is stale.
CI runs the unit tests and both headless Chrome suites on every push and pull
request.

## Repo agent

This repo has one small autonomous agent. It has no LLM and is not a chatbot.
It runs the same loop as the other ezurinho repos:

1. **Observe**: read the version lines, the build, the script syntax
   (`script_syntax`), the userscript header (`userscript_meta`), `SHA256SUMS.txt`,
   line endings (`line_endings`), trailing spaces (`whitespace`), the
   `.gitignore` patterns (`gitignore`), secrets
   (`secrets`), the README source layout (`source_layout`), the relative doc
   links (`docs_links`), the CI action pins (`ci_pins`), the package scripts
   (`package_scripts`), the workflow timeouts (`workflow_timeouts`), top-level
   permissions (`workflow_permissions`), workflow safety (`workflow_safety`)
   and workflow concurrency (`workflow_concurrency`),
   the changelog top entry (`changelog_entry`), the changelog headings
   (`changelog_format`), the research notes of the newest CHANGELOG versions
   (`docs_research`), the research notes index (`research_notes`), the package
   metadata (`package_meta`), the docs, the English check,
   the memory file, the CI workflows and the unit tests. Focused or skipped
   tests are reported by `test_focus`, missing tool files named in the docs or
   workflows by `tool_paths`, the release workflow steps by
   `release_workflow` and the CI workflow steps by `check_workflow`. Every text file is
   read once per cycle. A
   passing test result is kept in memory with a file fingerprint for up to
   30 minutes, so the next cycle in the same tree reuses it. A fresh CI lookup
   is kept in `ci_cache` for 10 minutes, so the next cycle skips the `gh` call
   and falls back to the last good cache when `gh` fails. The last observation
   saves the cycle time in `ms`, the test run time in `tests_ms` and the check
   time in `checks_ms`.
2. **Decide**: score the real actions with simple rules. The score is
   `base * (0.25 + 0.75 * rate)`, where `rate` is the learned success rate
   blended from the context rate (55%), the recent rate for the same scope
   (30%, or the kind recent rate until that scope has outcomes) and the kind
   rate (15%). The recent rate reacts faster to new wins and losses
   (decay 0.6 over the newest 12 outcomes), and the context rate learns which
   scope an action works in. The allowed action with the best UCB score wins:
   the score plus a small exploration bonus from the time-decayed tries
   (`UCB`, `0.1 * base * sqrt(ln(total tries + 2) / (decayed tries + 1))`), so
   a close, uncertain action gets a fair chance next to a well-known one. The
   bonus uses adaptive exploration (`explore_scale`) and follows the action
   scope hit rate (`exploreScaleFor`): a scope that keeps failing explores more
   and a winning scope exploits more (x1.25 at a 0% hit rate, x1.0 at 50%,
   x0.75 at 100%, x1 with no tries), falling back to the kind rate and then to
   the overall rate. The cycle report adds `chosen_margin` (the UCB score gap
   to the runner-up) and `chosen_explore_scale` (the explore scale of the
   chosen action). A
   one-strike action (one failure, not blocked yet) loses a small part of its
   score (`cautionPenalty`, 15% for one failure), so a healthy
   action goes first and the failing one is not blocked by a quick retry.
   When the tests check fails, the README truth action waits, so a failing
   suite is reported first even when the README action has a high learned
   rate. The caution fades with wall-clock age (3 day half-life), so an old
   one-off failure does not keep a fresh try down forever. A scope on a win
   streak of 2 or more gets a small momentum bonus (`momentumBonus`, 1% per
   extra win, up to 2 steps) that fades with age too, and the cycle report adds
   `chosen_momentum`. A scope whose block cooldown has ended gets a small retry
   bonus (`retryBonus`, 5%) so the agent tries it again; a fresh failure
   re-blocks it, a win clears it, and the cycle report adds `chosen_retry`.
3. **Act**: run the best action that is not blocked. When the top action is
   blocked, the agent explores the next allowed action and records that in the
   cycle report (`explore_reason` is `blocked` or `ucb`, and `chosen_caution`
   shows the caution penalty). Actions only fix repo files (sync the version
   lines, rebuild the bundle, refresh checksums, fix line endings with
   `fix_line_endings`, fix trailing spaces with `fix_whitespace`, fix the
   changelog top entry with `fix_changelog_entry`, fix the README source layout
   with `fix_source_layout`, fix the `.gitignore` patterns with `fix_gitignore`,
   fix a moved doc link with `fix_docs_links`, fix a
   tool path extension with `fix_tool_paths`, fix
   workflow timeouts with `fix_workflow_timeouts`, fix the check workflow
   concurrency with `fix_workflow_concurrency`,
   fix the userscript update URLs with `fix_meta_urls`, add a missing standard
   package script with `fix_package_scripts`, fix package metadata with
   `fix_package_meta`, fix the README version
   or test count,
   repair the memory, prune old memory with `prune_memory`, fix the agent docs,
   fix the CI Node version with `fix_ci_node`, write a check report). Nothing
   is destructive and nothing is published.
4. **Learn**: save every result in `.agent/memory.json`. A win raises the
   action rate and clears its failure streak. Two failures in a row for the
   same action and scope block it. A blocked action waits for a cooldown
   (6 hours at first, then 12, 24 and so on up to 7 days after repeated
   failures) before it can be tried again, and a success clears the block.
   A blocked entry keeps the failure `detail`, and `status` shows it next to
   the `left_ms` left on every blocked action (the CLI prints
   `(in 5h 59m)` or `(ready)`), a confidence score for every action kind and
   context, a Wilson 95% lower bound (`low_bound`), the `win_streak`
   (consecutive wins), the `last_ok` and `last_fail` time and the
   `last_ok_detail` and `last_fail_detail` for every kind and context, the
   recent rate and a time-aware `time_rate` for every
   kind and context (old outcomes fade with a 3 day half-life), the overall
   confidence score, the rates for each context, the recent hit rate over the
   newest outcomes, the `hit_trend` (`up`, `down` or `flat`) and the
   `explore_scale` overall and per scope (the CLI prints `explore NN%` on the
   kind and context lines). Every block and recovery is counted per kind and
   context (`blocks` and `recoveries`), and status shows the `momentum` bonus,
   the retry bonus, the block count and the recovery count too.
   `memory_health` flags expired blocks, a
   long history, an old CI cache or a failed test cache, and `prune_memory`
   cleans them. Idle cycles still record the last observation in memory.

The same core (`src/agent.js`) runs inside the userscript and shows one line
in the panel (`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`).
The browser copy keeps its memory in `localStorage["sl.agent"]` with the same
schema; it only repairs or prunes its own memory or drops a stale saved update.
Real runs on this repo: `agent: fix README version and test count · hit rate 100% (7/7) · 0 blocked`,
then `agent: write a check report for the tests · hit rate 100% (8/8) · 0 blocked` (a loaded run
reported the failing tests first), then `agent: nothing to do · hit rate 100% (8/8) · 0 blocked`,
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

```sh
node tools/agent-cli.mjs run             # one cycle: observe, decide, act, learn
node tools/agent-cli.mjs run --dry-run   # observe and decide only, no writes
node tools/agent-cli.mjs run --json      # the full cycle report as JSON
node tools/agent-cli.mjs status          # hit rate, per-kind stats, confidence, blocked, last result
node tools/agent-cli.mjs reset-memory    # archive memory and start fresh
```

Memory file: `.agent/memory.json` (schema version 1: `stats`, `contexts`,
`blocked`, `history`, `last_observation`, `test_cache`, `ci_cache`). The
`source_layout` check keeps the README Source layout table on every `src/` file
and `fix_source_layout` repairs it. The `ci_pins` check keeps every workflow
action pinned to a full commit SHA. The `script_syntax` check parses the built
userscript without running it. The `workflow_timeouts` check keeps
`timeout-minutes` (1-120) on every workflow job and `fix_workflow_timeouts`
adds a safe 15 minute default; the `workflow_permissions` check requires a
top-level `permissions` block and writes a check report when it is missing.
The `workflow_safety` check reports a `pull_request_target` trigger or a
`github.event` value used straight in a run line. The `workflow_concurrency`
check requires a top-level `concurrency` block in `check.yml` with a `group`
that uses `github.ref` and `cancel-in-progress: true`, and reports a
`release.yml` that cancels a running release; `fix_workflow_concurrency` adds
or repairs the `check.yml` block. The `userscript_meta` check
keeps the header update and download URLs on this repo's release files and
`fix_meta_urls` repairs them; a missing header key writes a check report. The
`whitespace` check keeps text files free of trailing spaces and makes sure
each file ends with a newline, and `fix_whitespace` cleans them. The
`gitignore` check keeps `node_modules/`, `.agent/memory.archive-*.json`,
`.agent/check-report.md`, `*.log` and `*.tmp` in `.gitignore`, and
`fix_gitignore` adds only the missing lines.
The `docs_links` check keeps every relative link in README, CHANGELOG,
SECURITY, PANEL and the research notes on an existing file: `fix_docs_links`
rewrites a broken link when exactly one file in the repo has that file name,
otherwise a check report is written. The `package_scripts` check keeps the
standard npm scripts and
every `npm run` command in the docs and workflows defined, and
`fix_package_scripts` only adds a missing standard script. The `test_focus`
check reports focused or skipped tests in `tests/`. The `tool_paths` check
reports `node tools/<file>` commands in the README, workflows and npm scripts
that point to a missing file, and `fix_tool_paths` rewrites one when the same
tool exists with the other extension (.js or .mjs). The `release_workflow` check reports a
`release.yml` that lost the tag check, the build, the tests, the checksum
check or one of the three release assets. The `check_workflow` check reports a
`check.yml` that lost a trigger, the build, the tests, the build diff check,
e2e or domains. The `changelog_format` check reports a CHANGELOG heading that
is malformed, a bad date, a duplicate version or an entry out of order. The
`docs_research` check reports a recent CHANGELOG version without its
`docs/research/round-<version>.md` note. The `research_notes` check reports a
research note that does not name its version or a recent CHANGELOG version
without its note. The `package_meta` check reports a stale package.json name,
license, author, repository, engines or private field, and `fix_package_meta`
repairs them.
The `line_endings` check keeps LF line endings and `fix_line_endings` converts
CRLF files back to LF. The `secrets` check scans repo text for token-like
strings and reports only the file and line. The `changelog_entry` check keeps
the top CHANGELOG entry on the current version and date. Report line example:
`agent: fix README version and test count · hit rate 67% (4/6) · 1 blocked`.

## Source layout

The files in `src/` are parts of one IIFE. They share one scope and are not
loaded one by one. The build joins the numbered files in name order and puts
`agent.js` right before `280-boot.js`.

| file | what it holds |
|---|---|
| `000-header.js` | metadata block, IIFE open, double-boot guard |
| `010-update-keys.js` | version, repo, storage keys, staged boot call |
| `020-config.js` | defaults, presets, keys, load and save, export and import |
| `030-utils.js` | formatting, runs, daily totals, CSV, JSON, records, insights, error log, typing guard |
| `040-sound.js` | short synthesized cues |
| `050-background.js` | hidden-tab worker pump, net guard and auto reconnect |
| `055-wake.js` | keep awake screen wake lock |
| `060-grid.js` | body and food grids |
| `070-state.js` | session state, run log, lifetime totals |
| `080-api.js` | game globals reader, server label, server list, best server, saved servers, skin helpers, leaderboard reader, name and cosmetic helpers |
| `090-perception.js` | own snake, enemies, food, kills, shot on kill, edge guard |
| `100-map.js` | map memory |
| `110-scoring.js` | danger, food, clusters, shield, hunt assist |
| `120-planning.js` | candidate headings, steering plan, anti-stuck |
| `130-boost.js` | boost budget and boost guard |
| `140-output.js` | mouse and key output, view zoom, low graphics, screenshot |
| `150-human.js` | human-shaped input model |
| `160-css.js` | panel and HUD styles, six skins |
| `170-hud.js` | HUD, radar, minimap |
| `180-panel.js` | panel, tabs, cards, controls, server, saved server, skin, cosmetic, leaderboard, name and keys cards |
| `190-recap.js` | death recap |
| `200-goal-alert.js` | session goal alert |
| `210-stats-strip.js` | stats strip |
| `220-paint.js` | paint loop for every card and gauge |
| `230-auto-join.js` | auto join and auto restart |
| `240-actions.js` | start, stop and reset actions |
| `250-loop.js` | frame loop, safe tick, finish run, shot on death, random skin per run |
| `260-keys.js` | rebindable keys, zoom, screenshot, wheel zoom, key repeat guard |
| `270-update.js` | update check, verified download, stage, rollback |
| `agent.js` | repo agent pure core, memory learning (context, recency and time-aware rates, UCB exploration, momentum and retry bonuses, block and recovery counts, cooldown backoff, confidence, CI cache), browser adapter (joined before boot) |
| `280-boot.js` | boot, agent cycle, debug hook, error chip, IIFE close |
