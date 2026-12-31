'use strict';

// Round 6.75: the repo agent. The pure core is src/agent.js (built into the
// userscript and loaded by tools/agent-cli.mjs). These tests prove the
// learning contract, the Node checks and actions on a temp copy of the repo,
// the CLI commands, and the panel agent line in a stub DOM. Every test is
// offline: no live game, no network, no gh call.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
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

/* ---------------- core tests ---------------- */

function fakeAgent(options) {
  const opts = options || {};
  let memory = opts.memory || core.emptyMemory();
  const writes = [];
  const actions = opts.actions || {
    good: () => ({ ok: true, changed: true, detail: 'fixed' }),
    bad: () => ({ ok: false, changed: false, detail: 'nope' }),
  };
  const agent = core.createAgent({
    now: () => opts.now || '2026-12-29T20:00:00.000Z',
    readMemory: () => (opts.nullMemory ? null : memory),
    writeMemory: (mem) => { memory = mem; writes.push(mem); },
    observe: () => opts.observation || { version: '6.87.0', checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: '2026-12-29T20:00:00.000Z' },
    rules: opts.rules || [],
    actions: actions,
  });
  return { agent, writes, getMemory: () => memory, setMemory: (m) => { memory = m; } };
}

test('core: initial rate is 0.5 and candidate scores use it', () => {
  const mem = core.emptyMemory();
  assert.equal(core.rate('anything', mem), 0.5, 'a new kind starts at 0.5');
  const rules = [
    () => ({ kind: 'a', context: 'c', title: 'do a', reason: 'r', base: 0.8, expected: 'e' }),
    () => ({ kind: 'b', context: 'c', title: 'do b', reason: 'r', base: 0.6, expected: 'e' }),
  ];
  const { agent } = fakeAgent({ rules, memory: mem });
  const list = agent.decide({ checks: [] });
  assert.equal(list.length, 2);
  assert.deepEqual(Object.keys(list[0]).sort(), ['base', 'context', 'expected', 'id', 'kind', 'reason', 'score', 'title']);
  assert.equal(list[0].kind, 'a');
  assert.equal(list[0].score, 0.8 * (0.25 + 0.75 * 0.5), 'score uses the 0.5 prior');
  assert.equal(list[1].score, 0.6 * (0.25 + 0.75 * 0.5));
  assert.equal(list[0].id, 'a:c');
  assert.equal(list[0].context, 'c');
  assert.equal(list[0].expected, 'e');
});

test('core: wins raise the rate and the score and change the chosen action', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'fix', context: 'repo', score: 0.4 };
  for (let i = 0; i < 3; i += 1) {
    mem = core.applyOutcome(mem, cand, { ok: true, detail: 'fixed' }, '2026-12-29T20:0' + i + ':00.000Z');
  }
  assert.equal(mem.stats.fix.wins, 3);
  assert.equal(mem.stats.fix.tries, 3);
  assert.equal(core.rate('fix', mem), 4 / 5, 'three wins move the rate to 0.8');
  assert.ok(core.score(0.6, core.rate('fix', mem)) > core.score(0.6, 0.5), 'the score rises with the rate');

  const rules = [
    (obs) => (obs.slow ? { kind: 'slow', context: 'c', title: 'slow', reason: 'r', base: 0.6, expected: 'e' } : null),
    (obs) => (obs.fast ? { kind: 'fast', context: 'c', title: 'fast', reason: 'r', base: 0.6, expected: 'e' } : null),
  ];
  const seeded = core.applyOutcome(core.applyOutcome(core.emptyMemory(), { kind: 'fast', context: 'c', score: 0.3 }, { ok: true }, 't1'), { kind: 'fast', context: 'c', score: 0.3 }, { ok: true }, 't2');
  const { agent } = fakeAgent({ rules, memory: seeded });
  const list = agent.decide({ slow: true, fast: true });
  assert.equal(list[0].kind, 'fast', 'the learned kind wins the tie on base');
  assert.ok(list[0].score > list[1].score);
  assert.equal(list[0].score, 0.6 * (0.25 + 0.75 * core.effectiveRate('fast', 'c', seeded)));
});

