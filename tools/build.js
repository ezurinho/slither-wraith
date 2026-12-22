'use strict';

// The source lives in src/ as numbered files. The build joins them in name
// order into slither-wraith.user.js, then writes the meta file and the
// checksum list from that one script. One version in package.json, one header
// in src/00-header.js, no hand-edited copies.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const scriptPath = path.join(root, 'slither-wraith.user.js');
const metaPath = path.join(root, 'slither-wraith.meta.js');
const sumsPath = path.join(root, 'SHA256SUMS.txt');
const CLOSE = '// ==/UserScript==';
const NL = '\n';

function sourceFiles() {
  return fs.readdirSync(srcDir).filter((name) => name.endsWith('.js')).sort();
}

function assemble() {
  const files = sourceFiles();
  if (files.length === 0) throw new Error('build: src/ has no .js files');
  const parts = files.map((name) => fs.readFileSync(path.join(srcDir, name), 'utf8').split('\r').join(''));
  return parts.join(NL);
}

function headerOf(source) {
  const end = source.indexOf(CLOSE);
  if (end < 0) return '';
  return source.slice(0, end + CLOSE.length);
}

function versionOf(header) {
  const m = /\/\/\s*@version\s+(\S+)/.exec(header);
  return m ? m[1] : '';
}

function versionConstOf(source) {
  const m = /const VERSION = "([^"]+)";/.exec(source);
  return m ? m[1] : '';
}

function metaOf(header) {
  return header.split('\r').join('') + NL;
}

function sumsOf(source, meta) {
  const lfSource = source.split('\r').join('');
  const lfMeta = meta.split('\r').join('');
  const userSum = crypto.createHash('sha256').update(lfSource).digest('hex') + '  slither-wraith.user.js' + NL;
  const metaSum = crypto.createHash('sha256').update(lfMeta).digest('hex') + '  slither-wraith.meta.js' + NL;
  return userSum + metaSum;
}

function versionError(header, source, expected) {
  const headerVersion = versionOf(header);
  if (!headerVersion) return 'build: the userscript has no @version';
  if (headerVersion !== expected) return `build: @version ${headerVersion} does not match package.json ${expected}`;
  const constVersion = versionConstOf(source);
  if (!constVersion) return 'build: the userscript has no VERSION constant';
  if (constVersion !== expected) return `build: VERSION ${constVersion} does not match package.json ${expected}`;
  return '';
}

function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const source = assemble();
  const header = headerOf(source);
  if (!header) {
    console.error('build: the userscript has no closing metadata line');
    process.exit(1);
  }
  const error = versionError(header, source, pkg.version);
  if (error) {
    console.error(error);
    process.exit(1);
  }
  const meta = metaOf(header);
  const sums = sumsOf(source, meta);
  const check = process.argv.includes('--check');
  if (check) {
    const currentScript = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8').split('\r').join('') : '';
    if (currentScript !== source) {
      console.error('build: slither-wraith.user.js is stale. Run npm run build.');
      process.exit(1);
    }
    const currentMeta = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf8').split('\r').join('') : '';
    if (currentMeta !== meta) {
      console.error('build: slither-wraith.meta.js is stale. Run npm run build.');
      process.exit(1);
    }
    const currentSums = fs.existsSync(sumsPath) ? fs.readFileSync(sumsPath, 'utf8').split('\r').join('') : '';
    if (currentSums !== sums) {
      console.error('build: SHA256SUMS.txt is stale. Run npm run build.');
      process.exit(1);
    }
    console.log('build: script, meta and checksums are current at ' + pkg.version);
    return;
  }
  fs.writeFileSync(scriptPath, source);
  fs.writeFileSync(metaPath, meta);
  fs.writeFileSync(sumsPath, sums);
  console.log('build: wrote slither-wraith.user.js, slither-wraith.meta.js and SHA256SUMS.txt at ' + pkg.version);
}

if (require.main === module) main();

module.exports = { sourceFiles, assemble, headerOf, versionOf, versionConstOf, metaOf, sumsOf, versionError };
