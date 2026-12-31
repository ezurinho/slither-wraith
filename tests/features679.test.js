'use strict';

// Round 6.79: the repo agent adds a one-strike caution, a Wilson lower bound
// and a win streak, and checks workflow timeouts, workflow permissions and the
// built script syntax. These tests prove the caution penalty and pick, the
// Wilson bound and win streak in status, tests_ms, the new checks and the
// fix_workflow_timeouts action, the real CLI cycle on a repo copy and the
// browser adapter. Every test is offline: no live game, no network, no gh call.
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

function fakeAgent(options) {
  const opts = options || {};
  let memory = opts.memory || core.emptyMemory();
  const writes = [];
  let currentNow = opts.now || NOW;
  const actions = opts.actions || {
    good: () => ({ ok: true, changed: true, detail: 'fixed' }),
    bad: () => ({ ok: false, changed: false, detail: 'nope' }),
  };
  const agent = core.createAgent({
    now: () => currentNow,
    cooldownMs: opts.cooldownMs,
    readMemory: () => memory,
    writeMemory: (mem) => { memory = mem; writes.push(mem); },
    observe: () => opts.observation || { version: VERSION, checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: currentNow },
    rules: opts.rules || [],
    actions: actions,
  });
  return { agent, writes, actions, getMemory: () => memory, setMemory: (m) => { memory = m; }, setNow: (v) => { currentNow = v; } };
}

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || NOW);
}

/* ---------------- core tests ---------------- */

test('core: caution penalty lowers a one-strike action and lets a healthy action win', () => {
  assert.equal(core.CAUTION_PENALTY, 0.15);
  const mem = outcome(core.emptyMemory(), 'flaky', 'c', false, NOW);
  assert.equal(core.failureStreak(mem.history, 'flaky', 'c'), 1);
  const flaky = { kind: 'flaky', context: 'c', base: 0.85, score: 0.425 };
  const steady = { kind: 'steady', context: 'c', base: 0.66, score: 0.66 * (0.25 + 0.75 * core.effectiveRate('steady', 'c', mem)) };
  assert.equal(core.cautionPenalty(flaky, mem), 0.15);
  assert.equal(core.cautionPenalty(steady, mem), 0, 'a healthy action has no caution penalty');
  assert.equal(core.cautionPenalty({ kind: 'flaky', context: 'other' }, mem), 0, 'caution is scoped to the kind and context');
  assert.ok(Math.abs(core.ucbScore(flaky, mem, NOW) - (0.425 * 0.85 + core.ucbBonus(flaky, mem, NOW))) < 1e-12, 'the score is lowered by the caution');
  assert.equal(core.ucbScore(steady, mem, NOW), steady.score + core.ucbBonus(steady, mem, NOW), 'a healthy action keeps score plus bonus');
  assert.ok(flaky.score + core.ucbBonus(flaky, mem, NOW) > core.ucbScore(steady, mem, NOW), 'without caution the one-strike action would win');
  assert.ok(core.ucbScore(flaky, mem, NOW) < core.ucbScore(steady, mem, NOW), 'with caution the healthy action wins');

  const rules = [
    () => ({ kind: 'flaky', context: 'c', title: 'flaky action', reason: 'r', base: 0.85, expected: 'e' }),
    () => ({ kind: 'steady', context: 'c', title: 'steady action', reason: 'r', base: 0.66, expected: 'e' }),
  ];
  const list = core.rankCandidates({}, mem, rules);
  assert.equal(list[0].kind, 'flaky', 'decide() still ranks by the contract score');
  const picked = core.pickAllowed(list, mem, NOW);
  assert.equal(picked.candidate.kind, 'steady', 'the healthy action goes ahead of the one-strike action');
  assert.equal(picked.caution, 0);
  assert.equal(core.pickAllowed([list[0]], mem, NOW).caution, 0.15, 'the pick reports the caution it applied');

  const two = outcome(outcome(core.emptyMemory(), 'flaky', 'c', false, NOW), 'flaky', 'c', false, NOW);
  assert.equal(core.cautionPenalty(flaky, two), 0, 'a blocked action is handled by the cooldown, not caution');

  const actions = {
    flaky: () => ({ ok: true, changed: true, detail: 'fixed' }),
    steady: () => ({ ok: true, changed: true, detail: 'fixed' }),
  };
  const fake = fakeAgent({ rules, memory: mem, actions, now: NOW });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.chosen.kind, 'steady');
  assert.equal(rep.chosen_caution, 0);
  assert.equal(rep.result.ok, true);

  const soloRules = [() => ({ kind: 'flaky', context: 'c', title: 'flaky action', reason: 'r', base: 0.85, expected: 'e' })];
  const solo = fakeAgent({ rules: soloRules, memory: mem, actions, now: NOW });
  const soloRep = solo.agent.run_cycle();
  assert.equal(soloRep.chosen.kind, 'flaky', 'the one-strike action still runs when it is the only choice');
  assert.equal(soloRep.chosen_caution, 0.15);
  assert.equal(soloRep.result.ok, true);
});

