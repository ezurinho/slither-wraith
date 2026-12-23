'use strict';

// Round 6.48: AFK recovery and small fixes.
// - Auto reconnect: when the game socket closes while the bot is live, the
//   game leaves the page frozen (menu hidden, Play button disabled). The bot
//   calls the game connect() again after 1.5-3 s, at most 3 tries in a minute.
// - Keep awake: optional screen wake lock while the bot runs; released when
//   the tab is hidden, the bot stops or the row is turned off.
// - Fixes: start after a tilt or loop cap halt keeps the daily budget; the
//   main button reads start while halted; daily history keeps 60 days; join
//   timings, idle chance and the new toggles are sanitized; sl.sess junk is
//   clamped; the debug log() calls write into the F6 log.
// Every test is offline: a stub DOM, mocked localStorage, a fake socket and a
// fake wake lock. No real game or service is touched.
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
    replaceChildren() {
      this.children = [];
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

function fakeWs() {
  const listeners = {};
  return {
    readyState: 1,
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
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  window.setAcceleration = function () {};
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  const navigator = opts.navigator || { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
    performance: { now: () => nowMs },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn, ms) => {
      intervals.push({ fn: fn, ms: ms, active: true });
      return intervals.length;
    },
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    intervals,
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
function installWorld(app) {
  const w = app.window;
  const selfPts = [];
  for (let i = 0; i < 20; i += 1) selfPts.push({ xx: 4000 - i * 8, yy: 4000 });
  w.slither = { xx: 4000, yy: 4000, sc: 1, sct: 20, wang: 0, pts: selfPts };
  w.slithers = [w.slither];
  w.foods = [{ xx: 4050, yy: 4010, sz: 3 }, { xx: 3980, yy: 4020, sz: 1 }];
  w.foods_c = w.foods.length;
  w.playing = true;
  w.connected = true;
  w.connecting = false;
  w.dead_mtm = -1;
  return w;
}
function dayKeyNow() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

test('the userscript carries ' + VERSION + ' and exposes the reconnect and wake helpers', () => {
  assert.equal(VERSION, '6.55.0');
  assert.ok(source.includes('// @version      6.55.0'));
  assert.ok(source.includes('const VERSION = "6.55.0";'));
  assert.ok(meta.includes('// @version      6.55.0'));
  const app = boot();
  const dbg = app.hook.dbg;
  for (const name of ['reconnectNeeded', 'reconnectState', 'reconnectTick', 'wakeSupported', 'wakeWanted', 'wakeHeld', 'wakeState', 'syncWake', 'releaseWake', 'toggleBot', 'readBudget', 'flushBudget']) {
    assert.equal(typeof dbg[name], 'function', 'missing helper ' + name);
  }
  assert.equal(app.bootOk, VERSION);
  assert.equal(app.hook.CFG.autoReconnect, true, 'auto reconnect is on by default');
  assert.equal(app.hook.CFG.keepAwake, false, 'keep awake is off by default');
  assert.ok(source.includes('const RECONNECT_MAX_TRIES = 3;'));
  assert.ok(source.includes('const RECONNECT_WINDOW_MS = 60000;'));
  assert.ok(source.includes('function reconnectTick(t) {'));
  assert.ok(source.includes('function syncWake() {'));
  assert.ok(source.includes('const RECONNECT_MIN_MS = 1500;'));
  assert.ok(source.includes('const RECONNECT_MAX_MS = 3000;'));
});

test('reconnectNeeded only fires on a closed live socket with no menu and no connect in flight', () => {
  const app = boot();
  const { reconnectNeeded } = app.hook.dbg;
  const win = { connect() {}, playing: false, connected: false, connecting: false, dead_mtm: -1 };
  const st = { wasLive: true, wsClosed: true };
  assert.equal(reconnectNeeded(win, st), true);
  assert.equal(reconnectNeeded(null, st), false);
  assert.equal(reconnectNeeded({ playing: false, connected: false, connecting: false, dead_mtm: -1 }, st), false, 'no connect() means no reconnect');
  assert.equal(reconnectNeeded(Object.assign({}, win, { playing: true }), st), false, 'still live');
  assert.equal(reconnectNeeded(Object.assign({}, win, { playing: undefined }), st), false, 'unknown playing state fails closed');
  assert.equal(reconnectNeeded(Object.assign({}, win, { connected: true }), st), false, 'still connected');
  assert.equal(reconnectNeeded(Object.assign({}, win, { connecting: true }), st), false, 'connect already in flight');
  assert.equal(reconnectNeeded(Object.assign({}, win, { dead_mtm: 123 }), st), false, 'death menu owns the restart');
  assert.equal(reconnectNeeded(Object.assign({}, win, { dead_mtm: undefined }), st), false, 'unknown dead timer fails closed');
  assert.equal(reconnectNeeded(win, { wasLive: false, wsClosed: true }), false, 'never live');
  assert.equal(reconnectNeeded(win, { wasLive: true, wsClosed: false }), false, 'socket still open');
  assert.equal(reconnectNeeded(win, null), false);
});

test('reconnectState words the wait, the try and the give-up states', () => {
  const app = boot();
  const { reconnectState } = app.hook.dbg;
  assert.deepEqual(JSON.parse(JSON.stringify(reconnectState(null, 1000))), { code: 'idle', text: '', tone: 'off' });
  assert.equal(reconnectState({ enabled: false, at: 5000 }, 1000).code, 'idle');
  assert.equal(reconnectState({ live: true, at: 5000 }, 1000).code, 'idle');
  const wait = reconnectState({ enabled: true, live: false, at: 2500, tries: 0 }, 1000);
  assert.equal(wait.code, 'wait');
  assert.equal(wait.text, 'reconnect in 1.5 s');
  assert.equal(wait.tone, 'warn');
  const try1 = reconnectState({ enabled: true, live: false, at: 0, tries: 2, doneAt: 9000 }, 10000);
  assert.equal(try1.code, 'try');
  assert.equal(try1.text, 'reconnect try 2');
  assert.equal(try1.tone, 'warn');
  assert.equal(reconnectState({ enabled: true, live: false, at: 0, tries: 2, doneAt: 9000 }, 20000).code, 'idle', 'the try pill ends after 10 s');
  const failed = reconnectState({ enabled: true, live: false, gaveUp: true }, 1000);
  assert.equal(failed.code, 'failed');
  assert.equal(failed.text, 'reconnect failed');
  assert.equal(failed.tone, 'bad');
});

test('a dropped live socket schedules connect() and the pill shows the wait and the try', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; w.connecting = true; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  assert.equal(S.wsRef, ws);
  assert.equal(S.wsLive, true, 'the socket is live while playing');
  assert.equal(S.wsClosed, false);

  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  assert.equal(S.wsClosed, true, 'the close event marks the live socket closed');
  app.advance(10);
  dbg.tick();
  assert.equal(w.connects, 0, 'connect is not called at once');
  assert.ok(S.reconnectAt >= app.now() + 1500 && S.reconnectAt <= app.now() + 3000, 'a 1.5-3 s wait is armed');
  assert.equal(S.joinAt, 0, 'auto join stands down while reconnecting');
  app.paint();
  const d = pill(app, /^reconnect/);
  assert.ok(d, 'the reconnect pill exists');
  assert.notEqual(d.style.display, 'none');
  assert.match(d.textContent, /^reconnect in \d\.\d s$/);
  assert.equal(d.className, 'warn');

  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(w.connects, 1, 'connect() is called when the wait ends');
  assert.equal(S.reconnectTries, 1);
  assert.equal(S.reconnectCount, 1);
  assert.equal(S.reconnectAt, 0);
  assert.equal(S.wsClosed, true, 'the closed socket stays marked until the game is live');
  app.paint();
  assert.equal(d.textContent, 'reconnect try 1');
  assert.equal(d.className, 'warn');

  const ws2 = fakeWs();
  w.ws = ws2; w.playing = true; w.connected = true; w.connecting = false;
  app.advance(500);
  dbg.tick();
  assert.equal(S.wsLive, true, 'the new socket is live');
  assert.equal(S.wsClosed, false, 'a live game clears the closed mark');
  assert.equal(S.reconnectTries, 0, 'a live game resets the try count');
  assert.equal(S.reconnectGaveUp, false);
  app.paint();
  assert.equal(d.style.display, 'none', 'the pill hides once the game is live');
  assert.ok(S.log.some((e) => e && /auto reconnect: called connect \(try 1\)/.test(e.msg || '')), 'the reconnect is in the F6 log');
});

test('auto reconnect stays off for deaths, menus, stopped bots, halts and the row off', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  const liveAgain = () => {
    w.playing = true; w.connected = true; w.connecting = false; w.dead_mtm = -1; ws.readyState = 1;
    app.advance(10);
    dbg.tick();
  };
  const drop = () => {
    w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
    ws.emit('close');
    S.reconnectAt = 0;
    app.advance(10);
    dbg.tick();
  };

  w.playing = false; w.connected = false; w.dead_mtm = Date.now(); ws.emit('close');
  app.advance(10);
  dbg.tick();
  assert.equal(S.reconnectAt, 0, 'a normal death leaves the menu to auto join');

  liveAgain();
  w.playing = false; w.connected = false; w.connecting = true; w.dead_mtm = -1; ws.emit('close');
  app.advance(10);
  dbg.tick();
  assert.equal(S.reconnectAt, 0, 'no reconnect while the game is already connecting');
  w.connecting = false;

  liveAgain();
  CFG.autoReconnect = false;
  drop();
  assert.equal(S.reconnectAt, 0, 'the auto reconnect row turns it off');
  CFG.autoReconnect = true;

  liveAgain();
  CFG.enabled = false;
  drop();
  assert.equal(S.reconnectAt, 0, 'a stopped bot does not reconnect');
  CFG.enabled = true;

  liveAgain();
  S.halted = true;
  drop();
  assert.equal(S.reconnectAt, 0, 'a halted bot does not reconnect');
  S.halted = false;

  liveAgain();
  const savedConnect = w.connect;
  w.connect = undefined;
  drop();
  assert.equal(S.reconnectAt, 0, 'no game connect() means no reconnect');
  w.connect = savedConnect;

  const menuApp = boot({}, { elements: { playh: { querySelector: () => ({ disabled: false }) } } });
  const mw = installWorld(menuApp);
  mw.connects = 0;
  mw.connect = () => { mw.connects += 1; };
  const mws = fakeWs();
  mw.ws = mws;
  menuApp.setNow(10000);
  menuApp.hook.dbg.tick();
  mw.playing = false; mw.connected = false; mw.connecting = false; mw.dead_mtm = -1; mws.readyState = 3;
  mws.emit('close');
  menuApp.advance(10);
  menuApp.hook.dbg.tick();
  assert.equal(menuApp.hook.S.reconnectAt, 0, 'an enabled Play button means the menu owns the restart');
  assert.equal(mw.connects, 0);
});

test('auto reconnect gives up after three tries and resets on a live game or start', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; w.connecting = true; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  app.advance(10);
  dbg.tick();
  for (let i = 1; i <= 3; i += 1) {
    assert.ok(S.reconnectAt > 0, 'try ' + i + ' is scheduled');
    app.setNow(S.reconnectAt);
    dbg.tick();
    assert.equal(w.connects, i, 'connect called for try ' + i);
    assert.equal(S.reconnectTries, i);
    w.connecting = false; w.playing = false; w.connected = false; w.dead_mtm = -1;
    S.wsClosed = true;
    S.reconnectAt = 0;
    app.advance(10);
    dbg.tick();
  }
  assert.equal(S.reconnectGaveUp, true, 'three failed tries stop the loop');
  assert.equal(S.reconnectAt, 0);
  assert.equal(w.connects, 3);
  app.paint();
  const d = pill(app, /^reconnect/);
  assert.equal(d.textContent, 'reconnect failed');
  assert.equal(d.className, 'bad');

  w.playing = true; w.connected = true; w.connecting = false;
  app.advance(10);
  dbg.tick();
  assert.equal(S.reconnectGaveUp, false, 'a live game clears the give-up flag');
  assert.equal(S.reconnectTries, 0);
  app.paint();
  assert.equal(d.style.display, 'none');

  // Start after a give-up clears the flag too.
  S.reconnectGaveUp = true;
  S.halted = true;
  S.state = 'TILT';
  dbg.toggleBot();
  assert.equal(S.reconnectGaveUp, false, 'start clears the give-up flag');
});

