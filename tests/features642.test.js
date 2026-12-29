'use strict';

// Round 6.42:
// - Tilt guard: full auto stops after CFG.tiltMax short runs in a row (wall or
//   enemy deaths below the length floor). tiltShort / tiltStep / tiltLine are
//   pure; loopState names the stop reason "tilt guard".
// - Bug fix: a stopped autopilot (main stop / F10) no longer auto joins or
//   restarts games: autoJoinTick and autoRestartTick return early when
//   CFG.enabled is false.
// - Bug fix: syncPanel now refreshes the full auto, auto join, auto restart,
//   minimap, spawn shield and tilt guard checkboxes, so reset defaults and
//   config import no longer leave a stale tick in the panel.
// - Bug fix: sessionSummary reports the newest two saved runs (the log is
//   newest first) instead of the two oldest.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').split('\r\n').join('\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').split('\r\n').join('\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;

function grab(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'missing ' + name);
  const end = source.indexOf('\n  }\n', start);
  assert.ok(end > start, 'unterminated ' + name);
  return source.slice(start, end + 4);
}
function build(names) {
  const body = names.map(grab).join('\n');
  return new Function(body + '\nreturn { ' + names.join(', ') + ' };')();
}

const lib = build(['tiltShort', 'tiltStep', 'tiltLabel', 'tiltLine', 'loopState']);
const DOT = '\u00b7';

