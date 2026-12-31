'use strict';

// Round 6.80: the repo agent keeps improving. These tests prove the new
// checks (userscript_meta, workflow_safety, whitespace), the new actions
// (fix_meta_urls, fix_whitespace), the time-decayed caution, the recent hit
// rate and hit_trend in status, the full repo copy cycle and the browser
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
const DAY_MS = 24 * 60 * 60 * 1000;
const UPDATE_URL = 'https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.meta.js';
const DOWNLOAD_URL = 'https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js';

function fakeAgent(options) {
  const opts = options || {};
  let memory = opts.memory || core.emptyMemory();
  let currentNow = opts.now || NOW;
  const actions = opts.actions || { fix: () => ({ ok: true, changed: true, detail: 'fixed' }) };
  const agent = core.createAgent({
    now: () => currentNow,
    cooldownMs: opts.cooldownMs,
    readMemory: () => memory,
    writeMemory: (mem) => { memory = mem; },
    observe: () => opts.observation || { version: VERSION, checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: currentNow },
    rules: opts.rules || [],
    actions,
  });
  return { agent, actions, getMemory: () => memory, setNow: (v) => { currentNow = v; } };
}

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || NOW);
}

/* ---------------- core tests ---------------- */

test('core: caution penalty fades with wall-clock age', () => {
  assert.equal(core.CAUTION_PENALTY, 0.15);
  const mem = outcome(core.emptyMemory(), 'flaky', 'c', false, NOW);
  const flaky = { kind: 'flaky', context: 'c', base: 0.85, score: 0.425 };
  const steady = { kind: 'steady', context: 'c', base: 0.65, score: 0.65 * (0.25 + 0.75 * core.effectiveRate('steady', 'c', mem)) };
  assert.equal(core.cautionPenalty(flaky, mem), 0.15, 'no time keeps the full caution');
  assert.equal(core.cautionPenalty(flaky, mem, NOW), 0.15, 'right after the failure the caution is full');
  const threeDays = new Date(Date.parse(NOW) + 3 * DAY_MS).toISOString();
  assert.ok(Math.abs(core.cautionPenalty(flaky, mem, threeDays) - 0.075) < 1e-12, 'three days later the caution is half');
  const month = new Date(Date.parse(NOW) + 30 * DAY_MS).toISOString();
  assert.ok(core.cautionPenalty(flaky, mem, month) < 0.001, 'a month later the caution is almost gone');
  assert.equal(core.cautionPenalty(flaky, mem, '2026-12-29T12:00:00.000Z'), 0.15, 'a time before the failure keeps the full caution');
  assert.equal(core.cautionPenalty(steady, mem, NOW), 0, 'a healthy action has no caution');
  const two = outcome(outcome(core.emptyMemory(), 'flaky', 'c', false, NOW), 'flaky', 'c', false, NOW);
  assert.equal(core.cautionPenalty(flaky, two), 0, 'a blocked action is handled by the cooldown, not caution');
  assert.equal(core.cautionPenalty(flaky, two, NOW), 0);

  assert.ok(Math.abs(core.ucbScore(flaky, mem, NOW) - (0.425 * 0.85 + core.ucbBonus(flaky, mem, NOW))) < 1e-12, 'the fresh failure keeps the full caution in ucbScore');
  const aged = core.cautionPenalty(flaky, mem, threeDays);
  assert.ok(Math.abs(core.ucbScore(flaky, mem, threeDays) - (0.425 * (1 - aged) + core.ucbBonus(flaky, mem, threeDays))) < 1e-12, 'ucbScore uses the aged caution');
  assert.ok(core.ucbScore(flaky, mem, threeDays) > core.ucbScore(flaky, mem, NOW), 'the one-strike action recovers with age');

  const list = core.rankCandidates({}, mem, [
    () => ({ kind: 'flaky', context: 'c', title: 'flaky action', reason: 'r', base: 0.85, expected: 'e' }),
    () => ({ kind: 'steady', context: 'c', title: 'steady action', reason: 'r', base: 0.65, expected: 'e' }),
  ]);
  const freshPick = core.pickAllowed(list, mem, NOW);
  assert.equal(freshPick.candidate.kind, 'steady', 'the healthy action goes first right after the failure');
  assert.equal(freshPick.caution, 0);
  const oldPick = core.pickAllowed(list, mem, month);
  assert.equal(oldPick.candidate.kind, 'flaky', 'a month later the one-strike action gets its turn again');
  assert.ok(oldPick.caution < 0.001);
  assert.equal(core.pickAllowed([list[0]], mem, NOW).caution, 0.15, 'the pick reports the aged caution');

  const rules = [() => ({ kind: 'flaky', context: 'c', title: 'flaky action', reason: 'r', base: 0.85, expected: 'e' })];
  const actions = { flaky: () => ({ ok: true, changed: true, detail: 'fixed' }) };
  const fresh = fakeAgent({ rules, memory: mem, actions, now: NOW });
  assert.equal(fresh.agent.run_cycle().chosen_caution, 0.15);
  const old = fakeAgent({ rules, memory: mem, actions, now: month });
  const oldRep = old.agent.run_cycle();
  assert.equal(oldRep.chosen.kind, 'flaky');
  assert.ok(oldRep.chosen_caution < 0.001, 'the cycle report shows the aged caution');
});

