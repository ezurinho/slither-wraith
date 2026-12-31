'use strict';

// Round 6.86: the repo agent keeps improving. These tests prove the momentum
// bonus on a win streak, the block and recovery counts, the workflow_concurrency
// check with fix_workflow_concurrency, the clean fixture cycle with 35 checks,
// the status lines, the real repo copy cycle and the browser adapter.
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
const DAY_MS = 24 * 60 * 60 * 1000;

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

test('core: momentumBonus starts at 2 wins, grows to the cap and stays at 0 under 2', () => {
  assert.equal(core.MOMENTUM_STEP, 0.01);
  assert.equal(core.MOMENTUM_CAP, 2);
  assert.equal(core.MOMENTUM_MIN, 2);
  const cand = { kind: 'fix', context: 'c', base: 0.7 };
  assert.equal(core.momentumBonus(cand, core.emptyMemory(), NOW), 0, 'empty memory has no momentum');
  let mem = outcome(core.emptyMemory(), 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0, 'one win is not a streak yet');
  mem = outcome(mem, 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0.01, 'two wins give one step');
  mem = outcome(mem, 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0.02, 'three wins give two steps');
  mem = outcome(mem, 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0.02, 'four wins stay at the cap');
  mem = outcome(mem, 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0.02, 'the cap holds after more wins');
  assert.equal(core.momentumBonus({}, mem, NOW), 0, 'a candidate without a kind has no momentum');
  assert.equal(core.momentumBonus(cand, null, NOW), 0, 'a missing memory has no momentum');
});

test('core: momentumBonus fades with age, resets on a loss and stays in its scope', () => {
  const cand = { kind: 'fix', context: 'c' };
  let mem = outcome(outcome(core.emptyMemory(), 'fix', 'c', true, NOW), 'fix', 'c', true, NOW);
  assert.equal(core.momentumBonus(cand, mem, NOW), 0.01);
  const threeDays = new Date(Date.parse(NOW) + 3 * DAY_MS).toISOString();
  assert.ok(Math.abs(core.momentumBonus(cand, mem, threeDays) - 0.005) < 1e-12, 'three days later the bonus is halved');
  const sixDays = new Date(Date.parse(NOW) + 6 * DAY_MS).toISOString();
  assert.ok(Math.abs(core.momentumBonus(cand, mem, sixDays) - 0.0025) < 1e-12, 'six days later the bonus is a quarter');
  assert.equal(core.momentumBonus(cand, mem, null), 0.01, 'no time keeps the full bonus');
  const bad = { version: 1, stats: {}, contexts: {}, blocked: [], history: [{ ts: 'not a time', kind: 'fix', context: 'c', score: 0.5, ok: true, detail: 'ok' }, { ts: 'also bad', kind: 'fix', context: 'c', score: 0.5, ok: true, detail: 'ok' }] };
  assert.equal(core.momentumBonus(cand, bad, NOW), 0.01, 'a bad time keeps the full bonus');
  const lost = outcome(mem, 'fix', 'c', false, NOW);
  assert.equal(core.momentumBonus(cand, lost, NOW), 0, 'a loss in the scope resets the bonus');
  const other = outcome(outcome(outcome(core.emptyMemory(), 'fix', 'a', true, NOW), 'fix', 'a', true, NOW), 'fix', 'b', true, NOW);
  assert.equal(core.momentumBonus({ kind: 'fix', context: 'a' }, other, NOW), 0.01, 'wins in another scope do not change this scope');
  assert.equal(core.momentumBonus({ kind: 'fix', context: 'b' }, other, NOW), 0, 'the other scope has one win only');
  assert.equal(core.momentumBonus({ kind: 'fix', context: null }, other, NOW), 0.02, 'the kind streak counts wins across scopes');
});

