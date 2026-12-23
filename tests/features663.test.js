'use strict';

// Round 6.63: full low graphics state, champion message typing kept, random
// cosmetic per run and best server on auto reconnect. Every test is offline:
// a stub DOM, mocked localStorage and fake page hooks. No real game or
// service is touched.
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

function makeStyle() {
  return {
    setProperty(key, value) {
      this[key] = value;
    },
    removeProperty(key) {
      delete this[key];
    },
  };
}

function makeElement(tag) {
  const listeners = {};
  return {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    innerHTML: '',
    style: makeStyle(),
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
    maxLength: 0,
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
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener() {},
    removeEventListener() {},
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector() {
      return null;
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
  if (opts.accel !== false) window.setAcceleration = (v) => accel.push(v);
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  if (opts.slither) window.slither = opts.slither;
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

function rowByLabel(app, label) {
  return body(app).children.find((el) => el && el.className === 'sob-row' && el.children.some((c) => c.textContent === label));
}

function prepareReconnect(app) {
  const { S, CFG } = app.hook;
  const w = app.window;
  const calls = { connects: 0, forced: [] };
  w.connect = () => { calls.connects += 1; };
  w.forceOnce = (ip, po, extra) => calls.forced.push([ip, po, extra === undefined ? null : extra]);
  w.sos = [
    { ip: '9.9.9.9', po: 443, ptm: 180, ac: 9, active: true },
    { ip: '1.2.3.4', po: 443, ptm: 20, ac: 50, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 90, ac: 10, active: true },
    { ip: '7.7.7.7', po: 444, ptm: 5, ac: 1, active: true, tainted: true },
  ];
  w.playing = false;
  w.connected = false;
  w.connecting = false;
  w.dead_mtm = -1;
  CFG.enabled = true;
  CFG.autoReconnect = true;
  S.halted = false;
  S.wasLive = true;
  S.everLive = true;
  S.wsClosed = true;
  S.forcedServer = '';
  S.reconnectAt = 0;
  S.reconnectTries = 0;
  S.reconnectWindowAt = 0;
  S.reconnectGaveUp = false;
  S.reconnectBack = false;
  return calls;
}

test('the userscript carries 6.63.0 and exposes the round 16 helpers', () => {
  assert.equal(VERSION, '6.63.0');
  assert.ok(source.includes('// @version      6.63.0'));
  assert.ok(source.includes('const VERSION = "6.63.0";'));
  assert.ok(meta.includes('// @version      6.63.0'));
  const app = boot();
  for (const name of ['cosmeticRandom', 'applyLowGraphics', 'reconnectTick', 'championTick']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('low graphics sets the whole game low quality state and restores it', () => {
  const app = boot({ qual: '1' });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.want_quality = 1;
  w.high_quality = true;
  w.gla = 1;
  w.qsm = 1;
  w.wdfg = 3;
  CFG.lowGraphics = true;
  assert.equal(dbg.applyLowGraphics(true, true), true, 'turning low on reports true');
  assert.equal(S.lowApplied, true);
  assert.equal(app.store.get('qual'), '0', 'the saved quality is low');
  assert.equal(w.want_quality, 0);
  assert.equal(w.high_quality, false);
  assert.equal(w.gla, 0, 'the game glow setting is low');
  assert.equal(w.qsm, 1.7, 'the game smooth quality is the game low value');
  assert.equal(w.wdfg, 0, 'the game quality flag is clear');

  assert.equal(dbg.applyLowGraphics(false, true), false, 'turning low off reports false');
  assert.equal(S.lowApplied, false);
  assert.equal(app.store.get('qual'), '1', 'the saved quality is back');
  assert.equal(w.want_quality, 1);
  assert.equal(w.high_quality, true);
  assert.equal(w.gla, 1);
  assert.equal(w.qsm, 1);
  assert.equal(w.wdfg, 0, 'the quality flag stays safe');

  w.gla = 7;
  w.qsm = 2;
  app.store.set('qual', 'keep');
  S.lowApplied = true;
  assert.equal(dbg.applyLowGraphics(false, false), false, 'turning off without force does nothing');
  assert.equal(S.lowApplied, true, 'the early return leaves the applied mark alone');
  assert.equal(w.gla, 7, 'the page values are not touched');
  assert.equal(w.qsm, 2);
  assert.equal(app.store.get('qual'), 'keep', 'the saved quality is not touched');
});

test('the low graphics row sets and clears the game quality state', () => {
  const app = boot();
  const { CFG } = app.hook;
  const w = app.window;
  w.want_quality = 1;
  w.high_quality = true;
  w.gla = 1;
  w.qsm = 1;
  w.wdfg = 0;
  const row = rowByLabel(app, 'low graphics');
  assert.ok(row, 'the low graphics row exists');
  const box = row.children[0];
  box.checked = true;
  for (const fn of box.listeners.change || []) fn({});
  assert.equal(CFG.lowGraphics, true);
  assert.equal(w.gla, 0);
  assert.equal(w.qsm, 1.7);
  assert.equal(w.want_quality, 0);
  assert.equal(app.store.get('qual'), '0');
  box.checked = false;
  for (const fn of box.listeners.change || []) fn({});
  assert.equal(CFG.lowGraphics, false);
  assert.equal(w.gla, 1);
  assert.equal(w.qsm, 1);
  assert.equal(w.want_quality, 1);
  assert.equal(w.high_quality, true);
  assert.equal(app.store.get('qual'), '1');
});

test('champion tick keeps the message the player typed when no saved message is set', () => {
  const victory = makeElement('input');
  const app = boot({}, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const clicks = [];
  CFG.enabled = true;
  CFG.autoChampion = true;
  CFG.championMsg = '';
  CFG.autoShotChampion = false;
  S.halted = false;
  S.champSeen = false;
  S.champAt = 0;
  S.champShot = false;
  w.want_victory_message = true;
  w.victory_score = 777;
  w.save_btn = { elem: { click() { clicks.push(victory.value); } }, disabled: false };
  victory.value = 'old text from last win';
  dbg.championTick(10000);
  assert.equal(victory.value, '', 'the first champion frame clears the old text');
  assert.equal(S.champSeen, true);
  victory.value = 'typed by hand';
  const before = clicks.length;
  dbg.championTick(S.champAt);
  assert.equal(clicks.length, before + 1, 'the save button was pressed');
  assert.equal(clicks[clicks.length - 1], 'typed by hand', 'the hand typed text is sent');
});

test('champion tick writes the saved message before the click when one is set', () => {
  const victory = makeElement('input');
  const app = boot({}, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const clicks = [];
  CFG.enabled = true;
  CFG.autoChampion = true;
  CFG.championMsg = 'gg wp';
  CFG.autoShotChampion = false;
  S.halted = false;
  S.champSeen = false;
  S.champAt = 0;
  w.want_victory_message = true;
  w.victory_score = 900;
  w.save_btn = { elem: { click() { clicks.push(victory.value); } }, disabled: false };
  victory.value = 'old';
  dbg.championTick(20000);
  assert.equal(victory.value, 'gg wp', 'the saved message fills the box on the first frame');
  victory.value = 'typed by hand';
  dbg.championTick(S.champAt);
  assert.equal(victory.value, 'gg wp', 'the saved message replaces the typed text before the click');
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0], 'gg wp');
});

test('random cosmetic is off by default, sanitized and carried by export and import', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  assert.equal(CFG.cosmeticRandom, false, 'off by default');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ cosmeticRandom: true }) }).hook.CFG.cosmeticRandom, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ cosmeticRandom: 1 }) }).hook.CFG.cosmeticRandom, false, 'only a real true turns it on');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ cosmeticRandom: 'yes' }) }).hook.CFG.cosmeticRandom, false);
  CFG.cosmeticRandom = true;
  const exp = JSON.parse(app.hook.dbg.exportCfg());
  assert.equal(exp.cosmeticRandom, true, 'export carries cosmeticRandom');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ cosmeticRandom: false })), true);
  assert.equal(CFG.cosmeticRandom, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ cosmeticRandom: 1 })), true);
  assert.equal(CFG.cosmeticRandom, false, 'import also wants a real true');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ cosmeticRandom: true })), true);
  assert.equal(CFG.cosmeticRandom, true);
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.cosmeticRandom, false, 'reset defaults turns random cosmetic off');
});

