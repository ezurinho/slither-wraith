'use strict';

// Round 6.46: AFK reliability and live pace.
// - Background play: while the tab is hidden a Web Worker timer (or the game
//   WebSocket as a fallback) pumps the game loop (oef with no_raf) and ticks
//   the bot, so the snake keeps steering and rejoining in a hidden tab.
// - Net guard: when the game socket goes quiet for more than 250 ms, the bot
//   keeps a wider pad, stops boost and skips hunts and food clusters for 15 s.
// - Pace vs best: the best saved run keeps a 2 s length timeline in sl.pace and
//   a live run compares its length with it at the same elapsed time.
// Every test is offline: a stub DOM, mocked localStorage, a fake worker and a
// fake WebSocket. No real game or service is touched.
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
const DOT = '\u00b7';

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

function fakeWorkerFactory() {
  const workers = [];
  class FakeWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
      this.onmessage = null;
      this.onerror = null;
      workers.push(this);
    }
    terminate() { this.terminated = true; }
    tick() {
      if (!this.terminated && typeof this.onmessage === 'function') this.onmessage({ data: 0 });
    }
    fail() {
      if (!this.terminated && typeof this.onerror === 'function') this.onerror(new Error('worker failed'));
    }
  }
  return { FakeWorker, workers };
}

