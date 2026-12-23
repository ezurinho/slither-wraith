'use strict';

// Round 6.52: keybind remap, low graphics, best server and shot on kill.
// - Keys can be rebound, swapped, reset and sanitized; the keys line and footer
//   follow the current keys.
// - Low graphics uses the game's own quality flag and leaves the game alone
//   when the row is off.
// - Best server picks the active server with the lowest ping.
// - Shot on kill saves a PNG when a kill is recorded.
// - Non-steering rows keep the play preset.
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

function body(app) {
  return app.panel.children[1];
}

function row(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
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

function keyButton(app, label) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && String(el.className).includes('sob-key-btn') && String(el.textContent).toLowerCase() === label);
}

function toggleRow(app, label) {
  const r = row(app, label);
  assert.ok(r, label + ' row exists');
  r._box.checked = !r._box.checked;
  for (const fn of r._box.listeners.change || []) fn();
}

test('the userscript carries ' + VERSION + ' and exposes the new helpers', () => {
  assert.equal(VERSION, '6.58.0');
  assert.ok(source.includes('// @version      6.58.0'));
  assert.ok(source.includes('const VERSION = "6.58.0";'));
  assert.ok(meta.includes('// @version      6.58.0'));
  const app = boot();
  for (const name of ['bestServer', 'applyLowGraphics', 'keyAction', 'keyFor', 'setKey', 'resetKeys', 'normKey', 'keyLabel', 'keysLineText', 'keyHelpHtml', 'startRebind', 'cancelRebind', 'finishRebind']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('normKey and keyLabel keep simple keys and reject junk', () => {
  const app = boot();
  const { normKey, keyLabel } = app.hook.dbg;
  assert.equal(normKey('p'), 'p');
  assert.equal(normKey('P'), 'p');
  assert.equal(normKey('f6'), 'F6');
  assert.equal(normKey('F10'), 'F10');
  assert.equal(normKey(' '), 'Space');
  assert.equal(normKey('space'), 'Space');
  assert.equal(normKey('ArrowUp'), 'ArrowUp');
  assert.equal(normKey('PageDown'), 'PageDown');
  assert.equal(normKey('F11'), '');
  assert.equal(normKey('F12'), '');
  assert.equal(normKey('Shift'), '');
  assert.equal(normKey('Control'), '');
  assert.equal(normKey('Escape'), '');
  assert.equal(normKey(''), '');
  assert.equal(normKey(null), '');
  assert.equal(keyLabel('F6'), 'f6');
  assert.equal(keyLabel('ArrowUp'), 'up');
  assert.equal(keyLabel('PageDown'), 'pgdn');
  assert.equal(keyLabel('Space'), 'space');
});

test('setKey swaps a used key, saves and resetKeys restores defaults', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  assert.equal(dbg.keyFor('panel'), 'F7');
  assert.equal(dbg.keyAction('F7'), 'panel');
  assert.equal(dbg.setKey('panel', 'q'), true);
  assert.equal(CFG.keys.panel, 'q');
  assert.equal(dbg.keyAction('q'), 'panel');
  assert.equal(dbg.keyAction('F7'), '');
  assert.equal(JSON.parse(app.store.get('sl.ui')).keys.panel, 'q');
  assert.equal(dbg.setKey('boost', 'q'), true);
  assert.equal(CFG.keys.boost, 'q');
  assert.equal(CFG.keys.panel, 'F9', 'the old boost key moves to panel');
  assert.equal(dbg.setKey('panel', 'Shift'), false, 'modifier keys are rejected');
  assert.equal(dbg.setKey('panel', 'F11'), false, 'F11 is rejected');
  assert.equal(dbg.setKey('nope', 'q'), false, 'unknown actions are rejected');
  assert.equal(CFG.keys.panel, 'F9');
  dbg.resetKeys();
  assert.equal(CFG.keys.panel, 'F7');
  assert.equal(CFG.keys.boost, 'F9');
  assert.equal(JSON.parse(app.store.get('sl.ui')).keys.panel, 'F7');
});

test('config load sanitizes bad and duplicate keys', () => {
  const app = boot({
    'sl.ui': JSON.stringify({
      keys: { log: 'F7', panel: 'F7', boost: 'bad key', shot: 'F11', zoomIn: 'Space' },
    }),
  });
  const { CFG } = app.hook;
  assert.equal(CFG.keys.log, 'F7');
  assert.equal(CFG.keys.panel, 'F6', 'a duplicate falls back to a free default');
  assert.equal(CFG.keys.boost, 'F9', 'junk falls back to the default');
  assert.equal(CFG.keys.shot, 'p', 'F11 falls back to the default');
  assert.equal(CFG.keys.zoomIn, 'Space');
  const names = Object.values(CFG.keys);
  assert.equal(new Set(names).size, names.length, 'every action keeps a unique key');
});

test('the keys card rebinds a key, cancels with Escape and updates the lines', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const panelBtn = keyButton(app, 'f7');
  assert.ok(panelBtn, 'the panel key button exists');
  panelBtn.click();
  assert.equal(S.rebind, 'panel');
  assert.equal(panelBtn.textContent, 'press a key');
  assert.match(panelBtn.className, /wait/);
  dbg.onKeyDown({ key: 'q', preventDefault() {} });
  assert.equal(CFG.keys.panel, 'q');
  assert.equal(S.rebind, '');
  assert.equal(panelBtn.textContent, 'q');
  assert.equal(panelBtn.className, 'sob-mini sob-key-btn');
  const keysLine = body(app).children.find((el) => String(el.className).includes('sob-keys'));
  assert.match(keysLine.textContent, /q panel/);
  assert.match(dbg.keyHelpHtml(), /<b>q<\/b> panel/);
  const before = app.panel.style.display;
  dbg.onKeyDown({ key: 'q', preventDefault() {} });
  const after = app.panel.style.display;
  assert.notEqual(after, before, 'the new key toggles the panel');
  dbg.onKeyDown({ key: 'F7', preventDefault() {} });
  assert.equal(app.panel.style.display, after, 'the old key no longer toggles the panel');
  dbg.onKeyDown({ key: 'q', preventDefault() {} });
  assert.equal(app.panel.style.display, before, 'the new key toggles it back');

  const botBtn = keyButton(app, 'f8');
  botBtn.click();
  assert.equal(S.rebind, 'bot');
  dbg.onKeyDown({ key: 'Escape', preventDefault() {} });
  assert.equal(S.rebind, '');
  assert.equal(CFG.keys.bot, 'F8');
  assert.equal(botBtn.textContent, 'f8');

  dbg.setKey('panel', 'q');
  const reset = button(app, 'reset keys');
  assert.ok(reset, 'the reset keys button exists');
  reset.click();
  assert.equal(CFG.keys.panel, 'F7');
  assert.equal(savedText(app), 'keys reset');
});

test('held keys repeat only for zoom in and zoom out', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.enabled = true;
  CFG.boost = true;
  CFG.zoom = 1;
  dbg.onKeyDown({ key: 'F8', repeat: true, preventDefault() {} });
  assert.equal(CFG.enabled, true, 'held F8 does not toggle the bot');
  dbg.onKeyDown({ key: 'F9', repeat: true, preventDefault() {} });
  assert.equal(CFG.boost, true, 'held F9 does not toggle boost');
  dbg.onKeyDown({ key: 'z', repeat: true, preventDefault() {} });
  assert.equal(CFG.zoom, 1.05, 'held z keeps zooming in');
  dbg.onKeyDown({ key: 'x', repeat: true, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'held x keeps zooming out');
  dbg.onKeyDown({ key: 'c', repeat: true, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'held c does not reset again');
});

test('low graphics uses the game quality flag and leaves the game alone when off', () => {
  const untouched = boot({ qual: '0' });
  assert.equal(untouched.store.get('qual'), '0', 'off does not touch the game quality');
  assert.equal(untouched.window.want_quality, undefined);
  assert.equal(untouched.hook.S.lowApplied, false);

  const app = boot();
  const { CFG, S, dbg } = app.hook;
  assert.equal(CFG.lowGraphics, false);
  assert.equal(dbg.applyLowGraphics(false, false), false);
  assert.equal(app.store.get('qual'), undefined);
  assert.equal(dbg.applyLowGraphics(true, false), true);
  assert.equal(app.store.get('qual'), '0');
  assert.equal(app.window.want_quality, 0);
  assert.equal(app.window.high_quality, false);
  assert.equal(S.lowApplied, true);
  assert.equal(dbg.applyLowGraphics(false, true), false);
  assert.equal(app.store.get('qual'), '1');
  assert.equal(app.window.want_quality, 1);
  assert.equal(app.window.high_quality, true);
  assert.equal(S.lowApplied, false);

  toggleRow(app, 'low graphics');
  assert.equal(CFG.lowGraphics, true);
  assert.equal(app.store.get('qual'), '0');
  assert.equal(app.window.want_quality, 0);
  assert.equal(app.window.high_quality, false);
  app.paint();
  const diag = findDeep(app.panel, (el) => el.className === 'sob-diag');
  const lowPill = diag.children.find((el) => el.textContent === 'low graphics');
  assert.ok(lowPill, 'the low graphics pill exists');
  assert.notEqual(lowPill.style.display, 'none', 'the pill shows while low graphics is on');
  toggleRow(app, 'low graphics');
  assert.equal(CFG.lowGraphics, false);
  assert.equal(app.store.get('qual'), '1');
  assert.equal(app.window.want_quality, 1);
  assert.equal(app.window.high_quality, true);
  app.paint();
  assert.equal(lowPill.style.display, 'none', 'the pill hides when low graphics is off');
});

test('low graphics loads from saved config and sanitizes to true only', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ lowGraphics: true }) });
  assert.equal(app.hook.CFG.lowGraphics, true);
  assert.equal(app.store.get('qual'), '0');
  assert.equal(app.window.want_quality, 0);
  assert.equal(app.window.high_quality, false);
  const junk = boot({ 'sl.ui': JSON.stringify({ lowGraphics: 'yes' }) });
  assert.equal(junk.hook.CFG.lowGraphics, false);
  assert.equal(junk.store.get('qual'), undefined);
});

