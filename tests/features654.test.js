'use strict';

// Round 6.54: best server on join, server refresh and the live leaderboard card.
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

function textOf(el) {
  if (!el) return '';
  return String(el.textContent || '') + (el.children || []).map(textOf).join('');
}

function lbEl(items) {
  return {
    querySelectorAll(sel) {
      return sel === 'span' ? items : [];
    },
  };
}

function lbSpan(text, bold) {
  return {
    textContent: text,
    style: bold ? { fontWeight: 'bold' } : {},
    getAttribute() { return bold ? 'font-weight:bold;' : ''; },
  };
}

function setLeaderboard(app, rows) {
  app.window.lbs = lbEl(rows.map((r) => lbSpan(r.rank, false)));
  app.window.lbn = lbEl(rows.map((r) => lbSpan(r.name, r.self === true)));
  app.window.lbp = lbEl(rows.map((r) => lbSpan(r.score, false)));
}

function playSetup(app) {
  const playBtn = makeElement('button');
  playBtn.textContent = 'Play Again';
  let clicks = 0;
  playBtn.click = () => { clicks += 1; };
  const wrap = makeElement('div');
  wrap.querySelector = (sel) => (sel === '.btnt' ? playBtn : null);
  app.document.getElementById = (id) => (id === 'playh' ? wrap : null);
  return { playBtn, clicks: () => clicks };
}

test('the userscript carries ' + VERSION + ' and exposes the best server and leaderboard helpers', () => {
  assert.equal(VERSION, '6.55.0');
  assert.ok(source.includes('// @version      6.55.0'));
  assert.ok(source.includes('const VERSION = "6.55.0";'));
  assert.ok(meta.includes('// @version      6.55.0'));
  const app = boot();
  for (const name of ['applyBestServer', 'leaderboardRows', 'leaderboardLine', 'refreshServerList', 'refreshSavedServers']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('autoBestServer defaults off and the config sanitizer keeps only true', () => {
  const app = boot();
  assert.equal(app.hook.CFG.autoBestServer, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoBestServer: true })), true);
  assert.equal(app.hook.CFG.autoBestServer, true);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoBestServer: 'yes' })), true);
  assert.equal(app.hook.CFG.autoBestServer, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoBestServer: 1 })), true);
  assert.equal(app.hook.CFG.autoBestServer, false);
});

test('applyBestServer picks the lowest ping active server and skips a forced one', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const calls = [];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.sos = [
    { ip: '9.9.9.9', po: 443, ptm: 120, ac: 10, active: true },
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
    { ip: '7.7.7.7', po: 443, ptm: 1, ac: 999, active: false },
  ];
  const best = dbg.applyBestServer();
  assert.equal(best.label, '1.2.3.4:443');
  assert.equal(S.forcedServer, '1.2.3.4:443');
  assert.deepEqual(calls, [['1.2.3.4', 443, null]]);
  assert.equal(dbg.applyBestServer(), null, 'a forced server is kept');
  assert.equal(calls.length, 1);
  S.forcedServer = '';
  app.window.sos = [];
  assert.equal(dbg.applyBestServer(), null, 'no servers means no pick');
  delete app.window.forceOnce;
  app.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true }];
  assert.equal(dbg.applyBestServer(), null, 'no force hook means no pick');
  assert.equal(S.forcedServer, '');
});

test('serverNowText shows best on join when the row is on', () => {
  const app = boot();
  const { dbg, CFG, S } = app.hook;
  assert.equal(dbg.serverNowText(), 'server auto');
  CFG.autoBestServer = true;
  assert.equal(dbg.serverNowText(), 'server auto \u00b7 best on join');
  S.forcedServer = '5.6.7.8:444';
  assert.equal(dbg.serverNowText(), 'server set 5.6.7.8:444 \u00b7 next join');
  app.window.bso = { ip: '1.2.3.4', po: '443' };
  assert.equal(dbg.serverNowText(), 'server 1.2.3.4:443');
});