function fakeWs() {
  const listeners = {};
  return {
    listeners,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
    },
    emit(type) {
      (listeners[type] || []).slice().forEach((fn) => fn({ type: type }));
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
  const cleared = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  window.setAcceleration = function () {};
  if (opts.oef !== false) {
    window.no_raf = false;
    window.__pumped = 0;
    window.__noRafSeen = [];
    window.oef = function () {
      window.__pumped += 1;
      window.__noRafSeen.push(window.no_raf);
      if (opts.throwOef) throw new Error('oef failed');
    };
  }
  const navigator = { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
    performance: { now: () => nowMs },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn, ms) => {
      intervals.push({ fn: fn, ms: ms, active: true });
      return intervals.length;
    },
    clearInterval: (id) => {
      cleared.push(id);
      if (intervals[id - 1]) intervals[id - 1].active = false;
    },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    console,
  };
  if (opts.Worker) {
    sandbox.Worker = opts.Worker;
    sandbox.Blob = function (parts, init) { this.parts = parts; this.type = init && init.type; };
    sandbox.URL = { createObjectURL: () => 'blob:bg', revokeObjectURL() {} };
  }
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    intervals,
    cleared,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
    setHidden(v) {
      document.hidden = v;
      (docListeners.visibilitychange || []).forEach((fn) => fn({ type: 'visibilitychange' }));
    },
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function walk(el, cls, out) {
  out = out || [];
  if (!el || !el.children) return out;
  for (const c of el.children) {
    if (String(c.className).split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  }
  return out;
}
function row(app, label) {
  return panelBody(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
}
function pill(app, re) {
  const diag = panelBody(app).children.find((el) => el.className === 'sob-diag');
  return diag.children.find((el) => re.test(el.textContent));
}
function installWorld(app, cfg) {
  const o = cfg || {};
  const w = app.window;
  const selfPts = [];
  for (let i = 0; i < 20; i += 1) selfPts.push({ xx: 4000 - i * 8, yy: 4000 });
  w.slither = { xx: 4000, yy: 4000, sc: 1, sct: 20, wang: 0, pts: selfPts };
  const enemyPts = [];
  for (let i = 0; i < (o.enemyLen || 5); i += 1) enemyPts.push({ xx: 4300 - i * 8, yy: 4000 });
  const enemy = { xx: 4300, yy: 4000, sc: 1, sct: o.enemyLen || 5, wang: 0, pts: enemyPts };
  w.slithers = o.noEnemy ? [w.slither] : [w.slither, enemy];
  w.foods = [{ xx: 4050, yy: 4010, sz: 3 }, { xx: 3980, yy: 4020, sz: 1 }];
  w.foods_c = w.foods.length;
  w.playing = true;
  return w;
}

test('the userscript carries ' + VERSION + ' and exposes the AFK and pace helpers', () => {
  assert.equal(VERSION, '6.64.0');
  assert.ok(source.includes('// @version      6.64.0'));
  assert.ok(source.includes('const VERSION = "6.64.0";'));
  assert.ok(meta.includes('// @version      6.64.0'));
  const app = boot();
  const dbg = app.hook.dbg;
  for (const name of ['bgSupported', 'bgPump', 'bgReady', 'bgKick', 'startBg', 'stopBg', 'netOutage', 'netGuardStep', 'paceAt', 'paceDelta', 'paceLine', 'readPace', 'writePace', 'tick']) {
    assert.equal(typeof dbg[name], 'function', 'missing helper ' + name);
  }
  assert.equal(app.bootOk, VERSION);
  assert.equal(app.hook.CFG.bgPlay, true, 'background play is on by default');
  assert.equal(app.hook.CFG.netGuard, true, 'net guard is on by default');
  assert.ok(source.includes('const BG_MS = 30;'));
  assert.ok(source.includes('const NET_LIMIT_MS = 250;'));
  assert.ok(source.includes('const NET_HOLD_MS = 15000;'));
  assert.ok(source.includes('const PACE_KEY = "sl.pace";'));
  assert.ok(source.includes('function tick() {'));
  assert.ok(source.includes('function frame() {\n    requestAnimationFrame(frame);\n    safeTick();\n  }'));
  assert.match(source, /\.sob-pace\.down b\{color:var\(--bad/);
});

test('bgSupported and bgPump call the game loop with no_raf set and restore it', () => {
  const app = boot();
  const { bgSupported, bgPump } = app.hook.dbg;
  assert.equal(bgSupported(null), false);
  assert.equal(bgSupported({}), false);
  assert.equal(bgSupported({ oef() {}, no_raf: false }), true);
  assert.equal(bgSupported({ oef() {}, no_raf: 0 }), false, 'no_raf must be a boolean');

  const calls = [];
  const win = {
    no_raf: false,
    oef() {
      calls.push({ noRaf: this.no_raf });
      if (this.throwNow) throw new Error('boom');
    },
  };
  assert.equal(bgPump(win), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].noRaf, true, 'no_raf is set while oef runs so no second rAF chain starts');
  assert.equal(win.no_raf, false, 'no_raf is restored after the pump');

  win.no_raf = true;
  assert.equal(bgPump(win), true);
  assert.equal(win.no_raf, true, 'a previous true value is restored too');

  win.no_raf = false;
  win.throwNow = true;
  assert.equal(bgPump(win), false, 'a throwing game loop fails closed');
  assert.equal(win.no_raf, false, 'no_raf is restored after a throw');
});

test('background play pumps the game loop from a worker while the tab is hidden', () => {
  const fake = fakeWorkerFactory();
  const app = boot({}, { Worker: fake.FakeWorker });
  const { S, dbg } = app.hook;
  installWorld(app);
  app.setNow(10000);
  app.setHidden(true);
  assert.equal(fake.workers.length, 1, 'hiding the tab starts one worker');
  assert.match(String(fake.workers[0].url), /^blob:/);
  assert.equal(fake.workers[0].terminated, false);
  assert.equal(app.window.__pumped, 0, 'no pump until a worker tick arrives');

  fake.workers[0].tick();
  assert.equal(app.window.__pumped, 1, 'the worker tick calls the game loop');
  assert.deepEqual(app.window.__noRafSeen, [true], 'the game loop saw no_raf true');
  assert.equal(app.window.no_raf, false, 'no_raf is restored after the tick');
  assert.equal(S.bgFrames, 1, 'the pumped frame is counted');
  assert.equal(S.bgAt, 10000);
  assert.equal(S.alive, true, 'the bot perceived and started a run while hidden');
  assert.equal(S.runOpen, true);
  assert.notEqual(S.state, 'OFF', 'the bot is not paused while hidden');

  fake.workers[0].tick();
  assert.equal(S.bgFrames, 1, 'two ticks in the same millisecond are deduped');
  app.advance(20);
  fake.workers[0].tick();
  assert.equal(S.bgFrames, 2, 'a later tick pumps again');
  assert.equal(app.window.__pumped, 2);

  app.hook.CFG.enabled = false;
  app.advance(50);
  fake.workers[0].tick();
  assert.equal(S.bgFrames, 2, 'a stopped bot does not pump the game');
  app.hook.CFG.enabled = true;

  S.halted = true;
  app.advance(50);
  fake.workers[0].tick();
  assert.equal(S.bgFrames, 2, 'a halted loop does not pump the game');
  S.halted = false;

  app.setHidden(false);
  assert.equal(fake.workers[0].terminated, true, 'showing the tab stops the worker');
  app.advance(50);
  fake.workers[0].tick();
  assert.equal(S.bgFrames, 2, 'a visible tab uses requestAnimationFrame only');
});

test('background play falls back to a timer and to WebSocket messages when no worker exists', () => {
  const app = boot({}, {});
  const { S } = app.hook;
  installWorld(app);
  app.setNow(20000);
  app.setHidden(true);
  const bg = app.intervals.find((i) => i.ms === 30 && i.active);
  assert.ok(bg, 'without Worker a 30 ms interval drives the tick');
  bg.fn();
  assert.equal(app.window.__pumped, 1);
  assert.equal(S.bgFrames, 1);

  const ws = fakeWs();
  app.window.ws = ws;
  app.advance(30);
  bg.fn();
  assert.equal(S.bgFrames, 2);
  assert.equal(ws.listeners.message.length, 2, 'the hidden tab listens to game socket messages as a fallback');

  app.advance(30);
  ws.emit('message');
  assert.equal(S.bgFrames, 3, 'a socket message drives a pump too');

  app.setHidden(false);
  assert.equal(bg.active, false, 'showing the tab clears the fallback timer');
  assert.equal(ws.listeners.message.length, 1, 'the background socket listener is removed when visible');
});

test('background play stays off when the game has no oef loop or the row is off', () => {
  const fake = fakeWorkerFactory();
  const app = boot({}, { Worker: fake.FakeWorker, oef: false });
  installWorld(app);
  const { CFG, S, dbg } = app.hook;
  app.setHidden(true);
  assert.equal(dbg.bgReady(), false, 'no oef loop means no background play');
  assert.equal(fake.workers.length, 0, 'no worker starts without the game loop');
  assert.equal(dbg.bgKick(), false);
  assert.equal(S.state, 'STARTING');
  app.setHidden(false);

  const app2 = boot({}, { Worker: fakeWorkerFactory().FakeWorker });
  installWorld(app2);
  const r = row(app2, 'background play');
  assert.ok(r, 'the background play row exists');
  r._box.checked = false;
  for (const fn of r._box.listeners.change || []) fn();
  assert.equal(app2.hook.CFG.bgPlay, false);
  assert.equal(JSON.parse(app2.store.get('sl.ui')).bgPlay, false, 'the choice is saved');
  app2.setHidden(true);
  assert.equal(app2.hook.dbg.bgKick(), false, 'the row turns the pump off');
});

test('a worker that fails to load falls back to the timer without a loop', () => {
  const fake = fakeWorkerFactory();
  const app = boot({}, { Worker: fake.FakeWorker });
  installWorld(app);
  app.setNow(30000);
  app.setHidden(true);
  fake.workers[0].fail();
  assert.equal(fake.workers[0].terminated, true, 'the failed worker is dropped');
  const bg = app.intervals.find((i) => i.ms === 30 && i.active);
  assert.ok(bg, 'the fallback timer takes over');
  app.advance(30);
  bg.fn();
  assert.equal(app.hook.S.bgFrames, 1);
  assert.equal(fake.workers.length, 1, 'the broken worker is not rebuilt on every tick');
});

test('the diagnostics pill shows the pumped frames for 30 s after hiding ends', () => {
  const app = boot();
  const { S } = app.hook;
  app.setNow(40000);
  S.bgFrames = 0;
  S.bgAt = 0;
  const d = pill(app, /^bg play/);
  assert.ok(d, 'the bg play pill exists');
  app.paint();
  assert.equal(d.style.display, 'none', 'hidden with no pumped frames');

  S.bgFrames = 42;
  S.bgAt = 40000;
  app.paint();
  assert.notEqual(d.style.display, 'none');
  assert.equal(d.textContent, 'bg play ' + DOT + ' 42');
  assert.equal(d.className, 'ok');

  app.setNow(40000 + 29999);
  app.paint();
  assert.notEqual(d.style.display, 'none', 'still shown just under 30 s');

  app.setNow(40000 + 30001);
  app.paint();
  assert.equal(d.style.display, 'none', 'hidden after 30 s');
});

test('net guard helpers flag silence past the limit and hold for the window', () => {
  const app = boot();
  const { netOutage, netGuardStep } = app.hook.dbg;
  assert.equal(netOutage(1000, 900, 250), false);
  assert.equal(netOutage(1250, 1000, 250), false);
  assert.equal(netOutage(1251, 1000, 250), true);
  assert.equal(netOutage(5000, 0, 250), false, 'no socket yet is never an outage');
  assert.equal(netOutage(NaN, 1000, 250), false);
  assert.equal(netOutage(1040, 1000, 10), false, 'the limit has a floor of 50 ms');
  assert.equal(netOutage(1060, 1000, 10), true);

  const quiet = netGuardStep(1000, 900, 0, 250, 15000);
  assert.equal(quiet.outage, false);
  assert.equal(quiet.until, 0);
  assert.equal(quiet.active, false);
  const hit = netGuardStep(1300, 900, 0, 250, 15000);
  assert.equal(hit.outage, true);
  assert.equal(hit.until, 16300);
  assert.equal(hit.active, true);
  const held = netGuardStep(5000, 4950, 16300, 250, 15000);
  assert.equal(held.outage, false);
  assert.equal(held.until, 16300, 'messages back do not clear the hold early');
  assert.equal(held.active, true);
  const done = netGuardStep(16301, 16300, 16300, 250, 15000);
  assert.equal(done.active, false, 'the hold ends when the clock passes until');
});

test('net guard grows the pad, stops boost and shows its pill when the socket is quiet', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  installWorld(app);
  app.setNow(10000);
  const ws = fakeWs();
  app.window.ws = ws;
  S.alive = false;
  dbg.tick();
  assert.equal(S.wsRef, ws, 'the game socket is hooked');
  assert.equal(S.wsAt, 10000);
  assert.equal(S.alive, true);
  assert.equal(S.netLag, false);

  app.advance(5000);
  dbg.tick();
  assert.equal(S.netLag, true, 'five seconds of socket silence arms the net guard');
  assert.equal(S.netUntil, 15000 + 15000);
  S.lagging = false;
  const padLag = dbg.ownPad();
  S.netLag = false;
  const padBase = dbg.ownPad();
  S.netLag = true;
  assert.ok(padLag > padBase * 1.2 && padLag < padBase * 1.3, 'pad grows about a quarter: ' + padBase + ' -> ' + padLag);

  S.boosting = true;
  app.window.setAcceleration = (v) => { S.accel = v; };
  dbg.updateBoost(app.now());
  assert.equal(S.boosting, false, 'boost stops under net guard');
  assert.equal(S.accel, 0);

  CFG.hunt = true;
  CFG.huntAssist = true;
  CFG.clusterFeed = true;
  S.netLag = true;
  dbg.plan();
  assert.equal(S.huntTip, null, 'hunt assist is off under net guard');
  assert.equal(S.hunt.length, 0, 'hunt targets are empty under net guard');
  assert.equal(S.cluster, null, 'food clusters are off under net guard');
  assert.equal(S.prey, null, 'prey is dropped under net guard');

  app.paint();
  const d = pill(app, /^net guard$/);
  assert.ok(d, 'the net guard pill exists');
  assert.notEqual(d.style.display, 'none');
  assert.equal(d.className, 'warn');

  app.advance(100);
  ws.emit('message');
  assert.equal(S.wsAt, app.now(), 'a socket message refreshes the last message time');
  app.advance(30000);
  ws.emit('message');
  dbg.tick();
  assert.equal(S.netLag, false, 'the guard clears after the hold and fresh data');
  app.paint();
  assert.equal(d.style.display, 'none');
});

test('the net guard row turns the guard off and after an outage the plan returns to normal', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  installWorld(app);
  app.setNow(10000);
  const ws = fakeWs();
  app.window.ws = ws;
  dbg.tick();
  app.advance(2000);
  dbg.tick();
  assert.equal(S.netLag, true);

  const r = row(app, 'net guard');
  assert.ok(r, 'the net guard row exists');
  r._box.checked = false;
  for (const fn of r._box.listeners.change || []) fn();
  assert.equal(CFG.netGuard, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).netGuard, false, 'the choice is saved');
  dbg.tick();
  assert.equal(S.netLag, false, 'the row turns the guard off');

  CFG.netGuard = true;
  app.advance(20000);
  ws.emit('message');
  dbg.tick();
  assert.equal(S.netLag, false, 'fresh socket messages keep the guard off after the hold');
  assert.equal(dbg.paceAt([[0, 100], [1000, 200]], 500), 150);
});

test('paceAt, paceDelta and paceLine compare a live length with the best timeline', () => {
  const app = boot();
  const { paceAt, paceDelta, paceLine } = app.hook.dbg;
  const pts = [[0, 100], [10000, 1100], [20000, 2100]];
  assert.equal(paceAt(pts, 0), 100);
  assert.equal(paceAt(pts, 5000), 600);
  assert.equal(paceAt(pts, 15000), 1600);
  assert.equal(paceAt(pts, 25000), 2100, 'after the last sample the line stays flat');
  assert.equal(paceAt(pts, -5), 100, 'negative time clamps to the first sample');
  assert.equal(paceAt([], 1000), null);
  assert.equal(paceAt(null, 1000), null);

  const best = { len: 2100, ms: 20000, pts: pts };
  assert.equal(paceDelta(1500, 10000, best), 400);
  assert.equal(paceDelta(1200, 10000, best), 100);
  assert.equal(paceDelta(500, 10000, best), -600);
  assert.equal(paceDelta(1500, 10000, null), null);
  assert.equal(paceDelta(1500, 10000, { len: 100, pts: [[0, 100]] }), null, 'a one-point timeline is not a race');

  assert.equal(paceLine(null), 'pace \u2014');
  assert.equal(paceLine(NaN), 'pace \u2014');
  assert.equal(paceLine(0), 'pace even');
  assert.equal(paceLine(400), 'pace +400 vs best');
  assert.equal(paceLine(-80), 'pace -80 vs best');
  assert.equal(paceLine(1200), 'pace +1,200 vs best');
});

test('readPace and writePace keep a clean timeline and drop junk', () => {
  const app = boot();
  const { readPace, writePace } = app.hook.dbg;
  assert.equal(readPace(), null);
  const rec = { len: 2000, ms: 20000, pts: [[0, 100], [10000, 1100], [20000, 2000]] };
  writePace(rec);
  assert.deepEqual(JSON.parse(JSON.stringify(readPace())), rec);
  assert.deepEqual(JSON.parse(app.store.get('sl.pace')), rec);
  writePace(null);
  assert.equal(app.store.has('sl.pace'), false);

  app.store.set('sl.pace', '{bad json');
  assert.equal(readPace(), null);
  app.store.set('sl.pace', JSON.stringify({ len: 100, ms: 1000, pts: [[0, 50]] }));
  assert.equal(readPace(), null, 'fewer than two points is no timeline');
  app.store.set('sl.pace', JSON.stringify({
    len: 900,
    ms: 9000,
    pts: [[9000, 900], ['x', 1], [0, 100], [-5, 5], [2000, 300], [2000, 300]],
  }));
  const cleaned = readPace();
  assert.equal(cleaned.len, 900);
  assert.deepEqual(JSON.parse(JSON.stringify(cleaned.pts)), [[0, 100], [2000, 300], [9000, 900]], 'junk points are dropped and times sorted');
});

test('finishRun saves the timeline on a new best and reset lifetime clears it', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  S.daily = { days: {} };
  S.life = { runs: 0, best: 2000, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } };
  S.pace = null;
  S.pacePts = [];
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 500;
  dbg.finishRun(8000, 'enemy');
  assert.equal(app.store.has('sl.pace'), false, 'a run below the lifetime best does not touch the timeline');

  S.life = { runs: 1, best: 2000, ms: 8000, kills: 0, causes: { wall: 1, enemy: 0, menu: 0 } };
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 3000;
  S.pacePts = [[0, 100], [10000, 1100], [20000, 2400]];
  dbg.finishRun(25000, 'enemy');
  const saved = JSON.parse(app.store.get('sl.pace'));
  assert.equal(saved.len, 3000);
  assert.equal(saved.ms, 25000);
  assert.deepEqual(saved.pts, [[0, 100], [10000, 1100], [20000, 2400], [25000, 3000]], 'the run end is the last point');
  assert.equal(S.pace.len, 3000);

  const clear = walk(panelBody(app), 'sob-mini').find((c) => c.textContent === 'reset lifetime');
  assert.ok(clear, 'reset lifetime button exists');
  clear.click();
  assert.equal(S.pace, null, 'reset lifetime drops the pace reference');
  assert.equal(app.store.has('sl.pace'), false);
});

