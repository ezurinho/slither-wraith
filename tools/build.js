'use strict';

// The userscript is the source. This script keeps the Tampermonkey meta file
// and the checksum file in step with it: one version in package.json, one
// header in the script, no hand-edited copies.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const scriptPath = path.join(root, 'slither-wraith.user.js');
const metaPath = path.join(root, 'slither-wraith.meta.js');
const sumsPath = path.join(root, 'SHA256SUMS.txt');
const source = fs.readFileSync(scriptPath, 'utf8');

const end = source.indexOf('// ==/UserScript==');
if (end < 0) {
  console.error('build: the userscript has no closing metadata line');
  process.exit(1);
}
const headerEnd = end + '// ==/UserScript=='.length;
const header = source.slice(0, headerEnd);
const version = /\/\/\s*@version\s+(\S+)/.exec(header);
if (!version) {
  console.error('build: the userscript has no @version');
  process.exit(1);
}
if (version[1] !== pkg.version) {
  console.error(`build: @version ${version[1]} does not match package.json ${pkg.version}`);
  process.exit(1);
}
// Normalize CRLF so a Windows checkout and the Linux CI runner write the same
// meta file and the same LF artifact hashes into SHA256SUMS.txt.
const cr = String.fromCharCode(13);
const nl = String.fromCharCode(10);
const lfSource = source.split(cr).join('');
const normalized = header.split(cr).join('');
const meta = normalized + nl;
const userSum = crypto.createHash('sha256').update(lfSource).digest('hex') + '  slither-wraith.user.js' + nl;
const metaSum = crypto.createHash('sha256').update(meta).digest('hex') + '  slither-wraith.meta.js' + nl;
const sum = userSum + metaSum;

const check = process.argv.includes('--check');
if (check) {
  const currentMeta = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf8') : '';
  const currentSums = fs.existsSync(sumsPath) ? fs.readFileSync(sumsPath, 'utf8') : '';
  if (currentMeta !== meta) {
    console.error('build: slither-wraith.meta.js is stale. Run npm run build.');
    process.exit(1);
  }
  if (currentSums !== sum) {
    console.error('build: SHA256SUMS.txt is stale. Run npm run build.');
    process.exit(1);
  }
  console.log('build: meta and checksums are current at ' + pkg.version);
  process.exit(0);
}

fs.writeFileSync(metaPath, meta);
fs.writeFileSync(sumsPath, sum);
console.log('build: wrote slither-wraith.meta.js and SHA256SUMS.txt (script + meta) at ' + pkg.version);