test('bestServer picks the active server with the lowest ping', () => {
  const app = boot();
  const { bestServer } = app.hook.dbg;
  assert.equal(bestServer(app.window), null, 'no list means no best server');
  app.window.sos = [
    { ip: '9.9.9.9', po: 443, ptm: 1, ac: 999, active: false },
    { ip: '1.1.1.1', po: 443, ptm: 9999999, ac: 50, active: true },
    { ip: '2.2.2.2', po: 444, ptm: 80, ac: 10, active: true },
    { ip: '3.3.3.3', po: 445, ptm: 40, ac: 20, active: true },
    { ip: '4.4.4.4', po: 446, ptm: 40, ac: 90, active: true },
  ];
  const best = bestServer(app.window);
  assert.equal(best.label, '4.4.4.4:446', 'the lowest ping wins; a tie picks more players');
  app.window.sos = [
    { ip: '1.1.1.1', po: 443, ptm: 9999999, ac: 50, active: true },
    { ip: '2.2.2.2', po: 444, ptm: 9999999, ac: 10, active: true },
  ];
  assert.equal(bestServer(app.window).label, '1.1.1.1:443', 'with no ping it picks the busiest active server');
  app.window.sos = [{ ip: '9.9.9.9', po: 443, ptm: 1, ac: 999, active: false }];
  assert.equal(bestServer(app.window), null, 'inactive servers are ignored');
});

