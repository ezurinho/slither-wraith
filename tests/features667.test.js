'use strict';

// Round 6.67: daily budget slider, join wait, wake wait and radar range
// sliders, config file download, minimap death mark, skin picker zoom fix and
// the name line update fix. Every test is offline: a stub DOM, mocked
// localStorage and fake page hooks.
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

function sliderBy(app, label) {
  return body(app).children.find(
    (el) => el && el.className === 'sob-slider' && el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === label
  );
}

function button(app, text) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && el.textContent === text);
}

test('daily budget helpers read and write today\'s cap', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  assert.equal(dbg.dailyBudgetMin(), 0, 'no cap yet reads as auto');
  assert.equal(dbg.setDailyBudget(90), 5400000, 'the cap is saved in ms');
  assert.equal(dbg.dailyBudgetMin(), 90);
  assert.equal(dbg.readBudget().cap, 5400000);
  assert.equal(S.budgetLeft, 5400000, 'the budget left updates right away');
  dbg.setDailyBudget(30);
  assert.equal(dbg.dailyBudgetMin(), 30, 'a new cap replaces the old one');
  assert.equal(dbg.setDailyBudget(0), 0, 'zero goes back to auto');
  assert.equal(dbg.dailyBudgetMin(), 0);
  assert.equal(dbg.setDailyBudget(-40), 0, 'a negative cap reads as auto');
  assert.equal(dbg.setDailyBudget('junk'), 0, 'junk reads as auto');

  // A set cap is used by the human model and halts when it runs out.
  dbg.setDailyBudget(30);
  const b = dbg.readBudget();
  b.ms = 0;
  app.store.set('sl.sess', JSON.stringify(b));
  S.halted = false;
  S.state = '';
  S.sessionStart = 0;
  S.playedMs = 0;
  assert.equal(dbg.humanTick(1000, 0.016), true, 'a fresh budget keeps the bot running');
  assert.equal(S.budgetLeft, 1800000, 'the cap is not randomized when it is set');
  const spent = dbg.readBudget();
  spent.ms = 31 * 60000;
  app.store.set('sl.sess', JSON.stringify(spent));
  assert.equal(dbg.humanTick(2000, 0.016), false, 'a used up budget stops the bot');
  assert.equal(S.halted, true);
  assert.equal(S.state, 'DONE');
});

test('the panel has join wait, wake wait, radar range and daily budget sliders', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;

  const join = sliderBy(app, 'join wait');
  assert.ok(join, 'the join wait slider exists');
  assert.equal(join.getAttribute('data-tab'), 'play');
  assert.equal(join.getAttribute('data-adv'), '1');
  assert.equal(join._input.min, '1.5');
  assert.equal(join._input.max, '10');
  assert.equal(join._input.step, '0.1');
  assert.equal(join._input.value, '3.8', 'the default max wait is 3.8 s');
  assert.equal(join._val.textContent, '3.8 s');
  assert.match(join.title, /auto join/);
  join._input.value = '6';
  for (const fn of join._input.listeners.input || []) fn();
  assert.equal(CFG.joinMaxMs, 6000, 'the slider sets the max wait');
  assert.equal(CFG.joinMinMs, 2220, 'the min wait is about a third of the max');
  assert.equal(join._val.textContent, '6.0 s');
  assert.equal(JSON.parse(app.store.get('sl.ui')).joinMaxMs, 6000);

  const wake = sliderBy(app, 'wake wait');
  assert.ok(wake, 'the wake wait slider exists');
  assert.equal(wake.getAttribute('data-tab'), 'tune');
  assert.equal(wake.getAttribute('data-adv'), '1');
  assert.equal(wake._input.min, '0.4');
  assert.equal(wake._input.max, '1.8');
  assert.equal(wake._input.step, '0.1');
  assert.equal(wake._input.value, '1.8');
  assert.equal(wake._val.textContent, '1.8 s');
  assert.match(wake.title, /spawn/);
  wake._input.value = '1.2';
  for (const fn of wake._input.listeners.input || []) fn();
  assert.equal(CFG.human.respawnMax, 1200);
  assert.equal(CFG.human.respawnMin, 264, 'the min wait is about a fifth of the max');
  assert.equal(wake._val.textContent, '1.2 s');
  wake._input.value = '0.4';
  for (const fn of wake._input.listeners.input || []) fn();
  assert.equal(CFG.human.respawnMax, 400);
  assert.equal(CFG.human.respawnMin, 100, 'the min wait never drops under the sanitizer floor');

  const radar = sliderBy(app, 'radar range');
  assert.ok(radar, 'the radar range slider exists');
  assert.equal(radar.getAttribute('data-tab'), 'tune');
  assert.equal(radar.getAttribute('data-adv'), '1');
  assert.equal(radar._input.min, '400');
  assert.equal(radar._input.max, '1800');
  assert.equal(radar._input.step, '100');
  assert.equal(radar._input.value, '1000');
  assert.equal(radar._val.textContent, '1000 px');
  assert.match(radar.title, /Radar span/);
  radar._input.value = '1400';
  for (const fn of radar._input.listeners.input || []) fn();
  assert.equal(CFG.senseRadius, 1400, 'the slider sets the sense radius');
  assert.equal(radar._val.textContent, '1400 px');

  const budget = sliderBy(app, 'daily budget');
  assert.ok(budget, 'the daily budget slider exists');
  assert.equal(budget.getAttribute('data-tab'), 'tune');
  assert.equal(budget.getAttribute('data-adv'), '1');
  assert.equal(budget._input.min, '0');
  assert.equal(budget._input.max, '240');
  assert.equal(budget._input.step, '1');
  assert.equal(budget._input.value, '0', 'auto is the start value');
  assert.equal(budget._val.textContent, 'auto');
  assert.match(budget.title, /Play time limit for today/);
  budget._input.value = '60';
  for (const fn of budget._input.listeners.input || []) fn();
  assert.equal(dbg.dailyBudgetMin(), 60, 'the slider sets today\'s cap');
  assert.equal(budget._val.textContent, '60m');
  assert.equal(JSON.parse(app.store.get('sl.sess')).cap, 3600000);
  budget._input.value = '0';
  for (const fn of budget._input.listeners.input || []) fn();
  assert.equal(dbg.dailyBudgetMin(), 0, 'zero goes back to auto');
  assert.equal(budget._val.textContent, 'auto');

  // Import and sync keep the sliders in step with the config.
  assert.equal(dbg.importCfg(JSON.stringify({ joinMaxMs: 5000, joinMinMs: 1850, senseRadius: 1200 })), true);
  dbg.setDailyBudget(45);
  dbg.syncPanel();
  assert.equal(join._input.value, '5');
  assert.equal(join._val.textContent, '5.0 s');
  assert.equal(radar._input.value, '1200');
  assert.equal(radar._val.textContent, '1200 px');
  assert.equal(budget._input.value, '45');
  assert.equal(budget._val.textContent, '45m');

  // Reset defaults puts the config sliders back.
  button(app, 'reset defaults').click();
  assert.equal(CFG.joinMaxMs, 3800);
  assert.equal(CFG.joinMinMs, 1400);
  assert.equal(CFG.senseRadius, 1000);
  assert.equal(CFG.human.respawnMax, 1800);
  assert.equal(join._input.value, '3.8');
  assert.equal(wake._input.value, '1.8');
  assert.equal(radar._input.value, '1000');
  assert.equal(budget._input.value, '45', 'reset defaults keeps today\'s budget');
});

