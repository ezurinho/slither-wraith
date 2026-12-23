'use strict';

// Round 6.49: fixes from the independent review.
// - 1.1 auto reconnect keeps the closed socket marked so all three tries run
//   when connect() throws or does not connect, and it gives up after the third.
// - 1.2 turning auto join off clears a pending join timer so auto restart runs.
// - 1.3 turning boost off cuts an active burst at once.
// - 1.4 turning the stats strip off keeps the HUD and radar visible.
// - 2.1 stageVerifiedUpdate refuses an asset larger than MAX_STAGE_BYTES.
// - 2.2 simulate caps the turn per step with turnRate in rad/s and stepMs in s.
// Every test is offline: a stub DOM, mocked localStorage, a fake socket and a
// fake fetch. No real game or service is touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const RAW = 'https://raw.githubusercontent.com/ezurinho/slither-wraith/v6.67.1/slither-wraith.user.js';
const SUMS = 'https://raw.githubusercontent.com/ezurinho/slither-wraith/v6.67.1/SHA256SUMS.txt';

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
  if (typeof opts.fetch === 'function') sandbox.fetch = opts.fetch;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
  };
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

const shaOf = (text) => crypto.createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex');
const bytesOf = (text) => new TextEncoder().encode(text).buffer;

test('the userscript carries ' + VERSION + ' and exposes the review fix helpers', () => {
  assert.equal(VERSION, '6.67.0');
  assert.ok(source.includes('// @version      6.67.0'));
  assert.ok(source.includes('const VERSION = "6.67.0";'));
  assert.ok(meta.includes('// @version      6.67.0'));
  const app = boot();
  assert.equal(typeof app.hook.dbg.simTurnCap, 'function', 'simTurnCap is exposed');
  assert.equal(app.bootOk, VERSION);
});

test('auto reconnect runs all three tries when connect() throws and then gives up', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; throw new Error('connect failed'); };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  assert.equal(S.wsLive, true, 'the socket is live while playing');
  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  app.advance(10);
  dbg.tick();
  assert.ok(S.reconnectAt > 0, 'the first try is scheduled');
  for (let i = 1; i <= 3; i += 1) {
    app.setNow(S.reconnectAt);
    dbg.tick();
    assert.equal(w.connects, i, 'connect called for try ' + i);
    assert.equal(S.reconnectTries, i);
    assert.equal(S.wsClosed, true, 'the closed socket stays marked after try ' + i);
    assert.ok(S.reconnectAt > app.now(), 'a retry wait is armed after the throw');
  }
  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(S.reconnectGaveUp, true, 'three failed tries stop the loop');
  assert.equal(w.connects, 3, 'no fourth try runs');
  assert.equal(S.reconnectAt, 0);
});

test('auto reconnect runs all three tries when connect() does not connect', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; };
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
    assert.equal(S.wsClosed, true, 'the closed socket stays marked after try ' + i);
    app.advance(10);
    dbg.tick();
  }
  assert.equal(S.reconnectGaveUp, true, 'three failed tries stop the loop');
  assert.equal(w.connects, 3, 'no fourth try runs');
  assert.equal(S.reconnectAt, 0);
});

test('turning auto join off clears a pending join timer so auto restart can run', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  app.window.playing = false;
  app.window.connecting = false;
  CFG.enabled = true;
  CFG.autoJoin = true;
  CFG.autoRestart = true;
  CFG.fullAuto = false;
  S.wasLive = true;
  S.halted = false;
  S.joinAt = 5000;
  S.restartAt = 0;
  CFG.autoJoin = false;
  assert.equal(dbg.autoJoin(6000), false, 'auto join is off');
  assert.equal(S.joinAt, 0, 'the pending join timer is cleared');
  assert.equal(dbg.autoRestart(6000), true, 'auto restart runs once joinAt is clear');
  assert.ok(S.restartAt > 6000, 'auto restart arms its own wait');

  S.joinAt = 5000;
  S.restartAt = 0;
  S.wasLive = false;
  CFG.autoJoin = true;
  CFG.fullAuto = false;
  assert.equal(dbg.autoJoin(7000), false, 'auto join waits for a live race');
  assert.equal(S.joinAt, 0, 'the stale join timer is cleared when auto join waits');
});

test('turning boost off cuts an active burst at once', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  app.window.slither = { xx: 0, yy: 0 };
  S.boosting = true;
  S.boostLog = [{ on: app.now(), off: 0 }];
  S.burstEnd = 999999;
  S.size = 1200;
  S.x = 0;
  S.y = 0;
  S.wallDist = 100000;
  S.heads = [];
  S.headsAt = app.now();
  S.stuck = false;
  S.stuckUntil = 0;
  S.lagging = false;
  S.netLag = false;
  CFG.boost = false;
  dbg.updateBoost(1000);
  assert.equal(S.boosting, false, 'boost off cuts the burst');
  assert.equal(app.accel[app.accel.length - 1], 0, 'the game gets the boost off call');

  S.boosting = true;
  S.boostLog = [{ on: app.now(), off: 0 }];
  S.burstEnd = 999999;
  CFG.boost = true;
  dbg.updateBoost(1000);
  assert.equal(S.boosting, true, 'boost on keeps the burst');
});

