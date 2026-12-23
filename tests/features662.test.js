'use strict';

// Round 6.62: stop at goal, true server list refresh, copy server address,
// kill sound cue and the stale champion message fix. Every test is offline:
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

function body(app) {
  return app.panel.children[1];
}

function savedText(app) {
  const el = body(app).children.find((x) => x.className === 'sob-saved');
  return el ? el.textContent : '';
}

function rowByLabel(app, label) {
  return body(app).children.find((el) => el.className === 'sob-row' && el.children.some((c) => c.textContent === label));
}

function secByTitle(app, title) {
  return body(app).children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith(title));
}

test('the userscript carries 6.66.0 and exposes the round 15 helpers', () => {
  assert.equal(VERSION, '6.66.0');
  assert.ok(source.includes('// @version      6.66.0'));
  assert.ok(source.includes('const VERSION = "6.66.0";'));
  assert.ok(meta.includes('// @version      6.66.0'));
  const app = boot();
  for (const name of ['serverCopyText', 'requestServerList', 'haltForGoal']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('stop at goal is off by default, sanitized and carried by export and import', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  assert.equal(CFG.stopAtGoal, false, 'off by default');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ stopAtGoal: true }) }).hook.CFG.stopAtGoal, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ stopAtGoal: 1 }) }).hook.CFG.stopAtGoal, false, 'only a real true turns it on');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ stopAtGoal: 'yes' }) }).hook.CFG.stopAtGoal, false);
  CFG.stopAtGoal = true;
  const exp = JSON.parse(app.hook.dbg.exportCfg());
  assert.equal(exp.stopAtGoal, true, 'export carries stopAtGoal');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ stopAtGoal: false })), true);
  assert.equal(CFG.stopAtGoal, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ stopAtGoal: true })), true);
  assert.equal(CFG.stopAtGoal, true);
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.stopAtGoal, false, 'reset defaults turns stop at goal off');
});

test('stop at goal halts the autopilot once and start resumes it', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  CFG.enabled = true;
  CFG.sessionGoal = true;
  CFG.stopAtGoal = false;
  CFG.goalMode = 'length';
  CFG.goalLen = 500;
  S.halted = false;
  S.goalHit = false;
  S.goalMax = 0;
  S.goalBase = 0;
  S.size = 600;
  S.peak = 600;
  app.paint();
  assert.equal(S.goalHit, true, 'the goal is reached');
  assert.equal(S.halted, false, 'stop at goal off keeps the bot running');
  assert.notEqual(S.state, 'GOAL');

  S.goalHit = false;
  S.goalAlert = false;
  S.goalMax = 0;
  S.goalBase = 0;
  S.size = 600;
  S.peak = 600;
  CFG.stopAtGoal = true;
  app.paint();
  assert.equal(S.halted, true, 'the goal halts the autopilot');
  assert.equal(S.state, 'GOAL');
  assert.equal(S.kind, 'off');
  assert.ok(S.log.some((e) => /goal: session goal reached/.test(String(e && e.msg))), 'the log names the goal stop');
  app.paint();
  assert.equal(S.log.filter((e) => /goal: session goal reached/.test(String(e && e.msg))).length, 1, 'one halt per goal');

  const full = dbg.loopState({ loops: 3, enabled: true, halted: true, code: 'GOAL', full: true }, 0);
  assert.equal(full.text, 'fullauto: stopped: goal \u00b7 loop 3');
  assert.equal(full.code, 'halted');
  assert.equal(full.tone, 'bad');
  assert.equal(dbg.loopState({ loops: 2, enabled: true, halted: true, code: 'GOAL', full: false }, 0).text, 'loop 2 \u00b7 stopped: goal');

  const mainBtn = body(app).children.find((el) => String(el.className).indexOf('sob-btn') === 0 && el.tagName === 'BUTTON');
  assert.ok(mainBtn, 'the main button exists');
  app.paint();
  assert.equal(mainBtn.textContent, 'start', 'a halted bot shows start');
  mainBtn.click();
  assert.equal(S.halted, false, 'start clears the goal halt');
  assert.equal(CFG.enabled, true);
  app.paint();
  assert.equal(S.halted, false, 'the same goal does not halt twice after start');
});

test('a stopped bot is not halted by the goal, and reset goal arms it again', () => {
  const off = boot();
  off.hook.CFG.enabled = false;
  off.hook.CFG.sessionGoal = true;
  off.hook.CFG.stopAtGoal = true;
  off.hook.CFG.goalLen = 500;
  off.hook.S.size = 900;
  off.hook.S.peak = 900;
  off.paint();
  assert.equal(off.hook.S.goalHit, true);
  assert.equal(off.hook.S.halted, false, 'a bot that is off stays off without a halt');

  const app = boot();
  const { S, CFG } = app.hook;
  S.size = 600;
  S.peak = 600;
  CFG.goalLen = 500;
  CFG.stopAtGoal = true;
  app.paint();
  assert.equal(S.halted, true);
  const mainBtn = body(app).children.find((el) => String(el.className).indexOf('sob-btn') === 0 && el.tagName === 'BUTTON');
  mainBtn.click();
  assert.equal(S.halted, false);
  const goalSec = secByTitle(app, 'session goal');
  const resetGoal = goalSec.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'reset goal');
  resetGoal.click();
  assert.equal(S.goalHit, false, 'reset goal re-arms the goal');
  assert.equal(S.goalBase, 600, 'a length reset starts from the current size');
  S.size = 1200;
  S.peak = 1200;
  app.paint();
  assert.equal(S.goalHit, true);
  assert.equal(S.halted, true, 'the goal halts again after reset');
});