test('the session card shows pace vs best for the open run and the empty state otherwise', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const best = { len: 2000, ms: 20000, pts: [[0, 100], [10000, 1100], [20000, 2000]] };
  S.pace = best;
  S.runOpen = true;
  S.runStartAt = app.now() - 10000;
  S.size = 1500;
  app.paint();
  const line = walk(app.panel, 'sob-pace')[0];
  assert.ok(line, 'the pace line lives in the session card');
  assert.equal(line.children[0].textContent, 'pace +400 vs best');
  assert.match(line.className, /\bup\b/);
  assert.equal(line.getAttribute('data-delta'), '400');
  assert.equal(line.getAttribute('data-best'), '2000');

  S.size = 500;
  app.paint();
  assert.equal(line.children[0].textContent, 'pace -600 vs best');
  assert.match(line.className, /\bdown\b/);

  S.size = 1100;
  app.paint();
  assert.equal(line.children[0].textContent, 'pace even');
  assert.equal(line.className, 'sob-kpm sob-pace');

  S.runOpen = false;
  app.paint();
  assert.equal(line.children[0].textContent, 'pace \u2014');
  assert.equal(line.getAttribute('data-delta'), '');
  assert.equal(line.getAttribute('data-best'), '2000');

  S.pace = null;
  S.runOpen = true;
  app.paint();
  assert.equal(line.children[0].textContent, 'pace \u2014');
  assert.equal(line.getAttribute('data-best'), '');
});

