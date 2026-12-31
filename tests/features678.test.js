'use strict';

// Round 6.78: the repo agent explores with UCB, learns with time-aware rates
// and checks more. These tests prove the UCB bonus and pick, the time-decayed
// tries, the time-aware recent rate, the new source_layout and ci_pins checks
// and fix_source_layout, the single-pass observation, the real CLI cycle on a
// repo copy and the browser adapter. Every test is offline: no live game, no
// network, no gh call.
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

test('core: UCB exploration picks a close uncertain action and keeps a clear top action', () => {
  assert.equal(core.UCB_C, 0.1);
  assert.equal(core.TIME_HALF_LIFE_MS, 3 * DAY_MS);
  let mem = core.emptyMemory();
  for (let i = 0; i < 10; i += 1) {
    mem = outcome(mem, 'known', 'c', false, NOW);
    mem = outcome(mem, 'known', 'c', true, NOW);
  }
  assert.equal(core.totalTries(mem), 20);
  assert.equal(core.candidateTries('known', 'c', mem), 20);
  assert.equal(core.candidateTries('fresh', 'c', mem), 0);
  assert.equal(mem.blocked.length, 0, 'the known action is not blocked');

  const rules = [
    () => ({ kind: 'known', context: 'c', title: 'known action', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'fresh', context: 'c', title: 'fresh action', reason: 'r', base: 0.62, expected: 'e' }),
  ];
  const list = core.rankCandidates({}, mem, rules);
  assert.deepEqual(Object.keys(list[0]).sort(), ['base', 'context', 'expected', 'id', 'kind', 'reason', 'score', 'title'], 'the candidate shape stays the same');
  assert.equal(list[0].kind, 'known', 'decide() still ranks by the contract score');
  assert.ok(list[0].score > list[1].score, 'the known action has the higher score');
  const known = list[0];
  const fresh = list[1];
  assert.ok(core.ucbBonus(fresh, mem, NOW) > core.ucbBonus(known, mem, NOW), 'the untried action gets the bigger bonus');
  assert.equal(core.ucbScore(fresh, mem, NOW), fresh.score + core.ucbBonus(fresh, mem, NOW));
  const picked = core.pickAllowed(list, mem, NOW);
  assert.equal(picked.candidate.kind, 'fresh', 'UCB picks the close, uncertain action');
  assert.ok(picked.bonus > 0);
  assert.ok(picked.score > core.ucbScore(known, mem, NOW));

  const gapRules = [
    () => ({ kind: 'known', context: 'c', title: 'known action', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'fresh', context: 'c', title: 'fresh action', reason: 'r', base: 0.4, expected: 'e' }),
  ];
  const gapList = core.rankCandidates({}, mem, gapRules);
  assert.equal(core.pickAllowed(gapList, mem, NOW).candidate.kind, 'known', 'a clear top action is not overtaken');

  const actions = {
    known: () => ({ ok: true, changed: true, detail: 'known fixed' }),
    fresh: () => ({ ok: true, changed: true, detail: 'fresh fixed' }),
  };
  const fake = fakeAgent({ rules, memory: mem, actions, now: NOW });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.chosen.kind, 'fresh');
  assert.equal(rep.explored, true, 'a UCB pick is reported as exploration');
  assert.equal(rep.explore_reason, 'ucb');
  assert.equal(rep.explored_from, 'known:c');
  assert.ok(rep.chosen_ucb > 0);
  assert.equal(rep.memory.per_kind.fresh.wins, 1);

  const gapFake = fakeAgent({ rules: gapRules, memory: mem, actions, now: NOW });
  const gapRep = gapFake.agent.run_cycle();
  assert.equal(gapRep.chosen.kind, 'known');
  assert.equal(gapRep.explored, false);
  assert.equal(gapRep.explore_reason, '');
});