test('core: two failures of the same kind and context block it and run_cycle skips it', () => {
  const rules = [
    () => ({ kind: 'bad', context: 'c1', title: 'bad one', reason: 'r', base: 0.9, expected: 'e' }),
    () => ({ kind: 'good', context: 'c2', title: 'good one', reason: 'r', base: 0.5, expected: 'e' }),
  ];
  const fake = fakeAgent({ rules });
  const r1 = fake.agent.run_cycle();
  assert.equal(r1.chosen.kind, 'bad');
  assert.equal(r1.result.ok, false);
  assert.equal(r1.memory.blocked.length, 0, 'one failure does not block yet');
  assert.equal(r1.memory.per_kind.bad.losses, 1);
  assert.equal(core.rate('bad', fake.getMemory()), 1 / 3);

  const r2 = fake.agent.run_cycle();
  assert.equal(r2.chosen.kind, 'bad', 'the second try is allowed');
  assert.equal(r2.memory.blocked.length, 1);
  assert.deepEqual({ kind: r2.memory.blocked[0].kind, context: r2.memory.blocked[0].context, failures: r2.memory.blocked[0].failures }, { kind: 'bad', context: 'c1', failures: 2 });
  assert.equal(core.isBlocked('bad', 'c1', fake.getMemory()), true);

  const r3 = fake.agent.run_cycle();
  assert.equal(r3.chosen.kind, 'good', 'the blocked action is skipped');
  assert.equal(r3.result.ok, true);
  assert.equal(r3.memory.per_kind.good.wins, 1);
  assert.equal(r3.memory.blocked.length, 1, 'the blocked action stays blocked');
  assert.ok(r3.report_line.startsWith('agent: good one ' + DOT + ' hit rate 33% (1/3) ' + DOT + ' 1 blocked'), r3.report_line);
});

test('core: a success clears a block and resets the failure streak', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'fix', context: 'c', score: 0.5 };
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, 't1');
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, 't2');
  assert.equal(core.isBlocked('fix', 'c', mem), true);
  assert.equal(core.failureStreak(mem.history, 'fix', 'c'), 2);
  mem = core.applyOutcome(mem, cand, { ok: true, detail: 'ok' }, 't3');
  assert.equal(core.isBlocked('fix', 'c', mem), false, 'a win clears the block');
  assert.equal(core.failureStreak(mem.history, 'fix', 'c'), 0);
  assert.equal(mem.blocked.length, 0);
  assert.equal(mem.stats.fix.wins, 1);
  assert.equal(mem.stats.fix.losses, 2);
  assert.equal(mem.stats.fix.tries, 3);
  // A different context is not blocked by the failure.
  let other = core.emptyMemory();
  other = core.applyOutcome(other, cand, { ok: false, detail: 'x' }, 't1');
  other = core.applyOutcome(other, { kind: 'fix', context: 'other', score: 0.5 }, { ok: false, detail: 'x' }, 't2');
  assert.equal(core.isBlocked('fix', 'c', other), false, 'two different contexts do not block');
  assert.equal(core.isBlocked('fix', 'other', other), false);
});

test('core: memory survives a save and reload with the same stats', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent-core-'));
  const file = path.join(dir, 'memory.json');
  try {
    const write = (mem) => fs.writeFileSync(file, JSON.stringify(mem));
    const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
    const rules = [() => ({ kind: 'fix', context: 'c', title: 'fix it', reason: 'r', base: 0.7, expected: 'e' })];
    const actions = { fix: () => ({ ok: true, changed: true, detail: 'fixed' }) };
    const first = core.createAgent({ readMemory: () => (fs.existsSync(file) ? read() : null), writeMemory: write, observe: () => ({ checks: [] }), rules, actions });
    const rep = first.run_cycle();
    assert.equal(rep.result.ok, true);
    const second = core.createAgent({ readMemory: () => (fs.existsSync(file) ? read() : null), writeMemory: write, observe: () => ({ checks: [] }), rules, actions });
    const status = second.status();
    assert.equal(status.hit_rate, 1);
    assert.equal(status.wins, 1);
    assert.equal(status.tries, 1);
    assert.equal(status.per_kind.fix.wins, 1);
    assert.equal(status.per_kind.fix.tries, 1);
    assert.equal(status.last.kind, 'fix');
    assert.equal(status.last.ok, true);
    assert.equal(status.last.detail, 'fixed');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).version, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('core: history keeps the newest 200 entries', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'fix', context: 'c', score: 0.5 };
  for (let i = 0; i < 205; i += 1) {
    mem = core.applyOutcome(mem, cand, { ok: true, detail: 'run ' + i }, '2026-12-29T20:00:' + String(i).padStart(2, '0') + '.000Z');
  }
  assert.equal(mem.history.length, 200);
  assert.equal(mem.history[0].detail, 'run 5', 'the five oldest entries are dropped');
  assert.equal(mem.history[199].detail, 'run 204');
  assert.equal(mem.stats.fix.tries, 205, 'stats keep the full count');
});