test('turning the stats strip off keeps the HUD and radar visible', () => {
  const app = boot();
  const { CFG } = app.hook;
  const hud = app.document.body.children.find((el) => String(el.className).includes('sob-hud'));
  const stats = app.document.body.children.find((el) => String(el.className).includes('sob-stats'));
  const radar = hud.children.find((el) => String(el.className).includes('sob-radar'));
  assert.ok(hud && stats && radar, 'hud, stats strip and radar exist');
  assert.equal(hud.style.display, 'block');
  assert.equal(radar.style.display, 'block');
  CFG.stats = false;
  CFG.radar = true;
  const hide = stats.children.find((el) => String(el.className).includes('sob-stats-x'));
  hide.click();
  assert.equal(CFG.stats, false);
  assert.equal(stats.style.display, 'none', 'the stats strip hides');
  assert.equal(hud.style.display, 'block', 'the HUD stays visible');
  assert.equal(radar.style.display, 'block', 'the radar stays visible');

  CFG.stats = true;
  CFG.radar = true;
  const row = app.panel.children[1].children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === 'stats strip'));
  assert.ok(row, 'the stats strip row exists');
  row._box.checked = false;
  (row._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(CFG.stats, false);
  assert.equal(hud.style.display, 'block', 'the HUD stays visible from the row');
  assert.equal(radar.style.display, 'block', 'the radar stays visible from the row');
  assert.equal(stats.style.display, 'none');
});

test('stageVerifiedUpdate refuses an asset larger than MAX_STAGE_BYTES', async () => {
  const tag = '6.67.1';
  const head = '// ==UserScript==\n// @name Slither Wraith\n// @version      ' + tag + '\n// ==/UserScript==\n';
  const big = head + 'a'.repeat(2000001 - head.length);
  const sha = shaOf(big);
  const sums = sha + '  slither-wraith.user.js\n';
  const calls = [];
  const app = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      calls.push(u);
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(big) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sums };
      return { ok: false, status: 404 };
    },
  });
  const res = await app.hook.dbg.stageVerifiedUpdate({ tag: tag, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too large');
  assert.equal(app.store.has('sl.upd.stage'), false, 'nothing is saved');
  assert.equal(app.hook.dbg.readStagedUpdate(), null);

  const huge = 'a'.repeat(2000000 * 3 + 1);
  const hugeSha = shaOf(huge);
  const hugeCalls = [];
  const hugeApp = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      hugeCalls.push(u);
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(huge) };
      return { ok: false, status: 404 };
    },
  });
  const r2 = await hugeApp.hook.dbg.stageVerifiedUpdate({ tag: tag, urls: [RAW], digest: 'sha256:' + hugeSha, sumsUrl: '' });
  assert.equal(r2.ok, false);
  assert.equal(r2.reason, 'too large');
  assert.equal(hugeCalls.filter((u) => u === RAW).length, 1, 'the asset is fetched once');
  assert.equal(hugeCalls.filter((u) => u === SUMS).length, 0, 'no checksum fetch for a huge body');
  assert.equal(hugeApp.store.has('sl.upd.stage'), false);
});

test('simulate caps the turn per step with turnRate in rad/s and stepMs in seconds', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.turnStep = 0.6;
  CFG.human.turnRate = 6.2;
  const cap = dbg.simTurnCap(50);
  assert.ok(Math.abs(cap - 0.31) < 1e-9, 'maxTurn is 6.2 rad/s * 0.05 s = 0.31 rad, not 0.6');
  assert.equal(dbg.simTurnCap(100), 0.6, 'turnStep still caps a long step');
  CFG.turnStep = 0.26;
  assert.equal(dbg.simTurnCap(50), 0.26, 'default turnStep wins when it is smaller');
  assert.match(source, /const maxTurn = simTurnCap\(stepMs\);/);
});

test('auto reconnect keeps trying when the new socket closes before the game is live', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  let ws2 = null;
  w.connect = () => {
    w.connects += 1;
    w.connecting = true;
    ws2 = fakeWs();
    w.ws = ws2;
  };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  app.advance(10);
  dbg.tick();
  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(w.connects, 1);
  assert.ok(ws2, 'connect made a new socket');
  app.advance(10);
  dbg.tick();
  assert.equal(S.wsRef, ws2, 'the new socket is hooked');
  assert.equal(S.wsClosed, false, 'the new socket starts open');
  w.connecting = false; w.playing = false; w.connected = false; w.dead_mtm = -1; ws2.readyState = 3;
  ws2.emit('close');
  assert.equal(S.wsClosed, true, 'a closed socket after a live game is marked closed');
  app.advance(10);
  dbg.tick();
  assert.ok(S.reconnectAt > 0, 'the next try is scheduled');
  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(w.connects, 2, 'the second try runs');
});

