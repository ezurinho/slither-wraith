'use strict';

// Round 6.51: server picker, skin controls, shot on death and fixes.
// - Server list reads window.sos, sorts by ping and joins a server with
//   forceOnce (current game) or forceServer (older game).
// - Skin next / random changes the skin and saves it for the next run.
// - Random skin picks a new skin before each run when the row is on.
// - Shot on death saves a PNG when a run ends (not on menu or empty runs).
// - Zoom no longer marks the play preset as custom.
// - Held keys do not repeat F6-F10 or the screenshot key.
// Every test is offline: a stub DOM, mocked localStorage, a fake socket and a
// fake canvas. No real game or service is touched.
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

function installWorld(app) {
  const w = app.window;
  const selfPts = [];
  for (let i = 0; i < 20; i += 1) selfPts.push({ xx: 4000 - i * 8, yy: 4000 });
  w.slither = { xx: 4000, yy: 4000, sc: 1, sct: 20, wang: 0, rcv: 12, pts: selfPts };
  w.slithers = [w.slither];
  w.foods = [{ xx: 4050, yy: 4010, sz: 3 }, { xx: 3980, yy: 4020, sz: 1 }];
  w.foods_c = w.foods.length;
  w.playing = true;
  w.connected = true;
  w.connecting = false;
  w.dead_mtm = -1;
  return w;
}

function body(app) {
  return app.panel.children[1];
}

function row(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
}

