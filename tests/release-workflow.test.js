'use strict';

/*
 * The release job runs on a tag. A tag can be pushed again after a failed
 * run, and the release may already exist: creating it a second time exits 1
 * with "a release with the same tag name already exists". The workflow must
 * update the existing release instead of failing.
 *
 *   npm test
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8');

test('a re-run of a tag updates the existing release instead of failing', () => {
  assert.match(workflow, /gh release view "\$\{GITHUB_REF_NAME\}" >\/dev\/null 2>&1/,
    'the job asks whether the release exists before creating it');
  assert.match(workflow, /gh release upload "\$\{GITHUB_REF_NAME\}"[\s\S]*--clobber/,
    'the existing release gets the rebuilt assets');
  assert.match(workflow, /gh release create "\$\{GITHUB_REF_NAME\}"/,
    'a new tag still creates the release');
});

test('the release publishes the script, the meta and the checksums', () => {
  for (const name of ['slither-wraith.user.js', 'slither-wraith.meta.js', 'SHA256SUMS.txt']) {
    assert.ok(workflow.includes(name), `the workflow uploads ${name}`);
  }
});

test('the release keeps the tag name and the product title', () => {
  assert.match(workflow, /--title "Slither Wraith \$\{GITHUB_REF_NAME#v\}"/);
});