test('core: dry-run changes no files and keeps memory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent-dry-'));
  const file = path.join(dir, 'out.txt');
  const memoryFile = path.join(dir, 'memory.json');
  try {
    const rules = [() => ({ kind: 'write', context: 'c', title: 'write a file', reason: 'r', base: 0.8, expected: 'e' })];
    const actions = {
      write: () => { fs.writeFileSync(file, 'changed'); return { ok: true, changed: true, detail: 'wrote' }; },
    };
    const agent = core.createAgent({
      readMemory: () => (fs.existsSync(memoryFile) ? JSON.parse(fs.readFileSync(memoryFile, 'utf8')) : null),
      writeMemory: (mem) => fs.writeFileSync(memoryFile, JSON.stringify(mem)),
      observe: () => ({ checks: [] }),
      rules,
      actions,
    });
    const rep = agent.run_cycle({ dryRun: true });
    assert.equal(rep.dry_run, true);
    assert.equal(rep.chosen.kind, 'write');
    assert.equal(rep.result, null);
    assert.equal(fs.existsSync(file), false, 'dry-run writes no file');
    assert.equal(fs.existsSync(memoryFile), false, 'dry-run does not create memory');
    assert.equal(rep.memory.tries, 0);
    assert.equal(rep.report_line, 'agent: write a file ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('core: report line, memory validation and sanitize', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) mem = core.applyOutcome(mem, { kind: 'fix', context: 'c', score: 0.4 }, { ok: true, detail: 'ok' }, 't' + i);
  for (let i = 0; i < 2; i += 1) mem = core.applyOutcome(mem, { kind: 'bad', context: 'c', score: 0.4 }, { ok: false, detail: 'no' }, 'b' + i);
  assert.equal(core.reportLine('fix README', mem), 'agent: fix README ' + DOT + ' hit rate 67% (4/6) ' + DOT + ' 1 blocked');
  assert.equal(core.reportLine('', core.emptyMemory()), 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(core.validateMemory(null).ok, false);
  assert.equal(core.validateMemory({ version: 2, stats: {}, blocked: [], history: [] }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [{ kind: 'x', context: 'c', failures: 1, since: 't' }], history: [] }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [{ kind: 'x', context: 'c', ok: 'yes' }] }).ok, false);
  const clean = core.sanitizeMemory({ version: 9, stats: { a: { wins: 2, losses: 1, tries: 3, last: 't' }, junk: 'x' }, blocked: [{ kind: 'a', context: 'c', failures: 2, since: 's' }, 'bad'], history: [{ ts: 't', kind: 'a', context: 'c', score: 0.5, ok: true, detail: 'd' }, { nope: 1 }] });
  assert.equal(clean.version, 1);
  assert.equal(clean.stats.a.wins, 2);
  assert.equal(clean.stats.junk, undefined);
  assert.equal(clean.blocked.length, 1);
  assert.equal(clean.history.length, 1);
  assert.deepEqual(core.sanitizeMemory(null), core.emptyMemory());
  assert.equal(core.checkOf({ checks: [{ name: 'a', ok: false, detail: 'x' }] }, 'a').detail, 'x');
  assert.equal(core.checkOf({ checks: [] }, 'a'), null);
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent-fixture-'));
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

test('cli: a real cycle on a repo copy writes memory and learns, then finds nothing to do', () => {
  const dir = makeFixture();
  try {
    assert.equal(fs.existsSync(path.join(dir, '.agent', 'memory.json')), false);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen.kind, 'repair_memory');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.match(r1.report_line, /^agent: repair agent memory \u00b7 hit rate 100% \(1\/1\) \u00b7 0 blocked$/);
    assert.ok(fs.existsSync(path.join(dir, '.agent', 'memory.json')), 'memory file is written');
    const mem1 = JSON.parse(fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8'));
    assert.equal(mem1.version, 1);
    assert.equal(mem1.stats.repair_memory.wins, 1);
    assert.equal(mem1.stats.repair_memory.tries, 1);
    assert.equal(mem1.history.length, 1);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['version_sync', 'build_fresh', 'checksums', 'tests', 'readme_truth', 'agent_docs', 'release_docs', 'english', 'memory_valid', 'ci_workflows']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(checks.version_sync.ok, true);
    assert.equal(checks.build_fresh.ok, true);
    assert.equal(checks.checksums.ok, true);
    assert.equal(checks.tests.ok, true);
    assert.equal(r1.observation.tests.total, 2);
    assert.equal(r1.observation.tests.passed, 2);
    assert.equal(r1.observation.tests.failed, 0);
    assert.equal(checks.english.ok, true);
    assert.equal(checks.memory_valid.ok, false, 'memory was missing before the cycle');

    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen.kind, 'fix_readme_truth', 'the README test count is fixed next');
    assert.equal(r2.result.ok, true);
    assert.equal(r2.result.changed, true);
    assert.match(r2.report_line, /^agent: fix README version and test count \u00b7 hit rate 100% \(2\/2\) \u00b7 0 blocked$/);
    const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    assert.ok(readme.includes('# syntax, version sync and 2 unit tests'), 'the README test count is now the real one');

    const r3 = runJson(dir, ['run']);
    assert.equal(r3.chosen, null, 'nothing to do on a clean repo');
    assert.equal(r3.result, null);
    assert.equal(r3.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 0 blocked');
    const mem3 = JSON.parse(fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8'));
    assert.equal(mem3.history.length, 2, 'nothing to do keeps memory unchanged');

    const status = runJson(dir, ['status']);
    assert.equal(status.hit_rate, 1);
    assert.equal(status.wins, 2);
    assert.equal(status.tries, 2);
    assert.equal(status.per_kind.repair_memory.wins, 1);
    assert.equal(status.per_kind.fix_readme_truth.tries, 1);
    assert.equal(status.last.kind, 'fix_readme_truth');
    assert.equal(status.blocked.length, 0);

    const text = runCli(dir, ['status']).stdout;
    assert.ok(text.includes('agent: hit rate 100% (2/2) ' + DOT + ' 0 blocked'), text);
    assert.ok(text.includes('repair_memory: 1/1 wins'), text);
    assert.ok(text.includes('last: '), text);

    const reset = runJson(dir, ['reset-memory']);
    assert.ok(reset.archived.startsWith('.agent/memory.archive-'), reset.archived);
    assert.ok(fs.existsSync(path.join(dir, reset.archived)), 'the old memory is archived');
    const after = JSON.parse(fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8'));
    assert.deepEqual(after, core.emptyMemory());
    const status2 = runJson(dir, ['status']);
    assert.equal(status2.hit_rate, 0);
    assert.equal(status2.tries, 0);
    assert.equal(status2.last, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: run --dry-run observes and decides without writing files or memory', () => {
  const dir = makeFixture();
  try {
    const beforeReadme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    const rep = runJson(dir, ['run', '--dry-run', '--no-tests']);
    assert.equal(rep.dry_run, true);
    assert.equal(rep.chosen.kind, 'repair_memory');
    assert.equal(rep.result, null);
    assert.equal(rep.memory.tries, 0);
    assert.equal(rep.report_line, 'agent: repair agent memory ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
    assert.equal(fs.existsSync(path.join(dir, '.agent')), false, 'dry-run creates no .agent folder');
    assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), beforeReadme, 'dry-run leaves README alone');
    const text = runCli(dir, ['run', '--dry-run']).stdout;
    assert.ok(text.includes('dry run: no files changed'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: sync_version fixes the header and the VERSION constant', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const headerPath = path.join(dir, 'src', '000-header.js');
    const keysPath = path.join(dir, 'src', '010-update-keys.js');
    fs.writeFileSync(headerPath, fs.readFileSync(headerPath, 'utf8').replace(/\/\/ @version\s+\S+/, '// @version      9.9.9'));
    fs.writeFileSync(keysPath, fs.readFileSync(keysPath, 'utf8').replace(/const VERSION = "[^"]+";/, 'const VERSION = "9.9.9";'));
    const rep = runJson(dir, ['run', '--no-tests']);
    assert.equal(rep.chosen.kind, 'sync_version');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    assert.ok(fs.readFileSync(headerPath, 'utf8').includes('// @version      6.87.0'));
    assert.ok(fs.readFileSync(keysPath, 'utf8').includes('const VERSION = "6.87.0";'));
    const again = runJson(dir, ['run', '--no-tests']);
    assert.notEqual(again.chosen && again.chosen.kind, 'sync_version', 'the fixed version check passes next time');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: build_bundle rebuilds a stale script, meta and checksums', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const utilPath = path.join(dir, 'src', '030-utils.js');
    fs.appendFileSync(utilPath, '\n// agent build test marker\n');
    const rep = runJson(dir, ['run', '--no-tests']);
    assert.equal(rep.chosen.kind, 'build_bundle');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    assert.ok(fs.readFileSync(path.join(dir, 'slither-wraith.user.js'), 'utf8').includes('// agent build test marker'));
    assert.equal(fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8'), build.sumsOf(fs.readFileSync(path.join(dir, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n'), fs.readFileSync(path.join(dir, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n')));
    const plan = build.plan(dir);
    assert.ok(plan.source.includes('// agent build test marker'), 'the fixture bundle is fresh after the action');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: refresh_checksums rewrites only SHA256SUMS.txt', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const sumsPath = path.join(dir, 'SHA256SUMS.txt');
    fs.writeFileSync(sumsPath, '0'.repeat(64) + '  slither-wraith.user.js\n' + '0'.repeat(64) + '  slither-wraith.meta.js\n');
    const rep = runJson(dir, ['run', '--no-tests']);
    assert.equal(rep.chosen.kind, 'refresh_checksums');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    const check = rep.observation.checks.find((c) => c.name === 'checksums');
    assert.equal(check.ok, false, 'the checksum check failed before the action');
    const sums = fs.readFileSync(sumsPath, 'utf8');
    assert.ok(sums.includes('  slither-wraith.user.js'));
    assert.ok(sums.includes('  slither-wraith.meta.js'));
    assert.equal(sums, build.sumsOf(fs.readFileSync(path.join(dir, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n'), fs.readFileSync(path.join(dir, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_readme_truth updates the badge, current version and test count', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    const readmePath = path.join(dir, 'README.md');
    let text = fs.readFileSync(readmePath, 'utf8');
    text = text.replace(/Download-v\d+\.\d+\.\d+/, 'Download-v1.2.3');
    text = text.replace(/Current version: \*\*[^*]+\*\*/, 'Current version: **1.2.3**');
    text = text.replace(/(# syntax, version sync and )\d+( unit tests)/, (m, a, b) => a + '999' + b);
    fs.writeFileSync(readmePath, text);
    const rep = runJson(dir, ['run']);
    assert.equal(rep.chosen.kind, 'fix_readme_truth');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    const fixed = fs.readFileSync(readmePath, 'utf8');
    assert.ok(fixed.includes('Download-v6.87.0-'));
    assert.ok(fixed.includes('Current version: **6.87.0**'));
    assert.ok(fixed.includes('# syntax, version sync and 2 unit tests'));
    const again = runJson(dir, ['run']);
    assert.equal(again.chosen, null, 'README is clean after the fix');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_agent_docs adds the README, PANEL and SECURITY agent text', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    let readme = fs.readFileSync(readmePath, 'utf8');
    const start = readme.indexOf('## Repo agent');
    const end = readme.indexOf('## Source layout');
    assert.ok(start >= 0 && end > start);
    readme = readme.slice(0, start) + readme.slice(end);
    fs.writeFileSync(readmePath, readme);
    const panelPath = path.join(dir, 'docs', 'PANEL.md');
    fs.writeFileSync(panelPath, '# Slither Wraith panel map\n\n## storage\n\n| key | shape |\n|---|---|\n');
    const securityPath = path.join(dir, 'SECURITY.md');
    fs.writeFileSync(securityPath, '# Security Policy\n\n## What the script touches\n\n- It reads its own keys (`sl.ui`).\n');
    const rep = runJson(dir, ['run', '--no-tests']);
    assert.equal(rep.chosen.kind, 'fix_agent_docs');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    const fixedReadme = fs.readFileSync(readmePath, 'utf8');
    assert.ok(fixedReadme.includes('## Repo agent'));
    assert.ok(fixedReadme.includes('node tools/agent-cli.mjs run'));
    assert.ok(fixedReadme.includes('.agent/memory.json'));
    assert.ok(fixedReadme.includes('hit rate NN% (wins/tries)'));
    const fixedPanel = fs.readFileSync(panelPath, 'utf8');
    assert.ok(fixedPanel.includes('sob-agent'));
    assert.ok(fixedPanel.includes('sl.agent'));
    const fixedSecurity = fs.readFileSync(securityPath, 'utf8');
    assert.ok(fixedSecurity.includes('sl.agent'));
    const again = runJson(dir, ['run', '--no-tests']);
    assert.equal(again.chosen, null, 'agent docs are clean after the fix');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: repair_memory archives bad memory and starts fresh', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    const dirAgent = path.join(dir, '.agent');
    fs.mkdirSync(dirAgent, { recursive: true });
    const memoryPath = path.join(dirAgent, 'memory.json');
    fs.writeFileSync(memoryPath, '{bad json');
    const rep = runJson(dir, ['run', '--no-tests']);
    assert.equal(rep.chosen.kind, 'repair_memory');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    assert.match(rep.result.detail, /archived to memory\.archive-.*\.json and reset/);
    const archives = fs.readdirSync(dirAgent).filter((n) => n.startsWith('memory.archive-'));
    assert.equal(archives.length, 1);
    assert.equal(fs.readFileSync(path.join(dirAgent, archives[0]), 'utf8'), '{bad json', 'the bad memory is kept in the archive');
    const mem = JSON.parse(fs.readFileSync(memoryPath, 'utf8'));
    assert.equal(core.validateMemory(mem).ok, true);
    assert.equal(mem.stats.repair_memory.wins, 1);
    assert.equal(mem.history.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: the English check catches a Spanish leftover and writes a check report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    fs.appendFileSync(readmePath, '\n\nhola amigo\n');
    const rep = runJson(dir, ['run', '--no-tests']);
    const english = rep.observation.checks.find((c) => c.name === 'english');
    assert.equal(english.ok, false);
    assert.ok(english.detail.includes('hola'), english.detail);
    assert.equal(rep.chosen.kind, 'write_check_report');
    assert.equal(rep.chosen.context, 'english');
    assert.equal(rep.result.ok, true);
    assert.equal(rep.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('# Check report'));
    assert.ok(report.includes('english'));
    assert.ok(report.includes('hola'));
    const again = runJson(dir, ['run', '--no-tests']);
    assert.equal(again.chosen.kind, 'write_check_report');
    assert.equal(again.result.ok, true);
    assert.equal(again.result.changed, false, 'the same report is not rewritten');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- stub DOM boot (same shape as features674) ---------------- */

function makeStyle() {
  return {
    setProperty(key, value) { this[key] = value; },
    removeProperty(key) { delete this[key]; },
  };
}

function makeElement(tag) {
  const listeners = {};
  return {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    innerHTML: '',
    style: makeStyle(),
    dataset: {},
    children: [],
    attributes: {},
    listeners,
    events: [],
    type: '',
    title: '',
    value: '',
    checked: false,
    hidden: false,
    placeholder: '',
    maxLength: 0,
    spellcheck: false,
    rows: 0,
    width: 0,
    height: 0,
    min: '',
    max: '',
    step: '',
    focused: false,
    _calls: null,
    appendChild(child) {
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    replaceChildren() { this.children = []; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) { this.events.push(ev); return true; },
    setAttribute(key, value) {
      this.attributes[key] = String(value);
      if (key === 'hidden') this.hidden = true;
    },
    getAttribute(key) { return this.attributes[key]; },
    removeAttribute(key) {
      delete this.attributes[key];
      if (key === 'hidden') this.hidden = false;
    },
    hasAttribute(key) { return Object.prototype.hasOwnProperty.call(this.attributes, key); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    getContext() {
      if (this.tagName !== 'CANVAS') return null;
      if (!this._calls) this._calls = [];
      const calls = this._calls;
      return {
        setTransform() {},
        clearRect() { calls.push(['clear']); },
        beginPath() {},
        moveTo(x, y) { calls.push(['move', x, y]); },
        lineTo(x, y) { calls.push(['line', x, y]); },
        stroke() { calls.push(['stroke']); },
        closePath() {},
        fill() { calls.push(['fill']); },
        arc(x, y, r) { calls.push(['arc', x, y, r]); },
        fillRect(x, y) { calls.push(['rect', x, y]); },
        save() {},
        restore() {},
        translate() {},
        rotate(a) { calls.push(['rotate', a]); },
        clip() {},
        set fillStyle(v) {},
        set strokeStyle(v) {},
        set lineWidth(v) {},
        set globalAlpha(v) {},
      };
    },
    focus() { this.focused = true; },
    blur() {},
    contains() { return false; },
    isConnected: true,
    click() { for (const fn of listeners.click || []) fn({ target: this, preventDefault() {} }); },
  };
}

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const created = [];
  const document = {
    hidden: false,
    title: opts.title || '',
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => {
      const el = makeElement(tag);
      created.push(el);
      return el;
    },
    listeners: {},
    addEventListener(type, fn) { (document.listeners[type] = document.listeners[type] || []).push(fn); },
    removeEventListener() {},
    getElementById(id) { return elements[id] || null; },
    querySelector() { return null; },
  };
  document.documentElement = document.body;
  let nowMs = opts.now || 10000;
  const intervals = [];
  const accel = [];
  const winListeners = {};
  const window = {
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    removeEventListener() {},
  };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  if (opts.accel !== false) window.setAcceleration = (v) => accel.push(v);
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  if (opts.slither) window.slither = opts.slither;
  const navigator = opts.navigator || { clipboard: { writeText: () => Promise.resolve() } };
  const math = Object.create(Math);
  math.random = typeof opts.random === 'function' ? opts.random : Math.random;
  const sandbox = {
    window, document, localStorage, navigator, Math: math,
    performance: { now: () => nowMs },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn, ms) => {
      intervals.push({ fn: fn, ms: ms, active: true });
      return intervals.length;
    },
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    Event: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel, winListeners, created,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
    fireWindow: (type, ev) => { for (const fn of winListeners[type] || []) fn(ev); },
    fireDoc: (type, ev) => { for (const fn of document.listeners[type] || []) fn(ev); },
  };
}

function body(app) {
  return app.panel.children[1];
}

function findDeep(el, pred) {
  if (!el) return null;
  if (pred(el)) return el;
  for (const c of el.children || []) {
    const r = findDeep(c, pred);
    if (r) return r;
  }
  return null;
}

function agentLineOf(app) {
  return findDeep(app.panel, (el) => el && String(el.className).split(' ').includes('sob-agent'));
}

function agentTextOf(app) {
  const line = agentLineOf(app);
  return line ? line.children.find((c) => String(c.className).includes('sob-agent-text')) : null;
}

/* ---------------- panel tests ---------------- */

test('the userscript carries 6.87.0 and builds the repo agent core before boot', () => {
  assert.equal(VERSION, '6.87.0');
  assert.ok(source.includes('// @version      6.87.0'));
  assert.ok(source.includes('const VERSION = "6.87.0";'));
  assert.ok(meta.includes('// @version      6.87.0'));
  assert.ok(build.sourceFiles().every((n) => /^\d{3}-[a-z0-9-]+\.js$/.test(n)), 'numbered files keep the build contract');
  assert.ok(!build.sourceFiles().includes('agent.js'), 'agent.js is a loose module');
  const assembled = build.assemble();
  const agentAt = assembled.indexOf('var SlitherWraithAgentCore = (function () {');
  const bootAt = assembled.indexOf('/* ---------------- boot ---------------- */');
  assert.ok(agentAt > 0 && bootAt > agentAt, 'agent.js is joined before boot');
  assert.match(source, /window\.SlitherWraithAgent = SlitherWraithAgentCore\.createAgent\(makeBrowserAdapter\(\)\);/);
  assert.match(source, /const agentLine = node\("div", "sob-agent", ""\);/);
  assert.match(source, /function paintAgent\(\) \{/);
  assert.match(source, /function runAgentCycle\(options\) \{/);
  assert.match(source, /runAgentCycle\(\);/);
  assert.match(source, /agentRun: runAgentCycle, agent: window\.SlitherWraithAgent, paintAgent: paintAgent/);
  assert.match(source, /\.sob-agent\{[^}]*border-left:3px solid var\(--acc\)/);
  assert.match(source, /\.sob-agent\[data-blocked\]:not\(\[data-blocked="0"\]\)/);
  assert.ok(!/gradient\(/.test(source), 'the agent line adds no gradients');
});

test('boot runs one agent cycle, writes sl.agent memory and shows the line', () => {
  const app = boot();
  const line = agentLineOf(app);
  assert.ok(line, 'the .sob-agent line is in the panel');
  const text = agentTextOf(app);
  assert.ok(text, 'the agent text span exists');
  assert.equal(text.textContent, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  assert.equal(line.getAttribute('data-agent'), 'repair_memory');
  assert.equal(line.getAttribute('data-blocked'), '0');
  assert.equal(line.getAttribute('data-hit'), '100');
  const mem = JSON.parse(app.store.get('sl.agent'));
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(mem.stats.repair_memory.wins, 1);
  assert.equal(mem.stats.repair_memory.tries, 1);
  assert.equal(mem.history.length, 1);
  const agent = app.window.SlitherWraithAgent;
  assert.ok(agent, 'window.SlitherWraithAgent is exposed');
  for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status', 'hit_rate']) {
    assert.equal(typeof agent[name], 'function', 'agent.' + name + ' exists');
  }
  const report = app.hook.dbg.agentRun();
  assert.equal(report.chosen, null);
  assert.equal(report.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  assert.equal(text.textContent, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  assert.equal(line.getAttribute('data-agent'), 'idle');
  const after = JSON.parse(app.store.get('sl.agent'));
  assert.equal(after.history.length, 1, 'nothing to do leaves memory alone');
  const obs = agent.observe();
  assert.equal(obs.version, '6.87.0');
  assert.equal(obs.tests.total, 0);
  assert.equal(obs.tests.command, 'not run in the browser');
  const names = obs.checks.map((c) => c.name).join(',');
  assert.equal(names, 'storage,memory_valid,memory_health,update_stage,panel_mounted');
  assert.ok(obs.checks.every((c) => c.ok), 'all browser checks pass after boot');
  assert.equal(obs.ci.last, 'unknown');
  assert.match(obs.timestamp, /^\d{4}-\d{2}-\d{2}T/);
});

test('the browser agent archives bad memory and drops a stale staged update', () => {
  const bad = boot({ 'sl.agent': 'not json' });
  assert.equal(bad.store.get('sl.agent.archive'), 'not json', 'the bad memory is kept');
  const mem = JSON.parse(bad.store.get('sl.agent'));
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(agentTextOf(bad).textContent, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

  const goodMem = {
    version: 1,
    stats: { repair_memory: { wins: 1, losses: 0, tries: 1, last: '2026-12-29T00:00:00.000Z' } },
    blocked: [],
    history: [{ ts: '2026-12-29T00:00:00.000Z', kind: 'repair_memory', context: 'memory', score: 0.46, ok: true, detail: 'memory started' }],
  };
  const app = boot({ 'sl.agent': JSON.stringify(goodMem) });
  assert.equal(agentTextOf(app).textContent, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  app.store.set('sl.upd.stage', JSON.stringify({ v: '9.9.9', sha256: 'bad', code: 'bad' }));
  const rep = app.hook.dbg.agentRun();
  assert.equal(rep.chosen.kind, 'drop_stale_update');
  assert.equal(rep.result.ok, true);
  assert.equal(rep.result.changed, true);
  assert.equal(app.store.has('sl.upd.stage'), false, 'the stale update is removed');
  assert.equal(agentTextOf(app).textContent, 'agent: drop stale update ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 0 blocked');
  const after = JSON.parse(app.store.get('sl.agent'));
  assert.equal(after.stats.drop_stale_update.wins, 1);
  assert.equal(after.stats.drop_stale_update.tries, 1);
  const obs = app.window.SlitherWraithAgent.observe();
  assert.equal(obs.checks.find((c) => c.name === 'update_stage').ok, true);
});

test('the browser agent blocks an action after two failures when storage is blocked', () => {
  const app = boot();
  app.store.delete('sl.agent');
  app.store.set = () => { throw new Error('blocked'); };
  const r1 = app.hook.dbg.agentRun();
  assert.equal(r1.chosen.kind, 'repair_memory');
  assert.equal(r1.result.ok, false);
  assert.equal(r1.result.detail, 'localStorage is blocked');
  assert.equal(r1.memory.hit_rate, 0.5, 'the boot win stays in the in-session memory');
  assert.equal(r1.memory.tries, 2);
  assert.equal(r1.memory.blocked.length, 0, 'one failure does not block');
  const r2 = app.hook.dbg.agentRun();
  assert.equal(r2.chosen.kind, 'repair_memory');
  assert.equal(r2.memory.tries, 3);
  assert.equal(r2.memory.blocked.length, 1, 'two failures block the action');
  assert.equal(r2.memory.blocked[0].kind, 'repair_memory');
  const r3 = app.hook.dbg.agentRun();
  assert.equal(r3.chosen, null, 'the blocked action is skipped');
  assert.equal(r3.report_line, 'agent: nothing to do ' + DOT + ' hit rate 33% (1/3) ' + DOT + ' 1 blocked');
  assert.equal(r3.memory.tries, 3, 'nothing to do does not add a try');
  assert.equal(agentLineOf(app).getAttribute('data-blocked'), '1');
});

test('the browser dry run decides without writing memory or storage', () => {
  const app = boot();
  app.store.delete('sl.agent');
  const rep = app.hook.dbg.agentRun({ dryRun: true });
  assert.equal(rep.dry_run, true);
  assert.equal(rep.chosen.kind, 'repair_memory');
  assert.equal(rep.result, null);
  assert.equal(app.store.has('sl.agent'), false, 'dry-run writes no memory');
  assert.equal(rep.report_line, 'agent: repair agent memory ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
});

test('the agent line stays visible in simple mode on every tab and follows the light skin', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'simple', theme: 'light' }) });
  const line = agentLineOf(app);
  assert.ok(line, 'the agent line exists in simple mode');
  assert.equal(line.getAttribute('data-tab'), undefined, 'the agent line is on every tab');
  assert.equal(line.getAttribute('data-adv'), undefined, 'the agent line is not hidden in simple mode');
  assert.equal(body(app).children.includes(line), true);
  const savedAt = body(app).children.indexOf(findDeep(app.panel, (el) => el.className === 'sob-saved'));
  const lineAt = body(app).children.indexOf(line);
  assert.ok(lineAt > 0 && lineAt < savedAt, 'the agent line sits above the saved line and the footer');
  assert.equal(app.panel.dataset.theme, 'light', 'the panel is in the light skin');
  assert.equal(app.hook.CFG.theme, 'light');
  app.hook.dbg.applyTheme();
  app.paint();
  assert.equal(app.panel.dataset.theme, 'light');
  assert.ok(agentTextOf(app).textContent.startsWith('agent: '), 'the line still shows its text');
  const css = fs.readFileSync(path.join(root, 'src', '160-css.js'), 'utf8');
  assert.ok(css.includes('.sob-agent{'), 'the agent line has its own style');
  assert.ok(css.includes('.sob-agent[data-blocked]:not([data-blocked="0"])'), 'the blocked state has its own color');
  assert.ok(css.includes('.sob[data-theme="light"]{'), 'the light skin defines its own palette');
});

test('the docs describe the 6.87.0 repo agent in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.87.0.md'), 'utf8');
  assert.ok(readme.includes('6.87.0'), 'README names 6.87.0');
  assert.ok(readme.includes('## Repo agent'), 'README has the Repo agent section');
  assert.ok(readme.includes('node tools/agent-cli.mjs run'), 'README lists the CLI command');
  assert.ok(readme.includes('.agent/memory.json'), 'README lists the memory file');
  assert.ok(readme.includes('hit rate NN% (wins/tries)'), 'README shows the report line');
  assert.ok(readme.includes('| `agent.js` |'), 'README source layout lists agent.js');
  assert.ok(panel.includes('## repo agent line'), 'PANEL maps the agent line');
  assert.ok(panel.includes('.sob-agent'), 'PANEL names the agent line class');
  assert.ok(panel.includes('sl.agent'), 'PANEL lists sl.agent');
  assert.ok(security.includes('sl.agent'), 'SECURITY lists sl.agent');
  assert.ok(security.includes('tools/agent-cli.mjs'), 'SECURITY mentions the CLI');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(changelog.includes('Repo agent'), 'CHANGELOG names the repo agent');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  assert.ok(research.includes('Repo agent') || research.includes('repo agent'), 'the research note covers the agent');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.75.0.md')), 'the 6.75.0 note is kept');
});
