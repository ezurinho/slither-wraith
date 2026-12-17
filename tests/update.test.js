'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8');

test('the userscript and package.json share one version', () => {
  const match = /\/\/ @version\s+(\S+)/.exec(source);
  assert.ok(match, 'the header has an @version');
  assert.equal(match[1], pkg.version);
  assert.match(meta, new RegExp('// @version\\s+' + pkg.version.replace(/\./g, '\\.')));
});

test('the header points at this repo and a release asset', () => {
  assert.match(source, /\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/slither-wraith\/releases\/latest\/download\/slither-wraith\.meta\.js/);
  assert.match(source, /\/\/ @downloadURL\s+https:\/\/github\.com\/ezurinho\/slither-wraith\/releases\/latest\/download\/slither-wraith\.user\.js/);
  assert.match(source, /\/\/ @match\s+\*:\/\/slither\.io\/\*/);
});

test('the update check is cached and reads the release API', () => {
  assert.match(source, /UPDATE_MS = 6 \* 60 \* 60 \* 1000/);
  assert.match(source, /api\.github\.com\/repos\/" \+ REPO \+ "\/releases\/latest/);
  assert.match(source, /function newerVersion/);
  assert.match(source, /checkUpdate\(false\);/);
  assert.match(source, /checkUpdate\(true\);/);
  assert.match(source, /class="sob-upd-pill"/);
});
