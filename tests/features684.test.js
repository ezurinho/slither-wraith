'use strict';

// Round 6.84: the repo agent keeps improving. These tests prove the blocked
// failure detail, the decision margin and explore scale in the cycle report,
// the new docs_research check, the clean fixture cycle with 35 checks, the
// real repo copy cycle, the status lines and the browser adapter.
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

function outcome(mem, kind, context, ok, ts, detail) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: detail == null ? (ok ? 'ok' : 'no') : detail }, ts || NOW);
}

function fakeAgent(options) {
  const opts = options || {};
  let memory = opts.memory || core.emptyMemory();
  const actions = opts.actions || { alpha: () => ({ ok: true, changed: true, detail: 'done' }), beta: () => ({ ok: true, changed: true, detail: 'done' }) };
  const agent = core.createAgent({
    now: () => opts.now || NOW,
    readMemory: () => memory,
    writeMemory: (mem) => { memory = mem; },
    observe: () => opts.observation || { version: VERSION, checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: opts.now || NOW },
    rules: opts.rules || [],
    actions: actions,
  });
  return { agent: agent, getMemory: () => memory };
}

/* ---------------- core tests ---------------- */

test('core: blocked entries keep the failure detail', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'fix_readme_truth', context: 'README.md', score: 0.7 };
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'README test count is not 700' }, NOW);
  assert.equal(mem.blocked.length, 0, 'one failure does not block');
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'README test count is not 700' }, '2026-12-30T12:05:00.000Z');
  assert.equal(mem.blocked.length, 1, 'two failures block the action');
  assert.equal(mem.blocked[0].detail, 'README test count is not 700', 'the block keeps the failure detail');
  assert.equal(mem.blocked[0].failures, 2);
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'README current version is not 6.87.0' }, '2026-12-30T12:10:00.000Z');
  assert.equal(mem.blocked[0].failures, 3);
  assert.equal(mem.blocked[0].detail, 'README current version is not 6.87.0', 'a new failure updates the detail');
  const okMem = core.applyOutcome(mem, cand, { ok: true, detail: 'README fixed' }, '2026-12-30T12:15:00.000Z');
  assert.equal(okMem.blocked.length, 0, 'a win clears the block');
});

test('core: sanitizeMemory keeps blocked detail and validateMemory rejects a bad detail', () => {
  const raw = core.emptyMemory();
  raw.blocked = [{ kind: 'k', context: 'c', failures: 2, since: NOW, until: '2026-12-30T18:00:00.000Z', detail: 'the README count is wrong' }];
  assert.equal(core.validateMemory(raw).ok, true, 'a string detail is valid');
  const clean = core.sanitizeMemory(raw);
  assert.equal(clean.blocked[0].detail, 'the README count is wrong');
  const longRaw = core.emptyMemory();
  longRaw.blocked = [{ kind: 'k', context: 'c', failures: 2, since: NOW, until: '', detail: 'x'.repeat(200) }];
  const longClean = core.sanitizeMemory(longRaw);
  assert.equal(longClean.blocked[0].detail.length, 160, 'sanitize trims the detail to 160 chars');
  const bad = core.emptyMemory();
  bad.blocked = [{ kind: 'k', context: 'c', failures: 2, since: NOW, until: '', detail: 42 }];
  const res = core.validateMemory(bad);
  assert.equal(res.ok, false, 'a non-string detail is invalid');
  assert.equal(res.detail, 'blocked entry 0 has a bad detail');
  const missing = core.emptyMemory();
  missing.blocked = [{ kind: 'k', context: 'c', failures: 2, since: NOW, until: '' }];
  assert.equal(core.validateMemory(missing).ok, true, 'an old blocked entry without detail is still valid');
  assert.equal(core.sanitizeMemory(missing).blocked[0].detail, '', 'sanitize fills an empty detail');
});

test('core: the failure detail is trimmed to 160 chars', () => {
  assert.equal(core.BLOCK_DETAIL_MAX, 160);
  let mem = core.emptyMemory();
  const cand = { kind: 'k', context: 'c', score: 0.5 };
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'a'.repeat(300) }, NOW);
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'b'.repeat(300) }, NOW);
  assert.equal(mem.blocked.length, 1);
  assert.equal(mem.blocked[0].detail.length, 160, 'the stored detail is cut at 160 chars');
  assert.equal(mem.blocked[0].detail, 'b'.repeat(160), 'the newest failure text is kept');
  const empty = outcome(outcome(core.emptyMemory(), 'k', 'c', false, NOW, ''), 'k', 'c', false, NOW, '');
  assert.equal(empty.blocked[0].detail, '', 'an empty failure detail is stored as an empty string');
});