test('the best button joins the best server and updates the server line', () => {
  const app = boot();
  const { S } = app.hook;
  const calls = [];
  let connects = 0;
  app.window.playing = false;
  app.window.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
  ];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.connect = () => { connects += 1; };
  const bestBtn = button(app, 'best');
  assert.ok(bestBtn, 'the best server button exists');
  bestBtn.click();
  assert.deepEqual(calls, [['1.2.3.4', 443, null]]);
  assert.equal(connects, 1, 'from the menu it connects');
  assert.equal(S.forcedServer, '1.2.3.4:443');
  const nowLine = body(app).children.find((el) => String(el.className).includes('sob-server-now'));
  assert.equal(nowLine.textContent, 'server set 1.2.3.4:443 \u00b7 next join');
  assert.equal(savedText(app), 'connecting');
});

test('shot on kill saves a PNG only when the row is on and a kill is recorded', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  assert.equal(CFG.autoShotKill, false);
  const origMc = app.window.mc;
  const origCreate = app.document.createElement;
  let anchor = null;
  app.window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
  app.document.createElement = function (tag) {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'a') el.click = function () { anchor = el; };
    return el;
  };
  dbg.recordKill(1000);
  assert.equal(anchor, null, 'off by default');
  assert.equal(S.kills, 1);
  toggleRow(app, 'shot on kill');
  assert.equal(CFG.autoShotKill, true);
  dbg.recordKill(2000);
  assert.ok(anchor, 'a kill saves a PNG');
  assert.match(anchor.download, /^slither-\d+\.png$/);
  assert.equal(anchor.href, 'data:image/png;base64,AA==');
  assert.equal(savedText(app), 'screenshot');
  anchor = null;
  app.window.mc = null;
  dbg.recordKill(3000);
  assert.equal(anchor, null, 'a bad canvas saves nothing');
  assert.equal(savedText(app), 'no screenshot');
  app.window.mc = origMc;
  app.document.createElement = origCreate;
});

