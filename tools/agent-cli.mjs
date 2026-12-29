#!/usr/bin/env node
// Repo agent CLI for slither-wraith. It imports the same pure core that is
// built into the userscript (src/agent.js) and adds the Node checks and
// actions: version lines, build freshness, checksums, README truth, agent
// docs, English check, memory validity, unit tests and CI state.
//
//   node tools/agent-cli.mjs run [--dry-run] [--json]
//   node tools/agent-cli.mjs status [--json]
//   node tools/agent-cli.mjs reset-memory [--json]
//   --root <dir>  run against another checkout (used by the tests)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import core from '../src/agent.js';

const require = createRequire(import.meta.url);
const build = require('./build.js');
const CLI_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(CLI_PATH), '..');
const MEMORY_FILE = path.join('.agent', 'memory.json');
const REPORT_FILE = path.join('.agent', 'check-report.md');

// Words and characters that only show up when a Spanish leftover slips in.
const SPANISH_CHARS = /[¿¡ñáéíóúü]/i;
const SPANISH_WORDS = /\b(hola|gracias|español|configuración|información|búsqueda|también|aquí|así|más|sólo|está|están|pero|porque|cuando|donde|desde|hasta|entre|sobre|para|que|por|una|esto|esta|todo|nada|siempre|nunca|ahora|bueno|buena|nuevo|nueva|hacer|puede|debe|tiene|hace|todos|todas|otro|otra|mismo|misma|fue|decir|saber|querer|llegar|pasar|quedar|poner|parecer|creer|hablar|llevar|dejar|seguir|encontrar|venir|pensar|salir|volver|tomar|conocer|vivir|sentir|tratar|mirar|contar|empezar|esperar|buscar|existir|entrar|trabajar|escribir|perder|producir|ocurrir|entender|pedir|recibir|recordar|terminar|permitir|aparecer|conseguir|comenzar|suponer|cambiar|presentar|crear|abrir|considerar|acabar|convertir|ganar|formar|traer|partir|morir|aceptar|realizar|necesitar|resultar|caer|mantener|archivo|carpeta|ventana|usuario|informe|ejecutar|prueba|pruebas|versión|número|página|título|diseño|año|día|días|hoy|ayer|mañana|semana|hora|minuto|segundo|jugar|juego|puntuación|mejor|peor|grande|pequeño|rápido|lento|fácil|difícil|abierto|cerrado|encendido|apagado|arriba|abajo|izquierda|derecha|centro|lista|listo|hecho|fallo|aviso|texto|palabra|frase|línea|punto|guion|signo|símbolo|fondo|borde|sombra|fuente|tamaño|ancho|alto|bajo|largo|corto|claro|oscuro|blanco|negro|rojo|verde|azul|amarillo|naranja|morado|rosa|gris|marrón)\b/i;

const README_AGENT_SECTION = [
  '## Repo agent',
  '',
  'This repo has one small autonomous agent. It has no LLM and is not a chatbot.',
  'It runs the same loop as the other ezurinho repos:',
  '',
  '1. **Observe**: read the version lines, the build, `SHA256SUMS.txt`, the docs,',
  '   the English check, the memory file and the unit tests.',
  '2. **Decide**: score the real actions with simple rules. The score is',
  '   `base * (0.25 + 0.75 * rate)`, where `rate` is the learned success rate of',
  '   that action kind.',
  '3. **Act**: run the best action that is not blocked. Actions only fix repo',
  '   files (sync the version lines, rebuild the bundle, refresh checksums, fix',
  '   the README version or test count, repair the memory, fix the agent docs,',
  '   write a check report). Nothing is destructive and nothing is published.',
  '4. **Learn**: save every result in `.agent/memory.json`. A win raises the',
  '   action rate and clears its failure streak. Two failures in a row for the',
  '   same action and scope block it until a success clears it.',
  '',
  'The same core (`src/agent.js`) runs inside the userscript and shows one line',
  'in the panel (`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`).',
  'The browser copy keeps its memory in `localStorage["sl.agent"]` with the same',
  'schema; it only repairs its own memory or drops a stale saved update.',
  '',
  '```sh',
  'node tools/agent-cli.mjs run             # one cycle: observe, decide, act, learn',
  'node tools/agent-cli.mjs run --dry-run   # observe and decide only, no writes',
  'node tools/agent-cli.mjs run --json      # the full cycle report as JSON',
  'node tools/agent-cli.mjs status          # hit rate, per-kind stats, blocked list, last result',
  'node tools/agent-cli.mjs reset-memory    # archive memory and start fresh',
  '```',
  '',
  'Memory file: `.agent/memory.json` (schema version 1: `stats`, `blocked`,',
  '`history`). Report line example:',
  '`agent: fix README version and test count · hit rate 67% (4/6) · 1 blocked`.',
  '',
].join('\n');