test('reconnect tries reset after the 60 s window', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; w.connecting = true; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  app.advance(10);
  dbg.tick();
  for (let i = 1; i <= 2; i += 1) {
    app.setNow(S.reconnectAt);
    dbg.tick();
    w.connecting = false; w.playing = false; w.connected = false; w.dead_mtm = -1;
    S.wsClosed = true;
    S.reconnectAt = 0;
    app.advance(10);
    dbg.tick();
  }
  assert.equal(S.reconnectTries, 2);
  app.advance(61000);
  S.wsClosed = true;
  S.reconnectAt = 0;
  dbg.tick();
  assert.equal(S.reconnectTries, 0, 'a new minute resets the try count');
  assert.ok(S.reconnectAt > 0, 'a new try is scheduled');
  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(S.reconnectTries, 1);
  assert.equal(w.connects, 3);
});

test('start after a tilt or loop cap halt keeps the daily budget and clears the right counter', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  const key = dayKeyNow();
  const setBudget = () => app.store.set('sl.sess', JSON.stringify({ d: key, ms: 120000, cap: 600000 }));
  const budget = () => JSON.parse(app.store.get('sl.sess'));

  setBudget();
  S.halted = true; S.state = 'TILT'; S.tiltStreak = 4; CFG.enabled = true;
  dbg.toggleBot();
  assert.equal(S.halted, false);
  assert.equal(S.tiltStreak, 0, 'the tilt streak clears');
  assert.equal(CFG.enabled, true, 'the bot stays on');
  assert.equal(budget().ms, 120000, 'the tilt halt keeps the play budget');
  assert.equal(budget().cap, 600000);

  setBudget();
  S.halted = true; S.state = 'LOOPS'; S.loops = 3; CFG.enabled = true;
  dbg.toggleBot();
  assert.equal(S.halted, false);
  assert.equal(S.loops, 0, 'the loop cap halt resets the loop count');
  assert.equal(budget().ms, 120000, 'the loop cap halt keeps the play budget');

  setBudget();
  S.halted = true; S.state = 'CAP'; CFG.enabled = true;
  dbg.toggleBot();
  assert.equal(S.halted, false);
  assert.equal(budget().ms, 120000, 'the size cap halt keeps the play budget');

  setBudget();
  S.halted = true; S.state = 'DONE'; CFG.enabled = true;
  dbg.toggleBot();
  assert.equal(S.halted, false);
  assert.equal(budget().ms, 0, 'the daily budget halt clears today');
  assert.equal(budget().cap, 0);

  CFG.enabled = true; S.halted = false;
  app.paint();
  const btn = panelBody(app).children[0];
  assert.equal(btn.textContent, 'stop', 'a running bot reads stop');
  btn.click();
  assert.equal(CFG.enabled, false, 'clicking stop turns the bot off');
  app.paint();
  assert.equal(btn.textContent, 'start', 'a stopped bot reads start');
  btn.click();
  assert.equal(CFG.enabled, true, 'clicking start turns the bot on');
  S.halted = true; S.state = 'TILT';
  app.paint();
  assert.equal(btn.textContent, 'start', 'a halted bot reads start');
  btn.click();
  assert.equal(CFG.enabled, true, 'one click starts after a halt');
  assert.equal(S.halted, false);
});

