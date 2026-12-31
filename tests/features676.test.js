'use strict';

// Round 6.76: the repo agent learns better. These tests prove the new
// learning rules (context rates, recency rate, failure streak, cooldown,
// exploration, confidence, idle observation, test cache, memory health and
// prune), the new checks and actions on a temp copy of the repo, the CLI
// commands, and the browser adapter in a stub DOM. Every test is offline: no
// live game, no network, no gh call.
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
  let currentNow = opts.now || '2026-12-29T20:00:00.000Z';
  const actions = opts.actions || {
    good: () => ({ ok: true, changed: true, detail: 'fixed' }),
    bad: () => ({ ok: false, changed: false, detail: 'nope' }),
  };
  const agent = core.createAgent({
    now: () => currentNow,
    cooldownMs: opts.cooldownMs,
    readMemory: () => (opts.nullMemory ? null : memory),
    writeMemory: (mem) => { memory = mem; writes.push(mem); },
    observe: () => opts.observation || { version: '6.87.0', checks: [], errors: [], tests: { total: 1, passed: 1, failed: 0, skipped: 0, command: 'fake' }, timestamp: currentNow },
    rules: opts.rules || [],
    actions: actions,
  });
  return { agent, writes, actions, getMemory: () => memory, setMemory: (m) => { memory = m; }, setNow: (v) => { currentNow = v; } };
}

function outcome(mem, kind, context, ok, ts) {
  return core.applyOutcome(mem, { kind: kind, context: context, score: 0.5 }, { ok: ok, detail: ok ? 'ok' : 'no' }, ts || '2026-12-29T20:00:00.000Z');
}

test('core: context-aware rate learns per kind and context', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, '2026-12-29T20:00:01.000Z');
  mem = outcome(mem, 'fix', 'a', true, '2026-12-29T20:00:02.000Z');
  mem = outcome(mem, 'fix', 'b', false, '2026-12-29T20:00:03.000Z');
  mem = outcome(mem, 'fix', 'b', false, '2026-12-29T20:00:04.000Z');
  assert.equal(core.contextRate('fix', 'a', mem), 3 / 4, 'two wins in scope a');
  assert.equal(core.contextRate('fix', 'b', mem), 1 / 4, 'two losses in scope b');
  assert.equal(core.contextRate('fix', 'c', mem), core.rate('fix', mem), 'an unknown scope falls back to the kind rate');
  assert.equal(core.rate('fix', mem), 3 / 6, 'the kind rate keeps the Laplace prior');
  assert.ok(core.effectiveRate('fix', 'a', mem) > core.effectiveRate('fix', 'b', mem), 'the good scope scores higher');
  const rules = [
    () => ({ kind: 'fix', context: 'b', title: 'fix b', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'fix', context: 'a', title: 'fix a', reason: 'r', base: 0.7, expected: 'e' }),
  ];
  const list = core.rankCandidates({}, mem, rules);
  assert.equal(list[0].context, 'a', 'the context with wins comes first');
  assert.equal(list[0].score, 0.7 * (0.25 + 0.75 * core.effectiveRate('fix', 'a', mem)));
  assert.equal(list[1].score, 0.7 * (0.25 + 0.75 * core.effectiveRate('fix', 'b', mem)));
});

test('core: recency-weighted rate reacts faster than the Laplace rate', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 6; i += 1) mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:0' + i + '.000Z');
  for (let i = 0; i < 3; i += 1) mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:1' + i + '.000Z');
  const laplace = core.rate('fix', mem);
  const recent = core.recentRate('fix', mem);
  assert.equal(laplace, 7 / 11, 'six wins and three losses keep the slow Laplace rate');
  assert.ok(recent < laplace, 'three recent losses pull the recent rate down faster');
  assert.ok(recent < 0.45, 'the recent rate reacts to the loss streak: ' + recent);
  let wins = 0;
  let losses = 0;
  let weight = 1;
  for (let i = mem.history.length - 1; i >= 0; i -= 1) {
    const h = mem.history[i];
    if (h.kind !== 'fix') continue;
    if (h.ok) wins += weight;
    else losses += weight;
    weight *= core.RECENT_DECAY;
  }
  assert.equal(recent, (wins + 1) / (wins + losses + 2), 'the recent rate uses the decay weights');
  const before = recent;
  const after = core.recentRate('fix', outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:20.000Z'));
  assert.ok(after > before, 'a fresh win lifts the recent rate again');
  assert.equal(core.recentRate('fresh', mem), 0.5, 'a kind with no history keeps the 0.5 prior');
});

test('core: effective rate blends context, recent and kind rates', () => {
  assert.equal(core.effectiveRate('new', 'any', core.emptyMemory()), 0.5, 'a fresh kind keeps the exact 0.5 prior');
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'a', true, '2026-12-29T20:00:01.000Z');
  mem = outcome(mem, 'fix', 'a', false, '2026-12-29T20:00:02.000Z');
  const expected = 0.55 * core.contextRate('fix', 'a', mem) + 0.30 * core.recentRate('fix', mem) + 0.15 * core.rate('fix', mem);
  assert.equal(core.effectiveRate('fix', 'a', mem), expected);
  const statsOnly = { version: 1, stats: { fix: { wins: 1, losses: 1, tries: 2, streak: 0, last: 't' } }, blocked: [], history: [] };
  assert.equal(core.effectiveRate('fix', 'a', statsOnly), core.rate('fix', statsOnly), 'without history or contexts the kind rate is used');
});

test('core: failure streak counter resets on success', () => {
  let mem = core.emptyMemory();
  mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:01.000Z');
  mem = outcome(mem, 'fix', 'c', false, '2026-12-29T20:00:02.000Z');
  assert.equal(mem.stats.fix.streak, 2, 'the kind streak counts failures');
  assert.equal(mem.contexts['fix::c'].streak, 2, 'the context streak counts failures');
  assert.equal(core.kindFailureStreak(mem.history, 'fix'), 2);
  mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:03.000Z');
  assert.equal(mem.stats.fix.streak, 0, 'a win resets the kind streak');
  assert.equal(mem.contexts['fix::c'].streak, 0, 'a win resets the context streak');
  assert.equal(core.isBlocked('fix', 'c', mem), false, 'a win clears the block');
  mem = outcome(mem, 'fix', 'other', false, '2026-12-29T20:00:04.000Z');
  assert.equal(mem.stats.fix.streak, 1, 'a failure in another scope counts for the kind');
  assert.equal(mem.contexts['fix::other'].streak, 1);
  assert.equal(mem.contexts['fix::c'].streak, 0, 'the good scope stays at zero');
  assert.equal(core.failureStreak(mem.history, 'fix', 'c'), 0);
  assert.equal(core.failureStreak(mem.history, 'fix', 'other'), 1);
});

