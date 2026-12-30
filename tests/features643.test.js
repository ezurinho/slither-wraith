'use strict';

// Round 6.43: audit fixes for the stats the panel shows.
// - recordDaily writes `last` and readDaily keeps it, so lastDays, the
//   fourteen-day strip and lastDaysLine see the latest run of each day.
// - paintRecords maps recordsOf's oldest-first index to the newest-first run
//   log and numbers the bars oldest to newest.
// - runsCsv, statsJson, statsLine, readRuns and dayStamp survive corrupt
//   timestamps (huge, infinite, negative) without throwing.
// - weekRecap drops the dead avgLen field; paint survives boostDuty 0.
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

test('the userscript carries ' + VERSION + ' and wires the audit fixes', () => {
  assert.equal(VERSION, '6.78.0');
  assert.ok(source.includes('// @version      6.78.0'));
  assert.ok(source.includes('const VERSION = "6.78.0";'));
  assert.ok(meta.includes('// @version      6.78.0'));
  // recordDaily writes last and readDaily keeps it.
  assert.ok(source.includes('r.last = lastLen;'));
  assert.ok(source.includes('if (r.last != null && Number.isFinite(Number(r.last))) {'));
  // records highlight maps oldest-first indexes to the newest-first log.
  assert.ok(source.includes('const recIdx = runs.length - 1 - i;'));
  assert.ok(source.includes('col.title = "run " + (runs.length - i) + " \\u00b7 " + commas(len) + (recKills > 0 ? " \\u00b7 " + recKills + " kills" : "") + (isRec ? " \\u00b7 record" : "");'));
  // corrupt timestamps are clamped or skipped, never thrown.
  assert.ok(source.includes('const iso = safeIso(r.at);'));
  assert.ok(source.includes('exportedAt: new Date(safeWhenMs(when)).toISOString(),'));
  assert.ok(source.includes('at: Math.min(maxAt, Math.max(0, Math.round(Number(r.at) || 0))),'));
  assert.ok(!source.includes('avgLen: runs ? 0 : 0'));
  assert.ok(source.includes('const boostCap = CFG.boostWindowMs * CFG.boostDuty;'));
});

test('recordDaily stores last and readDaily keeps it through lastDays', () => {
  const app = boot();
  const { dbg } = app.hook;
  const t = Date.UTC(2026, 11, 20, 12, 0, 0);
  const key = dbg.dayStamp(t);
  dbg.recordDaily(1234, 110000, 'enemy', t);
  dbg.recordDaily(500, 50000, 'wall', t);
  const stored = JSON.parse(app.store.get('sl.daily'));
  assert.deepEqual(stored.days[key], { runs: 2, best: 1234, ms: 160000, last: 500 });

  const daily = dbg.readDaily();
  assert.equal(daily.days[key].last, 500, 'readDaily keeps the last run');
  const rows = dbg.lastDays(daily, key, 14);
  const today = rows[rows.length - 1];
  assert.equal(today.runs, 2);
  assert.equal(today.best, 1234);
  assert.equal(today.last, 500);
  assert.equal(dbg.lastDaysLine(rows), 'last 14 days ' + DOT + ' 1/14 played ' + DOT + ' best 1,234 (12-20) ' + DOT + ' avg last 500');
});

test('legacy daily days without last stay null instead of reading as zero', () => {
  const app = boot({ 'sl.daily': JSON.stringify({ days: { '2026-12-19': { runs: 2, best: 800, ms: 1000 } } }) });
  const { dbg } = app.hook;
  const daily = dbg.readDaily();
  assert.equal('last' in daily.days['2026-12-19'], false, 'readDaily does not invent last for old days');
  const rows = dbg.lastDays(daily, '2026-12-19', 14);
  const row = rows[rows.length - 1];
  assert.equal(row.runs, 2);
  assert.equal(row.last, null);
  assert.equal(dbg.lastDaysLine(rows), 'last 14 days ' + DOT + ' 1/14 played ' + DOT + ' best 800 (12-19) ' + DOT + ' avg last \u2014');
});

test('finishRun records the last run of the day and paintLast14 marks win or loss', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  S.daily = { days: {} };
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 2000;
  dbg.finishRun(61000, 'enemy');
  const todayKey = dbg.dayStamp(Date.now());
  assert.equal(JSON.parse(app.store.get('sl.daily')).days[todayKey].last, 2000);

  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 1500;
  dbg.finishRun(30000, 'wall');
  const day = JSON.parse(app.store.get('sl.daily')).days[todayKey];
  assert.equal(day.best, 2000);
  assert.equal(day.last, 1500, 'last is the newest run, best stays the day high');

  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yKey = dbg.dayStamp(y.getTime());
  S.daily = {
    days: {
      [todayKey]: { runs: 2, best: 2000, ms: 91000, last: 2000 },
      [yKey]: { runs: 1, best: 800, ms: 1000, last: 400 },
    },
  };
  const strip = walk(app.panel, 'sob-lastbars')[0];
  assert.ok(strip, 'the fourteen day strip exists');
  strip.children = [];
  app.paint();
  const cells = strip.children;
  const todayCell = cells.find((c) => c.getAttribute('data-key') === todayKey);
  const yCell = cells.find((c) => c.getAttribute('data-key') === yKey);
  assert.match(todayCell.className, /\bwin\b/, 'last equal to best is a win');
  assert.match(yCell.className, /\bloss\b/, 'last below best is a loss');
  assert.match(todayCell.title, /last 2,000/);
  assert.match(yCell.title, /last 400/);
  assert.match(walk(app.panel, 'sob-last14-line')[0].textContent, /avg last 1,200/);
});