test('core: wilsonLower gives a 95% lower bound and status shows low_bound', () => {
  assert.equal(core.WILSON_Z, 1.96);
  assert.equal(core.wilsonLower(0, 0), 0.5, 'no tries keeps the 0.5 prior');
  assert.ok(Math.abs(core.wilsonLower(1, 0) - 0.20654329147389294) < 1e-9);
  assert.ok(Math.abs(core.wilsonLower(6, 0) - 0.6096569663469354) < 1e-9);
  assert.ok(Math.abs(core.wilsonLower(10, 0) - 0.7224598312333834) < 1e-9);
  assert.ok(Math.abs(core.wilsonLower(4, 4) - 0.2152125268244419) < 1e-9);
  assert.equal(core.wilsonLower(0, 5), 0, 'a kind with no wins has a zero lower bound');
  assert.ok(core.wilsonLower(6, 0) > core.wilsonLower(1, 0), 'more wins raise the lower bound');
  assert.ok(core.wilsonLower(4, 4, 1) > core.wilsonLower(4, 4), 'a smaller z gives a higher bound');
  assert.equal(core.wilsonLower(-3, 0), 0.5, 'bad counts fall back to the prior');

  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, NOW);
  mem = outcome(mem, 'fix', 'a', true, NOW);
  mem = outcome(mem, 'fix', 'b', false, NOW);
  const sum = core.summarize(mem, false, NOW);
  assert.ok(Math.abs(sum.per_kind.fix.low_bound - core.wilsonLower(2, 1)) < 1e-12);
  assert.ok(Math.abs(sum.per_kind.fix.contexts.a.low_bound - core.wilsonLower(2, 0)) < 1e-12);
  assert.ok(Math.abs(sum.per_kind.fix.contexts.b.low_bound - core.wilsonLower(0, 1)) < 1e-12);
  assert.ok(Math.abs(sum.low_bound - core.wilsonLower(2, 1)) < 1e-12);
  assert.ok(sum.low_bound <= sum.hit_rate, 'the lower bound never passes the hit rate');
});

test('core: winStreak counts trailing wins and resets on a loss; status shows win_streak', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, NOW);
  mem = outcome(mem, 'fix', 'a', true, NOW);
  mem = outcome(mem, 'fix', 'b', false, NOW);
  mem = outcome(mem, 'fix', 'a', true, NOW);
  assert.equal(core.winStreak(mem.history, 'fix', 'a'), 3, 'a loss in another scope does not break this scope streak');
  assert.equal(core.winStreak(mem.history, 'fix', 'b'), 0, 'the lost scope has no win streak');
  assert.equal(core.winStreak(mem.history, 'fix', null), 1, 'the kind streak starts again after the loss');
  const lostA = outcome(mem, 'fix', 'a', false, NOW);
  assert.equal(core.winStreak(lostA.history, 'fix', 'a'), 0, 'a loss in the same scope resets its streak');
  assert.equal(core.winStreak(lostA.history, 'fix', null), 0);

  let hot = core.emptyMemory();
  hot = outcome(hot, 'fix', 'a', true, NOW);
  hot = outcome(hot, 'fix', 'a', true, NOW);
  hot = outcome(hot, 'fix', 'b', true, NOW);
  assert.equal(core.winStreak(hot.history, 'fix', null), 3);
  assert.equal(core.winStreak(hot.history, 'fix', 'a'), 2);
  assert.equal(core.winStreak(hot.history, 'other', null), 0);
  assert.equal(core.winStreak(null, 'fix', null), 0);
  const sum = core.summarize(hot, false, NOW);
  assert.equal(sum.per_kind.fix.win_streak, 3);
  assert.equal(sum.per_kind.fix.contexts.a.win_streak, 2);
  assert.equal(sum.per_kind.fix.contexts.b.win_streak, 1);

  const lost = outcome(hot, 'fix', 'a', false, NOW);
  const sumLost = core.summarize(lost, false, NOW);
  assert.equal(sumLost.per_kind.fix.contexts.a.win_streak, 0, 'a loss clears the scope win streak');
  assert.equal(sumLost.per_kind.fix.win_streak, 0);
});

