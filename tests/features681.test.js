'use strict';

// Round 6.81: the repo agent keeps improving. These tests prove the scope-aware
// recent rate in the effective rate, checks_ms and left_ms in status, the new
// checks (docs_links, package_scripts, test_focus), the new action
// (fix_package_scripts), the clean fixture cycle, the real repo copy cycle and
// the browser adapter. Every test is offline: no live game, no network, no gh call.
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

test('core: effective rate blends the recent rate for the same scope', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 3; i += 1) mem = outcome(mem, 'fix', 'a', true, '2026-12-29T10:00:0' + i + '.000Z');
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'fix', 'b', false, '2026-12-29T11:00:0' + i + '.000Z');
  const base = core.rate('fix', mem);
  const ctxA = core.contextRate('fix', 'a', mem);
  const recA = core.contextRecentRate('fix', 'a', mem);
  const kindRec = core.recentRate('fix', mem);
  const expectedA = 0.55 * ctxA + 0.30 * recA + 0.15 * base;
  const oldA = 0.55 * ctxA + 0.30 * kindRec + 0.15 * base;
  assert.ok(Math.abs(core.effectiveRate('fix', 'a', mem) - expectedA) < 1e-12, 'scope a blends its own recent rate');
  assert.ok(Math.abs(core.effectiveRate('fix', 'a', mem) - oldA) > 1e-6, 'the kind-wide recent rate no longer drags scope a down');
  assert.ok(core.effectiveRate('fix', 'a', mem) > oldA, 'scope a scores higher than the old blend');
  assert.ok(recA > kindRec, 'scope a recent rate is above the kind recent rate');

  const expectedB = 0.55 * core.contextRate('fix', 'b', mem) + 0.30 * core.contextRecentRate('fix', 'b', mem) + 0.15 * base;
  assert.ok(Math.abs(core.effectiveRate('fix', 'b', mem) - expectedB) < 1e-12, 'scope b blends its own recent rate');

  const expectedZ = 0.55 * base + 0.30 * kindRec + 0.15 * base;
  assert.ok(Math.abs(core.effectiveRate('fix', 'z', mem) - expectedZ) < 1e-12, 'a scope without history falls back to the kind recent rate');

  let single = core.emptyMemory();
  single = outcome(single, 'fix', 'a', true, NOW);
  single = outcome(single, 'fix', 'a', false, NOW);
  assert.equal(core.contextRecentRate('fix', 'a', single), core.recentRate('fix', single), 'one scope keeps the same recent rate');
  const expectedSingle = 0.55 * core.contextRate('fix', 'a', single) + 0.30 * core.recentRate('fix', single) + 0.15 * core.rate('fix', single);
  assert.ok(Math.abs(core.effectiveRate('fix', 'a', single) - expectedSingle) < 1e-12, 'a single scope keeps the old blend');
  assert.equal(core.effectiveRate('fix', 'a', core.emptyMemory()), 0.5, 'empty memory keeps the 0.5 prior');

  const list = core.rankCandidates({}, mem, [
    () => ({ kind: 'fix', context: 'a', title: 'fix a', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'fix', context: 'b', title: 'fix b', reason: 'r', base: 0.7, expected: 'e' }),
  ]);
  assert.equal(list[0].context, 'a');
  assert.ok(Math.abs(list[0].score - 0.7 * (0.25 + 0.75 * expectedA)) < 1e-12, 'candidates use the scope-aware effective rate');
  assert.ok(Math.abs(list[1].score - 0.7 * (0.25 + 0.75 * expectedB)) < 1e-12);
});

