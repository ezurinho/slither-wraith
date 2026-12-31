'use strict';

// Round 6.77: the repo agent learns faster and checks more. These tests prove
// the faster recency decay and window, context recent rates and confidence,
// cooldown backoff, CI cache, observation timing, the new line_endings,
// secrets and changelog_entry checks and their fix actions, the real CLI
// cycle on a repo copy and the browser adapter. Every test is offline: no
// live game, no network, no gh call.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const core = require('../src/agent.js');
const build = require('../tools/build.js');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const CLI = path.join(root, 'tools', 'agent-cli.mjs');
const DOT = '\u00b7';

function fakeAgent(options) {
  const opts = options || {};
  let memory = opts.memory || core.emptyMemory();
  const writes = [];
  let currentNow = opts.now || '2026-12-29T20:00:00.000Z';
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
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || '2026-12-29T20:00:00.000Z');
}

/* ---------------- core tests ---------------- */

test('core: recency decays faster and keeps only the newest 12 outcomes', () => {
  assert.equal(core.RECENT_DECAY, 0.6, 'the recency decay is faster than 0.7');
  assert.equal(core.RECENT_WINDOW, 12, 'the recency window is shorter than 20');
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:00.000Z');
  for (let i = 1; i <= 12; i += 1) mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:' + String(i).padStart(2, '0') + '.000Z');
  let losses = 0;
  let weight = 1;
  for (let i = 0; i < 12; i += 1) {
    losses += weight;
    weight *= core.RECENT_DECAY;
  }
  const recent = core.recentRate('fix', mem);
  assert.equal(recent, 1 / (losses + 2), 'the oldest win outside the window is ignored');
  assert.ok(recent < 0.3, '12 fresh losses push the recent rate under 0.3: ' + recent);
  assert.equal(core.rate('fix', mem), 2 / 15, 'the Laplace rate keeps the old win');

  let many = core.emptyMemory();
  for (let i = 0; i < 8; i += 1) many = outcome(many, 'fix', 'c', true, '2026-12-29T20:00:0' + i + '.000Z');
  many = outcome(many, 'fix', 'c', false, '2026-12-29T20:00:10.000Z');
  many = outcome(many, 'fix', 'c', false, '2026-12-29T20:00:11.000Z');
  assert.ok(core.recentRate('fix', many) < 0.45, 'two fresh losses pull the recent rate down fast');
  assert.ok(core.recentRate('fix', many) < core.rate('fix', many), 'the recent rate moves before the Laplace rate');
});

test('core: context recent rate and confidence show in status', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'fix', 'a', true, '2026-12-29T20:00:0' + i + '.000Z');
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'fix', 'b', i === 0, '2026-12-29T20:00:1' + i + '.000Z');
  assert.ok(core.contextRecentRate('fix', 'a', mem) > 0.7, 'the good scope has a high recent rate');
  assert.ok(core.contextRecentRate('fix', 'b', mem) < 0.5, 'the bad scope has a low recent rate');
  assert.equal(core.contextRecentRate('fix', 'missing', mem), core.contextRate('fix', 'missing', mem), 'an unknown scope falls back to the context rate');
  assert.equal(core.contextConfidence('fix', 'a', mem), 4 / 8);
  assert.equal(core.contextConfidenceLabel('fix', 'a', mem), 'medium');
  mem = outcome(mem, 'fix', 'a', true, '2026-12-29T20:00:20.000Z');
  assert.equal(core.contextConfidence('fix', 'a', mem), 5 / 9);
  assert.equal(core.contextConfidenceLabel('fix', 'a', mem), 'high');
  assert.equal(core.contextConfidence('fix', 'none', mem), 0);
  assert.equal(core.contextConfidenceLabel('fix', 'none', mem), 'low');
  const sum = core.summarize(mem, false);
  assert.equal(sum.confidence, 9 / 13, 'overall confidence grows with all tries');
  assert.equal(sum.confidence_label, 'high');
  assert.equal(sum.per_kind.fix.contexts.a.recent_rate, core.contextRecentRate('fix', 'a', mem));
  assert.equal(sum.per_kind.fix.contexts.a.confidence, 5 / 9);
  assert.equal(sum.per_kind.fix.contexts.a.confidence_label, 'high');
  assert.equal(sum.per_kind.fix.contexts.b.confidence, 4 / 8);
  assert.equal(sum.per_kind.fix.contexts.b.confidence_label, 'medium');
  const fake = fakeAgent({ memory: mem, now: '2026-12-29T20:30:00.000Z' });
  const status = fake.agent.status();
  assert.equal(status.per_kind.fix.contexts.a.confidence, 5 / 9);
  assert.equal(status.ci_cache, null);
  assert.equal(status.confidence, 9 / 13);
});