test('daily history keeps sixty days so the best streak is not capped at fourteen', () => {
  const app = boot();
  const { dbg } = app.hook;
  const base = Date.UTC(2026, 0, 1, 12, 0, 0);
  for (let i = 0; i < 20; i += 1) dbg.recordDaily(100 + i, 60000, 'enemy', base + i * 86400000);
  const daily = dbg.readDaily();
  assert.equal(Object.keys(daily.days).length, 20, 'twenty days stay');
  const todayKey = dbg.dayStamp(base + 19 * 86400000);
  const recap = dbg.weekRecap(daily, todayKey);
  assert.equal(recap.bestStreak, 20, 'the best streak counts past fourteen days');
  assert.equal(recap.streak, 7, 'the current streak still looks at the last seven days');
});

test('config import and load clamp join timings, idle chance and the new toggles', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  assert.equal(dbg.importCfg(JSON.stringify({ joinMinMs: 'x', joinMaxMs: 5, idleChance: 99, autoReconnect: false, keepAwake: true, autoJoin: 0, minimap: 0 })), true);
  assert.equal(CFG.joinMinMs, 1400, 'junk joinMinMs falls back to the default');
  assert.equal(CFG.joinMaxMs, 1400, 'joinMaxMs is clamped and never below joinMinMs');
  assert.equal(CFG.idleChance, 0.05, 'idleChance is clamped');
  assert.equal(CFG.autoReconnect, false, 'autoReconnect false is kept');
  assert.equal(CFG.keepAwake, true, 'keepAwake true is kept');
  assert.equal(CFG.autoJoin, true, 'autoJoin stays on unless it is explicitly false');
  assert.equal(CFG.minimap, true, 'minimap stays on unless it is explicitly false');
  assert.equal(dbg.importCfg(JSON.stringify({ keepAwake: 'yes', autoReconnect: 0 })), true);
  assert.equal(CFG.keepAwake, false, 'keepAwake only accepts true');
  assert.equal(CFG.autoReconnect, true, 'autoReconnect only turns off with false');

  const loaded = boot({ 'sl.ui': JSON.stringify({ joinMinMs: 'x', joinMaxMs: 0, idleChance: 5, keepAwake: 'yes', autoReconnect: false }) });
  assert.equal(loaded.hook.CFG.joinMinMs, 1400);
  assert.equal(loaded.hook.CFG.joinMaxMs, 1400);
  assert.equal(loaded.hook.CFG.idleChance, 0.05);
  assert.equal(loaded.hook.CFG.keepAwake, false);
  assert.equal(loaded.hook.CFG.autoReconnect, false);
});

