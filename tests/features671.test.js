'use strict';

// Round 6.71: the death zones row turns the recent death crosses on the minimap
// on or off. Every test is offline: a stub DOM, mocked localStorage and fake
// page hooks.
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
const DOT = '·';

function makeStyle() {
  return {
    setProperty(key, value) {
      this[key] = value;
    },
    removeProperty(key) {
      delete this[key];
    },
  };
}

function makeElement(tag) {
  const listeners = {};
  return {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    innerHTML: '',
    style: makeStyle(),
    dataset: {},
    children: [],
    attributes: {},
    listeners,
    events: [],
    type: '',
    title: '',
    value: '',
    checked: false,
    hidden: false,
    placeholder: '',
    maxLength: 0,
    spellcheck: false,
    rows: 0,
    width: 0,
    height: 0,
    min: '',
    max: '',
    step: '',
    focused: false,
    _calls: null,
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
    dispatchEvent(ev) {
      this.events.push(ev);
      return true;
    },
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
        clip() {},
        set fillStyle(v) {},
        set strokeStyle(v) {},
        set lineWidth(v) {},
        set globalAlpha(v) {},
      };
    },
    focus() { this.focused = true; },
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
  const created = [];
  const document = {
    hidden: false,
    title: opts.title || '',
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => {
      const el = makeElement(tag);
      created.push(el);
      return el;
    },
    addEventListener() {},
    removeEventListener() {},
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector() {
      return null;
    },
  };
  document.documentElement = document.body;
  let nowMs = opts.now || 10000;
  const intervals = [];
  const accel = [];
  const winListeners = {};
  const window = {
    addEventListener(type, fn) {
      (winListeners[type] = winListeners[type] || []).push(fn);
    },
    removeEventListener() {},
  };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  if (opts.accel !== false) window.setAcceleration = (v) => accel.push(v);
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  if (opts.slither) window.slither = opts.slither;
  const navigator = opts.navigator || { clipboard: { writeText: () => Promise.resolve() } };
  const math = Object.create(Math);
  math.random = typeof opts.random === 'function' ? opts.random : Math.random;
  const blobs = [];
  const links = [];
  const sandbox = {
    window, document, localStorage, navigator, Math: math,
    performance: { now: () => nowMs },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn, ms) => {
      intervals.push({ fn: fn, ms: ms, active: true });
      return intervals.length;
    },
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    Event: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    console,
  };
  if (opts.blob) {
    sandbox.Blob = class {
      constructor(parts, init) {
        this.parts = parts;
        this.type = init && init.type;
        blobs.push(this);
      }
    };
    sandbox.URL = {
      createObjectURL: (b) => {
        links.push(b);
        return 'blob:test';
      },
      revokeObjectURL() {},
    };
  }
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel, winListeners, blobs, links, created,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
    fireWindow: (type, ev) => {
      for (const fn of winListeners[type] || []) fn(ev);
    },
  };
}

function body(app) {
  return app.panel.children[1];
}

function savedText(app) {
  const el = body(app).children.find((x) => x.className === 'sob-saved');
  return el ? el.textContent : '';
}

function findDeep(el, pred) {
  if (!el) return null;
  if (pred(el)) return el;
  for (const c of el.children || []) {
    const r = findDeep(c, pred);
    if (r) return r;
  }
  return null;
}

function button(app, text) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && el.textContent === text);
}

function searchParts(app) {
  const row = body(app).children.find((el) => el.className === 'sob-search-row');
  const input = row ? row.children.find((el) => el.className === 'sob-search') : null;
  const count = row ? row.children.find((el) => el.className === 'sob-search-n') : null;
  const clear = row ? row.children.find((el) => el.className === 'sob-search-x') : null;
  return { row, input, count, clear };
}

function dayKeyNow() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function backupStore() {
  return {
    'sl.ui': JSON.stringify({ mode: 'advanced', zoom: 1.2, theme: 'ember' }),
    'sl.sess': JSON.stringify({ d: dayKeyNow(), ms: 60000, cap: 3600000 }),
    'sl.runs': JSON.stringify([{ len: 900, peak: 900, ms: 60000, cause: 'enemy', at: 111 }]),
    'sl.life': JSON.stringify({ runs: 3, best: 900, ms: 120000, kills: 2, causes: { wall: 1, enemy: 2, menu: 0 } }),
    'sl.daily': JSON.stringify({ days: { '2026-12-23': { runs: 2, best: 900, ms: 60000 } } }),
    'sl.goalhist': JSON.stringify({ count: 1, lastAt: 111, lastMode: 'length', lastTarget: 5000 }),
    'sl.name': 'ana',
    'sl.names': JSON.stringify(['ana', 'bo']),
    'sl.srv': JSON.stringify(['1.2.3.4:443']),
    'sl.pace': JSON.stringify({ len: 900, ms: 60000, pts: [[0, 100], [2000, 300]] }),
    'sl.champ': JSON.stringify({ wins: 1, best: 5000 }),
    'sl.panel': JSON.stringify({ left: 100, top: 80 }),
  };
}