test('core: cooldown blocks a retry until it expires', () => {
  const rules = [
    () => ({ kind: 'bad', context: 'c1', title: 'bad one', reason: 'r', base: 0.9, expected: 'e' }),
    () => ({ kind: 'good', context: 'c2', title: 'good one', reason: 'r', base: 0.5, expected: 'e' }),
  ];
  const fake = fakeAgent({ rules });
  fake.agent.run_cycle();
  const r2 = fake.agent.run_cycle();
  assert.equal(r2.chosen.kind, 'bad');
  const entry = core.blockEntry('bad', 'c1', fake.getMemory());
  assert.equal(entry.until, '2026-12-30T02:00:00.000Z', 'the block lasts six hours');
  assert.equal(core.isBlocked('bad', 'c1', fake.getMemory()), true, 'without a time the old contract still says blocked');
  assert.equal(core.isBlocked('bad', 'c1', fake.getMemory(), '2026-12-29T21:00:00.000Z'), true, 'still blocked one hour later');
  assert.equal(core.cooldownLeft('bad', 'c1', fake.getMemory(), '2026-12-29T21:00:00.000Z'), 5 * 60 * 60 * 1000);
  assert.equal(core.isBlocked('bad', 'c1', fake.getMemory(), '2026-12-30T02:00:00.000Z'), false, 'the cooldown ends at the until time');
  const r3 = fake.agent.run_cycle();
  assert.equal(r3.chosen.kind, 'good', 'the lower ranked action runs while the top one is cooling down');
  assert.equal(r3.explored, true, 'the cycle reports that it explored a lower ranked action');
  assert.equal(r3.explored_from, 'bad:c1');
  assert.deepEqual(r3.skipped_blocked, ['bad:c1']);
  fake.setNow('2026-12-30T03:00:00.000Z');
  const r4 = fake.agent.run_cycle();
  assert.equal(r4.chosen.kind, 'bad', 'after the cooldown the blocked action is tried again');
  assert.equal(r4.result.ok, false);
  const again = core.blockEntry('bad', 'c1', fake.getMemory());
  assert.equal(again.failures, 3, 'a failed retry raises the failure count');
  assert.equal(again.since, '2026-12-30T03:00:00.000Z', 'the cooldown starts again from the new failure');
  assert.equal(again.until, '2026-12-30T09:00:00.000Z');
  fake.actions.bad = () => ({ ok: true, changed: true, detail: 'fixed' });
  rules.pop();
  fake.setNow('2026-12-30T10:00:00.000Z');
  const r5 = fake.agent.run_cycle();
  assert.equal(r5.chosen.kind, 'bad');
  assert.equal(r5.result.ok, true);
  assert.equal(core.isBlocked('bad', 'c1', fake.getMemory()), false, 'a win clears the block');
  assert.equal(fake.getMemory().stats.bad.wins, 1);
  assert.equal(fake.getMemory().stats.bad.losses, 3);
  assert.equal(fake.getMemory().stats.bad.streak, 0);
});

test('core: a short custom cooldown and legacy blocks work', () => {
  let mem = core.emptyMemory();
  const cand = { kind: 'fix', context: 'c', score: 0.5 };
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, '2026-12-29T20:00:00.000Z', { cooldownMs: 1000 });
  mem = core.applyOutcome(mem, cand, { ok: false, detail: 'x' }, '2026-12-29T20:00:01.000Z', { cooldownMs: 1000 });
  const entry = core.blockEntry('fix', 'c', mem);
  assert.equal(entry.until, '2026-12-29T20:00:02.000Z');
  assert.equal(core.isBlocked('fix', 'c', mem, '2026-12-29T20:00:01.500Z'), true);
  assert.equal(core.isBlocked('fix', 'c', mem, '2026-12-29T20:00:02.001Z'), false);
  const legacy = {
    version: 1,
    stats: {},
    blocked: [{ kind: 'old', context: 'c', failures: 2, since: '2026-12-29T20:00:00.000Z' }],
    history: [],
  };
  assert.equal(core.validateMemory(legacy).ok, true, 'an old block without until is still valid');
  assert.equal(core.isBlocked('old', 'c', legacy, '2026-12-29T21:00:00.000Z'), true, 'a legacy block uses since plus the default cooldown');
  assert.equal(core.isBlocked('old', 'c', legacy, '2026-12-30T02:00:01.000Z'), false);
  const badTime = { version: 1, stats: {}, blocked: [{ kind: 'old', context: 'c', failures: 2, since: 't1' }], history: [] };
  assert.equal(core.isBlocked('old', 'c', badTime, '2099-01-01T00:00:00.000Z'), true, 'a block without a real time stays blocked');
});

test('core: exploring a lower-ranked action when the top action is blocked', () => {
  const rules = [
    () => ({ kind: 'top', context: 'c', title: 'top action', reason: 'r', base: 0.9, expected: 'e' }),
    () => ({ kind: 'mid', context: 'c', title: 'mid action', reason: 'r', base: 0.7, expected: 'e' }),
    () => ({ kind: 'low', context: 'c', title: 'low action', reason: 'r', base: 0.5, expected: 'e' }),
  ];
  const mem = core.emptyMemory();
  mem.blocked = [{ kind: 'top', context: 'c', failures: 2, since: '2026-12-29T20:00:00.000Z', until: '2099-01-01T00:00:00.000Z' }];
  const actions = {
    top: () => ({ ok: true, changed: true, detail: 'top' }),
    mid: () => ({ ok: true, changed: true, detail: 'mid' }),
    low: () => ({ ok: true, changed: true, detail: 'low' }),
  };
  const fake = fakeAgent({ rules, memory: mem, actions });
  const dry = fake.agent.run_cycle({ dryRun: true });
  assert.equal(dry.chosen.kind, 'mid');
  assert.equal(dry.explored, true);
  assert.equal(dry.explored_from, 'top:c');
  assert.deepEqual(dry.skipped_blocked, ['top:c']);
  assert.equal(dry.result, null);
  assert.equal(fake.writes.length, 0, 'dry-run writes no memory');
  const rep = fake.agent.run_cycle();
  assert.equal(rep.chosen.kind, 'mid');
  assert.equal(rep.result.ok, true);
  assert.equal(rep.explored, true);
  assert.equal(rep.explored_from, 'top:c');
  assert.equal(rep.report_line, 'agent: mid action ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 1 blocked');
  assert.equal(fake.getMemory().stats.mid.wins, 1);
  assert.equal(core.isBlocked('top', 'c', fake.getMemory()), true, 'the top action stays blocked');
});