function slider(app, label) {
  return body(app).children.find((el) => el && el._input && el.children[0] && el.children[0].children[0] && String(el.children[0].children[0].textContent) === label);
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

test('the userscript carries ' + VERSION + ' and exposes the new helpers', () => {
  assert.equal(VERSION, '6.67.0');
  assert.ok(source.includes('// @version      6.67.0'));
  assert.ok(source.includes('const VERSION = "6.67.0";'));
  assert.ok(meta.includes('// @version      6.67.0'));
  const app = boot();
  for (const name of ['serverList', 'parseServer', 'setServer', 'joinServer', 'clearServer', 'serverNowText', 'skinNext', 'skinRandom', 'skinLabel', 'setZoom']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('parseServer accepts ipv4, hostnames and bracketed ipv6, and rejects junk', () => {
  const app = boot();
  const { parseServer } = app.hook.dbg;
  const a = parseServer('1.2.3.4:443');
  assert.equal(a.ip, '1.2.3.4');
  assert.equal(a.po, '443');
  assert.equal(a.label, '1.2.3.4:443');
  const b = parseServer(' some.server:444 ');
  assert.equal(b.ip, 'some.server');
  assert.equal(b.po, '444');
  assert.equal(b.label, 'some.server:444');
  const c = parseServer('[2001:db8::1]:443');
  assert.equal(c.ip, '2001:db8::1');
  assert.equal(c.po, '443');
  assert.equal(c.label, '[2001:db8::1]:443');
  assert.equal(parseServer(''), null);
  assert.equal(parseServer('1.2.3.4'), null);
  assert.equal(parseServer('1.2.3.4:0'), null);
  assert.equal(parseServer('1.2.3.4:70000'), null);
  assert.equal(parseServer('bad host:443'), null);
  assert.equal(parseServer(':443'), null);
});

test('serverList sorts active servers by ping, drops duplicates and handles no list', () => {
  const app = boot();
  const { serverList } = app.hook.dbg;
  assert.equal(serverList({}, 4).length, 0);
  const w = {
    sos: [
      { ip: '9.9.9.9', po: 443, ptm: 9999999, ac: 0, active: false },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '7.7.7.7', po: 445, ptm: 42, ac: 200, active: true },
    ],
  };
  const list = serverList(w, 3);
  assert.equal(list.length, 3);
  assert.equal(list[0].label, '7.7.7.7:445', 'same ping, more players first');
  assert.equal(list[1].label, '1.2.3.4:443');
  assert.equal(list[2].label, '5.6.7.8:444');
  assert.equal(list[0].ptm, 42);
  assert.equal(list[0].ac, 200);
  assert.equal(serverList(w, 10).length, 3, 'duplicate and inactive servers are dropped');
});

test('setServer uses forceOnce first, then forceServer, and rejects bad ports', () => {
  const app = boot();
  const { setServer } = app.hook.dbg;
  const w = app.window;
  assert.equal(setServer('1.2.3.4', 443), false, 'no hook means no set');
  const once = [];
  w.forceOnce = (ip, po, aa) => once.push([ip, po, aa]);
  assert.equal(setServer('1.2.3.4', 443), true);
  assert.deepEqual(once, [['1.2.3.4', 443, null]]);
  const old = [];
  w.forceServer = (ip, po) => old.push([ip, po]);
  assert.equal(setServer('5.6.7.8', 444), true);
  assert.deepEqual(old, [], 'forceOnce wins when both exist');
  delete w.forceOnce;
  assert.equal(setServer('5.6.7.8', 444), true);
  assert.deepEqual(old, [['5.6.7.8', 444]]);
  assert.equal(setServer('1.2.3.4', 0), false);
  assert.equal(setServer('', 443), false);
});

test('joinServer sets the server and connects only from the menu', () => {
  const app = boot();
  const { joinServer, clearServer } = app.hook.dbg;
  const w = app.window;
  const once = [];
  w.forceOnce = (ip, po, aa) => once.push([ip, po, aa]);
  let connects = 0;
  w.connect = () => { connects += 1; };
  w.playing = true;
  let res = joinServer('1.2.3.4', 443);
  assert.equal(res.ok, true);
  assert.equal(res.live, true);
  assert.equal(connects, 0, 'a live race is not cut off');
  assert.equal(app.hook.S.forcedServer, '1.2.3.4:443');
  assert.equal(clearServer(), true);
  assert.equal(w.forcing, false);
  assert.equal(w.fobso, null);
  assert.equal(app.hook.S.forcedServer, '');

  w.playing = false;
  res = joinServer('5.6.7.8', 444);
  assert.equal(res.ok, true);
  assert.equal(res.live, false);
  assert.equal(res.connected, true);
  assert.equal(connects, 1, 'the menu connects at once');
  assert.equal(once.length, 2);
  res = joinServer('', 444);
  assert.equal(res.ok, false);
});

test('serverNowText shows the current server, a forced server or auto', () => {
  const app = boot();
  const { serverNowText } = app.hook.dbg;
  const w = app.window;
  const S = app.hook.S;
  assert.equal(serverNowText(), 'server auto');
  w.bso = { ip: '1.2.3.4', po: '443' };
  assert.equal(serverNowText(), 'server 1.2.3.4:443');
  delete w.bso;
  S.forcedServer = '5.6.7.8:444';
  assert.equal(serverNowText(), 'server set 5.6.7.8:444 \u00b7 next join');
  S.forcedServer = '';
  assert.equal(serverNowText(), 'server auto');
});

test('skinNext skips 42, wraps and saves the skin; skinRandom stays in range', () => {
  let rnd = 0.5;
  const app = boot({}, { random: () => rnd });
  const { skinNext, skinRandom, skinLabel } = app.hook.dbg;
  const w = app.window;
  const calls = [];
  w.max_skin_cv = 64;
  w.gw2k16 = false;
  w.setSkin = (self, cv, ca) => calls.push([cv, ca]);
  w.slither = { rcv: 41 };
  assert.equal(skinNext(), 43, 'skin 42 is skipped');
  assert.deepEqual(calls[0], [43, null]);
  assert.equal(app.store.get('snakercv'), '43');
  assert.equal(app.store.get('want_custom_skin'), '0');
  assert.equal(skinLabel(), 'skin 43');
  w.slither.rcv = 64;
  assert.equal(skinNext(), 0, 'the last skin wraps to 0');
  w.slither.rcv = 42;
  assert.equal(skinNext(), 43, '42 moves to 43');
  w.gw2k16 = true;
  w.slither.rcv = 41;
  assert.equal(skinNext(), 42, 'the 2016 flag allows 42');
  w.gw2k16 = false;
  rnd = 42 / 65;
  assert.equal(skinRandom(), 43, 'random skips 42 too');
  rnd = 0.99;
  assert.equal(skinRandom(), 64);
  delete w.slither;
  assert.equal(skinLabel(), 'skin 64', 'the label reads the saved skin in the menu');
});

test('random skin rolls once per menu visit and resets when live', () => {
  let rnd = 0.5;
  const app = boot({}, { random: () => rnd });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.max_skin_cv = 64;
  w.gw2k16 = false;
  w.setSkin = () => {};
  w.playing = false;
  w.connecting = false;
  CFG.enabled = true;
  CFG.skinRandom = true;
  CFG.autoJoin = false;
  CFG.autoRestart = false;
  CFG.fullAuto = false;
  dbg.tick();
  assert.equal(S.skinRolled, true, 'the menu rolls a skin');
  assert.equal(app.store.get('snakercv'), '32');
  rnd = 0.1;
  dbg.tick();
  assert.equal(app.store.get('snakercv'), '32', 'the same menu visit does not roll again');
  installWorld(app);
  dbg.tick();
  assert.equal(S.skinRolled, false, 'a live race resets the roll flag');
});

test('shot on death saves a PNG only for a real death with length', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const shots = [];
  app.document.createElement = (tag) => {
    const el = makeElement(tag);
    if (tag === 'a') el.click = () => shots.push({ href: el.href, download: el.download });
    return el;
  };
  w.mc = { toDataURL: () => 'data:image/png;base64,AAA' };
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 500;
  CFG.autoShot = true;
  assert.equal(dbg.finishRun(1000, 'enemy'), true);
  assert.equal(shots.length, 1, 'a death saves one shot');
  assert.match(shots[0].download, /^slither-\d+\.png$/);
  assert.equal(shots[0].href, 'data:image/png;base64,AAA');
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 600;
  dbg.finishRun(2000, 'menu');
  assert.equal(shots.length, 1, 'leaving to the menu does not save a shot');
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 0;
  dbg.finishRun(3000, 'wall');
  assert.equal(shots.length, 1, 'an empty run does not save a shot');
  CFG.autoShot = false;
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 700;
  dbg.finishRun(4000, 'enemy');
  assert.equal(shots.length, 1, 'the row off saves nothing');
});

test('zoom does not change the play preset', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.preset = 'normal';
  CFG.zoom = 1;
  dbg.setZoom(0.85);
  assert.equal(CFG.zoom, 0.85);
  assert.equal(CFG.preset, 'normal', 'setZoom keeps the preset');
  dbg.zoomStep(0.05);
  assert.equal(CFG.zoom, 0.9);
  assert.equal(CFG.preset, 'normal', 'zoomStep keeps the preset');
  dbg.resetZoom();
  assert.equal(CFG.zoom, 1);
  assert.equal(CFG.preset, 'normal', 'resetZoom keeps the preset');
  const zs = slider(app, 'zoom');
  assert.ok(zs, 'the zoom slider is in the panel');
  zs._input.value = '0.8';
  zs._input.listeners.input[0]({ target: zs._input });
  assert.equal(CFG.zoom, 0.8);
  assert.equal(CFG.preset, 'normal', 'the zoom slider keeps the preset');
  const cs = slider(app, 'careful');
  assert.ok(cs, 'the careful slider is in the panel');
  cs._input.value = '1.2';
  cs._input.listeners.input[0]({ target: cs._input });
  assert.equal(CFG.preset, 'custom', 'a play slider still marks custom');
});

test('held keys do not repeat F6-F10 or the screenshot key', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const w = app.window;
  CFG.enabled = true;
  CFG.boost = true;
  const ev = (key, repeat) => ({ key: key, repeat: repeat === true, preventDefault() {} });
  dbg.onKeyDown(ev('F8', true));
  assert.equal(CFG.enabled, true, 'held F8 does not toggle the bot');
  dbg.onKeyDown(ev('F8', false));
  assert.equal(CFG.enabled, false, 'a fresh F8 toggles the bot');
  dbg.onKeyDown(ev('F9', true));
  assert.equal(CFG.boost, true, 'held F9 does not toggle boost');
  dbg.onKeyDown(ev('F9', false));
  assert.equal(CFG.boost, false, 'a fresh F9 toggles boost');
  let shots = 0;
  w.mc = { toDataURL: () => 'data:image/png;base64,AAA' };
  const oldCreate = app.document.createElement;
  app.document.createElement = (tag) => {
    const el = makeElement(tag);
    if (tag === 'a') el.click = () => { shots += 1; };
    return el;
  };
  dbg.onKeyDown(ev('p', true));
  assert.equal(shots, 0, 'held p does not save again');
  dbg.onKeyDown(ev('p', false));
  assert.equal(shots, 1, 'a fresh p saves one shot');
  app.document.createElement = oldCreate;
  CFG.zoom = 1;
  dbg.onKeyDown(ev('z', true));
  assert.equal(CFG.zoom, 1.05, 'held z still zooms');
});

