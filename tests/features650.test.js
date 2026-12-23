'use strict';

// Round 6.50: zoom controls, screenshot, server pill, HUD toggle and fixes.
// - Break timer row now controls human breaks.
// - Auto reconnect still works after auto join clears wasLive (everLive).
// - Diagnostics join countdown shows for full auto first join and auto restart.
// - HUD row hides only the HUD; stats strip and radar/minimap stay separate.
// - Mouse wheel and z / x / c keys change the view zoom; typing is ignored.
// - Screenshot button and p key save the game canvas as a PNG.
// - Server pill shows window.bso ip:port while live.
// - Stealth chip keeps its dot after the panel toggles.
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

function body(app) {
  return app.panel.children[1];
}

function row(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
}

function diagPill(app, re) {
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  return diag.children.find((el) => re.test(String(el.textContent)));
}

function savedText(app) {
  const el = body(app).children.find((x) => x.className === 'sob-saved');
  return el ? el.textContent : '';
}

test('the userscript carries ' + VERSION + ' and exposes the new helpers', () => {
  assert.equal(VERSION, '6.67.0');
  assert.ok(source.includes('// @version      6.67.0'));
  assert.ok(source.includes('const VERSION = "6.67.0";'));
  assert.ok(meta.includes('// @version      6.67.0'));
  const app = boot();
  for (const name of ['onKeyDown', 'onWheel', 'zoomStep', 'resetZoom', 'takeScreenshot', 'serverLabel', 'humanTick']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('the break timer row now controls human breaks', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  S.sessionStart = Date.now();
  S.sessionEnd = Date.now() - 1000;
  S.breakUntil = 0;
  S.state = 'FEED';
  S.kind = 'on';
  CFG.breaks = false;
  assert.equal(dbg.humanTick(1000, 0.016), true, 'breaks off keeps the bot running');
  assert.notEqual(S.state, 'BREAK');
  assert.equal(S.breakUntil, 0);
  assert.ok(S.sessionEnd > Date.now(), 'the session window moves forward while breaks are off');

  CFG.breaks = true;
  S.sessionStart = Date.now();
  S.sessionEnd = Date.now() - 1000;
  S.breakUntil = 0;
  assert.equal(dbg.humanTick(1000, 0.016), false, 'breaks on takes a break');
  assert.equal(S.state, 'BREAK');
  assert.ok(S.breakUntil > Date.now(), 'the break timer is armed');

  CFG.breaks = false;
  assert.equal(dbg.humanTick(1000, 0.016), true, 'turning breaks off ends a live break');
  assert.equal(S.breakUntil, 0);
});

test('auto reconnect still works after auto join clears wasLive', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const w = installWorld(app);
  w.connects = 0;
  w.connect = () => { w.connects += 1; };
  const ws = fakeWs();
  w.ws = ws;
  app.setNow(10000);
  dbg.tick();
  assert.equal(S.everLive, true, 'a live game marks everLive');
  assert.equal(S.wasLive, true);

  // Auto join clicks Play Again and clears wasLive while the new socket is not live yet.
  S.wasLive = false;
  w.playing = false;
  w.connected = false;
  w.connecting = false;
  w.dead_mtm = -1;
  const ws2 = fakeWs();
  w.ws = ws2;
  app.advance(10);
  dbg.tick();
  assert.equal(S.wsLive, false, 'the new socket is not live yet');
  ws2.emit('close');
  assert.equal(S.wsClosed, true, 'a new socket that closes before live is marked closed');
  assert.equal(dbg.reconnectNeeded(w, S), true, 'reconnect still sees the closed socket');
  app.advance(10);
  dbg.tick();
  assert.ok(S.reconnectAt > 0, 'reconnect is scheduled after the auto join click');
});

test('diagnostics show the join countdown for full auto and auto restart', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  const w = app.window;
  w.playing = false;
  w.connecting = false;
  CFG.enabled = true;
  CFG.autoJoin = true;
  CFG.autoRestart = true;
  CFG.fullAuto = true;
  S.halted = false;
  S.wasLive = false;
  S.joinAt = app.now() + 2000;
  S.restartAt = 0;
  app.paint();
  let pill = diagPill(app, /^game /);
  assert.equal(pill.textContent, 'game menu · join 2.0s', 'full auto first join shows the countdown');

  S.joinAt = 0;
  S.restartAt = app.now() + 1500;
  app.paint();
  pill = diagPill(app, /^game /);
  assert.equal(pill.textContent, 'game menu · join 1.5s', 'auto restart shows the countdown too');

  S.joinAt = 0;
  S.restartAt = 0;
  app.paint();
  pill = diagPill(app, /^game /);
  assert.equal(pill.textContent, 'game menu');
});

