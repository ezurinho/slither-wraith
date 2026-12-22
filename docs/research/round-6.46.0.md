# Round 6.46.0 - Backup, hidden-tab pause and live best line

Date: 2026-12-22. Scope: pick three small features that help real use of the
userscript: keep the saved stats safe, stop the loop from burning runs in a
hidden tab, and show how close the current run is to the saved best. No live
game was played and no real update service was called by the tests.

## What the sources say

- **localStorage is one copy in one browser.** Clear site data, switch
  browsers or use a private window and the saved data is gone. A small tool
  with no backend should export its own domain data as JSON and import it
  back. The import side must distrust the file: parse defensively, normalize
  every record, fill missing fields from defaults, and refuse to corrupt good
  data on a bad file. Replace wipes what was there, so warn first or save the
  current state. Sources: thoth-labs.org, *Add JSON Export and Import to a
  localStorage App (Backup Without a Backend)*, June 2026
  (https://thoth-labs.org/technova/blog/json-export-import-localstorage-app-backup/);
  SFWA docs, *Persistence and State*
  (https://iamsingle.app/docs/persistence/); dev.to, *How to Save User
  Progress in localStorage Without Accounts*
  (https://dev.to/bhupendrav/how-to-save-user-progress-in-localstorage-without-accounts-21in).
- **Hidden tabs get no animation frames.** MDN: `requestAnimationFrame()`
  calls are paused in most browsers when running in background tabs or hidden
  iframes. The Page Visibility API sends `visibilitychange` and exposes
  `document.hidden`. Timers in hidden tabs are throttled too. A game loop
  should pause itself on `visibilitychange` instead of letting the clock run
  and the delta grow. Sources: MDN, *Window: requestAnimationFrame()*
  (https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame);
  MDN, *Page Visibility API*
  (https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API);
  Chrome for Developers, *Heavy throttling of chained JS timers beginning in
  Chrome 88*
  (https://developer.chrome.com/blog/timer-throttling-in-chrome-88);
  Spicy Yoghurt, *JavaScript Game Loop with Delta Time and Fixed Timestep*
  (https://spicyyoghurt.com/tutorials/html5-javascript-game-development/create-a-proper-game-loop-with-requestanimationframe).
- **The mod landscape does not cover these gaps.** The round 6.42.0 table
  compares Slither Pro, NTL MOD, Stellar Mod, the GreasyFork autoplay bot,
  humaidan/slither_bot, j-c-m/Slither.io-bot, BlueCannonBall/Slither.io-ML-Bot
  and iteacher/slither-bot. None of them ships a full backup/restore of the
  saved stats, a hidden-tab pause for the loop, or a live line against the
  saved best. Wraith already keeps the stats in localStorage, so the backup
  and the pause are the gaps that matter for daily use.

## What changed

- **Backup and restore all saved data.** `backupData()` builds one object
  with `app: "slither-wraith"`, `version`, `exportedAt`, `config`, `runs`,
  `life`, `daily`, `goalhist` and `panel`. `backupJson()` pretty-prints it.
  `parseBackup()` accepts only our app tag or a stats export (the existing
  `export json` shape), checks every section type, and runs the same cleaners
  as the storage reads (`cleanRuns`, `cleanLife`, `cleanDaily`,
  `cleanGoalHist`, `cleanPanelPos`, `sanitizeCfg`). Missing sections are left
  out so an old file never wipes newer data. `restoreBackup()` validates
  everything before the first write; a bad file changes nothing.
- **Backup card in the config tab.** `backup all` fills the box, tries the
  clipboard and downloads `slither-backup-<yyyymmdd>.json`. `restore all`
  asks for a second click (`confirm restore`, 5 s window) before replacing
  the saved data. Bad JSON flashes `bad backup`.
- **Hidden-tab guard.** `autoJoinTick` and `autoRestartTick` return early
  while `document.hidden` is true, so a background tab never presses Play
  Again for a game it cannot steer. `frame()` sets the state to `PAUSED`; the
  header tag reads `paused` and the loop line reads
  `fullauto: paused · tab hidden · loop N`. On `visibilitychange` the script
  remembers when the tab went away and shifts `sessionStart`, `sessionEnd`,
  `goalStartAt`, `startedAt` and the open `runStartAt` forward by the away
  time, so hidden time is not counted as play time.
- **Live best line in the HUD.** `bestProgress(size, best)` returns
  `best 1,200 · 51%`, `best 1,200 · 100%`, `new best · +300` or `best —`
  from the live size and `S.life.best` only. The HUD shows it under the big
  size with `data-best`, `data-pct` and `data-new`.

## Not verified

- No live slither.io game was played. The hidden-tab behavior was checked in
  the unit suite (stubbed `document.hidden`, `visibilitychange` and frame
  calls) and in the headless replica with a shadowed `document.hidden`; the
  real browser pause and the game server's reaction to a hidden tab were not
  observed on the public servers.
- `tools/browser-e2e.js` covers the backup card, the best line and the paused
  state in headless Chrome. `tools/domains-check.js` was not run this round.
