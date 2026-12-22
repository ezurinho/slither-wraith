'use strict';

// Round 6.34: endless loop line in the session card. Shows the rejoin count
// and what the loop is doing now (off, live, menu, rejoin countdown, stopped
// with the reason). Also: auto join and auto restart count their clicks, and
// the update check re-runs every 10 minutes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

function grab(name) {
  const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  assert.ok(m, 'missing ' + name);
  return m[0];
}
function grabTick(name) {
  const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  assert.ok(m, 'missing ' + name);
  return m[0];
}
const build = new Function(grab('loopState') + '\n' + grab('loopLine') + '\nreturn { loopState: loopState, loopLine: loopLine };')();
const loopState = build.loopState;

test('the userscript carries 6.46.0 and exposes the loop helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.46\.0/);
  assert.match(source, /const VERSION = "6\.46\.0";/);
  assert.match(source, /loopState: loopState, loopLine: loopLine/);
  assert.match(source, /const runLoop = node\("div", "sob-kpm sob-loop"\)/);
  assert.match(source, /const runLoopVal = node\("b", "sob-loop-val", "loop 0 \\u00b7 off"\)/);
  assert.match(source, /body\.appendChild\(runLoop\);/);
  assert.match(source, /setInterval\(function \(\) \{ checkUpdate\(false\); \}, 10 \* 60 \* 1000\);/);
});

test('loopState reports off, live, menu and rejoin countdown with the rejoin count', () => {
  assert.equal(loopState({ loops: 0, enabled: false }, 1000).text, 'loop 0 \u00b7 off');
  assert.equal(loopState({ loops: 0, enabled: false }, 1000).code, 'off');
  const live = loopState({ loops: 3, enabled: true, live: true }, 5000);
  assert.equal(live.text, 'loop 3 \u00b7 live');
  assert.equal(live.tone, 'ok');
  const menu = loopState({ loops: 3, enabled: true, live: false }, 5000);
  assert.equal(menu.text, 'loop 3 \u00b7 menu');
  assert.equal(menu.code, 'menu');
  const join = loopState({ loops: 4, enabled: true, live: false, joinAt: 5000 + 1200, restartAt: 0 }, 5000);
  assert.equal(join.code, 'join');
  assert.equal(join.text, 'loop 4 \u00b7 menu \u00b7 rejoin in 1.2 s');
  const restart = loopState({ loops: 1, enabled: true, live: false, joinAt: 0, restartAt: 5000 + 800 }, 5000);
  assert.equal(restart.text, 'loop 1 \u00b7 menu \u00b7 rejoin in 0.8 s');
  // the later of the two timers wins
  const both = loopState({ loops: 2, enabled: true, live: false, joinAt: 5000 + 3000, restartAt: 5000 + 900 }, 5000);
  assert.equal(both.text, 'loop 2 \u00b7 menu \u00b7 rejoin in 3.0 s');
});

test('loopState names the stop reason when the loop halted', () => {
  const budget = loopState({ loops: 5, enabled: true, live: true, halted: true, code: 'DONE' }, 1000);
  assert.equal(budget.text, 'loop 5 \u00b7 stopped: daily budget');
  assert.equal(budget.tone, 'bad');
  assert.equal(loopState({ loops: 2, enabled: true, halted: true, code: 'CAP' }, 1000).text, 'loop 2 \u00b7 stopped: size cap');
  assert.equal(loopState({ loops: 2, enabled: true, halted: true, code: 'X' }, 1000).text, 'loop 2 \u00b7 stopped: halted');
  assert.equal(loopState(null, 0).code, 'off');
  assert.equal(loopState({ loops: -4, enabled: true, live: true }, 0).count, 0);
});

test('the loop helpers handle a finished round trip through loopLine', () => {
  assert.equal(build.loopLine({ loops: 7, enabled: true, live: true }, 0), 'loop 7 \u00b7 live');
});

test('auto restart and auto join count each click in S.loops', () => {
  const restart = grab('autoRestartTick');
  const join = grab('autoJoinTick');
  assert.match(restart, /S\.restartAt = 0;\n    S\.loops = \(S\.loops \|\| 0\) \+ 1;\n    try \{ b\.click\(\); \}/);
  assert.match(join, /S\.joinTries \+= 1;\n    S\.loops = \(S\.loops \|\| 0\) \+ 1;\n    S\.joinAt = 0;/);
});

test('the paint pass writes the loop line with tone class and data attributes', () => {
  const paint = source.slice(source.indexOf('function paint()'), source.indexOf('function paint()') + 60000);
  assert.match(paint, /const lp = loopState\(\{ loops: S\.loops, enabled: CFG\.enabled, live: window\.playing !== false, halted: S\.halted, code: S\.state, joinAt: S\.joinAt, restartAt: S\.restartAt, full: CFG\.fullAuto, maxLoops: CFG\.fullAutoMaxLoops, backoffMs: S\.backoffMs, hidden: hiddenNow \}, now\(\)\);/);
  assert.match(paint, /runLoopVal\.textContent = lp\.text;/);
  assert.match(paint, /runLoop\.className = "sob-kpm sob-loop " \+ lp\.tone;/);
  assert.match(paint, /runLoop\.setAttribute\("data-code", lp\.code\);/);
  assert.match(paint, /runLoop\.setAttribute\("data-loops", String\(lp\.count\)\);/);
});
