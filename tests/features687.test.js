'use strict';

// Round 6.87: the repo agent keeps improving. These tests prove the retry
// bonus for a block whose cooldown has ended, the gitignore check with
// fix_gitignore, the clean fixture cycle with 35 checks, the status lines, the
// real repo copy cycle and the browser adapter.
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
const CLEAN_GITIGNORE_DETAIL = '.gitignore ignores node_modules, memory archives, check reports, logs and temp files';
const REQUIRED_IGNORES = ['node_modules/', '.agent/memory.archive-*.json', '.agent/check-report.md', '*.log', '*.tmp'];

/* ---------------- core tests ---------------- */

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || NOW);
}

function fakeAgent(opts) {
  let memory = opts.memory || core.emptyMemory();
  let currentNow = opts.now || NOW;
  const writes = [];
  const actions = opts.actions || {};
  const agent = core.createAgent({
    now: () => currentNow,
    readMemory: () => memory,
    writeMemory: (mem) => { memory = mem; writes.push(mem); },
    observe: () => opts.observation || { version: VERSION, checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: currentNow },
    rules: opts.rules || [],
    actions: actions,
  });
  return { agent, writes, actions, getMemory: () => memory, setMemory: (m) => { memory = m; }, setNow: (v) => { currentNow = v; } };
}

test('core: retryBonus starts after a block cooldown ends', () => {
  assert.equal(core.RETRY_BONUS, 0.05);
  const cand = { kind: 'fix', context: 'c', base: 0.7 };
  assert.equal(core.retryBonus(cand, core.emptyMemory(), NOW), 0, 'empty memory has no retry');
  assert.equal(core.retryBonus(cand, null, NOW), 0, 'missing memory has no retry');
  assert.equal(core.retryBonus({ context: 'c' }, core.emptyMemory(), NOW), 0, 'a candidate without a kind has no retry');

  let mem = core.emptyMemory();
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, '2026-12-30T10:00:00.000Z');
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, '2026-12-30T10:01:00.000Z');
  const entry = core.blockEntry('fix', 'c', mem);
  assert.equal(entry.until, '2026-12-30T16:01:00.000Z', 'the block lasts six hours');
  assert.equal(core.retryBonus(cand, mem, '2026-12-30T12:00:00.000Z'), 0, 'still blocked at noon');
  assert.equal(core.retryBonus(cand, mem, '2026-12-30T16:00:59.999Z'), 0, 'still blocked one ms before the until time');
  assert.equal(core.retryBonus(cand, mem, '2026-12-30T16:01:00.000Z'), 0.05, 'the retry bonus starts at the until time');
  assert.equal(core.retryBonus(cand, mem, '2026-12-30T18:00:00.000Z'), 0.05, 'the bonus stays while the block is ready');
  assert.equal(core.retryBonus({ kind: 'fix', context: 'other' }, mem, '2026-12-30T18:00:00.000Z'), 0, 'another scope gets no retry');

  let won = core.applyOutcome(mem, cand, { ok: true, detail: 'ok' }, '2026-12-30T18:00:00.000Z');
  assert.equal(won.blocked.length, 0, 'a win clears the block');
  assert.equal(core.retryBonus(cand, won, '2026-12-30T19:00:00.000Z'), 0, 'a cleared block has no retry bonus');

  const legacy = {
    version: 1,
    stats: {},
    blocked: [{ kind: 'old', context: 'repo', failures: 2, since: '2026-12-30T10:00:00.000Z' }],
    history: [],
  };
  assert.equal(core.retryBonus({ kind: 'old', context: 'repo' }, legacy, '2026-12-30T15:59:00.000Z'), 0, 'a legacy block uses the default six hour cooldown');
  assert.equal(core.retryBonus({ kind: 'old', context: 'repo' }, legacy, '2026-12-30T16:00:00.000Z'), 0.05, 'a legacy block becomes ready after its cooldown');
  assert.equal(core.retryBonus({ kind: 'old' }, legacy, '2026-12-30T16:00:00.000Z'), 0.05, 'a missing context uses repo');

  const bad = { version: 1, stats: {}, blocked: [{ kind: 'old', context: 'c', failures: 2, since: 'bad', until: 'bad' }], history: [] };
  assert.equal(core.retryBonus({ kind: 'old', context: 'c' }, bad, '2099-01-01T00:00:00.000Z'), 0, 'a block without a real time stays blocked');
  const future = { version: 1, stats: {}, blocked: [{ kind: 'old', context: 'c', failures: 2, since: NOW, until: '2099-01-01T00:00:00.000Z' }], history: [] };
  assert.equal(core.retryBonus({ kind: 'old', context: 'c' }, future, NOW), 0, 'a future block has no retry bonus');
  assert.equal(core.validateMemory(future).ok, true, 'memory validation needs no retry field');
});