test('auto join picks the best server before it presses play', () => {
  const app = boot();
  const { dbg, CFG, S } = app.hook;
  const play = playSetup(app);
  const calls = [];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
  ];
  CFG.autoBestServer = true;
  CFG.autoJoin = true;
  CFG.fullAuto = true;
  S.joinAt = 0;
  app.window.playing = false;
  app.window.connecting = false;
  dbg.autoJoin(10000);
  app.setNow(20000);
  dbg.autoJoin(20000);
  assert.deepEqual(calls, [['1.2.3.4', 443, null]], 'the best server is forced before play');
  assert.equal(S.forcedServer, '1.2.3.4:443');
  assert.equal(play.clicks(), 1, 'play is pressed once');
});

test('auto join leaves the server alone when best on join is off or a server is forced', () => {
  const app = boot();
  const { dbg, CFG, S } = app.hook;
  const play = playSetup(app);
  const calls = [];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true }];
  CFG.autoBestServer = false;
  CFG.autoJoin = true;
  CFG.fullAuto = true;
  S.joinAt = 0;
  app.window.playing = false;
  app.window.connecting = false;
  dbg.autoJoin(10000);
  app.setNow(20000);
  dbg.autoJoin(20000);
  assert.deepEqual(calls, [], 'off does not force a server');
  assert.equal(play.clicks(), 1);
  CFG.autoBestServer = true;
  S.forcedServer = '9.9.9.9:443';
  S.joinAt = 0;
  dbg.autoJoin(30000);
  app.setNow(40000);
  dbg.autoJoin(40000);
  assert.deepEqual(calls, [], 'a manual forced server is kept');
  assert.equal(play.clicks(), 2);
});

test('auto restart picks the best server before it presses play', () => {
  const app = boot();
  const { dbg, CFG, S } = app.hook;
  const play = playSetup(app);
  const calls = [];
  app.window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
  app.window.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
  ];
  CFG.autoBestServer = true;
  CFG.autoRestart = true;
  CFG.fullAuto = true;
  S.restartAt = 0;
  app.window.playing = false;
  app.window.connecting = false;
  dbg.autoRestart(10000);
  app.setNow(20000);
  dbg.autoRestart(20000);
  assert.deepEqual(calls, [['1.2.3.4', 443, null]]);
  assert.equal(S.forcedServer, '1.2.3.4:443');
  assert.equal(play.clicks(), 1);
});

test('the refresh button reads the server list again and flashes the count', () => {
  const app = boot();
  app.window.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
  ];
  const refresh = button(app, 'refresh');
  assert.ok(refresh, 'the refresh button exists');
  refresh.click();
  assert.equal(savedText(app), 'servers 2');
  const box = body(app).children.find((el) => el.className === 'sob-srv-box');
  assert.equal(box.children.length, 2, 'the list shows two servers');
  app.window.sos = [];
  refresh.click();
  assert.equal(savedText(app), 'no servers');
  assert.equal(box.children[0].textContent, 'server list loading', 'an empty list says loading');
  delete app.window.sos;
  refresh.click();
  assert.equal(savedText(app), 'no servers');
  assert.equal(box.children[0].textContent, 'server list loading', 'a missing list says loading');
});

test('leaderboardRows reads ranks, names, scores and the self row', () => {
  const app = boot();
  setLeaderboard(app, [
    { rank: '#1', name: 'alpha', score: '12,000' },
    { rank: '#2', name: 'bravo', score: '9,500', self: true },
    { rank: '#3', name: 'charlie', score: '8,100' },
    { rank: '#4', name: 'delta', score: '7,200' },
    { rank: '#5', name: 'echo', score: '6,300' },
    { rank: '#6', name: 'foxtrot', score: '5,400' },
  ]);
  const rows = app.hook.dbg.leaderboardRows(app.window, 5);
  assert.equal(rows.length, 5);
  assert.deepEqual(Array.from(rows, (r) => r.name), ['alpha', 'bravo', 'charlie', 'delta', 'echo']);
  assert.equal(rows[1].self, true);
  assert.equal(rows[0].self, false);
  assert.equal(rows[1].rank, '#2');
  assert.equal(rows[1].score, '9,500');
  assert.equal(app.hook.dbg.leaderboardRows(app.window, 2).length, 2);
  assert.deepEqual(Array.from(app.hook.dbg.leaderboardRows({}, 5)), []);
  app.window.lbn = lbEl([lbSpan('', false), lbSpan('solo', false)]);
  app.window.lbp = lbEl([lbSpan('1', false)]);
  app.window.lbs = lbEl([]);
  const fallback = app.hook.dbg.leaderboardRows(app.window, 5);
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].name, 'solo');
  assert.equal(fallback[0].rank, '#2', 'a missing rank falls back to the row number');
});

