'use strict';

// Round 6.23: weekly recap card. weekRecap(daily, todayKey) turns the saved
// daily totals into played days, runs, best day, current and best streak; the
// card paints the numbers and the one-line recap, and copy recap copies it.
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

test('6.23 source contract: weekly recap helpers, card and dbg exports exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /function weekRecap\(daily, todayKey\) \{/);
  assert.match(source, /function weekRecapLine\(recap\) \{/);
  assert.match(source, /const weekSec = node\("div", "sob-sec", "weekly recap"\);/);
  assert.match(source, /const weekBox = node\("div", "sob-week"\);/);
  assert.match(source, /const weekLine = node\("div", "sob-focus sob-week-line", "week \\u2014"\);/);
  assert.match(source, /weekRecap: weekRecap, weekRecapLine: weekRecapLine, weekDelta: weekDelta, weekDeltaLine: weekDeltaLine, weekDeltaClass: weekDeltaClass, paintWeek: paintWeek/);
});

test('weekRecap counts played days, runs, best day and streaks, and ignores junk', () => {
  const app = boot();
  const { dbg } = app.hook;
  const html = (recap) => {
    const out = {};
    ['played', 'runs', 'ms', 'bestLen', 'bestDay', 'streak', 'bestStreak'].forEach((k) => { out[k] = recap[k]; });
    return out;
  };

  assert.deepEqual(html(dbg.weekRecap(null, '2026-12-17')), {
    played: 0, runs: 0, ms: 0, bestLen: 0, bestDay: '', streak: 0, bestStreak: 0,
  });
  assert.equal(dbg.weekRecapLine({ played: 0 }), 'week \u2014 no plays yet');

  // Today and yesterday played, with a gap two days ago, then three more.
  const daily = {
    days: {
      '2026-12-17': { runs: 3, best: 800, ms: 120000 },
      '2026-12-16': { runs: 2, best: 400, ms: 60000 },
      '2026-12-15': { runs: 0, best: 0, ms: 0 },
      '2026-12-14': { runs: 1, best: 1500, ms: 30000 },
      '2026-12-13': { runs: 1, best: 300, ms: 15000 },
      '2026-12-12': { runs: 1, best: 200, ms: 10000 },
      '2026-12-11': { runs: 1, best: 100, ms: 5000 },
      '2026-12-05': { runs: 9, best: 9999, ms: 1 },
    },
  };
  const r = dbg.weekRecap(daily, '2026-12-17');
  assert.equal(r.played, 6, 'six of the last seven days have runs');
  assert.equal(r.runs, 9, 'runs add up only inside the seven day window');
  assert.equal(r.ms, 240000);
  assert.equal(r.bestLen, 1500);
  assert.equal(r.bestDay, '2026-12-14');
  assert.equal(r.streak, 2, 'current streak ends today and continues yesterday');
  assert.equal(r.bestStreak, 4, 'best streak is the four consecutive days 12-11 to 12-14');
  assert.equal(dbg.weekRecapLine(r), 'week 6/7 days \u00b7 9 runs \u00b7 avg 2/day \u00b7 best 1,500 (12-14) \u00b7 streak 2 (best 4)');

  // Junk day records do not throw and read as zero.
  const junk = dbg.weekRecap({ days: { '2026-12-17': { runs: 'x', best: null, ms: 'y' }, '2026-12-16': 'bad' } }, '2026-12-17');
  assert.equal(junk.played, 0);
  assert.equal(junk.runs, 0);
  assert.equal(junk.streak, 0);
  assert.equal(dbg.weekRecap(daily, 'junk').days.length, 7);

  // A played yesterday with nothing yet today keeps the streak alive.
  const yesterday = dbg.weekRecap({ days: { '2026-12-16': { runs: 2, best: 10, ms: 1 }, '2026-12-15': { runs: 1, best: 10, ms: 1 } } }, '2026-12-17');
  assert.equal(yesterday.streak, 2);
});

test('weekly recap card paints the saved week and copies the one-line recap', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const box = walk(body, 'sob-week')[0];
  const line = walk(body, 'sob-week-line')[0];
  assert.ok(box && line, 'the weekly recap card is mounted in the panel');
  app.paint();
  assert.equal(box.getAttribute('data-played'), '0');
  assert.equal(line.textContent, 'week \u2014 no plays yet');
  const cells = box.children.map((c) => c.children[0].textContent);
  assert.deepEqual(cells, ['days', 'runs', 'best day', 'streak']);

  dbg.paintWeek();
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('weekly recap'));
  assert.ok(sec, 'the weekly recap section header exists');
  const copy = sec.children.find((c) => c.textContent === 'copy recap');
  assert.ok(copy, 'copy recap sits in the section header');
  copy.click();
  assert.equal(app.copied.length, 1);
  assert.equal(app.copied[0], 'week \u2014 no plays yet');
});
