# Security Policy

## Supported versions

Only the newest userscript build is supported. Tampermonkey updates it from
`@updateURL`. The script also checks GitHub itself, verifies the SHA-256 and
stages the new copy for the next load. An older copy does not get fixes.

## Reporting a vulnerability

Use GitHub private vulnerability reporting on this repository:

1. Open the **Security** tab.
2. Choose **Report a vulnerability**.
3. Include the script version from the footer, the browser and Tampermonkey
   version, and the smallest reproduction you have.

Do not open a public issue for a vulnerability.

## What the script touches

- It reads the page canvas, the game globals the page already exposes and its
  own `localStorage` keys (`sl.ui`, `sl.sess`, `sl.runs`, `sl.life`,
  `sl.daily`, `sl.goalhist`, `sl.panel`, `sl.pace`, `sl.srv`, `sl.name`,
  `sl.names`,
  `sl.champ`, `sl.upd.at`, `sl.upd.stage`, `sl.upd.failed`, `sl.upd.last`,
  `sl.agent`, `sl.agent.archive`).
- It installs key listeners for the rebindable actions (defaults: `F6` to
  `F10`, `z` / `x` / `c` for zoom and `p` for a screenshot), a wheel listener
  for the view zoom, and a pointerdown listener that only pauses takeover after
  a real mouse press. Hotkeys and the wheel zoom are ignored while typing in a
  form control. Held keys do not repeat actions; only zoom in and zoom out
  repeat. The keys card listens for one key while a rebind is waiting and
  cancels on Escape. Escape closes the theme picker when it is open, then the
  open panel when no rebind is waiting, and `/` or Ctrl+K puts the cursor in
  the settings search box while the panel is open in advanced mode. In
  advanced mode with the panel open, `1`-`4` switch tabs unless the key is
  bound to an action or a form control has focus. Small wheel deltas collect
  until `WHEEL_STEP` (60) before one zoom step, so a trackpad swipe does not
  jump the zoom. The key map is saved in `sl.ui`.
- The settings search box (`find a setting`) only reads the text, title,
  placeholder and aria label of the script's own panel rows. While a query is
  active it sets `data-search` on its own panel and moves `data-tab` on its own
  rows so the tab CSS hides the rest; clearing puts every `data-tab` back. It
  saves nothing, reads no game value and sends no network request.
- The server filter box (`filter servers`) only reads the game's own
  `window.sos` list that the server card already shows and keeps the text in
  memory (`S.srvFilter`); it saves nothing and sends no network request. Its
  count line and title (`Showing the top 12 of N matches`) are built from the
  same local list.
- The `load file` button opens a hidden local file input and reads one JSON
  file into the config box. A backup file arms the restore button; a config
  file waits for `import`. Nothing is uploaded and no file is written.
- The last open tab is saved in `sl.ui` (`tab`); it only changes which panel
  tab shows first. Smooth zoom only changes how the local zoom value is
  written to the game scale.
- The `stop at champion` row only changes the script's own autopilot state on
  the champion screen the game already shows; it reads no new page value and
  sends no network request. Pressing Start on the open champion screen sets
  the local `S.champContinue` flag so the bot continues past that screen; it
  touches no game value.
- The `today kills` line reads the script's own `sl.daily` totals plus the
  open run kill counter (`S.kills`); `kills` is added from the script's own
  kill counter and nothing is uploaded. The daily kills goal
  (`goalDayKills`, saved in `sl.ui`) and its `kills` row read the same local
  day total plus the open run kills. The `week kills` line and the day bar
  and last 14 days titles read the same local `sl.daily` totals plus the open
  run kills and time. Each saved run keeps its per-run `kills` count in
  `sl.runs` (old runs read as zero); the history rows, run bars, records
  titles and the `last` pill show it, and the CSV export keeps its five
  columns. Nothing leaves the page.
- The game view filter only sets a CSS `filter` on the game canvas element
  (`window.mc` or the first canvas). It reads no page data, saves only the
  filter name in `sl.ui` and sends no network request.
- The `backup` button reads the script's own `sl.*` keys and saves them as a
  local `slither-backup.json` file (`{ app: "slither-wraith", version, at,
  data }`). The `restore` button writes keys back only from a file with that
  shape and only when each value is a string with valid JSON (the name is a
  plain string, and `sl.ui` must be an object); it keeps the run switch and
  saves it. Nothing is uploaded.
