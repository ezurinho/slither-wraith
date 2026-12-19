'use strict';

// Round 6.15: insights card (average length, average duration, trend and
// costliest cause focus, plus JSON stats export) and cause filters on the
// saved run history.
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
  const blobs = new Map();
  let blobId = 0;
  let lastAnchor = null;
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
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement(tag) {
      const el = makeElement(tag);
      if (String(tag).toLowerCase() === 'a') lastAnchor = el;
      return el;
    },
    addEventListener() {},
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const accel = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.setAcceleration = (v) => accel.push(v);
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
    store, window, accel, blobs,
    anchor: () => lastAnchor,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}

function section(app, title) {
  return panelBody(app).children.find(
    (el) => el && el.className === 'sob-sec' && el.textContent.replace(/button/g, '').trim() === title
  );
}

const RUNS = [
  { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: 1000 },
  { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: 2000 },
  { len: 1000, peak: 1000, ms: 20000, cause: 'wall', at: 3000 },
  { len: 1000, peak: 1000, ms: 20000, cause: 'enemy', at: 4000 },
];
const LIFE = { runs: 4, best: 2000, ms: 120000, kills: 0, causes: { wall: 3, enemy: 1, menu: 0 } };
const DAILY = { days: { '2026-12-16': { runs: 4, best: 2000, ms: 120000 } } };

test('6.15 source contract: insights card, JSON export and cause filters exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /const FOCUS_TIPS = \{/);
  assert.match(source, /function insightsOf\(list, life\) \{/);
  assert.match(source, /function statsJson\(list, life, daily, when\) \{/);
  assert.match(source, /const insSec = node\("div", "sob-sec", "insights"\);/);
  assert.match(source, /const insJson = node\("button", "sob-mini", "export json"\);/);
  assert.match(source, /slither-stats-.*\.json/);
  assert.match(source, /const histFilterDefs = \["all", "wall", "enemy", "menu"\];/);
  assert.match(source, /b\.setAttribute\("aria-pressed", name === "all" \? "true" : "false"\);/);
  assert.match(source, /b\.setAttribute\("data-filter", name\);/);
  assert.match(source, /S\.runsLog\.filter\(function \(r\) \{ return histFilter === "all" \|\| r\.cause === histFilter; \}\);/);
  assert.match(source, /paintInsights\(\);/);
  assert.match(source, /insightsOf: insightsOf, statsJson: statsJson/);
});

test('insightsOf computes averages, trend and the costliest cause with guards', () => {
  const app = boot();
  const { insightsOf } = app.hook.dbg;
  assert.deepEqual(JSON.parse(JSON.stringify(insightsOf([], null))), {
    count: 0, avgLen: 0, avgMs: 0, trend: null, focus: null, tip: '',
  });
  const x = insightsOf(RUNS, LIFE);
  assert.equal(x.count, 4);
  assert.equal(x.avgLen, 1500);
  assert.equal(x.avgMs, 30000);
  assert.equal(x.trend, 100, 'newest half at 2000 against older half at 1000 is +100%');
  assert.equal(x.focus, 'wall');
  assert.equal(x.tip, 'raise clearance');
  // Three runs are not enough for a trend, and the list itself tallies causes
  // when no lifetime object is passed.
  const three = insightsOf(RUNS.slice(0, 3), null);
  assert.equal(three.trend, null);
  assert.equal(three.focus, 'wall');
  const falling = insightsOf([
    { len: 1000, ms: 1000, cause: 'enemy' },
    { len: 1000, ms: 1000, cause: 'enemy' },
    { len: 2000, ms: 1000, cause: 'enemy' },
    { len: 2000, ms: 1000, cause: 'enemy' },
  ], { runs: 4, best: 2000, ms: 4000, causes: { wall: 0, enemy: 4, menu: 0 } });
  assert.equal(falling.trend, -50);
  assert.equal(falling.focus, 'enemy');
  assert.equal(falling.tip, 'keep the boost gap');
  const flat = insightsOf([
    { len: 1000, ms: 1000, cause: 'menu' },
    { len: 1000, ms: 1000, cause: 'menu' },
    { len: 1000, ms: 1000, cause: 'menu' },
    { len: 1000, ms: 1000, cause: 'menu' },
  ], { runs: 4, best: 1000, ms: 4000, causes: { wall: 0, enemy: 0, menu: 4 } });
  assert.equal(flat.trend, 0);
  assert.equal(flat.focus, 'menu');
  assert.equal(flat.tip, 'turn on auto join');
});

test('statsJson exports the saved shapes with version and ISO time', () => {
  const app = boot();
  const { statsJson } = app.hook.dbg;
  const text = statsJson(RUNS, LIFE, DAILY, Date.UTC(2026, 11, 16, 12, 0, 0));
  assert.ok(text.endsWith('\n'));
  const o = JSON.parse(text);
  assert.equal(o.version, '6.32.0');
  assert.equal(o.exportedAt, '2026-12-16T12:00:00.000Z');
  assert.deepEqual(o.lifetime, LIFE);
  assert.deepEqual(o.daily, DAILY.days);
  assert.equal(o.runs.length, 4);
  assert.equal(o.runs[0].cause, 'wall');
  const empty = JSON.parse(statsJson(null, null, null, 0));
  assert.deepEqual(empty.lifetime, { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } });
  assert.deepEqual(empty.daily, {});
  assert.deepEqual(empty.runs, []);
});

