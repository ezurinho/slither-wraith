'use strict';

// Round 6.85: the repo agent keeps improving. These tests prove the last ok
// and last fail detail per scope, the package_meta check with fix_package_meta,
// the research_notes index check, the clean fixture cycle with 35 checks, the
// status detail lines, the real repo copy cycle and the browser adapter.
// Every test is offline: no live game, no network, no gh call.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const core = require('../src/agent.js');
const build = require('../tools/build.js');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const CLI = path.join(root, 'tools', 'agent-cli.mjs');
const DOT = '\u00b7';
const NOW = '2026-12-30T12:00:00.000Z';

/* ---------------- core tests ---------------- */

test('core: lastOutcomeDetails finds newest ok and fail detail and cuts to 160 chars', () => {
  let mem = core.emptyMemory();
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: 'first fail' }, NOW);
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: true, detail: 'first win' }, NOW);
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: 'second fail' }, NOW);
  assert.deepEqual(core.lastOutcomeDetails(mem.history, 'k', 'c'), { ok: 'first win', fail: 'second fail' });
  assert.deepEqual(core.lastOutcomeDetails(mem.history, 'k', null), { ok: 'first win', fail: 'second fail' });
  assert.deepEqual(core.lastOutcomeDetails(mem.history, 'k', 'other'), { ok: '', fail: '' });
  assert.deepEqual(core.lastOutcomeDetails([], 'k', 'c'), { ok: '', fail: '' });
  let long = core.emptyMemory();
  long = core.applyOutcome(long, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: 'x'.repeat(300) }, NOW);
  long = core.applyOutcome(long, { kind: 'k', context: 'c', score: 0.5 }, { ok: true, detail: 'y'.repeat(300) }, NOW);
  const cut = core.lastOutcomeDetails(long.history, 'k', 'c');
  assert.equal(cut.ok.length, 160, 'the ok detail is cut at 160 chars');
  assert.equal(cut.fail.length, 160, 'the fail detail is cut at 160 chars');
  assert.equal(cut.ok, 'y'.repeat(160));
  assert.equal(cut.fail, 'x'.repeat(160));
});

test('core: summarize adds last_ok_detail and last_fail_detail per kind and context', () => {
  let mem = core.emptyMemory();
  mem = core.applyOutcome(mem, { kind: 'fix', context: 'a', score: 0.5 }, { ok: true, detail: 'a fixed' }, '2026-12-30T11:00:00.000Z');
  mem = core.applyOutcome(mem, { kind: 'fix', context: 'a', score: 0.5 }, { ok: false, detail: 'a broke' }, '2026-12-30T12:00:00.000Z');
  mem = core.applyOutcome(mem, { kind: 'fix', context: 'b', score: 0.5 }, { ok: true, detail: 'b fixed' }, '2026-12-30T13:00:00.000Z');
  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.per_kind.fix.last_ok_detail, 'b fixed');
  assert.equal(sum.per_kind.fix.last_fail_detail, 'a broke');
  assert.equal(sum.per_kind.fix.contexts.a.last_ok_detail, 'a fixed');
  assert.equal(sum.per_kind.fix.contexts.a.last_fail_detail, 'a broke');
  assert.equal(sum.per_kind.fix.contexts.b.last_ok_detail, 'b fixed');
  assert.equal(sum.per_kind.fix.contexts.b.last_fail_detail, '');
  assert.deepEqual(core.summarize(core.emptyMemory(), false, NOW).per_kind, {}, 'empty memory keeps no kinds');
});

