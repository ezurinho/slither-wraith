'use strict';

// Round 6.13: today goals with seven-day bars, nearest-enemy danger alert
// with closing trend, and the measured health card (fps + ping samples).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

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
  const downloads = [];
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => {
      const el = makeElement(tag);
      if (tag === 'a') {
        const baseClick = el.click;
        el.click = function () {
          const blob = blobs.get(el.href);
          downloads.push({ name: el.download, type: blob && blob.type, text: blob ? blob.parts.join('') : '' });
          baseClick.call(el);
        };
      }
      return el;
    },
    addEventListener() {},
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const blobs = new Map();
  let blobId = 0;
  class Blob {
    constructor(parts, opts) {
      this.parts = parts;
      this.type = opts && opts.type;
    }
  }
  const URL = {
    createObjectURL(blob) {
      blobId += 1;
      const href = 'blob:test-' + blobId;
      blobs.set(href, blob);
      return href;
    },
    revokeObjectURL() {},
  };
  const sandbox = {
    window, document, localStorage, Blob, URL,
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
    store, window, downloads,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}

function sliderByLabel(app, label) {
  return panelBody(app).children.find(
    (el) => el && el.className === 'sob-slider' && el.children[0].children.some((c) => c.textContent === label)
  );
}

function goalsBox(app) {
  return panelBody(app).children.find((el) => el.className === 'sob-goals');
}

function miniButton(app, label) {
  return [...panelBody(app).children, ...panelBody(app).children.flatMap((el) => el.children || [])]
    .find((el) => el && el.className === 'sob-mini' && el.textContent === label);
}