test('the panel has the server, skin and shot rows and buttons', () => {
  const app = boot();
  const { CFG } = app.hook;
  const shotRow = row(app, 'shot on death');
  const skinRow = row(app, 'random skin');
  assert.ok(shotRow, 'shot on death row exists');
  assert.ok(skinRow, 'random skin row exists');
  assert.equal(shotRow.getAttribute('data-tab'), 'play');
  assert.equal(skinRow.getAttribute('data-tab'), 'play');
  assert.equal(shotRow.getAttribute('data-adv'), '1');
  assert.equal(skinRow.getAttribute('data-adv'), '1');
  const nextBtn = button(app, 'next skin');
  assert.ok(nextBtn, 'next skin button exists');
  const joinBtn = button(app, 'join');
  const autoBtn = button(app, 'auto');
  assert.ok(joinBtn, 'server join button exists');
  assert.ok(autoBtn, 'server auto button exists');
  const serverNow = body(app).children.find((el) => String(el.className).includes('sob-server-now'));
  const skinNow = body(app).children.find((el) => String(el.className).includes('sob-skin-now'));
  assert.ok(serverNow, 'server line exists');
  assert.ok(skinNow, 'skin line exists');
  assert.equal(serverNow.textContent, 'server auto');
  assert.equal(skinNow.textContent, 'skin \u2014');
  CFG.autoShot = true;
  CFG.skinRandom = true;
  app.hook.dbg.syncPanel();
  assert.equal(shotRow._box.checked, true, 'syncPanel refreshes shot on death');
  assert.equal(skinRow._box.checked, true, 'syncPanel refreshes random skin');
});

