'use strict';

// Round 6.53: saved servers and the skin picker.
// - Saved servers live in sl.srv, are sanitized, deduped and capped at 8.
// - The server card saves the current, forced or typed server, joins saved
//   servers, removes one or clears all.
// - The skin card adds prev skin and a skin number input; skin 42 stays
//   skipped unless the 2016 flag is on.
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

function savedBox(app) {
  return body(app).children.find((el) => el.className === 'sob-srv-saved');
}

function savedRows(app) {
  const box = savedBox(app);
  return box ? box.children : [];
}

function savedJoinButtons(app) {
  return savedRows(app).map((row) => row.children.find((c) => c.tagName === 'BUTTON' && String(c.className).includes('sob-srv')));
}

function savedRemoveButtons(app) {
  return savedRows(app).map((row) => row.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'x'));
}

function textOf(el) {
  if (!el) return '';
  return String(el.textContent || '') + (el.children || []).map(textOf).join('');
}

test('the userscript carries ' + VERSION + ' and exposes the saved server and skin helpers', () => {
  assert.equal(VERSION, '6.70.0');
  assert.ok(source.includes('// @version      6.70.0'));
  assert.ok(source.includes('const VERSION = "6.70.0";'));
  assert.ok(meta.includes('// @version      6.70.0'));
  const app = boot();
  for (const name of ['readSavedServers', 'writeSavedServers', 'saveServer', 'removeSavedServer', 'clearSavedServers', 'skinPrev', 'skinSet', 'refreshSavedServers']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('readSavedServers sanitizes junk, duplicates and the eight-row cap', () => {
  const app = boot({
    'sl.srv': JSON.stringify([
      '1.2.3.4:443',
      { ip: '5.6.7.8', po: 444 },
      '1.2.3.4:443',
      'bad',
      '9.9.9.9:0',
      { label: '[2001:db8::1]:443' },
      '2.2.2.2:443',
      '3.3.3.3:443',
      '4.4.4.4:443',
      '5.5.5.5:443',
      '6.6.6.6:443',
      '7.7.7.7:443',
    ]),
  });
  const list = app.hook.dbg.readSavedServers();
  assert.equal(list.length, 8, 'the list is capped at eight');
  assert.deepEqual(Array.from(list, (s) => s.label), ['1.2.3.4:443', '5.6.7.8:444', '[2001:db8::1]:443', '2.2.2.2:443', '3.3.3.3:443', '4.4.4.4:443', '5.5.5.5:443', '6.6.6.6:443']);
  const bad = boot({ 'sl.srv': '{bad json' });
  assert.deepEqual(Array.from(bad.hook.dbg.readSavedServers()), []);
  const notArray = boot({ 'sl.srv': JSON.stringify({ a: 1 }) });
  assert.deepEqual(Array.from(notArray.hook.dbg.readSavedServers()), []);
});

test('saveServer adds, dedupes and caps; removeSavedServer and clearSavedServers work', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.saveServer('1.2.3.4', 443), true);
  assert.equal(dbg.saveServer('1.2.3.4', 443), true, 'saving the same server again is fine');
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['1.2.3.4:443']);
  assert.equal(dbg.saveServer('bad host', 443), false);
  assert.equal(dbg.saveServer('1.2.3.4', 0), false);
  for (let i = 1; i <= 10; i += 1) dbg.saveServer(i + '.' + i + '.' + i + '.' + i, 443);
  const list = dbg.readSavedServers();
  assert.equal(list.length, 8);
  assert.equal(list[0].label, '3.3.3.3:443', 'the oldest saved server drops off');
  assert.equal(list[7].label, '10.10.10.10:443');
  assert.equal(dbg.removeSavedServer('3.3.3.3:443'), true);
  assert.equal(dbg.readSavedServers().length, 7);
  assert.equal(dbg.removeSavedServer('3.3.3.3:443'), false, 'removing a missing server is false');
  assert.equal(dbg.removeSavedServer('bad'), false);
  assert.equal(dbg.clearSavedServers(), true);
  assert.equal(app.store.get('sl.srv'), undefined);
  assert.deepEqual(Array.from(dbg.readSavedServers()), []);
});