test('core: equal scores prefer the less-tried kind', () => {
  const mem = {
    version: 1,
    stats: { old: { wins: 1, losses: 1, tries: 2, streak: 0, last: 't' } },
    blocked: [],
    history: [],
  };
  const rules = [
    () => ({ kind: 'old', context: 'c', title: 'old', reason: 'r', base: 0.6, expected: 'e' }),
    () => ({ kind: 'fresh', context: 'c', title: 'fresh', reason: 'r', base: 0.6, expected: 'e' }),
  ];
  const list = core.rankCandidates({}, mem, rules);
  assert.equal(list[0].score, list[1].score, 'both kinds score the same');
  assert.equal(list[0].kind, 'fresh', 'the kind with fewer tries is explored first');
  assert.equal(list[1].kind, 'old');
});

test('core: confidence grows with tries and shows in status', () => {
  let mem = core.emptyMemory();
  assert.equal(core.confidence('fix', mem), 0);
  assert.equal(core.confidenceLabel('fix', mem), 'low');
  mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:01.000Z');
  assert.equal(core.confidence('fix', mem), 1 / 5);
  assert.equal(core.confidenceLabel('fix', mem), 'low');
  mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:02.000Z');
  assert.equal(core.confidence('fix', mem), 2 / 6);
  assert.equal(core.confidenceLabel('fix', mem), 'medium');
  for (let i = 0; i < 3; i += 1) mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:0' + (3 + i) + '.000Z');
  assert.equal(core.confidence('fix', mem), 5 / 9);
  assert.equal(core.confidenceLabel('fix', mem), 'high');
  const fake = fakeAgent({ memory: mem, now: '2026-12-29T20:30:00.000Z' });
  const status = fake.agent.status();
  assert.equal(status.per_kind.fix.confidence, 5 / 9);
  assert.equal(status.per_kind.fix.confidence_label, 'high');
  assert.equal(status.per_kind.fix.streak, 0);
  assert.equal(status.per_kind.fix.recent_rate, core.recentRate('fix', mem));
  assert.ok(status.per_kind.fix.recent_rate > 0.75);
  assert.equal(status.per_kind.fix.contexts.c.wins, 5);
  assert.equal(status.per_kind.fix.contexts.c.rate, 6 / 7);
  assert.equal(status.blocked_active, 0);
  assert.equal(status.last_observation, null);
});

test('core: idle cycles record the last observation in memory', () => {
  const obs = {
    version: '6.87.0',
    tests: { total: 5, passed: 5, failed: 0, skipped: 0, command: 'fake' },
    checks: [
      { name: 'version_sync', ok: true, detail: 'ok' },
      { name: 'checksums', ok: true, detail: 'ok' },
      { name: 'english', ok: false, detail: 'hola' },
    ],
    errors: ['english: hola'],
    timestamp: '2026-12-29T20:00:00.000Z',
  };
  const fake = fakeAgent({ observation: obs });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.chosen, null);
  assert.equal(rep.result, null);
  assert.equal(rep.report_line, 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
  assert.equal(fake.writes.length, 1, 'an idle cycle still writes the observation');
  const mem = fake.getMemory();
  assert.equal(mem.history.length, 0, 'no history entry is added when nothing ran');
  assert.deepEqual(mem.stats, {});
  assert.equal(mem.last_observation.version, '6.87.0');
  assert.equal(mem.last_observation.checks_ok, 2);
  assert.equal(mem.last_observation.checks_failed, 1);
  assert.deepEqual(mem.last_observation.failing, ['english']);
  assert.equal(mem.last_observation.tests_total, 5);
  assert.equal(mem.last_observation.tests_passed, 5);
  assert.equal(mem.last_observation.errors, 1);
  assert.equal(mem.last_observation.chosen, '');
  assert.equal(fake.agent.status().last_observation.ts, '2026-12-29T20:00:00.000Z');
  const dry = fake.agent.run_cycle({ dryRun: true });
  assert.equal(dry.result, null);
  assert.equal(fake.writes.length, 1, 'dry-run does not write the observation');
  const bad = fakeAgent({ observation: obs });
  bad.setMemory({ version: 9 });
  bad.agent.run_cycle();
  assert.equal(bad.writes.length, 0, 'an invalid memory file is not overwritten by an idle cycle');
});

test('core: observation snapshot and test cache are saved with outcomes', () => {
  const obs = {
    version: '6.87.0',
    tests: { total: 10, passed: 10, failed: 0, skipped: 0, command: 'node --test', fingerprint: 'fp1' },
    checks: [{ name: 'tests', ok: true, detail: '10/10' }],
    errors: [],
    timestamp: '2026-12-29T20:00:00.000Z',
  };
  const rules = [() => ({ kind: 'good', context: 'c', title: 'good', reason: 'r', base: 0.8, expected: 'e' })];
  const fake = fakeAgent({ rules, observation: obs });
  const rep = fake.agent.run_cycle();
  assert.equal(rep.result.ok, true);
  const mem = fake.getMemory();
  assert.equal(mem.last_observation.chosen, 'good:c');
  assert.equal(mem.last_observation.tests_total, 10);
  assert.deepEqual(mem.test_cache, { fp: 'fp1', total: 10, passed: 10, failed: 0, skipped: 0, at: '2026-12-29T20:00:00.000Z' });
  assert.equal(core.validateMemory(mem).ok, true, 'the new memory fields pass validation');
  const failed = Object.assign({}, obs, { tests: Object.assign({}, obs.tests, { failed: 2, passed: 8 }) });
  assert.equal(core.testCacheOf(failed), null, 'a failing test run is never cached');
  const cached = Object.assign({}, obs, { tests: Object.assign({}, obs.tests, { cached: true, cached_at: '2026-12-29T19:00:00.000Z' }) });
  assert.equal(core.testCacheOf(cached).at, '2026-12-29T19:00:00.000Z', 'a cached run keeps its original time');
  const skipped = Object.assign({}, obs, { tests: Object.assign({}, obs.tests, { command: 'skipped' }) });
  assert.equal(core.testCacheOf(skipped), null);
});

