'use strict';

// Round 6.46:
// - Backup and restore all saved data (settings, runs, lifetime, daily,
//   goal history, panel) as one JSON file. Restore validates first, clamps
//   every field with the storage cleaners and asks for a second click.
// - Hidden-tab guard: no auto join or restart while the tab is hidden, a
//   clear paused state, and hidden time is not counted as play time.
// - Live best line in the HUD: saved best and how close this run is.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const DOT = '\u00b7';

function makeElement(tag) {
  const listeners = {};
  return {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    innerHTML: '',
    style: {},
    dataset: {},
    children: [],
    attributes: {},
    listeners,
    type: '',
    title: '',
    value: '',
    checked: false,
    hidden: false,
    placeholder: '',
    spellcheck: false,
    rows: 0,
    width: 0,
    height: 0,
    appendChild(child) {
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter((c) => c !== child);
    },
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener() {},
    setAttribute(key, value) {
      this.attributes[key] = String(value);
      if (key === 'hidden') this.hidden = true;
    },
    getAttribute(key) {
      return this.attributes[key];
    },
    removeAttribute(key) {
      delete this.attributes[key];
      if (key === 'hidden') this.hidden = false;
    },
    hasAttribute(key) {
      return Object.prototype.hasOwnProperty.call(this.attributes, key);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 600 };
    },
    getContext() {
      return {
        setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
        closePath() {}, fill() {}, arc() {}, fillRect() {}, save() {}, restore() {}, translate() {},
        rotate() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
      };
    },
    focus() {},
    blur() {},
    contains() { return false; },
    isConnected: true,
    click() {
      for (const fn of listeners.click || []) fn({ target: this, preventDefault() {} });
    },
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
  const docListeners = {};
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener(type, fn) {
      (docListeners[type] = docListeners[type] || []).push(fn);
    },
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  document.documentElement = document.body;
  let painted = null;
  let raf = null;
  const window = {
    addEventListener() {},
    removeEventListener() {},
    setAcceleration() {},
  };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const navigator = { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
    performance: { now: () => Date.now() },
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(Number(ms) || 0, 5)),
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: (fn) => { raf = fn; return 0; },
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    Blob: function (parts, init) { this.parts = parts; this.type = init && init.type; },
    URL: { createObjectURL: () => 'blob:slither', revokeObjectURL() {} },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  return {
    store, window, document, docListeners,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    paint: () => painted(),
    frame: () => raf(),
    fire: (type) => {
      for (const fn of docListeners[type] || []) fn({ type });
    },
  };
}