test('the userscript carries ' + VERSION + ' and wires the tilt guard', () => {
  assert.equal(VERSION, '6.74.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('tiltGuard: true,'));
  assert.ok(source.includes('tiltMax: 4,'));
  assert.ok(source.includes('tiltMinLen: 1000,'));
  assert.ok(source.includes('tiltStreak: 0,'));
  assert.ok(source.includes('const rTilt = checkRow("tilt guard", () => CFG.tiltGuard !== false, (v) => (CFG.tiltGuard = v));'));
  assert.ok(source.includes('const sTiltMax = slider("tilt limit", 2, 12, 1, () => CFG.tiltMax, (v) => (CFG.tiltMax = Math.round(v)), (v) => tiltLabel(v));'));
  assert.ok(source.includes('body.appendChild(rTilt);\n  body.appendChild(sTiltMax);'));
  assert.ok(source.includes('tiltShort: tiltShort, tiltStep: tiltStep, tiltLabel: tiltLabel, tiltLine: tiltLine, haltForTilt: haltForTilt,'));
  assert.ok(source.includes('const tilt = tiltStep(S.tiltStreak, len, why, CFG.tiltGuard, CFG.tiltMax, CFG.tiltMinLen);\n    S.tiltStreak = tilt.streak;\n    if (tilt.halted) haltForTilt();'));
  assert.ok(source.includes('if (typeof log === "function") log("tilt guard: " + S.tiltStreak + " short runs in a row, autopilot stopped");'));
  // The tilt guard is a full auto safety like the loop cap: visible in Simple.
  const start = source.indexOf('data-adv and hidden by CSS while the panel is in simple mode.');
  const end = source.indexOf('panel.appendChild(head);');
  const list = source.slice(start, end);
  assert.ok(!/\brTilt\b/.test(list), 'the tilt guard row is not hidden in simple mode');
  assert.ok(!/\bsTiltMax\b/.test(list), 'the tilt limit slider is not hidden in simple mode');
});

test('tiltShort counts only wall and enemy deaths under the floor', () => {
  assert.equal(lib.tiltShort(999, 'enemy', 1000), true);
  assert.equal(lib.tiltShort(0, 'wall', 1000), true);
  assert.equal(lib.tiltShort(1000, 'wall', 1000), false);
  assert.equal(lib.tiltShort(2500, 'enemy', 1000), false);
  assert.equal(lib.tiltShort(100, 'menu', 1000), false, 'leaving to the menu is not a loss');
  assert.equal(lib.tiltShort(100, 'junk', 1000), false);
  assert.equal(lib.tiltShort('x', 'enemy', 1000), true, 'junk length counts as zero, still short');
});

test('tiltStep builds the streak, resets it and halts at the limit', () => {
  assert.deepEqual(lib.tiltStep(0, 400, 'enemy', true, 4, 1000), { streak: 1, halted: false });
  assert.deepEqual(lib.tiltStep(3, 900, 'wall', true, 4, 1000), { streak: 4, halted: true });
  assert.deepEqual(lib.tiltStep(2, 1500, 'enemy', true, 4, 1000), { streak: 0, halted: false }, 'a run at or above the floor resets');
  assert.deepEqual(lib.tiltStep(2, 100, 'menu', true, 4, 1000), { streak: 0, halted: false }, 'menu resets');
  assert.deepEqual(lib.tiltStep(3, 100, 'wall', false, 4, 1000), { streak: 0, halted: false }, 'guard off never halts');
  assert.deepEqual(lib.tiltStep('x', 100, 'wall', true, 2, 1000), { streak: 1, halted: false }, 'junk streak starts from zero');
  assert.deepEqual(lib.tiltStep(1, 100, 'wall', true, 2, 1000), { streak: 2, halted: true });
});

test('tiltLabel and tiltLine word the card without inventing numbers', () => {
  assert.equal(lib.tiltLabel(1), '1 short run');
  assert.equal(lib.tiltLabel(4), '4 short runs');
  assert.equal(lib.tiltLabel('x'), '0 short runs');
  assert.equal(lib.tiltLine(0, 4), 'tilt \u2014');
  assert.equal(lib.tiltLine(2, 4), 'tilt 2/4 short runs');
  assert.equal(lib.tiltLine(4, 4), 'tilt 4/4 short runs');
  assert.equal(lib.tiltLine('x', 4), 'tilt \u2014');
  assert.equal(lib.tiltLine(2, 0), 'tilt \u2014');
});

test('loopState names the tilt guard as the stop reason', () => {
  assert.equal(lib.loopState({ loops: 3, enabled: true, full: true, halted: true, code: 'TILT' }, 0).text, 'fullauto: stopped: tilt guard ' + DOT + ' loop 3');
  assert.equal(lib.loopState({ loops: 3, enabled: true, full: false, halted: true, code: 'TILT' }, 0).text, 'loop 3 ' + DOT + ' stopped: tilt guard');
  assert.equal(lib.loopState({ loops: 3, enabled: true, full: true, halted: true, code: 'TILT' }, 0).code, 'halted');
  assert.equal(lib.loopState({ loops: 3, enabled: true, full: true, halted: true, code: 'X' }, 0).text, 'fullauto: stopped: halted ' + DOT + ' loop 3');
});

test('haltForTilt stops the loop and logs the streak', () => {
  const S = { halted: false, state: 'LIVE', kind: 'ok', joinAt: 5000, restartAt: 6000, backoffMs: 500, tiltStreak: 4 };
  const logs = [];
  const halt = new Function('S', 'log', grab('haltForTilt') + '\nreturn haltForTilt;')(S, (m) => logs.push(m));
  halt();
  assert.equal(S.halted, true);
  assert.equal(S.state, 'TILT');
  assert.equal(S.joinAt, 0);
  assert.equal(S.restartAt, 0);
  assert.equal(S.backoffMs, 0);
  assert.deepEqual(logs, ['tilt guard: 4 short runs in a row, autopilot stopped']);
});

test('a stopped autopilot no longer auto joins or presses Play Again', () => {
  const joinSrc = grab('autoJoinTick');
  const restartSrc = grab('autoRestartTick');
  assert.match(joinSrc, /if \(!CFG\.enabled\) \{\n      S\.joinAt = 0;\n      return false;\n    \}/);
  assert.match(restartSrc, /if \(!CFG\.enabled\) \{\n      S\.restartAt = 0;\n      return false;\n    \}/);
  const mk = (name, src) => new Function(
    'S', 'CFG', 'window', 'log', 'playButton', 'haltForLoops', 'loopCapHit', 'holdBackoff', 'rand', 'MouseEvent', 'menuOpen',
    src + '\nreturn ' + name + ';'
  );
  const mkArgs = () => ([
    { loops: 0, joinAt: 0, restartAt: 0, halted: false, wasLive: true, backoffMs: 0, joinTries: 0, joinMiss: 0 },
    { enabled: false, autoJoin: true, autoRestart: true, fullAuto: true, joinMinMs: 1400, joinMaxMs: 3800, joinBackoffMs: 500, joinBackoffMaxMs: 15000, fullAutoMaxLoops: 0 },
    { playing: false },
    () => {},
    () => null,
    () => {},
    () => false,
    (t) => t + 500,
    (a, b) => (a + b) / 2,
    function MouseEvent() {},
    () => null
  ]);
  const args = mkArgs();
  const join = mk('autoJoinTick', joinSrc)(...args);
  assert.equal(join(1000), false, 'no auto join while stopped');
  assert.equal(args[0].joinAt, 0);
  const args2 = mkArgs();
  const restart = mk('autoRestartTick', restartSrc)(...args2);
  assert.equal(restart(1000), false, 'no auto restart while stopped');
  assert.equal(args2[0].restartAt, 0);

  const on = mkArgs();
  on[1].enabled = true;
  const joinOn = mk('autoJoinTick', joinSrc)(...on);
  assert.equal(joinOn(1000), false, 'first tick only arms the timer');
  assert.ok(on[0].joinAt > 1000, 'a running autopilot still arms auto join');
  const on2 = mkArgs();
  on2[1].enabled = true;
  const restartOn = mk('autoRestartTick', restartSrc)(...on2);
  assert.equal(restartOn(1000), true, 'a running autopilot still arms auto restart');
  assert.ok(on2[0].restartAt > 1000);
});

test('syncPanel refreshes every full auto, minimap, shield and tilt checkbox', () => {
  const sync = source.slice(source.indexOf('function syncPanel()'), source.indexOf('function applyVisibility()'));
  for (const line of [
    'rFull._box.checked = CFG.fullAuto !== false;',
    'rJoin._box.checked = !!CFG.autoJoin;',
    'rRestart._box.checked = CFG.autoRestart !== false;',
    'rMinimap._box.checked = CFG.minimap !== false;',
    'rShield._box.checked = CFG.spawnShield !== false;',
    'rTilt._box.checked = CFG.tiltGuard !== false;',
    'sTiltMax._input.value = String(sTiltMax._get());',
    'sTiltMax._val.textContent = sTiltMax._fmt(sTiltMax._get());'
  ]) {
    assert.ok(sync.includes(line), 'syncPanel misses: ' + line);
  }
  // reset defaults and config import both call syncPanel, so they pick this up.
  assert.ok(source.includes('Object.assign(CFG, DEFAULTS, { human: Object.assign({}, HUMAN_DEFAULTS) });\n    pickOpen = false;\n    saveCfg();\n    syncPanel();'));
  assert.ok(source.includes('if (importCfg(cfgIo.value)) {\n      pickOpen = false;\n      syncPanel();'));
});

test('sessionSummary reads the newest two saved runs from the newest-first log', () => {
  const c0 = source.indexOf('const commas = (n) =>');
  const commas = source.slice(c0, source.indexOf('\n', c0));
  const k0 = source.indexOf('const clock = (ms) => {');
  const clock = source.slice(k0, source.indexOf('\n  };', k0) + 5);
  const body = commas + '\n' + clock + '\nconst VERSION = "' + VERSION + '";\n'
    + ['sessionSummary', 'sessionSummaryLine', 'runDeltaText'].map(grab).join('\n');
  const s = new Function(body + '\nreturn { sessionSummary, sessionSummaryLine };')();
  const log = [{ len: 1500, ms: 5000 }, { len: 900, ms: 3000 }, { len: 400, ms: 1000 }];
  const sv = s.sessionSummary(log, { runs: 3, bestRun: 1500, sessionStart: 1000, killSession: 1 }, 61000);
  assert.equal(sv.last, 1500, 'newest run is index 0');
  assert.equal(sv.prev, 900, 'previous run is index 1');
  assert.ok(s.sessionSummaryLine(sv).endsWith(' ' + DOT + ' +600 vs prev'));
  const junk = s.sessionSummary([{ len: 'x' }, { len: 900 }, { len: 800 }], { runs: 3 }, 61000);
  assert.equal(junk.last, 900);
  assert.equal(junk.prev, 800);
  // finishRun stores with unshift, so index 0 really is the newest.
  assert.ok(source.includes('S.runsLog.unshift({ len: len, peak: len, ms: ms, cause: why, at: Date.now(), kills: Math.max(0, Math.round(Number(S.kills) || 0)) });'));
  assert.ok(source.includes('if (!gotLast) { last = Math.round(Number(r.len)); gotLast = true; }\n        else if (!gotPrev) { prev = Math.round(Number(r.len)); gotPrev = true; }'));
});
