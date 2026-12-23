'use strict';

// Round 6.40: the session summary card gets a copy button. sessionClipText()
// turns the session summary into one plain ASCII line using the same fields
// as the card, and returns "" for an empty session so the button copies
// nothing and only flashes a notice.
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
const lib = build(['sessionSummary', 'sessionClipText']);
const sessionSummary = lib.sessionSummary;
const sessionClipText = lib.sessionClipText;

test('the userscript carries ' + VERSION + ' and wires the copy button', () => {
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.equal(VERSION, '6.52.0');
  assert.ok(source.includes('const sessCopy = node("button", "sob-mini sob-sesscopy", "copy");'));
  assert.ok(source.includes('sessCopy.addEventListener("click"'));
  assert.ok(source.includes('sessionClipText: sessionClipText'));
  assert.ok(source.includes('.sob-sesscopy{margin-left:8px'));
});

test('sessionClipText prints one plain ASCII line with the card fields', () => {
  const v = sessionSummary([{ len: 800, ms: 1000, peak: 1200 }], { runs: 3, bestRun: 800, sessionStart: 1000, killSession: 2, loops: 4 }, 181000);
  const line = sessionClipText(v);
  assert.equal(line, 'slither ' + VERSION + ' session | runs 3 | best 800 | time 3:00 | kills 2 | avg 800 | peak 1,200 | loops 4 | per run 1:00');
  assert.match(line, /^[\x20-\x7e]+$/, 'plain ASCII only so it pastes clean anywhere');
});

test('optional fields are left out when their value is zero', () => {
  const plain = sessionClipText({ runs: 2, best: 0, ms: 60000, kills: 0, avgLen: 0, peak: 0, loops: 0, perMs: 0 });
  assert.equal(plain, 'slither ' + VERSION + ' session | runs 2 | best - | time 1:00 | kills 0 | avg -');
  assert.ok(!plain.includes('peak'), 'no peak when zero');
  assert.ok(!plain.includes('loops'), 'no loops when zero');
  assert.ok(!plain.includes('per run'), 'no per-run when zero');
});

test('empty and junk sessions copy nothing', () => {
  assert.equal(sessionClipText(null), '');
  assert.equal(sessionClipText(undefined), '');
  assert.equal(sessionClipText(sessionSummary([], { runs: 0, sessionStart: 5000, killSession: 0 }, 5000)), '', 'zero time, runs and kills copies nothing');
  const timeOnly = sessionClipText(sessionSummary([], { runs: 0, sessionStart: 5000, killSession: 0 }, 9000));
  assert.equal(timeOnly, 'slither ' + VERSION + ' session | runs 0 | best - | time 0:04 | kills 0 | avg -', 'page time alone is still a real session');
  assert.equal(sessionClipText({ runs: 0, ms: 0, kills: 0, best: 0, avgLen: 0, peak: 5, loops: 2 }), '', 'counters alone never print a line');
  assert.equal(sessionClipText({ runs: 'x', ms: 'y', kills: null }), '');
});
