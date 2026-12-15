'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8');

function between(start, end) {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `missing ${start}`);
  const to = source.indexOf(end, from);
  assert.ok(to > from, `missing ${end}`);
  return source.slice(from, to);
}

test('dark is the default and the toggle cycles dark, light and rgb', () => {
  assert.match(source, /theme: "dark",/);
  assert.match(source, /c\.theme = normTheme\(c\.theme\);/);
  assert.match(source, /const THEMES = \["dark", "light", "rgb"\];/);
  assert.match(source, /const pTheme = node\("button", "sob-theme", "light"\);/);
  assert.match(source, /\[hud, panel, chip, stats\]\.forEach\(function \(el\) \{\s*\n\s*el\.dataset\.theme = theme;/);
  assert.match(source, /pTheme\.addEventListener\("click", function \(\) \{\s*\n\s*CFG\.theme = nextTheme\(CFG\.theme\);/);
  const boot = between('  applyTheme();\n  syncPanel();', '  requestAnimationFrame(frame);');
  assert.match(boot, /applyTheme\(\);/);
});

test('the light palette covers the dark tokens', () => {
  const dark = between('  .sob{--bg:', '  .sob *{box-sizing:border-box}');
  const light = between('  .sob[data-theme="light"]{', '  .sob *{box-sizing:border-box}');
  for (const token of ['--bg', '--raise', '--head', '--line', '--ink', '--acc', '--acc-bg', '--shadow']) {
    assert.ok(dark.includes(token + ':'), `dark defines ${token}`);
    assert.ok(light.includes(token + ':'), `light overrides ${token}`);
  }
  assert.match(dark, /border:1px solid var\(--line\)/);
  assert.match(dark, /font-variant-numeric:tabular-nums/);
});

test('the stats strip shows fps, ping, length and rank and can be hidden', () => {
  assert.match(source, /statCell\("fps"\)/);
  assert.match(source, /statCell\("ping"\)/);
  assert.match(source, /statCell\("len", "len"\)/);
  assert.match(source, /statCell\("rank"\)/);
  assert.match(source, /document\.getElementById\("sob-upd-note"\)/);
  assert.match(source, /function updateStats\(\)/);
  assert.match(source, /stRank\.textContent = rank == null \? "\\u2014" : "#" \+ rank;/);
  assert.match(source, /stats\.style\.display = CFG\.stats \? "flex" : "none";/);
  assert.match(source, /const rStats = checkRow\("Stats strip", \(\) => CFG\.stats, \(v\) => \(CFG\.stats = v\)\);/);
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
  // Polish: the cells press in 160 ms and the hide control is a real button.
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
  assert.ok(!/gradient\(/.test(rgb), 'no gradients in the rgb skin');
});

test('the threat radar lives in the HUD and can be turned off', () => {
  assert.match(source, /const radar = document\.createElement\("canvas"\);/);
  assert.match(source, /radar\.className = "sob-radar";/);
  assert.match(source, /const rRadar = checkRow\("Radar", \(\) => CFG\.radar, \(v\) => \(CFG\.radar = v\)\);/);
  assert.match(source, /radar\.style\.display = CFG\.radar \? "block" : "none";/);
  assert.match(source, /if \(CFG\.radar\) drawRadar\(\);/);
  assert.match(source, /\.sob-radar\{display:block;width:100%;height:104px;/);
  const draw = between('  function drawRadar() {', '  function updateStats() {');
  assert.match(draw, /ctx\.arc\(cx, cy, edge, 0, Math\.PI \* 2\);/);
  assert.match(draw, /ctx\.fillStyle = e\.d < 320 \? "#e2573c" : "#e2b13c";/);
  assert.match(draw, /ctx\.rotate\(S\.cursor \|\| 0\);/);
  assert.match(source, /if \(radarFoods\.length < 72\) radarFoods\.push\(\{ x: f\.xx, y: f\.yy \}\);/);
});

test('the update badge adds a short note from the release body', () => {
  assert.match(source, /function shortNotes\(body, max\)/);
  assert.match(source, /function shortNote\(body\) \{\s*\n\s*return shortNotes\(body, 1\)\[0\] \|\| "";/);
  assert.match(source, /const notes = shortNotes\(rel\.body, 2\);/);
  assert.match(source, /const note = notes\.join\(" \\u00b7 "\);/);
  assert.match(source, /id="sob-upd-note"/);
  assert.match(source, /box\.className = "sob-note on";/);
  assert.match(source, /out\.push\(line\.length > 96 \? line\.slice\(0, 93\)\.trimEnd\(\) \+ "\.\.\." : line\);/);
});

test('motion is short, on transform and opacity only, and stops with reduced motion', () => {
  assert.match(source, /@keyframes sob-in\{from\{opacity:0;transform:translateY\(-4px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /animation:sob-in 180ms ease-out/);
  assert.match(source, /transition:transform 160ms ease,opacity 160ms ease/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}\.sob\[data-theme="rgb"\]\{--sl-hue:190\}\}/);
  assert.ok(!/transition:[^;}]*background/.test(source), 'no background transitions');
  assert.ok(!/transition:\s*all/.test(source), 'no transition: all');
});

test('labels are lowercase and the panel keeps its flat surfaces', () => {
  assert.ok(!source.includes('text-transform:uppercase'));
  assert.match(source, /text-transform:lowercase/);
  assert.ok(!/gradient\(/.test(source), 'no gradients');
  assert.ok(!/box-shadow:0 0 7px/.test(source), 'no glow on the dots');
  assert.match(source, /<b>f6<\/b> log/);
  assert.ok(!source.includes('AUTOPILOT'));
});


test('run stats and the wall warning are part of the panel contract', () => {
  assert.match(source, /const dWall = node\("span", "", "wall \\u2014"\);/);
  assert.match(source, /const runSec = node\("div", "sob-sec", "session"\);/);
  assert.match(source, /const runClear = node\("button", "sob-mini", "reset runs"\);/);
  assert.match(source, /S\.wallDist = CFG\.wallRadius - Math\.hypot\(S\.x, S\.y\);/);
  assert.match(source, /function finishRun\(t\) \{/);
  assert.match(source, /\.sob-runs\{display:flex;gap:6px;/);
  assert.match(source, /\.sob-mini\{cursor:pointer;font:inherit;font-size:9px;/);
  assert.match(source, /ctx\.arc\(cx \+ wx, cy \+ wy, wr, 0, Math\.PI \* 2\);/);
  assert.match(source, /dWall\.textContent = "wall " \+ distText\(Math\.max\(0, S\.wallDist\)\);/);
  assert.match(source, /finishRun: finishRun/);
});

test('food cluster and spawn shield are part of the panel contract', () => {
  assert.match(source, /clusterFeed: true,\n    clusterW: 10,\n    spawnShield: true,/);
  assert.match(source, /const rCluster = checkRow\("Food cluster", \(\) => CFG\.clusterFeed, \(v\) => \(CFG\.clusterFeed = v\)\);/);
  assert.match(source, /const rShield = checkRow\("Spawn shield", \(\) => CFG\.spawnShield, \(v\) => \(CFG\.spawnShield = v\)\);/);
  assert.match(source, /const dShield = node\("span", "", "spawn shield"\);/);
  assert.match(source, /function clusterDir\(\) \{/);
  assert.match(source, /function shieldDir\(t\) \{/);
  assert.match(source, /S\.cluster = CFG\.clusterFeed \? clusterDir\(\) : null;/);
  assert.match(source, /S\.shieldUntil = t \+ SHIELD_MS;/);
  assert.match(source, /clusterScore\(dir\) \* CFG\.clusterW \* aggro \+/);
  assert.match(source, /clusterDir: clusterDir, shieldDir: shieldDir \}/);
  assert.ok(!/gradient\(/.test(source), 'still no gradients');
});