test('core: ucbScore adds momentum and pickAllowed reports it', () => {
  let mem = outcome(outcome(core.emptyMemory(), 'steady', 'c', true, NOW), 'steady', 'c', true, NOW);
  const steady = { kind: 'steady', context: 'c', base: 0.7, score: 0.7 * (0.25 + 0.75 * core.effectiveRate('steady', 'c', mem)) };
  const bonus = core.momentumBonus(steady, mem, NOW);
  assert.ok(Math.abs(bonus - 0.01) < 1e-12, 'the steady scope carries a 0.01 momentum bonus');
  const steadyScore = core.ucbScore(steady, mem, NOW);
  assert.ok(Math.abs(steadyScore - (steady.score + core.ucbBonus(steady, mem, NOW) + bonus)) < 1e-12, 'ucbScore adds the momentum bonus');
  const total = core.totalTries(mem);
  const otherFactor = 0.625 + 0.1 * Math.sqrt(Math.log(total + 2)) * core.exploreScaleFor('other', 'c', mem);
  const otherBase = (steadyScore - bonus / 2) / otherFactor;
  const other = { kind: 'other', context: 'c', base: otherBase, score: otherBase * 0.625 };
  const otherScore = core.ucbScore(other, mem, NOW);
  assert.equal(otherScore, other.score + core.ucbBonus(other, mem, NOW), 'an untried kind has no momentum');
  assert.ok(otherScore > steadyScore - bonus, 'without momentum the other action would win');
  assert.ok(otherScore < steadyScore, 'with momentum the steady action wins');
  const rules = [
    () => ({ kind: 'other', context: 'c', title: 'other action', reason: 'r', base: otherBase, expected: 'e' }),
    () => ({ kind: 'steady', context: 'c', title: 'steady action', reason: 'r', base: 0.7, expected: 'e' }),
  ];
  const list = core.rankCandidates({}, mem, rules);
  const picked = core.pickAllowed(list, mem, NOW);
  assert.equal(picked.candidate.kind, 'steady', 'pickAllowed picks the scope on the win streak');
  assert.ok(Math.abs(picked.momentum - 0.01) < 1e-12, 'the pick reports its momentum');
  assert.ok(Math.abs(picked.score - steadyScore) < 1e-12);
  assert.equal(core.pickAllowed([], mem, NOW), null);

  const actions = {
    steady: () => ({ ok: true, changed: true, detail: 'steady fixed' }),
    other: () => ({ ok: true, changed: true, detail: 'other fixed' }),
  };
  const fake = fakeAgent({ rules, memory: mem, actions });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.chosen.kind, 'steady');
  assert.ok(Math.abs(rep.chosen_momentum - 0.01) < 1e-12, 'the cycle reports chosen_momentum');
  assert.equal(rep.result.ok, true);
  const dryFake = fakeAgent({ rules, memory: mem, actions });
  const dry = dryFake.agent.run_cycle({ dryRun: true });
  assert.equal(dry.chosen.kind, 'steady');
  assert.ok(Math.abs(dry.chosen_momentum - 0.01) < 1e-12, 'the dry run reports chosen_momentum too');
  assert.equal(dry.result, null);

  const lostMem = outcome(mem, 'steady', 'c', false, NOW);
  const lostFake = fakeAgent({ rules, memory: lostMem, actions });
  const lostRep = lostFake.agent.run_cycle();
  assert.equal(lostRep.chosen.kind, 'other', 'a loss resets the momentum and the other action wins');
  assert.equal(lostRep.chosen_momentum, 0);
});