test('paintRecords highlights the real record run and numbers bars oldest first', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  // newest first: 100, 50, 200, 150 -> oldest first: 150, 200, 50, 100.
  // The only record is 200 (oldest-first index 1, newest-first index 2).
  S.runsLog = [
    { len: 100, peak: 100, ms: 1000, cause: 'enemy', at: 4000 },
    { len: 50, peak: 50, ms: 1000, cause: 'enemy', at: 3000 },
    { len: 200, peak: 200, ms: 1000, cause: 'enemy', at: 2000 },
    { len: 150, peak: 150, ms: 1000, cause: 'enemy', at: 1000 },
  ];
  const rec = dbg.recordsOf(S.runsLog);
  assert.equal(rec.count, 1);
  assert.equal(rec.runs[0].len, 200);
  assert.equal(rec.runs[0].index, 1, 'recordsOf indexes oldest first');
  const bars = walk(app.panel, 'sob-recbars')[0];
  assert.ok(bars, 'the record bars exist');
  bars.children = [];
  app.paint();
  assert.equal(bars.children.length, 4);
  assert.deepEqual(bars.children.map((c) => c.title), [
    'run 1 ' + DOT + ' 150',
    'run 2 ' + DOT + ' 200 ' + DOT + ' record',
    'run 3 ' + DOT + ' 50',
    'run 4 ' + DOT + ' 100',
  ]);
  assert.deepEqual(bars.children.map((c) => /\brec\b/.test(c.className)), [false, true, false, false]);
});

test('paintRecords paints the newest ten runs when the log is longer', () => {
  const app = boot();
  const { S } = app.hook;
  S.runsLog = [];
  for (let len = 12; len >= 1; len -= 1) S.runsLog.push({ len: len, peak: len, ms: 1000, cause: 'enemy', at: len * 1000 });
  const bars = walk(app.panel, 'sob-recbars')[0];
  bars.children = [];
  app.paint();
  assert.equal(bars.children.length, 10);
  assert.equal(bars.children[0].title, 'run 3 ' + DOT + ' 3 ' + DOT + ' record');
  assert.equal(bars.children[9].title, 'run 12 ' + DOT + ' 12 ' + DOT + ' record');
});

test('runsCsv and statsJson survive corrupt timestamps', () => {
  const app = boot();
  const { dbg } = app.hook;
  const header = 'cause,at,len,peak,ms\n';
  for (const at of [1e20, Infinity, -Infinity, -5, 8640000000000001, 'nope', NaN]) {
    assert.equal(dbg.runsCsv([{ len: 10, ms: 5, cause: 'enemy', at: at }]), header + 'enemy,,10,10,5\n', 'bad at ' + String(at) + ' is empty');
  }
  const valid = dbg.runsCsv([{ len: 10, ms: 5, cause: 'enemy', at: Date.UTC(2026, 11, 16, 12, 0, 0) }]);
  assert.equal(valid, header + 'enemy,2026-12-16T12:00:00.000Z,10,10,5\n');

  for (const when of [1e20, Infinity, -1e20]) {
    const o = JSON.parse(dbg.statsJson([], null, null, when));
    assert.ok(Number.isFinite(Date.parse(o.exportedAt)), 'exportedAt is a real ISO time');
    assert.ok(Math.abs(Date.parse(o.exportedAt) - Date.now()) < 60000, 'bad when falls back to now');
    const line = dbg.statsLine([], null, null, when);
    assert.match(line, /^slither 6.78.0 /);
    assert.ok(!line.includes('NaN'), 'statsLine never prints a NaN date');
  }
});

test('readRuns clamps corrupt at values and dayStamp falls back to today', () => {
  const app = boot({
    'sl.runs': JSON.stringify([
      { len: 10, peak: 10, ms: 5, cause: 'enemy', at: 1e20 },
      { len: 20, peak: 20, ms: 5, cause: 'enemy', at: -5 },
      { len: 30, peak: 30, ms: 5, cause: 'enemy', at: 'nope' },
      { len: 40, peak: 40, ms: 5, cause: 'enemy', at: Infinity },
    ]),
  });
  const { S, dbg } = app.hook;
  const maxAt = Date.now() + 86400000;
  assert.ok(S.runsLog[0].at > 0 && S.runsLog[0].at <= maxAt, 'huge at clamps to one day ahead');
  assert.equal(S.runsLog[1].at, 0, 'negative at clamps to zero');
  assert.equal(S.runsLog[2].at, 0, 'junk at reads as zero');
  assert.ok(S.runsLog[3].at <= maxAt, 'infinite at clamps to one day ahead');
  assert.doesNotThrow(() => dbg.runsCsv(S.runsLog));
  const today = dbg.dayStamp(Date.now());
  assert.equal(dbg.dayStamp(1e20), today);
  assert.equal(dbg.dayStamp(Infinity), today);
  assert.equal(dbg.dayStamp(NaN), today);
});

test('weekRecap drops the dead avgLen field and paint survives boostDuty 0', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const recap = dbg.weekRecap({ days: {} }, '2026-12-17');
  assert.equal('avgLen' in recap, false, 'weekRecap no longer returns the dead avgLen field');
  assert.equal(recap.avgRuns, 0);

  CFG.boostDuty = 0;
  app.paint();
  const line = walk(app.hud, 'sob-hline').find((el) => el.children[0] && el.children[0].textContent === 'boost');
  assert.ok(line, 'the boost gauge line exists');
  assert.equal(line.children[1].textContent, '\u25B1'.repeat(5), 'zero duty shows an empty gauge, not NaN');
});