test('core: last details keep the newest outcome and empty details stay empty', () => {
  let mem = core.emptyMemory();
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: 'old miss' }, NOW);
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: 'new miss' }, NOW);
  mem = core.applyOutcome(mem, { kind: 'k', context: 'c', score: 0.5 }, { ok: true, detail: 'fixed it' }, NOW);
  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.per_kind.k.last_ok_detail, 'fixed it');
  assert.equal(sum.per_kind.k.last_fail_detail, 'new miss', 'a later win keeps the newest failure detail');
  let bare = core.emptyMemory();
  bare = core.applyOutcome(bare, { kind: 'k', context: 'c', score: 0.5 }, { ok: false, detail: '' }, NOW);
  const sum2 = core.summarize(bare, false, NOW);
  assert.equal(sum2.per_kind.k.last_fail_detail, '', 'an empty detail stays empty');
  assert.equal(sum2.per_kind.k.last_ok_detail, '');
  assert.equal(sum2.per_kind.k.contexts.c.last_fail_detail, '');
  assert.equal(sum2.per_kind.k.contexts.c.last_ok_detail, '');
});

/* ---------------- CLI tests ---------------- */

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    const src = path.join(from, name);
    const dst = path.join(to, name);
    const st = fs.statSync(src);
    if (st.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent685-'));
  for (const name of ['package.json', 'README.md', 'CHANGELOG.md', 'SECURITY.md', '.gitignore', 'slither-wraith.user.js', 'slither-wraith.meta.js', 'SHA256SUMS.txt']) {
    fs.copyFileSync(path.join(root, name), path.join(dir, name));
  }
  copyDir(path.join(root, 'src'), path.join(dir, 'src'));
  copyDir(path.join(root, 'tools'), path.join(dir, 'tools'));
  copyDir(path.join(root, '.github'), path.join(dir, '.github'));
  fs.mkdirSync(path.join(dir, 'docs', 'research'), { recursive: true });
  fs.copyFileSync(path.join(root, 'docs', 'PANEL.md'), path.join(dir, 'docs', 'PANEL.md'));
  fs.mkdirSync(path.join(dir, 'docs', 'renders'), { recursive: true });
  fs.copyFileSync(path.join(root, 'docs', 'renders', 'page-1920x1080-carbon.png'), path.join(dir, 'docs', 'renders', 'page-1920x1080-carbon.png'));
  for (const name of fs.readdirSync(path.join(root, 'docs', 'research')).filter((n) => n.endsWith('.md'))) {
    fs.copyFileSync(path.join(root, 'docs', 'research', name), path.join(dir, 'docs', 'research', name));
  }
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tests', 'sample.test.js'), "'use strict';\nconst test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('one', () => assert.equal(1 + 1, 2));\ntest('two', () => assert.equal(2 + 2, 4));\n");
  build.build(dir);
  return dir;
}