test('cosmeticRandom picks only unlocked items and falls back to none', () => {
  const app = boot({}, {
    random: () => 0.99,
    slither: { accessory: -1 },
  });
  const { dbg } = app.hook;
  const w = app.window;
  w.accessories = ['oakley', 'grad', 'hat', 'bow'];
  w.actco = [1, 0, 1, 1];
  assert.deepEqual(JSON.parse(JSON.stringify(dbg.cosmeticUnlocked())), [0, 2, 3], 'only unlocked indices');
  assert.equal(dbg.cosmeticRandom(), 3, 'picks the last unlocked item for a high roll');
  assert.equal(app.store.get('cosmetic'), '3', 'the choice is saved for the game');
  assert.equal(w.slither.accessory, 3, 'the live game object is updated');
  assert.equal(dbg.cosmeticLabel(), 'cosmetic bow');

  const low = boot({}, { random: () => 0, slither: { accessory: -1 } });
  low.window.accessories = ['oakley', 'grad', 'hat'];
  low.window.actco = [1, 0, 1, 1];
  assert.equal(low.hook.dbg.cosmeticRandom(), 0, 'picks the first unlocked item for a low roll');
  assert.equal(low.store.get('cosmetic'), '0');

  const empty = boot({}, { random: () => 0.5, slither: { accessory: 2 } });
  empty.window.accessories = ['oakley', 'grad'];
  empty.window.actco = [0, 0];
  assert.equal(empty.hook.dbg.cosmeticRandom(), -1, 'nothing unlocked clears the cosmetic');
  assert.equal(empty.store.get('cosmetic'), '-1');
  assert.equal(empty.window.slither.accessory, -1);
  assert.equal(empty.hook.dbg.cosmeticLabel(), 'cosmetic none');
});