test('core: time-decayed tries raise the UCB bonus for a stale action', () => {
  let stale = core.emptyMemory();
  for (let i = 0; i < 6; i += 1) stale = outcome(stale, 'fix', 'c', true, '2026-12-24T12:00:00.000Z');
  let fresh = core.emptyMemory();
  for (let i = 0; i < 6; i += 1) fresh = outcome(fresh, 'fix', 'c', true, NOW);
  assert.equal(core.effectiveTries('fix', 'c', stale, '2026-12-24T12:00:00.000Z'), 6, 'no decay right after the last try');
  assert.equal(core.effectiveTries('fix', 'c', stale, NOW), 1.5, 'six days later the tries decay to a quarter (3 day half-life)');
  assert.equal(core.effectiveTries('fix', 'c', fresh, NOW), 6);
  assert.equal(core.effectiveTries('never', 'c', stale, NOW), 0);
  const cand = { kind: 'fix', context: 'c', base: 0.6, score: 0.4 };
  assert.ok(core.ucbBonus(cand, stale, NOW) > core.ucbBonus(cand, fresh, NOW), 'a stale action gets a bigger exploration bonus');
  assert.equal(core.ucbBonus(cand, stale, NOW), core.ucbBonus(cand, stale, NOW));

  const badTime = { version: 1, stats: { fix: { wins: 2, losses: 0, tries: 2, streak: 0, last: 'not a time' } }, contexts: {}, blocked: [], history: [] };
  assert.equal(core.effectiveTries('fix', 'c', badTime, NOW), 2, 'a bad last time keeps the plain tries');
  const future = { version: 1, stats: { fix: { wins: 2, losses: 0, tries: 2, streak: 0, last: '2099-01-01T00:00:00.000Z' } }, contexts: {}, blocked: [], history: [] };
  assert.equal(core.effectiveTries('fix', 'c', future, NOW), 2, 'a future last time keeps the plain tries');
  assert.equal(core.pickAllowed([], stale, NOW), null);
});

test('core: time-aware recent rate fades old outcomes and shows in status', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, '2026-12-24T12:00:00.000Z');
  mem = outcome(mem, 'fix', 'a', false, NOW);
  assert.equal(core.recentRate('fix', mem), (0.6 + 1) / (0.6 + 1 + 2), 'the positional rate weights by age order');
  assert.equal(core.timeRecentRate('fix', mem, NOW), (0.25 + 1) / (0.25 + 1 + 2), 'the old win fades with a 3 day half-life');
  assert.ok(core.timeRecentRate('fix', mem, NOW) < core.recentRate('fix', mem), 'the time-aware rate drops faster on a stale win');
  assert.equal(core.contextTimeRecentRate('fix', 'a', mem, NOW), core.timeRecentRate('fix', mem, NOW));
  assert.equal(core.contextTimeRecentRate('fix', 'missing', mem, NOW), core.contextRate('fix', 'missing', mem));
  assert.equal(core.timeRecentRate('fresh', mem, NOW), core.rate('fresh', mem));

  let scoped = core.emptyMemory();
  scoped = outcome(scoped, 'fix', 'a', true, NOW);
  scoped = outcome(scoped, 'fix', 'b', false, NOW);
  assert.equal(core.contextTimeRecentRate('fix', 'a', scoped, NOW), 2 / 3);
  assert.equal(core.contextTimeRecentRate('fix', 'b', scoped, NOW), 1 / 3);
  assert.equal(core.timeRecentRate('fix', scoped, NOW), (1 + 1) / (1 + 1 + 2), 'same-time outcomes count once each');

  let old = core.emptyMemory();
  old = outcome(old, 'fix', 'c', true, 't1');
  old = outcome(old, 'fix', 'c', false, 't2');
  assert.equal(core.timeRecentRate('fix', old, NOW), core.recentRate('fix', old), 'a bad timestamp falls back to the positional weights');

  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.per_kind.fix.time_rate, core.timeRecentRate('fix', mem, NOW));
  assert.equal(sum.per_kind.fix.contexts.a.time_rate, core.contextTimeRecentRate('fix', 'a', mem, NOW));
  assert.equal(core.validateMemory(mem).ok, true, 'memory schema stays version 1');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent678-'));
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