test('core: summarize adds momentum, blocks and recoveries per kind and context', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'c', false, '2026-12-30T10:00:00.000Z');
  mem = outcome(mem, 'fix', 'c', false, '2026-12-30T10:05:00.000Z');
  assert.equal(mem.stats.fix.blocks, 1, 'the second failure in a row counts one block');
  assert.equal(mem.stats.fix.recoveries, 0);
  mem = outcome(mem, 'fix', 'c', true, '2026-12-30T10:10:00.000Z');
  mem = outcome(mem, 'fix', 'c', true, '2026-12-30T10:15:00.000Z');
  assert.equal(mem.stats.fix.blocks, 1);
  assert.equal(mem.stats.fix.recoveries, 1, 'the win that cleared the block counts one recovery');
  assert.equal(mem.contexts['fix::c'].blocks, 1);
  assert.equal(mem.contexts['fix::c'].recoveries, 1);
  const at = '2026-12-30T10:15:00.000Z';
  const sum = core.summarize(mem, false, at);
  assert.equal(sum.per_kind.fix.blocks, 1);
  assert.equal(sum.per_kind.fix.recoveries, 1);
  assert.equal(sum.per_kind.fix.win_streak, 2);
  assert.ok(Math.abs(sum.per_kind.fix.momentum - 0.01) < 1e-12, 'two wins in a row give a 0.01 momentum');
  assert.equal(sum.per_kind.fix.contexts.c.blocks, 1);
  assert.equal(sum.per_kind.fix.contexts.c.recoveries, 1);
  assert.ok(Math.abs(sum.per_kind.fix.contexts.c.momentum - 0.01) < 1e-12);
  let one = outcome(core.emptyMemory(), 'fix', 'c', true, at);
  const sumOne = core.summarize(one, false, at);
  assert.equal(sumOne.per_kind.fix.momentum, 0, 'one win has no momentum');
  assert.equal(sumOne.per_kind.fix.blocks, 0);
  assert.equal(sumOne.per_kind.fix.recoveries, 0);
  assert.deepEqual(core.summarize(core.emptyMemory(), false, NOW).per_kind, {}, 'empty memory keeps no kinds');
});

test('core: sanitizeMemory and validateMemory keep and check blocks and recoveries', () => {
  const old = { version: 1, stats: { fix: { wins: 1, losses: 1, tries: 2, last: NOW } }, contexts: { 'fix::c': { wins: 1, losses: 1, tries: 2, last: NOW } }, blocked: [], history: [] };
  assert.equal(core.validateMemory(old).ok, true, 'an old memory without the counters is still valid');
  const cleanOld = core.sanitizeMemory(old);
  assert.equal(cleanOld.stats.fix.blocks, 0);
  assert.equal(cleanOld.stats.fix.recoveries, 0);
  assert.equal(cleanOld.contexts['fix::c'].blocks, 0);
  assert.equal(cleanOld.contexts['fix::c'].recoveries, 0);
  let mem = outcome(outcome(outcome(outcome(core.emptyMemory(), 'fix', 'c', false, NOW), 'fix', 'c', false, NOW), 'fix', 'c', true, NOW), 'fix', 'c', true, NOW);
  assert.equal(core.validateMemory(mem).ok, true, 'the new counters are valid');
  const clean = core.sanitizeMemory(mem);
  assert.equal(clean.stats.fix.blocks, 1);
  assert.equal(clean.stats.fix.recoveries, 1);
  assert.equal(clean.contexts['fix::c'].blocks, 1);
  assert.equal(clean.contexts['fix::c'].recoveries, 1);
  const badBlocks = JSON.parse(JSON.stringify(mem));
  badBlocks.stats.fix.blocks = -1;
  assert.equal(core.validateMemory(badBlocks).ok, false, 'a negative block count is rejected');
  const badRecoveries = JSON.parse(JSON.stringify(mem));
  badRecoveries.stats.fix.recoveries = 'many';
  assert.equal(core.validateMemory(badRecoveries).ok, false, 'a text recovery count is rejected');
  const badCtx = JSON.parse(JSON.stringify(mem));
  badCtx.contexts['fix::c'].recoveries = -2;
  assert.equal(core.validateMemory(badCtx).ok, false, 'a negative context recovery count is rejected');
});