test('the server list fills from window.sos and the lines follow the game', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = app.window;
  w.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
  ];
  w.bso = { ip: '1.2.3.4', po: '443' };
  w.playing = true;
  w.slither = { rcv: 12 };
  app.advance(2000);
  app.paint();
  const box = body(app).children.find((el) => String(el.className).includes('sob-srv-box'));
  assert.ok(box, 'server list box exists');
  assert.equal(box.children.length, 2, 'two servers are listed');
  assert.equal(box.children[0].children[0].textContent, '1.2.3.4:443');
  assert.equal(box.children[0].children[1].textContent, '42ms \u00b7 120');
  const serverNow = body(app).children.find((el) => String(el.className).includes('sob-server-now'));
  const skinNow = body(app).children.find((el) => String(el.className).includes('sob-skin-now'));
  assert.equal(serverNow.textContent, 'server 1.2.3.4:443');
  assert.equal(skinNow.textContent, 'skin 12');
  w.playing = false;
  delete w.bso;
  delete w.slither;
  S.forcedServer = '5.6.7.8:444';
  app.store.set('snakercv', '7');
  app.paint();
  assert.equal(serverNow.textContent, 'server set 5.6.7.8:444 \u00b7 next join');
  assert.equal(skinNow.textContent, 'skin 7');
  w.sos = [];
  app.advance(3000);
  app.paint();
  assert.equal(box.children.length, 1, 'an empty list shows the loading line');
  assert.equal(box.children[0].textContent, 'server list loading');
});

test('config sanitize keeps shot on death and random skin off unless true', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ autoShot: 'yes', skinRandom: 1 }) });
  assert.equal(app.hook.CFG.autoShot, false);
  assert.equal(app.hook.CFG.skinRandom, false);
  const app2 = boot({ 'sl.ui': JSON.stringify({ autoShot: true, skinRandom: true }) });
  assert.equal(app2.hook.CFG.autoShot, true);
  assert.equal(app2.hook.CFG.skinRandom, true);
  const app3 = boot();
  assert.equal(app3.hook.dbg.importCfg(JSON.stringify({ autoShot: true, skinRandom: true })), true);
  assert.equal(app3.hook.CFG.autoShot, true);
  assert.equal(app3.hook.CFG.skinRandom, true);
  assert.equal(app3.hook.dbg.importCfg(JSON.stringify({ autoShot: 0, skinRandom: 'x' })), true);
  assert.equal(app3.hook.CFG.autoShot, false);
  assert.equal(app3.hook.CFG.skinRandom, false);
});
