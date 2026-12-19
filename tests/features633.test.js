'use strict';

// Round 6.33: boost budget line in the session card. Boost is a duty cycle:
// the line shows the time spent boosting in the rolling window against the
// duty cap and flags when the cap is full.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function grab(name) {
  const m = source.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  assert.ok(m, 'missing ' + name);
  return m[0];
}
const build = new Function('clamp', grab('boostBudget') + '\n' + grab('boostBudgetLine') + '\nreturn { boostBudget: boostBudget, boostBudgetLine: boostBudgetLine };')(clamp);
const boostBudget = build.boostBudget;
const boostBudgetLine = build.boostBudgetLine;

test('the userscript carries 6.33.0 and exposes the boost budget helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.33\.0/);
  assert.match(source, /const VERSION = "6\.33\.0";/);
  assert.match(source, /boostBudget: boostBudget, boostBudgetLine: boostBudgetLine/);
  assert.match(source, /const runBoost = node\("div", "sob-kpm sob-boost"\)/);
  assert.match(source, /const runBoostVal = node\("b", "sob-boost-val", "boost \\u2014"\)/);
});

test('boostBudget counts only time inside the rolling window', () => {
  const t = 100000;
  const log = [
    { on: t - 5000, off: t - 1500 },
    { on: t - 45000, off: t - 40000 },
  ];
  const b = boostBudget(log, 20000, 0.34, t);
  assert.equal(b.usedMs, 3500);
  assert.equal(b.windowMs, 20000);
  assert.equal(b.capMs, 6800);
  assert.equal(b.leftMs, 3300);
  assert.equal(b.full, false);
});

test('boostBudget clips bursts at both ends of the window and counts an open burst to now', () => {
  const t = 100000;
  const b = boostBudget([{ on: t - 25000, off: t - 19000 }, { on: t - 9000, off: null }], 20000, 0.34, t);
  assert.equal(b.usedMs, 1000 + 9000);
  assert.equal(b.leftMs, 0);
  assert.equal(b.full, true);
});

test('boostBudget is safe with no log, bad input and an empty cap', () => {
  const empty = boostBudget(null, 20000, 0.34, 1000);
  assert.equal(empty.usedMs, 0);
  assert.equal(empty.full, false);
  const zero = boostBudget([{ on: 0, off: 500 }], 20000, 0, 1000);
  assert.equal(zero.capMs, 0);
  assert.equal(zero.full, true);
  assert.equal(boostBudget([{ on: 10, off: 40 }], 0, 9, 50).windowMs, 1);
});

test('boostBudgetLine prints spent, window, duty cap and what is left or held', () => {
  const t = 100000;
  const open = boostBudgetLine(boostBudget([{ on: t - 5000, off: t - 1500 }], 20000, 0.34, t));
  assert.equal(open, 'boost 3.5s / 20s \u00b7 34% cap \u00b7 3.3s left');
  const full = boostBudgetLine(boostBudget([{ on: t - 19000, off: t - 1000 }], 20000, 0.34, t));
  assert.equal(full, 'boost 18.0s / 20s \u00b7 34% cap \u00b7 held');
});

test('the edge guard always points straight at the arena centre', () => {
  const m = source.match(/function edgeSteer\(t, dir\) \{[\s\S]*?\n  \}/);
  assert.ok(m, 'missing edgeSteer');
  assert.match(m[0], /return inward;\n  \}/, 'edgeSteer must return inward regardless of the candidate heading');
  assert.doesNotMatch(m[0], /angDiff\(dir, inward\)/);
});
