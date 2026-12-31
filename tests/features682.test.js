'use strict';

// Round 6.82: the repo agent keeps improving. These tests prove the adaptive
// exploration scale, last_ok and last_fail in status, the new checks
// (tool_paths, release_workflow), the new action (fix_docs_links), the clean
// fixture cycle with 35 checks, the real repo copy cycle and the browser
// adapter. Every test is offline: no live game, no network, no gh call.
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

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || NOW);
}

/* ---------------- core tests ---------------- */

test('core: explore scale adapts the UCB bonus to the hit rate', () => {
  assert.equal(core.EXPLORE_SPREAD, 0.5);
  assert.equal(core.exploreScale(core.emptyMemory()), 1, 'no tries keeps the plain bonus');
  let losses = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) losses = outcome(losses, 'other', 'c', false, NOW);
  let wins = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) wins = outcome(wins, 'other', 'c', true, NOW);
  let half = core.emptyMemory();
  for (let i = 0; i < 2; i += 1) {
    half = outcome(half, 'other', 'c', true, NOW);
    half = outcome(half, 'other', 'c', false, NOW);
  }
  assert.equal(core.exploreScale(losses), 1.25, 'no wins explores more');
  assert.equal(core.exploreScale(wins), 0.75, 'all wins exploits more');
  assert.equal(core.exploreScale(half), 1, 'a 50% hit rate keeps the plain bonus');

  const cand = { kind: 'fresh', context: 'c', base: 0.7, score: 0.4 };
  const plain = 0.1 * 0.7 * Math.sqrt(Math.log(4 + 2) / 1);
  const lowBonus = core.ucbBonus(cand, losses, NOW);
  const highBonus = core.ucbBonus(cand, wins, NOW);
  assert.ok(Math.abs(lowBonus - plain * 1.25) < 1e-12, 'the low hit rate bonus is 1.25 times the plain bonus');
  assert.ok(Math.abs(highBonus - plain * 0.75) < 1e-12, 'the high hit rate bonus is 0.75 times the plain bonus');
  assert.ok(lowBonus > highBonus, 'misses make the agent explore more');
  assert.ok(Math.abs(core.ucbScore(cand, losses, NOW) - (cand.score + lowBonus)) < 1e-12, 'ucbScore uses the scaled bonus');

  const list = core.rankCandidates({}, losses, [
    () => ({ kind: 'fresh', context: 'c', title: 'fresh action', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'other', context: 'c', title: 'other action', reason: 'r', base: 0.55, expected: 'e' }),
  ]);
  const picked = core.pickAllowed(list, losses, NOW);
  assert.equal(picked.explore_scale, 1.25, 'the pick reports the explore scale');
  assert.equal(picked.candidate.kind, 'fresh', 'the untried action goes first after misses');
  assert.equal(core.summarize(losses, false, NOW).explore_scale, 1.25);
  assert.equal(core.summarize(core.emptyMemory(), false, NOW).explore_scale, 1);
});

test('core: summarize adds last_ok, last_fail and explore_scale', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, '2026-12-30T09:00:00.000Z');
  mem = outcome(mem, 'fix', 'a', false, '2026-12-30T10:00:00.000Z');
  mem = outcome(mem, 'fix', 'a', true, '2026-12-30T11:00:00.000Z');
  mem = outcome(mem, 'fix', 'b', false, '2026-12-30T12:00:00.000Z');
  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.per_kind.fix.last_ok, '2026-12-30T11:00:00.000Z');
  assert.equal(sum.per_kind.fix.last_fail, '2026-12-30T12:00:00.000Z');
  assert.equal(sum.per_kind.fix.contexts.a.last_ok, '2026-12-30T11:00:00.000Z');
  assert.equal(sum.per_kind.fix.contexts.a.last_fail, '2026-12-30T10:00:00.000Z');
  assert.equal(sum.per_kind.fix.contexts.b.last_ok, '');
  assert.equal(sum.per_kind.fix.contexts.b.last_fail, '2026-12-30T12:00:00.000Z');
  assert.equal(sum.explore_scale, 1, 'two wins and two losses keep the plain bonus');
  assert.deepEqual(core.lastOutcomeTimes(mem.history, 'fix', null), { ok: '2026-12-30T11:00:00.000Z', fail: '2026-12-30T12:00:00.000Z' });
  assert.deepEqual(core.lastOutcomeTimes([], 'fix', 'a'), { ok: '', fail: '' });
  const empty = core.summarize(core.emptyMemory(), false, NOW);
  assert.equal(empty.explore_scale, 1);
  assert.deepEqual(empty.per_kind, {});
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent682-'));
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