test('core: ucbScore adds retryBonus and pickAllowed reports it', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'steady', 'a', true, '2026-12-30T10:00:00.000Z');
  mem = outcome(mem, 'steady', 'a', true, '2026-12-30T10:01:00.000Z');
  mem = outcome(mem, 'flaky', 'b', false, '2026-12-30T10:00:00.000Z');
  mem = outcome(mem, 'flaky', 'b', false, '2026-12-30T10:01:00.000Z');
  const flaky = { kind: 'flaky', context: 'b', base: 0.7, score: 0.40 };
  const steady = { kind: 'steady', context: 'a', base: 0.6, score: 0.45 };
  const ready = '2026-12-30T18:00:00.000Z';
  assert.equal(core.retryBonus(flaky, mem, ready), 0.05);
  assert.equal(core.retryBonus(steady, mem, ready), 0);
  const expectedFlaky = flaky.score + core.ucbBonus(flaky, mem, ready) + core.retryBonus(flaky, mem, ready);
  assert.ok(Math.abs(core.ucbScore(flaky, mem, ready) - expectedFlaky) < 1e-12, 'ucbScore adds the retry bonus');
  const steadyBonus = core.momentumBonus(steady, mem, ready);
  assert.ok(steadyBonus > 0, 'the steady scope carries its two win momentum');
  assert.ok(Math.abs(core.ucbScore(steady, mem, ready) - (steady.score + core.ucbBonus(steady, mem, ready) + steadyBonus)) < 1e-12, 'a scope with no block keeps its old score and momentum');
  assert.ok(flaky.score + core.ucbBonus(flaky, mem, ready) < steady.score + core.ucbBonus(steady, mem, ready) + steadyBonus, 'without the retry bonus the steady action would win');
  assert.ok(core.ucbScore(flaky, mem, ready) > core.ucbScore(steady, mem, ready), 'with the retry bonus the ready scope wins');
  const picked = core.pickAllowed([steady, flaky], mem, ready);
  assert.equal(picked.candidate.kind, 'flaky', 'pickAllowed picks the ready scope');
  assert.equal(picked.retry, 0.05, 'the pick reports its retry bonus');
  assert.equal(picked.momentum, 0);
  const steadyPick = core.pickAllowed([steady], mem, ready);
  assert.equal(steadyPick.retry, 0, 'a pick with no block reports no retry');
  assert.equal(core.pickAllowed([], mem, ready), null);

  const during = '2026-12-30T15:00:00.000Z';
  assert.equal(core.retryBonus(flaky, mem, during), 0);
  assert.ok(core.ucbScore(flaky, mem, during) < core.ucbScore(steady, mem, during), 'during the cooldown the steady action still wins');
});

