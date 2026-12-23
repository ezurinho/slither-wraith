'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

function between(start, end) {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `missing ${start}`);
  const to = source.indexOf(end, from);
  assert.ok(to > from, `missing ${end}`);
  return source.slice(from, to);
}

test('carbon is the default and the header button opens the six-skin flat picker', () => {
  assert.match(source, /theme: "carbon",/);
  assert.match(source, /c\.theme = normTheme\(c\.theme\);/);
  assert.match(source, /const THEMES = \["carbon", "ember", "moss", "tide", "light", "rgb"\];/);
  assert.match(source, /const pTheme = node\("button", "sob-theme", "carbon"\);/);
  assert.match(source, /const pick = node\("div", "sob-pick"\);/);
  assert.match(source, /b\.setAttribute\("data-theme-option", name\);/);
  assert.match(source, /pickOpen = !pickOpen;\s*\n\s*applyTheme\(\);/);
  assert.match(source, /pick\.style\.display = pickOpen \? "flex" : "none";/);
  assert.match(source, /\[hud, panel, chip, stats\]\.forEach\(function \(el\) \{\s*\n\s*el\.dataset\.theme = theme;/);
  assert.match(source, /if \(v === "dark"\) return "carbon";/);
  assert.ok(!/nextTheme/.test(source), 'the old cycle toggle is gone');
});

test('each of the four dark skins defines its own flat palette and no gradient exists', () => {
  const base = between('  .sob{--bg:', '  .sob *{box-sizing:border-box}');
  for (const token of ['--bg', '--raise', '--head', '--line', '--ink', '--acc']) {
    assert.ok(base.includes(token + ':'), `carbon defines ${token}`);
  }
  for (const name of ['ember', 'moss', 'tide']) {
    const block = between(`  .sob[data-theme="${name}"]{`, '  .sob *{box-sizing:border-box}');
    for (const token of ['--bg', '--raise', '--line', '--ink', '--acc', '--acc-bg', '--acc-line']) {
      assert.ok(block.includes(token + ':'), `${name} defines ${token}`);
    }
    assert.ok(!/gradient\(/.test(block), `${name} has no gradients`);
  }
  const light = between('  .sob[data-theme="light"]{', '  .sob *{box-sizing:border-box}');
  for (const token of ['--bg', '--raise', '--head', '--line', '--ink', '--acc', '--acc-bg', '--shadow']) {
    assert.ok(light.includes(token + ':'), `light overrides ${token}`);
  }
  assert.match(source, /border:1px solid var\(--line\)/);
  assert.match(source, /font-variant-numeric:tabular-nums/);
  assert.ok(!/gradient\(/.test(source), 'no gradients anywhere');
});

test('the stats strip shows fps, ping, length and rank and can be hidden', () => {
  assert.match(source, /statCell\("fps"\)/);
  assert.match(source, /statCell\("ping"\)/);
  assert.match(source, /statCell\("len", "len"\)/);
  assert.match(source, /statCell\("rank"\)/);
  assert.match(source, /document\.getElementById\("sob-upd-note"\)/);
  assert.match(source, /function updateStats\(\)/);
  assert.match(source, /stRank\.textContent = rankText\(info\);/);
  assert.match(source, /stats\.style\.display = CFG\.stats \? "flex" : "none";/);
  assert.match(source, /const rStats = checkRow\("stats strip", \(\) => CFG\.stats, \(v\) => \(CFG\.stats = v\)\);/);
  const hide = between('  const stHide = node("button", "sob-stats-x"', '  stats.appendChild(stHide);');
  assert.match(hide, /CFG\.stats = false;/);
  assert.match(hide, /applyVisibility\(\);/);
});

test('the stats strip keeps the session peak and resets it with the session', () => {
  assert.match(source, /const stPeak = statCell\("peak", "peak"\);/);
  assert.match(source, /stPeak\.parentNode\.title = "Longest length of this session";/);
  assert.match(source, /if \(length > S\.peakLen\) S\.peakLen = length;/);
  assert.match(source, /stPeak\.textContent = S\.peakLen > 0 \? commas\(S\.peakLen\) : "\\u2014";/);
  assert.match(source, /peakLen: 0,/);
  const spawn = between('      S.startedAt = Date.now();\n      S.peakLen = 0;', '      S.wakeAt = t + rand');
  assert.match(spawn, /S\.peakLen = 0;/);
  assert.match(source, /const stHide = node\("button", "sob-stats-x", "\\u00d7"\);/);
  assert.match(source, /stHide\.setAttribute\("aria-label", "Hide the stats strip"\);/);
  assert.match(source, /\.sob-stat\{display:flex;align-items:baseline;gap:4px;padding:1px 5px;border-radius:6px;/);
  assert.match(source, /\.sob-stat:hover\{background:var\(--hover\);transform:translateY\(-1px\)\}/);
  assert.match(source, /\.sob-stat:active\{transform:translateY\(0\) scale\(\.98\)\}/);
  assert.match(source, /transition:transform 160ms ease,opacity 160ms ease/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}\.sob\[data-theme="rgb"\]\{--sl-hue:190\}\}/);
});

test('the steering assist arms, disarms and never drives the game itself', () => {
  assert.match(source, /const assistBtn = node\("button", "sob-btn ghost", "assist off"\);/);
  assert.match(source, /CFG\.assist = !CFG\.assist;/);
  assert.match(source, /assistBtn\.textContent = CFG\.assist \? "assist on" : "assist off";/);
  assert.match(source, /if \(CFG\.assist && !document\.hidden\) assistTick\(t\);/);
  assert.match(source, /if \(CFG\.assist && steerCv && e\.target === steerCv\) \{\s*\n\s*CFG\.assist = false;/);
  const tick = between('  function assistTick(t) {', '  function frame() {');
  for (const forbidden of ['setBoost(', 'toggleBot(', 'setAcceleration', 'steer(']) {
    assert.ok(!tick.includes(forbidden), `assistTick must not call ${forbidden}`);
  }
  assert.ok(!/window\.(xm|ym)\s*=\s*(?!=)/.test(tick), 'assistTick must not write the game mouse');
  assert.match(tick, /if \(S\.threat < 0\.3\) return;/);
  assert.match(tick, /pointCursor\(wrap\(S\.escDir !== null \? S\.escDir : S\.want\)\);/);
  const point = between('  function pointCursor(ang) {', '  // Safe steering assist');
  assert.match(point, /new MouseEvent\("mousemove"/);
  assert.ok(!point.includes('mousedown'));
});

test('the rgb skin animates a registered hue across title, frame and controls', () => {
  assert.match(source, /window\.CSS\.registerProperty\(\{ name: "--sl-hue", syntax: "<number>", inherits: true, initialValue: "0" \}\);/);
  assert.match(source, /@keyframes sl-rgb-hue\{to\{--sl-hue:360\}\}/);
  const rgb = between('  .sob[data-theme="rgb"]{', '  .sob *{box-sizing:border-box}');
  for (const token of ['--bg', '--raise', '--head', '--line', '--ink', '--acc', '--acc-2', '--acc-bg', '--acc-line']) {
    assert.ok(rgb.includes(token + ':'), `rgb defines ${token}`);
  }
  assert.match(rgb, /--acc:hsl\(var\(--sl-hue\) 88% 62%\)/);
  assert.match(rgb, /--acc-2:hsl\(calc\(var\(--sl-hue\) \+ 35\) 90% 74%\)/);
  assert.match(rgb, /animation:sob-in 180ms ease-out,sl-rgb-hue 9s linear infinite/);
});

test('the threat radar lives in the HUD and can be turned off', () => {
  assert.match(source, /const radar = document\.createElement\("canvas"\);/);
  assert.match(source, /radar\.className = "sob-radar";/);
  assert.match(source, /const rRadar = checkRow\("radar", \(\) => CFG\.radar, \(v\) => \(CFG\.radar = v\)\);/);
  assert.match(source, /radar\.style\.display = CFG\.radar \? "block" : "none";/);
  assert.match(source, /if \(CFG\.radar\) drawRadar\(\);/);
  assert.match(source, /\.sob-radar\{display:block;width:100%;height:104px;/);
  const draw = between('  function drawRadar() {', '  function updateStats() {');
  assert.match(draw, /ctx\.arc\(cx, cy, edge, 0, Math\.PI \* 2\);/);
  assert.match(draw, /ctx\.fillStyle = e\.d < 320 \? "#e2573c" : "#e2b13c";/);
  assert.match(draw, /ctx\.rotate\(\(S\.heading != null \? S\.heading : S\.cursor\) \|\| 0\);/);
  assert.match(source, /if \(radarFoods\.length < 72\) radarFoods\.push\(\{ x: f\.xx, y: f\.yy \}\);/);
});

test('the update badge adds a short note from the release body', () => {
  assert.match(source, /function shortNotes\(body, max\)/);
  assert.match(source, /function shortNote\(body\) \{\s*\n\s*return shortNotes\(body, 1\)\[0\] \|\| "";/);
  assert.match(source, /let note = shortNotes\(body, 1\)\.join\(""\);/);
  assert.match(source, /id="sob-upd-get"/);
  assert.match(source, /function paintUpdate\(state, tag, note, url, mode\)/);
  assert.match(source, /shortNotes\(sec, 1\)\.join\(""\);/);
  assert.match(source, /download v" \+ tag/);
  assert.match(source, /id="sob-upd-note"/);
  assert.match(source, /box\.className = note \? "sob-note on" : "sob-note";/);
  assert.match(source, /out\.push\(line\.length > 96 \? line\.slice\(0, 93\)\.trimEnd\(\) \+ "\.\.\." : line\);/);
});

test('motion is short, on transform and opacity only, and stops with reduced motion', () => {
  assert.match(source, /@keyframes sob-in\{from\{opacity:0;transform:translateY\(-4px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /animation:sob-in 180ms ease-out/);
  assert.match(source, /transition:transform 160ms ease,opacity 160ms ease/);
  assert.match(source, /transition:transform 140ms ease,opacity 140ms ease/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}\.sob\[data-theme="rgb"\]\{--sl-hue:190\}\}/);
  assert.ok(!/transition:[^;}]*background/.test(source), 'no background transitions');
  assert.ok(!/transition:\s*all/.test(source), 'no transition: all');
});

test('labels are lowercase in source and the panel keeps its flat surfaces', () => {
  assert.ok(!source.includes('text-transform:uppercase'));
  assert.match(source, /text-transform:lowercase/);
  assert.ok(!/gradient\(/.test(source), 'no gradients');
  assert.ok(!/box-shadow:0 0 7px/.test(source), 'no glow on the dots');
  assert.match(source, /<b>f6<\/b> log/);
  assert.ok(!source.includes('AUTOPILOT'));
  for (const label of ['boost', 'hunt small snakes', 'hunt assist', 'value food', 'break timer', 'stats strip', 'auto join', 'radar', 'edge guard', 'lag guard', 'food cluster', 'spawn shield', 'circle prey', 'careful', 'look ahead', 'turn cost', 'kill weight', 'hotspot']) {
    assert.ok(source.includes(`"${label}"`), `lowercase label ${label} exists`);
  }
  for (const old of ['"Boost"', '"Radar"', '"Edge guard"', '"Lag guard"', '"Food cluster"', '"Spawn shield"', '"Hunt small snakes"', '"Break timer"', '"Stats strip"', '"Auto join"']) {
    assert.ok(!source.includes(old), `old title-case label ${old} is gone`);
  }
});

test('run stats, lifetime and history are part of the panel contract', () => {
  assert.match(source, /const dWall = node\("span", "", "wall \\u2014"\);/);
  assert.match(source, /const runSec = node\("div", "sob-sec", "session"\);/);
  assert.match(source, /const runClear = node\("button", "sob-mini", "reset runs"\);/);
  assert.match(source, /S\.wallDist = S\.arenaR - Math\.hypot\(S\.x - S\.arenaCx, S\.y - S\.arenaCy\);/);
  assert.match(source, /function finishRun\(t, cause\) \{/);
  assert.match(source, /\.sob-runs,\.sob-life\{display:flex;gap:6px;/);
  assert.match(source, /\.sob-mini\{cursor:pointer;font:inherit;font-size:9px;/);
  assert.match(source, /ctx\.arc\(cx \+ wx, cy \+ wy, wr, 0, Math\.PI \* 2\);/);
  assert.match(source, /dWall\.textContent = "wall " \+ distText\(Math\.max\(0, S\.wallDist\)\);/);
  assert.match(source, /const lifeSec = node\("div", "sob-sec", "lifetime"\);/);
  assert.match(source, /const lifeClear = node\("button", "sob-mini", "reset lifetime"\);/);
  assert.match(source, /const histSec = node\("div", "sob-sec", "run history"\);/);
  assert.match(source, /const histClear = node\("button", "sob-mini", "clear history"\);/);
  assert.match(source, /function readRuns\(\) \{/);
  assert.match(source, /function readLife\(\) \{/);
  assert.match(source, /localStorage\.setItem\(RUNS_KEY, JSON\.stringify\(S\.runsLog\.slice\(0, 10\)\)\);/);
  assert.match(source, /if \(S\.runsLog\.length > 10\) S\.runsLog\.length = 10;/);
  assert.match(source, /\.sob-hist\{margin:2px 0 4px;/);
  assert.match(source, /finishRun: finishRun/);
});

test('food cluster, spawn shield, hunt assist and value food are part of the panel contract', () => {
  assert.match(source, /clusterFeed: true,\n    clusterW: 10,\n    spawnShield: true,/);
  assert.match(source, /const rCluster = checkRow\("food cluster", \(\) => CFG\.clusterFeed, \(v\) => \(CFG\.clusterFeed = v\)\);/);
  assert.match(source, /const rShield = checkRow\("spawn shield", \(\) => CFG\.spawnShield, \(v\) => \(CFG\.spawnShield = v\)\);/);
  assert.match(source, /const rHuntAssist = checkRow\("hunt assist", \(\) => CFG\.huntAssist, \(v\) => \(CFG\.huntAssist = v\)\);/);
  assert.match(source, /huntAssist: false,/);
  assert.match(source, /const rValue = checkRow\("value food", \(\) => CFG\.valueFood, \(v\) => \(CFG\.valueFood = v\)\);/);
  assert.match(source, /valueFood: true,/);
  assert.match(source, /const dShield = node\("span", "", "spawn shield"\);/);
  assert.match(source, /const dHunt = node\("span", "", "hunt assist"\);/);
  assert.match(source, /const dLast = node\("span", "", "last run"\);/);
  assert.match(source, /function clusterDir\(\) \{/);
  assert.match(source, /function shieldDir\(t\) \{/);
  assert.match(source, /function huntAssistDir\(\) \{/);
  assert.match(source, /function huntAssistScore\(dir\) \{/);
  assert.match(source, /function foodWeight\(fs\) \{/);
  assert.match(source, /S\.cluster = CFG\.clusterFeed && !S\.netLag \? clusterDir\(\) : null;/);
  assert.match(source, /S\.huntTip = S\.netLag \? null : huntAssistDir\(\);/);
  assert.match(source, /clusterScore\(dir\) \* CFG\.clusterW \* aggro \+/);
  assert.match(source, /huntAssistScore\(dir\) \* aggro \+/);
  assert.match(source, /huntAssistDir: huntAssistDir, huntAssistScore: huntAssistScore, foodAt: foodAt, foodWeight: foodWeight, exportCfg: exportCfg, importCfg: importCfg/);
});

test('config export/import and the lifetime causes line are part of the panel contract', () => {
  assert.match(source, /const cfgSec = node\("div", "sob-sec", "config"\);/);
  assert.match(source, /const cfgExport = node\("button", "sob-mini", "export"\);/);
  assert.match(source, /const cfgImport = node\("button", "sob-mini", "import"\);/);
  assert.match(source, /cfgIo\.className = "sob-io";/);
  assert.match(source, /function exportCfg\(\) \{/);
  assert.match(source, /function importCfg\(text\) \{/);
  assert.match(source, /const lifeCauses = node\("div", "sob-causes", "causes \\u2014"\);/);
  assert.match(source, /function emptyLife\(\) \{/);
  assert.match(source, /S\.life\.causes\[why\] = Math\.max\(0, Number\(S\.life\.causes\[why\]\) \|\| 0\) \+ 1;/);
  assert.match(source, /\.sob-io\{width:100%;box-sizing:border-box;/);
  assert.match(source, /\.sob-causes\{margin:2px 0 4px;/);
});
