'use strict';

// The source lives in src/ as numbered files. The build joins them in name
// order into slither-wraith.user.js, then writes the meta file and the
// checksum list from that one script. One version in package.json, one header
// in src/000-header.js, no hand-edited copies. src/agent.js is the repo agent
// core: it joins right before boot so it can use the shared helpers.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const CLOSE = '// ==/UserScript==';
const NL = '\n';
const AGENT_FILE = 'agent.js';
const BOOT_FILE = '280-boot.js';

function pathsFor(rootDir) {
  const dir = path.resolve(rootDir || root);
  return {
    root: dir,
    srcDir: path.join(dir, 'src'),
    scriptPath: path.join(dir, 'slither-wraith.user.js'),
    metaPath: path.join(dir, 'slither-wraith.meta.js'),
    sumsPath: path.join(dir, 'SHA256SUMS.txt'),
    pkgPath: path.join(dir, 'package.json'),
  };
}

function sourceFiles(rootDir) {
  const { srcDir } = pathsFor(rootDir);
  return fs.readdirSync(srcDir).filter((name) => /^\d{3}-[a-z0-9-]+\.js$/.test(name)).sort();
}

function assemble(rootDir) {
  const { srcDir } = pathsFor(rootDir);
  const files = sourceFiles(rootDir);
  if (files.length === 0) throw new Error('build: src/ has no .js files');
  const parts = [];
  for (const name of files) {
    if (name === BOOT_FILE && fs.existsSync(path.join(srcDir, AGENT_FILE))) {
      parts.push(fs.readFileSync(path.join(srcDir, AGENT_FILE), 'utf8').split('\r').join(''));
    }
    parts.push(fs.readFileSync(path.join(srcDir, name), 'utf8').split('\r').join(''));
  }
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

function plan(rootDir) {
  const p = pathsFor(rootDir);
  const pkg = JSON.parse(fs.readFileSync(p.pkgPath, 'utf8'));
  const source = assemble(p.root);
  const header = headerOf(source);
  if (!header) throw new Error('build: the userscript has no closing metadata line');
  const error = versionError(header, source, pkg.version);
  if (error) throw new Error(error);
  const meta = metaOf(header);
  const sums = sumsOf(source, meta);
  return { pkg, source, meta, sums };
}

function build(rootDir) {
  const p = pathsFor(rootDir);
  const planned = plan(p.root);
  const current = {
    script: fs.existsSync(p.scriptPath) ? fs.readFileSync(p.scriptPath, 'utf8').split('\r').join('') : '',
    meta: fs.existsSync(p.metaPath) ? fs.readFileSync(p.metaPath, 'utf8').split('\r').join('') : '',
    sums: fs.existsSync(p.sumsPath) ? fs.readFileSync(p.sumsPath, 'utf8').split('\r').join('') : '',
  };
  fs.writeFileSync(p.scriptPath, planned.source);
  fs.writeFileSync(p.metaPath, planned.meta);
  fs.writeFileSync(p.sumsPath, planned.sums);
  return {
    version: planned.pkg.version,
    changed: current.script !== planned.source || current.meta !== planned.meta || current.sums !== planned.sums,
  };
}

function main() {
  const check = process.argv.includes('--check');
  let planned;
  try {
    planned = plan(root);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  if (check) {
    const p = pathsFor(root);
    const currentScript = fs.existsSync(p.scriptPath) ? fs.readFileSync(p.scriptPath, 'utf8').split('\r').join('') : '';
    if (currentScript !== planned.source) {
      console.error('build: slither-wraith.user.js is stale. Run npm run build.');
      process.exit(1);
    }
    const currentMeta = fs.existsSync(p.metaPath) ? fs.readFileSync(p.metaPath, 'utf8').split('\r').join('') : '';
    if (currentMeta !== planned.meta) {
      console.error('build: slither-wraith.meta.js is stale. Run npm run build.');
      process.exit(1);
    }
    const currentSums = fs.existsSync(p.sumsPath) ? fs.readFileSync(p.sumsPath, 'utf8').split('\r').join('') : '';
    if (currentSums !== planned.sums) {
      console.error('build: SHA256SUMS.txt is stale. Run npm run build.');
      process.exit(1);
    }
    console.log('build: script, meta and checksums are current at ' + planned.pkg.version);
    return;
  }
  let result;
  try {
    result = build(root);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  console.log('build: wrote slither-wraith.user.js, slither-wraith.meta.js and SHA256SUMS.txt at ' + result.version);
}

if (require.main === module) main();

module.exports = {
  root, AGENT_FILE, BOOT_FILE,
  pathsFor, sourceFiles, assemble, headerOf, versionOf, versionConstOf, metaOf, sumsOf, versionError, plan, build,
};