test('core: run_cycle counts blocks and recoveries and resets momentum after a failure', () => {
  const rules = [() => ({ kind: 'bad', context: 'c', title: 'bad action', reason: 'r', base: 0.9, expected: 'e' })];
  let fail = true;
  const actions = { bad: () => (fail ? { ok: false, changed: false, detail: 'no luck' } : { ok: true, changed: true, detail: 'fixed it' }) };
  const fake = fakeAgent({ rules, actions, now: '2026-12-30T12:00:00.000Z' });
  const r1 = fake.agent.run_cycle();
  assert.equal(r1.result.ok, false);
  assert.equal(fake.getMemory().stats.bad.blocks, 0, 'one failure is not a block yet');
  const r2 = fake.agent.run_cycle();
  assert.equal(r2.result.ok, false);
  assert.equal(fake.getMemory().stats.bad.blocks, 1, 'two failures in a row count one block');
  assert.equal(fake.getMemory().contexts['bad::c'].blocks, 1);
  const r3 = fake.agent.run_cycle();
  assert.equal(r3.chosen, null, 'the blocked action is skipped during the cooldown');
  assert.equal(fake.getMemory().stats.bad.blocks, 1, 'a skipped cycle adds no block');
  fail = false;
  fake.setNow('2026-12-30T19:00:00.000Z');
  const r4 = fake.agent.run_cycle();
  assert.equal(r4.chosen.kind, 'bad');
  assert.equal(r4.result.ok, true);
  assert.equal(r4.chosen_momentum, 0, 'one win has no momentum');
  assert.equal(fake.getMemory().stats.bad.blocks, 1);
  assert.equal(fake.getMemory().stats.bad.recoveries, 1, 'the win that cleared the block counts one recovery');
  assert.equal(core.winStreak(fake.getMemory().history, 'bad', 'c'), 1);
  assert.equal(fake.getMemory().blocked.length, 0, 'the block is cleared');
  const r5 = fake.agent.run_cycle();
  assert.equal(r5.chosen.kind, 'bad');
  assert.equal(r5.chosen_momentum, 0, 'the second win was decided on a one win streak');
  const r6 = fake.agent.run_cycle();
  assert.equal(r6.chosen.kind, 'bad');
  assert.ok(Math.abs(r6.chosen_momentum - 0.01) < 1e-12, 'two wins in a row give a 0.01 momentum at decision time');
  assert.equal(fake.getMemory().stats.bad.recoveries, 1, 'a win with no block adds no recovery');
  fail = true;
  const r7 = fake.agent.run_cycle();
  assert.equal(r7.result.ok, false);
  assert.equal(fake.getMemory().stats.bad.blocks, 1, 'one failure after the wins is not a new block yet');
  assert.equal(fake.getMemory().stats.bad.recoveries, 1);
  const r8 = fake.agent.run_cycle();
  assert.equal(r8.result.ok, false);
  assert.equal(fake.getMemory().stats.bad.blocks, 2, 'a second block counts again');
  assert.equal(fake.getMemory().stats.bad.recoveries, 1);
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent686-'));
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

test('cli: workflow_concurrency catches a missing block and fix_workflow_concurrency restores it', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const wfPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const original = fs.readFileSync(wfPath, 'utf8');
    const removed = original.replace(/concurrency:\n {2}group: check-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: true\n\n/, '');
    assert.notEqual(removed, original, 'the fixture check.yml had a concurrency block');
    fs.writeFileSync(wfPath, removed);

    const dry = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = dry.observation.checks.find((c) => c.name === 'workflow_concurrency');
    assert.equal(c1.ok, false);
    assert.equal(c1.fixable, true);
    assert.deepEqual(c1.issues, ['check.yml has no top-level concurrency block']);
    assert.equal(c1.detail, 'check.yml has no top-level concurrency block');
    assert.equal(dry.chosen.kind, 'fix_workflow_concurrency');
    assert.equal(dry.chosen.context, 'check.yml');
    assert.equal(dry.result, null);
    assert.equal(fs.readFileSync(wfPath, 'utf8'), removed, 'the dry run leaves check.yml alone');

    const r1 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r1.chosen.kind, 'fix_workflow_concurrency');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'check.yml now cancels stale runs on the same ref');
    assert.equal(fs.readFileSync(wfPath, 'utf8'), original, 'the fix restores the file byte for byte');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the repaired workflow is clean');
    const c2 = r2.observation.checks.find((c) => c.name === 'workflow_concurrency');
    assert.equal(c2.ok, true);
    assert.equal(c2.detail, 'check.yml cancels stale runs and release.yml never cancels a release');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: workflow_concurrency catches a wrong block and reports a release cancel', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const wfPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const relPath = path.join(dir, '.github', 'workflows', 'release.yml');
    const wfClean = fs.readFileSync(wfPath, 'utf8');
    const relClean = fs.readFileSync(relPath, 'utf8');
    fs.writeFileSync(wfPath, wfClean.replace('cancel-in-progress: true', 'cancel-in-progress: false'));

    const r1 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = r1.observation.checks.find((c) => c.name === 'workflow_concurrency');
    assert.equal(c1.ok, false);
    assert.equal(c1.fixable, true);
    assert.ok(c1.detail.includes('check.yml concurrency does not cancel in progress'), c1.detail);
    assert.equal(r1.chosen.kind, 'fix_workflow_concurrency');
    assert.equal(r1.chosen.context, 'check.yml');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen.kind, 'fix_workflow_concurrency');
    assert.equal(r2.result.ok, true);
    assert.equal(r2.result.changed, true);
    assert.equal(fs.readFileSync(wfPath, 'utf8'), wfClean, 'the wrong block is rewritten to the safe block');

    fs.writeFileSync(relPath, relClean.replace('cancel-in-progress: false', 'cancel-in-progress: true'));
    const r3 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c3 = r3.observation.checks.find((c) => c.name === 'workflow_concurrency');
    assert.equal(c3.ok, false);
    assert.equal(c3.fixable, false);
    assert.deepEqual(c3.issues, ['release.yml cancels a running release']);
    assert.equal(c3.detail, 'release.yml cancels a running release');
    assert.equal(r3.chosen.kind, 'write_check_report');
    assert.equal(r3.chosen.context, 'workflow_concurrency');

    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen.kind, 'write_check_report');
    assert.equal(r4.chosen.context, 'workflow_concurrency');
    assert.equal(r4.result.ok, true);
    assert.equal(r4.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('workflow_concurrency'));
    assert.ok(report.includes('release.yml cancels a running release'));

    fs.writeFileSync(relPath, relClean);
    const r5 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r5.chosen, null, 'the restored release workflow is clean');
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
    for (const name of ['workflow_concurrency', 'package_meta', 'research_notes', 'docs_research', 'release_docs', 'changelog_format', 'check_workflow', 'tool_paths', 'gitignore']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(checks.workflow_concurrency.detail, 'check.yml cancels stale runs and release.yml never cancels a release');
    assert.equal(r1.chosen_margin, 0);
    assert.equal(r1.chosen_explore_scale, 0);
    assert.equal(r1.chosen_momentum, 0);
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

test('cli: status prints momentum, blocks and recoveries', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = outcome(mem, 'fix_readme_truth', 'README.md', false, '2026-12-30T10:00:00.000Z');
    mem = outcome(mem, 'fix_readme_truth', 'README.md', false, '2026-12-30T10:05:00.000Z');
    mem = outcome(mem, 'fix_readme_truth', 'README.md', true, '2026-12-30T10:10:00.000Z');
    mem = outcome(mem, 'fix_readme_truth', 'README.md', true, '2026-12-30T10:15:00.000Z');
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.per_kind.fix_readme_truth.blocks, 1);
    assert.equal(json.per_kind.fix_readme_truth.recoveries, 1);
    assert.ok(json.per_kind.fix_readme_truth.momentum > 0.005 && json.per_kind.fix_readme_truth.momentum <= 0.01, 'the win streak gives a small momentum');
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].blocks, 1);
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].recoveries, 1);
    assert.equal(json.per_kind.fix_readme_truth.contexts['README.md'].momentum, json.per_kind.fix_readme_truth.momentum);
    assert.equal(json.blocked.length, 0, 'the recovered scope is not blocked');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes(', momentum +'), text);
    assert.ok(text.includes(', blocks 1'), text);
    assert.ok(text.includes(', recoveries 1'), text);
    const ctxLine = text.split('\n').find((l) => l.trim().startsWith('context README.md:'));
    assert.ok(ctxLine && ctxLine.includes(', momentum +') && ctxLine.includes(', blocks 1') && ctxLine.includes(', recoveries 1'), ctxLine || text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy passes the new checks and fixes a stale README badge', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent686-repo-'));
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
      .replace('Download-v' + VERSION + '-', 'Download-v6.85.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.85.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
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
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core shows momentum and block counts in status', () => {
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
    mem = outcome(mem, 'repair_memory', 'memory', true, '2026-12-30T10:10:00.000Z');
    mem = outcome(mem, 'repair_memory', 'memory', true, '2026-12-30T10:15:00.000Z');
    globalThis.localStorage.setItem('sl.agent', JSON.stringify(mem));
    const adapter = core.makeBrowserAdapter();
    const agent = core.createAgent(adapter);
    const status = agent.status();
    assert.equal(status.per_kind.repair_memory.blocks, 1);
    assert.equal(status.per_kind.repair_memory.recoveries, 1);
    assert.ok(status.per_kind.repair_memory.momentum > 0.005 && status.per_kind.repair_memory.momentum <= 0.01);
    assert.equal(status.per_kind.repair_memory.contexts.memory.blocks, 1);
    assert.equal(status.per_kind.repair_memory.contexts.memory.recoveries, 1);
    assert.equal(status.per_kind.repair_memory.contexts.memory.momentum, status.per_kind.repair_memory.momentum);
    assert.equal(core.validateMemory(JSON.parse(globalThis.localStorage.getItem('sl.agent'))).ok, true);
    const idle = agent.run_cycle();
    assert.equal(idle.chosen, null, 'the healthy browser memory has nothing to fix');
    assert.equal(idle.chosen_momentum, 0);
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
  for (const token of ['momentumBonus', 'MOMENTUM_STEP', 'MOMENTUM_CAP', 'MOMENTUM_MIN', 'chosen_momentum', 'recoveries', 'blocks']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['workflow_concurrency', 'fix_workflow_concurrency', 'scanWorkflowConcurrency', 'fixWorkflowConcurrencyText', 'chosen_momentum', 'momentumBonus', 'recoveries']) {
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
  for (const term of ['workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'blocks', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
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
  const line15 = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (15/15) ' + DOT + ' 0 blocked';
  const clean15 = 'agent: nothing to do ' + DOT + ' hit rate 100% (15/15) ' + DOT + ' 0 blocked';
  for (const line of [line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, realLine, cleanLine, line15, clean15]) {
    assert.ok(readme.includes(line), 'README shows ' + line);
  }
  for (const term of ['workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(line15), 'PANEL shows the 6.86 real run line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['workflow_concurrency', 'fix_workflow_concurrency', 'momentumBonus', 'chosen_momentum', 'recoveries', 'blocks', 'package_meta', 'fix_package_meta', 'research_notes', 'last_fail_detail', 'last_ok_detail', 'docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', 'line_endings', 'fix_line_endings', 'secrets', 'changelog_entry', 'ci_cache', '30 minutes', '10 minutes', 'cooldown', 'confidence', 'source_layout', 'fix_source_layout', 'ci_pins', 'UCB', 'time_rate', 'time-aware', 'read once per cycle', '3 day half-life', 'cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', 'Wilson', 'userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'caution fades', 'docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, line13, clean13, realLine, cleanLine, line15, clean15]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.85.0.md')), 'the 6.85.0 note is kept');
});
