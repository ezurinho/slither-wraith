'use strict';

// Round 6.41: the session summary line also compares the newest saved run
// with the one before it: " · +120 vs prev" or " · -80 vs prev". runDeltaText()
// returns nothing for one run, equal values or junk, and the card carries the
// same text in data-delta.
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
  const c0 = source.indexOf('const commas = (n) =>');
  assert.ok(c0 >= 0, 'missing commas');
  const commas = source.slice(c0, source.indexOf('\n', c0));
  const k0 = source.indexOf('const clock = (ms) => {');
  assert.ok(k0 >= 0, 'missing clock');
  const clock = source.slice(k0, source.indexOf('\n  };', k0) + 5);
  const body = commas + '\n' + clock + '\nconst VERSION = "' + VERSION + '";\n' + names.map(grab).join('\n');
  return new Function(body + '\nreturn { ' + names.join(', ') + ' };')();
}
const lib = build(['sessionSummary', 'sessionSummaryLine', 'runDeltaText']);
const DOT = '\u00b7';

test('the userscript carries ' + VERSION + ' and wires the delta', () => {
  assert.equal(VERSION, '6.53.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('sessCard.setAttribute("data-delta", runDeltaText(sv.last, sv.prev));'));
  assert.ok(source.includes('runDeltaText: runDeltaText'));
  assert.ok(source.includes('+ runDeltaText(v.last, v.prev);'));
});

test('runDeltaText prints the change against the previous run', () => {
  assert.equal(lib.runDeltaText(1200, 1080), ' ' + DOT + ' +120 vs prev');
  assert.equal(lib.runDeltaText(1000, 1200), ' ' + DOT + ' -200 vs prev');
  assert.equal(lib.runDeltaText(1200.4, 1080.2), ' ' + DOT + ' +120 vs prev');
  assert.equal(lib.runDeltaText(2500, 500), ' ' + DOT + ' +2,000 vs prev');
});

test('runDeltaText stays silent without two comparable runs', () => {
  assert.equal(lib.runDeltaText(1000, 1000), '');
  assert.equal(lib.runDeltaText(1000, 0), '');
  assert.equal(lib.runDeltaText(0, 1000), '');
  assert.equal(lib.runDeltaText('x', 'y'), '');
  assert.equal(lib.runDeltaText(null, null), '');
  assert.equal(lib.runDeltaText(-5, 10), '');
});

test('sessionSummary reads the last two saved runs and the line ends with the delta', () => {
  // 6.42.0 fix: the stored log is newest first (finishRun unshifts), so the
  // newest run is the first entry: [{1000}, {800}] reads last 1000 vs prev 800.
  const two = lib.sessionSummary([{ len: 1000, ms: 2000 }, { len: 800, ms: 1000 }], { runs: 2, bestRun: 1000, sessionStart: 1000, killSession: 0 }, 61000);
  assert.equal(two.last, 1000);
  assert.equal(two.prev, 800);
  assert.ok(lib.sessionSummaryLine(two).endsWith(' ' + DOT + ' +200 vs prev'));
  const one = lib.sessionSummary([{ len: 800, ms: 1000 }], { runs: 1, bestRun: 800, sessionStart: 1000, killSession: 0 }, 61000);
  assert.equal(one.prev, 0);
  assert.ok(!lib.sessionSummaryLine(one).includes('vs prev'));
  const junk = lib.sessionSummary([{ len: 900 }, { len: 'x' }, { len: 800 }], { runs: 3, bestRun: 900 }, 61000);
  assert.equal(junk.last, 900);
  assert.equal(junk.prev, 800);
  const empty = lib.sessionSummary([], { runs: 0 }, 61000);
  assert.equal(lib.sessionSummaryLine(empty), 'session \u2014');
});