test('core: run_cycle reports chosen_retry and clears it on recovery', () => {
  const rules = [() => ({ kind: 'bad', context: 'c', title: 'bad action', reason: 'r', base: 0.9, expected: 'e' })];
  let fail = true;
  const actions = { bad: () => (fail ? { ok: false, changed: false, detail: 'no luck' } : { ok: true, changed: true, detail: 'fixed it' }) };
  const fake = fakeAgent({ rules, actions, now: '2026-12-30T12:00:00.000Z' });
  const r1 = fake.agent.run_cycle();
  assert.equal(r1.chosen_retry, 0, 'a first try has no retry bonus');
  const r2 = fake.agent.run_cycle();
  assert.equal(r2.chosen_retry, 0, 'the second failure still has no retry bonus');
  const r3 = fake.agent.run_cycle();
  assert.equal(r3.chosen, null, 'the blocked action is skipped during the cooldown');
  assert.equal(r3.chosen_retry, 0);
  const writesBefore = fake.writes.length;
  fake.setNow('2026-12-30T18:30:00.000Z');
  const dry = fake.agent.run_cycle({ dryRun: true });
  assert.equal(dry.chosen.kind, 'bad');
  assert.equal(dry.chosen_retry, 0.05, 'the dry run reports chosen_retry');
  assert.equal(dry.memory.blocked.length, 1, 'the dry run keeps the blocked entry');
  assert.equal(fake.writes.length, writesBefore, 'the dry run writes no memory');
  fail = false;
  const r4 = fake.agent.run_cycle();
  assert.equal(r4.chosen.kind, 'bad');
  assert.equal(r4.chosen_retry, 0.05, 'the normal run reports chosen_retry');
  assert.equal(r4.result.ok, true);
  assert.equal(fake.getMemory().blocked.length, 0, 'the win clears the block');
  assert.equal(fake.getMemory().stats.bad.recoveries, 1);
  const r5 = fake.agent.run_cycle();
  assert.equal(r5.chosen.kind, 'bad');
  assert.equal(r5.chosen_retry, 0, 'a cleared block has no retry bonus');
  fail = true;
  const r6 = fake.agent.run_cycle();
  assert.equal(r6.result.ok, false);
  assert.equal(r6.chosen_retry, 0, 'one failure is not a block yet');
  const r7 = fake.agent.run_cycle();
  assert.equal(r7.result.ok, false);
  assert.equal(r7.chosen_retry, 0, 'the block starts after the failure, not before');
  const r8 = fake.agent.run_cycle();
  assert.equal(r8.chosen, null, 'the fresh block blocks the next try');
  assert.equal(r8.chosen_retry, 0);
});

