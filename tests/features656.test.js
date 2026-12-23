'use strict';

// Round 6.56: real arena wall model, game rank, border pill, shot on best and
// background picker. Every test is offline: a stub DOM, mocked localStorage,
// a fake socket and a fake canvas. No real game or service is touched.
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

function live(app, x, y) {
  const self = { xx: x, yy: y, sc: 1, sct: 100, wang: 0, pts: [] };
  app.window.slither = self;
  app.window.slithers = [self];
  app.window.foods = [];
  app.window.playing = true;
  return { self: self, snakes: [self], foods: [], foodCount: 0 };
}

test('the userscript carries ' + VERSION + ' and exposes the arena, rank and background helpers', () => {
  assert.equal(VERSION, '6.59.0');
  assert.ok(source.includes('// @version      6.59.0'));
  assert.ok(source.includes('const VERSION = "6.59.0";'));
  assert.ok(meta.includes('// @version      6.59.0'));
  const app = boot();
  for (const name of [
    'arenaInfo', 'borderState', 'rankInfo', 'rankText',
    'applyBackground', 'bgColorValue', 'bgLabel', 'normBg', 'wallR',
  ]) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('arenaInfo reads the game arena center and dynamic border radius', () => {
  const app = boot();
  const { dbg } = app.hook;
  const fallback = dbg.arenaInfo(app.window);
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.cx, 0);
  assert.equal(fallback.cy, 0);
  assert.equal(fallback.r, 21600);
  app.window.grd = 16384;
  const start = dbg.arenaInfo(app.window);
  assert.equal(start.source, 'game');
  assert.equal(start.cx, 16384);
  assert.equal(start.cy, 16384);
  assert.ok(Math.abs(start.r - 16384 * 0.98) < 1e-9, 'missing flux_grd uses grd * 0.98');
  assert.equal(start.shrinking, false);
  app.window.flux_grd = 15000;
  app.window.real_flux_grd = 14000;
  const shrink = dbg.arenaInfo(app.window);
  assert.equal(shrink.r, 15000);
  assert.equal(shrink.real, 14000);
  assert.equal(shrink.shrinking, true);
  app.window.grd = 2147483647;
  assert.equal(dbg.arenaInfo(app.window).source, 'fallback', 'the sentinel grid size falls back');
});

test('perceive measures the wall from the real arena center and radius', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  app.window.grd = 16384;
  app.window.flux_grd = 16056;
  dbg.perceive(live(app, 16384, 16384));
  assert.equal(S.arenaCx, 16384);
  assert.equal(S.arenaCy, 16384);
  assert.equal(S.arenaR, 16056);
  assert.ok(Math.abs(S.wallDist - 16056) < 1e-6, 'the arena center is open water, got ' + S.wallDist);
  dbg.perceive(live(app, 16384 + 16056, 16384));
  assert.ok(Math.abs(S.wallDist) < 1e-6, 'the real border is at distance zero, got ' + S.wallDist);
  dbg.perceive(live(app, 16384 + 8000, 16384));
  assert.ok(Math.abs(S.wallDist - 8056) < 1e-6, 'halfway to the border, got ' + S.wallDist);
  app.window.flux_grd = 12000;
  dbg.perceive(live(app, 16384 + 8000, 16384));
  assert.ok(Math.abs(S.wallDist - 4000) < 1e-6, 'a shrinking border moves the wall closer, got ' + S.wallDist);
});

test('edge guard turns toward the real arena center and stops boost near the real border', () => {
  const app = boot();
  const { dbg, S, CFG } = app.hook;
  app.window.grd = 16384;
  app.window.flux_grd = 16056;
  dbg.perceive(live(app, 16384 + 16056 - 500, 16384));
  assert.equal(dbg.atEdge(), true, 'inside the last 6% of the real border');
  S.speed = 0.32;
  S.cursor = 0;
  S.want = 0;
  S.heads = [];
  S.prey = null;
  S.escDir = null;
  S.escAt = 0;
  dbg.plan();
  assert.equal(S.edge, true);
  const diff = Math.atan2(Math.sin(S.want - Math.PI), Math.cos(S.want - Math.PI));
  assert.ok(Math.abs(diff) < 0.01, 'the plan points at the real arena center, got ' + S.want);
  S.boosting = true;
  S.size = 1000;
  S.burstEnd = app.now() + 1000;
  CFG.boost = true;
  app.accel.length = 0;
  dbg.updateBoost(app.now());
  assert.equal(S.boosting, false, 'boost stops near the real border');
  assert.deepEqual(app.accel, [0]);
});