- It asks for a screen wake lock only when the **keep awake** row is on. The
  lock is released when the tab is hidden, the bot stops or the row is off.
- It writes the game view scale (`window.gsc` and `window.desired_gsc`) only
  when the **zoom** slider, wheel or keys are not 1.00x, and restores 1.00x
  when it is back. While the game skin picker is open (`window.choosing_skin`)
  the script leaves the game preview zoom alone.
- The screenshot button, the `p` key, the **shot on death** row, the **shot
  on kill** row, the **shot on best** row and the **shot on goal** row
  (`autoShotGoal`) read the game canvas and save a local PNG file
  (`slither-<time>.png`). Nothing is uploaded.
- Sound cues are short Web Audio tones made in the page. The new reconnect cue
  plays only when auto reconnect is back in the game. No audio file, network
  request or page value is used.
- The wall model reads the game's own `window.grd`, `window.flux_grd` and
  `window.real_flux_grd` values to find the arena center and the current
  border radius. The border pill shows the same values in the local
  diagnostics row only. Nothing leaves the page.
- The stats strip reads the game's own `window.rank`,
  `window.slither_count`, `window.best_rank` and `window.biggest_slither_count`
  values for the rank line. It reads the game server ping from `window.bso.ptm`
  or the matching `window.sos` row. It sends no network request and writes
  nothing.
- The fps line reads the game's own `window.fps` and `window.lrd_mtm` values
  for the game frame rate. The `game lag` pill reads the game's own
  `window.lagging` and `window.lag_mult` values. Both send no network request
  and write nothing.
- The zoom slider reads the game's own `window.slither.sct` and `window.sgsc`
  values to find the game target zoom, then writes `window.gsc` and
  `window.desired_gsc`. It sends no network request and writes nothing to
  storage besides `sl.ui`.
- The background card writes the game's own `window.bgp2` value while a flat
  color or a `#rrggbb` color from the `custom` input is on and puts the saved
  game pattern back when `game` is chosen. It sends no network request and
  writes nothing to storage besides `sl.ui`.
- The **low graphics** row writes the game's own `localStorage.qual` key and
  the game's `window.want_quality`, `window.high_quality`, `window.gla`,
  `window.qsm` and `window.wdfg` values. Turning it off restores the quality
  values and leaves `wdfg` at `0`. The **auto low graphics** row
  (`autoLowGraphics`) writes the same values and turns the row on only after
  fps stays under the lag floor for the hold time. When both rows are off and
  never turned on, the script leaves the game quality alone.
- The server pill reads the game's own `window.bso` (or `window.server_ip`)
  and `window.real_sid` and shows them in the local diagnostics row only.
- The server picker reads the game's own `window.sos` list, skips servers the
  game marks `tainted`, and calls the game `forceOnce` / `forceServer`
  functions when you pick a server. Saved servers are stored in `sl.srv` as
  up to 8 `ip:port` labels; junk entries are dropped on load and nothing
  leaves the page. The `best on join` row (`autoBestServer`) reads the same
  `window.sos` list, skips tainted servers, and calls the same `forceOnce` /
  `forceServer` functions before an auto join, an auto restart or an auto
  reconnect. It never forces a server the player set by hand. The `sort by
  players` row (`serverSortPlayers`) only reorders the same list and saves the
  choice in `sl.ui`.
- The server card reads the game's own `window.sos` rows for the server id
  (`sid`), ping (`ptm`) and player count (`ac`). Server row titles add
  `server #N`; saved servers show live ping and players only when the saved
  label matches a row in the current list. Nothing leaves the page.
- The `tab title` row (`tabTitle`, saved in `sl.ui`) writes the local browser
  tab title while live and restores the saved page title when off. The HUD
  goal line, the HUD kills line and the session budget line read local session
  state and `sl.sess`; they send nothing. Panel scroll memory lives in memory
  only.
- The `kills` goal mode (`goalKills`, saved in `sl.ui`) counts kills from the
  game `slither.kill_count` value since the last reset and sends nothing.
  `reset runs` clears the local `S.goalKillBase` too, so the goal can be
  reached again. The HUD length delta is local display state and clears when a
  new run has fewer than four samples.