test('core: summarize adds retry per kind and context', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', false, '2026-12-30T10:00:00.000Z');
  mem = outcome(mem, 'fix', 'a', false, '2026-12-30T10:01:00.000Z');
  mem = outcome(mem, 'fix', 'b', false, '2026-12-30T12:00:00.000Z');
  mem = outcome(mem, 'fix', 'b', false, '2026-12-30T12:01:00.000Z');
  const at17 = core.summarize(mem, false, '2026-12-30T17:00:00.000Z');
  assert.equal(at17.per_kind.fix.contexts.a.retry, 0.05, 'the first scope is ready');
  assert.equal(at17.per_kind.fix.contexts.b.retry, 0, 'the second scope is still cooling down');
  assert.equal(at17.per_kind.fix.retry, 0.05, 'the kind shows the ready retry');
  const at12 = core.summarize(mem, false, '2026-12-30T12:30:00.000Z');
  assert.equal(at12.per_kind.fix.retry, 0, 'no scope is ready at 12:30');
  assert.equal(at12.per_kind.fix.contexts.a.retry, 0);
  assert.equal(at12.per_kind.fix.contexts.b.retry, 0);
  const at19 = core.summarize(mem, false, '2026-12-30T19:00:00.000Z');
  assert.equal(at19.per_kind.fix.contexts.a.retry, 0.05);
  assert.equal(at19.per_kind.fix.contexts.b.retry, 0.05);
  assert.equal(at19.per_kind.fix.retry, 0.05, 'the kind still reports a single 0.05 bonus');
  assert.deepEqual(core.summarize(core.emptyMemory(), false, NOW).per_kind, {});
  assert.equal(core.validateMemory(mem).ok, true, 'memory stays valid without a stored retry field');
  assert.equal(JSON.stringify(mem).includes('retry'), false, 'retry is computed, not stored');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent687-'));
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

function minimalReadme(count) {
  return [
    '# Slither Wraith',
    '',
    '[![Download the latest release](https://img.shields.io/badge/Download-v' + VERSION + '-2ea44f?style=for-the-badge&logo=github)](https://github.com/ezurinho/slither-wraith/releases/latest)',
    '',
    'Current version: **' + VERSION + '** (see [CHANGELOG.md](CHANGELOG.md)).',
    '',
    '# syntax, version sync and ' + count + ' unit tests',
    '',
    '## Repo agent',
    '',
    'This repo has one small autonomous agent. It runs the same loop as the other ezurinho repos.',
    '',
  ].join('\n');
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

test('cli: gitignore catches missing patterns and fix_gitignore creates and updates the file', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const ignorePath = path.join(dir, '.gitignore');
    fs.rmSync(ignorePath);

    const dry = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = dry.observation.checks.find((c) => c.name === 'gitignore');
    assert.equal(c1.ok, false);
    assert.equal(c1.fixable, true);
    assert.deepEqual(c1.missing, REQUIRED_IGNORES);
    assert.equal(c1.detail, '.gitignore is missing');
    assert.equal(dry.chosen.kind, 'fix_gitignore');
    assert.equal(dry.chosen.context, '.gitignore');
    assert.equal(dry.result, null);
    assert.equal(dry.candidates.some((c) => c.kind === 'write_check_report' && c.context === 'gitignore'), false, 'the report fallback is not offered while the fix is available');
    assert.equal(fs.existsSync(ignorePath), false, 'the dry run leaves the missing file missing');

    const r1 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r1.chosen.kind, 'fix_gitignore');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, '.gitignore created with the ignore patterns');
    assert.equal(fs.readFileSync(ignorePath, 'utf8'), '# Keep dependencies, local memory archives, check reports, logs and temp files out of git.\n' + REQUIRED_IGNORES.join('\n') + '\n');
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the created .gitignore is clean');
    const c2 = r2.observation.checks.find((c) => c.name === 'gitignore');
    assert.equal(c2.ok, true);
    assert.equal(c2.detail, CLEAN_GITIGNORE_DETAIL);

    fs.writeFileSync(ignorePath, 'node_modules/\n# local logs\n*.log');
    const dry2 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c3 = dry2.observation.checks.find((c) => c.name === 'gitignore');
    assert.equal(c3.ok, false);
    assert.equal(c3.fixable, true);
    assert.deepEqual(c3.missing, ['.agent/memory.archive-*.json', '.agent/check-report.md', '*.tmp']);
    assert.equal(c3.detail, 'missing .gitignore patterns: .agent/memory.archive-*.json, .agent/check-report.md, *.tmp');
    assert.equal(dry2.chosen.kind, 'fix_gitignore');
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.chosen.kind, 'fix_gitignore');
    assert.equal(r3.result.ok, true);
    assert.equal(r3.result.changed, true);
    assert.equal(r3.result.detail, '.gitignore updated: added .agent/memory.archive-*.json, .agent/check-report.md, *.tmp');
    assert.equal(fs.readFileSync(ignorePath, 'utf8'), 'node_modules/\n# local logs\n*.log\n.agent/memory.archive-*.json\n.agent/check-report.md\n*.tmp\n', 'the old lines stay and the missing lines are added');
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen, null, 'the updated .gitignore is clean');
    assert.equal(fs.readFileSync(ignorePath, 'utf8'), 'node_modules/\n# local logs\n*.log\n.agent/memory.archive-*.json\n.agent/check-report.md\n*.tmp\n', 'the second run changes nothing');

    fs.writeFileSync(ignorePath, 'node_modules\n.agent/memory.archive-*.json\n.agent/check-report.md\n*.log\n*.tmp\n');
    const dry3 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c4 = dry3.observation.checks.find((c) => c.name === 'gitignore');
    assert.equal(c4.ok, true, 'node_modules without the slash is accepted');
    assert.equal(dry3.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: gitignore reports a non-file and writes a check report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const ignorePath = path.join(dir, '.gitignore');
    fs.rmSync(ignorePath);
    fs.mkdirSync(ignorePath);
    const dry = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = dry.observation.checks.find((c) => c.name === 'gitignore');
    assert.equal(c1.ok, false);
    assert.equal(c1.fixable, false);
    assert.deepEqual(c1.missing, []);
    assert.equal(c1.detail, '.gitignore is not a file');
    assert.equal(dry.chosen.kind, 'write_check_report');
    assert.equal(dry.chosen.context, 'gitignore');
    assert.equal(dry.result, null);
    const r1 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'gitignore');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('gitignore'));
    assert.ok(report.includes('.gitignore is not a file'));
    assert.equal(fs.statSync(ignorePath).isDirectory(), true, 'the check report does not touch the path');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_agent_docs adds the gitignore and retry notes in place', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fs.writeFileSync(path.join(dir, 'README.md'), minimalReadme(2));
    fs.writeFileSync(path.join(dir, 'docs', 'PANEL.md'), '# Slither Wraith panel map\n\n## repo agent line\n\n`.sob-agent` reads `sl.agent` and shows one line.\n');
    fs.writeFileSync(path.join(dir, 'SECURITY.md'), '# Security Policy\n\n- The repo agent stores memory in `sl.agent`.\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const docs = r1.observation.checks.find((c) => c.name === 'agent_docs');
    assert.equal(docs.ok, false);
    assert.ok(docs.detail.includes('gitignore'), docs.detail);
    assert.ok(docs.detail.includes('retry'), docs.detail);
    assert.equal(r1.chosen.kind, 'fix_agent_docs');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    for (const text of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry', '## Source layout']) {
      assert.ok(readme.includes(text), 'README gains ' + text);
    }
    const panel = fs.readFileSync(path.join(dir, 'docs', 'PANEL.md'), 'utf8');
    for (const text of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry']) {
      assert.ok(panel.includes(text), 'PANEL gains ' + text);
    }
    const security = fs.readFileSync(path.join(dir, 'SECURITY.md'), 'utf8');
    for (const text of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry']) {
      assert.ok(security.includes(text), 'SECURITY gains ' + text);
    }
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'agent docs are clean after the fix');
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
    for (const name of ['gitignore', 'workflow_concurrency', 'package_meta', 'research_notes', 'docs_research', 'release_docs', 'changelog_format', 'check_workflow', 'tool_paths']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(checks.gitignore.detail, CLEAN_GITIGNORE_DETAIL);
    assert.deepEqual(checks.gitignore.missing, []);
    assert.equal(r1.chosen_margin, 0);
    assert.equal(r1.chosen_explore_scale, 0);
    assert.equal(r1.chosen_momentum, 0);
    assert.equal(r1.chosen_retry, 0);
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

test('cli: status prints a ready retry and keeps a future block out', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = outcome(mem, 'fix_readme_truth', 'README.md', false, '2026-12-30T10:00:00.000Z');
    mem = outcome(mem, 'fix_readme_truth', 'README.md', false, '2026-12-30T10:05:00.000Z');
    mem = outcome(mem, 'fix_agent_docs', 'docs', false, '2026-12-30T10:00:00.000Z');
    mem = outcome(mem, 'fix_agent_docs', 'docs', false, '2026-12-30T10:05:00.000Z');
    for (const b of mem.blocked) {
      if (b.kind === 'fix_agent_docs') b.until = '2099-01-01T00:00:00.000Z';
    }
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.per_kind.fix_readme_truth.retry, 0.05, 'the ready scope shows the retry bonus');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].retry, 0.05);
    assert.equal(json.per_kind.fix_agent_docs.retry, 0, 'a future block has no retry bonus');
    assert.equal(json.per_kind.fix_agent_docs.contexts.docs.retry, 0);
    const readyBlock = json.blocked.find((b) => b.kind === 'fix_readme_truth');
    const futureBlock = json.blocked.find((b) => b.kind === 'fix_agent_docs');
    assert.equal(readyBlock.left_ms, 0, 'the ready block has no time left');
    assert.ok(futureBlock.left_ms > 0, 'the future block still has time left');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    const kindLine = text.split('\n').find((l) => l.startsWith('  fix_readme_truth:'));
    assert.ok(kindLine && kindLine.includes(', retry +5%'), kindLine || text);
    const ctxLine = text.split('\n').find((l) => l.trim().startsWith('context README.md:'));
    assert.ok(ctxLine && ctxLine.includes(', retry +5%'), ctxLine || text);
    const futureLine = text.split('\n').find((l) => l.startsWith('  fix_agent_docs:'));
    assert.ok(futureLine && !futureLine.includes('retry +'), futureLine || text);
    const readyLine = text.split('\n').find((l) => l.trim().startsWith('fix_readme_truth (README.md) failed'));
    const futureLineBlocked = text.split('\n').find((l) => l.trim().startsWith('fix_agent_docs (docs) failed'));
    assert.ok(readyLine && readyLine.includes('(ready)'), readyLine || text);
    assert.ok(futureLineBlocked && futureLineBlocked.includes('(in '), futureLineBlocked || text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy passes the new checks and fixes a stale README badge', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent687-repo-'));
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
      .replace('Download-v' + VERSION + '-', 'Download-v6.86.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.86.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.gitignore.ok, true, c1.gitignore.detail);
    assert.equal(c1.gitignore.detail, CLEAN_GITIGNORE_DETAIL);
    assert.equal(c1.workflow_concurrency.ok, true, c1.workflow_concurrency.detail);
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
    assert.equal(r1.chosen_retry, 0);
    assert.ok(r1.chosen_margin > 0);
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'README updated: version badge, current version');
    assert.equal(r1.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'nothing to do on the clean repo copy');
    assert.equal(r2.chosen_margin, 0);
    assert.equal(r2.chosen_explore_scale, 0);
    assert.equal(r2.chosen_momentum, 0);
    assert.equal(r2.chosen_retry, 0);
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core shows retry bonus in status and the cycle report', () => {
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
    let mem = core.emptyMemory();
    mem = outcome(mem, 'repair_memory', 'memory', false, '2026-12-30T10:00:00.000Z');
    mem = outcome(mem, 'repair_memory', 'memory', false, '2026-12-30T10:05:00.000Z');
    globalThis.localStorage.setItem('sl.agent', JSON.stringify(mem));
    const adapter = core.makeBrowserAdapter();
    const agent = core.createAgent(adapter);
    const status = agent.status();
    assert.equal(status.per_kind.repair_memory.retry, 0.05, 'the ready block shows the retry bonus in status');
    assert.equal(status.per_kind.repair_memory.contexts.memory.retry, 0.05);
    assert.equal(status.blocked[0].left_ms, 0, 'the expired block has no time left');
    assert.equal(core.validateMemory(JSON.parse(globalThis.localStorage.getItem('sl.agent'))).ok, true);
    const dry = agent.run_cycle({ dryRun: true });
    assert.equal(dry.dry_run, true);
    assert.equal(dry.chosen.kind, 'prune_memory', 'the expired block is a memory health issue');
    assert.equal(dry.chosen_retry, 0, 'the prune action itself is not blocked');
    assert.equal(dry.memory.blocked.length, 1, 'the dry run keeps the blocked entry');
    const clean = agent.run_cycle();
    assert.equal(clean.chosen.kind, 'prune_memory');
    assert.equal(clean.chosen_retry, 0);
    assert.equal(clean.result.ok, true);
    assert.equal(clean.result.changed, true);
    assert.equal(agent.status().blocked.length, 0, 'the prune action removed the expired block');
    assert.equal(agent.status().per_kind.repair_memory.retry, 0, 'the cleared block has no retry bonus');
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
  for (const token of ['retryBonus', 'RETRY_BONUS', 'chosen_retry', 'momentumBonus', 'recoveries']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['gitignore', 'fix_gitignore', 'scanGitignore', 'fixGitignoreText', 'GITIGNORE_REQUIRED', 'chosen_retry']) {
    assert.ok(cliText.includes(token), 'the CLI carries ' + token);
  }
  assert.ok(!/gradient\(/.test(source), 'the agent line adds no gradients');
});

