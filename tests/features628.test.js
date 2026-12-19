'use strict';

// Round 6.28: survival line in the session card. bestTimeLine, surviveStats
// and surviveLine read the last saved runs (S.runsLog): the longest run
// duration and the mean run length. No runs, no numbers; never invent a zero.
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

test('6.28 source contract: survival helpers, session line and reduced motion', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function bestTimeLine\(ms\) \{/);
  assert.match(source, /function surviveStats\(log\) \{/);
  assert.match(source, /function surviveLine\(log\) \{/);
  assert.match(source, /bestTimeLine: bestTimeLine, surviveStats: surviveStats, surviveLine: surviveLine,/);
  assert.match(source, /const runSurvive = node\("div", "sob-survive"\);/);
  assert.match(source, /runSurvive\.setAttribute\("data-best-ms", /);
  assert.match(source, /runSurvive\.setAttribute\("data-avg-len", /);
  assert.match(source, /\.sob-survive\{margin:0 0 4px;font-size:10px;color:var\(--mut\)/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
});

test('bestTimeLine formats a duration and guards empty input', () => {
  const { dbg } = boot().hook;
  assert.equal(dbg.bestTimeLine(252000), 'best 4m 12s');
  assert.equal(dbg.bestTimeLine(45000), 'best 45s');
  assert.equal(dbg.bestTimeLine(3600000), 'best 1h');
  assert.equal(dbg.bestTimeLine(0), 'best \u2014');
  assert.equal(dbg.bestTimeLine(null), 'best \u2014');
  assert.equal(dbg.bestTimeLine('x'), 'best \u2014');
});

test('surviveStats and surviveLine read the saved runs and stay flat when empty', () => {
  const { dbg } = boot().hook;
  assert.equal(JSON.stringify(dbg.surviveStats([])), JSON.stringify({ runs: 0, bestMs: 0, avgLen: 0 }));
  assert.equal(dbg.surviveLine([]), 'best time \u2014 \u00b7 avg length \u2014');
  assert.equal(dbg.surviveLine(null), 'best time \u2014 \u00b7 avg length \u2014');

  const log = [
    { len: 1200, ms: 60000 },
    { len: 900, ms: 252000 },
    { len: 600, ms: 30000 },
    { len: 0, ms: 0 },
  ];
  const st = dbg.surviveStats(log);
  assert.equal(st.runs, 3, 'an empty record is not a run');
  assert.equal(st.bestMs, 252000);
  assert.equal(st.avgLen, 900);
  assert.equal(dbg.surviveLine(log), 'best time 4m 12s \u00b7 avg length 900');
  assert.equal(dbg.surviveLine([{ len: 2500, ms: 90000 }, { len: 500, ms: 20000 }]), 'best time 1m 30s \u00b7 avg length 1,500');
  assert.equal(dbg.surviveLine([{ len: 800, ms: 0 }]), 'best time \u2014 \u00b7 avg length 800');
  assert.equal(dbg.surviveLine([{ len: 0, ms: 45000 }]), 'best time 45s \u00b7 avg length \u2014');
});

test('the session card carries the survival line and paints it from S.runsLog', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const line = body.children.find((el) => el.className === 'sob-survive');
  assert.ok(line, 'the survival line is mounted in the panel body');
  assert.equal(line.getAttribute('data-adv'), undefined, 'the survival line stays in simple mode');
  S.runsLog = [];
  dbg.paint();
  assert.equal(walk(line, 'sob-survive-val')[0].textContent, 'best time \u2014 \u00b7 avg length \u2014');
  assert.equal(line.getAttribute('data-best-ms'), '');
  assert.equal(line.getAttribute('data-avg-len'), '');
  assert.equal(line.getAttribute('data-runs'), '');

  S.runsLog = [
    { len: 1200, ms: 60000, cause: 'enemy' },
    { len: 900, ms: 252000, cause: 'wall' },
    { len: 600, ms: 30000, cause: 'enemy' },
  ];
  dbg.paint();
  assert.equal(walk(line, 'sob-survive-val')[0].textContent, 'best time 4m 12s \u00b7 avg length 900');
  assert.equal(line.getAttribute('data-best-ms'), '252000');
  assert.equal(line.getAttribute('data-avg-len'), '900');
  assert.equal(line.getAttribute('data-runs'), '3');
  assert.equal(line.className, 'sob-survive');
});