test('readBudget clamps junk values and flushBudget adds the played time', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const key = dayKeyNow();
  app.store.set('sl.sess', JSON.stringify({ d: key, ms: 'x', cap: 'y' }));
  assert.deepEqual(JSON.parse(JSON.stringify(dbg.readBudget())), { d: key, ms: 0, cap: 0 });
  app.store.set('sl.sess', '{"d":' + key + ',"ms":1e999,"cap":-5}');
  const b = dbg.readBudget();
  assert.equal(b.ms, 0, 'a non-finite ms becomes zero');
  assert.equal(b.cap, 0, 'a negative cap becomes zero');
  app.store.set('sl.sess', JSON.stringify({ d: key, ms: 1000, cap: 60000 }));
  S.playedMs = 500;
  dbg.flushBudget();
  assert.equal(JSON.parse(app.store.get('sl.sess')).ms, 1500, 'played time is added to the stored total');
});

test('the debug log writes messages into the F6 telemetry log', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  S.log = [];
  S.tiltStreak = 4;
  dbg.haltForTilt();
  assert.ok(S.log.some((e) => e && typeof e.msg === 'string' && /tilt guard: 4 short runs/.test(e.msg)), 'haltForTilt logs into S.log');
  assert.ok(S.log.every((e) => typeof e.t === 'number'));
});

