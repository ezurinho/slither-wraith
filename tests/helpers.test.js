'use strict';

// Pure helper contracts: number formatting for the HUD, trend cells and the
// @version reader used by the verified update path.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').split('\r\n').join('\n');

function grab(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'missing ' + name);
  const end = source.indexOf('\n  }\n', start);
  assert.ok(end > start, 'unterminated ' + name);
  return source.slice(start, end + 4);
}

const lib = new Function(
  [grab('fmtRate'), grab('formatTrend'), grab('parseMetaVersion')].join('\n')
  + '\nreturn { fmtRate, formatTrend, parseMetaVersion };'
)();

test('fmtRate prints one decimal and rounds half up', () => {
  assert.equal(lib.fmtRate(0), '0.0');
  assert.equal(lib.fmtRate(1.24), '1.2');
  assert.equal(lib.fmtRate(1.25), '1.3');
  assert.equal(lib.fmtRate(12.96), '13.0');
});

test('formatTrend signs positive values and leaves zero unsigned', () => {
  assert.equal(lib.formatTrend(null), '\u2014');
  assert.equal(lib.formatTrend(0), '0%');
  assert.equal(lib.formatTrend(14), '+14%');
  assert.equal(lib.formatTrend(-7), '-7%');
});

test('parseMetaVersion reads the @version line and fails closed on junk', () => {
  assert.equal(lib.parseMetaVersion('// @version      6.41.0\n'), '6.41.0');
  assert.equal(lib.parseMetaVersion('// @version 1.2.3.4'), '1.2.3.4');
  assert.equal(lib.parseMetaVersion('// @name Slither Wraith'), '');
  assert.equal(lib.parseMetaVersion(null), '');
  assert.equal(lib.parseMetaVersion(''), '');
});
