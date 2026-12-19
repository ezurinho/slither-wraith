'use strict';

// Round 6.31: records card over the saved runs. A record run beats every run
// saved before it; the card counts them, how many runs came since the last
// one and the longest gap between two records, with a bar list of the last
// ten runs and the record ones highlighted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

function grab(name) {
  const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  assert.ok(m, 'missing ' + name);
  return new Function(m[0] + '\nreturn ' + name + ';')();
}
const recordsOf = grab('recordsOf');
const commas = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const recordsLine = (rec) => new Function('commas', grab('recordsLine') + '\nreturn recordsLine;')(commas)(rec);

test('the userscript carries 6.32.0 and exposes the records helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.32\.0/);
  assert.match(source, /const VERSION = "6\.32\.0";/);
  assert.match(source, /recordsOf: recordsOf, recordsLine: recordsLine/);
  assert.match(source, /node\("div", "sob-sec", "records"\)/);
});

test('recordsOf finds each run that beats every run saved before it', () => {
  // newest first: 900, 2000, 1200, 1000 -> oldest first: 1000, 1200, 2000, 900.
  // The first run is the baseline; 1200 beats 1000 and 2000 beats 1200.
  const rec = recordsOf([
    { len: 900, at: 4000 },
    { len: 2000, at: 3000 },
    { len: 1200, at: 2000 },
    { len: 1000, at: 1000 },
  ]);
  assert.equal(rec.total, 4);
  assert.equal(rec.count, 2);
  assert.deepEqual(rec.runs.map((r) => r.len), [1200, 2000]);
  assert.equal(rec.last.len, 2000);
  assert.equal(rec.last.prev, 1200);
  assert.ok(Math.abs(rec.last.avgBefore - 1100) < 1e-9);
  assert.equal(rec.since, 1, 'one run (900) came after the last record');
  assert.equal(rec.gap, 1);
  assert.equal(recordsLine(rec), 'records 2 \u00b7 last best 2,000 (+82% vs avg) \u00b7 1 run since');
});

test('recordsOf handles empty, single and no-new-best histories', () => {
  assert.equal(recordsOf([]).count, 0);
  assert.equal(recordsLine(recordsOf([])), 'records \u2014 no new best yet');
  const one = recordsOf([{ len: 500, at: 1 }]);
  assert.equal(one.count, 0);
  assert.equal(one.since, 0);
  assert.equal(recordsLine(one), 'records \u2014 no new best yet');
  const falling = recordsOf([{ len: 400, at: 3 }, { len: 500, at: 2 }, { len: 600, at: 1 }]);
  assert.equal(falling.count, 0, 'a falling sequence never sets a record');
  const fresh = recordsOf([{ len: 700, at: 2 }, { len: 50, at: 1 }]);
  assert.equal(fresh.count, 1);
  assert.equal(fresh.since, 0);
  assert.equal(recordsLine(fresh), 'records 1 \u00b7 last best 700 (+1300% vs avg) \u00b7 just set');
});