test('cli: source_layout catches missing and stale rows and fix_source_layout repairs them', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const original = fs.readFileSync(readmePath, 'utf8');
    const row = original.split('\n').find((l) => l.startsWith('| `030-utils.js` |'));
    assert.ok(row, 'the fixture README lists 030-utils.js');
    let broken = original.replace(row + '\n', '');
    broken = broken.replace('| `280-boot.js` |', '| `999-old.js` | old file |\n| `280-boot.js` |');
    fs.writeFileSync(readmePath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'source_layout');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('missing 030-utils.js'), check.detail);
    assert.ok(check.detail.includes('stale 999-old.js'), check.detail);
    assert.equal(r1.chosen.kind, 'fix_source_layout');
    assert.equal(r1.chosen.context, 'README.md');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('added 030-utils.js'), r1.result.detail);
    assert.ok(r1.result.detail.includes('removed 999-old.js'), r1.result.detail);
    const fixed = fs.readFileSync(readmePath, 'utf8');
    assert.ok(fixed.includes('| `030-utils.js` |'), 'the missing row is back');
    assert.ok(!fixed.includes('999-old.js'), 'the stale row is gone');
    assert.ok(fixed.indexOf('| `030-utils.js` |') < fixed.indexOf('| `040-sound.js` |'), 'the rows stay in build order');
    assert.equal(readMemoryFile(dir).stats.fix_source_layout.wins, 1);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'source_layout').ok, true);
    assert.equal(r2.chosen, null);

    const start = fixed.indexOf('## Source layout');
    const next = fixed.indexOf('\n## ', start + 1);
    const noSection = next > start ? fixed.slice(0, start) + fixed.slice(next + 1) : fixed.slice(0, start);
    fs.writeFileSync(readmePath, noSection);
    const r3 = runJson(dir, ['run', '--no-tests']);
    const check3 = r3.observation.checks.find((c) => c.name === 'source_layout');
    assert.equal(check3.ok, false);
    assert.ok(check3.detail.includes('no Source layout section'), check3.detail);
    assert.equal(r3.chosen.kind, 'fix_source_layout');
    assert.equal(r3.result.ok, true);
    assert.equal(r3.result.changed, true);
    assert.ok(r3.result.detail.includes('added with 31 src files'), r3.result.detail);
    const added = fs.readFileSync(readmePath, 'utf8');
    assert.ok(added.includes('## Source layout'));
    assert.ok(added.includes('| `agent.js` |'));
    assert.ok(added.indexOf('| `agent.js` |') < added.indexOf('| `280-boot.js` |'));
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen, null, 'the repaired layout is clean');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: ci_pins catches an unpinned workflow action and writes a check report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const clean = runJson(dir, ['run', '--no-tests']);
    const cleanCheck = clean.observation.checks.find((c) => c.name === 'ci_pins');
    assert.equal(cleanCheck.ok, true);
    assert.ok(cleanCheck.detail.includes('all 6 workflow actions are pinned to a commit SHA'), cleanCheck.detail);
    assert.equal(clean.chosen, null);
    const workflowPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const original = fs.readFileSync(workflowPath, 'utf8');
    const broken = original.replace(/uses: actions\/checkout@[0-9a-f]{40}/, 'uses: actions/checkout@v4');
    assert.notEqual(broken, original, 'the fixture workflow had a pinned checkout action');
    fs.writeFileSync(workflowPath, broken);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const check = r1.observation.checks.find((c) => c.name === 'ci_pins');
    assert.equal(check.ok, false);
    assert.ok(check.detail.includes('check.yml:'), check.detail);
    assert.ok(check.detail.includes('actions/checkout@v4'), check.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'ci_pins');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('ci_pins'));
    assert.ok(report.includes('actions/checkout@v4'));
    fs.writeFileSync(workflowPath, original);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.observation.checks.find((c) => c.name === 'ci_pins').ok, true);
    assert.equal(r2.chosen, null);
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
    for (const name of ['version_sync', 'build_fresh', 'checksums', 'line_endings', 'secrets', 'source_layout', 'ci_pins', 'changelog_entry', 'tests', 'readme_truth', 'agent_docs', 'release_docs', 'english', 'memory_valid', 'memory_health', 'ci_workflows', 'ci_node']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
      assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
    }
    assert.ok(checks.source_layout.detail.includes('lists all 31 src files'), checks.source_layout.detail);
    assert.ok(checks.ci_pins.detail.includes('pinned to a commit SHA'), checks.ci_pins.detail);
    assert.equal(r1.observation.tests.cached, false);
    assert.equal(r1.observation.tests.total, 2);
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.test_cache.total, 2);
    assert.equal(typeof mem1.last_observation.ms, 'number');
    assert.ok(mem1.last_observation.ms >= 0);
    assert.equal(core.validateMemory(mem1).ok, true);
    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true, 'the unchanged tree reuses the saved test result');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: failing tests outrank a stale README test count', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 999);
    fs.writeFileSync(path.join(dir, 'tests', 'sample.test.js'), "'use strict';\nconst test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('one', () => assert.equal(1 + 1, 2));\ntest('two', () => assert.equal(2 + 2, 5));\n");
    const r1 = runJson(dir, ['run']);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(checks.tests.ok, false);
    assert.equal(checks.readme_truth.ok, false);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'tests');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('tests'));
    assert.ok(report.includes('tests passed, 1 failed'));
    assert.ok(fs.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('# syntax, version sync and 999 unit tests'), 'the README count is left for the next cycle');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status prints the time-aware rate for kinds and contexts', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:00:00.000Z');
    writeMemoryFile(dir, mem);
    const idle = runJson(dir, ['run', '--no-tests']);
    assert.equal(idle.chosen, null);
    const status = runJson(dir, ['status', '--no-tests']);
    assert.equal(typeof status.per_kind.repair_memory.time_rate, 'number');
    assert.equal(typeof status.per_kind.repair_memory.contexts.memory.time_rate, 'number');
    assert.ok(Math.abs(status.per_kind.repair_memory.time_rate - core.timeRecentRate('repair_memory', mem, status.last_observation.ts)) < 1e-6, 'status time_rate matches the time-aware rate');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('agent: hit rate 100% (1/1) ' + DOT + ' 0 blocked'), text);
    assert.ok(text.includes('confidence 20% (low), time '), text);
    assert.match(text, /time \d+%/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core adds UCB and time_rate and keeps the report line', () => {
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
    assert.equal(typeof mem.last_observation.ms, 'number');
    const status = agent.status();
    assert.equal(typeof status.per_kind.repair_memory.time_rate, 'number');
    assert.equal(typeof status.per_kind.repair_memory.contexts.memory.time_rate, 'number');
    assert.ok(Math.abs(status.per_kind.repair_memory.contexts.memory.time_rate - core.contextTimeRecentRate('repair_memory', 'memory', mem, status.last_observation.ts)) < 1e-6);
    assert.ok(Math.abs(status.per_kind.repair_memory.time_rate - core.timeRecentRate('repair_memory', mem, status.last_observation.ts)) < 1e-6);
    assert.equal(typeof agent.effective_rate('repair_memory', 'memory'), 'number');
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
  for (const token of ['UCB_C', 'TIME_HALF_LIFE_MS', 'timeRecentRate', 'contextTimeRecentRate', 'effectiveTries', 'ucbBonus', 'ucbScore', 'pickAllowed']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['source_layout', 'ci_pins', 'fix_source_layout', 'applySourceLayout', 'makeReader']) {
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
  for (const term of ['source_layout', 'fix_source_layout', 'ci_pins', 'UCB', 'time_rate', 'time-aware', 'read once per cycle', '3 day half-life']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  assert.ok(readme.includes(realLine), 'README shows the real run line');
  assert.ok(panel.includes('UCB'), 'PANEL covers UCB');
  assert.ok(panel.includes('time_rate'), 'PANEL covers time_rate');
  assert.ok(panel.includes('source_layout'), 'PANEL covers source_layout');
  assert.ok(panel.includes('ci_pins'), 'PANEL covers ci_pins');
  assert.ok(panel.includes(realLine), 'PANEL shows the real run line');
  assert.ok(security.includes('source_layout'), 'SECURITY covers source_layout');
  assert.ok(security.includes('ci_pins'), 'SECURITY covers ci_pins');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  for (const term of ['UCB', 'time_rate', 'source_layout', 'fix_source_layout', 'ci_pins']) {
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['UCB', 'time_rate', 'source_layout', 'ci_pins', realLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.77.0.md')), 'the 6.77.0 note is kept');
});
