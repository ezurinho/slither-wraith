'use strict';

// Round 6.55: IPv6 server labels, saved player name and cosmetic picker.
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

test('the userscript carries ' + VERSION + ' and exposes the server, name and cosmetic helpers', () => {
  assert.equal(VERSION, '6.63.0');
  assert.ok(source.includes('// @version      6.63.0'));
  assert.ok(source.includes('const VERSION = "6.63.0";'));
  assert.ok(meta.includes('// @version      6.63.0'));
  const app = boot();
  for (const name of [
    'serverAddr', 'readName', 'writeName', 'applyName', 'clearName',
    'cosmeticMax', 'cosmeticUnlocked', 'cosmeticCurrent', 'cosmeticApply',
    'cosmeticNext', 'cosmeticPrev', 'cosmeticClear', 'cosmeticLabel',
  ]) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('serverAddr brackets IPv6 and keeps IPv4 and hostnames plain', () => {
  const { serverAddr } = boot().hook.dbg;
  assert.equal(serverAddr('1.2.3.4', 443), '1.2.3.4:443');
  assert.equal(serverAddr('1.2.3.4', '443'), '1.2.3.4:443');
  assert.equal(serverAddr('2001:db8::1', 443), '[2001:db8::1]:443');
  assert.equal(serverAddr('[2001:db8::1]', 443), '[2001:db8::1]:443');
  assert.equal(serverAddr('some.server', 444), 'some.server:444');
  assert.equal(serverAddr('', 443), '');
  assert.equal(serverAddr('1.2.3.4', ''), '1.2.3.4');
});

test('IPv6 servers show bracketed labels in the pill, list, forced line and saved list', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  app.window.bso = { ip: '2001:db8::1', po: '443' };
  assert.equal(dbg.serverLabel(app.window), '[2001:db8::1]:443');
  app.window.sos = [
    { ip: '2001:db8::1', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '1.2.3.4', po: 443, ptm: 88, ac: 64, active: true },
  ];
  const list = dbg.serverList(app.window, 4);
  assert.equal(list[0].label, '[2001:db8::1]:443');
  assert.equal(list[1].label, '1.2.3.4:443');
  delete app.window.bso;
  const calls = [];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.playing = true;
  const res = dbg.joinServer('2001:db8::1', 443);
  assert.equal(res.ok, true);
  assert.equal(S.forcedServer, '[2001:db8::1]:443');
  assert.equal(dbg.serverNowText(), 'server set [2001:db8::1]:443 \u00b7 next join');
  assert.deepEqual(calls, [['2001:db8::1', 443, null]]);
  assert.equal(dbg.saveServer('2001:db8::1', 443), true);
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['[2001:db8::1]:443']);
});

test('readName and writeName trim, cap at 24 chars and clear on empty', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.readName(), '');
  assert.equal(dbg.writeName('  ezurinho  '), 'ezurinho');
  assert.equal(app.store.get('sl.name'), 'ezurinho');
  assert.equal(dbg.readName(), 'ezurinho');
  assert.equal(dbg.writeName('123456789012345678901234567890'), '123456789012345678901234');
  assert.equal(app.store.get('sl.name'), '123456789012345678901234');
  assert.equal(dbg.writeName(''), '');
  assert.equal(app.store.get('sl.name'), undefined);
  assert.equal(dbg.readName(), '');
});

test('applyName fills the game name box on boot and clearName empties it', () => {
  const nick = makeElement('input');
  const app = boot({ 'sl.name': 'ezurinho' }, { elements: { nick } });
  assert.equal(nick.value, 'ezurinho', 'boot fills the name box');
  assert.equal(nick.events.length, 1, 'boot fires one input event');
  assert.equal(nick.events[0].type, 'input');
  const { dbg } = app.hook;
  nick.value = 'other';
  assert.equal(dbg.applyName(), 'ezurinho', 'applyName puts the saved name back');
  assert.equal(nick.value, 'ezurinho');
  assert.equal(dbg.clearName(), true);
  assert.equal(app.store.get('sl.name'), undefined);
  assert.equal(nick.value, '');
  assert.equal(dbg.applyName(), '', 'no saved name leaves the box alone');
  assert.equal(nick.value, '');
});

test('the name card saves and clears the player name', () => {
  const nick = makeElement('input');
  const app = boot({}, { elements: { nick } });
  const input = findDeep(body(app), (el) => el.className === 'sob-name-input');
  const nameRow = body(app).children.find((el) => el.className === 'sob-name-row');
  const set = findDeep(nameRow, (el) => el && el.tagName === 'BUTTON' && el.textContent === 'set');
  const clear = findDeep(nameRow, (el) => el && el.tagName === 'BUTTON' && el.textContent === 'clear');
  assert.ok(input && set && clear, 'the name card controls exist');
  input.value = '  ezurinho  ';
  set.click();
  assert.equal(app.store.get('sl.name'), 'ezurinho');
  assert.equal(nick.value, 'ezurinho');
  assert.equal(input.value, 'ezurinho');
  assert.equal(savedText(app), 'name saved');
  clear.click();
  assert.equal(app.store.get('sl.name'), undefined);
  assert.equal(nick.value, '');
  assert.equal(input.value, '');
  assert.equal(savedText(app), 'name cleared');
  input.value = '   ';
  set.click();
  assert.equal(app.store.get('sl.name'), undefined);
  assert.equal(savedText(app), 'name cleared');
});