- The `close warning` row (`closeWarn`, saved in `sl.ui`) only adds a browser
  `beforeunload` prompt while the bot is on and a race is open. It sends no
  network request and writes nothing.
- The `break timer` row (`breaks`, saved in `sl.ui`) and the human model break
  (`onBreak()`: `CFG.breaks` on and `S.breakUntil` in the future) only change
  local session state. While a break runs, auto join, auto restart and auto
  reconnect wait and schedule nothing, and starting a break clears the pending
  join, restart, backoff and reconnect timers. Nothing leaves the page.
- The open play time (`S.playedMs`) is written to the local `sl.sess` key when
  the tab is hidden, before the page unloads (`beforeunload`) and on
  `pagehide`; a sliver under 0.5 s is ignored. The flush only touches the
  script's own budget key and sends nothing.
- The name chips read and write `sl.names` (up to 5 recent names) and fill the
  game `#nick` box through the same name card path. Nothing leaves the page.
- The `join wait` slider (`joinMinMs` / `joinMaxMs`), the `wake wait` slider
  (`human.respawnMin` / `human.respawnMax`) and the `radar range` slider
  (`senseRadius`) only change local settings in `sl.ui`; they send nothing and
  touch no game value.
- The `daily budget` slider writes today's cap in `sl.sess` (`cap` in ms, 0
  means auto). It sends nothing. The `download` button in the config card saves
  the same settings JSON as `slither-config.json` through a local blob link;
  nothing is uploaded. The minimap death mark reads the last local death spot
  and draws it on the script's own canvas.
- The `export days` button (`daysCsv`) builds a local CSV from `sl.daily`
  (`date,runs,best,ms,kills,last`, oldest first) and saves it as
  `slither-days-<yyyymmdd>.csv` through a local blob link like the other
  exports. Nothing is uploaded.
- The `refresh` button in the server card calls `requestServerList`, which
  uses the page own `getData` and `loadSos` hooks to read
  `https://slither.io/i80124.txt`, the same server list file the game itself
  loads at boot. While `loadSos` runs the script turns `window.forcing` off
  and puts the old value back after (even on a throw), so a forced server does
  not block the refresh; the count reads up to 1000 servers. This request runs
  only when you click `refresh` and sends no game data or identifiers. When
  those hooks are missing the button only re-reads the local `window.sos` list
  and sends nothing.
- The `copy` button in the server card calls `serverCopyText` and writes the
  current or forced server address to your own clipboard through the browser
  clipboard API (with a local text box fallback). Nothing is uploaded.
- The **stop at goal** row (`stopAtGoal`, saved in `sl.ui`) only sets local
  session state when the session goal is reached; it sends no network request
  and touches no game value.
- The leaderboard card reads the game's own `lbn`, `lbp` and `lbs` page
  elements (names, scores and ranks). It sends no network request and writes
  nothing.
- The length line reads the game's own `fpsls`, `fmlts`, `fam`, `sct` and
  `rsc` values and uses the game formula. It sends no network request and
  writes nothing.
- The kill counter reads the game's own `slither.kill_count` value when it
  exists. Local body contact detection is only the fallback. It sends no
  network request and writes nothing.
- The **moving food** row reads the game's own `window.preys` list and adds
  those orbs to the local food grid, radar and minimap. It sends no network
  request and writes nothing.
- The skin card reads and writes the game's own `localStorage.snakercv` and
  `want_custom_skin` keys and calls the game `setSkin` function while live.
  The `prev skin`, `next skin` and `skin` input with `set` use the same keys
  and call. Nothing leaves the page.
- The cosmetic card reads the game's own `window.accessories` and
  `window.actco` lists, writes the game's own `localStorage.cosmetic` key and
  sets `slither.accessory` while live. It only cycles items the game marks as
  unlocked. The `random cosmetic` row (`cosmeticRandom`) picks one unlocked
  item with `Math.random` before each run and writes the same keys. Nothing
  leaves the page.
- The name card saves the player name in `sl.name` and fills the game's own
  `#nick` input box on boot. The name line reads the game's own `window.my_nick`
  value. It sends no network request.
- The `ui scale` slider writes a CSS `zoom` value on the script's own roots
  (panel, HUD, stats strip, chip, recap and goal toast) and saves the number in
  `sl.ui`. It sends no network request.