test('core: recentOutcomes and summarize show the recent hit rate and hit trend', () => {
  assert.deepEqual(core.recentOutcomes([], 12), { wins: 0, tries: 0 });
  let up = core.emptyMemory();
  for (let i = 0; i < 10; i += 1) up = outcome(up, 'fix', 'a', false, '2026-12-29T20:00:' + String(i).padStart(2, '0') + '.000Z');
  for (let i = 0; i < 6; i += 1) up = outcome(up, 'fix', 'a', true, '2026-12-29T20:01:' + String(i).padStart(2, '0') + '.000Z');
  assert.deepEqual(core.recentOutcomes(up.history, 12), { wins: 6, tries: 12 });
  assert.deepEqual(core.recentOutcomes(up.history, 3), { wins: 3, tries: 3 });
  const sumUp = core.summarize(up, false, NOW);
  assert.equal(sumUp.recent_tries, 12);
  assert.equal(sumUp.recent_hit_rate, 0.5);
  assert.ok(Math.abs(sumUp.hit_rate - 6 / 16) < 1e-12);
  assert.equal(sumUp.hit_trend, 'up', 'six wins after ten losses lift the recent rate above the all-time rate');

  let down = core.emptyMemory();
  for (let i = 0; i < 10; i += 1) down = outcome(down, 'fix', 'a', true, '2026-12-29T20:00:' + String(i).padStart(2, '0') + '.000Z');
  for (let i = 0; i < 6; i += 1) down = outcome(down, 'fix', 'a', false, '2026-12-29T20:01:' + String(i).padStart(2, '0') + '.000Z');
  const sumDown = core.summarize(down, false, NOW);
  assert.equal(sumDown.recent_hit_rate, 0.5);
  assert.equal(sumDown.hit_trend, 'down', 'six losses after ten wins pull the recent rate below the all-time rate');

  let flat = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) flat = outcome(flat, 'fix', 'a', true, NOW);
  const sumFlat = core.summarize(flat, false, NOW);
  assert.equal(sumFlat.hit_trend, 'flat');
  assert.equal(sumFlat.recent_tries, 4);
  assert.equal(sumFlat.recent_hit_rate, 1);
  const empty = core.summarize(core.emptyMemory(), false, NOW);
  assert.equal(empty.recent_tries, 0);
  assert.equal(empty.recent_hit_rate, 0);
  assert.equal(empty.hit_trend, 'flat');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent680-'));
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

test('cli: userscript_meta catches a wrong update URL and fix_meta_urls repairs it', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const headerPath = path.join(dir, 'src', '000-header.js');
    const before = fs.readFileSync(headerPath, 'utf8');
    fs.writeFileSync(headerPath, before.replace(UPDATE_URL, 'https://example.com/slither.meta.js'));
    build.build(dir);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(checks.userscript_meta.ok, false);
    assert.ok(checks.userscript_meta.detail.includes('@updateURL'));
    assert.deepEqual(checks.userscript_meta.url_bad, ['@updateURL is https://example.com/slither.meta.js']);
    assert.deepEqual(checks.userscript_meta.key_bad, []);
    assert.equal(r1.chosen.kind, 'fix_meta_urls');
    assert.equal(r1.chosen.context, 'src/000-header.js');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(fs.readFileSync(headerPath, 'utf8').includes('// @updateURL    ' + UPDATE_URL));
    assert.equal(fs.existsSync(path.join(dir, '.agent', 'check-report.md')), false, 'a fix action does not write a report');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen.kind, 'build_bundle', 'the fixed header makes the built files stale');
    assert.equal(r2.result.ok, true);
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.chosen, null, 'the fixture is clean after the rebuild');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: userscript_meta adds a missing download URL and reports missing header keys', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const headerPath = path.join(dir, 'src', '000-header.js');
    const lines = fs.readFileSync(headerPath, 'utf8').split('\n');
    const noDownload = lines.filter((l) => !/@downloadURL/.test(l)).join('\n');
    fs.writeFileSync(headerPath, noDownload);
    build.build(dir);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'userscript_meta');
    assert.equal(c1.ok, false);
    assert.deepEqual(c1.url_bad, ['@downloadURL is missing']);
    assert.equal(r1.chosen.kind, 'fix_meta_urls');
    assert.equal(r1.result.ok, true);
    const fixed = fs.readFileSync(headerPath, 'utf8');
    assert.ok(fixed.includes('// @downloadURL  ' + DOWNLOAD_URL), 'the missing line is added');
    assert.ok(fixed.indexOf('// @downloadURL') < fixed.indexOf('// @match'), 'the URL line sits before @match');

    const matchLine = '// @match        *://www.slither.com/*';
    fs.writeFileSync(headerPath, fixed.replace(matchLine + '\n', ''));
    build.build(dir);
    const r2 = runJson(dir, ['run', '--no-tests']);
    const c2 = r2.observation.checks.find((c) => c.name === 'userscript_meta');
    assert.equal(c2.ok, false);
    assert.deepEqual(c2.url_bad, []);
    assert.ok(c2.key_bad.includes('@match *://www.slither.com/* is missing'), c2.key_bad.join('; '));
    assert.equal(r2.chosen.kind, 'write_check_report');
    assert.equal(r2.chosen.context, 'userscript_meta');
    assert.equal(r2.result.ok, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('userscript_meta'));
    assert.ok(report.includes('@match *://www.slither.com/* is missing'));
    assert.ok(fs.readFileSync(headerPath, 'utf8').includes('// @match        *://slither.io/*'), 'the header is left alone');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: workflow_safety flags an unsafe trigger and run line and writes a report', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const unsafe = [
      'name: Unsafe',
      'on:',
      '  pull_request_target:',
      '  workflow_dispatch:',
      'permissions:',
      '  contents: read',
      'jobs:',
      '  test:',
      '    runs-on: ubuntu-latest',
      '    timeout-minutes: 10',
      '    steps:',
      '      - name: Inline event value',
      '        run: echo "${{ github.event.pull_request.title }}"',
      '      - name: Block event value',
      '        run: |',
      '          echo "${{ github.head_ref }}"',
      '      - name: Safe line',
      '        run: echo "${{ github.token }}" | wc -c',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(dir, '.github', 'workflows', 'unsafe.yml'), unsafe);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c = r1.observation.checks.find((x) => x.name === 'workflow_safety');
    assert.equal(c.ok, false);
    assert.ok(c.detail.includes('unsafe.yml:3: pull_request_target trigger'), c.detail);
    assert.ok(c.detail.includes('unsafe.yml:13: unsafe expression in run'), c.detail);
    assert.ok(c.detail.includes('unsafe.yml:16: unsafe expression in run'), c.detail);
    assert.ok(!c.detail.includes('18'), 'a github.token line is not flagged');
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'workflow_safety');
    assert.equal(r1.result.ok, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('workflow_safety'));
    assert.ok(report.includes('pull_request_target trigger'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: whitespace catches trailing spaces and a missing final newline and fix_whitespace cleans them', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const panelPath = path.join(dir, 'docs', 'PANEL.md');
    const readmeBefore = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    const panelBefore = fs.readFileSync(panelPath, 'utf8');
    fs.writeFileSync(panelPath, panelBefore.trimEnd() + '   ');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const c = r1.observation.checks.find((x) => x.name === 'whitespace');
    assert.equal(c.ok, false);
    assert.ok(c.detail.includes('docs/PANEL.md'), c.detail);
    assert.ok(c.detail.includes('trailing space'), c.detail);
    assert.ok(c.detail.includes('no final newline'), c.detail);
    assert.equal(r1.chosen.kind, 'fix_whitespace');
    assert.equal(r1.chosen.context, 'repo');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const panelAfter = fs.readFileSync(panelPath, 'utf8');
    assert.ok(!/[ \t]+\n/.test(panelAfter), 'no trailing spaces are left');
    assert.ok(panelAfter.endsWith('\n') && !panelAfter.endsWith('\n\n'), 'the file ends with one newline');
    assert.equal(panelAfter, panelBefore, 'the clean file comes back byte for byte');
    assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), readmeBefore, 'other files are left alone');
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the fixture is clean after the fix');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status prints recent hit rate and hit trend, and the full repo copy cycle passes the new checks', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    for (let i = 0; i < 10; i += 1) mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 }, { ok: true, detail: 'README fixed' }, '2026-12-29T20:00:' + String(i).padStart(2, '0') + '.000Z');
    for (let i = 0; i < 6; i += 1) mem = core.applyOutcome(mem, { kind: 'build_bundle', context: 'bundle', score: 0.9 }, { ok: false, detail: 'build failed' }, '2026-12-29T20:01:' + String(i).padStart(2, '0') + '.000Z');
    writeMemoryFile(dir, mem);
    const status = runJson(dir, ['status', '--no-tests']);
    assert.equal(status.recent_tries, 12);
    assert.equal(status.recent_hit_rate, 0.5);
    assert.equal(status.hit_trend, 'down');
    assert.ok(Math.abs(status.hit_rate - 10 / 16) < 1e-12);
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('recent: 50% hit (last 12) ' + DOT + ' trend down'), text);

    const dir2 = makeFixture();
    try {
      seedMemory(dir2);
      fixtureReadmeCount(dir2, 2);
      const r1 = runJson(dir2, ['run']);
      assert.equal(r1.chosen, null, 'the clean fixture has nothing to fix');
      const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
      for (const name of ['version_sync', 'build_fresh', 'script_syntax', 'userscript_meta', 'checksums', 'line_endings', 'whitespace', 'secrets', 'source_layout', 'docs_links', 'ci_pins', 'changelog_entry', 'changelog_format', 'tests', 'test_focus', 'readme_truth', 'agent_docs', 'release_docs', 'docs_research', 'package_meta', 'research_notes', 'release_workflow', 'check_workflow', 'english', 'memory_valid', 'memory_health', 'ci_workflows', 'ci_node', 'package_scripts', 'tool_paths', 'workflow_timeouts', 'workflow_permissions', 'workflow_safety', 'workflow_concurrency', 'gitignore']) {
        assert.ok(checks[name], 'observation has the ' + name + ' check');
        assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
      }
      assert.equal(r1.observation.checks.length, 35);
      assert.equal(r1.observation.tests.cached, false);
      assert.equal(r1.observation.tests.total, 2);
      const mem1 = readMemoryFile(dir2);
      assert.equal(mem1.test_cache.total, 2);
      assert.equal(core.validateMemory(mem1).ok, true);
      const r2 = runJson(dir2, ['run']);
      assert.equal(r2.chosen, null);
      assert.equal(r2.observation.tests.cached, true);
      assert.equal(r2.observation.tests.ms, 0);
    } finally {
      fs.rmSync(dir2, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core shows the recent hit rate and hit trend', () => {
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
    assert.equal(status.recent_tries, 1);
    assert.equal(status.recent_hit_rate, 1);
    assert.equal(status.hit_trend, 'flat');
    assert.equal(status.per_kind.repair_memory.win_streak, 1);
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
  for (const token of ['recentOutcomes', 'recent_hit_rate', 'recent_tries', 'hit_trend', 'cautionPenalty']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'scanUserscriptMeta', 'fixMetaUrlsText', 'scanWorkflowSafety', 'scanWhitespace', 'fixWhitespaceText']) {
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
  for (const term of ['userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'recent hit rate', 'caution fades']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  const oldLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (7/7) ' + DOT + ' 0 blocked';
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (9/9) ' + DOT + ' 0 blocked';
  assert.ok(readme.includes(oldLine), 'README keeps the 6.79 real run line');
  assert.ok(readme.includes(realLine), 'README shows the 6.80 real run line');
  assert.ok(readme.includes(cleanLine), 'README shows the 6.80 clean line');
  assert.ok(panel.includes('userscript_meta'), 'PANEL covers userscript_meta');
  assert.ok(panel.includes('workflow_safety'), 'PANEL covers workflow_safety');
  assert.ok(panel.includes('whitespace'), 'PANEL covers whitespace');
  assert.ok(panel.includes('hit_trend'), 'PANEL covers hit_trend');
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.80 real run line');
  assert.ok(security.includes('userscript_meta'), 'SECURITY covers userscript_meta');
  assert.ok(security.includes('workflow_safety'), 'SECURITY covers workflow_safety');
  assert.ok(security.includes('whitespace'), 'SECURITY covers whitespace');
  assert.ok(security.includes('hit_trend'), 'SECURITY covers hit_trend');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  for (const term of ['userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'recent hit rate']) {
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'recent hit rate', 'caution fades', oldLine, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.79.0.md')), 'the 6.79.0 note is kept');
});
