'use strict';

// Round 6.39: the session summary card gains the average time per run.
// sessionSummary() returns `perMs` (page time divided by the runs, rounded to
// the millisecond; zero when there is no run or no time yet) and
// sessionSummaryLine() appends " per run m:ss" only when perMs is above zero,
// so an empty session or an object without the field reads exactly as before.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').split('\r\n').join('\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').split('\r\n').join('\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const DOT = String.fromCharCode(0x00b7);
const DASH = String.fromCharCode(0x2014);
const VERSION = pkg.version;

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

test('the userscript carries ' + VERSION + ' and wires the per-run field', () => {
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('sessCard.setAttribute("data-per-run", String(sv.perMs));'));
  assert.ok(source.includes('average time per run'));
});

test('sessionSummary divides the page time by the runs', () => {
  const none = sessionSummary([], { runs: 0, sessionStart: 1000 }, 61000);
  assert.equal(none.perMs, 0, 'no runs means no average');
  const noTime = sessionSummary([], { runs: 4, sessionStart: 0 }, 61000);
  assert.equal(noTime.perMs, 0, 'no page time means no average');
  const three = sessionSummary([{ len: 800, ms: 1000 }], { runs: 3, bestRun: 800, sessionStart: 1000, killSession: 1 }, 181000);
  assert.equal(three.perMs, 60000, 'three minutes over three runs is one minute each');
  assert.equal(sessionSummaryLine(three),
    'runs 3 ' + DOT + ' best 800 ' + DOT + ' time 3:00 ' + DOT + ' kills 1 ' + DOT + ' avg 800 ' + DOT + ' peak 800 ' + DOT + ' per run 1:00');
  const short = sessionSummary([], { runs: 2, sessionStart: 1000 }, 10000);
  assert.equal(short.perMs, 4500);
  assert.ok(sessionSummaryLine(short).endsWith('per run 0:04'), 'rounds to the nearest millisecond and clocks as m:ss');
});

test('the line appends per run only when the value is above zero', () => {
  const base = { runs: 3, best: 1200, ms: 60000, kills: 2, avgLen: 1000 };
  const plain = 'runs 3 ' + DOT + ' best 1,200 ' + DOT + ' time 1:00 ' + DOT + ' kills 2 ' + DOT + ' avg 1,000';
  assert.equal(sessionSummaryLine(base), plain, 'an object without perMs stays silent');
  assert.equal(sessionSummaryLine(Object.assign({}, base, { perMs: 0 })), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { perMs: -500 })), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { perMs: 'x' })), plain);
  assert.equal(sessionSummaryLine(Object.assign({}, base, { perMs: 20000 })), plain + ' ' + DOT + ' per run 0:20');
});

test('empty and junk sessions never print a per-run value', () => {
  const empty = sessionSummary([], { runs: 0, bestRun: 0, sessionStart: 0, killSession: 0 }, 5000);
  assert.equal(sessionSummaryLine(empty), 'session ' + DASH);
  const junk = sessionSummary(null, { runs: -2, sessionStart: -50 }, 5000);
  assert.equal(junk.perMs, 0);
  assert.ok(!sessionSummaryLine(junk).includes('per run'), 'a negative run count never prints a per-run value');
  const noStart = sessionSummary(null, { runs: 2 }, NaN);
  assert.equal(noStart.perMs, 0);
  assert.ok(!sessionSummaryLine(noStart).includes('per run'), 'junk time never prints a per-run value');
});