test('cosmeticUnlocked follows actco and falls back to all when actco is missing', () => {
  const app = boot();
  const { dbg } = app.hook;
  app.window.accessories = ['oakley', 'graduation', 'funkystar', 'headphones'];
  app.window.actco = [1, 0, 1, 0];
  assert.equal(dbg.cosmeticMax(), 4);
  assert.deepEqual(Array.from(dbg.cosmeticUnlocked()), [0, 2]);
  app.window.actco = [0, 0, 0, 0];
  assert.deepEqual(Array.from(dbg.cosmeticUnlocked()), []);
  delete app.window.actco;
  assert.deepEqual(Array.from(dbg.cosmeticUnlocked()), [0, 1, 2, 3]);
  delete app.window.accessories;
  assert.equal(dbg.cosmeticMax(), 32);
});

test('cosmeticNext, cosmeticPrev, cosmeticClear and cosmeticLabel work on unlocked items', () => {
  const app = boot();
  const { dbg } = app.hook;
  app.window.accessories = ['oakley', 'graduation', 'funkystar', 'headphones'];
  app.window.actco = [1, 0, 1, 0];
  app.window.slither = { accessory: -1 };
  assert.equal(dbg.cosmeticCurrent(), -1);
  assert.equal(dbg.cosmeticLabel(), 'cosmetic none');
  assert.equal(dbg.cosmeticNext(), 0);
  assert.equal(app.window.slither.accessory, 0);
  assert.equal(app.store.get('cosmetic'), '0');
  assert.equal(dbg.cosmeticLabel(), 'cosmetic oakley');
  assert.equal(dbg.cosmeticNext(), 2);
  assert.equal(dbg.cosmeticLabel(), 'cosmetic funkystar');
  assert.equal(dbg.cosmeticNext(), 0, 'next wraps');
  assert.equal(dbg.cosmeticPrev(), 2, 'prev wraps');
  assert.equal(dbg.cosmeticClear(), -1);
  assert.equal(app.window.slither.accessory, -1);
  assert.equal(app.store.get('cosmetic'), '-1');
  assert.equal(dbg.cosmeticLabel(), 'cosmetic none');
  assert.equal(dbg.cosmeticApply(99), -1, 'out of range falls back to none');
  app.window.actco = [0, 0, 0, 0];
  assert.equal(dbg.cosmeticNext(), -1, 'no unlocked items means none');
});

test('the cosmetic card cycles unlocked items and shows the label', () => {
  const app = boot();
  app.window.accessories = ['oakley', 'graduation', 'funkystar', 'headphones'];
  app.window.actco = [1, 0, 1, 0];
  app.window.slither = { accessory: -1 };
  const next = button(app, 'next cosmetic');
  const prev = button(app, 'prev cosmetic');
  const none = button(app, 'none');
  assert.ok(next && prev && none, 'the cosmetic buttons exist');
  const line = body(app).children.find((el) => el.className === 'sob-skin-now' && el.textContent === 'cosmetic none');
  assert.ok(line, 'the cosmetic line exists');
  next.click();
  assert.equal(app.window.slither.accessory, 0);
  assert.equal(line.textContent, 'cosmetic oakley');
  assert.equal(savedText(app), 'cosmetic oakley');
  next.click();
  assert.equal(app.window.slither.accessory, 2);
  assert.equal(line.textContent, 'cosmetic funkystar');
  prev.click();
  assert.equal(app.window.slither.accessory, 0);
  none.click();
  assert.equal(app.window.slither.accessory, -1);
  assert.equal(line.textContent, 'cosmetic none');
  assert.equal(savedText(app), 'cosmetic none');
  assert.equal(app.store.get('cosmetic'), '-1');
});

test('the cosmetic card and name card are wired into the tabs', () => {
  const app = boot();
  const sub = body(app).children.find((el) => el.className === 'sob-sub' && el.textContent === 'cosmetic');
  assert.ok(sub, 'the cosmetic sub-header exists');
  assert.equal(sub.getAttribute('data-tab'), 'play');
  assert.equal(sub.getAttribute('data-adv'), '1');
  for (const label of ['prev cosmetic', 'next cosmetic', 'none']) {
    const b = button(app, label);
    assert.ok(b, label + ' exists');
    assert.equal(b.getAttribute('data-adv'), '1');
  }
  const nameSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'name');
  assert.ok(nameSec, 'the name section exists');
  assert.equal(nameSec.getAttribute('data-tab'), 'config');
  assert.equal(nameSec.getAttribute('data-adv'), '1');
  const nameRow = body(app).children.find((el) => el.className === 'sob-name-row');
  assert.ok(nameRow, 'the name row exists');
  assert.equal(nameRow.getAttribute('data-tab'), 'config');
  assert.equal(nameRow.getAttribute('data-adv'), '1');
  const input = findDeep(body(app), (el) => el.className === 'sob-name-input');
  assert.ok(input, 'the name input exists');
  assert.equal(input.getAttribute('data-adv'), '1');
});