test('6.13 source contract: today goals, danger alert and health card exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /const DAILY_KEY = "sl\.daily";/);
  assert.match(source, /warnAlert: true,/);
  assert.match(source, /warnDist: 300,/);
  assert.match(source, /goalRuns: 10,/);
  assert.match(source, /goalBest: 8000,/);
  assert.match(source, /goalMin: 20,/);
  assert.match(source, /num\("warnDist", 100, 800\);/);
  assert.match(source, /num\("goalRuns", 1, 50\);/);
  assert.match(source, /const rWarn = checkRow\("danger alert"/);
  assert.match(source, /const daySec = node\("div", "sob-sec", "today"\);/);
  assert.match(source, /const healthSec = node\("div", "sob-sec", "health"\);/);
  assert.match(source, /\.sob-alert\.on\{display:flex;animation:sob-in 150ms ease-out\}/);
  assert.match(source, /\.sob-bday em\{/);
  assert.match(source, /prefers-reduced-motion:reduce/);
  assert.match(source, /recordDaily\(len, ms, why, Date\.now\(\)\);/);
  assert.match(source, /const ok = downloadText\("slither-runs-"/);
});

test('daily totals record real finished runs per local day and keep sixty days', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  S.daily = { days: {} };
  S.runOpen = true;
  S.runStartAt = 1000;
  S.peak = 2000;
  app.hook.dbg.finishRun(61000, 'enemy');
  const todayKey = app.hook.dbg.dayStamp(Date.now());
  const stored = JSON.parse(app.store.get('sl.daily'));
  assert.equal(stored.days[todayKey].runs, 1);
  assert.equal(stored.days[todayKey].best, 2000);
  assert.equal(stored.days[todayKey].ms, 60000);

  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 3500;
  app.hook.dbg.finishRun(30000, 'wall');
  const again = JSON.parse(app.store.get('sl.daily'));
  assert.equal(again.days[todayKey].runs, 2);
  assert.equal(again.days[todayKey].best, 3500);
  assert.equal(again.days[todayKey].ms, 90000);

  // Seventy different days collapse to the newest sixty.
  const base = Date.UTC(2026, 10, 1, 12, 0, 0);
  app.hook.dbg.recordDaily(100, 1000, 'enemy', base);
  for (let i = 1; i <= 70; i += 1) app.hook.dbg.recordDaily(100 + i, 1000, 'enemy', base + i * 86400000);
  const kept = JSON.parse(app.store.get('sl.daily')).days;
  assert.equal(Object.keys(kept).length, 60, 'only the last sixty days stay');
  assert.ok(!kept['2026-11-01'], 'the oldest day is dropped');
  assert.ok(!kept['2026-11-11'], 'the day before the sixty-day window is dropped');
  assert.ok(kept['2026-11-12'], 'the first kept day is inside the window');
  assert.ok(kept['2027-01-10'], 'the newest day is kept');

  // Junk survives as an empty store, never a throw.
  const junk = boot({ 'sl.daily': '{oops' });
  assert.equal(JSON.stringify(junk.hook.S.daily), '{"days":{}}');
  assert.equal(junk.hook.CFG.goalRuns, 10);
});

test('today card shows runs, best, minutes and seven day columns', () => {
  const app = boot();
  const { S } = app.hook;
  S.daily = { days: {} };
  app.paint();
  const box = goalsBox(app);
  assert.ok(box, 'the goals box exists');
  assert.equal(box.children.length, 3);
  const values = () => box.children.map((row) => row.children[2].textContent);
  assert.deepEqual(values(), ['0 / 10', '0 / 8,000', '0 / 20m']);
  const bars = panelBody(app).children.find((el) => el.className === 'sob-bars');
  assert.equal(bars.children.length, 7, 'seven day columns');
  const last = bars.children[6];
  assert.match(last.className, /\bon\b/, 'today is the last highlighted column');
  assert.match(last.children[1].textContent, /^[a-z]{3}$/, 'the weekday label is three letters');
  assert.equal(last.children[0].style.height, '0%');

  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 2000;
  app.hook.dbg.finishRun(120000, 'enemy');
  app.paint();
  assert.deepEqual(values(), ['1 / 10', '2,000 / 8,000', '2 / 20m']);
  assert.equal(box.getAttribute('data-runs'), '1');
  assert.equal(box.getAttribute('data-best'), '2000');
  assert.equal(box.getAttribute('data-ms'), '120000');
  assert.equal(box.children[0].className, 'sob-goal', 'one run is below the runs goal');
  assert.equal(box.children[0].children[1].children[0].style.width, '10%');
  assert.equal(last.children[0].style.height, '10%');

  // Reset today clears only the current day and writes the store.
  miniButton(app, 'reset today').click();
  assert.equal(Object.keys(JSON.parse(app.store.get('sl.daily')).days).length, 0);
  assert.deepEqual(values(), ['0 / 10', '0 / 8,000', '0 / 20m']);
});

test('daily goal sliders save, clamp and reset defaults', () => {
  const app = boot();
  const { CFG } = app.hook;
  const runs = sliderByLabel(app, 'daily runs');
  const best = sliderByLabel(app, 'daily best');
  const mins = sliderByLabel(app, 'daily minutes');
  const dist = sliderByLabel(app, 'danger distance');
  assert.ok(runs && best && mins && dist, 'all four sliders exist');
  runs._input.value = '25';
  for (const fn of runs._input.listeners.input || []) fn();
  best._input.value = '12000';
  for (const fn of best._input.listeners.input || []) fn();
  mins._input.value = '45';
  for (const fn of mins._input.listeners.input || []) fn();
  dist._input.value = '420';
  for (const fn of dist._input.listeners.input || []) fn();
  assert.equal(CFG.goalRuns, 25);
  assert.equal(CFG.goalBest, 12000);
  assert.equal(CFG.goalMin, 45);
  assert.equal(CFG.warnDist, 420);
  assert.equal(runs._val.textContent, '25');
  assert.equal(best._val.textContent, '12,000');
  assert.equal(mins._val.textContent, '45m');
  assert.equal(dist._val.textContent, '420 px');
  const stored = JSON.parse(app.store.get('sl.ui'));
  assert.equal(stored.goalRuns, 25);
  assert.equal(stored.goalBest, 12000);
  assert.equal(stored.goalMin, 45);
  assert.equal(stored.warnDist, 420);

  const clamped = boot({ 'sl.ui': JSON.stringify({ goalRuns: 999, goalBest: 10, goalMin: 9999, warnDist: 9999 }) });
  assert.equal(clamped.hook.CFG.goalRuns, 50);
  assert.equal(clamped.hook.CFG.goalBest, 1000);
  assert.equal(clamped.hook.CFG.goalMin, 240);
  assert.equal(clamped.hook.CFG.warnDist, 800);

  const reset = panelBody(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.goalRuns, 10);
  assert.equal(CFG.goalBest, 8000);
  assert.equal(CFG.goalMin, 20);
  assert.equal(CFG.warnDist, 300);
});

test('danger alert shows nearest enemy distance and closing trend, hides when clear or off', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  const alert = app.hud.children.find((el) => el.className.includes('sob-alert'));
  assert.ok(alert, 'the HUD alert node exists');
  S.heads = [{ d: 200, x: 0, y: 0 }];
  S.headsAt = Date.now();
  S.nearRate = 60;
  app.hook.dbg.paint();
  assert.equal(alert.className, 'sob-alert on bad');
  assert.equal(alert.textContent, 'enemy 200 px \u00b7 closing');
  assert.equal(app.hud.getAttribute('data-near'), '200');
  assert.equal(app.hud.getAttribute('data-near-state'), 'closing');
  const diag = panelBody(app).children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'danger 200');
  assert.ok(pill, 'diagnostics carries the danger pill');
  assert.notEqual(pill.style.display, 'none');
  assert.equal(pill.className, 'bad');

  S.nearRate = 0;
  S.heads = [{ d: 250, x: 0, y: 0 }];
  app.hook.dbg.paint();
  assert.equal(alert.textContent, 'enemy 250 px \u00b7 near');
  assert.equal(alert.className, 'sob-alert on warn');

  S.heads = [{ d: 500, x: 0, y: 0 }];
  app.hook.dbg.paint();
  assert.equal(alert.className, 'sob-alert');
  assert.equal(alert.textContent, '');
  assert.equal(app.hud.getAttribute('data-near-state'), 'clear');

  S.heads = [{ d: 120, x: 0, y: 0 }];
  CFG.warnAlert = false;
  app.hook.dbg.paint();
  assert.equal(alert.className, 'sob-alert', 'the row switch hides the alert');

  // Stale samples (dead/menu) never keep the badge on.
  CFG.warnAlert = true;
  S.headsAt = Date.now() - 5000;
  app.hook.dbg.paint();
  assert.equal(alert.className, 'sob-alert');

  // The row itself toggles and saves warnAlert.
  const row = [...panelBody(app).children].find((r) => r.className === 'sob-row' && /danger alert/i.test(r.children[1] ? r.children[1].textContent : ''));
  assert.ok(row, 'danger alert row exists');
  const box = row.children[0];
  box.checked = false;
  for (const fn of box.listeners.change || []) fn();
  assert.equal(app.hook.CFG.warnAlert, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).warnAlert, false);
});