test('insights card paints real averages, trend, focus and exports JSON', async () => {
  const app = boot({
    'sl.runs': JSON.stringify(RUNS),
    'sl.life': JSON.stringify(LIFE),
    'sl.daily': JSON.stringify(DAILY),
  });
  app.paint();
  const body = panelBody(app);
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('insights'));
  assert.ok(sec, 'the insights section exists');
  const box = body.children.find((el) => el.className === 'sob-insight');
  assert.ok(box, 'the insights grid exists');
  const cells = box.children.map((c) => [c.children[0].textContent, c.children[1].textContent]);
  assert.deepEqual(cells, [['avg length', '1,500'], ['avg time', '0:30'], ['trend', '+100%']]);
  assert.equal(box.children[2].children[1].className, 'up');
  assert.equal(box.getAttribute('data-runs'), '4');
  assert.equal(box.getAttribute('data-trend'), '100');
  const focus = body.children.find((el) => el.className.startsWith('sob-focus'));
  assert.ok(focus, 'the focus line exists');
  assert.equal(focus.textContent, 'focus wall \u00b7 raise clearance');
  assert.equal(focus.className, 'sob-focus wall');
  assert.equal(focus.getAttribute('data-focus'), 'wall');

  const btn = [...sec.children].find((c) => c.textContent === 'export json');
  assert.ok(btn, 'export json sits in the insights header');
  btn.click();
  const now = new Date();
  const localDay = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  assert.equal(app.anchor().download, 'slither-stats-' + localDay + '.json');
  const blob = [...app.blobs.values()][app.blobs.size - 1];
  assert.equal(blob.type, 'application/json');
  const out = JSON.parse(blob.parts[0]);
  assert.equal(out.version, '6.32.0');
  assert.equal(out.lifetime.runs, 4);
  assert.equal(out.runs.length, 4);
  assert.ok(out.daily && typeof out.daily === 'object');
  assert.equal(body.children.find((el) => el.className === 'sob-saved').textContent, 'exported');
});

test('history cause filters show matching rows, empty states and reset on clear', () => {
  const app = boot({
    'sl.runs': JSON.stringify(RUNS),
    'sl.life': JSON.stringify(LIFE),
  });
  app.paint();
  const body = panelBody(app);
  const filters = body.children.find((el) => el.className === 'sob-filters');
  const hist = body.children.find((el) => el.className === 'sob-hist');
  assert.ok(filters && filters.children.length === 4, 'four cause filters exist');
  assert.deepEqual(filters.children.map((b) => b.textContent), ['all', 'wall', 'enemy', 'menu']);
  assert.equal(filters.children[0].getAttribute('aria-pressed'), 'true');
  assert.equal(hist.children.length, 4, 'all four saved runs are drawn');
  filters.children[1].click();
  assert.equal(hist.children.length, 3, 'wall filter keeps three rows');
  assert.ok(hist.children.every((r) => r.children[1].textContent === 'wall'));
  assert.equal(filters.children[1].getAttribute('aria-pressed'), 'true');
  assert.equal(filters.children[0].getAttribute('aria-pressed'), 'false');
  assert.match(filters.children[1].className, /\bon\b/);
  filters.children[2].click();
  assert.equal(hist.children.length, 1);
  assert.equal(hist.children[0].children[0].textContent, '1,000');
  assert.equal(hist.children[0].children[1].textContent, 'enemy');
  filters.children[3].click();
  assert.equal(hist.children.length, 1);
  assert.equal(hist.children[0].textContent, 'no menu runs yet');
  filters.children[0].click();
  assert.equal(hist.children.length, 4);
  filters.children[1].click();
  const clear = body.children.find((el) => el.className.startsWith('sob-sec') && el.textContent.includes('run history'))
    .children.find((c) => c.textContent === 'clear history');
  clear.click();
  assert.equal(hist.children.length, 1);
  assert.equal(hist.children[0].textContent, 'no runs yet');
  assert.equal(filters.children[0].getAttribute('aria-pressed'), 'true', 'clear history resets the filter to all');
  const box = body.children.find((el) => el.className === 'sob-insight');
  assert.deepEqual(box.children.map((c) => c.children[1].textContent), ['\u2014', '\u2014', '\u2014']);
});