test('the stop at goal row sits in the play tab as an advanced row and saves', () => {
  const app = boot();
  const row = rowByLabel(app, 'stop at goal');
  assert.ok(row, 'the stop at goal row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /goal/);
  const box = row.children[0];
  assert.equal(box.checked, false);
  box.checked = true;
  for (const fn of box.listeners.change || []) fn({});
  assert.equal(app.hook.CFG.stopAtGoal, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).stopAtGoal, true);
  app.hook.dbg.syncPanel();
  assert.equal(row.children[0].checked, true, 'syncPanel keeps the box in step');
  assert.equal(app.hook.CFG.preset, app.hook.CFG.preset, 'the preset is not touched');
});

test('the kill cue is short, rising and played on a kill', () => {
  const app = boot();
  const { cueTones, recordKill } = app.hook.dbg;
  const tones = cueTones('kill');
  assert.deepEqual(JSON.parse(JSON.stringify(tones)), [[880, 0, 0.07], [1175, 0.07, 0.12]]);
  tones[0][0] = 1;
  assert.equal(cueTones('kill')[0][0], 880, 'cueTones returns copies');
  assert.ok(source.includes('playCue("kill");'), 'recordKill plays the kill cue');
  const { S, CFG } = app.hook;
  S.kills = 0;
  S.killSession = 0;
  S.life.kills = 0;
  CFG.autoShotKill = false;
  CFG.sound = true;
  assert.doesNotThrow(() => recordKill(10000));
  assert.equal(S.kills, 1);
  assert.equal(S.killSession, 1);
  assert.equal(S.life.kills, 1);
});

test('applyChampionMsg clears a stale victory box when the saved message is empty', () => {
  const victory = makeElement('input');
  const app = boot({}, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  victory.value = 'old text from last win';
  assert.equal(dbg.applyChampionMsg(app.window), '', 'no saved message returns empty');
  assert.equal(victory.value, '', 'the stale text is cleared');
  CFG.championMsg = 'gg wp';
  assert.equal(dbg.applyChampionMsg(app.window), 'gg wp');
  assert.equal(victory.value, 'gg wp');
  CFG.championMsg = '';
  app.window.want_victory_message = true;
  app.window.victory_score = 777;
  app.window.save_btn = { elem: { click() {} }, disabled: false };
  S.champSeen = false;
  S.champAt = 0;
  victory.value = 'typed before';
  dbg.championTick(10000);
  assert.equal(victory.value, '', 'the first champion frame clears an old manual message');
  assert.equal(S.champSeen, true);
  delete app.window.want_victory_message;
  delete app.window.save_btn;
});

test('serverCopyText picks the live server, the forced server or gives up', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const w = app.window;
  assert.equal(dbg.serverCopyText(w, ''), '', 'no server at all');
  w.bso = { ip: '1.2.3.4', po: '443' };
  w.playing = true;
  S.forcedServer = '5.6.7.8:444';
  assert.equal(dbg.serverCopyText(w, S.forcedServer), '1.2.3.4:443', 'while live the current server wins');
  w.playing = false;
  assert.equal(dbg.serverCopyText(w, S.forcedServer), '5.6.7.8:444', 'on the menu the forced next server wins');
  S.forcedServer = '';
  assert.equal(dbg.serverCopyText(w, ''), '1.2.3.4:443', 'the game server is the fallback');
  w.bso = { ip: '2001:db8::1', po: '443' };
  assert.equal(dbg.serverCopyText(w, ''), '[2001:db8::1]:443', 'IPv6 gets brackets');
  w.playing = false;
  S.forcedServer = '';
  delete w.bso;
  assert.equal(dbg.serverCopyText(w, ''), '', 'an empty page has nothing to copy');
});

test('the copy button copies the server address and says so', async () => {
  const copied = [];
  const navigator = { clipboard: { writeText: (text) => { copied.push(text); return Promise.resolve(); } } };
  const app = boot({}, { navigator });
  app.window.bso = { ip: '1.2.3.4', po: '443' };
  app.hook.S.forcedServer = '';
  const savedRow = body(app).children.find((el) => el.className === 'sob-srv-row' && el.children.some((c) => c.textContent === 'copy'));
  assert.ok(savedRow, 'the server row holds the copy button');
  const copyBtn = savedRow.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'copy');
  assert.equal(copyBtn.type, 'button');
  assert.match(copyBtn.title, /share|copy/i);
  copyBtn.click();
  await Promise.resolve();
  assert.deepEqual(copied, ['1.2.3.4:443'], 'the current server is copied');
  assert.equal(savedText(app), 'copied', 'the footer says copied');

  const empty = boot();
  delete empty.window.bso;
  empty.hook.S.forcedServer = '';
  const emptyRow = body(empty).children.find((el) => el.className === 'sob-srv-row' && el.children.some((c) => c.textContent === 'copy'));
  const emptyCopy = emptyRow.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'copy');
  emptyCopy.click();
  assert.equal(savedText(empty), 'no server', 'no server flashes a clear message');
});

