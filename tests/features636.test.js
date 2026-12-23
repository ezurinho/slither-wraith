'use strict';

// Round 6.36: loop cap slider. The optional full auto loop cap (0 = no cap) now
// has a slider under the full auto row, visible in Simple and Advanced. The
// slider writes CFG.fullAutoMaxLoops, the readout says "no cap" / "1 loop" /
// "N loops", and the loop stop test is the pure helper loopCapReached.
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
const cap = build(['loopCapReached', 'loopCapLabel']);
const loopCapReached = cap.loopCapReached;
const loopCapLabel = cap.loopCapLabel;

test('the userscript carries 6.52.0 and exposes the loop cap helpers', () => {
  assert.match(source, /\/\/ @version\s+6.52.0/);
  assert.match(source, /const VERSION = "6.52.0";/);
  assert.match(source, /dbg: \{ loopCapLabel: loopCapLabel, loopCapReached: loopCapReached, loopState: loopState,/);
  assert.match(source, /const sLoopCap = slider\("loop cap", 0, 50, 1, \(\) => CFG\.fullAutoMaxLoops, \(v\) => \(CFG\.fullAutoMaxLoops = Math\.round\(v\)\), \(v\) => loopCapLabel\(v\)\);/);
  assert.match(source, /body\.appendChild\(rFull\);\n  body\.appendChild\(sLoopCap\);\n  body\.appendChild\(rJoin\);/);
  assert.match(source, /\[sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sLoopCap, sZoom\]\.forEach/);
  assert.match(source, /function loopCapHit\(\) \{\n    return loopCapReached\(S\.loops, CFG\.fullAutoMaxLoops\);/);
});

test('the loop cap slider stays visible in simple mode', () => {
  const start = source.indexOf('data-adv and hidden by CSS while the panel is in simple mode.');
  const end = source.indexOf('panel.appendChild(head);');
  assert.ok(start > 0 && end > start, 'the simple-mode hide list is present');
  const list = source.slice(start, end);
  assert.ok(!/\bsLoopCap\b/.test(list), 'the loop cap slider is not hidden in simple mode');
  assert.ok(/\brFull\b/.test(list) === false, 'the full auto row is not hidden in simple mode');
});

test('loopCapReached stops only with a positive cap that was reached', () => {
  assert.equal(loopCapReached(0, 0), false);
  assert.equal(loopCapReached(99, 0), false, 'zero is no cap');
  assert.equal(loopCapReached(2, 3), false);
  assert.equal(loopCapReached(3, 3), true);
  assert.equal(loopCapReached(4, 3), true);
  assert.equal(loopCapReached(1, 1), true);
  assert.equal(loopCapReached('3', '3'), true, 'string numbers from the config box count');
  assert.equal(loopCapReached(-5, 2), false);
  assert.equal(loopCapReached(5, -2), false, 'a negative cap is no cap');
  assert.equal(loopCapReached(undefined, 2), false);
  assert.equal(loopCapReached(2.6, 3), true, 'a fractional loop count rounds');
});

test('loopCapLabel reads no cap, 1 loop and N loops', () => {
  assert.equal(loopCapLabel(0), 'no cap');
  assert.equal(loopCapLabel('0'), 'no cap');
  assert.equal(loopCapLabel(-3), 'no cap');
  assert.equal(loopCapLabel(undefined), 'no cap');
  assert.equal(loopCapLabel(1), '1 loop');
  assert.equal(loopCapLabel(2), '2 loops');
  assert.equal(loopCapLabel('7'), '7 loops');
  assert.equal(loopCapLabel(50), '50 loops');
});

test('the loop line names the loop cap when the cap halts full auto', () => {
  const loop = build(['loopState', 'loopLine']);
  const full = loop.loopState({ loops: 5, enabled: true, halted: true, code: 'LOOPS', full: true }, 1000);
  assert.equal(full.code, 'halted');
  assert.equal(full.text, 'fullauto: stopped: loop cap \u00b7 loop 5');
  assert.equal(full.tone, 'bad');
  const classic = loop.loopState({ loops: 5, enabled: true, halted: true, code: 'LOOPS', full: false }, 1000);
  assert.equal(classic.text, 'loop 5 \u00b7 stopped: loop cap');
});