test('non-steering rows keep the play preset and boost rows still mark custom', () => {
  const app = boot();
  const { CFG } = app.hook;
  CFG.preset = 'normal';
  for (const label of ['shot on death', 'shot on kill', 'random skin', 'low graphics', 'hud', 'sound cues', 'break timer', 'stats strip', 'wheel zoom', 'circle prey', 'hunt assist', 'value food']) {
    toggleRow(app, label);
    assert.equal(CFG.preset, 'normal', label + ' keeps the preset');
  }
  toggleRow(app, 'boost');
  assert.equal(CFG.preset, 'custom', 'the boost row still marks custom');
});

test('the keys card and new rows are wired into the panel tabs', () => {
  const app = boot();
  const keysSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'keys');
  assert.ok(keysSec, 'the keys section exists');
  assert.equal(keysSec.getAttribute('data-tab'), 'config');
  assert.equal(keysSec.getAttribute('data-adv'), '1');
  const keysBox = body(app).children.find((el) => el.className === 'sob-keybox');
  assert.ok(keysBox, 'the keys box exists');
  assert.equal(keysBox.getAttribute('data-tab'), 'config');
  assert.equal(keysBox.getAttribute('data-adv'), '1');
  const allBtns = [];
  (function walk(el) {
    if (!el) return;
    if (el.tagName === 'BUTTON' && String(el.className).includes('sob-key-btn')) allBtns.push(el);
    for (const c of el.children || []) walk(c);
  })(keysBox);
  assert.equal(allBtns.length, 9, 'nine keys can be changed');
  assert.deepEqual(allBtns.map((b) => b.textContent), ['f6', 'f7', 'f8', 'f9', 'f10', 'p', 'z', 'x', 'c']);
  assert.ok(button(app, 'reset keys'), 'the reset keys button exists');
  const keysLine = body(app).children.find((el) => String(el.className).includes('sob-keys'));
  assert.ok(keysLine, 'the keys line exists');
  assert.equal(keysLine.getAttribute('data-tab'), 'config');
  assert.equal(keysLine.getAttribute('data-adv'), '1');
  assert.match(keysLine.textContent, /f6 log/);
  assert.match(keysLine.textContent, /p screenshot/);
  assert.match(keysLine.textContent, /z\/x\/c zoom/);
  const shotKill = row(app, 'shot on kill');
  assert.equal(shotKill.getAttribute('data-tab'), 'play');
  assert.equal(shotKill.getAttribute('data-adv'), '1');
  const low = row(app, 'low graphics');
  assert.equal(low.getAttribute('data-tab'), 'play');
  assert.equal(low.getAttribute('data-adv'), '1');
  const best = button(app, 'best');
  assert.ok(best, 'the best server button exists');
});

test('config export, import and reset carry keys, low graphics and shot on kill', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  dbg.setKey('panel', 'q');
  const text = dbg.exportCfg();
  assert.match(text, /"panel": "q"/);
  assert.equal(dbg.importCfg(JSON.stringify({ keys: { panel: 'x' }, lowGraphics: true, autoShotKill: true })), true);
  assert.equal(CFG.keys.panel, 'x');
  assert.equal(CFG.lowGraphics, true);
  assert.equal(CFG.autoShotKill, true);
  dbg.syncPanel();
  assert.equal(app.store.get('qual'), '0');
  assert.equal(app.window.want_quality, 0);
  const reset = button(app, 'reset defaults');
  assert.ok(reset, 'the reset defaults button exists');
  reset.click();
  assert.equal(CFG.keys.panel, 'F7');
  assert.equal(CFG.lowGraphics, false);
  assert.equal(CFG.autoShotKill, false);
  assert.equal(app.store.get('qual'), '1', 'reset turns low graphics back off');
  assert.equal(app.window.want_quality, 1);
});