const PANEL_AGENT_SECTION = [
  '## repo agent line',
  '',
  '`.sob-agent` sits above the footer in the panel and stays visible in simple',
  'and advanced mode on every tab. It reads the repo agent memory in',
  '`localStorage["sl.agent"]` and shows one line:',
  '`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.',
  'The line has its own ledger style: a thin accent bar, a status dot and',
  'monospace numbers, and it follows every skin including light and rgb. The',
  'browser agent runs one cycle on boot; when there is nothing to fix it says',
  '`nothing to do`. Its checks are `storage`, `memory_valid`, `update_stage` and',
  '`panel_mounted`; its actions are `repair_memory` and `drop_stale_update`.',
  'The same core is `src/agent.js`; the Node CLI is `tools/agent-cli.mjs`.',
  '',
].join('\n');

const SECURITY_AGENT_LINE = [
  '- The repo agent line reads and writes its own memory in',
  '  `localStorage["sl.agent"]` (same schema as `.agent/memory.json`). In the',
  '  browser it only checks local state: storage, memory shape, a staged update',
  '  and the mounted panel. It can reset its own memory or drop an invalid staged',
  '  update; it sends no network request and touches no game value. The Node CLI',
  '  (`tools/agent-cli.mjs`) works only on repo files, never publishes a release',
  '  and never touches secrets.',
  '',
].join('\n');

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (_) {
    return '';
  }
}

function readLf(file) {
  return readText(file).split('\r\n').join('\n');
}

function exists(file) {
  try {
    return fs.existsSync(file);
  } catch (_) {
    return false;
  }
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function parseVersion(text) {
  const m = /\/\/\s*@version\s+(\S+)/.exec(String(text || ''));
  return m ? m[1] : '';
}

function parseVersionConst(text) {
  const m = /const VERSION = "([^"]+)";/.exec(String(text || ''));
  return m ? m[1] : '';
}