test('core: observationSummary and memory keep checks_ms', () => {
  const obs = { version: '6.87.0', checks: [{ name: 'a', ok: true }], tests: { total: 2, passed: 2, failed: 0, ms: 300 } };
  const sum = core.observationSummary(obs, NOW, null, 1200);
  assert.equal(sum.ms, 1200);
  assert.equal(sum.tests_ms, 300);
  assert.equal(sum.checks_ms, 900);
  assert.equal(core.observationSummary(obs, NOW, null, 300).checks_ms, 0, 'no time left for checks when tests use it all');
  assert.equal(core.observationSummary({ tests: { ms: 5000 } }, NOW, null, 400).checks_ms, 0, 'checks_ms never goes negative');
  assert.equal(core.observationSummary({}, NOW, null, 0).checks_ms, 0);

  const mem = core.withObservation(core.emptyMemory(), obs, NOW, null, 1200);
  assert.equal(mem.last_observation.checks_ms, 900);
  assert.equal(core.validateMemory(mem).ok, true);
  const bad = JSON.parse(JSON.stringify(mem));
  bad.last_observation.checks_ms = -1;
  assert.equal(core.validateMemory(bad).ok, false);
  bad.last_observation.checks_ms = 'many';
  assert.equal(core.validateMemory(bad).ok, false);
  assert.ok(core.validateMemory(bad).detail.includes('checks_ms'));
  const cleaned = core.sanitizeMemory({
    version: 1, stats: {}, blocked: [], history: [],
    last_observation: { ts: NOW, version: '6.87.0', checks_ok: 1, checks_failed: 0, failing: [], tests_total: 0, tests_passed: 0, tests_failed: 0, errors: 0, chosen: '', ms: 1200, tests_ms: 300, checks_ms: 900 },
  });
  assert.equal(cleaned.last_observation.checks_ms, 900);
  const old = core.sanitizeMemory({
    version: 1, stats: {}, blocked: [], history: [],
    last_observation: { ts: NOW, version: '6.80.0', checks_ok: 1, checks_failed: 0, failing: [], tests_total: 0, tests_passed: 0, tests_failed: 0, errors: 0, chosen: '', ms: 10 },
  });
  assert.equal(old.last_observation.checks_ms, 0, 'older memory gets a zero checks_ms');
  assert.equal(core.validateMemory(old).ok, true);
});