- The planner reads the game's own `window.mamu`, `window.slither.scang` and
  `window.slither.spang` values for the turn rate, and the game's own
  `window.slither.ang` value for the body heading. It sends no network request
  and writes nothing.
- The `minimap size` slider writes the width and height of the script's own
  minimap canvas and saves the number in `sl.ui`. It sends no network request.
- The `accent` color input writes the script's own CSS custom properties
  (`--acc`, `--acc-2`, `--acc-bg`, `--acc-line`, `--acc-hover`) on the panel,
  HUD, stats strip, chip, recap and goal toast and saves the `#rrggbb` color in
  `sl.ui`. It sends no network request and touches no game value. Picking a
  theme updates the accent color input so the swatch matches the theme, and a
  custom `accent` still wins. The HUD sparkline reads the `--acc` variable from
  the script's own HUD through `getComputedStyle` and falls back to `#3ddc8f`;
  it sends nothing.
- The menu guard reads the game's own `window.choosing_skin`,
  `window.choosing_server`, `window.selecting_cosmetic`,
  `window.building_skin`, `window.entering_code` and
  `window.want_victory_message` flags to know when a game menu is open. Auto
  join and auto restart wait while one of them is true. It sends no network
  request and writes nothing.
- Auto join and auto restart read the game's own `window.play_btn` object
  (`elem`, `disabled`) and the `window.want_play` flag, and use the button
  element the page exposes as the Play button (DOM fallback when the object is
  missing). A disabled button is never clicked. Nothing leaves the page.
- The champion message setting lives in `sl.ui` (`championMsg`, up to 140
  chars). On a win while the bot is on, the script writes it into the game's
  own `window.victory` (`#victory`) text box before Save Message is pressed.
  The first champion frame while the bot is on clears old text from the last
  win; when the bot is off the victory box is left alone, while the win is
  still counted in `sl.champ`, the cue still plays and `shot on champion`
  still saves its local PNG. When `championMsg` is empty, the script does not
  overwrite text typed by hand in that box before the Save Message click. The
  champion win record is stored in `sl.champ` (`{ wins, best }`). Nothing is
  uploaded.
- On the champion screen the script reads `window.want_victory_message`,
  `window.victory_score`, `window.victory_nick` and `window.victory`. With **champion continue**
  on it presses the game's Save Message button (`window.save_btn.elem` or the
  `#saveh` button fallback). The **shot on champion** row saves a local PNG
  like the other shot rows. Nothing is uploaded.
- The team mode pill reads the game's own `window.team_mode`,
  `window.team1_score` and `window.team2_score` values. It sends no network
  request and writes nothing.
- The **reset panel** button clears the script's own `sl.panel` key and puts
  the panel back at the default dock. It touches no game value.
- The `reset defaults` button restores the script's own settings in `sl.ui`,
  keeps the run switch and today's `sl.sess` play time and cap, re-arms the
  local session goal (`resetGoalState`) and clears the local server filter
  text. It touches no game value and sends nothing.
