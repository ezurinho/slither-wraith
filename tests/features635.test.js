'use strict';

// Round 6.35: full auto loop and the FPS pill with the sustained-low lag guard.
// Full auto starts the first game from the menu, rejoins after every death
// with a backoff when the Play Again button is missing, and stops on the daily
// budget, the size cap or the optional loop cap. The FPS pill shows the live
// frame rate and, when it stays under lagMinFps for lagHoldMs, arms the
// backoff that grows the think, perceive and steer intervals.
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
function build(names) {
  const body = names.map(grab).join('\n');
  const args = names.join(', ');
  return new Function(body + '\nreturn { ' + args + ' };')();
}
const loop = build(['loopState', 'loopLine']);
const loopState = loop.loopState;
const loopLine = loop.loopLine;
const fps = build(['fpsState', 'fpsLine']);
const fpsState = fps.fpsState;
const fpsLine = fps.fpsLine;
const backoff = build(['nextBackoff', 'inputInterval']);
const nextBackoff = backoff.nextBackoff;
const inputInterval = backoff.inputInterval;

test('the userscript carries 6.71.0 and exposes the full auto and fps helpers', () => {
  assert.match(source, /\/\/ @version\s+6.71.0/);
  assert.match(source, /const VERSION = "6.71.0";/);
  assert.match(source, /fpsState: fpsState, fpsLine: fpsLine, nextBackoff: nextBackoff, inputInterval: inputInterval/);
  assert.match(source, /const rFull = checkRow\("full auto", \(\) => CFG\.fullAuto, \(v\) => \(CFG\.fullAuto = v\)\);/);
  assert.match(source, /const runFps = node\("div", "sob-kpm sob-fpsrow"\);/);
  assert.match(source, /const runFpsVal = node\("b", "sob-fpsrow-val", "fps \\u2014 \\u00b7 waiting"\);/);
  assert.match(source, /body\.appendChild\(runFps\);/);
  assert.match(source, /fullAuto: true,/);
  assert.match(source, /fullAutoMaxLoops: 0,/);
  assert.match(source, /joinBackoffMs: 500,/);
  assert.match(source, /joinBackoffMaxMs: 15000,/);
  assert.match(source, /lagHoldMs: 3000,/);
  assert.match(source, /lagBackoffFactor: 2,/);
  // full auto shows in Simple too: the row is not advanced-only, the fps line is
  const simple = source.slice(source.indexOf('Simple mode keeps the essentials'), source.indexOf('panel.appendChild(head)'));
  const list = simple.slice(simple.indexOf('['), simple.indexOf(']'));
  assert.ok(!/\brFull\b/.test(list), 'the full auto row stays visible in simple mode');
  assert.ok(/\brunFps\b/.test(list), 'the fps line is advanced only');
});

test('loopState leads with fullauto when full auto is on', () => {
  const off = loopState({ loops: 0, enabled: false, full: true }, 1000);
  assert.equal(off.text, 'fullauto: off \u00b7 loop 0');
  assert.equal(off.code, 'off');
  const live = loopState({ loops: 3, enabled: true, live: true, full: true }, 5000);
  assert.equal(live.text, 'fullauto: playing \u00b7 loop 3');
  assert.equal(live.tone, 'ok');
  const join = loopState({ loops: 4, enabled: true, live: false, joinAt: 5000 + 1200, restartAt: 0, full: true }, 5000);
  assert.equal(join.code, 'join');
  assert.equal(join.text, 'fullauto: rejoin in 1.2 s \u00b7 loop 4');
  const restart = loopState({ loops: 1, enabled: true, live: false, joinAt: 0, restartAt: 5000 + 800, full: true }, 5000);
  assert.equal(restart.text, 'fullauto: rejoin in 0.8 s \u00b7 loop 1');
  const menu = loopState({ loops: 2, enabled: true, live: false, full: true }, 5000);
  assert.equal(menu.text, 'fullauto: menu \u00b7 loop 2');
  const budget = loopState({ loops: 5, enabled: true, live: true, halted: true, code: 'DONE', full: true }, 1000);
  assert.equal(budget.text, 'fullauto: stopped: daily budget \u00b7 loop 5');
  assert.equal(budget.tone, 'bad');
  assert.equal(loopState({ loops: 2, enabled: true, halted: true, code: 'CAP', full: true }, 0).text, 'fullauto: stopped: size cap \u00b7 loop 2');
  assert.equal(loopState({ loops: 9, enabled: true, halted: true, code: 'LOOPS', full: true }, 0).text, 'fullauto: stopped: loop cap \u00b7 loop 9');
  assert.equal(loopState({ loops: 2, enabled: true, halted: true, code: 'X', full: true }, 0).text, 'fullauto: stopped: halted \u00b7 loop 2');
});

