'use strict';

// Round 6.58: real game fps, game lag pill, relative zoom, server id, live nick,
// ui scale and the biggest lobby in the rank title. Every test is offline:
// a stub DOM, mocked localStorage, a fake socket and a fake canvas. No real
// game or service is touched.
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
    events: [],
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

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const docListeners = {};
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      docListeners[type] = (docListeners[type] || []).filter((f) => f !== fn);
    },
    getElementById(id) {
      return elements[id] || null;
    },
  };
  document.documentElement = document.body;
  let nowMs = opts.now || 10000;
  const intervals = [];
  const accel = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  window.setAcceleration = (v) => accel.push(v);
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  const navigator = opts.navigator || { clipboard: { writeText: () => Promise.resolve() } };
  const math = Object.create(Math);
  math.random = typeof opts.random === 'function' ? opts.random : Math.random;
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
  if (typeof opts.fetch === 'function') sandbox.fetch = opts.fetch;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    stats: find('sob-stats'),
    chip: find('sob-chip'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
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

function button(app, label) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && String(el.textContent).toLowerCase() === label);
}

function row(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
}

// The game builds fpsls and fmlts on connect from the server mscps value.
function tables(mscps) {
  const fmlts = [];
  const fpsls = [];
  for (let i = 0; i <= mscps; i++) {
    if (i >= mscps) fmlts.push(fmlts[i - 1]);
    else fmlts.push(Math.pow(1 - i / mscps, 2.25));
    if (i === 0) fpsls.push(0);
    else fpsls.push(fpsls[i - 1] + 1 / fmlts[i - 1]);
  }
  const tFmlt = fmlts[fmlts.length - 1];
  const tFpsl = fpsls[fpsls.length - 1];
  for (let i = 0; i < 2048; i++) {
    fmlts.push(tFmlt);
    fpsls.push(tFpsl);
  }
  return { fmlts: fmlts, fpsls: fpsls };
}

function scoreOf(t, sct, fam) {
  return Math.floor((t.fpsls[sct] + (fam || 0) / t.fmlts[sct] - 1) * 15 - 5);
}

function live(app, x, y, extra) {
  const self = Object.assign({ xx: x, yy: y, sc: 1, sct: 100, wang: 0, pts: [] }, extra || {});
  app.window.slither = self;
  app.window.slithers = [self];
  app.window.foods = [];
  app.window.playing = true;
  return { self: self, snakes: [self], foods: [], foodCount: 0, preys: [] };
}

test('the userscript carries ' + VERSION + ' and exposes the new game hooks', () => {
  assert.equal(VERSION, '6.69.0');
  assert.ok(source.includes('// @version      6.69.0'));
  assert.ok(source.includes('const VERSION = "6.69.0";'));
  assert.ok(meta.includes('// @version      6.69.0'));
  const app = boot();
  for (const name of ['gameFps', 'gameLag', 'gameZoom', 'serverId', 'liveNick', 'nameNowText', 'applyUiScale']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('gameFps reads the game frame counter and falls back to the script count', () => {
  const app = boot();
  const { gameFps } = app.hook.dbg;
  const w = app.window;
  assert.equal(gameFps(w, 10000), null, 'no game counter means no game fps');
  w.fps = 30;
  w.lrd_mtm = 9500;
  assert.equal(gameFps(w, 10000), 60, '30 frames in 500 ms is 60 fps');
  w.fps = 0;
  assert.equal(gameFps(w, 10000), null, 'a zero count is not a rate');
  w.fps = 30;
  w.lrd_mtm = 9900;
  assert.equal(gameFps(w, 10000), null, 'a very short window is too noisy');
  w.lrd_mtm = 6000;
  assert.equal(gameFps(w, 10000), null, 'a stale reset time is ignored');
  delete w.lrd_mtm;
  assert.equal(gameFps(w, 10000), null, 'a count without a reset time is ignored');
  w.lrd_mtm = 10000;
  assert.equal(gameFps(w, 10000), null, 'a zero window is ignored');
  w.lrd_mtm = 9500;
  w.fps = 30;
  assert.equal(gameFps(w, 10000), 60);
});

test('the loop uses the game fps when present and the script count otherwise', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  app.window.fps = 30;
  app.window.lrd_mtm = 9500;
  app.setNow(10000);
  dbg.tick();
  assert.equal(S.fps, 60, 'the game rate wins');
  assert.equal(S.fpsSrc, 'game');
  delete app.window.fps;
  delete app.window.lrd_mtm;
  app.setNow(11000);
  dbg.tick();
  assert.equal(S.fpsSrc, 'script', 'without the game counter the script count is used');
  assert.equal(S.fps, 1, 'one script frame in the window');
});

test('the stats strip fps title says where the rate came from', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  app.window.fps = 30;
  app.window.lrd_mtm = 9500;
  app.setNow(10000);
  app.hook.dbg.tick();
  app.paint();
  assert.equal(cells[0].children[1].textContent, '60');
  assert.equal(cells[0].title, 'Game fps from the game loop');
  delete app.window.fps;
  delete app.window.lrd_mtm;
  app.setNow(11000);
  app.hook.dbg.tick();
  app.paint();
  assert.equal(cells[0].title, 'Script frame rate');
});

test('gameLag reads the game lag flag and multiplier', () => {
  const app = boot();
  const { gameLag } = app.hook.dbg;
  const w = app.window;
  assert.equal(gameLag(w), null, 'no lag flag means no game lag');
  w.lagging = false;
  assert.equal(gameLag(w), null);
  w.lagging = true;
  w.lag_mult = 0.6;
  assert.equal(gameLag(w).lagging, true);
  assert.equal(gameLag(w).mult, 0.6);
  w.lag_mult = 1;
  assert.equal(gameLag(w).mult, 1);
  w.lag_mult = 0.2;
  assert.equal(gameLag(w).mult, 0.2);
  w.lag_mult = 0;
  assert.equal(gameLag(w).mult, 1, 'a zero multiplier is ignored');
  w.lag_mult = 'x';
  assert.equal(gameLag(w).mult, 1, 'junk falls back to 1');
});

test('the game lag pill shows the game lag state and multiplier', () => {
  const app = boot();
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'game lag');
  assert.ok(pill, 'the game lag pill exists in diagnostics');
  assert.equal(pill.style.display, 'none', 'the pill starts hidden');
  app.window.lagging = true;
  app.window.lag_mult = 0.6;
  app.paint();
  assert.equal(pill.textContent, 'game lag \u00b7 x0.6');
  assert.equal(pill.className, 'bad');
  assert.equal(pill.style.display, '');
  app.window.lag_mult = 1;
  app.paint();
  assert.equal(pill.textContent, 'game lag');
  app.window.lagging = false;
  app.paint();
  assert.equal(pill.style.display, 'none');
});

