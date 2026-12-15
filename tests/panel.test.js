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

test('dark is the default and only the toggle writes light', () => {
  assert.match(source, /theme: "dark",\s*\n\s*stats: true,\s*\n\s*assist: false,/);
  assert.match(source, /c\.theme = c\.theme === "light" \? "light" : "dark";/);
  assert.match(source, /const pTheme = node\("button", "sob-theme", "light"\);/);
  assert.match(source, /\[hud, panel, chip, stats\]\.forEach\(function \(el\) \{\s*\n\s*el\.dataset\.theme = theme;/);
  assert.match(source, /pTheme\.addEventListener\("click", function \(\) \{\s*\n\s*CFG\.theme = CFG\.theme === "light" \? "dark" : "light";/);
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
  assert.match(source, /stats\.style\.display = show && CFG\.stats \? "flex" : "none";/);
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
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}\}/);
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

test('the update badge adds a short note from the release body', () => {
  assert.match(source, /function shortNote\(body\)/);
  assert.match(source, /const note = shortNote\(rel\.body\);/);
  assert.match(source, /id="sob-upd-note"/);
  assert.match(source, /box\.className = "sob-note on";/);
  assert.match(source, /return line\.length > 96 \? line\.slice\(0, 93\)\.trimEnd\(\) \+ "\.\.\." : line;/);
});

test('motion is short, on transform and opacity only, and stops with reduced motion', () => {
  assert.match(source, /@keyframes sob-in\{from\{opacity:0;transform:translateY\(-4px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /animation:sob-in 180ms ease-out/);
  assert.match(source, /transition:transform 140ms ease,opacity 140ms ease/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}\}/);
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
