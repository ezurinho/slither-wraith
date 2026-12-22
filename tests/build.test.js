'use strict';

// Build contract: src/ holds the numbered source files, the build joins them
// in name order into slither-wraith.user.js, and the meta file and checksum
// list come from that one script. The committed files must match the build.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const build = require('../tools/build.js');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const script = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').split('\r').join('\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').split('\r').join('\n');
const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8').split('\r').join('\n');

test('src files are numbered and sorted in build order', () => {
  const files = build.sourceFiles();
  assert.ok(files.length >= 20, 'the source is split into modules');
  assert.equal(files[0], '000-header.js');
  assert.equal(files[files.length - 1], '280-boot.js');
  assert.deepEqual(files, files.slice().sort());
  for (const name of files) assert.match(name, /^\d{3}-[a-z0-9-]+\.js$/);
});

test('the build joins the source files into the committed userscript', () => {
  assert.equal(build.assemble(), script);
  assert.ok(script.startsWith('// ==UserScript==\n'));
  assert.ok(script.endsWith('})();\n'));
});

test('the header and the VERSION constant match package.json', () => {
  const header = build.headerOf(script);
  assert.equal(build.versionOf(header), pkg.version);
  assert.equal(build.versionConstOf(script), pkg.version);
  assert.equal(build.versionError(header, script, pkg.version), '');
});

test('versionError names a header or constant mismatch', () => {
  const header = build.headerOf(script);
  assert.match(build.versionError('// @name x\n', script, pkg.version), /no @version/);
  assert.match(build.versionError(header, script, '9.9.9'), /@version .* does not match package\.json 9\.9\.9/);
  const badConst = script.replace('const VERSION = "' + pkg.version + '";', 'const VERSION = "0.0.1";');
  assert.match(build.versionError(header, badConst, pkg.version), /VERSION 0\.0\.1 does not match package\.json/);
  assert.match(build.versionError(header, 'no const here', pkg.version), /no VERSION constant/);
});

test('the meta file and the checksum list match the script', () => {
  const header = build.headerOf(script);
  assert.equal(build.metaOf(header), meta);
  assert.equal(build.sumsOf(script, meta), sums);
  const userHash = crypto.createHash('sha256').update(script).digest('hex');
  const metaHash = crypto.createHash('sha256').update(meta).digest('hex');
  assert.ok(sums.includes(userHash + '  slither-wraith.user.js\n'));
  assert.ok(sums.includes(metaHash + '  slither-wraith.meta.js\n'));
});

test('the build check passes on the committed files', () => {
  const run = spawnSync(process.execPath, [path.join(root, 'tools/build.js'), '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /current at /);
});