test('core: cooldown backoff doubles after repeated failures and caps at 7 days', () => {
  assert.equal(core.COOLDOWN_BACKOFF_AFTER, 3);
  assert.equal(core.cooldownFor(2), 6 * 60 * 60 * 1000);
  assert.equal(core.cooldownFor(3), 6 * 60 * 60 * 1000);
  assert.equal(core.cooldownFor(4), 12 * 60 * 60 * 1000);
  assert.equal(core.cooldownFor(5), 24 * 60 * 60 * 1000);
  assert.equal(core.cooldownFor(6), 48 * 60 * 60 * 1000);
  assert.equal(core.cooldownFor(8), core.MAX_COOLDOWN_MS);
  assert.equal(core.cooldownFor(50), core.MAX_COOLDOWN_MS);
  assert.equal(core.cooldownFor(4, 1000), 2000, 'a custom base cooldown backs off too');
  assert.equal(core.cooldownFor(3, 1000), 1000);

  let mem = core.emptyMemory();
  const cand = { kind: 'fix', context: 'c', score: 0.5 };
  mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:00.000Z');
  mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:01.000Z');
  assert.equal(core.blockEntry('fix', 'c', mem).until, '2026-12-30T02:00:01.000Z', 'two failures start a 6 hour cooldown');
  mem = outcome(mem, 'fix', 'c', false, '2026-12-30T03:00:00.000Z');
  assert.equal(core.blockEntry('fix', 'c', mem).failures, 3);
  assert.equal(core.blockEntry('fix', 'c', mem).until, '2026-12-30T09:00:00.000Z', 'a third failure keeps the 6 hour cooldown');
  mem = outcome(mem, 'fix', 'c', false, '2026-12-30T10:00:00.000Z');
  assert.equal(core.blockEntry('fix', 'c', mem).failures, 4);
  assert.equal(core.blockEntry('fix', 'c', mem).until, '2026-12-30T22:00:00.000Z', 'a fourth failure doubles the cooldown to 12 hours');
  mem = core.applyOutcome(mem, cand, { ok: true, detail: 'fixed' }, '2026-12-31T01:00:00.000Z');
  assert.equal(core.isBlocked('fix', 'c', mem), false, 'a win clears the backoff block');
  assert.equal(mem.stats.fix.streak, 0);
});