function walk(rootEl, cls, out) {
  out = out || [];
  (rootEl.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}

const RUNS = [
  { len: 1200, peak: 1200, ms: 40000, cause: 'enemy', at: 5000 },
  { len: 800, peak: 800, ms: 20000, cause: 'wall', at: 4000 },
];
const LIFE = { runs: 2, best: 1200, ms: 60000, kills: 1, causes: { wall: 1, enemy: 1, menu: 0 } };
const DAILY = { days: { '2026-12-22': { runs: 2, best: 1200, ms: 60000, last: 1200 } } };
const GOALHIST = { count: 3, lastAt: 5000, lastMode: 'length', lastTarget: 5000 };

test('6.46 source contract: version pins, backup card, hidden guard and best line', () => {
  assert.equal(VERSION, '6.46.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /function backupData\(\) \{/);
  assert.match(source, /function backupJson\(\) \{/);
  assert.match(source, /function parseBackup\(text\) \{/);
  assert.match(source, /function restoreBackup\(text\) \{/);
  assert.match(source, /const bakSec = node\("div", "sob-sec", "backup"\);/);
  assert.match(source, /const bakExport = node\("button", "sob-mini", "backup all"\);/);
  assert.match(source, /const bakImport = node\("button", "sob-mini", "restore all"\);/);
  assert.match(source, /bakImport\.textContent = "confirm restore";/);
  assert.match(source, /config: \[cfgSec, cfgIo, bakSec, bakIo, resetBtn\],/);
  assert.match(source, /body\.appendChild\(bakSec\);\n  body\.appendChild\(bakIo\);/);
  assert.match(source, /function bestProgress\(size, best\) \{/);
  assert.match(source, /const hBest = node\("div", "sob-best", "best \\u2014"\);/);
  assert.match(source, /hBest\.textContent = bp\.text;/);
  assert.match(source, /hiddenAt: 0,/);
  assert.match(source, /if \(typeof document !== "undefined" && document\.hidden\) return false;/);
  assert.match(source, /S\.state = "PAUSED";/);
  assert.match(source, /hiddenNow \? "paused"/);
  assert.match(source, /if \(st\.hidden\) \{/);
  assert.match(source, /fullauto: paused \\u00b7 tab hidden/);
  assert.match(source, /if \(S\.sessionStart > 0\) S\.sessionStart \+= away;/);
  assert.match(source, /bestProgress: bestProgress,/);
  assert.match(source, /backupData: backupData, backupJson: backupJson, backupFileName: backupFileName, parseBackup: parseBackup, restoreBackup: restoreBackup,/);
});

test('bestProgress words the saved best, the percentage and a new best', () => {
  const app = boot();
  const { bestProgress } = app.hook.dbg;
  assert.deepEqual(JSON.parse(JSON.stringify(bestProgress(0, 0))), { text: 'best \u2014', pct: 0, isNew: false, best: 0, left: 0 });
  assert.equal(bestProgress(500, 0).text, 'best \u2014', 'no saved best yet');
  assert.equal(bestProgress(0, 1000).text, 'best 1,000');
  assert.equal(bestProgress(0, 1000).pct, 0);
  const mid = bestProgress(620, 1000);
  assert.equal(mid.text, 'best 1,000 ' + DOT + ' 62%');
  assert.equal(mid.pct, 62);
  assert.equal(mid.left, 380);
  assert.equal(mid.isNew, false);
  const tied = bestProgress(1000, 1000);
  assert.equal(tied.text, 'best 1,000 ' + DOT + ' 100%');
  assert.equal(tied.pct, 100);
  assert.equal(tied.isNew, false, 'a tie is not a new best');
  const over = bestProgress(1300, 1000);
  assert.equal(over.text, 'new best ' + DOT + ' +300');
  assert.equal(over.pct, 100);
  assert.equal(over.isNew, true);
  assert.equal(bestProgress('x', 'y').text, 'best \u2014');
  assert.equal(bestProgress(500, -5).text, 'best \u2014');
  assert.equal(bestProgress(999, 1000).pct, 99, 'never rounds up to 100 before the best');
});

test('the HUD best line follows the live size and the saved best', () => {
  const app = boot({ 'sl.life': JSON.stringify(LIFE) });
  const { S, dbg } = app.hook;
  const best = walk(app.hud, 'sob-best')[0];
  assert.ok(best, 'the best line sits in the HUD');
  S.size = 620;
  dbg.paint();
  assert.equal(best.textContent, 'best 1,200 ' + DOT + ' 51%');
  assert.equal(best.className, 'sob-best');
  assert.equal(best.getAttribute('data-best'), '1200');
  assert.equal(best.getAttribute('data-pct'), '51');
  assert.equal(best.getAttribute('data-new'), '0');
  S.size = 1500;
  dbg.paint();
  assert.equal(best.textContent, 'new best ' + DOT + ' +300');
  assert.equal(best.className, 'sob-best new');
  assert.equal(best.getAttribute('data-new'), '1');
  S.size = 0;
  S.life.best = 0;
  dbg.paint();
  assert.equal(best.textContent, 'best \u2014');
  assert.equal(best.getAttribute('data-pct'), '0');
});

test('loopState and paint show a hidden tab as paused, not off', () => {
  const app = boot();
  const { dbg } = app.hook;
  const full = dbg.loopState({ loops: 3, enabled: true, full: true, hidden: true }, 0);
  assert.equal(full.code, 'paused');
  assert.equal(full.text, 'fullauto: paused ' + DOT + ' tab hidden ' + DOT + ' loop 3');
  assert.equal(full.tone, 'warn');
  const plain = dbg.loopState({ loops: 2, enabled: true, full: false, hidden: true }, 0);
  assert.equal(plain.text, 'loop 2 ' + DOT + ' paused ' + DOT + ' tab hidden');
  assert.equal(dbg.loopState({ loops: 3, enabled: true, full: true, hidden: true, halted: true, code: 'TILT' }, 0).code, 'halted', 'a halt still wins');
  assert.equal(dbg.loopState({ loops: 3, enabled: false, full: true, hidden: true }, 0).code, 'off', 'off still wins');

  app.document.hidden = true;
  dbg.paint();
  const head = app.panel.children[0];
  const tag = head.children.find((el) => String(el.className).startsWith('sob-state-tag'));
  assert.equal(tag.textContent, 'paused');
  assert.equal(tag.className, 'sob-state-tag warn');
  const loop = walk(app.panel, 'sob-loop')[0];
  assert.equal(loop.getAttribute('data-code'), 'paused');
  assert.match(loop.children[0].textContent, /paused .* tab hidden/);
  const hudState = walk(app.hud, 'sob-state')[0];
  app.document.hidden = false;
  dbg.paint();
  assert.equal(tag.textContent, 'live');
  assert.notEqual(hudState.textContent, 'PAUSED');
});

test('a hidden tab never auto joins or presses Play Again', () => {
  let clicks = 0;
  const btn = { disabled: false, click() { clicks += 1; } };
  const playh = { querySelector: (sel) => (sel === '.btnt' ? btn : null) };
  const app = boot({}, { elements: { playh } });
  const { S, CFG, dbg } = app.hook;
  app.window.playing = false;
  CFG.enabled = true;
  CFG.autoJoin = true;
  CFG.autoRestart = true;
  CFG.fullAuto = true;
  S.wasLive = true;
  S.halted = false;
  S.joinAt = 0;
  S.restartAt = 0;

  app.document.hidden = true;
  assert.equal(dbg.autoJoin(Date.now()), false, 'no auto join while hidden');
  assert.equal(S.joinAt, 0, 'no join timer is armed while hidden');
  assert.equal(dbg.autoRestart(Date.now()), false, 'no auto restart while hidden');
  assert.equal(S.restartAt, 0, 'no restart timer is armed while hidden');

  S.joinAt = Date.now() - 1;
  assert.equal(dbg.autoJoin(Date.now()), false, 'a due join waits while hidden');
  assert.equal(clicks, 0, 'no click while hidden');
  assert.ok(S.joinAt > 0, 'the due join stays armed');

  app.document.hidden = false;
  assert.equal(dbg.autoJoin(Date.now()), true, 'the due join fires when the tab is visible');
  assert.equal(clicks, 1);
  assert.equal(S.loops, 1);

  S.joinAt = 0;
  S.restartAt = Date.now() - 1;
  app.document.hidden = true;
  assert.equal(dbg.autoRestart(Date.now()), false, 'a due restart waits while hidden');
  assert.equal(clicks, 1, 'still one click');
  app.document.hidden = false;
  assert.equal(dbg.autoRestart(Date.now()), true, 'the due restart fires when visible');
  assert.equal(clicks, 2);
  assert.equal(S.loops, 2);
});

test('frame pauses on a hidden tab and resumes when visible', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  CFG.enabled = true;
  app.document.hidden = true;
  app.frame();
  assert.equal(S.state, 'PAUSED');
  assert.equal(S.kind, 'warn');
  app.document.hidden = false;
  app.frame();
  assert.notEqual(S.state, 'PAUSED', 'the frame loop leaves the paused state');
});

test('hidden time is not counted as play time', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const wall = Date.now();
  S.sessionStart = wall - 10000;
  S.sessionEnd = wall + 60000;
  S.goalStartAt = wall - 5000;
  S.startedAt = wall - 20000;
  S.runOpen = true;
  S.runStartAt = wall - 8000;
  S.boosting = true;
  app.document.hidden = true;
  app.fire('visibilitychange');
  assert.ok(S.hiddenAt > 0, 'the hidden time is remembered');
  assert.equal(S.boosting, false, 'boost stops when the tab hides');
  S.hiddenAt = Date.now() - 30000;
  app.document.hidden = false;
  app.fire('visibilitychange');
  assert.equal(S.hiddenAt, 0);
  assert.ok(S.sessionStart >= wall - 10000 + 29000, 'session start moves forward by the away time');
  assert.ok(S.sessionEnd >= wall + 60000 + 29000, 'the break clock moves too');
  assert.ok(S.goalStartAt >= wall - 5000 + 29000, 'the time goal excludes hidden time');
  assert.ok(S.startedAt >= wall - 20000 + 29000, 'the footer clock excludes hidden time');
  assert.ok(S.runStartAt >= wall - 8000 + 29000, 'the open run excludes hidden time');
  const sv = dbg.sessionSummary(S.runsLog, S, Date.now());
  assert.ok(sv.ms < 15000, 'the session card does not count the 30 s away: ' + sv.ms);
});

test('backupData and backupJson carry every saved section', () => {
  const app = boot({
    'sl.ui': JSON.stringify({ theme: 'moss', caution: 1.2 }),
    'sl.runs': JSON.stringify(RUNS),
    'sl.life': JSON.stringify(LIFE),
    'sl.daily': JSON.stringify(DAILY),
    'sl.goalhist': JSON.stringify(GOALHIST),
    'sl.panel': JSON.stringify({ left: 40, top: 60 }),
  });
  const { dbg } = app.hook;
  const data = dbg.backupData();
  assert.equal(data.app, 'slither-wraith');
  assert.equal(data.version, VERSION);
  assert.match(data.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(data.config.theme, 'moss');
  assert.equal(data.config.caution, 1.2);
  assert.equal(data.runs.length, 2);
  assert.equal(data.runs[0].len, 1200);
  assert.equal(data.life.best, 1200);
  assert.equal(data.life.causes.enemy, 1);
  assert.equal(data.daily.days['2026-12-22'].last, 1200);
  assert.equal(data.goalhist.count, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(data.panel)), { left: 40, top: 60 });
  const text = dbg.backupJson();
  assert.ok(text.endsWith('\n'));
  const parsed = JSON.parse(text);
  assert.equal(parsed.app, 'slither-wraith');
  assert.equal(parsed.version, VERSION);
  assert.match(parsed.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(parsed.config, JSON.parse(JSON.stringify(data.config)));
  assert.deepEqual(parsed.runs, JSON.parse(JSON.stringify(data.runs)));
  assert.deepEqual(parsed.life, JSON.parse(JSON.stringify(data.life)));
  assert.deepEqual(parsed.daily, JSON.parse(JSON.stringify(data.daily)));
  assert.deepEqual(parsed.goalhist, JSON.parse(JSON.stringify(data.goalhist)));
  assert.deepEqual(parsed.panel, JSON.parse(JSON.stringify(data.panel)));
  assert.equal(dbg.backupFileName(new Date(2026, 11, 22, 12).getTime()), 'slither-backup-20261222.json');
});

test('parseBackup refuses junk and clamps every field', () => {
  const app = boot();
  const { parseBackup } = app.hook.dbg;
  for (const bad of ['', '{oops', '[]', 'null', '{}', JSON.stringify({ app: 'other' }), JSON.stringify({ app: 'slither-wraith' }), JSON.stringify({ app: 'slither-wraith', runs: 'x' }), JSON.stringify({ app: 'slither-wraith', config: [] }), JSON.stringify({ app: 'slither-wraith', life: [] }), JSON.stringify({ app: 'slither-wraith', daily: [] }), JSON.stringify({ app: 'slither-wraith', goalhist: [] }), JSON.stringify({ app: 'slither-wraith', panel: 'x' })]) {
    assert.equal(parseBackup(bad), null, 'refused: ' + bad);
  }
  const dirty = {
    app: 'slither-wraith',
    version: '6.0.0',
    config: { theme: 'neon', caution: 99, boostDuty: 9, goalRuns: 0, human: { turnRate: 999 } },
    runs: [
      { len: '1500', peak: 'x', ms: -5, cause: 'lava', at: 1e20 },
      { len: 'oops' },
      { len: 400, cause: 'wall', at: -10 },
    ],
    life: { runs: -3, best: '900', ms: 'x', kills: 2, causes: { wall: 1, enemy: 'x' } },
    daily: { days: { '2026-12-22': { runs: 2, best: 900, ms: 1000, last: 900 }, 'bad-key': { runs: 9 }, '2026-12-21': 'x' } },
    goalhist: { count: '4', lastAt: -1, lastMode: 'weird', lastTarget: 'x' },
    panel: { left: 'x', top: 5 },
  };
  const b = parseBackup(JSON.stringify(dirty));
  assert.ok(b, 'a dirty backup still parses');
  assert.deepEqual(Array.from(b.sections), ['config', 'runs', 'life', 'daily', 'goalhist']);
  assert.equal(b.config.theme, 'carbon', 'unknown theme falls back');
  assert.equal(b.config.caution, 2, 'caution is clamped');
  assert.equal(b.config.boostDuty, 1, 'boost duty is clamped');
  assert.equal(b.config.goalRuns, 1, 'goal runs is clamped');
  assert.equal(b.config.human.turnRate, 14, 'human turn rate is clamped');
  assert.equal(b.runs.length, 2, 'a run without a length is dropped');
  assert.equal(b.runs[0].len, 1500);
  assert.equal(b.runs[0].cause, 'enemy', 'unknown cause falls back');
  assert.ok(b.runs[0].at <= Date.now() + 86400000 + 1000, 'a huge timestamp is clamped');
  assert.equal(b.runs[1].cause, 'wall');
  assert.equal(b.runs[1].at, 0, 'a negative timestamp is clamped to zero');
  assert.equal(b.life.runs, 0);
  assert.equal(b.life.best, 900);
  assert.equal(b.life.ms, 0);
  assert.equal(b.life.kills, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(b.life.causes)), { wall: 1, enemy: 0, menu: 0 });
  assert.deepEqual(Object.keys(b.daily.days), ['2026-12-22'], 'junk day keys are dropped');
  assert.equal(b.daily.days['2026-12-22'].last, 900);
  assert.equal(b.goalhist.count, 4);
  assert.equal(b.goalhist.lastAt, 0);
  assert.equal(b.goalhist.lastMode, '', 'unknown goal mode reads empty');
  assert.equal(b.panel, undefined, 'a bad panel position is skipped');
});

test('restoreBackup replaces the saved data and a bad file changes nothing', () => {
  const app = boot({
    'sl.ui': JSON.stringify({ theme: 'moss', caution: 1.2 }),
    'sl.runs': JSON.stringify(RUNS),
    'sl.life': JSON.stringify(LIFE),
    'sl.daily': JSON.stringify(DAILY),
    'sl.goalhist': JSON.stringify(GOALHIST),
    'sl.panel': JSON.stringify({ left: 40, top: 60 }),
  });
  const { S, CFG, dbg } = app.hook;
  const store = app.store;
  const backup = dbg.backupJson();

  // Wipe the saved data, then restore the file.
  store.delete('sl.runs');
  store.delete('sl.life');
  store.delete('sl.daily');
  store.delete('sl.goalhist');
  store.delete('sl.panel');
  CFG.theme = 'carbon';
  S.runsLog = [];
  S.life = { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } };
  S.daily = { days: {} };
  const res = dbg.restoreBackup(backup);
  assert.equal(res.ok, true);
  assert.deepEqual(Array.from(res.sections), ['config', 'runs', 'life', 'daily', 'goalhist', 'panel']);
  assert.equal(CFG.theme, 'moss');
  assert.equal(CFG.caution, 1.2);
  assert.equal(S.runsLog.length, 2);
  assert.equal(S.runsLog[0].len, 1200);
  assert.equal(S.life.best, 1200);
  assert.equal(S.daily.days['2026-12-22'].runs, 2);
  assert.equal(JSON.parse(store.get('sl.runs'))[0].len, 1200);
  assert.equal(JSON.parse(store.get('sl.life')).best, 1200);
  assert.equal(JSON.parse(store.get('sl.daily')).days['2026-12-22'].last, 1200);
  assert.equal(JSON.parse(store.get('sl.goalhist')).count, 3);
  assert.deepEqual(JSON.parse(store.get('sl.panel')), { left: 40, top: 60 });
  assert.equal(JSON.parse(store.get('sl.ui')).theme, 'moss');
  dbg.paint();
  const life = walk(app.panel, 'sob-life')[0];
  assert.equal(life.children[0].children[1].textContent, '1,200', 'the lifetime card repaints from the restored data');

  const before = JSON.stringify({ runs: store.get('sl.runs'), life: store.get('sl.life'), ui: store.get('sl.ui') });
  const bad = dbg.restoreBackup('{oops');
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'bad backup');
  assert.equal(JSON.stringify({ runs: store.get('sl.runs'), life: store.get('sl.life'), ui: store.get('sl.ui') }), before, 'a bad file changes nothing');
});

test('an old partial backup and a stats export restore only what they carry', () => {
  const app = boot({
    'sl.ui': JSON.stringify({ theme: 'tide' }),
    'sl.runs': JSON.stringify(RUNS),
    'sl.life': JSON.stringify(LIFE),
    'sl.daily': JSON.stringify(DAILY),
  });
  const { S, CFG, dbg } = app.hook;
  const store = app.store;
  const old = JSON.stringify({ app: 'slither-wraith', version: '6.0.0', life: { runs: 5, best: 900, ms: 1000, kills: 2, causes: { wall: 1, enemy: 4, menu: 0 } } });
  const res = dbg.restoreBackup(old);
  assert.equal(res.ok, true);
  assert.deepEqual(Array.from(res.sections), ['life']);
  assert.equal(S.life.runs, 5);
  assert.equal(S.life.best, 900);
  assert.equal(CFG.theme, 'tide', 'a partial backup leaves the config alone');
  assert.equal(S.runsLog.length, 2, 'a partial backup leaves the runs alone');
  assert.equal(S.daily.days['2026-12-22'].runs, 2, 'a partial backup leaves the daily totals alone');

  const stats = dbg.statsJson(RUNS, LIFE, DAILY, Date.UTC(2026, 11, 22, 12));
  const res2 = dbg.restoreBackup(stats);
  assert.equal(res2.ok, true);
  assert.deepEqual(Array.from(res2.sections), ['runs', 'life', 'daily']);
  assert.equal(S.life.runs, 2);
  assert.equal(S.life.best, 1200);
  assert.equal(S.runsLog[0].len, 1200);
  assert.equal(S.daily.days['2026-12-22'].runs, 2);
  assert.equal(CFG.theme, 'tide', 'a stats export never touches the config');
  assert.equal(store.has('sl.goalhist'), false, 'a stats export does not invent goal history');
});

test('the backup card saves, asks twice and restores through the panel', () => {
  const app = boot({
    'sl.ui': JSON.stringify({ mode: 'advanced', theme: 'moss' }),
    'sl.life': JSON.stringify(LIFE),
    'sl.runs': JSON.stringify(RUNS),
  });
  const { S, CFG, dbg } = app.hook;
  const body = app.panel.children[1];
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('backup'));
  assert.ok(sec, 'the backup section sits in the config tab');
  assert.equal(sec.getAttribute('data-tab'), 'config');
  const exportBtn = sec.children.find((b) => b.textContent === 'backup all');
  const importBtn = sec.children.find((b) => b.textContent === 'restore all');
  assert.ok(exportBtn && importBtn);
  const io = body.children.find((el) => el.className === 'sob-io' && el.placeholder === 'backup json');
  assert.ok(io, 'the backup box exists');
  assert.equal(io.getAttribute('data-tab'), 'config');
  const saved = body.children.find((el) => el.className === 'sob-saved');

  exportBtn.click();
  assert.equal(saved.textContent, 'backup saved');
  const parsed = JSON.parse(io.value);
  assert.equal(parsed.app, 'slither-wraith');
  assert.equal(parsed.config.theme, 'moss');
  assert.equal(parsed.life.best, 1200);

  // Change the live data, then restore from the box. The first click only arms.
  CFG.theme = 'carbon';
  S.life.best = 50;
  S.runsLog = [];
  importBtn.click();
  assert.equal(importBtn.textContent, 'confirm restore');
  assert.equal(saved.textContent, 'click again to replace data');
  assert.equal(CFG.theme, 'carbon', 'the first click changes nothing');
  assert.equal(S.life.best, 50, 'the first click changes nothing');
  importBtn.click();
  assert.equal(importBtn.textContent, 'restore all');
  assert.equal(saved.textContent, 'backup restored');
  assert.equal(CFG.theme, 'moss');
  assert.equal(S.life.best, 1200);
  assert.equal(S.runsLog.length, 2);

  io.value = '{oops';
  importBtn.click();
  importBtn.click();
  assert.equal(saved.textContent, 'bad backup');
  assert.equal(S.life.best, 1200, 'a bad backup leaves the restored data alone');
});
