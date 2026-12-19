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

test('6.29 source contract: kill pace helpers, session line and reduced motion', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function kpm\(kills, ms\) \{/);
  assert.match(source, /function kpmLine\(kills, ms\) \{/);
  assert.match(source, /kpm: kpm, kpmLine: kpmLine, fmtKpm: fmtKpm,/);
  assert.match(source, /const runKpm = node\("div", "sob-kpm"\);/);
  assert.match(source, /runKpm\.setAttribute\("data-kpm", /);
  assert.match(source, /runKpm\.setAttribute\("data-khh", /);
  assert.match(source, /runKpm\.setAttribute\("data-kills", /);
  assert.match(source, /\.sob-kpm\{margin:0 0 4px;font-size:10px;color:var\(--mut\)/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
});

test('kpm and kpmLine format a kill pace and guard empty input', () => {
  const { dbg } = boot().hook;
  assert.equal(dbg.kpm(3, 60000), 3);
  assert.equal(dbg.kpm(2, 90000), 1.3333333333333333);
  assert.equal(dbg.kpm(0, 60000), 0);
  assert.equal(dbg.kpm(3, 0), 0);
  assert.equal(dbg.kpm(3, 500), 0);
  assert.equal(dbg.kpm(null, null), 0);
  assert.equal(dbg.kpm('x', 'y'), 0);
  assert.equal(dbg.kpmLine(3, 60000), '3.0 kills/min · 90.0 kills/hh');
  assert.equal(dbg.kpmLine(1, 40000), '1.5 kills/min · 45.0 kills/hh');
  assert.equal(dbg.kpmLine(0, 60000), 'kills \u2014');
  assert.equal(dbg.kpmLine(3, 0), 'kills \u2014');
  assert.equal(dbg.kpmLine(null, null), 'kills \u2014');
});

test('the session card carries the kill pace line and paints it from S.killSession', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const line = body.children.find((el) => el.className === 'sob-kpm');
  assert.ok(line, 'the kill pace line is mounted in the panel body');
  assert.equal(line.getAttribute('data-adv'), undefined, 'the kill pace line stays in simple mode');
  S.killSession = 0;
  S.sessionStart = 0;
  dbg.paint();
  assert.equal(walk(line, 'sob-kpm-val')[0].textContent, 'kills \u2014');
  assert.equal(line.getAttribute('data-kpm'), '');
  assert.equal(line.getAttribute('data-khh'), '');
  assert.equal(line.getAttribute('data-kills'), '');

  S.killSession = 3;
  S.sessionStart = Date.now() - 60000;
  dbg.paint();
  assert.equal(walk(line, 'sob-kpm-val')[0].textContent, '3.0 kills/min · 90.0 kills/hh');
  assert.equal(line.getAttribute('data-kpm'), '3.0');
  assert.equal(line.getAttribute('data-khh'), '90.0');
  assert.equal(line.getAttribute('data-kills'), '3');
  assert.equal(line.className, 'sob-kpm');
});