test('cli: tool_paths reports missing tool files in docs, workflows and scripts', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r0 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r0.chosen, null, 'the clean fixture has nothing to do');
    const c0 = r0.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c0.ok, true, c0.detail);
    assert.ok(c0.detail.includes('tool paths'), c0.detail);

    const readmePath = path.join(dir, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, readme + '\nRun `node tools/missing-tool.js` to check.\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('README.md: tools/missing-tool.js is missing'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'tool_paths');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('tools/missing-tool.js'));
    fs.writeFileSync(readmePath, readme);

    const pkgPath = path.join(dir, 'package.json');
    const edited = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    edited.scripts.lint = 'node tools/lint.js';
    fs.writeFileSync(pkgPath, JSON.stringify(edited, null, 2) + '\n');
    const r2 = runJson(dir, ['run', '--no-tests']);
    const c2 = r2.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c2.ok, false);
    assert.ok(c2.detail.includes('package.json script lint: tools/lint.js is missing'), c2.detail);
    assert.equal(r2.chosen.kind, 'write_check_report');
    assert.equal(r2.chosen.context, 'tool_paths');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: release_workflow reports missing release steps or assets', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const relPath = path.join(dir, '.github', 'workflows', 'release.yml');
    const clean = fs.readFileSync(relPath, 'utf8');
    const r0 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r0.chosen, null, 'the clean fixture has nothing to do');
    const c0 = r0.observation.checks.find((c) => c.name === 'release_workflow');
    assert.equal(c0.ok, true, c0.detail);

    const broken = clean.replace('gh release upload', 'gh release list').replace('slither-wraith.meta.js \\\n', '');
    assert.notEqual(broken, clean, 'the workflow changed');
    fs.writeFileSync(relPath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'release_workflow');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('release.yml has no asset upload'), c1.detail);
    assert.ok(c1.detail.includes('release.yml has no meta asset'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'release_workflow');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('release_workflow'));

    fs.writeFileSync(relPath, clean);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed workflow is clean');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: docs_links and fix_docs_links repair a moved doc file', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const oldRender = path.join(dir, 'docs', 'renders', 'page-1920x1080-carbon.png');
    const movedDir = path.join(dir, 'docs', 'renders', 'screens');
    fs.mkdirSync(movedDir, { recursive: true });
    fs.renameSync(oldRender, path.join(movedDir, 'page-1920x1080-carbon.png'));
    const researchPath = path.join(dir, 'docs', 'research', 'round-6.87.0.md');
    const research = fs.readFileSync(researchPath, 'utf8');
    fs.writeFileSync(researchPath, research + '\nSee [the panel map](PANEL.md) for the panel line.\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'docs_links');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('README.md:7: docs/renders/page-1920x1080-carbon.png is missing'), c1.detail);
    assert.ok(c1.detail.includes('docs/research/round-6.87.0.md:'), c1.detail);
    assert.equal(c1.broken.length, 2);
    assert.equal(c1.broken[0].next, 'docs/renders/screens/page-1920x1080-carbon.png');
    assert.equal(c1.broken[1].next, '../PANEL.md');
    assert.equal(r1.chosen.kind, 'fix_docs_links');
    assert.equal(r1.chosen.context, 'docs');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('fixed 2 doc links'), r1.result.detail);
    const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    assert.ok(readme.includes('(docs/renders/screens/page-1920x1080-carbon.png)'), 'the README link points to the moved file');
    assert.ok(fs.readFileSync(researchPath, 'utf8').includes('](../PANEL.md)'), 'the research link points to the panel doc');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed docs are clean');
    assert.equal(r2.observation.checks.find((c) => c.name === 'docs_links').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: docs_links reports a broken link with no matching file', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const clean = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, clean + '\nSee [the lost page](docs/lost-page.md).\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'docs_links');
    assert.equal(c1.ok, false);
    assert.equal(c1.broken.length, 1);
    assert.equal(c1.broken[0].next, '', 'no file has that name');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'docs_links');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('docs/lost-page.md is missing'));
    assert.ok(fs.readFileSync(readmePath, 'utf8').includes('docs/lost-page.md'), 'the README is left alone');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a clean fixture passes all 35 checks, caches tests and shows explore and last times', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to do');
    assert.equal(r1.observation.checks.length, 35);
    for (const c of r1.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['tool_paths', 'release_workflow', 'changelog_format', 'check_workflow', 'docs_research', 'package_meta', 'research_notes', 'workflow_concurrency', 'gitignore']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.test_cache.total, 2);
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