test('core: observation summary keeps tests_ms and memory validation checks it', () => {
  const obs = {
    version: VERSION,
    checks: [{ name: 'tests', ok: true, detail: 'ok' }],
    errors: [],
    tests: { total: 4, passed: 4, failed: 0, skipped: 0, command: 'node --test', ms: 42 },
    timestamp: NOW,
  };
  const summary = core.observationSummary(obs, NOW, null, 120);
  assert.equal(summary.ms, 120);
  assert.equal(summary.tests_ms, 42);
  const mem = core.withObservation(core.emptyMemory(), obs, NOW, null, 120);
  assert.equal(mem.last_observation.tests_ms, 42);
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(core.sanitizeMemory(mem).last_observation.tests_ms, 42);

  const bad = core.withObservation(core.emptyMemory(), obs, NOW, null, 120);
  bad.last_observation.tests_ms = -1;
  assert.equal(core.validateMemory(bad).ok, false, 'a negative tests_ms is rejected');
  const old = core.withObservation(core.emptyMemory(), obs, NOW, null, 120);
  delete old.last_observation.tests_ms;
  assert.equal(core.validateMemory(old).ok, true, 'an older memory without tests_ms still loads');
  assert.equal(core.validateMemory({
    version: 1,
    stats: {},
    blocked: [],
    history: [],
    last_observation: { ts: 't', version: VERSION, checks_ok: 0, checks_failed: 0, failing: [], tests_total: 0, tests_passed: 0, tests_failed: 0, errors: 0, chosen: '', tests_ms: 'x' },
  }).ok, false, 'a bad tests_ms type is rejected');
});

/* ---------------- CLI fixture tests ---------------- */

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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent679-'));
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