test('writeSavedServers stores labels only and drops junk', () => {
  const app = boot();
  const { dbg } = app.hook;
  const out = dbg.writeSavedServers(['1.2.3.4:443', { ip: '5.6.7.8', po: 444 }, 'bad', '1.2.3.4:443', '[2001:db8::1]:443']);
  assert.deepEqual(Array.from(out), ['1.2.3.4:443', '5.6.7.8:444', '[2001:db8::1]:443']);
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), Array.from(out));
  dbg.writeSavedServers([]);
  assert.equal(app.store.get('sl.srv'), undefined);
});

test('the server card saves the current server, joins saved rows and removes them', () => {
  const app = boot();
  const { S } = app.hook;
  const calls = [];
  let connects = 0;
  app.window.playing = false;
  app.window.bso = { ip: '1.2.3.4', po: '443' };
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.connect = () => { connects += 1; };
  const saveBtn = button(app, 'save');
  assert.ok(saveBtn, 'the save server button exists');
  saveBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['1.2.3.4:443']);
  assert.equal(savedText(app), 'server saved');
  assert.equal(savedRows(app).length, 1, 'the saved row shows');
  assert.notEqual(savedBox(app).style.display, 'none');
  const joinBtn = savedJoinButtons(app)[0];
  assert.ok(joinBtn, 'the saved row has a join button');
  assert.match(textOf(joinBtn), /1\.2\.3\.4:443/);
  joinBtn.click();
  assert.deepEqual(calls, [['1.2.3.4', 443, null]]);
  assert.equal(connects, 1);
  assert.equal(S.forcedServer, '1.2.3.4:443');
  assert.equal(savedText(app), 'connecting');
  const removeBtn = savedRemoveButtons(app)[0];
  assert.ok(removeBtn, 'the saved row has a remove button');
  removeBtn.click();
  assert.equal(app.store.get('sl.srv'), undefined);
  assert.equal(savedRows(app).length, 0);
  assert.equal(savedBox(app).style.display, 'none', 'the saved box hides when empty');
  assert.equal(savedText(app), 'saved removed');
});

test('the server card saves a forced server or the typed ip:port and clears all', () => {
  const app = boot();
  const { S } = app.hook;
  const saveBtn = button(app, 'save');
  const clearBtn = button(app, 'clear saved');
  assert.ok(saveBtn && clearBtn, 'save and clear saved buttons exist');
  delete app.window.bso;
  S.forcedServer = '9.9.9.9:443';
  saveBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['9.9.9.9:443']);
  S.forcedServer = '';
  const input = findDeep(body(app), (el) => el.className === 'sob-srv-input');
  input.value = '5.6.7.8:444';
  saveBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['9.9.9.9:443', '5.6.7.8:444']);
  input.value = 'bad';
  saveBtn.click();
  assert.equal(savedText(app), 'no server', 'junk input with no current server says no server');
  assert.equal(JSON.parse(app.store.get('sl.srv')).length, 2);
  clearBtn.click();
  assert.equal(app.store.get('sl.srv'), undefined);
  assert.equal(savedRows(app).length, 0);
  assert.equal(savedText(app), 'saved cleared');
});

test('saved servers show at boot and reset defaults keeps them', () => {
  const app = boot({ 'sl.srv': JSON.stringify(['1.2.3.4:443', '5.6.7.8:444']) });
  assert.equal(savedRows(app).length, 2, 'saved rows show at boot');
  assert.deepEqual(savedJoinButtons(app).map(textOf), ['1.2.3.4:443saved', '5.6.7.8:444saved']);
  const reset = button(app, 'reset defaults');
  assert.ok(reset, 'reset defaults exists');
  reset.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['1.2.3.4:443', '5.6.7.8:444'], 'reset defaults keeps saved servers');
  assert.equal(savedRows(app).length, 2);
});

test('skinPrev skips 42 backwards, wraps and handles an unknown skin', () => {
  const app = boot();
  const { dbg } = app.hook;
  const calls = [];
  app.window.max_skin_cv = 64;
  app.window.gw2k16 = false;
  app.window.slither = { rcv: 43 };
  app.window.setSkin = (self, cv, ca) => { calls.push([cv, ca]); self.rcv = cv; };
  assert.equal(dbg.skinPrev(), 41, '43 goes back to 41 and skips 42');
  assert.equal(app.window.slither.rcv, 41);
  assert.equal(app.store.get('snakercv'), '41');
  app.window.slither.rcv = 0;
  assert.equal(dbg.skinPrev(), 64, '0 wraps to the max skin');
  delete app.window.slither;
  app.store.delete('snakercv');
  assert.equal(dbg.skinPrev(), 64, 'an unknown skin goes to the max skin');
  app.window.slither = { rcv: 42 };
  app.window.gw2k16 = true;
  assert.equal(dbg.skinPrev(), 41, 'the 2016 flag allows 42 but prev still moves to 41');
  assert.deepEqual(calls.slice(0, 2), [[41, null], [64, null]]);
});

