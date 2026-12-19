'use strict';

// Round 6.27: score rate of the last run in K/min, with K/hh (K per half
// hour, the NTL pace unit) at 40K/min and above. Runs under a minute only
// show K/min. rateKMin, rateHalfHour and rateLine are pure helpers; the
// session card carries the line as .sob-rate with data-kmin and data-khh.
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
        moveTo() {},
        lineTo() {},
        stroke() { calls.push(['stroke']); },
        closePath() {},
        fill() { calls.push(['fill']); },
        arc() {},
        fillRect() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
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

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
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
    getElementById(id) {
      return elements[id] || null;
    },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const navigator = { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
    performance: { now: () => Date.now() },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:' },
    fetch: opts.fetch,
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return { store, window, hook: document[Symbol.for('f7a2')], panel: find('sob-panel'), paint: () => painted() };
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

test('6.27 source contract: rate helpers, session line and reduced motion', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function rateKMin\(len, ms\) \{/);
  assert.match(source, /function rateHalfHour\(len, ms\) \{/);
  assert.match(source, /function rateLine\(len, ms\) \{/);
  assert.match(source, /rateKMin: rateKMin, rateHalfHour: rateHalfHour, rateLine: rateLine,/);
  assert.match(source, /const runRate = node\("div", "sob-rate"\);/);
  assert.match(source, /runRate\.setAttribute\("data-kmin", /);
  assert.match(source, /runRate\.setAttribute\("data-khh", /);
  assert.match(source, /\.sob-rate\{margin:2px 0 4px;font-size:10px;color:var\(--mut\)/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
});

test('rateKMin and rateHalfHour convert length over time and guard bad input', () => {
  const { dbg } = boot().hook;
  assert.equal(dbg.rateKMin(12000, 120000), 6);
  assert.equal(dbg.rateKMin(5000, 60000), 5);
  assert.equal(dbg.rateKMin(0, 60000), 0);
  assert.equal(dbg.rateKMin(1000, 0), 0);
  assert.equal(dbg.rateKMin(1000, 500), 0, 'under one second has no rate');
  assert.equal(dbg.rateKMin('x', 60000), 0);
  assert.equal(dbg.rateKMin(null, null), 0);
  assert.equal(dbg.rateHalfHour(12000, 120000), 180);
  assert.equal(dbg.rateHalfHour(40000, 60000), 1200, '40K/min is 1200 K/hh');
});

test('rateLine shows K/min under 40K/min, K/hh at 40K/min and K/min only under a minute', () => {
  const { dbg } = boot().hook;
  assert.equal(dbg.rateLine(12000, 120000), '6.0 K/min \u00b7 180.0 K/hh');
  assert.equal(dbg.rateLine(39000, 60000), '39.0 K/min \u00b7 1170.0 K/hh');
  assert.equal(dbg.rateLine(40000, 60000), '1200.0 K/hh');
  assert.equal(dbg.rateLine(90000, 120000), '1350.0 K/hh', '45K/min shows K/hh only');
  assert.equal(dbg.rateLine(8000, 30000), '16.0 K/min', 'a short run shows K/min only');
  assert.equal(dbg.rateLine(0, 0), 'rate \u2014');
  assert.equal(dbg.rateLine(5000, 0), 'rate \u2014');
  assert.equal(dbg.rateLine(null, null), 'rate \u2014');
});

test('the session card carries the rate line and paints it from the last run', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const rate = body.children.find((el) => el.className === 'sob-rate');
  assert.ok(rate, 'the rate line is mounted in the panel body');
  assert.equal(rate.getAttribute('data-adv'), undefined, 'the rate line stays in simple mode');
  dbg.paint();
  assert.equal(walk(rate, 'sob-rate-val')[0].textContent, 'rate \u2014');
  assert.equal(rate.getAttribute('data-kmin'), '');
  assert.equal(rate.getAttribute('data-khh'), '');

  S.runs = 1;
  S.lastRun = 12000;
  S.lastRunMs = 120000;
  dbg.paint();
  assert.equal(walk(rate, 'sob-rate-val')[0].textContent, '6.0 K/min \u00b7 180.0 K/hh');
  assert.equal(rate.getAttribute('data-kmin'), '6');
  assert.equal(rate.getAttribute('data-khh'), '180');
  assert.equal(rate.className, 'sob-rate');

  S.lastRun = 45000;
  S.lastRunMs = 60000;
  dbg.paint();
  assert.equal(rate.className, 'sob-rate fast', '40K/min or more is marked fast');
  assert.equal(rate.getAttribute('data-kmin'), '45');
  assert.equal(rate.getAttribute('data-khh'), '1350');
  assert.equal(walk(rate, 'sob-rate-val')[0].textContent, '1350.0 K/hh');
});

test('reset runs clears the rate line back to the empty state', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  S.runs = 2;
  S.lastRun = 12000;
  S.lastRunMs = 120000;
  dbg.paint();
  const body = panelBody(app);
  const rate = body.children.find((el) => el.className.startsWith('sob-rate'));
  assert.notEqual(walk(rate, 'sob-rate-val')[0].textContent, 'rate \u2014');
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset runs/.test(c.textContent)));
  const reset = sec.children.find((c) => c.className === 'sob-mini');
  reset.click();
  assert.equal(S.runs, 0);
  assert.equal(S.lastRunMs, 0);
  assert.equal(walk(rate, 'sob-rate-val')[0].textContent, 'rate \u2014');
  assert.equal(rate.getAttribute('data-kmin'), '');
});