test('auto join and auto restart stand down while the game is connecting', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  const w = installWorld(app);
  w.playing = false;
  w.connecting = true;
  CFG.enabled = true;
  CFG.autoJoin = true;
  CFG.autoRestart = true;
  CFG.fullAuto = true;
  S.wasLive = true;
  S.joinAt = 1234;
  S.restartAt = 5678;
  assert.equal(dbg.autoJoin(1000), false);
  assert.equal(S.joinAt, 0, 'auto join clears its timer while connecting');
  assert.equal(dbg.autoRestart(1000), false);
  assert.equal(S.restartAt, 0, 'auto restart clears its timer while connecting');
});

test('keep awake requests a screen wake lock while the bot runs and releases it when hidden or stopped', async () => {
  const requests = [];
  const releases = [];
  const navigator = {
    clipboard: { writeText: () => Promise.resolve() },
    wakeLock: {
      request(type) {
        requests.push(type);
        return Promise.resolve({
          released: false,
          listeners: {},
          release() { this.released = true; releases.push(type); },
          addEventListener(type2, fn) { (this.listeners[type2] = this.listeners[type2] || []).push(fn); },
        });
      },
    },
  };
  const app = boot({}, { navigator });
  const { CFG, S, dbg } = app.hook;
  assert.equal(dbg.wakeSupported(), true);
  assert.equal(dbg.wakeState().code, 'off', 'off by default');
  CFG.keepAwake = true;
  app.paint();
  assert.equal(requests.length, 1, 'paint requests the lock');
  assert.equal(requests[0], 'screen');
  await flush();
  assert.equal(dbg.wakeHeld(), true, 'the sentinel is held');
  assert.equal(dbg.wakeState().code, 'on');
  assert.equal(dbg.wakeState().text, 'awake');
  app.paint();
  const d = pill(app, /^awake/);
  assert.ok(d, 'the awake pill exists');
  assert.notEqual(d.style.display, 'none');
  assert.equal(d.textContent, 'awake');
  assert.equal(d.className, 'ok');
  assert.equal(requests.length, 1, 'a held lock is not requested again');

  app.setHidden(true);
  assert.equal(releases.length, 1, 'hiding the tab releases the lock');
  assert.equal(dbg.wakeHeld(), false);
  app.paint();
  assert.equal(requests.length, 1, 'no request while hidden');
  assert.equal(d.style.display, 'none');

  app.setHidden(false);
  await flush();
  assert.equal(requests.length, 2, 'showing the tab requests the lock again');
  assert.equal(dbg.wakeHeld(), true);

  CFG.enabled = false;
  app.paint();
  assert.equal(releases.length, 2, 'stopping the bot releases the lock');
  assert.equal(dbg.wakeHeld(), false);

  CFG.enabled = true;
  S.halted = true;
  app.paint();
  assert.equal(requests.length, 2, 'a halted bot does not request a lock');
  S.halted = false;
  app.paint();
  await flush();
  assert.equal(requests.length, 3);
  assert.equal(dbg.wakeHeld(), true);

  const r = row(app, 'keep awake');
  assert.ok(r, 'the keep awake row exists');
  r._box.checked = false;
  for (const fn of r._box.listeners.change || []) fn();
  assert.equal(CFG.keepAwake, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).keepAwake, false, 'the choice is saved');
  assert.equal(releases.length, 3, 'turning the row off releases the lock');
  assert.equal(dbg.wakeHeld(), false);
});