test('the userscript carries ' + VERSION + ' and the death zones row', () => {
  assert.equal(VERSION, '6.74.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /deathZones: true,/);
  assert.match(source, /c\.deathZones = c\.deathZones !== false;/);
  assert.match(source, /const rDeathZones = checkRow\("death zones", \(\) => CFG\.deathZones !== false, \(v\) => \(CFG\.deathZones = v\)\);/);
  assert.match(source, /if \(CFG\.deathZones !== false\) \{/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG } = app.hook;
  assert.equal(CFG.deathZones, true, 'death zones start on');
  const kids = body(app).children;
  const row = kids.find((el) => el && el._box && el.children.some((c) => c.textContent === 'death zones'));
  assert.ok(row, 'the death zones row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), undefined, 'the row stays visible in simple mode');
  assert.equal(row._box.checked, true);
  assert.match(row.title, /recent death zones/);
  const filterBtns = kids.find((el) => el.className === 'sob-srv-row' && el.children.length === 4 && el.children[0].textContent === 'none');
  assert.ok(filterBtns, 'the filter buttons still exist');
  assert.ok(kids.indexOf(row) > kids.indexOf(filterBtns), 'the row sits under the filter buttons');
});

test('the death zones row saves the choice and syncs', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const row = body(app).children.find((el) => el && el._box && el.children.some((c) => c.textContent === 'death zones'));
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.deathZones, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).deathZones, false, 'the choice is saved');
  assert.equal(savedText(app), 'saved');
  CFG.deathZones = true;
  dbg.syncPanel();
  assert.equal(row._box.checked, true, 'syncPanel follows the row');
  CFG.deathZones = false;
  dbg.syncPanel();
  assert.equal(row._box.checked, false);
  assert.ok(dbg.exportCfg().includes('"deathZones": false'), 'export carries the choice');
  assert.equal(dbg.importCfg(JSON.stringify({ deathZones: false, filter: 'night' })), true);
  assert.equal(CFG.deathZones, false);
  assert.equal(CFG.filter, 'night');
  assert.equal(dbg.importCfg(JSON.stringify({ deathZones: 'yes' })), true);
  assert.equal(CFG.deathZones, true, 'only false turns death zones off');
  const reload = boot({ 'sl.ui': JSON.stringify({ deathZones: false }) });
  assert.equal(reload.hook.CFG.deathZones, false, 'the choice survives a reload');
  const old = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  assert.equal(old.hook.CFG.deathZones, true, 'an old config keeps death zones on');
});

test('the minimap skips the death zones when the row is off', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  const mm = app.hud.children.find((el) => el.className.includes('sob-minimap'));
  assert.ok(mm, 'the minimap canvas is in the HUD');
  S.x = 100;
  S.y = 200;
  S.heads = [];
  S.radarFoods = [];
  S.deathSpot = null;
  S.deadZones = [];
  const count = (kind) => (mm._calls || []).filter((c) => c[0] === kind).length;
  mm._calls = [];
  app.paint();
  const baseMoves = count('move');
  const baseLines = count('line');
  assert.equal(baseMoves, 1, 'only the self arrow moves');
  assert.equal(baseLines, 2);
  S.deadZones = [
    { x: 800, y: 200, until: Date.now() + 60000 },
    { x: 200, y: 200, until: Date.now() + 60000 },
  ];
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves + 4, 'two live zones draw two crosses');
  assert.equal(count('line'), baseLines + 4);
  CFG.deathZones = false;
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves, 'no death zone crosses when the row is off');
  assert.equal(count('line'), baseLines);
  S.deathSpot = { x: 300, y: 300 };
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves + 2, 'the last death spot still draws');
  assert.equal(count('line'), baseLines + 2);
  CFG.deathZones = true;
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves + 6, 'the zones come back with the row on');
});