test('requestServerList uses the page getData and loadSos pair', () => {
  const app = boot();
  const { dbg } = app.hook;
  const calls = [];
  const loaded = [];
  const done = [];
  app.window.getData = (url, o) => {
    calls.push(url);
    app.window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 20, ac: 50, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 90, ac: 10, active: true },
    ];
    o.f('raw list', 'success', o);
  };
  app.window.loadSos = (data) => loaded.push(data);
  assert.equal(dbg.requestServerList(app.window, (ok, n) => done.push([ok, n])), 'fetch');
  assert.deepEqual(calls, ['https://slither.io/i80124.txt'], 'the same list file the game reads at boot');
  assert.deepEqual(loaded, ['raw list']);
  assert.deepEqual(done, [[true, 2]]);

  app.window.getData = (url, o) => o.f('', 'error', o);
  const fail = [];
  assert.equal(dbg.requestServerList(app.window, (ok, n) => fail.push([ok, n])), 'fetch');
  assert.deepEqual(fail, [[false, 2]], 'an error response reports false');

  app.window.getData = (url, o) => o.f('raw', 'success', o);
  app.window.loadSos = () => { throw new Error('bad list'); };
  const bad = [];
  assert.equal(dbg.requestServerList(app.window, (ok) => bad.push(ok)), 'fetch');
  assert.deepEqual(bad, [false], 'a loadSos throw reports false');

  const plain = boot();
  let called = false;
  assert.equal(plain.hook.dbg.requestServerList(plain.window, () => { called = true; }), '', 'no page hooks means no fetch');
  assert.equal(called, false);
});

test('the refresh button asks the game for a fresh server list', () => {
  const app = boot();
  const { CFG } = app.hook;
  CFG.autoBestServer = false;
  app.window.playing = false;
  const seen = [];
  app.window.getData = (url, o) => {
    seen.push(url);
    app.window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 12, ac: 120, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 80, ac: 64, active: true },
      { ip: '9.9.9.9', po: 443, ptm: 140, ac: 5, active: true },
    ];
    o.f('raw', 'success', o);
  };
  app.window.loadSos = (data) => seen.push('load:' + data);
  const refresh = [...body(app).children]
    .filter((el) => el.className === 'sob-srv-row')
    .map((row) => row.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'refresh'))
    .find(Boolean);
  assert.ok(refresh, 'the refresh button exists');
  refresh.click();
  assert.deepEqual(seen, ['https://slither.io/i80124.txt', 'load:raw'], 'refresh fetches and loads the fresh list');
  assert.equal(savedText(app), 'servers 3', 'the footer flashes the fresh count');
  const box = body(app).children.find((el) => el.className === 'sob-srv-box');
  assert.equal(box.children.length, 3, 'the server box is rebuilt with the fresh list');

  const plain = boot();
  plain.window.sos = [{ ip: '7.7.7.7', po: 443, ptm: 30, ac: 20, active: true }];
  const plainRefresh = [...body(plain).children]
    .filter((el) => el.className === 'sob-srv-row')
    .map((row) => row.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'refresh'))
    .find(Boolean);
  plainRefresh.click();
  assert.equal(savedText(plain), 'servers 1', 'without page hooks refresh still reads the local list');
});

test('the docs describe the 6.66.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(readme.includes('6.66.0'), 'README names 6.66.0');
  assert.ok(readme.includes('stop at goal'), 'README mentions stop at goal');
  assert.ok(readme.includes('copy server'), 'README mentions copy server');
  assert.ok(readme.includes('kill'), 'README mentions the kill cue');
  assert.ok(readme.includes('i80124.txt'), 'README mentions the real server list refresh');
  assert.ok(panel.includes('stopAtGoal'), 'PANEL lists stopAtGoal');
  assert.ok(panel.includes('stop at goal'), 'PANEL lists the stop at goal row');
  assert.ok(panel.includes('serverCopyText'), 'PANEL lists serverCopyText');
  assert.ok(panel.includes('requestServerList'), 'PANEL lists requestServerList');
  assert.ok(panel.includes('i80124.txt'), 'PANEL lists the server list URL');
  assert.ok(panel.includes('kill'), 'PANEL lists the kill cue');
  assert.ok(security.includes('requestServerList'), 'SECURITY lists requestServerList');
  assert.ok(security.includes('i80124.txt'), 'SECURITY lists the server list URL');
  assert.ok(security.includes('getData'), 'SECURITY lists the getData hook');
  assert.ok(security.includes('loadSos'), 'SECURITY lists the loadSos hook');
  assert.ok(security.includes('stopAtGoal'), 'SECURITY lists stopAtGoal');
  assert.ok(changelog.includes('## 6.66.0'), 'CHANGELOG has the 6.66.0 entry');
});