test('skinSet accepts 0 to max, rejects junk and skips 42 unless the flag is on', () => {
  const app = boot();
  const { dbg } = app.hook;
  app.window.max_skin_cv = 64;
  app.window.gw2k16 = false;
  app.window.slither = { rcv: 12 };
  app.window.setSkin = (self, cv, ca) => { self.rcv = cv; };
  assert.equal(dbg.skinSet(20), 20);
  assert.equal(app.window.slither.rcv, 20);
  assert.equal(app.store.get('snakercv'), '20');
  assert.equal(app.store.get('want_custom_skin'), '0');
  assert.equal(dbg.skinSet(' 7 '), 7);
  assert.equal(dbg.skinSet(64), 64);
  assert.equal(dbg.skinSet(42), 43, '42 is skipped unless the flag is on');
  app.window.gw2k16 = true;
  assert.equal(dbg.skinSet(42), 42, 'the 2016 flag allows 42');
  app.window.gw2k16 = false;
  assert.equal(dbg.skinSet(65), -1, 'above max is rejected');
  assert.equal(dbg.skinSet(-1), -1, 'below zero is rejected');
  assert.equal(dbg.skinSet(''), -1, 'empty is rejected');
  assert.equal(dbg.skinSet('abc'), -1, 'junk is rejected');
  assert.equal(app.window.slither.rcv, 42, 'a rejected set leaves the skin alone');
});

test('the skin card adds prev skin and a skin number input', () => {
  const app = boot();
  const { dbg } = app.hook;
  app.window.max_skin_cv = 64;
  app.window.gw2k16 = false;
  app.window.slither = { rcv: 12 };
  app.window.setSkin = (self, cv, ca) => { self.rcv = cv; };
  const prev = button(app, 'prev skin');
  const next = button(app, 'next skin');
  const set = button(app, 'set');
  assert.ok(prev && next && set, 'prev, next and set buttons exist');
  const input = findDeep(body(app), (el) => el.className === 'sob-srv-input' && el.placeholder === 'skin');
  assert.ok(input, 'the skin input exists');
  prev.click();
  assert.equal(app.window.slither.rcv, 11);
  assert.equal(savedText(app), 'skin 11');
  next.click();
  assert.equal(app.window.slither.rcv, 12);
  assert.equal(savedText(app), 'skin 12');
  input.value = '30';
  set.click();
  assert.equal(app.window.slither.rcv, 30);
  assert.equal(savedText(app), 'skin 30');
  const skinNow = body(app).children.find((el) => String(el.className).includes('sob-skin-now'));
  assert.equal(skinNow.textContent, 'skin 30');
  input.value = 'bad';
  set.click();
  assert.equal(savedText(app), 'bad skin');
  assert.equal(app.window.slither.rcv, 30, 'a bad skin leaves the skin alone');
  assert.equal(typeof dbg.skinSet, 'function');
});

test('the server and skin controls are wired into the play tab', () => {
  const app = boot();
  for (const label of ['save', 'clear saved', 'best', 'join', 'auto', 'prev skin', 'next skin', 'set']) {
    const b = button(app, label);
    assert.ok(b, label + ' button exists');
    assert.equal(b.getAttribute('data-adv'), '1', label + ' is advanced');
  }
  for (const cls of ['sob-srv-row', 'sob-srv-saved']) {
    const nodes = body(app).children.filter((el) => el.className === cls);
    assert.ok(nodes.length > 0, cls + ' exists');
    for (const el of nodes) {
      assert.equal(el.getAttribute('data-tab'), 'play', cls + ' sits on the play tab');
      assert.equal(el.getAttribute('data-adv'), '1', cls + ' is advanced');
    }
  }
  const skinInput = findDeep(body(app), (el) => el.className === 'sob-srv-input' && el.placeholder === 'skin');
  assert.ok(skinInput, 'the skin input exists');
  assert.equal(skinInput.getAttribute('data-adv'), '1');
});