test('the hud row hides only the HUD and keeps the stats strip', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const hud = app.hud;
  const stats = app.stats;
  const radar = hud.children.find((el) => String(el.className).includes('sob-radar'));
  assert.equal(hud.style.display, 'block');
  assert.equal(stats.style.display, 'flex');
  const r = row(app, 'hud');
  assert.ok(r, 'the hud row exists');
  r._box.checked = false;
  (r._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(CFG.hud, false);
  assert.equal(hud.style.display, 'none', 'the HUD hides');
  assert.equal(stats.style.display, 'flex', 'the stats strip stays');
  assert.equal(radar.style.display, 'block', 'the radar canvas keeps its own switch');
  dbg.paint();
  assert.equal(hud.style.display, 'none', 'paint keeps the HUD hidden');

  r._box.checked = true;
  (r._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(CFG.hud, true);
  assert.equal(hud.style.display, 'block');
  assert.equal(stats.style.display, 'flex');
});

test('wheel zoom and z x c keys change the view zoom', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const prevent = { count: 0, preventDefault() { this.count += 1; } };
  CFG.zoom = 1;
  CFG.wheelZoom = true;
  S.zoomApplied = false;

  dbg.onWheel({ deltaY: -100, target: app.document.body, preventDefault() { prevent.count += 1; } });
  assert.equal(CFG.zoom, 1.05, 'wheel up zooms in');
  dbg.applyZoom();
  assert.equal(w.gsc, 1.05);
  assert.equal(w.desired_gsc, 1.05);
  assert.equal(S.zoomApplied, true);

  dbg.onWheel({ deltaY: 100, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'wheel down zooms out');
  dbg.applyZoom();
  assert.equal(w.gsc, 1, 'zoom 1 restores the game scale');
  assert.equal(S.zoomApplied, false);

  dbg.onKeyDown({ key: 'z', target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1.05, 'z zooms in');
  dbg.onKeyDown({ key: 'x', target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'x zooms out');
  dbg.onKeyDown({ key: 'z', target: app.document.body, preventDefault() {} });
  dbg.onKeyDown({ key: 'z', target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1.1);
  dbg.onKeyDown({ key: 'c', target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'c resets the zoom');
  assert.ok(prevent.count >= 0);

  CFG.zoom = 0.8;
  app.paint();
  let pill = diagPill(app, /^zoom /);
  assert.equal(pill.textContent, 'zoom 0.80x');
  assert.notEqual(pill.style.display, 'none');
  CFG.zoom = 1;
  app.paint();
  pill = diagPill(app, /^zoom /);
  assert.equal(pill.style.display, 'none', 'the zoom pill hides at 1.00x');
});

test('typing in a form control ignores hotkeys and wheel zoom', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.zoom = 1;
  CFG.boost = true;
  const input = { tagName: 'INPUT' };
  const area = { tagName: 'TEXTAREA' };
  dbg.onKeyDown({ key: 'z', target: input, preventDefault() {} });
  dbg.onKeyDown({ key: 'F9', target: area, preventDefault() {} });
  dbg.onWheel({ deltaY: -100, target: area, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'typing does not change the zoom');
  assert.equal(CFG.boost, true, 'typing does not toggle boost');
  dbg.onKeyDown({ key: 'F9', target: app.document.body, preventDefault() {} });
  assert.equal(CFG.boost, false, 'F9 still works outside a form control');
  dbg.onKeyDown({ key: 'z', ctrlKey: true, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'ctrl+z is left to the browser');
});

test('the screenshot button and p key save the game canvas', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const origCreate = app.document.createElement;
  let anchor = null;
  let calls = 0;
  app.document.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'a') el.click = () => { anchor = el; };
    return el;
  };
  app.window.mc = { toDataURL: (type) => { calls += 1; assert.equal(type, 'image/png'); return 'data:image/png;base64,AA=='; } };
  assert.equal(dbg.takeScreenshot(), true);
  assert.equal(calls, 1);
  assert.match(anchor.download, /^slither-\d+\.png$/);
  assert.equal(anchor.href, 'data:image/png;base64,AA==');

  const playSec = body(app).children.find((el) => el.className === 'sob-sec' && el.children.some((c) => c.textContent === 'test sound'));
  const shot = playSec.children.find((c) => c.textContent === 'screenshot');
  assert.ok(shot, 'the screenshot button sits in the play header');
  anchor = null;
  shot.click();
  assert.ok(anchor, 'the button saves a screenshot');
  assert.equal(savedText(app), 'screenshot');

  app.window.mc = { toDataURL: () => { throw new Error('tainted'); } };
  assert.equal(dbg.takeScreenshot(), false, 'a tainted canvas fails closed');
  anchor = null;
  dbg.onKeyDown({ key: 'p', target: app.document.body, preventDefault() {} });
  assert.equal(anchor, null);
  assert.equal(savedText(app), 'no screenshot');
  app.document.createElement = origCreate;
});

test('the server pill shows the game server address while live', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = app.window;
  assert.equal(dbg.serverLabel({ bso: { ip: '1.2.3.4', po: '443' } }), '1.2.3.4:443');
  assert.equal(dbg.serverLabel({ bso: { ip: '1.2.3.4' } }), '1.2.3.4');
  assert.equal(dbg.serverLabel({ server_ip: '5.6.7.8' }), '5.6.7.8');
  assert.equal(dbg.serverLabel({}), '');
  w.playing = true;
  w.bso = { ip: '1.2.3.4', po: '443' };
  app.paint();
  let pill = diagPill(app, /^server /);
  assert.equal(pill.textContent, 'server 1.2.3.4:443');
  assert.notEqual(pill.style.display, 'none');
  w.playing = false;
  app.paint();
  pill = diagPill(app, /^server /);
  assert.equal(pill.style.display, 'none', 'the server pill hides in the menu');
  w.playing = true;
  delete w.bso;
  app.paint();
  pill = diagPill(app, /^server /);
  assert.equal(pill.style.display, 'none', 'no server data means no pill');
});

test('the stealth chip keeps its dot after the panel toggles', () => {
  const app = boot();
  const { CFG } = app.hook;
  const chip = app.chip;
  const close = app.panel.children[0].children.find((el) => String(el.className).includes('sob-x'));
  CFG.human.stealth = true;
  close.click();
  assert.equal(chip.textContent, '\u00b7', 'the closed stealth chip keeps its dot');
  chip.click();
  close.click();
  assert.equal(chip.textContent, '\u00b7', 'reopening and closing keeps the dot');
  CFG.human.stealth = false;
  chip.click();
  close.click();
  assert.equal(chip.textContent, 'wraith', 'a normal chip reads wraith');
});

test('the new rows and keys line are wired into the panel tabs', () => {
  const app = boot();
  const rHud = row(app, 'hud');
  const rWheel = row(app, 'wheel zoom');
  assert.ok(rHud, 'hud row exists');
  assert.ok(rWheel, 'wheel zoom row exists');
  assert.equal(rHud.getAttribute('data-tab'), 'play');
  assert.equal(rHud.getAttribute('data-adv'), '1');
  assert.equal(rWheel.getAttribute('data-tab'), 'tune');
  assert.equal(rWheel.getAttribute('data-adv'), '1');
  const keys = body(app).children.find((el) => String(el.className).includes('sob-keys'));
  assert.ok(keys, 'the keys line exists');
  assert.equal(keys.getAttribute('data-tab'), 'config');
  assert.equal(keys.getAttribute('data-adv'), '1');
  assert.match(keys.textContent, /p screenshot/);
  assert.match(keys.textContent, /z\/x\/c zoom/);
  const tuneSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('tuning'));
  assert.ok(tuneSec.children.some((c) => c.textContent === 'reset zoom'), 'the reset zoom button sits in tuning');
  assert.match(source, /if \(e\.target === pClose \|\| e\.target === pTheme \|\| e\.target === pMode\) return;/);
  assert.match(source, /<b>p<\/b> shot/);
});

test('config load and import keep the hud and wheel zoom toggles', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  assert.equal(CFG.hud, true);
  assert.equal(CFG.wheelZoom, true);
  assert.equal(dbg.importCfg(JSON.stringify({ hud: false, wheelZoom: false })), true);
  assert.equal(CFG.hud, false);
  assert.equal(CFG.wheelZoom, false);
  assert.equal(dbg.importCfg(JSON.stringify({ hud: 0, wheelZoom: 0 })), true);
  assert.equal(CFG.hud, true, 'hud only turns off with false');
  assert.equal(CFG.wheelZoom, true, 'wheelZoom only turns off with false');
  const loaded = boot({ 'sl.ui': JSON.stringify({ hud: false, wheelZoom: false }) });
  assert.equal(loaded.hook.CFG.hud, false);
  assert.equal(loaded.hook.CFG.wheelZoom, false);
});

test('diagnostics mark a waiting game as warn', () => {
  const app = boot();
  const w = app.window;
  w.playing = undefined;
  w.slither = undefined;
  app.paint();
  const pill = diagPill(app, /^game /);
  assert.equal(pill.textContent, 'game waiting');
  assert.equal(pill.className, 'warn');
});

test('zoom clamps at both ends and reset zoom returns to 1.00x', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.zoom = 1.5;
  dbg.onWheel({ deltaY: -100, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1.5, 'zoom stops at 1.50x');
  CFG.zoom = 0.5;
  dbg.onWheel({ deltaY: 100, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 0.5, 'zoom stops at 0.50x');
  CFG.zoom = 0.75;
  dbg.resetZoom();
  assert.equal(CFG.zoom, 1, 'reset zoom returns to 1.00x');
  CFG.wheelZoom = false;
  dbg.onWheel({ deltaY: -100, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'wheel zoom off ignores the wheel');
  CFG.wheelZoom = true;
  const panel = app.panel;
  panel.contains = (t) => t === panel;
  dbg.onWheel({ deltaY: -100, target: panel, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'the wheel over the panel is ignored');
});