test('keep awake fails closed when the browser has no wake lock or denies it', async () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.keepAwake = true;
  app.paint();
  assert.equal(dbg.wakeSupported(), false);
  assert.equal(dbg.wakeState().code, 'unsupported');
  assert.equal(dbg.wakeState().text, 'awake unsupported');
  assert.equal(dbg.syncWake(), false);
  app.paint();
  const d = pill(app, /^awake/);
  assert.equal(d.textContent, 'awake unsupported');
  assert.equal(d.className, 'warn');

  const denied = boot({}, { navigator: { wakeLock: { request: () => Promise.reject(new Error('denied')) } } });
  denied.hook.CFG.keepAwake = true;
  denied.paint();
  await flush();
  assert.equal(denied.hook.dbg.wakeHeld(), false);
  assert.equal(denied.hook.dbg.wakeState().code, 'denied');
  denied.paint();
  const dd = pill(denied, /^awake/);
  assert.equal(dd.textContent, 'awake denied');
  assert.equal(dd.className, 'warn');
  denied.hook.CFG.enabled = false;
  denied.paint();
  assert.equal(dd.style.display, 'none', 'a stopped bot hides the denied pill');
});

test('auto reconnect and keep awake rows show in simple mode and sync after import', () => {
  const app = boot();
  const { CFG } = app.hook;
  const rr = row(app, 'auto reconnect');
  const rk = row(app, 'keep awake');
  assert.ok(rr, 'auto reconnect row exists');
  assert.ok(rk, 'keep awake row exists');
  assert.equal(rr._box.checked, true);
  assert.equal(rk._box.checked, false);
  assert.equal(rr.getAttribute('data-adv'), undefined, 'auto reconnect is visible in simple mode');
  assert.equal(rk.getAttribute('data-adv'), undefined, 'keep awake is visible in simple mode');

  const io = walk(panelBody(app), 'sob-io')[0];
  const imp = walk(panelBody(app), 'sob-mini').find((b) => b.textContent === 'import');
  assert.ok(io, 'the config box exists');
  assert.ok(imp, 'the import button exists');
  io.value = JSON.stringify({ autoReconnect: false, keepAwake: true });
  imp.click();
  assert.equal(CFG.autoReconnect, false);
  assert.equal(CFG.keepAwake, true);
  assert.equal(rr._box.checked, false, 'syncPanel updates auto reconnect');
  assert.equal(rk._box.checked, true, 'syncPanel updates keep awake');
});