test('the classic loop line stays the same when full auto is off', () => {
  assert.equal(loopState({ loops: 3, enabled: true, live: true, full: false }, 0).text, 'loop 3 \u00b7 live');
  assert.equal(loopState({ loops: 4, enabled: true, live: false, joinAt: 1200, full: false }, 0).text, 'loop 4 \u00b7 menu \u00b7 rejoin in 1.2 s');
  assert.equal(loopState({ loops: 5, enabled: true, halted: true, code: 'LOOPS' }, 0).text, 'loop 5 \u00b7 stopped: loop cap');
  assert.equal(loopLine({ loops: 7, enabled: true, live: true, full: true }, 0), 'fullauto: playing \u00b7 loop 7');
});

test('nextBackoff doubles the wait on every miss up to the cap', () => {
  assert.equal(nextBackoff(0, 500, 15000), 500);
  assert.equal(nextBackoff(500, 500, 15000), 1000);
  assert.equal(nextBackoff(1000, 500, 15000), 2000);
  assert.equal(nextBackoff(2000, 500, 15000), 4000);
  assert.equal(nextBackoff(4000, 500, 15000), 8000);
  assert.equal(nextBackoff(8000, 500, 15000), 15000);
  assert.equal(nextBackoff(15000, 500, 15000), 15000);
  // bad inputs fall back to the base and never go below it
  assert.equal(nextBackoff(NaN, 500, 15000), 500);
  assert.equal(nextBackoff(-3, 500, 15000), 500);
  assert.equal(nextBackoff(1000, 500, 300), 500);
  assert.equal(nextBackoff(1000, 0, 0), 2000);
});

test('fpsState names the live rate, a short low stretch and the sustained lag backoff', () => {
  assert.equal(fpsState({ fps: 60, guarding: false }, 0).text, 'fps 60 \u00b7 guard off');
  assert.equal(fpsState({ fps: 0, guarding: false }, 0).text, 'fps \u2014 \u00b7 guard off');
  assert.equal(fpsState({ fps: 0, guarding: true }, 0).text, 'fps \u2014 \u00b7 waiting');
  assert.equal(fpsState({ fps: 0, guarding: true }, 0).code, 'wait');
  const ok = fpsState({ fps: 60, guarding: true, lagMinFps: 24, lowSince: 0, holdMs: 3000, factor: 2 }, 5000);
  assert.equal(ok.text, 'fps 60 \u00b7 ok');
  assert.equal(ok.tone, 'ok');
  assert.equal(ok.backoff, false);
  const low = fpsState({ fps: 18, guarding: true, lagMinFps: 24, lowSince: 5000, holdMs: 3000, factor: 2 }, 6200);
  assert.equal(low.code, 'low');
  assert.equal(low.text, 'fps 18 \u00b7 low 1.2 s');
  assert.equal(low.tone, 'warn');
  assert.equal(low.backoff, false);
  const lag = fpsState({ fps: 14, guarding: true, lagMinFps: 24, lowSince: 5000, holdMs: 3000, factor: 2 }, 9000);
  assert.equal(lag.code, 'lag');
  assert.equal(lag.text, 'fps 14 \u00b7 lag 4.0 s \u00b7 backoff x2');
  assert.equal(lag.tone, 'bad');
  assert.equal(lag.backoff, true);
  assert.equal(fpsLine({ fps: 60, guarding: true, lagMinFps: 24 }, 0), 'fps 60 \u00b7 ok');
  // a low stretch without a start stamp reads 0.0 s and never arms the backoff
  const noStamp = fpsState({ fps: 10, guarding: true, lagMinFps: 24, lowSince: 0, holdMs: 3000, factor: 2 }, 9000);
  assert.equal(noStamp.code, 'low');
  assert.equal(noStamp.text, 'fps 10 \u00b7 low 0.0 s');
});