test('core: memory health and prune', () => {
  const mem = core.emptyMemory();
  mem.stats = { repair_memory: { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T00:00:00.000Z' } };
  mem.blocked = [
    { kind: 'build_bundle', context: 'bundle', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2026-12-29T06:00:00.000Z' },
    { kind: 'repair_memory', context: 'memory', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' },
  ];
  mem.history = [];
  for (let i = 0; i < 160; i += 1) {
    mem.history.push({ ts: '2026-12-29T00:00:00.000Z', kind: 'repair_memory', context: 'memory', score: 0.5, ok: true, detail: 'ok ' + i });
  }
  assert.equal(core.validateMemory(mem).ok, true);
  const now = '2026-12-29T21:00:00.000Z';
  const health = core.memoryHealth(mem, now);
  assert.equal(health.ok, false);
  assert.equal(health.expired, 1);
  assert.equal(health.history, 160);
  assert.ok(health.detail.includes('1 expired block'), health.detail);
  assert.ok(health.detail.includes('history has 160 entries'), health.detail);
  const pruned = core.pruneMemory(mem, now);
  assert.equal(pruned.changed, true);
  assert.ok(pruned.detail.includes('1 expired block removed'), pruned.detail);
  assert.ok(pruned.detail.includes('60 old history entries dropped'), pruned.detail);
  assert.equal(pruned.memory.blocked.length, 1, 'the active block is kept');
  assert.equal(pruned.memory.blocked[0].kind, 'repair_memory');
  assert.equal(pruned.memory.history.length, 100, 'history is trimmed to the newest 100');
  assert.equal(pruned.memory.history[0].detail, 'ok 60');
  assert.equal(pruned.memory.history[99].detail, 'ok 159');
  assert.equal(core.validateMemory(pruned.memory).ok, true);
  assert.equal(core.memoryHealth(pruned.memory, now).ok, true);
  const again = core.pruneMemory(pruned.memory, now);
  assert.equal(again.changed, false, 'prune is idempotent');
  assert.equal(again.detail, 'memory is already clean');
  assert.equal(core.memoryHealth(core.emptyMemory(), now).ok, true);
});

test('core: report line and blocked counts stay stable with the new memory shape', () => {
  let mem = core.emptyMemory();
  for (let i = 0; i < 4; i += 1) mem = outcome(mem, 'fix', 'c', true, '2026-12-29T20:00:0' + i + '.000Z');
  for (let i = 0; i < 2; i += 1) mem = outcome(mem, 'bad', 'c', false, '2026-12-29T20:00:1' + i + '.000Z');
  assert.equal(core.reportLine('fix README', mem), 'agent: fix README ' + DOT + ' hit rate 67% (4/6) ' + DOT + ' 1 blocked');
  assert.equal(core.reportLine('', core.emptyMemory()), 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
  assert.equal(core.validateMemory(mem).ok, true);
  assert.equal(core.summarize(mem, false).blocked[0].until, '2026-12-30T02:00:11.000Z');
  assert.equal(core.summarize(mem, false).per_kind.bad.streak, 2);
});

test('core: memory validation accepts the old 6.75 shape and rejects bad new fields', () => {
  const old = {
    version: 1,
    stats: { fix: { wins: 2, losses: 1, tries: 3, last: '2026-12-29T20:00:00.000Z' } },
    blocked: [{ kind: 'x', context: 'c', failures: 2, since: '2026-12-29T20:00:00.000Z' }],
    history: [
      { ts: '2026-12-29T20:00:00.000Z', kind: 'fix', context: 'c', score: 0.5, ok: true, detail: 'a' },
      { ts: '2026-12-29T20:00:01.000Z', kind: 'fix', context: 'c', score: 0.5, ok: true, detail: 'b' },
      { ts: '2026-12-29T20:00:02.000Z', kind: 'fix', context: 'c', score: 0.5, ok: false, detail: 'c' },
    ],
  };
  assert.equal(core.validateMemory(old).ok, true, 'the 6.75 memory file is still valid');
  const clean = core.sanitizeMemory(old);
  assert.equal(clean.contexts['fix::c'].wins, 2, 'the old history fills the context map');
  assert.equal(clean.contexts['fix::c'].losses, 1);
  assert.equal(clean.contexts['fix::c'].tries, 3);
  assert.equal(clean.contexts['fix::c'].streak, 1);
  assert.equal(clean.contexts['fix::c'].last, '2026-12-29T20:00:02.000Z');
  assert.equal(clean.last_observation, null);
  assert.equal(clean.test_cache, null);
  assert.equal(clean.stats.fix.streak, 1, 'the old streak is read from the history tail');
  assert.equal(clean.blocked[0].until, '');
  assert.equal(core.validateMemory({ version: 1, stats: {}, contexts: 'x', blocked: [], history: [] }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: { a: { wins: 1, losses: 0, tries: 1, streak: -1, last: 't' } }, blocked: [], history: [] }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [{ kind: 'x', context: 'c', failures: 2, since: 't', until: 5 }], history: [] }).ok, false);
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], last_observation: { ts: 't', version: '6.87.0', checks_ok: 1, checks_failed: 0, tests_total: 0, tests_passed: 0, tests_failed: 0, errors: 0, chosen: '' } }).ok, false, 'last observation needs a failing list');
  assert.equal(core.validateMemory({ version: 1, stats: {}, blocked: [], history: [], test_cache: { fp: 'x', at: 't', total: -1, passed: 0, failed: 0, skipped: 0 } }).ok, false);
  const dirty = core.sanitizeMemory({ version: 1, stats: {}, contexts: { 'a::b': { wins: 1, losses: 0, tries: 1, last: 't' }, bad: 'x' }, blocked: [], history: [], test_cache: { fp: 'x', at: 't', total: 2, passed: 2, failed: 0, skipped: 0 } });
  assert.equal(dirty.contexts['a::b'].wins, 1);
  assert.equal(dirty.contexts.bad, undefined);
  assert.equal(dirty.test_cache.total, 2);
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slither-agent676-'));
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
    '- run: `node tools/agent-cli.mjs run`',
    '- memory: `.agent/memory.json`',
    '- line example: `agent: fix README version and test count ' + DOT + ' hit rate 67% (4/6) ' + DOT + ' 1 blocked`',
    '',
  ].join('\n');
}

