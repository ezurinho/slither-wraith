'use strict';

// Round 6.37: session summary card gains the session peak length and the
// rejoin count. sessionSummary(log, s, now) also returns `peak` (the highest
// length reached this session: the open run's peakLen plus every saved run's
// peak/len) and `loops` (the rejoins in this page load). The line appends
// " peak 5,200" and " loops 3" only when they are above zero, so an empty or
// older session reads exactly as before.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').split('\r\n').join('\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').split('\r\n').join('\n');
const DOT = String.fromCharCode(0x00b7);
const DASH = String.fromCharCode(0x2014);

function grab(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'missing ' + name);
  const end = source.indexOf('\n  }\n', start);
  assert.ok(end > start, 'unterminated ' + name);
  return source.slice(start, end + 4);
}
function build(names) {
  const c0 = source.indexOf('const commas = (n) =>');
  assert.ok(c0 >= 0, 'missing commas');
  const commas = source.slice(c0, source.indexOf('\n', c0));
  const k0 = source.indexOf('const clock = (ms) => {');
  assert.ok(k0 >= 0, 'missing clock');
  const clock = source.slice(k0, source.indexOf('\n  };', k0) + 5);
  const body = commas + '\n' + clock + '\n' + names.map(grab).join('\n');
  return new Function(body + '\nreturn { ' + names.join(', ') + ' };')();
}
const sum = build(['sessionSummary', 'sessionSummaryLine', 'runDeltaText']);
const sessionSummary = sum.sessionSummary;
const sessionSummaryLine = sum.sessionSummaryLine;

test('the userscript carries 6.43.0 and wires the new summary fields', () => {
  assert.ok(source.includes('// @version      6.43.0'));
  assert.ok(source.includes('const VERSION = "6.43.0";'));
  assert.ok(meta.includes('// @version      6.43.0'));
  assert.ok(source.includes('sessCard.setAttribute("data-peak", String(sv.peak));'));
  assert.ok(source.includes('sessCard.setAttribute("data-loops", String(sv.loops));'));
  assert.ok(source.includes('sessionSummary: sessionSummary, sessionSummaryLine: sessionSummaryLine,'));
  assert.ok(source.includes('sessCard.title = "Session summary: runs, best run, time on this page, kills, mean length, session peak length, loop count, average time per run and the change against the previous run";'));
});

test('sessionSummary reads the session peak from the open run and the saved runs', () => {
  const none = sessionSummary([], { runs: 0, bestRun: 0, sessionStart: 0, killSession: 0 }, 5000);
  assert.equal(none.peak, 0);
  assert.equal(none.loops, 0);
  assert.equal(sessionSummaryLine(none), 'session ' + DASH);

  const fromRuns = sessionSummary(
    [{ len: 800, peak: 900, ms: 1000 }, { len: 1200, ms: 2000 }, { len: 1000, peak: 1400, ms: 3000 }],
    { runs: 3, bestRun: 1400, sessionStart: 1000, killSession: 2, peakLen: 600, loops: 0 },
    61000
  );
  assert.equal(fromRuns.peak, 1400, 'the highest saved peak wins over a lower open-run peak');
  assert.equal(fromRuns.loops, 0);

  const fromOpen = sessionSummary(
    [{ len: 1200, ms: 2000 }, { len: 800, ms: 1000 }],
    { runs: 2, bestRun: 1200, sessionStart: 1000, killSession: 0, peakLen: 5200, loops: 3 },
    61000
  );
  assert.equal(fromOpen.peak, 5200, 'the open run peak counts for the session');
  assert.equal(fromOpen.loops, 3);
  assert.equal(sessionSummaryLine(fromOpen), 'runs 2 ' + DOT + ' best 1,200 ' + DOT + ' time 1:00 ' + DOT + ' kills 0 ' + DOT + ' avg 1,000 ' + DOT + ' peak 5,200 ' + DOT + ' loops 3 ' + DOT + ' per run 0:30 ' + DOT + ' +400 vs prev');
});

test('the line appends peak and loops only when above zero', () => {
  const base = { runs: 3, best: 1200, ms: 60000, kills: 2, avgLen: 1000 };
  const plain = 'runs 3 ' + DOT + ' best 1,200 ' + DOT + ' time 1:00 ' + DOT + ' kills 2 ' + DOT + ' avg 1,000';
  assert.equal(sessionSummaryLine(base), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { peak: 0, loops: 0 })), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { peak: 8400 })), plain + ' ' + DOT + ' peak 8,400');
  assert.equal(sessionSummaryLine(Object.assign({}, base, { loops: 4 })), plain + ' ' + DOT + ' loops 4');
  assert.equal(sessionSummaryLine(Object.assign({}, base, { peak: 8400, loops: 4 })), plain + ' ' + DOT + ' peak 8,400 ' + DOT + ' loops 4');
  // Junk values never print NaN, negative numbers or fractions.
  assert.equal(sessionSummaryLine(Object.assign({}, base, { peak: -50, loops: -2 })), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { peak: 'x', loops: 'y' })), plain);
});

test('junk state input clamps peak and loops', () => {
  const junk = sessionSummary(null, { peakLen: -10, loops: -3.7 }, 0);
  assert.equal(junk.peak, 0);
  assert.equal(junk.loops, 0);
  const frac = sessionSummary([], { peakLen: 2500.6, loops: 2.4 }, 0);
  assert.equal(frac.peak, 2501);
  assert.equal(frac.loops, 2);
  const missing = sessionSummary([{ len: 0 }], {}, 0);
  assert.equal(missing.peak, 0);
  assert.equal(missing.loops, 0);
});
