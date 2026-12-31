'use strict';

// Round 6.83: the repo agent keeps improving. These tests prove the scope-aware
// exploration scale, the sharper tool_paths check with fix_tool_paths, the new
// changelog_format and check_workflow checks, the clean fixture cycle with 31
// checks, the real repo copy cycle, the status lines and the browser adapter.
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

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || NOW);
}

/* ---------------- core tests ---------------- */

test('core: exploreScaleFor follows the scope hit rate with kind and overall fallbacks', () => {
  assert.equal(core.exploreScaleFor('a', 'c', core.emptyMemory()), 1, 'no tries keeps the plain bonus');
  assert.equal(core.scopeHitRate('a', 'c', core.emptyMemory()), null, 'no tries has no scope rate');

  let mem = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'low', 'c', false, NOW);
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'high', 'c', true, NOW);
  assert.equal(core.exploreScale(mem), 1, 'the overall 50% hit rate keeps the plain overall bonus');
  assert.equal(core.exploreScaleFor('low', 'c', mem), 1.25, 'a scope with only losses explores more');
  assert.equal(core.exploreScaleFor('high', 'c', mem), 0.75, 'a scope with only wins exploits more');
  assert.equal(core.exploreScaleFor('never', 'c', mem), 1, 'an untried kind falls back to the overall hit rate');
  assert.deepEqual(core.scopeHitRate('low', 'c', mem), { rate: 0, source: 'context' });
  assert.deepEqual(core.scopeHitRate('never', 'c', mem), { rate: 0.5, source: 'overall' });

  let mixed = core.emptyMemory();
  mixed = outcome(mixed, 'k', 'x', true, NOW);
  mixed = outcome(mixed, 'k', 'x', true, NOW);
  mixed = outcome(mixed, 'k', 'y', false, NOW);
  mixed = outcome(mixed, 'k', 'y', false, NOW);
  assert.equal(core.exploreScaleFor('k', 'x', mixed), 0.75, 'the context hit rate wins when it has tries');
  assert.equal(core.exploreScaleFor('k', 'y', mixed), 1.25, 'a losing context explores more');
  assert.equal(core.exploreScaleFor('k', 'z', mixed), 1, 'an untried context falls back to the kind hit rate');
  assert.equal(core.exploreScaleFor('k', null, mixed), 1, 'no context uses the kind hit rate');
  assert.equal(core.scopeHitRate('k', 'z', mixed).source, 'kind');

  let kindOnly = core.emptyMemory();
  for (let i = 0; i < 3; i += 1) kindOnly = outcome(kindOnly, 'm', 'a', true, NOW);
  for (let i = 0; i < 3; i += 1) kindOnly = outcome(kindOnly, 'n', 'a', false, NOW);
  assert.equal(core.exploreScale(kindOnly), 1, 'overall stays at 50%');
  assert.equal(core.exploreScaleFor('m', 'other', kindOnly), 0.75, 'a winning kind exploits more in an untried context');
  assert.equal(core.exploreScaleFor('n', 'other', kindOnly), 1.25, 'a losing kind explores more in an untried context');
});

test('core: ucbBonus, pickAllowed and summarize use the scope explore scale', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'low', 'c', false, NOW);
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'high', 'c', true, NOW);
  const low = { kind: 'low', context: 'c', base: 0.7, score: 0.4 };
  const high = { kind: 'high', context: 'c', base: 0.7, score: 0.4 };
  const plain = core.UCB_C * 0.7 * Math.sqrt(Math.log(8 + 2) / (4 + 1));
  assert.ok(Math.abs(core.ucbBonus(low, mem, NOW) - plain * 1.25) < 1e-12, 'a losing scope gets 1.25 times the plain bonus');
  assert.ok(Math.abs(core.ucbBonus(high, mem, NOW) - plain * 0.75) < 1e-12, 'a winning scope gets 0.75 times the plain bonus');
  assert.ok(core.ucbBonus(low, mem, NOW) > core.ucbBonus(high, mem, NOW), 'the failing scope explores more');
  assert.ok(Math.abs(core.ucbScore(low, mem, NOW) - (low.score + core.ucbBonus(low, mem, NOW))) < 1e-12, 'ucbScore uses the scope scale');

  const pickLow = core.pickAllowed([high, low], mem, NOW);
  assert.equal(pickLow.candidate.kind, 'low', 'the failing scope gets the exploration bonus');
  assert.equal(pickLow.explore_scale, 1.25, 'the pick reports the scope scale');
  assert.equal(core.pickAllowed([high], mem, NOW).explore_scale, 0.75, 'a winning scope reports its own scale');

  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.explore_scale, 1, 'the top level keeps the overall scale');
  assert.equal(sum.per_kind.low.explore_scale, 1.25);
  assert.equal(sum.per_kind.high.explore_scale, 0.75);
  assert.equal(sum.per_kind.low.contexts.c.explore_scale, 1.25);
  assert.equal(sum.per_kind.high.contexts.c.explore_scale, 0.75);
  assert.deepEqual(core.summarize(core.emptyMemory(), false, NOW).per_kind, {}, 'empty memory keeps no kinds');

  let mixed = core.emptyMemory();
  mixed = outcome(mixed, 'k', 'x', true, NOW);
  mixed = outcome(mixed, 'k', 'y', false, NOW);
  const sum2 = core.summarize(mixed, false, NOW);
  assert.equal(sum2.explore_scale, 1, 'the overall 50% rate keeps the overall scale');
  assert.equal(sum2.per_kind.k.explore_scale, 1, 'the kind at 50% keeps the plain bonus');
  assert.equal(sum2.per_kind.k.contexts.x.explore_scale, 0.75, 'a winning context exploits more');
  assert.equal(sum2.per_kind.k.contexts.y.explore_scale, 1.25, 'a losing context explores more');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent683-'));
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