test('core: summarize blocked includes detail only when present', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'k', context: 'c', score: 0.5 };
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'first miss' }, NOW);
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'second miss' }, NOW);
  const sum = core.summarize(mem, false, NOW);
  assert.equal(sum.blocked.length, 1);
  assert.equal(sum.blocked[0].detail, 'second miss', 'summarize keeps the blocked detail');
  assert.ok(sum.blocked[0].until, 'summarize keeps until');
  assert.ok(sum.blocked[0].left_ms > 0, 'summarize keeps left_ms');
  const noDetail = core.emptyMemory();
  noDetail.blocked = [{ kind: 'k', context: 'c', failures: 2, since: NOW, until: '2026-12-30T18:00:00.000Z' }];
  const sum2 = core.summarize(noDetail, false, NOW);
  assert.equal(sum2.blocked.length, 1);
  assert.ok(!('detail' in sum2.blocked[0]), 'no detail key when the entry has none');
});

test('core: run_cycle reports chosen_margin and chosen_explore_scale', () => {
  const rules = [
    () => ({ kind: 'alpha', context: 'repo', title: 'alpha action', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'beta', context: 'repo', title: 'beta action', reason: 'r', base: 0.5, expected: 'e' }),
  ];
  const cands = core.rankCandidates({}, core.emptyMemory(), rules);
  const expectedMargin = core.ucbScore(cands[0], core.emptyMemory(), NOW) - core.ucbScore(cands[1], core.emptyMemory(), NOW);
  assert.ok(expectedMargin > 0, 'the top action leads the runner-up');

  const full = fakeAgent({ rules: rules });
  const rep = full.agent.run_cycle();
  assert.equal(rep.chosen.kind, 'alpha');
  assert.equal(rep.chosen_explore_scale, 1, 'no tries keeps the plain explore scale');
  assert.ok(Math.abs(rep.chosen_margin - expectedMargin) < 1e-12, 'the margin is the UCB gap to the runner-up');

  const dry = fakeAgent({ rules: rules });
  const repDry = dry.agent.run_cycle({ dryRun: true });
  assert.equal(repDry.dry_run, true);
  assert.ok(Math.abs(repDry.chosen_margin - expectedMargin) < 1e-12, 'the dry run reports the same margin');
  assert.equal(repDry.chosen_explore_scale, 1, 'the dry run reports the same explore scale');
  assert.equal(dry.getMemory().history.length, 0, 'the dry run writes no outcome');

  const single = fakeAgent({ rules: [rules[0]] });
  const repSingle = single.agent.run_cycle();
  assert.ok(Math.abs(repSingle.chosen_margin - repSingle.chosen_ucb) < 1e-12, 'one candidate has the full score as margin');
  assert.ok(repSingle.chosen_margin > 0);

  const none = fakeAgent({ rules: [] });
  const repNone = none.agent.run_cycle();
  assert.equal(repNone.chosen, null);
  assert.equal(repNone.chosen_margin, 0);
  assert.equal(repNone.chosen_explore_scale, 0);
  assert.equal(repNone.report_line, 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');

  let mem = core.emptyMemory();
  mem = outcome(mem, 'alpha', 'repo', true, NOW);
  mem = outcome(mem, 'alpha', 'repo', true, NOW);
  const winning = fakeAgent({ rules: rules, memory: mem });
  const repWin = winning.agent.run_cycle();
  assert.equal(repWin.chosen.kind, 'alpha');
  assert.equal(repWin.chosen_explore_scale, 0.75, 'a winning scope reports its explore scale');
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent684-'));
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

test('cli: docs_research catches a missing research note', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const changelog = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
    const noteVersion = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)/gm)][2][1];
    const noteRel = 'docs/research/round-' + noteVersion + '.md';
    const notePath = path.join(dir, 'docs', 'research', 'round-' + noteVersion + '.md');
    const cleanNote = fs.readFileSync(notePath, 'utf8');
    fs.rmSync(notePath);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = r1.observation.checks.find((c) => c.name === 'docs_research');
    assert.equal(c1.ok, false);
    assert.ok(c1.detail.includes(noteRel + ' is missing'), c1.detail);
    assert.equal(r1.chosen.kind, 'write_check_report');
    assert.equal(r1.chosen.context, 'docs_research');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const report = fs.readFileSync(path.join(dir, '.agent', 'check-report.md'), 'utf8');
    assert.ok(report.includes('docs_research'));
    assert.ok(report.includes(noteRel + ' is missing'));

    fs.writeFileSync(notePath, cleanNote);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the restored notes are clean');
    const c2 = r2.observation.checks.find((c) => c.name === 'docs_research');
    assert.equal(c2.ok, true, c2.detail);
    assert.equal(c2.detail, 'the newest 3 versions have research notes');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: docs_research checks a single version and a missing changelog', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const clPath = path.join(dir, 'CHANGELOG.md');
    fs.writeFileSync(clPath, '# Changelog\n\n## 6.76.0 - 2026-12-29\n\n- old note\n');
    const r1 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c1 = r1.observation.checks.find((c) => c.name === 'docs_research');
    assert.equal(c1.ok, true, c1.detail);
    assert.equal(c1.detail, 'the newest 1 versions have research notes');

    fs.writeFileSync(clPath, '# Changelog\n\n## 6.99.0 - 2026-12-29\n\n- note\n');
    const r2 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c2 = r2.observation.checks.find((c) => c.name === 'docs_research');
    assert.equal(c2.ok, false);
    assert.ok(c2.detail.includes('docs/research/round-6.99.0.md is missing'), c2.detail);

    fs.rmSync(clPath);
    const r3 = runJson(dir, ['run', '--no-tests', '--dry-run']);
    const c3 = r3.observation.checks.find((c) => c.name === 'docs_research');
    assert.equal(c3.ok, false);
    assert.equal(c3.detail, 'CHANGELOG.md is missing');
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
    for (const name of ['docs_research', 'package_meta', 'research_notes', 'release_docs', 'changelog_format', 'check_workflow', 'tool_paths', 'workflow_concurrency', 'gitignore']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
    }
    assert.equal(checks.docs_research.detail, 'the newest 3 versions have research notes');
    assert.equal(r1.chosen_margin, 0);
    assert.equal(r1.chosen_explore_scale, 0);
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

test('cli: status shows the blocked failure detail', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    const mem = core.emptyMemory();
    mem.blocked = [{ kind: 'fix_readme_truth', context: 'README.md', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z', detail: 'README test count is not 700' }];
    writeMemoryFile(dir, mem);
    const json = runJson(dir, ['status', '--no-tests']);
    assert.equal(json.blocked.length, 1);
    assert.equal(json.blocked[0].detail, 'README test count is not 700');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    const line = text.split('\n').find((l) => l.includes('fix_readme_truth (README.md)'));
    assert.ok(line, text);
    assert.ok(line.includes('failed 2 times since 2026-12-29T00:00:00.000Z'), line);
    assert.ok(line.includes(' ' + DOT + ' README test count is not 700'), line);
    assert.ok(line.includes('until 2099'), line);
    assert.ok(line.includes('(in '), line);

    const bare = core.emptyMemory();
    bare.blocked = [{ kind: 'fix_readme_truth', context: 'README.md', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' }];
    writeMemoryFile(dir, bare);
    const bareText = runCli(dir, ['status', '--no-tests']).stdout;
    const bareLine = bareText.split('\n').find((l) => l.includes('fix_readme_truth (README.md)'));
    assert.ok(bareLine, bareText);
    assert.ok(bareLine.includes('until 2099-01-01T00:00:00.000Z'), bareLine);
    assert.ok(!bareLine.includes(' ' + DOT + ' '), 'no detail is printed when the entry has none');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: dry-run report shows chosen_margin and chosen_explore_scale', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const readmePath = path.join(dir, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8');
    const stale = readme.replace('Download-v' + VERSION + '-', 'Download-v6.83.0-');
    assert.notEqual(stale, readme, 'the README had a badge to make stale');
    fs.writeFileSync(readmePath, stale);

    const rep = runJson(dir, ['run', '--no-tests', '--dry-run']);
    assert.equal(rep.dry_run, true);
    assert.equal(rep.result, null);
    assert.equal(rep.observation.checks.length, 35);
    assert.equal(rep.chosen.kind, 'fix_readme_truth');
    assert.equal(rep.chosen.context, 'README.md');
    assert.equal(rep.chosen_explore_scale, 1, 'an untried scope keeps the plain explore scale');
    assert.ok(rep.chosen_margin > 0, 'the chosen action leads the runner-up');
    assert.ok(Math.abs(rep.chosen_margin - rep.chosen_ucb) < 1e-12, 'the only candidate has its full score as margin');
    assert.equal(fs.readFileSync(readmePath, 'utf8'), stale, 'the dry run leaves the README alone');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: a real repo copy passes the new checks and fixes a stale README badge', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent684-repo-'));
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
      .replace('Download-v' + VERSION + '-', 'Download-v6.83.0-')
      .replace('Current version: **' + VERSION + '**', 'Current version: **6.83.0**');
    assert.notEqual(stale, readme, 'the README had a version to make stale');
    fs.writeFileSync(readmePath, stale);

    const r1 = runJson(dir, ['run', '--no-tests']);
    const c1 = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    assert.equal(r1.observation.checks.length, 35);
    assert.equal(c1.docs_research.ok, true, c1.docs_research.detail);
    assert.equal(c1.docs_research.detail, 'the newest 3 versions have research notes');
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
    assert.equal(r1.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');

    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'nothing to do on the clean repo copy');
    assert.equal(r2.chosen_margin, 0);
    assert.equal(r2.chosen_explore_scale, 0);
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    for (const c of r2.observation.checks) assert.equal(c.ok, true, c.name + ' is ok: ' + c.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- browser adapter tests ---------------- */

test('browser adapter: shared core keeps the report fields', () => {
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
    assert.ok(rep.chosen_margin > 0, 'the first cycle reports a positive margin');
    assert.equal(rep.chosen_explore_scale, 1, 'the first cycle reports the plain explore scale');
    const status = agent.status();
    assert.equal(status.explore_scale, 0.75, 'one win out of one try lowers the overall bonus');
    assert.equal(status.per_kind.repair_memory.explore_scale, 0.75, 'the scope scale matches');
    assert.equal(core.validateMemory(JSON.parse(globalThis.localStorage.getItem('sl.agent'))).ok, true);
    const idle = agent.run_cycle();
    assert.equal(idle.chosen, null);
    assert.equal(idle.chosen_margin, 0);
    assert.equal(idle.chosen_explore_scale, 0);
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
  for (const token of ['BLOCK_DETAIL_MAX', 'chosen_margin', 'chosen_explore_scale', 'exploreScaleFor']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  const cliText = fs.readFileSync(CLI, 'utf8');
  for (const token of ['docs_research', 'scanDocsResearch', 'chosen_margin', 'chosen_explore_scale']) {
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
  for (const term of ['docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate']) {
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
  const realLine = 'agent: fix README version and test count ' + DOT + ' hit rate 100% (13/13) ' + DOT + ' 0 blocked';
  const cleanLine = 'agent: nothing to do ' + DOT + ' hit rate 100% (13/13) ' + DOT + ' 0 blocked';
  for (const line of [line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, realLine, cleanLine]) {
    assert.ok(readme.includes(line), 'README shows ' + line);
  }
  for (const term of ['docs_research', 'chosen_margin', 'chosen_explore_scale']) {
    assert.ok(panel.includes(term), 'PANEL covers ' + term);
    assert.ok(security.includes(term), 'SECURITY covers ' + term);
    assert.ok(changelog.includes(term), 'CHANGELOG names ' + term);
  }
  assert.ok(panel.includes(realLine), 'PANEL shows the 6.84 real run line');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  for (const term of ['docs_research', 'chosen_margin', 'chosen_explore_scale', 'fix_tool_paths', 'changelog_format', 'check_workflow', 'exploreScaleFor', 'tool_paths', 'release_workflow', 'fix_docs_links', 'explore_scale', 'last_ok', 'last_fail', 'adaptive exploration', 'recent hit rate', 'scope', 'line_endings', 'fix_line_endings', 'secrets', 'changelog_entry', 'ci_cache', '30 minutes', '10 minutes', 'cooldown', 'confidence', 'source_layout', 'fix_source_layout', 'ci_pins', 'UCB', 'time_rate', 'time-aware', 'read once per cycle', '3 day half-life', 'cautionPenalty', 'low_bound', 'win_streak', 'script_syntax', 'workflow_timeouts', 'fix_workflow_timeouts', 'workflow_permissions', 'tests_ms', 'Wilson', 'userscript_meta', 'fix_meta_urls', 'workflow_safety', 'whitespace', 'fix_whitespace', 'hit_trend', 'caution fades', 'docs_links', 'package_scripts', 'fix_package_scripts', 'test_focus', 'checks_ms', 'left_ms', line7, line9, clean9, line10, clean10, line11, clean11, line12, clean12, realLine, cleanLine]) {
    assert.ok(research.includes(term), 'the research note covers ' + term);
  }
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.83.0.md')), 'the 6.83.0 note is kept');
});