test('the docs describe the 6.87.0 agent learning, gitignore check and real run', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.87.0.md'), 'utf8');
  assert.ok(readme.includes('6.87.0'), 'README names 6.87.0');
  assert.ok(readme.includes('## Repo agent'), 'README has the Repo agent section');
  assert.ok(readme.includes('# syntax, version sync and 742 unit tests'), 'README shows the new test count');
  for (const term of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry', 'workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'blocks', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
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
  const line14 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (14/14) ' + DOT + ' 0 blocked';
  const clean14 = 'agent: nothing to do ' + DOT + ' hit rate 100% (14/14) ' + DOT + ' 0 blocked';
  const line15 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (15/15) ' + DOT + ' 0 blocked';
  const clean15 = 'agent: nothing to do ' + DOT + ' hit rate 100% (15/15) ' + DOT + ' 0 blocked';
  const line16 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (16/16) ' + DOT + ' 0 blocked';
  const line17 = 'agent: fix the .gitignore patterns ' + DOT + ' hit rate 100% (17/17) ' + DOT + ' 0 blocked';
  const clean17 = 'agent: nothing to do ' + DOT + ' hit rate 100% (17/17) ' + DOT + ' 0 blocked';
  for (const line of [line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, line14, clean14, line15, clean15, line16, line17, clean17]) {
    assert.ok(readme.includes(line), 'README shows ' + line);
  }
  for (const term of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry', 'workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(line15), 'PANEL shows the 6.86 real run line');
  assert.ok(panel.includes(line17), 'PANEL shows the 6.87 real run line');
  assert.ok(panel.includes(clean17), 'PANEL shows the 6.87 clean line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['gitignore', 'fix_gitignore', 'retryBonus', 'chosen_retry', 'workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'blocks', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', 'line_endings', 'fix_line_endings', 'secrets', 'changelog_entry', 'ci_cache', '30 minutes', '10 minutes', 'cooldown', 'confidence', 'source_layout', 'fix_source_layout', 'ci_pins', 'UCB', 'time_rate', 'time-aware', 'read once per cycle', '3 day half-life', 'cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', 'Wilson', 'userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'caution fades', 'docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, line14, clean14, line15, clean15, line16, line17, clean17]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.86.0.md')), 'the 6.86.0 note is kept');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.85.0.md')), 'the 6.85.0 note is kept');
});