test('tick records pace samples every 2 s and paint keeps the row in the stats tab', () => {
  const app = boot();
  const { S, dbg, CFG } = app.hook;
  installWorld(app);
  app.setNow(10000);
  S.pacePts = [];
  S.alive = false;
  dbg.tick();
  assert.equal(S.runOpen, true);
  assert.ok(S.pacePts.length >= 1, 'the first sample lands on spawn');
  assert.equal(S.pacePts[0][0], 0);
  const n0 = S.pacePts.length;
  app.advance(500);
  dbg.tick();
  assert.equal(S.pacePts.length, n0, 'no new sample before 2 s');
  app.advance(2000);
  dbg.tick();
  assert.equal(S.pacePts.length, n0 + 1, 'a new sample after 2 s');
  assert.ok(S.pacePts[n0][0] >= 2000);

  const body = panelBody(app);
  const line = walk(app.panel, 'sob-pace')[0];
  assert.ok(body.children.includes(line), 'the pace line is a direct child of the panel body');
  assert.equal(line.getAttribute('data-tab'), 'stats');
  assert.ok(!line.hasAttribute('data-adv'), 'the pace line stays visible in simple mode');

  const playRows = panelBody(app).children.filter((el) => el && el._box).map((el) => el.children.map((c) => c.textContent).join(' ').trim());
  assert.ok(playRows.includes('background play'), 'background play row is in the play tab');
  assert.ok(playRows.includes('net guard'), 'net guard row is in the play tab');
  const bgRow = row(app, 'background play');
  const netRow = row(app, 'net guard');
  assert.ok(bgRow && netRow, 'both rows exist');
  bgRow._box.checked = false;
  for (const fn of bgRow._box.listeners.change || []) fn();
  assert.equal(CFG.bgPlay, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).bgPlay, false, 'the choice is saved');
  netRow._box.checked = false;
  for (const fn of netRow._box.listeners.change || []) fn();
  assert.equal(CFG.netGuard, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).netGuard, false, 'the choice is saved');
  const reset = panelBody(app).children.find((el) => el.className.includes('sob-btn') && el.textContent === 'reset defaults');
  assert.ok(reset, 'reset defaults button exists');
  reset.click();
  assert.equal(CFG.bgPlay, true, 'reset defaults turns background play back on');
  assert.equal(CFG.netGuard, true, 'reset defaults turns net guard back on');
  assert.equal(bgRow._box.checked, true, 'syncPanel refreshes the background play row');
  assert.equal(netRow._box.checked, true, 'syncPanel refreshes the net guard row');
});