test('cli: tool_paths and fix_tool_paths repair a wrong tool extension in the README', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const clean = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, clean + '\nRun `node tools/agent-cli.js` to check the memory.\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('README.md: tools/agent-cli.js is missing'), c1.detail);
    assert.equal(c1.broken.length, 1);
    assert.equal(c1.broken[0].file, 'README.md');
    assert.equal(c1.broken[0].raw, 'tools/agent-cli.js');
    assert.equal(c1.broken[0].next, 'tools/agent-cli.mjs');
    assert.equal(r1.chosen.kind, 'fix_tool_paths');
    assert.equal(r1.chosen.context, 'tools');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'fixed 1 tool path in 1 file');
    const fixed = fs.readFileSync(readmePath, 'utf8');
    assert.ok(fixed.includes('`node tools/agent-cli.mjs` to check the memory'), 'the README command points to the .mjs tool');
    assert.ok(!fixed.includes('tools/agent-cli.js'), 'the old extension is gone');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed docs are clean');
    assert.equal(r2.observation.checks.find((c) => c.name === 'tool_paths').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_tool_paths repairs a package.json script extension', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const edited = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    edited.scripts.lint = 'node tools/build.mjs';
    fs.writeFileSync(pkgPath, JSON.stringify(edited, null, 2) + '\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('package.json script lint: tools/build.mjs is missing'), c1.detail);
    assert.equal(c1.broken.length, 1);
    assert.equal(c1.broken[0].file, 'package.json');
    assert.equal(c1.broken[0].next, 'tools/build.js');
    assert.equal(r1.chosen.kind, 'fix_tool_paths');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'fixed 1 tool path in 1 file');
    const fixed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    assert.equal(fixed.scripts.lint, 'node tools/build.js', 'the script points to the .js tool');
    assert.equal(fs.readFileSync(pkgPath, 'utf8'), JSON.stringify(fixed, null, 2) + '\n', 'package.json keeps the 2 space JSON style');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed scripts are clean');
    assert.equal(r2.observation.checks.find((c) => c.name === 'tool_paths').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_tool_paths repairs a wrong tool extension in a workflow', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const wfPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const clean = fs.readFileSync(wfPath, 'utf8');
    fs.writeFileSync(wfPath, clean + '\n      - run: node tools/agent-cli.js --help\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('.github/workflows/check.yml: tools/agent-cli.js is missing'), c1.detail);
    assert.equal(c1.broken[0].file, '.github/workflows/check.yml');
    assert.equal(c1.broken[0].next, 'tools/agent-cli.mjs');
    assert.equal(r1.chosen.kind, 'fix_tool_paths');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'fixed 1 tool path in 1 file');
    const fixed = fs.readFileSync(wfPath, 'utf8');
    assert.ok(fixed.includes('node tools/agent-cli.mjs --help'), 'the workflow command points to the .mjs tool');
    assert.equal(r1.observation.checks.find((c) => c.name === 'check_workflow').ok, true, 'the workflow still has its steps');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed workflow is clean');
    assert.equal(r2.observation.checks.find((c) => c.name === 'tool_paths').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: tool_paths reports a workflow command with no matching tool file', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const wfPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const clean = fs.readFileSync(wfPath, 'utf8');
    fs.writeFileSync(wfPath, clean + '\n      - run: node tools/not-there.js\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'tool_paths');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('.github/workflows/check.yml: tools/not-there.js is missing'), c1.detail);
    assert.equal(c1.broken[0].next, '', 'no sibling tool exists');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'tool_paths');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('tools/not-there.js'));

    fs.writeFileSync(wfPath, clean);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the restored workflow is clean');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: changelog_format catches a bad date and a duplicate or out of order entry', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const clPath = path.join(dir, 'CHANGELOG.md');
    const clean = fs.readFileSync(clPath, 'utf8');

    const r0 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r0.chosen, null, 'the clean fixture has nothing to do');
    const c0 = r0.observation.checks.find((c) => c.name === 'changelog_format');
    assert.equal(c0.ok, true, c0.detail);
    assert.ok(c0.detail.includes('CHANGELOG entries are well formed'), c0.detail);

    fs.writeFileSync(clPath, clean.replace(/^## 6\.82\.0 - \d{4}-\d{2}-\d{2}$/m, '## 6.82.0 - 2026-02-31'));
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'changelog_format');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('bad date 2026-02-31'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'changelog_format');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('changelog_format'));

    fs.writeFileSync(clPath, clean.replace(/^## 6\.81\.0 - \d{4}-\d{2}-\d{2}$/m, '## 6.82.0 - 2026-12-30'));
    const r2 = runJson(dir, ['run', '--no-tests']);
    const c2 = r2.observation.checks.find((c) => c.name === 'changelog_format');
    assert.equal(c2.ok, false);
    assert.ok(c2.detail.includes('duplicate version 6.82.0'), c2.detail);
    assert.ok(c2.detail.includes('is not older than the entry above'), c2.detail);
    assert.equal(r2.chosen.kind, 'write_check_report');
    assert.equal(r2.chosen.context, 'changelog_format');

    fs.writeFileSync(clPath, clean);
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.chosen, null, 'the restored changelog is clean');
    assert.equal(r3.observation.checks.find((c) => c.name === 'changelog_format').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: check_workflow catches a missing CI step', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const wfPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const clean = fs.readFileSync(wfPath, 'utf8');

    const r0 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r0.chosen, null, 'the clean fixture has nothing to do');
    const c0 = r0.observation.checks.find((c) => c.name === 'check_workflow');
    assert.equal(c0.ok, true, c0.detail);
    assert.ok(c0.detail.includes('check workflow keeps both triggers'), c0.detail);

    const broken = clean.replace('      - name: The build left no diff\n        run: git diff --exit-code\n', '').replace('      - name: Real start page under both domains\n        run: npm run test:domains\n', '');
    assert.notEqual(broken, clean, 'the workflow changed');
    fs.writeFileSync(wfPath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'check_workflow');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('check.yml has no build no diff check'), c1.detail);
    assert.ok(c1.detail.includes('check.yml has no domains step'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'check_workflow');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('check_workflow'));

    fs.writeFileSync(wfPath, clean);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the restored workflow is clean');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a clean fixture passes all 35 checks, caches tests and shows explore scale', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to do');
    assert.equal(r1.observation.checks.length, 35);
    for (const c of r1.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['tool_paths', 'changelog_format', 'check_workflow', 'docs_research', 'package_meta', 'research_notes', 'workflow_concurrency', 'gitignore']) {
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

test('cli: status shows the scope explore scale per kind and context', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    for (let i = 0; i < 3; i += 1) mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: true, detail: 'README fixed' }, '2026-12-29T20:00:0' + i + '.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: false, detail: 'no count' }, '2026-12-29T20:05:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:10:00.000Z');
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.ok(Math.abs(json.explore_scale - 0.85) < 1e-12, 'four wins and one loss give 85% overall');
    assert.ok(Math.abs(json.per_kind.fix_readme_truth.explore_scale - 0.875) < 1e-12, 'the README scope gives 88%');
    assert.ok(Math.abs(json.per_kind.fix_readme_truth.contexts['README.md'].explore_scale - 0.875) < 1e-12);
    assert.equal(json.per_kind.repair_memory.explore_scale, 0.75, 'a scope with only wins exploits more');
    assert.equal(json.per_kind.repair_memory.contexts.memory.explore_scale, 0.75);
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('explore: 85% bonus scale'), text);
    assert.ok(text.includes(', explore 88%'), text);
    assert.ok(text.includes(', explore 75%'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy passes the new checks and fixes a stale README badge', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent683-repo-'));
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
      .replace('Download-v' + VERSION + '-', 'Download-v6.82.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.82.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.changelog_format.ok, true, c1.changelog_format.detail);
    assert.equal(c1.check_workflow.ok, true, c1.check_workflow.detail);
    assert.equal(c1.tool_paths.ok, true, c1.tool_paths.detail);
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

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core keeps the scope explore scale in status', () => {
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
    const status = agent.status();
    assert.equal(status.explore_scale, 0.75, 'one win out of one try lowers the overall bonus');
    assert.equal(status.per_kind.repair_memory.explore_scale, 0.75, 'the scope scale matches');
    assert.equal(status.per_kind.repair_memory.contexts.memory.explore_scale, 0.75);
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
  for (const token of ['EXPLORE_SPREAD', 'exploreScale', 'exploreScaleFor', 'scopeHitRate', 'explore_scale']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['fix_tool_paths', 'changelog_format', 'check_workflow', 'scanChangelogFormat', 'scanCheckWorkflow', 'scanToolPaths', 'exploreScaleFor']) {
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
  for (const term of ['fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const line7 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  const line9 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const clean9 = 'agent: nothing to do ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const line10 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const clean10 = 'agent: nothing to do ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const line11 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  const clean11 = 'agent: nothing to do ' + DOT + ' hit rate 100% (11/11) ' + DOT + ' 0 blocked';
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (12/12) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (12/12) ' + DOT + ' 0 blocked';
  for (const line of [line7, line9, clean9, line10, clean10, line11, clean11, realLine, cleanLine]) {
    assert.ok(readme.includes(line), 'README shows ' + line);
  }
  for (const term of ['fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.83 real run line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', line7, line9, clean9, line10, clean10, line11, clean11, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.82.0.md')), 'the 6.82.0 note is kept');
});