function archiveStamp(date) {
  const d = date || new Date();
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function uniqueArchivePath(dir, stamp, prefix) {
  const base = (prefix || 'memory.archive-') + stamp;
  let file = path.join(dir, base + '.json');
  let n = 1;
  while (exists(file)) {
    file = path.join(dir, base + '-' + n + '.json');
    n += 1;
  }
  return file;
}

function listTestFiles(rootDir) {
  const dir = path.join(rootDir, 'tests');
  if (!exists(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.test.js')).sort().map((name) => path.join('tests', name));
}

function runUnitTests(rootDir, options) {
  const opts = options || {};
  const files = listTestFiles(rootDir);
  if (opts.skipTests || !files.length) {
    return {
      tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: opts.skipTests ? 'skipped' : 'node --test' },
      errors: [],
    };
  }
  const env = Object.assign({}, process.env);
  // A test runner child that spawns node --test again would skip every file.
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], {
    cwd: rootDir,
    env,
    encoding: 'utf8',
    timeout: 180000,
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
  const out = String(run.stdout || '') + '\n' + String(run.stderr || '');
  const num = (label) => {
    const m = new RegExp('^# ' + label + ' (\\d+)$', 'm').exec(out);
    return m ? Number(m[1]) : 0;
  };
  const errors = [];
  const notOk = out.match(/^not ok \d+ - .+$/gm) || [];
  for (let i = 0; i < notOk.length && errors.length < 5; i += 1) {
    errors.push(notOk[i].replace(/^not ok \d+ - /, 'test failed: ').slice(0, 200));
  }
  if (run.error) errors.unshift('tests: ' + String(run.error.message || run.error).slice(0, 200));
  return {
    tests: {
      total: num('tests'),
      passed: num('pass'),
      failed: num('fail'),
      skipped: num('skipped'),
      command: 'node --test tests/*.test.js',
    },
    errors,
  };
}

function scanEnglish(rootDir) {
  const files = [];
  for (const name of ['README.md', 'CHANGELOG.md', 'SECURITY.md', 'package.json', path.join('docs', 'PANEL.md')]) {
    if (exists(path.join(rootDir, name))) files.push(name);
  }
  const researchDir = path.join(rootDir, 'docs', 'research');
  if (exists(researchDir)) {
    for (const name of fs.readdirSync(researchDir).filter((n) => n.endsWith('.md')).sort()) {
      files.push(path.join('docs', 'research', name));
    }
  }
  const srcDir = path.join(rootDir, 'src');
  if (exists(srcDir)) {
    for (const name of fs.readdirSync(srcDir).filter((n) => n.endsWith('.js')).sort()) {
      files.push(path.join('src', name));
    }
  }
  const toolsDir = path.join(rootDir, 'tools');
  if (exists(toolsDir)) {
    for (const name of fs.readdirSync(toolsDir).filter((n) => /\.(js|mjs)$/.test(n)).sort()) {
      files.push(path.join('tools', name));
    }
  }
  const hits = [];
  const cliRel = path.join('tools', 'agent-cli.mjs');
  for (const rel of files) {
    const lines = readLf(path.join(rootDir, rel)).split('\n');
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      const line = lines[i];
      if (rel === cliRel && (line.includes('const SPANISH_CHARS') || line.includes('const SPANISH_WORDS'))) continue;
      if (SPANISH_CHARS.test(line)) {
        hits.push(rel + ':' + (i + 1) + ': non-English character');
        continue;
      }
      const m = SPANISH_WORDS.exec(line);
      if (m) hits.push(rel + ':' + (i + 1) + ': ' + m[0]);
    }
  }
  return { files: files.length, hits };
}

function readCi(rootDir, options) {
  const opts = options || {};
  const dir = path.join(rootDir, '.github', 'workflows');
  const workflows = exists(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  let last = 'unknown';
  if (workflows.length && !opts.skipCi && process.env.AGENT_OFFLINE !== '1') {
    const repo = 'ezurinho/slither-wraith';
    try {
      const run = spawnSync('gh', ['run', 'list', '--repo', repo, '--limit', '1', '--json', 'status,conclusion,headSha,workflowName'], {
        encoding: 'utf8',
        timeout: 5000,
        windowsHide: true,
      });
      if (run.status === 0 && run.stdout) {
        const rows = JSON.parse(run.stdout);
        if (Array.isArray(rows) && rows.length) {
          last = {
            status: rows[0].status || 'unknown',
            conclusion: rows[0].conclusion || 'unknown',
            headSha: rows[0].headSha || '',
            workflow: rows[0].workflowName || '',
          };
        }
      }
    } catch (_) {
      last = 'unknown';
    }
  }
  return { workflows, last };
}

function countDeps(rootDir, pkg) {
  const groups = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
  let missing = 0;
  let pinned = 0;
  let declared = 0;
  for (const group of groups) {
    const deps = pkg && pkg[group] && typeof pkg[group] === 'object' ? pkg[group] : {};
    for (const name of Object.keys(deps)) {
      declared += 1;
      const spec = String(deps[name] || '');
      if (/^\d/.test(spec)) pinned += 1;
      if (!exists(path.join(rootDir, 'node_modules', name))) missing += 1;
    }
  }
  return { missing, outdated: 0, pinned, declared };
}

export function createNodeAgent(rootDir, options) {
  const root = path.resolve(rootDir || REPO_ROOT);
  const opts = options || {};
  const memoryPath = path.join(root, MEMORY_FILE);
  const reportPath = path.join(root, REPORT_FILE);

  function readMemory() {
    if (!exists(memoryPath)) return null;
    try {
      return JSON.parse(readLf(memoryPath));
    } catch (_) {
      return null;
    }
  }

  function writeMemory(mem) {
    fs.mkdirSync(path.dirname(memoryPath), { recursive: true });
    const tmp = memoryPath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(mem, null, 2) + '\n');
    fs.renameSync(tmp, memoryPath);
    return true;
  }

  function observe(observeOptions) {
    const o = Object.assign({}, opts, observeOptions || {});
    const pkgRaw = readText(path.join(root, 'package.json'));
    let pkg = {};
    try { pkg = JSON.parse(pkgRaw); } catch (_) { pkg = {}; }
    const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';

    const headerSrc = readLf(path.join(root, 'src', '000-header.js'));
    const keysSrc = readLf(path.join(root, 'src', '010-update-keys.js'));
    const headerVersion = parseVersion(headerSrc);
    const constVersion = parseVersionConst(keysSrc);
    const metaText = readLf(path.join(root, 'slither-wraith.meta.js'));
    const scriptText = readLf(path.join(root, 'slither-wraith.user.js'));
    const metaVersion = parseVersion(metaText);
    const scriptVersion = parseVersion(build.headerOf(scriptText));
    const scriptConst = parseVersionConst(scriptText);

    const versionBad = [];
    if (!version) versionBad.push('package.json has no version');
    else {
      if (headerVersion !== version) versionBad.push('header ' + (headerVersion || 'missing'));
      if (constVersion !== version) versionBad.push('const ' + (constVersion || 'missing'));
      if (metaVersion !== version) versionBad.push('meta ' + (metaVersion || 'missing'));
      if (scriptVersion !== version) versionBad.push('bundle header ' + (scriptVersion || 'missing'));
      if (scriptConst !== version) versionBad.push('bundle const ' + (scriptConst || 'missing'));
    }
    const versionOk = versionBad.length === 0;

    let expected = null;
    let buildError = '';
    try {
      expected = build.plan(root);
    } catch (err) {
      buildError = err && err.message ? err.message : String(err);
    }
    const sumsText = readLf(path.join(root, 'SHA256SUMS.txt'));
    let freshBad = [];
    if (buildError) freshBad.push(buildError);
    else {
      if (scriptText !== expected.source) freshBad.push('slither-wraith.user.js is stale');
      if (metaText !== expected.meta) freshBad.push('slither-wraith.meta.js is stale');
    }
    const buildOk = freshBad.length === 0;

    let sumsOk = false;
    let sumsDetail = 'SHA256SUMS.txt is missing';
    if (exists(path.join(root, 'slither-wraith.user.js')) && exists(path.join(root, 'slither-wraith.meta.js'))) {
      const lines = sumsText.split('\n').filter((l) => l.trim());
      const hasUser = lines.some((l) => l === sha256(scriptText) + '  slither-wraith.user.js');
      const hasMeta = lines.some((l) => l === sha256(metaText) + '  slither-wraith.meta.js');
      sumsOk = hasUser && hasMeta && lines.length === 2;
      sumsDetail = sumsOk ? 'SHA256SUMS.txt matches the script and meta' : 'SHA256SUMS.txt does not match the built files';
    }

    const testRun = runUnitTests(root, o);
    const tests = testRun.tests;
    const testsSkipped = tests.command === 'skipped';
    const testsOk = testsSkipped || (tests.total > 0 && tests.failed === 0);

    const readme = readLf(path.join(root, 'README.md'));
    const panelDoc = readLf(path.join(root, 'docs', 'PANEL.md'));
    const security = readLf(path.join(root, 'SECURITY.md'));
    const changelog = readLf(path.join(root, 'CHANGELOG.md'));
    const researchRel = path.join('docs', 'research', 'round-' + (version || '0.0.0') + '.md');
    const research = readLf(path.join(root, researchRel));

    const readmeBad = [];
    if (!readme) readmeBad.push('README.md is missing');
    else if (version) {
      if (!readme.includes('Current version: **' + version + '**')) readmeBad.push('README current version is not ' + version);
      if (!readme.includes('Download-v' + version + '-')) readmeBad.push('README badge version is not ' + version);
      if (tests.total > 0 && !readme.includes('# syntax, version sync and ' + tests.total + ' unit tests')) {
        readmeBad.push('README test count is not ' + tests.total);
      }
    }
    const readmeOk = readmeBad.length === 0;

    const agentDocsBad = [];
    if (!readme.includes('## Repo agent')) agentDocsBad.push('README has no Repo agent section');
    if (!readme.includes('node tools/agent-cli.mjs run')) agentDocsBad.push('README has no CLI command');
    if (!readme.includes('.agent/memory.json')) agentDocsBad.push('README has no memory path');
    if (!readme.includes('agent:')) agentDocsBad.push('README has no report line example');
    if (!panelDoc.includes('sob-agent')) agentDocsBad.push('PANEL has no agent line');
    if (!panelDoc.includes('sl.agent')) agentDocsBad.push('PANEL has no sl.agent key');
    if (!security.includes('sl.agent')) agentDocsBad.push('SECURITY has no sl.agent key');
    const agentDocsOk = agentDocsBad.length === 0;

    const releaseBad = [];
    if (!version || !changelog.includes('## ' + version)) releaseBad.push('CHANGELOG has no ' + (version || 'current') + ' entry');
    if (!version || !research || !research.includes(version)) releaseBad.push('missing ' + researchRel);
    const releaseOk = releaseBad.length === 0;

    const english = scanEnglish(root);
    const englishOk = english.hits.length === 0;

    const memRawText = readLf(memoryPath);
    let memoryOk = false;
    let memoryDetail = 'memory file is missing';
    if (exists(memoryPath)) {
      let parsed = null;
      try {
        parsed = JSON.parse(memRawText);
        const valid = core.validateMemory(parsed);
        memoryOk = valid.ok;
        memoryDetail = valid.ok ? 'memory is valid' : 'memory file is invalid: ' + valid.detail;
      } catch (_) {
        memoryOk = false;
        memoryDetail = 'memory file is not valid JSON';
      }
    }

    const ci = readCi(root, o);
    const ciOk = ci.workflows.includes('check.yml') && ci.workflows.includes('release.yml');
    const ciDetail = ciOk ? 'workflows ' + ci.workflows.join(', ') : 'missing check.yml or release.yml';

    const checks = [
      { name: 'version_sync', ok: versionOk, detail: versionOk ? 'version ' + version + ' everywhere' : versionBad.join('; ') },
      { name: 'build_fresh', ok: buildOk, detail: buildOk ? 'script and meta match src/' : freshBad.join('; ') },
      { name: 'checksums', ok: sumsOk, detail: sumsDetail },
      { name: 'tests', ok: testsOk, detail: testsSkipped ? 'tests skipped' : tests.total ? tests.passed + '/' + tests.total + ' tests passed' + (tests.failed ? ', ' + tests.failed + ' failed' : '') : 'no tests ran' },
      { name: 'readme_truth', ok: readmeOk, detail: readmeOk ? 'README version and test count are current' : readmeBad.join('; ') },
      { name: 'agent_docs', ok: agentDocsOk, detail: agentDocsOk ? 'README, PANEL and SECURITY cover the repo agent' : agentDocsBad.join('; ') },
      { name: 'release_docs', ok: releaseOk, detail: releaseOk ? 'CHANGELOG and research note are current' : releaseBad.join('; ') },
      { name: 'english', ok: englishOk, detail: englishOk ? 'no Spanish leftovers in ' + english.files + ' files' : english.hits.join('; ') },
      { name: 'memory_valid', ok: memoryOk, detail: memoryDetail },
      { name: 'ci_workflows', ok: ciOk, detail: ciDetail },
    ];

    const errors = [];
    const pushError = (msg) => {
      const text = String(msg || '').slice(0, 200);
      if (text && errors.length < 10 && !errors.includes(text)) errors.push(text);
    };
    for (const c of checks) if (!c.ok) pushError(c.name + ': ' + c.detail);
    for (const e of testRun.errors) pushError(e);
    const mem = core.sanitizeMemory(readMemory());
    for (let i = mem.history.length - 1; i >= 0 && errors.length < 10; i -= 1) {
      const h = mem.history[i];
      if (!h.ok) pushError(h.kind + ' (' + h.context + '): ' + h.detail);
    }

    return {
      version,
      tests,
      checks,
      ci: { workflows: ci.workflows, last: ci.last },
      errors: errors.slice(0, 10),
      deps: countDeps(root, pkg),
      timestamp: new Date().toISOString(),
    };
  }

  function ruleList() {
    const check = (obs, name) => core.checkOf(obs, name);
    return [
      (obs) => {
        const c = check(obs, 'version_sync');
        if (!c || c.ok) return null;
        return { kind: 'sync_version', context: 'version', title: 'sync version lines', reason: 'version lines do not match package.json', base: 0.95, expected: 'header and VERSION match package.json' };
      },
      (obs) => {
        const c = check(obs, 'build_fresh');
        if (!c || c.ok) return null;
        return { kind: 'build_bundle', context: 'bundle', title: 'rebuild the userscript', reason: 'the built script or meta is stale', base: 0.9, expected: 'script and meta match src/' };
      },
      (obs) => {
        const c = check(obs, 'memory_valid');
        if (!c || c.ok) return null;
        return { kind: 'repair_memory', context: 'memory', title: 'repair agent memory', reason: 'memory file is missing or invalid', base: 0.85, expected: '.agent/memory.json is valid' };
      },
      (obs) => {
        const c = check(obs, 'checksums');
        if (!c || c.ok) return null;
        return { kind: 'refresh_checksums', context: 'SHA256SUMS.txt', title: 'refresh checksums', reason: 'SHA256SUMS.txt does not match the built files', base: 0.8, expected: 'SHA256SUMS.txt matches the script and meta' };
      },
      (obs) => {
        const c = check(obs, 'readme_truth');
        if (!c || c.ok) return null;
        return { kind: 'fix_readme_truth', context: 'README.md', title: 'fix README version and test count', reason: 'README version or test count is stale', base: 0.7, expected: 'README shows the current version and test count' };
      },
      (obs) => {
        const c = check(obs, 'agent_docs');
        if (!c || c.ok) return null;
        return { kind: 'fix_agent_docs', context: 'docs', title: 'fix agent docs', reason: 'agent docs are missing in README, panel map or security notes', base: 0.65, expected: 'README, PANEL and SECURITY mention the repo agent' };
      },
      (obs) => {
        const c = check(obs, 'release_docs');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'release_docs', title: 'write a check report for release docs', reason: 'release docs are missing', base: 0.4, expected: '.agent/check-report.md lists the missing docs' };
      },
      (obs) => {
        const c = check(obs, 'english');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'english', title: 'write a check report for the English check', reason: 'Spanish leftovers were found', base: 0.4, expected: '.agent/check-report.md lists the lines' };
      },
      (obs) => {
        const c = check(obs, 'tests');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'tests', title: 'write a check report for the tests', reason: 'unit tests failed', base: 0.4, expected: '.agent/check-report.md lists the failing tests' };
      },
      (obs) => {
        const c = check(obs, 'ci_workflows');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'ci_workflows', title: 'write a check report for the CI workflows', reason: 'a CI workflow file is missing', base: 0.4, expected: '.agent/check-report.md lists the missing workflow' };
      },
    ];
  }

  function actionList() {
    return {
      sync_version: () => {
        const pkgPath = path.join(root, 'package.json');
        let pkg;
        try { pkg = JSON.parse(readText(pkgPath)); } catch (_) { pkg = null; }
        const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';
        if (!version) return { ok: false, changed: false, detail: 'package.json has no version' };
        const headerPath = path.join(root, 'src', '000-header.js');
        const keysPath = path.join(root, 'src', '010-update-keys.js');
        const header = readLf(headerPath);
        const keys = readLf(keysPath);
        if (!header || !keys) return { ok: false, changed: false, detail: 'src/000-header.js or src/010-update-keys.js is missing' };
        const nextHeader = /\/\/\s*@version\s+\S+/.test(header)
          ? header.replace(/(\/\/\s*@version\s+)\S+/, '$1' + version)
          : header;
        const nextKeys = /const VERSION = "[^"]+";/.test(keys)
          ? keys.replace(/const VERSION = "[^"]+";/, 'const VERSION = "' + version + '";')
          : keys;
        const changed = nextHeader !== header || nextKeys !== keys;
        if (changed) {
          if (nextHeader !== header) fs.writeFileSync(headerPath, nextHeader);
          if (nextKeys !== keys) fs.writeFileSync(keysPath, nextKeys);
        }
        return { ok: true, changed: changed, detail: changed ? 'synced @version and VERSION to ' + version : 'version lines already match ' + version };
      },
      build_bundle: () => {
        try {
          const res = build.build(root);
          return { ok: true, changed: res.changed, detail: res.changed ? 'rebuilt the script, meta and checksums at ' + res.version : 'build is already current at ' + res.version };
        } catch (err) {
          return { ok: false, changed: false, detail: err && err.message ? err.message : String(err) };
        }
      },
      refresh_checksums: () => {
        const scriptPath = path.join(root, 'slither-wraith.user.js');
        const metaPath = path.join(root, 'slither-wraith.meta.js');
        const sumsPath = path.join(root, 'SHA256SUMS.txt');
        if (!exists(scriptPath) || !exists(metaPath)) return { ok: false, changed: false, detail: 'built files are missing' };
        const sums = build.sumsOf(readLf(scriptPath), readLf(metaPath));
        const current = readLf(sumsPath);
        if (current === sums) return { ok: true, changed: false, detail: 'checksums are already current' };
        fs.writeFileSync(sumsPath, sums);
        return { ok: true, changed: true, detail: 'checksums refreshed' };
      },
      repair_memory: () => {
        const dir = path.dirname(memoryPath);
        fs.mkdirSync(dir, { recursive: true });
        let archived = '';
        if (exists(memoryPath)) {
          let parsed = null;
          let valid = false;
          try {
            parsed = JSON.parse(readLf(memoryPath));
            valid = core.validateMemory(parsed).ok;
          } catch (_) {
            valid = false;
          }
          if (valid) return { ok: true, changed: false, detail: 'memory is already valid' };
          archived = uniqueArchivePath(dir, archiveStamp(), 'memory.archive-');
          fs.copyFileSync(memoryPath, archived);
        }
        fs.writeFileSync(memoryPath, JSON.stringify(core.emptyMemory(), null, 2) + '\n');
        return { ok: true, changed: true, detail: archived ? 'memory archived to ' + path.basename(archived) + ' and reset' : 'memory started' };
      },
      fix_readme_truth: (candidate, actionOptions) => {
        const readmePath = path.join(root, 'README.md');
        if (!exists(readmePath)) return { ok: false, changed: false, detail: 'README.md is missing' };
        let pkg;
        try { pkg = JSON.parse(readText(path.join(root, 'package.json'))); } catch (_) { pkg = null; }
        const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';
        if (!version) return { ok: false, changed: false, detail: 'package.json has no version' };
        let text = readLf(readmePath);
        const before = text;
        const notes = [];
        const nextBadge = text.replace(/Download-v\d+\.\d+\.\d+/g, 'Download-v' + version);
        if (nextBadge !== text) { text = nextBadge; notes.push('version badge'); }
        const nextCurrent = text.replace(/Current version: \*\*[^*]+\*\*/, 'Current version: **' + version + '**');
        if (nextCurrent !== text) { text = nextCurrent; notes.push('current version'); }
        if (!notes.length && !text.includes('Current version: **' + version + '**')) {
          text = text.replace(/^(# .*\n)/, '$1\nCurrent version: **' + version + '**\n');
          notes.push('current version');
        }
        const obs = actionOptions && actionOptions.observation;
        const total = obs && obs.tests ? Number(obs.tests.total) || 0 : 0;
        if (total > 0) {
          const nextCount = text.replace(/(# syntax, version sync and )\d+( unit tests)/, '$1' + total + '$2');
          if (nextCount !== text) { text = nextCount; notes.push('test count'); }
        }
        if (text === before) return { ok: true, changed: false, detail: 'README is already current' };
        fs.writeFileSync(readmePath, text);
        return { ok: true, changed: true, detail: 'README updated: ' + notes.join(', ') };
      },
      fix_agent_docs: () => {
        const readmePath = path.join(root, 'README.md');
        const panelPath = path.join(root, 'docs', 'PANEL.md');
        const securityPath = path.join(root, 'SECURITY.md');
        const notes = [];
        if (exists(readmePath)) {
          const text = readLf(readmePath);
          if (!text.includes('## Repo agent')) {
            fs.writeFileSync(readmePath, text.replace(/\s*$/, '\n\n') + README_AGENT_SECTION);
            notes.push('README Repo agent section');
          }
        }
        if (exists(panelPath)) {
          const text = readLf(panelPath);
          if (!text.includes('sob-agent') || !text.includes('sl.agent')) {
            const next = text.includes('## repo agent line')
              ? text.replace(/\s*$/, '\n\n') + PANEL_AGENT_SECTION.split('\n').slice(2).join('\n')
              : text.replace(/\s*$/, '\n\n') + PANEL_AGENT_SECTION;
            fs.writeFileSync(panelPath, next);
            notes.push('PANEL agent line');
          }
        }
        if (exists(securityPath)) {
          const text = readLf(securityPath);
          if (!text.includes('sl.agent')) {
            fs.writeFileSync(securityPath, text.replace(/\s*$/, '\n\n') + SECURITY_AGENT_LINE);
            notes.push('SECURITY agent note');
          }
        }
        if (!notes.length) return { ok: true, changed: false, detail: 'agent docs are already present' };
        return { ok: true, changed: true, detail: 'agent docs updated: ' + notes.join(', ') };
      },
      write_check_report: (candidate, actionOptions) => {
        const obs = actionOptions && actionOptions.observation;
        const failing = obs && Array.isArray(obs.checks) ? obs.checks.filter((c) => !c.ok) : [];
        if (!failing.length) return { ok: true, changed: false, detail: 'no failing checks' };
        const lines = ['# Check report', '', 'Version: ' + (obs.version || 'unknown'), '', '## Failing checks', ''];
        for (const c of failing) lines.push('- `' + c.name + '`: ' + c.detail);
        const errs = Array.isArray(obs.errors) ? obs.errors : [];
        if (errs.length) {
          lines.push('', '## Recent errors', '');
          for (const e of errs) lines.push('- ' + e);
        }
        lines.push('');
        const content = lines.join('\n');
        const current = readLf(reportPath);
        if (current === content) return { ok: true, changed: false, detail: 'check report is already current' };
        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, content);
        return { ok: true, changed: true, detail: 'check report written for ' + failing.length + ' failing check' + (failing.length === 1 ? '' : 's') };
      },
    };
  }

  const agent = core.createAgent({
    now: () => new Date().toISOString(),
    readMemory,
    writeMemory,
    observe,
    rules: ruleList(),
    actions: actionList(),
  });

  return Object.assign({ agent, root, memoryPath }, agent);
}

function archiveMemory(root) {
  const dir = path.join(root, '.agent');
  const memoryPath = path.join(dir, 'memory.json');
  fs.mkdirSync(dir, { recursive: true });
  let archived = '';
  if (exists(memoryPath)) {
    archived = uniqueArchivePath(dir, archiveStamp(), 'memory.archive-');
    fs.copyFileSync(memoryPath, archived);
  }
  fs.writeFileSync(memoryPath, JSON.stringify(core.emptyMemory(), null, 2) + '\n');
  return { archived: archived ? path.relative(root, archived).split(path.sep).join('/') : '', memory: core.emptyMemory() };
}

function printStatus(summary) {
  const pct = summary.tries > 0 ? Math.round((summary.wins / summary.tries) * 100) : 0;
  console.log('agent: hit rate ' + pct + '% (' + summary.wins + '/' + summary.tries + ') \u00b7 ' + summary.blocked.length + ' blocked');
  const kinds = Object.keys(summary.per_kind || {});
  if (!kinds.length) console.log('kinds: none yet');
  else {
    console.log('kinds:');
    for (const kind of kinds) {
      const s = summary.per_kind[kind];
      console.log('  ' + kind + ': ' + s.wins + '/' + s.tries + ' wins, rate ' + Math.round(s.rate * 100) + '%');
    }
  }
  if (summary.last) {
    const h = summary.last;
    console.log('last: ' + h.ts + ' ' + h.kind + ' (' + h.context + ') ' + (h.ok ? 'ok' : 'failed') + ' \u00b7 ' + h.detail);
  } else {
    console.log('last: none yet');
  }
  if (summary.blocked && summary.blocked.length) {
    console.log('blocked:');
    for (const b of summary.blocked) console.log('  ' + b.kind + ' (' + b.context + ') failed ' + b.failures + ' times since ' + b.since);
  }
}

function usage() {
  return [
    'usage: node tools/agent-cli.mjs <command> [options]',
    '',
    'commands:',
    '  run [--dry-run] [--json]   one cycle: observe, decide, act, learn',
    '  status [--json]            memory summary: hit rate, per-kind stats, blocked, last result',
    '  reset-memory [--json]      archive memory and start fresh',
    '',
    'options:',
    '  --root <dir>               run against another checkout (tests)',
    '  --no-tests                 skip the unit test run in observe',
    '  --offline                  skip the gh CI lookup',
  ].join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const args = [];
  let rootArg = '';
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--root') {
      rootArg = argv[i + 1] || '';
      i += 1;
    } else if (a.startsWith('--root=')) {
      rootArg = a.slice('--root='.length);
    } else {
      args.push(a);
    }
  }
  const command = args[0] || 'help';
  const json = args.includes('--json');
  const dryRun = args.includes('--dry-run');
  const skipTests = args.includes('--no-tests');
  const skipCi = args.includes('--offline');
  const root = rootArg ? path.resolve(process.cwd(), rootArg) : REPO_ROOT;
  if (!exists(root)) {
    console.error('agent: root not found: ' + root);
    process.exit(1);
  }

  if (command === 'help' || command === '--help' || command === '-h') {
    console.log(usage());
    return;
  }
  if (command === 'reset-memory') {
    const res = archiveMemory(root);
    if (json) console.log(JSON.stringify(res, null, 2));
    else console.log(res.archived ? 'agent: memory archived to ' + res.archived + ' and reset' : 'agent: memory reset');
    return;
  }
  if (command === 'status') {
    const node = createNodeAgent(root, { skipTests, skipCi });
    const summary = node.status();
    if (json) console.log(JSON.stringify(summary, null, 2));
    else printStatus(summary);
    return;
  }
  if (command === 'run') {
    const node = createNodeAgent(root, { skipTests, skipCi });
    const report = node.run_cycle({ dryRun, skipTests, skipCi });
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(report.report_line);
      if (report.dry_run) {
        console.log('dry run: no files changed' + (report.chosen ? ' \u00b7 would run ' + report.chosen.kind + ' (' + report.chosen.context + ')' : ' \u00b7 nothing to do'));
      } else if (report.result) {
        console.log('result: ' + (report.result.ok ? 'ok' : 'failed') + ' \u00b7 ' + (report.result.changed ? 'changed' : 'no change') + ' \u00b7 ' + report.result.detail);
      } else {
        console.log('result: nothing to do');
      }
    }
    return;
  }
  console.error('agent: unknown command ' + command);
  console.error(usage());
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === CLI_PATH) {
  main();
}