test('borderState shows the pill only after the dynamic border shrinks', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.borderState(app.window).code, 'off', 'no game arena means no pill');
  app.window.grd = 16384;
  app.window.flux_grd = 16056.32;
  app.window.real_flux_grd = 16056.32;
  assert.equal(dbg.borderState(app.window).code, 'off', 'the start radius hides the pill');
  app.window.flux_grd = 15800;
  app.window.real_flux_grd = 15000;
  const shrink = dbg.borderState(app.window);
  assert.equal(shrink.code, 'on');
  assert.equal(shrink.text, 'border 15.8k \u00b7 shrink');
  assert.equal(shrink.tone, 'warn');
  app.window.flux_grd = 15000;
  const small = dbg.borderState(app.window);
  assert.equal(small.text, 'border 15.0k');
  assert.equal(small.tone, 'warn');
  app.window.flux_grd = 10000;
  app.window.real_flux_grd = 10000;
  assert.equal(dbg.borderState(app.window).tone, 'bad', 'a small border turns red');
});

test('rankInfo and rankText prefer the game rank and total players', () => {
  const app = boot();
  const { dbg } = app.hook;
  const self = { sct: 120 };
  const list = [{ sct: 300 }, self, { sct: 40 }];
  app.window.playing = true;
  app.window.rank = 3;
  app.window.slither_count = 412;
  const game = dbg.rankInfo(app.window, self, list);
  assert.equal(game.rank, 3);
  assert.equal(game.total, 412);
  assert.equal(game.source, 'game');
  assert.equal(dbg.rankText(game), '#3 / 412');
  app.window.playing = false;
  const local = dbg.rankInfo(app.window, self, list);
  assert.equal(local.rank, 2);
  assert.equal(local.total, 0);
  assert.equal(local.source, 'local');
  assert.equal(dbg.rankText(local), '#2');
  app.window.playing = true;
  app.window.rank = 0;
  assert.equal(dbg.rankInfo(app.window, self, list).source, 'local', 'rank 0 falls back to the local count');
  assert.equal(dbg.rankText(dbg.rankInfo(app.window, null, [])), '\u2014');
});

test('the stats strip paints the game rank and total players', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  app.window.playing = true;
  app.window.rank = 3;
  app.window.slither_count = 412;
  app.window.slither = { sct: 120 };
  app.window.slithers = [{ sct: 300 }, app.window.slither, { sct: 40 }];
  app.paint();
  assert.equal(cells[4].children[1].textContent, '#3 / 412');
  assert.equal(cells[4].title, 'Rank 3 of 412 players');
  app.window.playing = false;
  app.paint();
  assert.equal(cells[4].children[1].textContent, '#2', 'without a game rank the local count is used');
  assert.equal(cells[4].title, 'Rank 2 (nearby snakes only)');
});

test('shot on best saves one PNG on a new best and nothing otherwise', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const shots = [];
  app.document.createElement = (tag) => {
    const el = makeElement(tag);
    if (tag === 'a') el.click = () => shots.push({ href: el.href, download: el.download });
    return el;
  };
  app.window.mc = { toDataURL: () => 'data:image/png;base64,AAA' };
  S.life.best = 1000;
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 2000;
  CFG.autoShotBest = true;
  assert.equal(dbg.finishRun(1000, 'enemy'), true);
  assert.equal(shots.length, 1, 'a new best saves one shot');
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 500;
  dbg.finishRun(2000, 'enemy');
  assert.equal(shots.length, 1, 'a run under the best saves nothing');
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 3000;
  CFG.autoShot = true;
  dbg.finishRun(3000, 'enemy');
  assert.equal(shots.length, 2, 'shot on death and shot on best share one shot');
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 4000;
  dbg.finishRun(4000, 'menu');
  assert.equal(shots.length, 2, 'leaving to the menu saves nothing');
  CFG.autoShot = false;
  CFG.autoShotBest = false;
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 5000;
  dbg.finishRun(5000, 'enemy');
  assert.equal(shots.length, 2, 'the row off saves nothing');
});

test('normBg, bgColorValue and bgLabel keep known colors and fall back to game', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.normBg('game'), 'game');
  assert.equal(dbg.normBg('black'), 'black');
  assert.equal(dbg.normBg('BLACK'), 'black');
  assert.equal(dbg.normBg('#123456'), '#123456');
  assert.equal(dbg.normBg('junk'), 'game');
  assert.equal(dbg.normBg(null), 'game');
  assert.equal(dbg.bgColorValue('game'), '');
  assert.equal(dbg.bgColorValue('black'), '#000000');
  assert.equal(dbg.bgColorValue('navy'), '#0b1a33');
  assert.equal(dbg.bgColorValue('#abcdef'), '#abcdef');
  assert.equal(dbg.bgLabel('game'), 'background game');
  assert.equal(dbg.bgLabel('moss'), 'background moss');
  assert.equal(dbg.bgLabel('junk'), 'background game');
});