test('core: summarize adds left_ms to blocked entries when a time is given', () => {
  const mem = core.emptyMemory();
  mem.blocked = [
    { kind: 'fix', context: 'a', failures: 2, since: '2026-12-30T10:00:00.000Z', until: '2026-12-30T16:00:00.000Z' },
    { kind: 'old', context: 'b', failures: 2, since: '2026-12-29T10:00:00.000Z', until: '2026-12-29T16:00:00.000Z' },
  ];
  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.blocked_active, 1);
  assert.equal(sum.blocked[0].left_ms, 4 * 60 * 60 * 1000);
  assert.equal(sum.blocked[1].left_ms, 0);
  const plain = core.summarize(mem, false);
  assert.equal(Object.prototype.hasOwnProperty.call(plain.blocked[0], 'left_ms'), false, 'no time keeps the old blocked shape');
  assert.equal(plain.blocked_active, undefined);
  const soon = core.summarize(mem, false, '2026-12-30T15:30:00.000Z');
  assert.equal(soon.blocked[0].left_ms, 30 * 60 * 1000);
  const past = core.summarize(mem, false, '2026-12-30T18:00:00.000Z');
  assert.equal(past.blocked[0].left_ms, 0);
  assert.equal(past.blocked_active, 0);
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent681-'));
  for (const name of ['package.json', 'README.md', 'CHANGELOG.md', 'SECURITY.md', '.gitignore', 'slither-wraith.user.js', 'slither-wraith.meta.js', 'SHA256SUMS.txt']) {
    fs.copyFileSync(path.join(root, name), path.join(dir, name));
  }
  copyDir(path.join(root, 'src'), path.join(dir, 'src'));
  copyDir(path.join(root, '.github'), path.join(dir, '.github'));
  copyDir(path.join(root, 'tools'), path.join(dir, 'tools'));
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

test('cli: docs_links reports a broken relative link and ignores external links', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const clean = fs.readFileSync(readmePath, 'utf8');
    const r1 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to do');
    const c1 = r1.observation.checks.find((c) => c.name === 'docs_links');
    assert.equal(c1.ok, true);
    assert.ok(c1.detail.includes('relative links in'), c1.detail);

    const broken = clean + '\nSee [the missing page](docs/missing-page.md) and [the web](https://example.com/x) and [top](#top).\n';
    fs.writeFileSync(readmePath, broken);
    const r2 = runJson(dir, ['run', '--no-tests']);
    const c2 = r2.observation.checks.find((c) => c.name === 'docs_links');
    assert.equal(c2.ok, false);
    assert.ok(c2.detail.includes('README.md:') && c2.detail.includes('docs/missing-page.md is missing'), c2.detail);
    assert.equal(r2.chosen.kind, 'write_check_report');
    assert.equal(r2.chosen.context, 'docs_links');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('docs_links') && report.includes('docs/missing-page.md is missing'));

    fs.writeFileSync(readmePath, clean);
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.chosen, null, 'the clean docs have nothing to do');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: package_scripts catches a missing script and fix_package_scripts adds only missing ones', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const pkgPath = path.join(dir, 'package.json');
    const before = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    before.scripts.build = 'node tools/domains-check.js';
    delete before.scripts['test:e2e'];
    delete before.scripts['test:domains'];
    fs.writeFileSync(pkgPath, JSON.stringify(before, null, 2) + '\n');

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'package_scripts');
    assert.equal(c1.ok, false);
    assert.deepEqual(c1.missing_required, ['test:e2e', 'test:domains']);
    assert.ok(c1.missing_refs.includes('README.md: npm run test:e2e'), c1.missing_refs.join('; '));
    assert.ok(c1.missing_refs.includes('.github/workflows/check.yml: npm run test:domains'), c1.missing_refs.join('; '));
    assert.equal(r1.chosen.kind, 'fix_package_scripts');
    assert.equal(r1.chosen.context, 'package.json');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('test:e2e') && r1.result.detail.includes('test:domains'));
    const fixed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    assert.equal(fixed.scripts['test:e2e'], 'node tools/browser-e2e.js');
    assert.equal(fixed.scripts['test:domains'], 'node tools/domains-check.js');
    assert.equal(fixed.scripts.build, 'node tools/domains-check.js', 'an existing script is never overwritten');
    assert.equal(fixed.scripts.check, before.scripts.check);
    assert.equal(fs.readFileSync(pkgPath, 'utf8'), JSON.stringify(fixed, null, 2) + '\n', 'package.json keeps the 2 space JSON style');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixed scripts are clean');
    const c2 = r2.observation.checks.find((c) => c.name === 'package_scripts');
    assert.equal(c2.ok, true);
    assert.deepEqual(c2.missing_required, []);
    assert.deepEqual(c2.missing_refs, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: package_scripts reports a README command with no script', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const clean = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, clean + '\nRun `npm run lint` to lint.\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'package_scripts');
    assert.equal(c1.ok, false);
    assert.deepEqual(c1.missing_required, []);
    assert.deepEqual(c1.missing_refs, ['README.md: npm run lint']);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'package_scripts');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('npm run lint'));
    fs.writeFileSync(readmePath, clean);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: test_focus reports focused or skipped tests', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const focusedFile = path.join(dir, 'tests', 'focused.test.js');
    const lines = [
      "'use strict';",
      "const test = require('node:test');",
      "const assert = require('node:assert/strict');",
      "test('focused one', { " + 'only: true' + ' }, () => assert.ok(true));',
      'test.' + "skip('skipped one', () => assert.ok(true));",
    ];
    fs.writeFileSync(focusedFile, lines.join('\n') + '\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'test_focus');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes('tests/focused.test.js:4: focused or skipped test'), c1.detail);
    assert.ok(c1.detail.includes('tests/focused.test.js:5: focused or skipped test'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'test_focus');
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('test_focus') && report.includes('focused.test.js'));
    fs.rmSync(focusedFile);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.checks.find((c) => c.name === 'test_focus').ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a clean fixture passes all 26 checks, caches tests and splits checks_ms', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to do');
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['docs_links', 'package_scripts', 'test_focus']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
      assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
    }
    assert.equal(r1.observation.checks.length, 35);
    for (const c of r1.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.test_cache.total, 2);
    assert.equal(core.validateMemory(mem1).ok, true);
    const o1 = mem1.last_observation;
    assert.ok(o1.ms >= o1.tests_ms, 'tests time fits inside the observation time');
    assert.equal(o1.checks_ms, Math.max(0, o1.ms - o1.tests_ms), 'checks_ms is the rest of the observation time');
    assert.ok(o1.tests_ms > 0, 'the test run took some time');
    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true);
    assert.equal(r2.observation.tests.ms, 0);
    const o2 = readMemoryFile(dir).last_observation;
    assert.equal(o2.tests_ms, 0);
    assert.equal(o2.checks_ms, o2.ms, 'with cached tests the checks take the whole time');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy fixes a stale README badge and then finds nothing to do', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent681-repo-'));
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
      .replace('Download-v' + VERSION + '-', 'Download-v6.80.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.80.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.docs_links.ok, true, c1.docs_links.detail);
    assert.equal(c1.package_scripts.ok, true, c1.package_scripts.detail);
    assert.equal(c1.test_focus.ok, true, c1.test_focus.detail);
    assert.equal(c1.readme_truth.ok, false);
    assert.ok(c1.readme_truth.detail.includes('current version is not ' + VERSION));
    assert.ok(c1.readme_truth.detail.includes('badge version is not ' + VERSION));
    assert.equal(r1.chosen.kind, 'fix_readme_truth');
    assert.equal(r1.chosen.context, 'README.md');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const fixed = fs.readFileSync(readmePath, 'utf8');
    assert.ok(fixed.includes('Download-v' + VERSION + '-'));
    assert.ok(fixed.includes('Current version: **' + VERSION + '**'));
    assert.equal(r1.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'nothing to do on the clean repo copy');
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status shows checks_ms and the time left on blocked actions', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    const mem = core.emptyMemory();
    mem.blocked = [
      { kind: 'fix', context: 'a', failures: 2, since: '2026-12-29T10:00:00.000Z', until: '2099-01-01T00:00:00.000Z' },
      { kind: 'old', context: 'b', failures: 2, since: '2026-12-20T10:00:00.000Z', until: '2026-12-20T16:00:00.000Z' },
    ];
    mem.last_observation = {
      ts: '2026-12-30T12:00:00.000Z', version: VERSION, checks_ok: 26, checks_failed: 0, failing: [],
      tests_total: 2, tests_passed: 2, tests_failed: 0, errors: 0, chosen: '', ms: 1500, tests_ms: 400, checks_ms: 1100,
    };
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.blocked[0].left_ms > 0, true, 'a future block has time left');
    assert.equal(json.blocked[1].left_ms, 0, 'an expired block has no time left');
    assert.equal(json.blocked_active, 1);
    assert.equal(json.last_observation.checks_ms, 1100);
    assert.equal(json.last_observation.tests_ms, 400);
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.match(text, /\(tests 400 ms\)/);
    assert.ok(text.includes('checks 1100 ms'), text);
    assert.ok(text.includes('until 2099'), text);
    assert.ok(text.includes('(in '), text);
    assert.ok(text.includes('until 2026-12-20T16:00:00.000Z (ready)'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core saves checks_ms and keeps the report line', () => {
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
    const o = status.last_observation;
    assert.equal(o.checks_ms, Math.max(0, o.ms - o.tests_ms), 'the browser memory keeps checks_ms');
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
  for (const token of ['contextRecentRate', 'checks_ms', 'left_ms', 'cautionPenalty']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'scanDocLinks', 'scanPackageScripts', 'scanTestFocus', 'STANDARD_SCRIPTS']) {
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
  for (const term of ['docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', 'recent hit rate', 'scope']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const oldLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  const line9 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const clean9 = 'agent: nothing to do ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (10/10) ' + DOT + ' 0 blocked';
  assert.ok(readme.includes(oldLine), 'README keeps the 6.79 real run line');
  assert.ok(readme.includes(line9), 'README keeps the 6.80 real run line');
  assert.ok(readme.includes(realLine), 'README shows the 6.81 real run line');
  assert.ok(readme.includes(cleanLine), 'README shows the 6.81 clean line');
  assert.ok(panel.includes('docs_links'), 'PANEL covers docs_links');
  assert.ok(panel.includes('package_scripts'), 'PANEL covers package_scripts');
  assert.ok(panel.includes('test_focus'), 'PANEL covers test_focus');
  assert.ok(panel.includes('checks_ms'), 'PANEL covers checks_ms');
  assert.ok(panel.includes('left_ms'), 'PANEL covers left_ms');
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.81 real run line');
  assert.ok(security.includes('docs_links'), 'SECURITY covers docs_links');
  assert.ok(security.includes('package_scripts'), 'SECURITY covers package_scripts');
  assert.ok(security.includes('test_focus'), 'SECURITY covers test_focus');
  assert.ok(security.includes('checks_ms'), 'SECURITY covers checks_ms');
  assert.ok(security.includes('left_ms'), 'SECURITY covers left_ms');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  for (const term of ['docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', 'recent hit rate']) {
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', 'recent hit rate', 'scope', oldLine, line9, clean9, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.80.0.md')), 'the 6.80.0 note is kept');
});