test('random cosmetic rolls once per menu and resets when live', () => {
  let rnd = 0.99;
  const app = boot({}, { random: () => rnd, slither: { accessory: -1 } });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.accessories = ['oakley', 'grad', 'hat', 'bow'];
  w.actco = [1, 0, 1, 1];
  w.playing = false;
  w.connecting = false;
  CFG.enabled = true;
  CFG.skinRandom = false;
  CFG.cosmeticRandom = true;
  CFG.autoJoin = false;
  CFG.autoRestart = false;
  CFG.fullAuto = false;
  S.cosmeticRolled = false;
  dbg.tick();
  assert.equal(S.cosmeticRolled, true, 'the menu rolls a cosmetic');
  assert.equal(app.store.get('cosmetic'), '3');
  rnd = 0.1;
  dbg.tick();
  assert.equal(app.store.get('cosmetic'), '3', 'the same menu visit does not roll again');
  installWorld(app);
  dbg.tick();
  assert.equal(S.cosmeticRolled, false, 'a live race resets the roll flag');
});

test('the random cosmetic row sits in the play tab as an advanced row and saves', () => {
  const app = boot();
  const row = rowByLabel(app, 'random cosmetic');
  assert.ok(row, 'the random cosmetic row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /cosmetic/);
  const box = row.children[0];
  assert.equal(box.checked, false);
  box.checked = true;
  for (const fn of box.listeners.change || []) fn({});
  assert.equal(app.hook.CFG.cosmeticRandom, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).cosmeticRandom, true);
  app.hook.dbg.syncPanel();
  assert.equal(row.children[0].checked, true, 'syncPanel keeps the box in step');
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(app.hook.CFG.cosmeticRandom, false);
  assert.equal(row.children[0].checked, false, 'reset defaults clears the box too');
});

test('auto reconnect picks the best server on join when best on join is on', () => {
  const app = boot({}, { random: () => 0.5 });
  const { S, CFG, dbg } = app.hook;
  const calls = prepareReconnect(app);
  CFG.autoBestServer = true;
  assert.equal(dbg.reconnectTick(10000), true, 'the first call arms a wait');
  assert.equal(calls.connects, 0, 'connect is not called at once');
  assert.equal(calls.forced.length, 0, 'no server is forced before the wait ends');
  assert.ok(S.reconnectAt > 10000);
  dbg.reconnectTick(S.reconnectAt);
  assert.equal(calls.connects, 1, 'connect is called when the wait ends');
  assert.equal(calls.forced.length, 1, 'one server is forced before connect');
  assert.equal(calls.forced[0][0], '1.2.3.4', 'the lowest ping active server is picked');
  assert.equal(calls.forced[0][1], 443);
  assert.equal(S.forcedServer, '1.2.3.4:443', 'the forced label is saved');
  assert.equal(S.reconnectTries, 1);
  assert.ok(S.log.some((e) => /auto best server: 1\.2\.3\.4:443/.test(String(e && e.msg))), 'the log names the server');
  assert.ok(S.log.some((e) => /auto reconnect: called connect \(try 1\)/.test(String(e && e.msg))), 'the log names the reconnect');
});