- The repo agent line reads and writes its own memory in
  `localStorage["sl.agent"]` (same schema as `.agent/memory.json`). In the
  browser it only checks local state: storage, memory shape, memory health,
  a staged update and the mounted panel. It can reset or prune its own
  memory (remove expired blocks and trim old history) or drop an invalid
  staged update; it sends no network request and touches no game value. The
  Node CLI (`tools/agent-cli.mjs`) works only on repo files, never publishes a
  release and never touches secrets. Its `secrets` check scans repo text for
  token-like strings and reports only the file and line, never the value. Its
  `line_endings` check keeps LF line endings and `fix_line_endings` converts
  CRLF files back to LF. Its `source_layout` check keeps the README Source
  layout table on every src file and `fix_source_layout` repairs it. Its
  `ci_pins` check keeps every workflow action pinned to a full commit SHA and
  reports an unpinned action without changing the workflow. Its
  `script_syntax` check parses the built userscript with `vm.Script` and never
  runs it. Its `workflow_timeouts` check keeps `timeout-minutes` (1-120) on
  every workflow job and `fix_workflow_timeouts` only adds a safe 15 minute
  default or clamps an out-of-range value; it never edits permissions or any
  other workflow key. Its `workflow_permissions` check requires a top-level
  `permissions` block and only writes a check report, so a token is never
  widened. Its `workflow_safety` check only reports a `pull_request_target`
  trigger or a `github.event` or `github.head_ref` value used in a run line.
  Its `userscript_meta` check keeps the header update and download URLs on
  this repo's release files and `fix_meta_urls` only rewrites or adds those two
  lines. Its `whitespace` check only trims trailing spaces and adds a missing
  final newline with `fix_whitespace`. Its `docs_links` check keeps relative
  links in the docs on an existing file: `fix_docs_links` only rewrites a
  broken link when exactly one file in the repo has that file name, and
  otherwise the check only reports it. Its
  `package_scripts` check keeps the standard npm scripts and the commands
  named in the docs defined, and `fix_package_scripts` only adds a missing
  standard script and never overwrites an existing one. Its `test_focus` check
  only reports focused or skipped tests in `tests/`. Its `tool_paths` check
  only reports `node tools/<file>` commands in the docs, workflows and npm
  scripts that point to a missing file, and `fix_tool_paths` only rewrites one
  when the same tool exists with the other extension (.js or .mjs). Its
  `release_workflow` check only
  reports a `release.yml` that lost the tag trigger, the build, the tests, the
  checksum check or one of the release assets. Its `check_workflow` check only
  reports a `check.yml` that lost a trigger, the build, the tests, the build
  diff check, e2e or domains. Its `changelog_format` check only reports
  malformed, dated wrong, duplicated or out-of-order CHANGELOG headings. Its
  `docs_research` check only reports a recent CHANGELOG version without its
  research note, and only writes a check report. Its `research_notes` check
  only reports a research note that does not name its version or a recent
  CHANGELOG version without its note. Its `package_meta` check only reports
  stale package.json metadata, and `fix_package_meta` only rewrites the name,
  license, author, repository, engines and private fields. Its
  `workflow_concurrency` check requires a `concurrency` block in `check.yml`
  that cancels stale runs on the same ref, and only reports a `release.yml`
  that cancels a running release; `fix_workflow_concurrency` only adds or
  rewrites that `check.yml` block. Its `gitignore` check only reports missing
  `.gitignore` patterns, and `fix_gitignore` only adds the missing ignore
  lines; it never removes a line. It
  caches a passing test
  run
  (`test_cache`) and the last CI run (`ci_cache`) in memory to skip slow work.
  A blocked action waits for a cooldown (6 hours, then longer after repeated
  failures) before it can be tried again, decisions add a UCB exploration
  bonus from the time-decayed tries scaled by the action scope hit rate
  (`exploreScaleFor`) with a fallback to the overall hit rate
  (`explore_scale`), a blocked entry keeps the failure detail, and a
  one-strike action loses a small
  part of its score (`cautionPenalty`) that fades with age. A scope on a win
  streak of 2 or more gets a small `momentumBonus` that fades with age, and a
  scope whose block cooldown has ended gets a small `retryBonus` for one
  retry. The status adds a
  time-aware `time_rate`, a Wilson 95% lower bound (`low_bound`), the
  `win_streak`, the `last_ok` and `last_fail` time and the `last_ok_detail`
  and `last_fail_detail`, the `explore_scale` overall
  and per scope and
  the recent hit rate with `hit_trend`, splits the last
  observation time into `tests_ms` and `checks_ms` and shows `left_ms` and the
  failure `detail` for each blocked action, and counts every block and
  recovery per kind and context (`blocks` and `recoveries`). The cycle report
  adds `chosen_margin`, `chosen_explore_scale`, `chosen_momentum` and
  `chosen_retry`.
- Caught script errors stay in the local F6 log and the diagnostics pill; they
  are never sent anywhere.
- The only network reads are the public GitHub release lookup (once per six
  hours), the server list file `https://slither.io/i80124.txt` when you click
  `refresh` in the server card, and, when a newer release exists, the script
  and `SHA256SUMS.txt` from raw GitHub at the tag. The download must match the GitHub asset digest and
  the checksum line, and its `@version` must match the tag, or nothing is
  saved. It sends no game data and no identifiers.

A report that the script writes outside its own keys or ships a remote payload
is in scope. A report that the game changed its canvas and the autopilot lost
track is a bug, not a vulnerability.