test('core: ci cache is saved, validated and pruned when stale', () => {
  const obs = {
    version: VERSION,
    tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'skipped' },
    checks: [],
    ci: {
      workflows: ['check.yml', 'release.yml'],
      repo: 'ezurinho/slither-wraith',
      last: { status: 'completed', conclusion: 'success', headSha: 'abc', workflow: 'CI' },
      cached: false,
      at: '2026-12-29T20:00:00.000Z',
    },
    errors: [],
    timestamp: '2026-12-29T20:00:00.000Z',
  };
  const cache = core.ciCacheOf(obs);
  assert.deepEqual(cache, {
    repo: 'ezurinho/slither-wraith',
    at: '2026-12-29T20:00:00.000Z',
    last: { status: 'completed', conclusion: 'success', headSha: 'abc', workflow: 'CI' },
  });
  assert.equal(core.ciCacheOf({ ci: { last: 'unknown' } }), null, 'an unknown CI state is not cached');
  assert.equal(core.ciCacheOf({ ci: { last: { status: 'completed' } } }), null, 'a run without a conclusion is not cached');
  let mem = core.withObservation(core.emptyMemory(), obs, '2026-12-29T20:00:00.000Z', null, 5);
  assert.deepEqual(mem.ci_cache, cache);
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(core.sanitizeMemory(mem).ci_cache.last.workflow, 'CI');
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], ci_cache: 'x' }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], ci_cache: { repo: 'r', at: 't', last: { status: 's' } } }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], ci_cache: { repo: 'r', at: 't', last: { status: 's', conclusion: 'c', headSha: 5 } } }).ok, false);

  const old = JSON.parse(JSON.stringify(mem));
  old.test_cache = { fp: 'x', total: 2, passed: 1, failed: 1, skipped: 0, at: '2026-12-29T20:00:00.000Z' };
  const health = core.memoryHealth(old, '2026-12-31T00:00:00.000Z');
  assert.equal(health.ok, false);
  assert.ok(health.detail.includes('old CI cache'), health.detail);
  assert.ok(health.detail.includes('test cache has failures'), health.detail);
  const pruned = core.pruneMemory(old, '2026-12-31T00:00:00.000Z');
  assert.equal(pruned.changed, true);
  assert.ok(pruned.detail.includes('old CI cache removed'), pruned.detail);
  assert.ok(pruned.detail.includes('failed test cache removed'), pruned.detail);
  assert.equal(pruned.memory.ci_cache, null);
  assert.equal(pruned.memory.test_cache, null);
  assert.equal(core.memoryHealth(pruned.memory, '2026-12-31T00:00:00.000Z').ok, true);
  const fresh = core.memoryHealth(mem, '2026-12-29T21:00:00.000Z');
  assert.equal(fresh.ok, true, 'a fresh CI cache is healthy');
});

test('core: observation snapshot records the cycle time in ms', () => {
  const rules = [() => ({ kind: 'good', context: 'c', title: 'good', reason: 'r', base: 0.8, expected: 'e' })];
  const fake = fakeAgent({ rules });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.result.ok, true);
  assert.equal(typeof rep.observe_ms, 'number');
  assert.ok(rep.observe_ms >= 0);
  const mem = fake.getMemory();
  assert.equal(typeof mem.last_observation.ms, 'number');
  assert.ok(mem.last_observation.ms >= 0);
  assert.equal(core.validateMemory(mem).ok, true);
  const old = JSON.parse(JSON.stringify(mem));
  delete old.last_observation.ms;
  assert.equal(core.validateMemory(old).ok, true, 'an old observation without ms is still valid');
  assert.equal(core.sanitizeMemory(old).last_observation.ms, 0);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], last_observation: { ts: 't', version: VERSION, checks_ok: 0, checks_failed: 0, failing: [], tests_total: 0, tests_passed: 0, tests_failed: 0, errors: 0, chosen: '', ms: -1 } }).ok, false);
  const idle = fakeAgent({ observation: { version: VERSION, tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'fake' }, checks: [], errors: [], timestamp: '2026-12-29T20:00:00.000Z' } });
  const dry = idle.agent.run_cycle({ dryRun: true });
  assert.ok(dry.observe_ms >= 0);
  assert.equal(idle.writes.length, 0);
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent677-'));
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

