'use strict';

// Real-storage integration checks: boot the built userscript in a stub DOM
// and drive the real functions through localStorage. No synthetic daily or
// run fixtures: finishRun writes the store, readDaily and readRuns read it
// back, and the panel paints the same numbers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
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
    replaceChildren() {
      this.children = [];
    },
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener() {},
    setAttribute(key, value) {
      this.attributes[key] = String(value);
    },
    getAttribute(key) {
      return this.attributes[key];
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

function boot(initialStore) {
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener() {},
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const sandbox = {
    window, document, localStorage,
    Blob: class {},
    URL: { createObjectURL() { return 'blob:test'; }, revokeObjectURL() {} },
    performance: { now: () => Date.now() },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:' },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return {
    store,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function walk(el, cls, out) {
  out = out || [];
  if (!el || !el.children) return out;
  for (const c of el.children) {
    if (String(c.className).includes(cls)) out.push(c);
    walk(c, cls, out);
  }
  return out;
}

test('a finished run goes from finishRun to storage, daily rows, exports and the panel', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  S.runOpen = true;
  S.runStartAt = Date.now() - 60000;
  S.peak = 1200;
  S.kills = 1;
  assert.equal(dbg.finishRun(Date.now(), 'enemy'), true);

  const runs = JSON.parse(app.store.get('sl.runs'));
  assert.equal(runs.length, 1);
  assert.equal(runs[0].len, 1200);
  assert.equal(runs[0].cause, 'enemy');
  assert.ok(runs[0].ms >= 59000 && runs[0].ms <= 61000, 'the run time comes from runStartAt');

  const todayKey = dbg.dayStamp(Date.now());
  const storedDaily = JSON.parse(app.store.get('sl.daily'));
  assert.equal(storedDaily.days[todayKey].runs, 1);
  assert.equal(storedDaily.days[todayKey].best, 1200);
  assert.equal(storedDaily.days[todayKey].last, 1200);

  const life = JSON.parse(app.store.get('sl.life'));
  assert.equal(life.runs, 1);
  assert.equal(life.best, 1200);
  assert.equal(life.causes.enemy, 1);

  const daily = dbg.readDaily();
  const rows = dbg.lastDays(daily, todayKey, 14);
  const today = rows[rows.length - 1];
  assert.equal(today.runs, 1);
  assert.equal(today.best, 1200);
  assert.equal(today.last, 1200);
  assert.match(dbg.lastDaysLine(rows), /1\/14 played .* best 1,200 .* avg last 1,200/);

  const recap = dbg.weekRecap(daily, todayKey);
  assert.equal(recap.played, 1);
  assert.equal(recap.runs, 1);
  assert.equal(recap.bestLen, 1200);
  assert.equal(recap.streak, 1);

  const insights = dbg.insightsOf(S.runsLog, S.life);
  assert.equal(insights.count, 1);
  assert.equal(insights.avgLen, 1200);
  assert.equal(insights.focus, 'enemy');

  const csv = dbg.runsCsv(S.runsLog);
  assert.match(csv, /^cause,at,len,peak,ms\nenemy,\d{4}-\d{2}-\d{2}T[^,]+,1200,1200,\d+\n$/);

  const stats = JSON.parse(dbg.statsJson(S.runsLog, S.life, daily));
  assert.equal(stats.version, VERSION);
  assert.equal(stats.lifetime.runs, 1);
  assert.equal(stats.lifetime.best, 1200);
  assert.equal(stats.runs.length, 1);
  assert.equal(stats.daily[todayKey].last, 1200);

  const line = dbg.statsLine(S.runsLog, S.life, daily);
  assert.match(line, new RegExp('^slither ' + VERSION.replace(/\./g, '\\.') + ' '));
  assert.match(line, /lifetime 1 runs .* best 1,200 .* focus enemy \(keep the boost gap\)/);

  app.paint();
  const strip = walk(app.panel, 'sob-lastbars')[0];
  const cell = strip.children.find((c) => c.getAttribute('data-key') === todayKey);
  assert.ok(cell, 'today cell exists');
  assert.match(cell.className, /\bwin\b/);
  assert.match(walk(app.panel, 'sob-last14-line')[0].textContent, /avg last 1,200/);
  const bars = walk(app.panel, 'sob-recbars')[0];
  assert.equal(bars.children.length, 1);
  assert.match(bars.children[0].title, /1,200/);
});

test('three runs on the same day keep the best, the newest last and the real record', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  for (const [peak, cause] of [[600, 'wall'], [1200, 'enemy'], [800, 'wall']]) {
    S.runOpen = true;
    S.runStartAt = Date.now() - 30000;
    S.peak = peak;
    dbg.finishRun(Date.now(), cause);
  }

  const todayKey = dbg.dayStamp(Date.now());
  const day = JSON.parse(app.store.get('sl.daily')).days[todayKey];
  assert.equal(day.runs, 3);
  assert.equal(day.best, 1200);
  assert.equal(day.last, 800);

  const rows = dbg.lastDays(dbg.readDaily(), todayKey, 14);
  assert.equal(rows[rows.length - 1].last, 800);
  assert.match(dbg.lastDaysLine(rows), /avg last 800/);

  const rec = dbg.recordsOf(S.runsLog);
  assert.equal(rec.count, 1);
  assert.equal(rec.runs[0].len, 1200);
  assert.equal(rec.runs[0].index, 1, 'oldest first: 600, 1200, 800');

  app.paint();
  const cell = walk(app.panel, 'sob-lastbars')[0].children.find((c) => c.getAttribute('data-key') === todayKey);
  assert.match(cell.className, /\bloss\b/);
  const bars = walk(app.panel, 'sob-recbars')[0];
  assert.deepEqual(bars.children.map((c) => c.title), [
    'run 1 ' + DOT + ' 600',
    'run 2 ' + DOT + ' 1,200 ' + DOT + ' record',
    'run 3 ' + DOT + ' 800',
  ]);
});

test('corrupt stored runs and daily rows never break boot, exports or paint', () => {
  const app = boot({
    'sl.runs': JSON.stringify([
      { len: 10, peak: 10, ms: 5, cause: 'enemy', at: 1e20 },
      { len: 20, peak: 20, ms: 5, cause: 'wall', at: -5 },
      { len: 30, peak: 30, ms: 5, cause: 'menu', at: 'nope' },
      { len: 40, peak: 40, ms: 5, cause: 'enemy', at: Infinity },
    ]),
    'sl.daily': JSON.stringify({
      days: {
        '2026-12-20': { runs: 2, best: 900, ms: 1000, last: 400 },
        'bad-key': { runs: 5 },
        '2026-12-19': { runs: 'x', best: null },
      },
    }),
  });
  const { S, dbg } = app.hook;
  const maxAt = Date.now() + 86400000;
  assert.equal(S.runsLog.length, 4);
  assert.ok(S.runsLog[0].at > 0 && S.runsLog[0].at <= maxAt, 'huge at clamps to one day ahead');
  assert.equal(S.runsLog[1].at, 0, 'negative at clamps to zero');
  assert.equal(S.runsLog[2].at, 0, 'junk at reads as zero');
  assert.ok(S.runsLog[3].at <= maxAt, 'infinite at clamps to one day ahead');

  const daily = dbg.readDaily();
  assert.equal(daily.days['2026-12-20'].last, 400);
  assert.equal('bad-key' in daily.days, false, 'junk day keys are dropped');
  assert.equal(daily.days['2026-12-19'].runs, 0);

  assert.doesNotThrow(() => dbg.runsCsv(S.runsLog));
  assert.doesNotThrow(() => dbg.statsJson(S.runsLog, S.life, daily));
  assert.doesNotThrow(() => dbg.statsLine(S.runsLog, S.life, daily));
  assert.doesNotThrow(() => app.paint());
  assert.equal(dbg.lastDays(daily, dbg.dayStamp(Date.now()), 14).length, 14);
});

test('config export and import round-trip through the real functions', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.preset = 'aggro';
  CFG.boostDuty = 0.5;
  CFG.tiltMax = 7;
  CFG.bgPlay = false;
  CFG.theme = 'moss';
  const text = dbg.exportCfg();
  assert.equal(JSON.parse(text).boostDuty, 0.5);

  const other = boot();
  assert.equal(other.hook.dbg.importCfg(text), true);
  assert.equal(other.hook.CFG.preset, 'aggro');
  assert.equal(other.hook.CFG.boostDuty, 0.5);
  assert.equal(other.hook.CFG.tiltMax, 7);
  assert.equal(other.hook.CFG.bgPlay, false);
  assert.equal(other.hook.CFG.theme, 'moss');
  const saved = JSON.parse(other.store.get('sl.ui'));
  assert.equal(saved.boostDuty, 0.5);
  assert.equal(saved.tiltMax, 7);

  const before = JSON.stringify(other.hook.CFG);
  assert.equal(other.hook.dbg.importCfg('not json'), false);
  assert.equal(other.hook.dbg.importCfg('[]'), false);
  assert.equal(JSON.stringify(other.hook.CFG), before);
});
