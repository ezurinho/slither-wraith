'use strict';

// Round 6.24: this week against last week chip. weekDelta(daily, todayKey)
// compares the saved daily totals of the last seven local days with the seven
// before them; the weekly recap card paints a chip with the run delta, the
// percentage and an arrow, and shows an honest empty state without an earlier
// week.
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
    _calls: null,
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
        set fillStyle(v) {},
        set strokeStyle(v) {},
        set lineWidth(v) {},
        set globalAlpha(v) {},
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
  const copied = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const navigator = { clipboard: { writeText: (text) => { copied.push(text); return Promise.resolve(); } } };
  const sandbox = {
    window, document, localStorage, navigator,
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
    store, window, copied,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function walk(rootEl, cls, out) {
  out = out || [];
  (rootEl.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}

test('6.24 source contract: week delta helpers, chip and animation exist', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function weekDelta\(daily, todayKey\) \{/);
  assert.match(source, /function weekDeltaLine\(delta\) \{/);
  assert.match(source, /function weekDeltaClass\(delta\) \{/);
  assert.match(source, /const weekDeltaChip = node\("span", "sob-week-delta flat"\);/);
  assert.match(source, /body\.appendChild\(weekDeltaChip\);/);
  assert.match(source, /\.sob-week-delta\{/);
  assert.match(source, /@keyframes sob-delta-in\{from\{opacity:0;transform:translateY\(3px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /\.sob-week-delta\.pop\{animation:sob-delta-in 180ms ease-out\}/);
});

test('weekDelta compares this week with the seven days before, honestly', () => {
  const app = boot();
  const { dbg } = app.hook;

  // No history at all: nothing invented.
  const empty = dbg.weekDelta(null, '2026-12-17');
  assert.equal(empty.hasBefore, false);
  assert.equal(empty.hasNow, false);
  assert.equal(empty.diffRuns, 0);
  assert.equal(dbg.weekDeltaLine(empty), 'vs last week \u2014 no earlier week yet');
  assert.equal(dbg.weekDeltaClass(empty), 'flat');

  // This week 6 runs, last week 4 runs: +2 (+50%).
  const daily = {
    days: {
      '2026-12-17': { runs: 3, best: 800, ms: 120000 },
      '2026-12-16': { runs: 2, best: 400, ms: 60000 },
      '2026-12-15': { runs: 1, best: 500, ms: 30000 },
      '2026-12-10': { runs: 2, best: 900, ms: 50000 },
      '2026-12-09': { runs: 2, best: 700, ms: 40000 },
      '2026-12-05': { runs: 9, best: 9999, ms: 1 },
    },
  };
  const up = dbg.weekDelta(daily, '2026-12-17');
  assert.equal(up.now.runs, 6, 'the current seven days add up only today, yesterday and the day before');
  assert.equal(up.before.runs, 13, 'the seven days before add 2 + 2 + the 9-run day');
  assert.equal(up.diffRuns, -7);
  assert.equal(up.pct, -54);
  assert.equal(dbg.weekDeltaClass(up), 'down');
  assert.equal(dbg.weekDeltaLine(up), 'vs last week · runs -7 (-54%) · time +2m · best 9,999 → 800');

  // Fewer runs this week than last week reads as a drop.
  const down = dbg.weekDelta({ days: { '2026-12-17': { runs: 1 }, '2026-12-09': { runs: 5 } } }, '2026-12-17');
  assert.equal(down.diffRuns, -4);
  assert.equal(down.pct, -80);
  assert.equal(dbg.weekDeltaClass(down), 'down');
  assert.equal(dbg.weekDeltaLine(down), 'vs last week · runs -4 (-80%) · time 0s · best 0');

  // Equal runs on both halves: flat with 0%.
  const flat = dbg.weekDelta({ days: { '2026-12-12': { runs: 2 }, '2026-12-05': { runs: 2 } } }, '2026-12-17');
  assert.equal(flat.now.runs, 2);
  assert.equal(flat.before.runs, 2);
  assert.equal(flat.diffRuns, 0);
  assert.equal(flat.pct, 0);
  assert.equal(dbg.weekDeltaClass(flat), 'flat');

  // Junk day records do not throw.
  const junk = dbg.weekDelta({ days: { '2026-12-17': { runs: 'x', ms: null, best: 'y' }, '2026-12-16': 'bad' } }, '2026-12-17');
  assert.equal(junk.now.runs, 0);
  assert.equal(junk.hasBefore, false);
});

test('the weekly recap chip paints the delta, its arrow and the empty state', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const chip = walk(body, 'sob-week-delta')[0];
  assert.ok(chip, 'the week delta chip is mounted in the panel');
  dbg.paintWeek();
  assert.ok(chip.className.startsWith('sob-week-delta flat'), chip.className);
  assert.equal(walk(chip, 'sob-delta-arrow')[0].textContent, '\u2192');

  const today = new Date();
  const stamp = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  const back = (n) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, 12, 0, 0); return stamp(d); };
  S.daily = { days: {} };
  S.daily.days[back(0)] = { runs: 3, best: 500, ms: 60000 };
  S.daily.days[back(8)] = { runs: 1, best: 300, ms: 30000 };
  dbg.paintWeek();
  assert.ok(chip.className.startsWith('sob-week-delta up'), chip.className);
  assert.match(chip.className, / pop$/, 'a changed value animates in');
  assert.equal(chip.getAttribute('data-class'), 'up');
  assert.equal(chip.getAttribute('data-diff'), '2');
  assert.equal(chip.getAttribute('data-now'), '3');
  assert.equal(chip.getAttribute('data-before'), '1');
  assert.equal(walk(chip, 'sob-delta-arrow')[0].textContent, '\u2191');
  assert.match(walk(chip, 'sob-delta-text')[0].textContent, /^vs last week \u00b7 runs \+2 \(\+200%\)/);
});