test('gameZoom follows the game target zoom for the snake length', () => {
  const app = boot();
  const { gameZoom } = app.hook.dbg;
  const w = app.window;
  assert.equal(gameZoom(w), 1, 'no snake and no base scale means 1');
  w.sgsc = 1.157;
  assert.equal(gameZoom(w), 1.157, 'the base scale is the fallback');
  w.slither = { sct: 100 };
  const want100 = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
  assert.ok(Math.abs(gameZoom(w) - want100) < 1e-9, 'the target zoom follows the length');
  w.slither = { sct: 0 };
  const want0 = 0.64285 + 0.514285714;
  assert.ok(Math.abs(gameZoom(w) - want0) < 1e-9, 'a short snake uses the base zoom');
  w.slither = { sct: 400 };
  const want400 = 0.64285 + 0.514285714 / Math.max(1, (400 + 16) / 36);
  assert.ok(Math.abs(gameZoom(w) - want400) < 1e-9, 'a long snake zooms out');
  assert.ok(want400 < want100, 'the target zoom shrinks as the snake grows');
});

test('applyZoom scales relative to the game zoom and snaps back at 1.00x', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.slither = { sct: 100 };
  const base = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
  CFG.zoom = 0.5;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - 0.5 * base) < 1e-4, '0.50x is half of the game zoom');
  assert.ok(Math.abs(w.desired_gsc - 0.5 * base) < 1e-4);
  assert.equal(S.zoomApplied, true);
  CFG.zoom = 1.5;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - 1.5 * base) < 1e-4, '1.50x is one and a half of the game zoom');
  CFG.zoom = 1;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - base) < 1e-9, '1.00x snaps to the game target zoom');
  assert.ok(Math.abs(w.desired_gsc - base) < 1e-9);
  assert.equal(S.zoomApplied, false);
  w.gsc = 0.123;
  dbg.applyZoom();
  assert.equal(w.gsc, 0.123, '1.00x leaves the game alone after the snap');
  delete w.slither;
  CFG.zoom = 0.8;
  dbg.applyZoom();
  assert.equal(w.gsc, 0.8, 'without a snake the old absolute scale stays');
});

test('serverId reads real_sid and the server pill shows it', () => {
  const app = boot();
  const { serverId, serverNowText } = app.hook.dbg;
  const w = app.window;
  assert.equal(serverId(w), 0, 'no server id means zero');
  w.real_sid = 12;
  assert.equal(serverId(w), 12);
  w.real_sid = 0;
  assert.equal(serverId(w), 0);
  w.real_sid = -3;
  assert.equal(serverId(w), 0);
  w.real_sid = 'x';
  assert.equal(serverId(w), 0);
  w.real_sid = 12;
  w.bso = { ip: '1.2.3.4', po: '443' };
  assert.equal(serverNowText(), 'server 1.2.3.4:443 \u00b7 #12');
  w.real_sid = 0;
  assert.equal(serverNowText(), 'server 1.2.3.4:443', 'without a server id the label stays plain');
  w.real_sid = 12;
  w.playing = true;
  w.slither = { sct: 100 };
  app.paint();
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'server' || String(el.textContent).startsWith('server '));
  assert.equal(pill.textContent, 'server 1.2.3.4:443 \u00b7 #12');
  const nowLine = body(app).children.find((el) => el.className.includes('sob-srv-now'));
  assert.equal(nowLine.textContent, 'server 1.2.3.4:443 \u00b7 #12');
});