test('inputInterval grows the think, perceive and steer wait while the backoff is armed', () => {
  assert.equal(inputInterval(20, false, 2), 50);
  assert.equal(inputInterval(20, true, 2), 100);
  assert.equal(inputInterval(15, true, 3), 200);
  assert.equal(inputInterval(0, false, 2), 1000);
  assert.equal(inputInterval(60, true, 1), 1000 / 60);
  const frame = source.slice(source.indexOf('function frame()'), source.indexOf('function wobble()'));
  assert.match(frame, /S\.nextPerceive = t \+ inputInterval\(phz, S\.lagBackoff, CFG\.lagBackoffFactor\);/);
  assert.match(frame, /S\.nextThink = t \+ inputInterval\(CFG\.thinkHz, S\.lagBackoff, CFG\.lagBackoffFactor\);/);
  assert.match(frame, /S\.nextSteer = t \+ inputInterval\(CFG\.steerHz, S\.lagBackoff, CFG\.lagBackoffFactor\);/);
  assert.match(frame, /S\.lowFpsMs = Math\.max\(0, t - S\.lowFpsSince\);/);
  assert.match(frame, /if \(S\.lowFpsMs >= CFG\.lagHoldMs && !S\.lagBackoff\) \{/);
  assert.match(frame, /S\.lagBackoff = true;/);
  assert.match(frame, /log\("lag guard: " \+ S\.fps \+ " fps for " \+ \(S\.lowFpsMs \/ 1000\)\.toFixed\(1\) \+ " s, input rate backed off x" \+ CFG\.lagBackoffFactor\);/);
  assert.match(frame, /S\.lagBackoff = false;/);
});

test('full auto starts from the menu, backs off on a missing button and stops on the loop cap', () => {
  const join = grab('autoJoinTick');
  assert.match(join, /if \(!S\.wasLive && !CFG\.fullAuto\) \{\n      S\.joinAt = 0;\n      return false;\n    \}/);
  assert.match(join, /if \(CFG\.fullAuto && loopCapHit\(\)\) \{\n      haltForLoops\(\);/);
  assert.match(join, /S\.joinAt = holdBackoff\(t\);/);
  assert.match(join, /S\.backoffMs = 0;\n    S\.joinMiss = 0;\n    S\.wasLive = false;/);
  const restart = grab('autoRestartTick');
  assert.match(restart, /if \(\(CFG\.autoRestart === false && !CFG\.fullAuto\) \|\| S\.halted\) \{/);
  assert.match(restart, /S\.restartAt = holdBackoff\(t\);/);
  assert.match(restart, /S\.backoffMs = 0;\n    S\.joinMiss = 0;\n    if \(typeof log === "function"\) log\("auto restart: pressed play again"\);/);
  const cap = grab('loopCapHit');
  assert.match(cap, /return loopCapReached\(S\.loops, CFG\.fullAutoMaxLoops\);/);
  const halt = grab('haltForLoops');
  assert.match(halt, /S\.halted = true;\n    S\.state = "LOOPS";/);
  assert.match(halt, /S\.joinAt = 0;\n    S\.restartAt = 0;\n    S\.backoffMs = 0;/);
  const hold = grab('holdBackoff');
  assert.match(hold, /S\.backoffMs = nextBackoff\(S\.backoffMs, CFG\.joinBackoffMs, CFG\.joinBackoffMaxMs\);/);
  assert.match(hold, /S\.joinMiss = \(S\.joinMiss \|\| 0\) \+ 1;/);
  assert.match(hold, /return t \+ S\.backoffMs;/);
});

test('the paint pass writes the fps pill and the full auto flags on the loop line', () => {
  const paint = source.slice(source.indexOf('function paint()'), source.indexOf('function paint()') + 60000);
  assert.match(paint, /runLoop\.setAttribute\("data-full", CFG\.fullAuto \? "1" : "0"\);/);
  assert.match(paint, /runLoop\.setAttribute\("data-backoff", String\(Math\.round\(Number\(S\.backoffMs\) \|\| 0\)\)\);/);
  assert.match(paint, /const fpsUi = fpsState\(\{ fps: S\.fps, guarding: CFG\.lagGuard, lagMinFps: CFG\.lagMinFps, lowSince: S\.lowFpsSince, holdMs: CFG\.lagHoldMs, factor: CFG\.lagBackoffFactor \}, now\(\)\);/);
  assert.match(paint, /runFpsVal\.textContent = fpsUi\.text;/);
  assert.match(paint, /runFps\.className = "sob-kpm sob-fpsrow " \+ fpsUi\.tone;/);
  assert.match(paint, /runFps\.setAttribute\("data-code", fpsUi\.code\);/);
  assert.match(paint, /runFps\.setAttribute\("data-fps", String\(fpsUi\.fps\)\);/);
  assert.match(paint, /runFps\.setAttribute\("data-backoff", fpsUi\.backoff \? "1" : "0"\);/);
  assert.match(source, /\.sob-fpsrow.ok b\{color:var\(--on,var\(--acc-2\)\)\}/);
  assert.match(source, /\.sob-fpsrow.warn b\{color:var\(--warn,#e0a54a\)\}/);
  assert.match(source, /\.sob-fpsrow.bad b\{color:var\(--bad,#e06a5a\)\}/);
});
