'use strict';

// Round 6.32: last fourteen days strip in the records card. One bar per day,
// height from that day's best run, plus a one-line summary: days played,
// best day and average last run. Days without a saved run stay empty.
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
const commas = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const lastDays = new Function('dayStamp', 'prevDayKey', grab('lastDays') + '\nreturn lastDays;')(
  () => '2026-12-19',
  (k) => {
    const [y, m, d] = k.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  },
);
const lastDaysLine = new Function('commas', grab('lastDaysLine') + '\nreturn lastDaysLine;')(commas);

test('the userscript carries 6.32.0 and exposes the last-days helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.32\.0/);
  assert.match(source, /const VERSION = "6\.32\.0";/);
  assert.match(source, /lastDays: lastDays, lastDaysLine: lastDaysLine, paintLast14: paintLast14/);
  assert.match(source, /const last14Strip = node\("div", "sob-lastbars"\)/);
  assert.match(source, /const last14Line = node\("div", "sob-focus sob-last14-line"/);
});

test('lastDays returns fourteen day rows oldest first ending today', () => {
  const rows = lastDays({ days: {} }, '2026-12-19', 14);
  assert.equal(rows.length, 14);
  assert.equal(rows[0].key, '2026-12-06');
  assert.equal(rows[13].key, '2026-12-19');
  assert.ok(rows.every((r) => r.runs === 0 && r.best === 0 && r.last === null));
});

test('lastDays reads runs, best and last from the saved daily map', () => {
  const rows = lastDays({ days: { '2026-12-18': { runs: 3, best: 1200, last: 900 }, '2026-12-15': { runs: 1, best: 400, last: 400 } } }, '2026-12-19', 14);
  const r18 = rows.find((r) => r.key === '2026-12-18');
  assert.equal(r18.runs, 3);
  assert.equal(r18.best, 1200);
  assert.equal(r18.last, 900);
  const r15 = rows.find((r) => r.key === '2026-12-15');
  assert.equal(r15.best, 400);
  const r19 = rows.find((r) => r.key === '2026-12-19');
  assert.equal(r19.runs, 0);
});

test('lastDaysLine summarizes played days, best day and average last run', () => {
  const rows = lastDays({ days: { '2026-12-18': { runs: 3, best: 1200, last: 900 }, '2026-12-15': { runs: 1, best: 400, last: 400 } } }, '2026-12-19', 14);
  assert.equal(lastDaysLine(rows), 'last 14 days \u00b7 2/14 played \u00b7 best 1,200 (12-18) \u00b7 avg last 650');
  assert.equal(lastDaysLine(lastDays({ days: {} }, '2026-12-19', 14)), 'last 14 days \u2014 no runs');
  assert.equal(lastDaysLine([]), 'last 14 days \u2014 no runs');
});

test('lastDaysLine skips days with runs but no last run in the average', () => {
  const rows = lastDays({ days: { '2026-12-17': { runs: 2, best: 800 } } }, '2026-12-19', 14);
  assert.equal(lastDaysLine(rows), 'last 14 days \u00b7 1/14 played \u00b7 best 800 (12-17) \u00b7 avg last \u2014');
});