test('auto reconnect does not force a server when best on join is off or a server is set', () => {
  const off = boot({}, { random: () => 0.5 });
  const offCalls = prepareReconnect(off);
  off.hook.CFG.autoBestServer = false;
  off.hook.dbg.reconnectTick(10000);
  off.hook.dbg.reconnectTick(off.hook.S.reconnectAt);
  assert.equal(offCalls.connects, 1);
  assert.equal(offCalls.forced.length, 0, 'off leaves the server choice to the game');
  assert.equal(off.hook.S.forcedServer, '');
  assert.equal(off.hook.S.log.some((e) => /auto best server/.test(String(e && e.msg))), false);

  const set = boot({}, { random: () => 0.5 });
  const setCalls = prepareReconnect(set);
  set.hook.CFG.autoBestServer = true;
  set.hook.S.forcedServer = '8.8.8.8:444';
  set.hook.dbg.reconnectTick(10000);
  set.hook.dbg.reconnectTick(set.hook.S.reconnectAt);
  assert.equal(setCalls.connects, 1);
  assert.equal(setCalls.forced.length, 0, 'a server the player set is kept');
  assert.equal(set.hook.S.forcedServer, '8.8.8.8:444');

  const plain = boot({}, { random: () => 0.5 });
  const plainCalls = prepareReconnect(plain);
  delete plain.window.forceOnce;
  plain.hook.CFG.autoBestServer = true;
  plain.hook.dbg.reconnectTick(10000);
  plain.hook.dbg.reconnectTick(plain.hook.S.reconnectAt);
  assert.equal(plainCalls.connects, 1, 'connect still runs without a force hook');
  assert.equal(plain.hook.S.forcedServer, '', 'no server label without a force hook');
  assert.equal(plain.hook.S.log.some((e) => /auto best server/.test(String(e && e.msg))), false);
});

test('the docs describe the 6.63.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.63.0.md'), 'utf8');
  assert.ok(readme.includes('6.63.0'), 'README names 6.63.0');
  assert.ok(readme.includes('random cosmetic'), 'README mentions random cosmetic');
  assert.ok(readme.includes('gla') && readme.includes('qsm') && readme.includes('wdfg'), 'README mentions the low graphics game values');
  assert.ok(readme.includes('best on join'), 'README mentions best on join');
  assert.ok(readme.includes('reconnect'), 'README mentions reconnect');
  assert.ok(readme.includes('champion'), 'README mentions the champion message');
  assert.ok(panel.includes('cosmeticRandom'), 'PANEL lists cosmeticRandom');
  assert.ok(panel.includes('random cosmetic'), 'PANEL lists the random cosmetic row');
  assert.ok(panel.includes('gla') && panel.includes('qsm') && panel.includes('wdfg'), 'PANEL lists the low graphics game values');
  assert.ok(panel.includes('autoBestServer'), 'PANEL lists autoBestServer');
  assert.ok(panel.includes('reconnect'), 'PANEL lists the reconnect best server');
  assert.ok(security.includes('cosmeticRandom'), 'SECURITY lists cosmeticRandom');
  assert.ok(security.includes('gla') && security.includes('qsm') && security.includes('wdfg'), 'SECURITY lists the low graphics game values');
  assert.ok(security.includes('autoBestServer'), 'SECURITY lists autoBestServer');
  assert.ok(security.includes('reconnect'), 'SECURITY lists the reconnect path');
  assert.ok(changelog.includes('## 6.63.0'), 'CHANGELOG has the 6.63.0 entry');
  assert.ok(research.includes('6.63.0'), 'round 6.63.0 research note exists');
});
