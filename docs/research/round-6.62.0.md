# Round 6.62.0 - stop at goal, real server refresh, copy server and kill cue

Date: 2026-12-23. Scope: check the live slither.io page and script again, look
at current mods and userscripts, fix the small real bugs and add the useful
parts that fit this autopilot. No live game was played and no real service was
called by the tests. The unit suite runs the real script in a stub DOM with
fake storage and fake page hooks. The browser suite runs the replica page in
headless Chrome.

## What was missing or wrong

- **No way to stop when the goal is done.** The session goal showed a banner
  and a `goal done` pill, but full auto kept playing after the length or time
  target. A player who sets a goal to finish a session had to watch the loop.
- **The server refresh button did not refresh anything.** It only read
  `window.sos` again from memory. The real page defines a global
  `getData(url, o)` helper and the game defines `loadSos(s)`, and at boot the
  page loads `https://slither.io/i80124.txt` with those two functions. The old
  button could never see a new ping or a new server until the page reloaded.
- **No quick copy for the server address.** Players who want to meet a friend
  had to save or read the long `ip:port` by hand. Other mods (Slither Friends,
  Slither.io With Friends) are built around sharing the server.
- **No sound cue when a kill lands.** Death, goal, danger and champion had
  cues, but an away player got no feedback for a kill.
- **Stale champion message.** The game keeps the `#victory` input box across
  wins. With `championMsg` empty the script left the box alone, so text typed
  on an old win screen could be sent again on the next win. Now the box is
  cleared when the saved message is empty.

## What was left out

- Orbit bot, circle restriction, AFK mode, neon line, chat, profiles, REP,
  custom background image URL, custom cursor, unlock-all cosmetics, mobile
  support, controller support, instant respawn hack, border assist, nick
  history, an auto join wait slider, a no-skin toggle and skin peek. These are
  big features, need more game hooks, or do not fit the small and safe design
  of this script.

## Sources

- slither.io page and current game script: the page inline `getData(u, o)`
  helper with `o.f(text, state, o)`, the game global `loadSos(s)` and the boot
  call `getData("https://slither.io/i80124.txt", ...)`; `window.sos`,
  `window.bso`, `window.save_btn`, `window.victory`.
  https://slither.io/
  https://slither.io/s/game1107249518.js
- Greasy Fork slither.io script list (current mod menus and tools).
  https://greasyfork.org/en/scripts/by-site/slither.io
- Slither.io auto respawn (evergreen): server selector, skin rotator, no skin,
  no background, reduce lag.
  https://greasyfork.org/en/scripts/20897-slither-io-auto-respawn-evergreen
- SLITHER.IO MOD MENU - DSC.GG/143X: server browser, saved servers, keybinds,
  FPS and ping, screenshot key.
  https://greasyfork.org/en/scripts/535770-slither-io-mod-menu-dsc-gg-143x-5-10-26
- Best Slither.io Mod Menu + Bot by Cat: server IP box, saved servers,
  screenshots, background modes.
  https://greasyfork.org/en/scripts/578141-best-slither-io-mod-menu-bot-by-cat
- Hoobs Slither Mod 2 - Threat Radar/Zoom/Bot Edition.
  https://greasyfork.org/en/scripts/558413-hoobs-slither-mod-2-threat-radar-zoom-bot-edition-zoom-with-mouse-scroll
- Slither.io Excalibur Mod Menu V6: ESP, zoom, auto curl, anti-stuck, small
  food, simplify skins.
  https://greasyfork.org/en/scripts/564691-slither-io-excalibur-mod-menu-v6
- Viros XL Slither Toolkit and Emulation's Slither Client (feature lists).
  https://greasyfork.org/en/scripts/570725-viros-xl-slither-toolkit
  https://greasyfork.org/en/scripts/543023-emulation-s-slither-client
- Slither Friends and Slither.io With Friends: share the server address to
  play together.
  http://slitherfriends.pw/
  https://chromewebstore.google.com/detail/slitherio-with-friends/medhjinokdgnepabdoegpkefhmffmkla
- SlitherPlus: zoom, skin tools, direct connect, saved nick.
  https://chromewebstore.google.com/detail/slitherplus-zoom-skin-cre/cpbghpalffgmgocmnigfhalghmaemffo
- NTL MOD for Slither.io help page and Slitherio-Org mod list.
  https://ntl-slither.com/slither/modhelp.php
  https://github.com/Slitherio-Org/Slither.io-Mods

## What changed

- **Stop at goal (`020-config.js`, `040-sound.js`, `180-panel.js`,
  `210-stats-strip.js`, `220-paint.js`, `230-auto-join.js`).** New config
  `stopAtGoal` (off by default) and a `stop at goal` row in the play tab.
  New `haltForGoal()` sets the halt state `GOAL` once when the goal is
  reached while the bot is on. The loop line names it: `fullauto: stopped:
  goal · loop N`. Start resumes and reset goal arms it again. Export, import
  and reset defaults carry the setting.
- **Real server list refresh (`080-api.js`, `180-panel.js`).** New
  `requestServerList(win, done)` uses the page `getData` and `loadSos` hooks
  for `https://slither.io/i80124.txt`. The `refresh` button shows
  `refreshing servers` then `servers N`, `no servers` or `refresh failed`,
  and keeps the local list fallback when the hooks are missing.
- **Copy server (`080-api.js`, `180-panel.js`).** New `serverCopyText(win,
  forced)` picks the forced next server on the menu, else the current game
  server (`window.bso`). A `copy` button in the server card writes it to the
  clipboard through the existing `copySummary` helper and says `copied` or
  `no server`.
- **Kill cue (`040-sound.js`, `090-perception.js`).** New short rising `kill`
  tones play from `recordKill` when sound cues are on.
- **Champion box fix (`080-api.js`).** `applyChampionMsg` now clears the
  Save Message box when no saved message is set, so old text is never sent
  again.
- **Docs and renders.** README, `docs/PANEL.md`, `SECURITY.md`,
  `CHANGELOG.md`, this note and all `docs/renders` PNGs are updated.
- **Tests.** `tests/features662.test.js` (12 checks) and browser e2e block
  10af; 449 unit tests.