test('leaderboardLine names the top count and the self rank', () => {
  const { leaderboardLine } = boot().hook.dbg;
  assert.equal(leaderboardLine([]), 'leaderboard \u2014 no data');
  assert.equal(leaderboardLine([{ rank: '#1', name: 'a', score: '1', self: false }]), 'top 1');
  assert.equal(
    leaderboardLine([
      { rank: '#1', name: 'a', score: '1', self: false },
      { rank: '#2', name: 'b', score: '2', self: true },
    ]),
    'top 2 \u00b7 you #2'
  );
});

test('the leaderboard card renders rows and updates on paint', () => {
  const app = boot();
  setLeaderboard(app, [
    { rank: '#1', name: 'alpha', score: '12,000' },
    { rank: '#2', name: 'bravo', score: '9,500', self: true },
  ]);
  app.paint();
  const box = body(app).children.find((el) => el.className === 'sob-lb');
  const line = body(app).children.find((el) => el.className === 'sob-lb-line');
  assert.ok(box && line, 'the leaderboard card exists');
  assert.equal(box.children.length, 2);
  assert.match(textOf(box.children[0]), /#1alpha12,000/);
  assert.equal(box.children[1].className, 'sob-lb-row self');
  assert.equal(line.textContent, 'top 2 \u00b7 you #2');
  setLeaderboard(app, [{ rank: '#1', name: 'zulu', score: '20,000' }]);
  app.paint();
  assert.equal(box.children.length, 1);
  assert.match(textOf(box.children[0]), /#1zulu20,000/);
  assert.equal(line.textContent, 'top 1');
  delete app.window.lbn;
  delete app.window.lbp;
  delete app.window.lbs;
  app.paint();
  assert.equal(box.children.length, 0);
  assert.equal(line.textContent, 'leaderboard \u2014 no data');
});

test('the best on join row, refresh button and leaderboard card are wired into the tabs', () => {
  const app = boot();
  const bestRow = findDeep(body(app), (el) => el && el.className === 'sob-row' && textOf(el).includes('best on join'));
  assert.ok(bestRow, 'the best on join row exists');
  assert.equal(bestRow.getAttribute('data-tab'), 'play');
  assert.equal(bestRow.getAttribute('data-adv'), '1');
  const refresh = button(app, 'refresh');
  assert.ok(refresh, 'the refresh button exists');
  assert.equal(refresh.getAttribute('data-adv'), '1');
  const lbSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'leaderboard');
  assert.ok(lbSec, 'the leaderboard section exists');
  assert.equal(lbSec.getAttribute('data-tab'), 'stats');
  assert.equal(lbSec.getAttribute('data-adv'), '1');
  const lbBox = body(app).children.find((el) => el.className === 'sob-lb');
  const lbLine = body(app).children.find((el) => el.className === 'sob-lb-line');
  assert.equal(lbBox.getAttribute('data-tab'), 'stats');
  assert.equal(lbBox.getAttribute('data-adv'), '1');
  assert.equal(lbLine.getAttribute('data-tab'), 'stats');
  assert.equal(lbLine.getAttribute('data-adv'), '1');
});

test('save uses a typed server first and falls back to the current server', () => {
  const app = boot();
  app.window.bso = { ip: '1.2.3.4', po: '443' };
  const saveBtn = button(app, 'save');
  const input = findDeep(body(app), (el) => el.className === 'sob-srv-input');
  input.value = '5.6.7.8:444';
  saveBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['5.6.7.8:444'], 'the typed server wins over the current one');
  assert.equal(savedText(app), 'server saved');
  assert.equal(input.value, '', 'the box clears after a save');
  input.value = 'bad';
  saveBtn.click();
  assert.equal(savedText(app), 'server saved');
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['5.6.7.8:444', '1.2.3.4:443'], 'junk falls back to the current server');
  assert.equal(input.value, '', 'the junk clears after the fallback save');
  input.value = '';
  saveBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.srv')), ['5.6.7.8:444', '1.2.3.4:443'], 'an empty box saves the current server again');
});