test('the config card downloads the settings file', () => {
  const app = boot({}, { blob: true });
  const { CFG } = app.hook;
  const cfgSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'config');
  assert.ok(cfgSec, 'the config section exists');
  const dl = cfgSec.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'download');
  assert.ok(dl, 'the download button sits in the config card');
  assert.match(dl.title, /slither-config\.json/);
  const cfgChildren = body(app).children.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgChildren.length, 10, 'the download button adds no body child');
  CFG.zoom = 1.25;
  dl.click();
  assert.equal(savedText(app), 'config saved');
  assert.equal(app.blobs.length, 1, 'one file blob is made');
  assert.equal(app.blobs[0].type, 'application/json');
  const text = app.blobs[0].parts.join('');
  const parsed = JSON.parse(text);
  assert.equal(parsed.zoom, 1.25, 'the file carries the current settings');
  assert.equal(parsed.goalKills, 3);
  const link = app.created.find((el) => el.tagName === 'A' && el.download === 'slither-config.json');
  assert.ok(link, 'the link names the file');
  assert.equal(link.href, 'blob:test');
  assert.equal(app.links.length, 1, 'the blob url is created once');

  const noBlob = boot();
  const sec2 = body(noBlob).children.find((el) => el.className === 'sob-sec' && el.textContent === 'config');
  const dl2 = sec2.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'download');
  dl2.click();
  assert.equal(savedText(noBlob), 'no download', 'a refused download says so');
});

test('the minimap draws the last death mark inside the view', () => {
  const app = boot();
  const S = app.hook.S;
  const minimap = app.hud.children.find((el) => String(el.className).includes('sob-minimap'));
  assert.ok(minimap, 'the minimap canvas exists');
  S.x = 1000;
  S.y = 1000;
  S.cursor = 0;
  S.heading = 0;
  S.arenaCx = 0;
  S.arenaCy = 0;
  S.arenaR = 21600;
  S.wallDist = 21600;
  S.radarFoods = [];
  S.heads = [];
  const strokes = () => minimap._calls.filter((c) => c[0] === 'stroke').length;
  S.deathSpot = null;
  app.paint();
  const base = strokes();
  S.deathSpot = { x: 1050, y: 1000 };
  app.paint();
  const nearDelta = strokes() - base;
  assert.ok(nearDelta > 0, 'a red cross is stroked for the nearby death spot');
  S.deathSpot = { x: 9000, y: 9000 };
  app.paint();
  const farDelta = strokes() - base - nearDelta;
  const one = (() => { const a = strokes(); app.paint(); return strokes() - a; })();
  assert.equal(farDelta, one, 'a death spot outside the minimap draws nothing');
});