test('cli: workflow_timeouts catches missing and bad timeouts and fix_workflow_timeouts repairs them', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    const clean = runJson(dir, ['run', '--no-tests']);
    const cleanCheck = clean.observation.checks.find((c) => c.name === 'workflow_timeouts');
    assert.equal(cleanCheck.ok, true);
    assert.ok(cleanCheck.detail.includes('jobs set timeout-minutes'), cleanCheck.detail);
    assert.equal(clean.chosen, null);

    const workflowPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const original = fs.readFileSync(workflowPath, 'utf8');
    const broken = original.replace('    timeout-minutes: 15\n', '');
    assert.notEqual(broken, original, 'the fixture browser job had a timeout');
    fs.writeFileSync(workflowPath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'workflow_timeouts');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('check.yml: job browser has no timeout-minutes'), check.detail);
    assert.equal(r1.chosen.kind, 'fix_workflow_timeouts');
    assert.equal(r1.chosen.context, '.github/workflows');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const fixed = fs.readFileSync(workflowPath, 'utf8');
    assert.ok(fixed.includes('  browser:\n    timeout-minutes: 15\n'), fixed.slice(fixed.indexOf('  browser:'), fixed.indexOf('  browser:') + 80));
    assert.equal(readMemoryFile(dir).stats.fix_workflow_timeouts.wins, 1);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'workflow_timeouts').ok, true);
    assert.equal(r2.chosen, null);

    fs.writeFileSync(workflowPath, original.replace('timeout-minutes: 15', 'timeout-minutes: 500'));
    const r3 = runJson(dir, ['run', '--no-tests']);
    const check3 = r3.observation.checks.find((c) => c.name === 'workflow_timeouts');
    assert.equal(check3.ok, false);
    assert.ok(check3.detail.includes('timeout-minutes is 500'), check3.detail);
    assert.equal(r3.chosen.kind, 'fix_workflow_timeouts');
    assert.equal(r3.result.ok, true);
    assert.ok(fs.readFileSync(workflowPath, 'utf8').includes('timeout-minutes: 15'));
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.observation.checks.find((c) => c.name === 'workflow_timeouts').ok, true);
    assert.equal(r4.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: workflow_permissions flags a workflow without top-level permissions and writes a report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    const clean = runJson(dir, ['run', '--no-tests']);
    const cleanCheck = clean.observation.checks.find((c) => c.name === 'workflow_permissions');
    assert.equal(cleanCheck.ok, true);
    assert.ok(cleanCheck.detail.includes('set top-level permissions'), cleanCheck.detail);
    const workflowPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const original = fs.readFileSync(workflowPath, 'utf8');
    const broken = original.replace('permissions:\n  contents: read\n\n', '');
    assert.notEqual(broken, original, 'the fixture workflow had a permissions block');
    fs.writeFileSync(workflowPath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'workflow_permissions');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('check.yml has no top-level permissions'), check.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'workflow_permissions');
    assert.equal(r1.result.ok, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('workflow_permissions'));
    assert.ok(report.includes('check.yml has no top-level permissions'));
    assert.ok(!fs.readFileSync(workflowPath, 'utf8').includes('permissions:'), 'the action never guesses permissions');
    fs.writeFileSync(workflowPath, original);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'workflow_permissions').ok, true);
    assert.equal(r2.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: script_syntax catches a broken userscript and writes a check report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    const clean = runJson(dir, ['run', '--no-tests']);
    const cleanCheck = clean.observation.checks.find((c) => c.name === 'script_syntax');
    assert.equal(cleanCheck.ok, true);
    assert.ok(cleanCheck.detail.includes('parses'), cleanCheck.detail);
    assert.equal(clean.chosen, null);

    const srcPath = path.join(dir, 'src', '020-config.js');
    const original = fs.readFileSync(srcPath, 'utf8');
    fs.writeFileSync(srcPath, original + '\nfunction ( {\n');
    build.build(dir);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'script_syntax');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('does not parse'), check.detail);
    assert.equal(r1.observation.checks.find((c) => c.name === 'build_fresh').ok, true, 'the bundle is rebuilt from the broken source');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'script_syntax');
    assert.equal(r1.result.ok, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('script_syntax'));
    fs.writeFileSync(srcPath, original);
    build.build(dir);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'script_syntax').ok, true);
    assert.equal(r2.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status prints low bound and win streak and the real cycle keeps tests_ms', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:00:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:05:00.000Z');
    writeMemoryFile(dir, mem);
    const idle = runJson(dir, ['run']);
    assert.equal(idle.chosen, null);
    assert.equal(idle.observation.tests.total, 2);
    assert.equal(typeof idle.observation.tests.ms, 'number');
    assert.ok(idle.observation.tests.ms >= 0);
    const memAfter = readMemoryFile(dir);
    assert.equal(memAfter.last_observation.tests_ms, idle.observation.tests.ms);
    assert.equal(core.validateMemory(memAfter).ok, true);

    const status = runJson(dir, ['status']);
    assert.ok(Math.abs(status.per_kind.repair_memory.low_bound - core.wilsonLower(2, 0)) < 1e-12);
    assert.ok(Math.abs(status.per_kind.repair_memory.contexts.memory.low_bound - core.wilsonLower(2, 0)) < 1e-12);
    assert.equal(status.per_kind.repair_memory.win_streak, 2);
    assert.equal(status.per_kind.repair_memory.contexts.memory.win_streak, 2);
    const text = runCli(dir, ['status']).stdout;
    assert.ok(text.includes('low '), text);
    assert.ok(text.includes('win streak 2'), text);
    assert.ok(text.includes('low bound '), text);
    assert.match(text, /\(tests \d+ ms\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: full repo copy cycle passes the new checks and reuses the test cache', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the clean fixture has nothing to fix');
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['version_sync', 'build_fresh', 'script_syntax', 'checksums', 'line_endings', 'secrets', 'source_layout', 'ci_pins', 'workflow_timeouts', 'workflow_permissions', 'changelog_entry', 'tests', 'readme_truth', 'agent_docs', 'release_docs', 'english', 'memory_valid', 'memory_health', 'ci_workflows', 'ci_node']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
      assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
    }
    assert.ok(checks.script_syntax.detail.includes('parses'));
    assert.ok(checks.workflow_timeouts.detail.includes('jobs set timeout-minutes'));
    assert.ok(checks.workflow_permissions.detail.includes('top-level permissions'));
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    assert.ok(r1.observation.tests.ms >= 0);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.last_observation.tests_ms, r1.observation.tests.ms);
    assert.equal(core.validateMemory(mem1).ok, true);
    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true, 'the unchanged tree reuses the saved test result');
    assert.equal(r2.observation.tests.ms, 0, 'a cached test run costs no test time');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: failing tests outrank a stale README count even with a learned README rate', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 999);
    let mem = core.emptyMemory();
    for (let i = 0; i < 6; i += 1) {
      mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: true, detail: 'README fixed' }, '2026-12-29T2' + i + ':00:00.000Z');
    }
    writeMemoryFile(dir, mem);
    fs.writeFileSync(path.join(dir, 'tests', 'sample.test.js'), "'use strict';\nconst test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('one', () => assert.equal(1 + 1, 2));\ntest('two', () => assert.equal(2 + 2, 5));\n");
    const rep = runJson(dir, ['run']);
    const checks = Object.fromEntries(rep.observation.checks.map((c) => [c.name, c]));
    assert.equal(checks.tests.ok, false);
    assert.equal(checks.readme_truth.ok, false);
    assert.equal(rep.chosen.kind, 'write_check_report');
    assert.equal(rep.chosen.context, 'tests');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.candidates.some((c) => c.kind === 'fix_readme_truth'), false, 'the README action waits while tests fail');
    assert.ok(fs.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('# syntax, version sync and 999 unit tests'), 'the README count is left for the next cycle');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core keeps the report line and adds low bound and win streak', () => {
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
    const obs = agent.observe();
    assert.equal(obs.version, VERSION);
    const rep = agent.run_cycle();
    assert.equal(rep.chosen.kind, 'repair_memory');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.chosen_caution, 0);
    assert.equal(rep.report_line, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    const mem = JSON.parse(store.get('sl.agent'));
    assert.equal(core.validateMemory(mem).ok, true);
    assert.equal(mem.last_observation.tests_ms, 0);
    const status = agent.status();
    assert.equal(status.per_kind.repair_memory.win_streak, 1);
    assert.ok(Math.abs(status.per_kind.repair_memory.low_bound - core.wilsonLower(1, 0)) < 1e-12);
    assert.ok(Math.abs(status.per_kind.repair_memory.contexts.memory.low_bound - core.wilsonLower(1, 0)) < 1e-12);
    assert.equal(status.per_kind.repair_memory.contexts.memory.win_streak, 1);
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
  for (const token of ['CAUTION_PENALTY', 'WILSON_Z', 'cautionPenalty', 'wilsonLower', 'winStreak', 'low_bound', 'win_streak', 'tests_ms', 'chosen_caution']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'script_syntax', 'scanWorkflowTimeouts', 'applyWorkflowTimeouts', 'checkScriptSyntax']) {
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
  for (const term of ['cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', 'Wilson']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  assert.ok(readme.includes(realLine), 'README shows the real run line');
  assert.ok(panel.includes('low_bound'), 'PANEL covers low_bound');
  assert.ok(panel.includes('win_streak'), 'PANEL covers win_streak');
  assert.ok(panel.includes('cautionPenalty'), 'PANEL covers cautionPenalty');
  assert.ok(panel.includes('workflow_timeouts'), 'PANEL covers workflow_timeouts');
  assert.ok(panel.includes('script_syntax'), 'PANEL covers script_syntax');
  assert.ok(panel.includes(realLine), 'PANEL shows the real run line');
  assert.ok(security.includes('workflow_timeouts'), 'SECURITY covers workflow_timeouts');
  assert.ok(security.includes('script_syntax'), 'SECURITY covers script_syntax');
  assert.ok(security.includes('low_bound'), 'SECURITY covers low_bound');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  for (const term of ['cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions']) {
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', realLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.78.0.md')), 'the 6.78.0 note is kept');
});