test('config sanitize keeps a known background and drops junk', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ bg: 'black', autoShotBest: true }) });
  assert.equal(app.hook.CFG.bg, 'black');
  assert.equal(app.hook.CFG.autoShotBest, true);
  const junk = boot({ 'sl.ui': JSON.stringify({ bg: 'url(x)', autoShotBest: 'yes' }) });
  assert.equal(junk.hook.CFG.bg, 'game');
  assert.equal(junk.hook.CFG.autoShotBest, false);
  const hex = boot({ 'sl.ui': JSON.stringify({ bg: '#102030' }) });
  assert.equal(hex.hook.CFG.bg, '#102030');
});

test('applyBackground paints window.bgp2 and restores the game pattern', () => {
  const app = boot();
  const { dbg, CFG, S } = app.hook;
  const pattern = { pattern: true };
  app.window.bgp2 = pattern;
  CFG.bg = 'black';
  assert.equal(dbg.applyBackground(), '#000000');
  assert.equal(app.window.bgp2, '#000000');
  assert.equal(S.bgOrig, pattern, 'the game pattern is saved');
  CFG.bg = 'game';
  assert.equal(dbg.applyBackground(), '');
  assert.equal(app.window.bgp2, pattern, 'the game pattern comes back');
  assert.equal(S.bgOrig, null);
  app.window.bgp2 = null;
  CFG.bg = 'navy';
  dbg.applyBackground();
  assert.equal(app.window.bgp2, '#0b1a33');
  CFG.bg = 'game';
  dbg.applyBackground();
  assert.equal(app.window.bgp2, null, 'no saved pattern leaves the game background alone');
});

test('the background card sets the color and shows the label', () => {
  const app = boot();
  const { CFG, S } = app.hook;
  const pattern = { pattern: true };
  app.window.bgp2 = pattern;
  const line = body(app).children.find((el) => el.className === 'sob-skin-now' && el.textContent === 'background game');
  assert.ok(line, 'the background line exists');
  const black = button(app, 'black');
  const game = button(app, 'game');
  assert.ok(black && game, 'the background buttons exist');
  black.click();
  assert.equal(CFG.bg, 'black');
  assert.equal(app.window.bgp2, '#000000');
  assert.equal(line.textContent, 'background black');
  assert.equal(savedText(app), 'background black');
  assert.equal(black.className, 'sob-mini on');
  assert.equal(JSON.parse(app.store.get('sl.ui')).bg, 'black');
  game.click();
  assert.equal(CFG.bg, 'game');
  assert.equal(app.window.bgp2, pattern);
  assert.equal(line.textContent, 'background game');
  assert.equal(game.className, 'sob-mini on');
  assert.equal(S.bgOrig, null);
});

test('the shot on best row and background card are wired into the play tab', () => {
  const app = boot();
  const shotBest = row(app, 'shot on best');
  assert.ok(shotBest, 'the shot on best row exists');
  assert.equal(shotBest.getAttribute('data-tab'), 'play');
  assert.equal(shotBest.getAttribute('data-adv'), '1');
  shotBest._box.checked = true;
  for (const fn of shotBest._box.listeners.change || []) fn();
  assert.equal(app.hook.CFG.autoShotBest, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoShotBest, true);
  app.hook.CFG.autoShotBest = false;
  app.hook.dbg.syncPanel();
  assert.equal(shotBest._box.checked, false, 'syncPanel refreshes shot on best');
  const sub = body(app).children.find((el) => el.className === 'sob-sub' && el.textContent === 'background');
  assert.ok(sub, 'the background sub-header exists');
  assert.equal(sub.getAttribute('data-tab'), 'play');
  assert.equal(sub.getAttribute('data-adv'), '1');
  const bgRow = body(app).children.find((el) => el.className === 'sob-srv-row' && el.children.some((c) => c.textContent === 'slate'));
  assert.ok(bgRow, 'the background button row exists');
  for (const label of ['game', 'black', 'slate', 'navy', 'moss']) {
    const b = bgRow.children.find((c) => c.textContent === label);
    assert.ok(b, label + ' button exists');
    assert.equal(b.getAttribute('data-adv'), '1');
  }
  const border = body(app).children.find((el) => el.className === 'sob-diag').children.find((el) => el.textContent === 'border');
  assert.ok(border, 'the border pill exists in diagnostics');
  assert.equal(border.style.display, 'none', 'the border pill starts hidden');
});