test('the radar span follows the radar range slider', () => {
  const app = boot();
  const { CFG, S } = app.hook;
  const radar = app.hud.children.find((el) => String(el.className).includes('sob-radar'));
  assert.ok(radar, 'the radar canvas exists');
  S.x = 1000;
  S.y = 1000;
  S.cursor = 0;
  S.wallDist = Infinity;
  S.deathSpot = { x: 2500, y: 1000 };
  const strokes = () => radar._calls.filter((c) => c[0] === 'stroke').length;
  const start = strokes();
  CFG.senseRadius = 1000;
  app.paint();
  const near = strokes() - start;
  CFG.senseRadius = 1800;
  app.paint();
  const wide = strokes() - start - near;
  assert.equal(wide - near, 1, 'a death spot at 1500 px shows only with the wider radar range');
  CFG.senseRadius = 1000;
  app.paint();
  assert.equal(strokes() - start - near - wide, near, 'the narrow range hides it again');
});

test('zoom leaves the skin picker preview alone', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.slither = { sct: 100 };
  CFG.zoom = 0.8;
  S.zoomApplied = false;
  w.choosing_skin = true;
  w.gsc = 1.3;
  w.desired_gsc = 1.3;
  dbg.applyZoom();
  assert.equal(w.gsc, 1.3, 'the game preview zoom is not overwritten');
  assert.equal(w.desired_gsc, 1.3);
  assert.equal(S.zoomApplied, false, 'the zoom is not marked applied while the picker is open');
  w.choosing_skin = false;
  dbg.applyZoom();
  const base = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
  assert.ok(Math.abs(w.gsc - 0.8 * base) < 1e-4, 'the zoom applies again after the picker closes');
  assert.equal(S.zoomApplied, true);
  // Back to 1.00x while the picker is open: the snap waits for the picker to close.
  w.choosing_skin = true;
  CFG.zoom = 1;
  w.gsc = 1.3;
  dbg.applyZoom();
  assert.equal(w.gsc, 1.3, 'the picker keeps its zoom on the way back to 1.00x');
  assert.equal(S.zoomApplied, true);
  w.choosing_skin = false;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - base) < 1e-9, 'the game zoom snaps back after the picker closes');
  assert.equal(S.zoomApplied, false);
});

test('name set and clear update the name line right away', () => {
  const nick = makeElement('input');
  const app = boot({}, { elements: { nick: nick } });
  const { dbg } = app.hook;
  const row = body(app).children.find((el) => el.className === 'sob-name-row');
  const input = findDeep(row, (el) => el && el.className === 'sob-name-input');
  const setBtn = row.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'set');
  const clearBtn = row.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'clear');
  const nowLine = body(app).children.find((el) => el.className === 'sob-name-now');
  assert.ok(input && setBtn && clearBtn && nowLine, 'the name card controls exist');
  input.value = 'ana';
  setBtn.click();
  assert.equal(nowLine.textContent, 'name ana', 'the name line updates without waiting for a paint');
  assert.equal(nick.value, 'ana');
  clearBtn.click();
  assert.equal(nowLine.textContent, 'name \u2014', 'the name line clears right away');
  assert.equal(nick.value, '');
  dbg.syncPanel();
  assert.equal(nowLine.textContent, 'name \u2014');
});

test('the docs describe the 6.71.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.71.0.md'), 'utf8');
  assert.ok(readme.includes('6.71.0'), 'README names 6.71.0');
  assert.ok(readme.includes('join wait') && readme.includes('joinMaxMs'), 'README mentions the join wait slider');
  assert.ok(readme.includes('wake wait'), 'README mentions the wake wait slider');
  assert.ok(readme.includes('radar range'), 'README mentions the radar range slider');
  assert.ok(readme.includes('daily budget') && readme.includes('sl.sess'), 'README mentions the daily budget slider');
  assert.ok(readme.includes('download'), 'README mentions the config download');
  assert.ok(readme.includes('death mark') || readme.includes('death spot'), 'README mentions the minimap death mark');
  assert.ok(panel.includes('joinMaxMs') && panel.includes('join wait'), 'PANEL lists the join wait slider');
  assert.ok(panel.includes('respawnMax') && panel.includes('wake wait'), 'PANEL lists the wake wait slider');
  assert.ok(panel.includes('senseRadius') && panel.includes('radar range'), 'PANEL lists the radar range slider');
  assert.ok(panel.includes('daily budget') && panel.includes('sl.sess'), 'PANEL lists the daily budget slider');
  assert.ok(panel.includes('slither-config.json'), 'PANEL lists the config download');
  assert.ok(security.includes('sl.sess'), 'SECURITY lists sl.sess');
  assert.ok(security.includes('choosing_skin'), 'SECURITY lists the skin picker zoom guard');
  assert.ok(changelog.includes('## 6.71.0'), 'CHANGELOG has the 6.71.0 entry');
  assert.ok(research.includes('6.71.0'), 'round 6.71.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