function fixtureReadmeCount(dir, count) {
  const file = path.join(dir, 'README.md');
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.replace(/(# syntax, version sync and )\d+( unit tests)/, '$1' + count + '$2'));
}

function seedMemory(dir) {
  fs.mkdirSync(path.join(dir, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.agent', 'memory.json'), JSON.stringify(core.emptyMemory(), null, 2) + '\n');
}

function writeMemoryFile(dir, mem) {
  fs.mkdirSync(path.join(dir, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
}

function readMemoryFile(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8'));
}

function runCli(dir, args) {
  const res = spawnSync(process.execPath, [CLI, ...args, '--root', dir], {
    cwd: root,
    encoding: 'utf8',
    env: Object.assign({}, process.env, { AGENT_OFFLINE: '1' }),
    windowsHide: true,
    timeout: 60000,
  });
  assert.equal(res.status, 0, 'cli exit ' + res.status + ': ' + (res.stderr || res.stdout));
  return res;
}

function runJson(dir, args) {
  const res = runCli(dir, [...args, '--json']);
  try {
    return JSON.parse(res.stdout);
  } catch (err) {
    throw new Error('cli output is not JSON: ' + res.stdout + '\n' + res.stderr);
  }
}

test('cli: package_meta catches stale fields and fix_package_meta repairs them', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const edited = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    edited.name = 'wrong-name';
    edited.license = 'Apache-2.0';
    edited.author = 'someone';
    edited.repository.type = 'hg';
    edited.repository.url = 'git+https://github.com/x/y.git';
    edited.engines.node = '>=18';
    edited.private = false;
    fs.writeFileSync(pkgPath, JSON.stringify(edited, null, 2) + '\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'package_meta');
    assert.equal(c1.ok, false);
    assert.equal(c1.fixable, true);
    for (const issue of ['name is not slither-wraith', 'license is not MIT', 'author is not ezurinho', 'repository type is not git', 'repository url is not git+https://github.com/ezurinho/slither-wraith.git', 'engines.node is not >=22', 'private is not true']) {
      assert.ok(c1.detail.includes(issue), c1.detail);
      assert.ok(c1.issues.includes(issue), 'issues carry ' + issue);
    }
    assert.equal(r1.chosen.kind, 'fix_package_meta');
    assert.equal(r1.chosen.context, 'package.json');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    for (const field of ['name', 'license', 'author', 'repository type', 'repository url', 'engines.node', 'private']) {
      assert.ok(r1.result.detail.includes(field), r1.result.detail);
    }
    const fixed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    assert.equal(fixed.name, 'slither-wraith');
    assert.equal(fixed.license, 'MIT');
    assert.equal(fixed.author, 'ezurinho');
    assert.equal(fixed.repository.type, 'git');
    assert.equal(fixed.repository.url, 'git+https://github.com/ezurinho/slither-wraith.git');
    assert.equal(fixed.engines.node, '>=22');
    assert.equal(fixed.private, true);
    assert.equal(fs.readFileSync(pkgPath, 'utf8'), JSON.stringify(fixed, null, 2) + '\n', 'package.json keeps the 2 space JSON style');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed package.json is clean');
    const c2 = r2.observation.checks.find((c) => c.name === 'package_meta');
    assert.equal(c2.ok, true, c2.detail);
    assert.equal(c2.detail, 'package.json metadata is current');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: package_meta reports an unreadable package.json', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const clean = fs.readFileSync(pkgPath, 'utf8');
    fs.writeFileSync(pkgPath, '{bad json');
    const r1 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = r1.observation.checks.find((c) => c.name === 'package_meta');
    assert.equal(c1.ok, false);
    assert.equal(c1.detail, 'package.json is not valid JSON');
    assert.equal(c1.fixable, false);
    assert.deepEqual(c1.issues, []);
    fs.writeFileSync(pkgPath, '[]\n');
    const r2 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c2 = r2.observation.checks.find((c) => c.name === 'package_meta');
    assert.equal(c2.ok, false);
    assert.equal(c2.detail, 'package.json is not a JSON object');
    assert.equal(c2.fixable, false);
    fs.writeFileSync(pkgPath, clean);
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.chosen, null, 'the restored package.json is clean');
    assert.equal(r3.observation.checks.find((c) => c.name === 'package_meta').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: research_notes catches a missing note, a bad name and a note without its version', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r0 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r0.chosen, null, 'the clean fixture has nothing to do');
    const c0 = r0.observation.checks.find((c) => c.name === 'research_notes');
    assert.equal(c0.ok, true, c0.detail);
    assert.ok(c0.detail.includes('recent research notes match the CHANGELOG'), c0.detail);

    const notePath = path.join(dir, 'docs', 'research', 'round-6.80.0.md');
    const cleanNote = fs.readFileSync(notePath, 'utf8');
    fs.rmSync(notePath);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'research_notes');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('docs/research/round-6.80.0.md is missing'), c1.detail);
    assert.equal(r1.observation.checks.find((c) => c.name === 'docs_research').ok, true, 'the newest 3 notes are still there');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'research_notes');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('research_notes'));
    assert.ok(report.includes('docs/research/round-6.80.0.md is missing'));
    fs.writeFileSync(notePath, cleanNote);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the restored note is clean');

    const badPath = path.join(dir, 'docs', 'research', 'round-foo.md');
    fs.writeFileSync(badPath, '# Round foo\n');
    const r3 = runJson(dir, ['run', '--no-tests']);
    const c3 = r3.observation.checks.find((c) => c.name === 'research_notes');
    assert.equal(c3.ok, false);
    assert.ok(c3.detail.includes('docs/research/round-foo.md has a bad name'), c3.detail);
    assert.equal(r3.chosen.kind, 'write_check_report');
    assert.equal(r3.chosen.context, 'research_notes');
    fs.rmSync(badPath);
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen, null, 'the removed bad note is clean');

    fs.writeFileSync(notePath, cleanNote.split('6.80.0').join('6.80'));
    const r5 = runJson(dir, ['run', '--no-tests']);
    const c5 = r5.observation.checks.find((c) => c.name === 'research_notes');
    assert.equal(c5.ok, false);
    assert.ok(c5.detail.includes('docs/research/round-6.80.0.md does not name 6.80.0'), c5.detail);
    assert.equal(r5.chosen.kind, 'write_check_report');
    assert.equal(r5.chosen.context, 'research_notes');
    fs.writeFileSync(notePath, cleanNote);
    const r6 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r6.chosen, null, 'the restored note names its version again');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a clean fixture passes all 35 checks and caches tests', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to do');
    assert.equal(r1.observation.checks.length, 35);
    for (const c of r1.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['package_meta', 'research_notes', 'docs_research', 'release_docs', 'changelog_format', 'check_workflow', 'tool_paths', 'workflow_concurrency', 'gitignore']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(checks.package_meta.detail, 'package.json metadata is current');
    assert.ok(checks.research_notes.detail.includes('recent research notes match the CHANGELOG'));
    assert.equal(r1.chosen_margin, 0);
    assert.equal(r1.chosen_explore_scale, 0);
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.test_cache.total, 2);
    assert.equal(mem1.last_observation.checks_ok, 35);
    assert.equal(core.validateMemory(mem1).ok, true);
    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true);
    assert.equal(r2.observation.tests.ms, 0);
    const mem2 = readMemoryFile(dir);
    assert.equal(mem2.last_observation.checks_ms, mem2.last_observation.ms);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status prints the last ok and last fail detail', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: true, detail: 'README updated: badge' }, '2026-12-29T20:00:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: false, detail: 'README count is not 700' }, '2026-12-29T20:05:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:10:00.000Z');
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.per_kind.fix_readme_truth.last_ok_detail, 'README updated: badge');
    assert.equal(json.per_kind.fix_readme_truth.last_fail_detail, 'README count is not 700');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].last_ok_detail, 'README updated: badge');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].last_fail_detail, 'README count is not 700');
    assert.equal(json.per_kind.repair_memory.last_ok_detail, 'memory started');
    assert.equal(json.per_kind.repair_memory.last_fail_detail, '');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('last ok 2026-12-29 20:00 (README updated: badge)'), text);
    assert.ok(text.includes('last fail 2026-12-29 20:05 (README count is not 700)'), text);
    assert.ok(text.includes('last ok 2026-12-29 20:10 (memory started)'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: dry-run report shows chosen_margin and chosen_explore_scale for package_meta', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const edited = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    edited.license = 'BSD-3-Clause';
    const staleText = JSON.stringify(edited, null, 2) + '\n';
    fs.writeFileSync(pkgPath, staleText);

    const rep = runJson(dir, ['run', '--no-tests', '--dry-run']);
    assert.equal(rep.dry_run, true);
    assert.equal(rep.result, null);
    assert.equal(rep.observation.checks.length, 35);
    assert.equal(rep.chosen.kind, 'fix_package_meta');
    assert.equal(rep.chosen.context, 'package.json');
    assert.equal(rep.chosen_explore_scale, 1, 'an untried scope keeps the plain explore scale');
    assert.ok(rep.chosen_margin > 0, 'the fix rule leads the report rule');
    assert.ok(rep.chosen_margin < rep.chosen_ucb, 'the report rule is the runner-up');
    assert.equal(fs.readFileSync(pkgPath, 'utf8'), staleText, 'the dry run leaves package.json alone');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy passes the new checks and fixes a stale README badge', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent685-repo-'));
  try {
    fs.cpSync(root, dir, {
      recursive: true,
      filter: (src) => {
        const top = path.relative(root, src).split(path.sep)[0];
        return !['.git', '.agent', 'node_modules'].includes(top);
      },
    });
    seedMemory(dir);
    const readmePath = path.join(dir, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8');
    const stale = readme
      .replace('Download-v' + VERSION + '-', 'Download-v6.84.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.84.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.package_meta.ok, true, c1.package_meta.detail);
    assert.equal(c1.research_notes.ok, true, c1.research_notes.detail);
    assert.equal(c1.docs_research.ok, true, c1.docs_research.detail);
    assert.equal(c1.changelog_format.ok, true, c1.changelog_format.detail);
    assert.equal(c1.check_workflow.ok, true, c1.check_workflow.detail);
    assert.equal(c1.tool_paths.ok, true, c1.tool_paths.detail);
    assert.equal(c1.readme_truth.ok, false);
    assert.ok(c1.readme_truth.detail.includes('current version is not ' + VERSION));
    assert.equal(r1.chosen.kind, 'fix_readme_truth');
    assert.equal(r1.chosen.context, 'README.md');
    assert.equal(r1.chosen_explore_scale, 1);
    assert.ok(r1.chosen_margin > 0);
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'nothing to do on the clean repo copy');
    assert.equal(r2.chosen_margin, 0);
    assert.equal(r2.chosen_explore_scale, 0);
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core keeps report fields and status details', () => {
  const saved = {
    localStorage: globalThis.localStorage,
    document: globalThis.document,
    performance: globalThis.performance,
    S: globalThis.S,
    VERSION: globalThis.VERSION,
  };
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.document = { body: { children: [{ className: 'sob-panel' }, { className: 'sob-hud' }] } };
  globalThis.performance = { now: () => 1000 };
  globalThis.S = { log: [] };
  globalThis.VERSION = VERSION;
  try {
    const adapter = core.makeBrowserAdapter();
    const agent = core.createAgent(adapter);
    const rep = agent.run_cycle();
    assert.equal(rep.chosen.kind, 'repair_memory');
    assert.ok(rep.chosen_margin > 0, 'the first cycle reports a positive margin');
    assert.equal(rep.chosen_explore_scale, 1, 'the first cycle reports the plain explore scale');
    const status = agent.status();
    assert.equal(status.explore_scale, 0.75, 'one win out of one try lowers the overall bonus');
    assert.equal(status.per_kind.repair_memory.last_ok_detail, 'memory started');
    assert.equal(status.per_kind.repair_memory.last_fail_detail, '');
    assert.equal(status.per_kind.repair_memory.contexts.memory.last_ok_detail, 'memory started');
    assert.equal(core.validateMemory(JSON.parse(globalThis.localStorage.getItem('sl.agent'))).ok, true);
    const idle = agent.run_cycle();
    assert.equal(idle.chosen, null);
    assert.equal(idle.chosen_margin, 0);
    assert.equal(idle.chosen_explore_scale, 0);
    assert.equal(idle.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

/* ---------------- build and docs tests ---------------- */

test('the userscript carries 6.87.0 and the new agent tokens', () => {
  assert.equal(VERSION, '6.87.0');
  assert.ok(source.includes('// @version      6.87.0'));
  assert.ok(source.includes('const VERSION = "6.87.0";'));
  assert.ok(meta.includes('// @version      6.87.0'));
  const assembled = build.assemble();
  const agentAt = assembled.indexOf('var SlitherWraithAgentCore = (function () {');
  const bootAt = assembled.indexOf('/* ---------------- boot ---------------- */');
  assert.ok(agentAt > 0 && bootAt > agentAt, 'agent.js is joined before boot');
  for (const token of ['lastOutcomeDetails', 'last_ok_detail', 'last_fail_detail', 'BLOCK_DETAIL_MAX', 'chosen_margin']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['package_meta', 'fix_package_meta', 'research_notes', 'scanResearchNotes', 'last_ok_detail', 'last_fail_detail']) {
    assert.ok(cliText.includes(token), 'the CLI carries ' + token);
  }
  assert.ok(!/gradient\(/.test(source), 'the agent line adds no gradients');
});

test('cli: fix_package_meta adds missing fields and keeps the JSON style', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const original = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const slim = { version: original.version, description: original.description, scripts: original.scripts };
    fs.writeFileSync(pkgPath, JSON.stringify(slim, null, 2) + '\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'package_meta');
    assert.equal(c1.ok, false);
    for (const issue of ['name is not slither-wraith', 'license is not MIT', 'author is not ezurinho', 'repository is missing', 'engines is missing', 'private is not true']) {
      assert.ok(c1.detail.includes(issue), c1.detail);
    }
    assert.equal(r1.chosen.kind, 'fix_package_meta');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const fixed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    assert.equal(fixed.name, 'slither-wraith');
    assert.equal(fixed.license, 'MIT');
    assert.equal(fixed.author, 'ezurinho');
    assert.equal(fixed.repository.type, 'git');
    assert.equal(fixed.repository.url, 'git+https://github.com/ezurinho/slither-wraith.git');
    assert.equal(fixed.engines.node, '>=22');
    assert.equal(fixed.private, true);
    assert.equal(fixed.version, original.version, 'the version is left alone');
    assert.equal(fixed.description, original.description, 'the description is left alone');
    assert.deepEqual(fixed.scripts, original.scripts, 'the scripts are left alone');
    assert.equal(fs.readFileSync(pkgPath, 'utf8'), JSON.stringify(fixed, null, 2) + '\n', 'package.json keeps the 2 space JSON style');
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the repaired package.json is clean');
    assert.equal(r2.observation.checks.find((c) => c.name === 'package_meta').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the docs describe the 6.87.0 agent checks, learning and real run', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.87.0.md'), 'utf8');
  assert.ok(readme.includes('6.87.0'), 'README names 6.87.0');
  assert.ok(readme.includes('## Repo agent'), 'README has the Repo agent section');
  for (const term of ['package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const line7 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  const line9 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const clean9 = 'agent: nothing to do ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const line10 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const clean10 = 'agent: nothing to do ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const line11 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  const clean11 = 'agent: nothing to do ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  const line12 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (12/12) ' + DOT + ' 0 blocked';
  const clean12 = 'agent: nothing to do ' + DOT + ' hit rate 100% (12/12) ' + DOT + ' 0 blocked';
  const line13 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (13/13) ' + DOT + ' 0 blocked';
  const clean13 = 'agent: nothing to do ' + DOT + ' hit rate 100% (13/13) ' + DOT + ' 0 blocked';
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (14/14) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (14/14) ' + DOT + ' 0 blocked';
  for (const line of [line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, realLine, cleanLine]) {
    assert.ok(readme.includes(line), 'README shows ' + line);
  }
  for (const term of ['package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.85 real run line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', 'line_endings', 'fix_line_endings', 'secrets', 'changelog_entry', 'ci_cache', '30 minutes', '10 minutes', 'cooldown', 'confidence', 'source_layout', 'fix_source_layout', 'ci_pins', 'UCB', 'time_rate', 'time-aware', 'read once per cycle', '3 day half-life', 'cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', 'Wilson', 'userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'caution fades', 'docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.84.0.md')), 'the 6.84.0 note is kept');
});