test('cli: a real repo copy fixes a stale README badge and then finds nothing to do', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent682-repo-'));
  try {
    fs.cpSync(root, dir, {
      recursive: true,
      filter: (src) => {
        const top = path.relative(root, src).split(path.sep)[0];
        return !['.git', '.agent', 'node_modules'].includes(top);
      },
    });
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8');
    const stale = readme
      .replace('Download-v' + VERSION + '-', 'Download-v6.81.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.81.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.tool_paths.ok, true, c1.tool_paths.detail);
    assert.equal(c1.release_workflow.ok, true, c1.release_workflow.detail);
    assert.equal(c1.docs_links.ok, true, c1.docs_links.detail);
    assert.equal(c1.readme_truth.ok, false);
    assert.ok(c1.readme_truth.detail.includes('current version is not ' + VERSION));
    assert.equal(r1.chosen.kind, 'fix_readme_truth');
    assert.equal(r1.chosen.context, 'README.md');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'nothing to do on the clean repo copy');
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status shows explore_scale, last_ok and last_fail', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    for (let i = 0; i < 3; i += 1) mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: true, detail: 'README fixed' }, '2026-12-29T20:00:0' + i + '.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: false, detail: 'no count' }, '2026-12-29T20:05:00.000Z');
    mem.blocked = [{ kind: 'build_bundle', context: 'bundle', failures: 2, since: '2026-12-29T10:00:00.000Z', until: '2099-01-01T00:00:00.000Z' }];
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.explore_scale, 0.875, 'three wins and one loss lower the bonus');
    assert.equal(json.per_kind.fix_readme_truth.last_ok, '2026-12-29T20:00:02.000Z');
    assert.equal(json.per_kind.fix_readme_truth.last_fail, '2026-12-29T20:05:00.000Z');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].last_ok, '2026-12-29T20:00:02.000Z');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].last_fail, '2026-12-29T20:05:00.000Z');
    assert.equal(json.blocked[0].left_ms > 0, true, 'the future block has time left');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('explore: 88% bonus scale'), text);
    assert.ok(text.includes('last ok 2026-12-29 20:00'), text);
    assert.ok(text.includes('last fail 2026-12-29 20:05'), text);
    assert.ok(text.includes('until 2099'), text);
    assert.ok(text.includes('(in '), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core saves explore_scale and last times', () => {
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
    assert.equal(rep.report_line, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    const status = agent.status();
    assert.equal(status.explore_scale, 0.75, 'one win out of one try lowers the bonus');
    assert.equal(status.per_kind.repair_memory.last_ok, status.last.ts);
    assert.equal(status.per_kind.repair_memory.last_fail, '');
    assert.equal(core.validateMemory(JSON.parse(globalThis.localStorage.getItem('sl.agent'))).ok, true);
    const idle = agent.run_cycle();
    assert.equal(idle.chosen, null);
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
  for (const token of ['EXPLORE_SPREAD', 'exploreScale', 'lastOutcomeTimes', 'explore_scale', 'last_ok', 'last_fail']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['tool_paths', 'release_workflow', 'fix_docs_links', 'scanToolPaths', 'scanReleaseWorkflow', 'scanDocLinks', 'repoFiles']) {
    assert.ok(cliText.includes(token), 'the CLI carries ' + token);
  }
  assert.ok(!/gradient\(/.test(source), 'the agent line adds no gradients');
});

test('the docs describe the 6.87.0 agent checks, learning and real run', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.87.0.md'), 'utf8');
  assert.ok(readme.includes('6.87.0'), 'README names 6.87.0');
  assert.ok(readme.includes('## Repo agent'), 'README has the Repo agent section');
  for (const term of ['tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const line7 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  const line9 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const clean9 = 'agent: nothing to do ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const line10 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const clean10 = 'agent: nothing to do ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  assert.ok(readme.includes(line7), 'README keeps the 6.79 real run line');
  assert.ok(readme.includes(line9), 'README keeps the 6.80 real run line');
  assert.ok(readme.includes(line10), 'README keeps the 6.81 real run line');
  assert.ok(readme.includes(realLine), 'README shows the 6.82 real run line');
  assert.ok(readme.includes(cleanLine), 'README shows the 6.82 clean line');
  for (const term of ['tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.82 real run line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', line7, line9, clean9, line10, clean10, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.81.0.md')), 'the 6.81.0 note is kept');
});