test('auto reconnect tries again after the 60 s window instead of freezing for good', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  w.playing = false; w.connected = false; w.connecting = false; w.dead_mtm = -1; ws.readyState = 3;
  ws.emit('close');
  app.advance(10);
  dbg.tick();
  for (let i = 1; i <= 3; i += 1) {
    app.setNow(S.reconnectAt);
    dbg.tick();
    app.advance(10);
    dbg.tick();
  }
  assert.equal(S.reconnectGaveUp, true);
  assert.equal(w.connects, 3);
  app.advance(61000);
  dbg.tick();
  assert.equal(S.reconnectGaveUp, false, 'a new minute clears the give-up flag');
  assert.equal(S.reconnectTries, 0, 'a new minute resets the try count');
  assert.ok(S.reconnectAt > 0, 'a new try is scheduled');
  app.setNow(S.reconnectAt);
  dbg.tick();
  assert.equal(w.connects, 4, 'the next minute tries again');
});

test('zoom applies the game scale and restores it at 1.0', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  assert.equal(CFG.zoom, 1, 'zoom starts at the game default');
  assert.equal(typeof dbg.applyZoom, 'function', 'applyZoom is exposed');
  dbg.applyZoom();
  assert.equal(app.window.gsc, undefined, 'zoom 1 leaves the game scale alone');
  CFG.zoom = 0.8;
  dbg.applyZoom();
  assert.equal(app.window.gsc, 0.8);
  assert.equal(app.window.desired_gsc, 0.8);
  CFG.zoom = 1.4;
  dbg.applyZoom();
  assert.equal(app.window.gsc, 1.4);
  CFG.zoom = 1;
  dbg.applyZoom();
  assert.equal(app.window.gsc, 1, 'zoom 1 restores the game scale');
  assert.equal(app.window.desired_gsc, 1);
  assert.equal(dbg.importCfg(JSON.stringify({ zoom: 9 })), true);
  assert.equal(CFG.zoom, 1.5, 'zoom is clamped to 1.5');
  assert.equal(dbg.importCfg(JSON.stringify({ zoom: 0.1 })), true);
  assert.equal(CFG.zoom, 0.5, 'zoom is clamped to 0.5');
  assert.equal(dbg.importCfg(JSON.stringify({ zoom: 'x' })), true);
  assert.equal(CFG.zoom, 1, 'junk zoom falls back to 1');
  assert.match(source, /const sZoom = slider\("zoom", 0\.5, 1\.5, 0\.05,/);
  assert.match(source, /\[sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sLoopCap, sZoom\]\.forEach/);
});

test('a paint error is caught, logged and shown in the diagnostics row', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  Object.defineProperty(app.window, 'slither', {
    configurable: true,
    get() { throw new Error('boom'); },
  });
  assert.doesNotThrow(() => app.paint(), 'a paint error does not escape the interval');
  assert.equal(S.errCount, 1);
  assert.match(S.lastErr, /^paint: boom/);
  assert.ok(S.log.some((e) => /script error: paint: boom/.test(e.msg || '')), 'the error is in the F6 log');
  delete app.window.slither;
  app.paint();
  const diag = app.panel.children[1].children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => /^script error/.test(el.textContent));
  assert.ok(pill, 'the script error pill exists');
  assert.notEqual(pill.style.display, 'none');
  assert.equal(pill.textContent, 'script error \u00b7 1');
  assert.equal(pill.className, 'bad');
  assert.match(pill.title, /paint: boom/);
  app.advance(61000);
  app.paint();
  assert.equal(pill.style.display, 'none', 'the pill hides after a minute');

  Object.defineProperty(app.window, 'slither', {
    configurable: true,
    get() { throw new Error('tick boom'); },
  });
  assert.doesNotThrow(() => dbg.safeTick(), 'a tick error does not escape the frame loop');
  assert.equal(S.errCount, 2);
  assert.match(S.lastErr, /^tick: tick boom/);
});

test('the auto reconnect and keep awake rows stay on the play tab in advanced mode', () => {
  const app = boot();
  const body = app.panel.children[1];
  const rr = body.children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === 'auto reconnect'));
  const rk = body.children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === 'keep awake'));
  assert.ok(rr, 'auto reconnect row exists');
  assert.ok(rk, 'keep awake row exists');
  assert.equal(rr.getAttribute('data-tab'), 'play', 'auto reconnect is on the play tab');
  assert.equal(rk.getAttribute('data-tab'), 'play', 'keep awake is on the play tab');
  assert.equal(rr.getAttribute('data-adv'), undefined, 'auto reconnect stays visible in simple mode');
  assert.equal(rk.getAttribute('data-adv'), undefined, 'keep awake stays visible in simple mode');
});