test('cli: line_endings catches CRLF and fix_line_endings converts files back to LF', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const util = path.join(dir, 'src', '030-utils.js');
    const text = fs.readFileSync(util, 'utf8');
    fs.writeFileSync(util, text.replace(/\n/g, '\r\n'));
    assert.ok(fs.readFileSync(util, 'utf8').includes('\r\n'));
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'line_endings');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('src/030-utils.js'), check.detail);
    assert.equal(r1.chosen.kind, 'fix_line_endings');
    assert.equal(r1.chosen.context, 'repo');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('converted CRLF to LF'), r1.result.detail);
    assert.equal(fs.readFileSync(util, 'utf8').includes('\r'), false, 'the file is LF again');
    assert.equal(readMemoryFile(dir).stats.fix_line_endings.wins, 1);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'line_endings').ok, true);
    assert.equal(r2.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: secrets check finds token-like strings and writes a report without the value', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const token = 'ghp' + '_' + 'A'.repeat(24);
    const securityPath = path.join(dir, 'SECURITY.md');
    const original = fs.readFileSync(securityPath, 'utf8');
    fs.writeFileSync(securityPath, original + '\n- test token ' + token + '\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'secrets');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('SECURITY.md:'), check.detail);
    assert.ok(!check.detail.includes(token), 'the check detail never prints the token');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'secrets');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('secrets'));
    assert.ok(report.includes('SECURITY.md:'));
    assert.ok(!report.includes(token), 'the check report never prints the token');
    fs.writeFileSync(securityPath, original);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'secrets').ok, true);
    assert.equal(r2.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: changelog_entry catches a wrong top entry and fix_changelog_entry repairs it', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const changelogPath = path.join(dir, 'CHANGELOG.md');
    fs.writeFileSync(changelogPath, '# Changelog\n\n## 6.76.0 - 2026-12-29\n\n- old note\n\n## ' + VERSION + ' - 2026-12-29\n\n- new note\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'changelog_entry');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('6.76.0'), check.detail);
    assert.equal(r1.chosen.kind, 'fix_changelog_entry');
    assert.equal(r1.chosen.context, 'CHANGELOG.md');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('moved'), r1.result.detail);
    const moved = fs.readFileSync(changelogPath, 'utf8');
    const firstHeading = moved.split('\n').find((l) => l.startsWith('## '));
    assert.match(firstHeading, new RegExp('^## ' + VERSION.replace(/\./g, '\\.') + ' - \\d{4}-\\d{2}-\\d{2}$'));
    assert.ok(moved.includes('## 6.76.0 - 2026-12-29'));
    assert.ok(moved.includes('- new note'));
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'changelog_entry').ok, true);
    assert.equal(r2.chosen, null);

    fs.writeFileSync(changelogPath, '# Changelog\n\n## 6.76.0 - 2026-12-29\n\n- old note\n');
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.observation.checks.find((c) => c.name === 'changelog_entry').ok, false);
    assert.equal(r3.chosen.kind, 'fix_changelog_entry');
    assert.equal(r3.result.ok, true);
    assert.ok(r3.result.detail.includes('added'), r3.result.detail);
    const added = fs.readFileSync(changelogPath, 'utf8');
    assert.match(added.split('\n').find((l) => l.startsWith('## ')), new RegExp('^## ' + VERSION.replace(/\./g, '\\.') + ' - \\d{4}-\\d{2}-\\d{2}$'));
    assert.ok(added.includes('- Version ' + VERSION + '.'));
    assert.ok(added.includes('## 6.76.0 - 2026-12-29'));
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: CI lookup is cached in ci_cache and reused, then refreshed or kept stale', async () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const { createNodeAgent } = await import(pathToFileURL(CLI).href);
    let nowMs = Date.parse('2026-12-29T20:00:00.000Z');
    let calls = 0;
    let fail = false;
    const fetchCi = () => {
      calls += 1;
      if (fail) throw new Error('gh down');
      return { status: 'completed', conclusion: 'success', headSha: 'abc123', workflowName: 'CI' };
    };
    const node = createNodeAgent(dir, {
      skipTests: true,
      now: () => new Date(nowMs).toISOString(),
      fetchCi,
    });
    const r1 = node.run_cycle({ skipTests: true });
    assert.equal(r1.chosen, null);
    assert.equal(calls, 1);
    assert.equal(r1.observation.ci.cached, false);
    assert.deepEqual(r1.observation.ci.last, { status: 'completed', conclusion: 'success', headSha: 'abc123', workflow: 'CI' });
    let mem = readMemoryFile(dir);
    assert.equal(mem.ci_cache.repo, 'ezurinho/slither-wraith');
    assert.equal(mem.ci_cache.at, '2026-12-29T20:00:00.000Z');
    assert.equal(mem.ci_cache.last.workflow, 'CI');
    assert.equal(core.validateMemory(mem).ok, true);

    nowMs += 5 * 60 * 1000;
    const r2 = node.run_cycle({ skipTests: true });
    assert.equal(calls, 1, 'a fresh cache skips the gh call');
    assert.equal(r2.observation.ci.cached, true);
    assert.equal(r2.observation.ci.at, '2026-12-29T20:00:00.000Z');
    mem = readMemoryFile(dir);
    assert.equal(mem.ci_cache.at, '2026-12-29T20:00:00.000Z', 'a cached cycle keeps the cache time');

    nowMs += 6 * 60 * 1000;
    const r3 = node.run_cycle({ skipTests: true });
    assert.equal(calls, 2, 'an old cache calls gh again');
    assert.equal(r3.observation.ci.cached, false);
    assert.equal(r3.observation.ci.at, new Date(nowMs).toISOString());
    mem = readMemoryFile(dir);
    const freshAt = mem.ci_cache.at;

    nowMs += 11 * 60 * 1000;
    fail = true;
    const r4 = node.run_cycle({ skipTests: true });
    assert.equal(calls, 3);
    assert.equal(r4.observation.ci.cached, true, 'a failed lookup falls back to the last good cache');
    assert.equal(r4.observation.ci.last.conclusion, 'success');
    assert.equal(r4.observation.ci.at, freshAt);
    mem = readMemoryFile(dir);
    assert.equal(mem.ci_cache.at, freshAt);

    const status = node.status();
    assert.equal(status.ci_cache.last.status, 'completed');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('ci: completed (success) CI at ' + freshAt), text);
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
    for (const name of ['line_endings', 'secrets', 'changelog_entry', 'version_sync', 'build_fresh', 'checksums', 'tests', 'readme_truth', 'agent_docs', 'release_docs', 'english', 'memory_valid', 'memory_health', 'ci_workflows', 'ci_node']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
      assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
    }
    assert.ok(checks.line_endings.detail.includes('text files use LF'), checks.line_endings.detail);
    assert.ok(checks.secrets.detail.includes('no secret-like tokens'), checks.secrets.detail);
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    assert.equal(r1.observation.ci.cached, false);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.test_cache.total, 2);
    assert.equal(mem1.ci_cache, null, 'an offline observation stores no CI cache');
    assert.equal(typeof mem1.last_observation.ms, 'number');
    assert.ok(mem1.last_observation.ms >= 0);
    assert.equal(core.validateMemory(mem1).ok, true);

    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true, 'the unchanged tree reuses the saved test result');
    assert.ok(r2.observation.checks.find((c) => c.name === 'tests').detail.includes('(cached)'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status text shows per-context confidence, recent rate and overall confidence', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:00:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.5 }, { ok: true, detail: 'README updated' }, '2026-12-29T20:01:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.5 }, { ok: true, detail: 'README updated' }, '2026-12-29T20:02:00.000Z');
    writeMemoryFile(dir, mem);
    runJson(dir, ['run', '--no-tests']);
    const status = runJson(dir, ['status', '--no-tests']);
    assert.equal(status.confidence, 3 / 7);
    assert.equal(status.confidence_label, 'medium');
    assert.equal(status.per_kind.fix_readme_truth.contexts['README.md'].confidence, 2 / 6);
    assert.equal(status.per_kind.fix_readme_truth.contexts['README.md'].confidence_label, 'medium');
    assert.ok(status.per_kind.fix_readme_truth.contexts['README.md'].recent_rate > 0.7);
    assert.ok(status.last_observation.ms >= 0);
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('agent: hit rate 100% (3/3) ' + DOT + ' 0 blocked'), text);
    assert.ok(text.includes('context README.md: 2/2 wins, rate 75%, recent 72%, confidence 33% (medium)'), text);
    assert.ok(text.includes('confidence: 43% (medium)'), text);
    assert.ok(text.includes('observation: '), text);
    assert.ok(text.includes('nothing chosen'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core learns faster and status shows context confidence', () => {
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
    assert.equal(obs.checks.map((c) => c.name).join(','), 'storage,memory_valid,memory_health,update_stage,panel_mounted');
    assert.equal(obs.version, VERSION);
    const rep = agent.run_cycle();
    assert.equal(rep.chosen.kind, 'repair_memory');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.report_line, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    const mem = JSON.parse(store.get('sl.agent'));
    assert.equal(core.validateMemory(mem).ok, true);
    assert.equal(mem.ci_cache, null);
    assert.equal(typeof mem.last_observation.ms, 'number');
    const status = agent.status();
    assert.equal(status.confidence, 0.2);
    assert.equal(status.confidence_label, 'low');
    assert.equal(status.per_kind.repair_memory.contexts.memory.confidence, 0.2);
    assert.equal(status.per_kind.repair_memory.contexts.memory.confidence_label, 'low');
    assert.equal(status.per_kind.repair_memory.contexts.memory.recent_rate, 2 / 3);
    const idle = agent.run_cycle();
    assert.equal(idle.chosen, null);
    assert.equal(idle.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    assert.equal(JSON.parse(store.get('sl.agent')).history.length, 1);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

/* ---------------- build and docs tests ---------------- */

test('the userscript carries 6.87.0 and the new agent learning tokens', () => {
  assert.equal(VERSION, '6.87.0');
  assert.ok(source.includes('// @version      6.87.0'));
  assert.ok(source.includes('const VERSION = "6.87.0";'));
  assert.ok(meta.includes('// @version      6.87.0'));
  const assembled = build.assemble();
  const agentAt = assembled.indexOf('var SlitherWraithAgentCore = (function () {');
  const bootAt = assembled.indexOf('/* ---------------- boot ---------------- */');
  assert.ok(agentAt > 0 && bootAt > agentAt, 'agent.js is joined before boot');
  for (const token of ['cooldownFor', 'MAX_COOLDOWN_MS', 'COOLDOWN_BACKOFF_AFTER', 'contextRecentRate', 'contextConfidence', 'ciCacheOf', 'ci_cache', 'RECENT_WINDOW', 'CACHE_STALE_MS']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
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
  for (const term of ['line_endings', 'fix_line_endings', 'secrets', 'changelog_entry', 'ci_cache', '30 minutes', '10 minutes', 'cooldown', 'confidence']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  assert.ok(readme.includes('agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked'), 'README shows the real run line');
  assert.ok(panel.includes('line_endings') || panel.includes('cooldown'), 'PANEL covers the learning');
  assert.ok(panel.includes('confidence'), 'PANEL covers confidence');
  assert.ok(security.includes('secrets'), 'SECURITY covers the secrets check');
  assert.ok(security.includes('line_endings') || security.includes('line endings'), 'SECURITY covers line endings');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(changelog.includes('line_endings'), 'CHANGELOG names the line endings check');
  assert.ok(changelog.includes('secrets'), 'CHANGELOG names the secrets check');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  assert.ok(research.includes('line_endings'), 'the research note covers line endings');
  assert.ok(research.includes('ci_cache'), 'the research note covers the CI cache');
  assert.ok(research.includes('agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked'), 'the research note shows the real run line');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.76.0.md')), 'the 6.76.0 note is kept');
});