test('liveNick and the name line show the saved and live name', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = app.window;
  assert.equal(dbg.liveNick(w), '', 'no live nick means empty');
  w.my_nick = '  ana  ';
  assert.equal(dbg.liveNick(w), 'ana');
  assert.equal(dbg.nameNowText(), 'name ana', 'a live nick shows without a saved name');
  dbg.writeName('ana');
  assert.equal(dbg.nameNowText(), 'name ana', 'the same saved and live name shows once');
  w.my_nick = 'bob';
  assert.equal(dbg.nameNowText(), 'name ana \u00b7 live bob', 'a different live nick is shown next to the saved name');
  dbg.clearName();
  assert.equal(dbg.nameNowText(), 'name bob', 'without a saved name the live nick stays');
  w.my_nick = '';
  assert.equal(dbg.nameNowText(), 'name \u2014');
  dbg.writeName('carla');
  const line = body(app).children.find((el) => el.className === 'sob-name-now');
  assert.ok(line, 'the name line exists');
  assert.equal(line.getAttribute('data-tab'), 'config');
  assert.equal(line.getAttribute('data-adv'), '1');
  app.paint();
  assert.equal(line.textContent, 'name carla');
  w.my_nick = 'dave';
  app.paint();
  assert.equal(line.textContent, 'name carla \u00b7 live dave');
});

test('uiScale config sanitizes and the slider scales the roots', () => {
  const app = boot();
  assert.equal(app.hook.CFG.uiScale, 1, 'ui scale starts at 1.00x');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ uiScale: 0.8 }) }).hook.CFG.uiScale, 0.8);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ uiScale: 9 }) }).hook.CFG.uiScale, 1.4, 'high values clamp to 1.4');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ uiScale: 0.1 }) }).hook.CFG.uiScale, 0.8, 'low values clamp to 0.8');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ uiScale: 'x' }) }).hook.CFG.uiScale, 1, 'junk falls back to 1');
  const sl = body(app).children.find((el) => el.className === 'sob-slider' && el.children[0] && el.children[0].children[0].textContent === 'ui scale');
  assert.ok(sl, 'the ui scale slider exists');
  assert.equal(sl.getAttribute('data-tab'), 'tune');
  assert.equal(sl.getAttribute('data-adv'), '1');
  assert.equal(sl._input.min, '0.8');
  assert.equal(sl._input.max, '1.4');
  assert.equal(sl._val.textContent, '1.00x');
  sl._input.value = '0.85';
  for (const fn of sl._input.listeners.input || []) fn();
  assert.equal(app.hook.CFG.uiScale, 0.85);
  assert.equal(JSON.parse(app.store.get('sl.ui')).uiScale, 0.85);
  assert.equal(sl._val.textContent, '0.85x');
  for (const el of [app.panel, app.hud, app.stats, app.chip]) {
    assert.equal(el.style.zoom, '0.85', 'the root is scaled');
  }
  assert.equal(app.hook.dbg.applyUiScale(), 0.85);
  app.hook.CFG.uiScale = 1;
  app.hook.dbg.syncPanel();
  for (const el of [app.panel, app.hud, app.stats, app.chip]) {
    assert.equal(el.style.zoom, '', '1.00x clears the zoom style');
  }
  assert.equal(sl._val.textContent, '1.00x');
});

test('the rank title adds the biggest lobby when it is larger than the total', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  app.window.playing = true;
  app.window.rank = 3;
  app.window.slither_count = 412;
  app.window.best_rank = 2;
  app.window.biggest_slither_count = 430;
  app.window.slither = { sct: 120 };
  app.window.slithers = [app.window.slither];
  app.paint();
  assert.equal(cells[4].title, 'Rank 3 of 412 players \u00b7 best #2 \u00b7 biggest 430');
  app.window.biggest_slither_count = 412;
  app.paint();
  assert.equal(cells[4].title, 'Rank 3 of 412 players \u00b7 best #2', 'the same lobby size adds no suffix');
  app.window.biggest_slither_count = 0;
  app.paint();
  assert.equal(cells[4].title, 'Rank 3 of 412 players \u00b7 best #2');
});

test('the docs describe the 6.69.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(readme.includes('6.69.0'), 'README names 6.69.0');
  assert.ok(readme.includes('game lag'), 'README mentions the game lag pill');
  assert.ok(readme.includes('ui scale'), 'README mentions the ui scale slider');
  assert.ok(panel.includes('uiScale'), 'PANEL lists uiScale');
  assert.ok(panel.includes('game lag'), 'PANEL lists the game lag pill');
  assert.ok(panel.includes('name line') || panel.includes('sob-name-now'), 'PANEL lists the name line');
  assert.ok(security.includes('window.fps'), 'SECURITY lists the game fps hook');
  assert.ok(security.includes('window.lagging'), 'SECURITY lists the game lag hook');
  assert.ok(security.includes('window.my_nick'), 'SECURITY lists the live nick hook');
  assert.ok(changelog.includes('## 6.69.0'), 'CHANGELOG has the 6.69.0 entry');
});