test('cli: real cycle writes memory with test cache and reuses it, then invalidates on test change', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.chosen, null, 'the fixture is clean');
    assert.equal(r1.result, null);
    assert.equal(r1.observation.tests.cached, false, 'the first run runs the tests');
    assert.equal(r1.observation.tests.total, 2);
    assert.equal(r1.observation.tests.passed, 2);
    assert.equal(r1.report_line, 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 0 blocked');
    const checks = Object.fromEntries(r1.observation.checks.map((c) => [c.name, c]));
    for (const name of ['version_sync', 'build_fresh', 'checksums', 'tests', 'readme_truth', 'agent_docs', 'release_docs', 'english', 'memory_valid', 'memory_health', 'ci_workflows', 'ci_node']) {
      assert.ok(checks[name], 'observation has the ' + name + ' check');
      assert.equal(checks[name].ok, true, name + ' is ok: ' + checks[name].detail);
    }
    const mem1 = readMemoryFile(dir);
    assert.equal(mem1.history.length, 0);
    assert.equal(mem1.test_cache.fp, r1.observation.tests.fingerprint);
    assert.equal(mem1.test_cache.total, 2);
    assert.equal(mem1.last_observation.version, VERSION);
    assert.equal(mem1.last_observation.checks_failed, 0);
    assert.equal(mem1.last_observation.chosen, '');
    assert.equal(core.validateMemory(mem1).ok, true);

    const r2 = runJson(dir, ['run']);
    assert.equal(r2.chosen, null);
    assert.equal(r2.observation.tests.cached, true, 'the unchanged tree reuses the saved test result');
    assert.equal(r2.observation.tests.total, 2);
    assert.ok(r2.observation.checks.find((c) => c.name === 'tests').detail.includes('(cached)'));
    const mem2 = readMemoryFile(dir);
    assert.equal(mem2.test_cache.at, mem1.test_cache.at, 'the cache time does not move on a cached run');

    fs.appendFileSync(path.join(dir, 'tests', 'sample.test.js'), "\ntest('three', () => assert.equal(3, 3));\n");
    const r3 = runJson(dir, ['run']);
    assert.equal(r3.observation.tests.cached, false, 'a changed test file invalidates the cache');
    assert.equal(r3.observation.tests.total, 3);
    const mem3 = readMemoryFile(dir);
    assert.notEqual(mem3.test_cache.fp, mem1.test_cache.fp);
    assert.equal(mem3.test_cache.total, 3);
    const reset = runJson(dir, ['reset-memory']);
    assert.ok(reset.archived.startsWith('.agent/memory.archive-'));
    assert.deepEqual(readMemoryFile(dir), core.emptyMemory());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_ci_node raises an old Node version in the workflows', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fixtureReadmeCount(dir, 2);
    const checkPath = path.join(dir, '.github', 'workflows', 'check.yml');
    const releasePath = path.join(dir, '.github', 'workflows', 'release.yml');
    fs.writeFileSync(checkPath, fs.readFileSync(checkPath, 'utf8').replace(/node-version: 22/g, 'node-version: 18'));
    const r1 = runJson(dir, ['run', '--no-tests']);
    const ciNode = r1.observation.checks.find((c) => c.name === 'ci_node');
    assert.equal(ciNode.ok, false);
    assert.ok(ciNode.detail.includes('Node 18'), ciNode.detail);
    assert.equal(r1.chosen.kind, 'fix_ci_node');
    assert.equal(r1.chosen.context, 'ci');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(!fs.readFileSync(checkPath, 'utf8').includes('node-version: 18'));
    assert.ok(fs.readFileSync(checkPath, 'utf8').includes('node-version: 22'));
    assert.ok(fs.readFileSync(releasePath, 'utf8').includes('node-version: 22'));
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'the CI check passes after the fix');
    assert.equal(r2.observation.checks.find((c) => c.name === 'ci_node').ok, true);

    fs.writeFileSync(checkPath, fs.readFileSync(checkPath, 'utf8').replace(/^\s*node-version: 22\n/gm, ''));
    const r3 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r3.observation.checks.find((c) => c.name === 'ci_node').ok, false);
    assert.equal(r3.chosen.kind, 'fix_ci_node');
    assert.equal(r3.result.ok, true);
    const fixed = fs.readFileSync(checkPath, 'utf8');
    assert.ok(fixed.includes('node-version: 22'), 'a missing node-version line is added under with:');
    assert.ok(!/with:\s*\n\s*with:/.test(fixed), 'the workflow keeps one with block');
    const r4 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r4.chosen, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: prune_memory removes expired blocks and trims long history', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    const mem = core.emptyMemory();
    mem.stats = { repair_memory: { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T00:00:00.000Z' } };
    mem.contexts = { 'repair_memory::memory': { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T00:00:00.000Z' } };
    mem.blocked = [
      { kind: 'build_bundle', context: 'bundle', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2026-12-29T06:00:00.000Z' },
      { kind: 'repair_memory', context: 'memory', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' },
    ];
    for (let i = 0; i < 160; i += 1) {
      mem.history.push({ ts: '2026-12-29T00:00:00.000Z', kind: 'repair_memory', context: 'memory', score: 0.5, ok: true, detail: 'ok ' + i });
    }
    writeMemoryFile(dir, mem);
    const r1 = runJson(dir, ['run', '--no-tests']);
    const health = r1.observation.checks.find((c) => c.name === 'memory_health');
    assert.equal(health.ok, false);
    assert.ok(health.detail.includes('expired block'), health.detail);
    assert.ok(health.detail.includes('history has 160 entries'), health.detail);
    assert.equal(r1.observation.checks.find((c) => c.name === 'memory_valid').ok, true);
    assert.equal(r1.chosen.kind, 'prune_memory');
    assert.equal(r1.chosen.context, 'memory');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.ok(r1.result.detail.includes('1 expired block removed'), r1.result.detail);
    assert.ok(r1.result.detail.includes('60 old history entries dropped'), r1.result.detail);
    assert.equal(r1.report_line, 'agent: prune agent memory ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 1 blocked');
    const after = readMemoryFile(dir);
    assert.equal(after.blocked.length, 1, 'the active block stays');
    assert.equal(after.blocked[0].kind, 'repair_memory');
    assert.equal(after.history.length, 101, '100 kept entries plus the prune outcome');
    assert.equal(after.history[0].detail, 'ok 60');
    assert.equal(after.stats.prune_memory.wins, 1);
    assert.equal(after.stats.prune_memory.tries, 1);
    assert.equal(core.validateMemory(after).ok, true);
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'pruned memory is healthy');
    assert.equal(r2.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 1 blocked');
    assert.equal(readMemoryFile(dir).history.length, 101, 'the idle cycle adds no history entry');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: cooldown blocks a failing action, then retries it after expiry', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 999);
    const mem = core.emptyMemory();
    mem.blocked = [{ kind: 'fix_readme_truth', context: 'README.md', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' }];
    writeMemoryFile(dir, mem);
    const r1 = runJson(dir, ['run']);
    assert.equal(r1.observation.checks.find((c) => c.name === 'readme_truth').ok, false);
    assert.equal(r1.chosen, null, 'the only failing check is cooling down');
    assert.equal(r1.result, null);
    assert.equal(r1.report_line, 'agent: nothing to do ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 1 blocked');
    assert.ok(fs.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('# syntax, version sync and 999 unit tests'));
    assert.equal(readMemoryFile(dir).history.length, 0);

    const moved = readMemoryFile(dir);
    moved.blocked[0].until = '2000-01-01T00:00:00.000Z';
    writeMemoryFile(dir, moved);
    const r2 = runJson(dir, ['run']);
    assert.equal(r2.observation.tests.cached, true, 'the test cache is reused');
    assert.equal(r2.observation.checks.find((c) => c.name === 'memory_health').ok, false, 'the expired block is flagged');
    assert.equal(r2.chosen.kind, 'fix_readme_truth', 'the expired block is tried again');
    assert.equal(r2.result.ok, true);
    assert.equal(r2.result.changed, true);
    assert.equal(r2.report_line, 'agent: fix README version and test count ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
    assert.ok(fs.readFileSync(path.join(dir, 'README.md'), 'utf8').includes('# syntax, version sync and 2 unit tests'));
    const after = readMemoryFile(dir);
    assert.equal(after.blocked.length, 0, 'the win clears the block');
    assert.equal(after.stats.fix_readme_truth.wins, 1);
    assert.equal(after.stats.fix_readme_truth.tries, 1);
    assert.equal(after.contexts['fix_readme_truth::README.md'].wins, 1);
    assert.equal(after.history.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: fix_agent_docs repairs the new agent notes in place', () => {
  const dir = makeFixture();
  try {
    seedMemory(dir);
    fs.writeFileSync(path.join(dir, 'README.md'), minimalReadme(2));
    fs.writeFileSync(path.join(dir, 'docs', 'PANEL.md'), '# Slither Wraith panel map\n\n## repo agent line\n\n`.sob-agent` reads `sl.agent` and shows one line.\n');
    fs.writeFileSync(path.join(dir, 'SECURITY.md'), '# Security Policy\n\n- The repo agent stores memory in `sl.agent`.\n');
    const r1 = runJson(dir, ['run', '--no-tests']);
    const docs = r1.observation.checks.find((c) => c.name === 'agent_docs');
    assert.equal(docs.ok, false);
    assert.ok(docs.detail.includes('status'), docs.detail);
    assert.ok(docs.detail.includes('cooldown'), docs.detail);
    assert.ok(docs.detail.includes('memory_health'), docs.detail);
    assert.equal(r1.chosen.kind, 'fix_agent_docs');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    for (const text of ['node tools/agent-cli.mjs status', 'node tools/agent-cli.mjs reset-memory', 'cooldown', 'confidence']) {
      assert.ok(readme.includes(text), 'README gains ' + text);
    }
    const panel = fs.readFileSync(path.join(dir, 'docs', 'PANEL.md'), 'utf8');
    assert.ok(panel.includes('memory_health'));
    assert.ok(panel.includes('prune_memory'));
    assert.ok(fs.readFileSync(path.join(dir, 'SECURITY.md'), 'utf8').includes('tools/agent-cli.mjs'));
    const r2 = runJson(dir, ['run', '--no-tests']);
    assert.equal(r2.chosen, null, 'agent docs are clean after the fix');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: status shows confidence, context rates, cooldown and last observation', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 2);
    let mem = core.emptyMemory();
    mem = core.applyOutcome(mem, { kind: 'repair_memory', context: 'memory', score: 0.5 }, { ok: true, detail: 'memory started' }, '2026-12-29T20:00:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'fix_readme_truth', context: 'README.md', score: 0.5 }, { ok: true, detail: 'README updated' }, '2026-12-29T20:01:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'build_bundle', context: 'bundle', score: 0.5 }, { ok: false, detail: 'failed' }, '2099-01-01T00:00:00.000Z');
    mem = core.applyOutcome(mem, { kind: 'build_bundle', context: 'bundle', score: 0.5 }, { ok: false, detail: 'failed' }, '2099-01-01T00:00:01.000Z');
    writeMemoryFile(dir, mem);
    const idle = runJson(dir, ['run', '--no-tests']);
    assert.equal(idle.chosen, null);
    assert.equal(idle.report_line, 'agent: nothing to do ' + DOT + ' hit rate 50% (2/4) ' + DOT + ' 1 blocked');
    const status = runJson(dir, ['status', '--no-tests']);
    assert.equal(status.hit_rate, 0.5);
    assert.equal(status.wins, 2);
    assert.equal(status.tries, 4);
    assert.equal(status.blocked_active, 1);
    assert.equal(status.blocked.length, 1);
    assert.ok(status.blocked[0].until.startsWith('2099-01-01T06:00:0'));
    const repair = status.per_kind.repair_memory;
    assert.equal(repair.wins, 1);
    assert.equal(repair.confidence, 0.2);
    assert.equal(repair.confidence_label, 'low');
    assert.equal(repair.streak, 0);
    assert.equal(repair.contexts.memory.wins, 1);
    assert.equal(repair.contexts.memory.rate, 2 / 3);
    const build = status.per_kind.build_bundle;
    assert.equal(build.streak, 2);
    assert.equal(build.confidence, 2 / 6);
    assert.equal(build.confidence_label, 'medium');
    assert.equal(build.contexts.bundle.streak, 2);
    assert.equal(status.last.kind, 'build_bundle');
    assert.equal(status.last_observation.version, VERSION);
    assert.equal(status.last_observation.chosen, '');
    const text = runCli(dir, ['status', '--no-tests']).stdout;
    assert.ok(text.includes('agent: hit rate 50% (2/4) ' + DOT + ' 1 blocked'), text);
    assert.ok(text.includes('repair_memory: 1/1 wins, rate 67%, recent 67%, confidence 20% (low)'), text);
    assert.ok(text.includes('context memory: 1/1 wins, rate 67%'), text);
    assert.ok(text.includes('build_bundle: 0/2 wins'), text);
    assert.ok(text.includes('confidence 33% (medium)'), text);
    assert.ok(text.includes('streak 2'), text);
    assert.ok(text.includes('observation: '), text);
    assert.ok(text.includes('nothing chosen'), text);
    assert.ok(text.includes('blocked:'), text);
    assert.ok(text.includes('until 2099'), text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cli: run --dry-run reports the next allowed action without writing', () => {
  const dir = makeFixture();
  try {
    fixtureReadmeCount(dir, 999);
    fs.writeFileSync(path.join(dir, 'README.md'), minimalReadme(999));
    const mem = core.emptyMemory();
    mem.blocked = [{ kind: 'fix_readme_truth', context: 'README.md', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' }];
    writeMemoryFile(dir, mem);
    const beforeMem = fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8');
    const beforeReadme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    const rep = runJson(dir, ['run', '--dry-run']);
    assert.equal(rep.dry_run, true);
    assert.equal(rep.result, null);
    const checks = Object.fromEntries(rep.observation.checks.map((c) => [c.name, c]));
    assert.equal(checks.readme_truth.ok, false);
    assert.equal(checks.agent_docs.ok, false);
    assert.equal(rep.chosen.kind, 'fix_agent_docs', 'the lower ranked action is chosen when the top one is blocked');
    assert.equal(rep.explored, true);
    assert.equal(rep.explored_from, 'fix_readme_truth:README.md');
    assert.deepEqual(rep.skipped_blocked, ['fix_readme_truth:README.md']);
    assert.equal(rep.report_line, 'agent: fix agent docs ' + DOT + ' hit rate 0% (0/0) ' + DOT + ' 1 blocked');
    assert.equal(fs.readFileSync(path.join(dir, '.agent', 'memory.json'), 'utf8'), beforeMem, 'dry-run keeps memory');
    assert.equal(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), beforeReadme, 'dry-run keeps README');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------- stub DOM boot (same shape as features675) ---------------- */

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

/* ---------------- browser adapter tests ---------------- */

test('browser: boot exposes memory_health, context learning and confidence', () => {
  const app = boot();
  const agent = app.window.SlitherWraithAgent;
  assert.ok(agent);
  for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status', 'hit_rate', 'effective_rate', 'confidence']) {
    assert.equal(typeof agent[name], 'function', 'agent.' + name + ' exists');
  }
  const obs = agent.observe();
  const names = obs.checks.map((c) => c.name).join(',');
  assert.equal(names, 'storage,memory_valid,memory_health,update_stage,panel_mounted');
  assert.ok(obs.checks.every((c) => c.ok), 'all browser checks pass after boot');
  assert.equal(obs.version, VERSION);
  const status = agent.status();
  assert.equal(status.per_kind.repair_memory.wins, 1);
  assert.equal(status.per_kind.repair_memory.contexts.memory.wins, 1);
  assert.equal(status.per_kind.repair_memory.contexts.memory.rate, 2 / 3);
  assert.equal(status.per_kind.repair_memory.confidence, 0.2);
  assert.equal(status.per_kind.repair_memory.confidence_label, 'low');
  assert.equal(status.per_kind.repair_memory.recent_rate, 2 / 3);
  assert.equal(status.per_kind.repair_memory.streak, 0);
  assert.equal(status.blocked_active, 0);
  assert.equal(status.last_observation.version, VERSION);
  assert.equal(status.last_observation.chosen, 'repair_memory:memory');
  const mem = JSON.parse(app.store.get('sl.agent'));
  assert.equal(mem.contexts['repair_memory::memory'].wins, 1);
  assert.ok(mem.last_observation.checks_failed >= 1, 'the boot cycle saw the missing memory');
  assert.equal(mem.test_cache, null, 'the browser never caches unit tests');
  assert.equal(agent.effective_rate('repair_memory', 'memory'), core.effectiveRate('repair_memory', 'memory', mem));
  const idle = app.hook.dbg.agentRun();
  assert.equal(idle.chosen, null);
  assert.equal(idle.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (1/1) ' + DOT + ' 0 blocked');
  const after = JSON.parse(app.store.get('sl.agent'));
  assert.equal(after.history.length, 1);
  assert.equal(after.last_observation.chosen, '');
  assert.equal(after.last_observation.checks_failed, 0, 'the idle cycle saw every check pass');
  assert.equal(agentTextOf(app).textContent, idle.report_line);
});

test('browser: prune_memory cleans expired blocks and long history in sl.agent', () => {
  const mem = core.emptyMemory();
  mem.stats = { repair_memory: { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T00:00:00.000Z' } };
  mem.contexts = { 'repair_memory::memory': { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T00:00:00.000Z' } };
  mem.blocked = [
    { kind: 'build_bundle', context: 'bundle', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2026-12-29T06:00:00.000Z' },
    { kind: 'repair_memory', context: 'memory', failures: 2, since: '2026-12-29T00:00:00.000Z', until: '2099-01-01T00:00:00.000Z' },
  ];
  for (let i = 0; i < 160; i += 1) {
    mem.history.push({ ts: '2026-12-29T00:00:00.000Z', kind: 'repair_memory', context: 'memory', score: 0.5, ok: true, detail: 'ok ' + i });
  }
  const app = boot({ 'sl.agent': JSON.stringify(mem) });
  const line = agentLineOf(app);
  assert.equal(agentTextOf(app).textContent, 'agent: prune agent memory ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 1 blocked');
  assert.equal(line.getAttribute('data-agent'), 'prune_memory');
  assert.equal(line.getAttribute('data-blocked'), '1');
  const stored = JSON.parse(app.store.get('sl.agent'));
  assert.equal(core.validateMemory(stored).ok, true);
  assert.equal(stored.blocked.length, 1, 'the active block is kept');
  assert.equal(stored.blocked[0].kind, 'repair_memory');
  assert.equal(stored.history.length, 101, '100 kept entries plus the prune outcome');
  assert.equal(stored.history[0].detail, 'ok 60');
  assert.equal(stored.stats.prune_memory.wins, 1);
  assert.equal(stored.stats.prune_memory.tries, 1);
  assert.equal(stored.contexts['prune_memory::memory'].wins, 1);
  const next = app.hook.dbg.agentRun();
  assert.equal(next.chosen, null, 'pruned memory is healthy');
  assert.equal(next.report_line, 'agent: nothing to do ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 1 blocked');
  assert.equal(JSON.parse(app.store.get('sl.agent')).history.length, 101);
  assert.equal(agentLineOf(app).getAttribute('data-agent'), 'idle');
});

test('browser: a stale update win is learned in its own context', () => {
  const app = boot();
  app.store.set('sl.upd.stage', JSON.stringify({ v: '9.9.9', sha256: 'bad', code: 'bad' }));
  const rep = app.hook.dbg.agentRun();
  assert.equal(rep.chosen.kind, 'drop_stale_update');
  assert.equal(rep.result.ok, true);
  assert.equal(rep.result.changed, true);
  assert.equal(app.store.has('sl.upd.stage'), false);
  assert.equal(agentTextOf(app).textContent, 'agent: drop stale update ' + DOT + ' hit rate 100% (2/2) ' + DOT + ' 0 blocked');
  const status = app.window.SlitherWraithAgent.status();
  assert.equal(status.per_kind.drop_stale_update.wins, 1);
  assert.equal(status.per_kind.drop_stale_update.contexts.update.wins, 1);
  assert.equal(status.per_kind.drop_stale_update.contexts.update.rate, 2 / 3);
  assert.equal(status.per_kind.drop_stale_update.confidence, 0.2);
  assert.equal(status.per_kind.repair_memory.wins, 1);
  const mem = JSON.parse(app.store.get('sl.agent'));
  assert.equal(mem.last_observation.chosen, 'drop_stale_update:update');
});

/* ---------------- build and docs tests ---------------- */

test('the userscript carries 6.87.0 and builds the upgraded agent core before boot', () => {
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
  for (const token of ['COOLDOWN_MS', 'contextRate', 'recentRate', 'effectiveRate', 'confidence', 'memoryHealth', 'pruneMemory', 'last_observation', 'test_cache']) {
    assert.ok(source.includes(token), 'the bundle carries ' + token);
  }
  assert.match(source, /window\.SlitherWraithAgent = SlitherWraithAgentCore\.createAgent\(makeBrowserAdapter\(\)\);/);
  assert.match(source, /const agentLine = node\("div", "sob-agent", ""\);/);
  assert.match(source, /function paintAgent\(\) \{/);
  assert.match(source, /function runAgentCycle\(options\) \{/);
  assert.ok(!/gradient\(/.test(source), 'the agent line adds no gradients');
});

test('the docs describe the 6.87.0 agent learning upgrades in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.87.0.md'), 'utf8');
  assert.ok(readme.includes('6.87.0'), 'README names 6.87.0');
  assert.ok(readme.includes('## Repo agent'), 'README has the Repo agent section');
  assert.ok(readme.includes('node tools/agent-cli.mjs run'), 'README lists the CLI run command');
  assert.ok(readme.includes('node tools/agent-cli.mjs status'), 'README lists the CLI status command');
  assert.ok(readme.includes('node tools/agent-cli.mjs reset-memory'), 'README lists the CLI reset command');
  assert.ok(readme.includes('.agent/memory.json'), 'README lists the memory file');
  assert.ok(readme.includes('hit rate NN% (wins/tries)'), 'README shows the report line');
  for (const term of ['context rate', 'recency', 'cooldown', 'confidence', 'memory_health', 'prune_memory', 'fix_ci_node']) {
    assert.ok(readme.includes(term), 'README explains ' + term);
  }
  assert.ok(readme.includes('| `agent.js` |'), 'README source layout lists agent.js');
  assert.ok(panel.includes('## repo agent line'), 'PANEL maps the agent line');
  assert.ok(panel.includes('.sob-agent'), 'PANEL names the agent line class');
  assert.ok(panel.includes('sl.agent'), 'PANEL lists sl.agent');
  assert.ok(panel.includes('memory_health'), 'PANEL lists memory_health');
  assert.ok(panel.includes('prune_memory'), 'PANEL lists prune_memory');
  assert.ok(panel.includes('cooldown'), 'PANEL explains the cooldown');
  assert.ok(security.includes('sl.agent'), 'SECURITY lists sl.agent');
  assert.ok(security.includes('tools/agent-cli.mjs'), 'SECURITY mentions the CLI');
  assert.ok(security.includes('prune'), 'SECURITY covers prune_memory');
  assert.ok(security.includes('cooldown'), 'SECURITY mentions the cooldown');
  assert.ok(changelog.includes('## 6.87.0'), 'CHANGELOG has the 6.87.0 entry');
  assert.ok(changelog.includes('Repo agent'), 'CHANGELOG names the repo agent');
  assert.ok(changelog.includes('prune_memory'), 'CHANGELOG names the new action');
  assert.ok(changelog.includes('cooldown'), 'CHANGELOG names the cooldown');
  assert.ok(research.includes('6.87.0'), 'round 6.87.0 research note exists');
  assert.ok(research.includes('cooldown'), 'the research note covers the cooldown');
  assert.ok(research.includes('test cache') || research.includes('fingerprint'), 'the research note covers the faster observation');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-6.75.0.md')), 'the 6.75.0 note is kept');
});