test('health card shows measured fps and ping stats, grade and reset', () => {
  const app = boot();
  const { S } = app.hook;
  S.fpsLog = [60, 58, 50];
  S.pingLog = [10, 14, 18];
  S.pingTries = 3;
  S.pingMiss = 0;
  app.paint();
  const box = panelBody(app).children.find((el) => el.className === 'sob-health');
  const line = panelBody(app).children.find((el) => el.className.startsWith('sob-hstatus'));
  const vals = box.children.map((c) => c.children[1].textContent);
  assert.deepEqual(vals, ['56', '50', '14 ms', '18 ms']);
  assert.equal(box.getAttribute('data-health'), 'good');
  assert.match(line.textContent, /^health good \u00b7 jitter 4 ms \u00b7 ping 3 probes$/);
  assert.equal(line.className, 'sob-hstatus good');

  S.fpsLog = [20, 18];
  S.pingLog = [300];
  S.pingTries = 4;
  S.pingMiss = 1;
  app.paint();
  assert.equal(box.getAttribute('data-health'), 'poor');
  assert.match(line.textContent, /ping 4 probes \u00b7 1 missed/);

  // Empty samples say waiting instead of inventing numbers.
  S.fpsLog = [];
  S.pingLog = [];
  app.paint();
  assert.equal(box.getAttribute('data-health'), 'waiting');
  assert.deepEqual(box.children.map((c) => c.children[1].textContent), ['\u2014', '\u2014', '\u2014', '\u2014']);

  S.fpsLog = [60];
  S.pingLog = [12];
  S.pingTries = 1;
  S.pingMiss = 0;
  app.paint();
  const reset = panelBody(app).children.find((el) => el.className === 'sob-mini' && el.textContent === 'reset health');
  reset.click();
  assert.equal(S.fpsLog.length, 0);
  assert.equal(S.pingLog.length, 0);
  assert.equal(S.pingTries, 0);
  assert.equal(S.pingMiss, 0);
});