test('cli: the real repo passes all 35 checks and the dry run changes no memory', () => {
  const memPath = path.join(root, '.agent', 'memory.json');
  const before = fs.readFileSync(memPath, 'utf8');
  const dry = runJson(root, ['run', '--dry-run', '--no-tests', '--offline']);
  assert.equal(dry.dry_run, true);
  assert.equal(dry.observation.version, VERSION);
  assert.equal(dry.observation.checks.length, 35);
  for (const c of dry.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  const checks = Object.fromEntries(dry.observation.checks.map((c) => [c.name, c]));
  assert.equal(checks.gitignore.ok, true);
  assert.equal(checks.gitignore.detail, CLEAN_GITIGNORE_DETAIL);
  assert.equal(checks.agent_docs.ok, true, checks.agent_docs.detail);
  assert.equal(checks.docs_research.ok, true, checks.docs_research.detail);
  assert.equal(checks.research_notes.ok, true, checks.research_notes.detail);
  assert.equal(checks.release_docs.ok, true, checks.release_docs.detail);
  assert.equal(checks.readme_truth.ok, true, checks.readme_truth.detail);
  assert.equal(dry.chosen, null, 'the real repo has nothing to do');
  assert.equal(dry.chosen_retry, 0);
  assert.equal(fs.readFileSync(memPath, 'utf8'), before, 'the dry run leaves the memory file alone');
});
