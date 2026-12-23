'use strict';

// Round 6.65: food cluster box sync fix, panel scroll memory per tab, tab
// title status, HUD goal line, daily budget line and server card details.
// Every test is offline: a stub DOM, mocked localStorage and fake page hooks.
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
    title: opts.title || '',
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

function rowByLabel(app, label) {
  return body(app).children.find((el) => el && el.className === 'sob-row' && el.children.some((c) => c.textContent === label));
}

test('the food cluster box follows config reset and import', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ clusterFeed: false }) });
  const row = rowByLabel(app, 'food cluster');
  assert.ok(row, 'the food cluster row exists');
  assert.equal(row.children[0].checked, false, 'the row starts from the saved config');
  const { CFG, dbg } = app.hook;
  assert.equal(CFG.clusterFeed, false);
  assert.equal(dbg.importCfg(JSON.stringify({ clusterFeed: true })), true);
  dbg.syncPanel();
  assert.equal(row.children[0].checked, true, 'import syncs the food cluster box');
  CFG.clusterFeed = false;
  dbg.syncPanel();
  assert.equal(row.children[0].checked, false, 'syncPanel follows the config');
  const reset = body(app).children.find((el) => el && el.textContent === 'reset defaults');
  assert.ok(reset, 'the reset defaults button exists');
  reset.click();
  assert.equal(CFG.clusterFeed, true, 'reset defaults turns food cluster back on');
  assert.equal(row.children[0].checked, true, 'reset defaults syncs the food cluster box');
});

test('each panel tab keeps its own scroll position', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const b = body(app);
  const tabs = b.children.find((el) => el.className === 'sob-tabs');
  assert.ok(tabs, 'the tab bar exists');
  const play = tabs.children[0];
  const stats = tabs.children[1];
  const tune = tabs.children[2];
  const config = tabs.children[3];
  b.scrollTop = 120;
  stats.click();
  assert.equal(b.dataset.tab, 'stats');
  b.scrollTop = 40;
  play.click();
  assert.equal(b.dataset.tab, 'play');
  assert.equal(b.scrollTop, 120, 'the play tab scroll comes back');
  stats.click();
  assert.equal(b.scrollTop, 40, 'the stats tab scroll comes back');
  b.scrollTop = 55;
  stats.click();
  assert.equal(b.scrollTop, 55, 'clicking the current tab keeps its scroll');
  tune.click();
  b.scrollTop = 0;
  config.click();
  play.click();
  assert.equal(b.scrollTop, 120, 'the play tab scroll survives other tabs');
});

test('tab title row shows length and goal progress and restores the page title', () => {
  const app = boot({}, { title: 'slither.io' });
  const { CFG, S, dbg } = app.hook;
  const row = rowByLabel(app, 'tab title');
  assert.ok(row, 'the tab title row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /tab title/);
  assert.equal(row.children[0].checked, false, 'tab title starts off');
  assert.equal(app.document.title, 'slither.io');
  CFG.tabTitle = true;
  app.window.playing = true;
  S.size = 1200;
  CFG.goalMode = 'length';
  CFG.goalLen = 5000;
  CFG.sessionGoal = true;
  S.goalMax = 1200;
  S.goalBase = 0;
  S.goalHit = true;
  dbg.paintTabTitle();
  assert.equal(app.document.title, '1,200 / 5,000 \u00b7 slither.io');
  S.goalMax = 5000;
  dbg.paintTabTitle();
  assert.equal(app.document.title, '5,000 / 5,000 done \u00b7 slither.io');
  CFG.goalMode = 'time';
  CFG.goalTimeMin = 15;
  S.goalStartAt = Date.now() - 90000;
  dbg.paintTabTitle();
  assert.equal(app.document.title, '1:30 / 15:00 \u00b7 slither.io');
  CFG.sessionGoal = false;
  dbg.paintTabTitle();
  assert.equal(app.document.title, '1,200 \u00b7 slither.io');
  app.window.playing = false;
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'menu \u00b7 slither.io');
  S.halted = true;
  S.state = 'GOAL';
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'goal done \u00b7 slither.io');
  S.state = 'LOOPS';
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'stopped \u00b7 slither.io');
  CFG.enabled = false;
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'off \u00b7 slither.io');
  CFG.tabTitle = false;
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'slither.io', 'turning tab title off restores the page title');
  assert.equal(S.tabTitleSet, false);
  assert.equal(dbg.tabTitleText(), 'slither.io');
  const junk = boot({ 'sl.ui': JSON.stringify({ tabTitle: 'yes' }) });
  assert.equal(junk.hook.CFG.tabTitle, false, 'only a real true turns tab title on');
  const on = boot({ 'sl.ui': JSON.stringify({ tabTitle: true }) });
  assert.equal(on.hook.CFG.tabTitle, true);
});

test('the HUD shows a goal line with length and time progress', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const hud = app.document.body.children.find((el) => String(el.className).includes('sob-hud'));
  assert.ok(hud, 'the HUD exists');
  const line = hud.children.find((el) => String(el.className).includes('sob-hline') && el.children[0] && el.children[0].textContent === 'goal');
  assert.ok(line, 'the HUD has a goal line');
  const val = line.children[1];
  S.size = 1200;
  S.goalMax = 1200;
  S.goalBase = 0;
  S.goalHit = true;
  CFG.goalMode = 'length';
  CFG.goalLen = 5000;
  CFG.sessionGoal = true;
  dbg.paint();
  assert.equal(val.textContent, '1,200 / 5,000');
  assert.equal(line.className, 'sob-hline');
  S.goalMax = 5000;
  dbg.paint();
  assert.equal(val.textContent, '5,000 / 5,000 done');
  assert.equal(line.className, 'sob-hline done');
  CFG.goalMode = 'time';
  CFG.goalTimeMin = 15;
  S.goalStartAt = Date.now() - 90000;
  S.goalHit = true;
  dbg.paint();
  assert.equal(val.textContent, '1:30 / 15:00');
  CFG.sessionGoal = false;
  dbg.paint();
  assert.equal(val.textContent, 'goal off');
  assert.equal(line.className, 'sob-hline');
});

test('the session card shows the daily budget left', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const line = body(app).children.find((el) => el && String(el.className).includes('sob-budget'));
  assert.ok(line, 'the budget line exists');
  assert.equal(line.getAttribute('data-tab'), 'stats');
  const val = line.children[0];
  const d = new Date();
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  app.store.set('sl.sess', JSON.stringify({ d: key, ms: 10 * 60000, cap: 60 * 60000 }));
  S.playedMs = 5 * 60000;
  dbg.paint();
  assert.equal(val.textContent, 'budget 45m left');
  assert.equal(line.getAttribute('data-left'), String(45 * 60000));
  assert.equal(line.getAttribute('data-cap'), String(60 * 60000));
  app.store.set('sl.sess', JSON.stringify({ d: key, ms: 0, cap: 0 }));
  dbg.paint();
  assert.equal(val.textContent, 'budget \u2014');
  assert.equal(line.getAttribute('data-left'), '');
});

test('server rows carry the server id and saved servers show live ping and players', () => {
  const app = boot({ 'sl.srv': JSON.stringify(['1.2.3.4:443', '9.9.9.9:443']) });
  const { dbg } = app.hook;
  app.window.sos = [
    { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 12, active: true },
    { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, sid: 0, active: true },
  ];
  const list = dbg.serverList(app.window, 10);
  assert.equal(list[0].sid, 12);
  assert.equal(list[1].sid, 0);
  dbg.refreshServerList(true);
  const box = body(app).children.find((el) => el && String(el.className).includes('sob-srv-box'));
  assert.ok(box, 'the server list box exists');
  const rows = box.children.filter((el) => String(el.className).includes('sob-srv'));
  assert.equal(rows.length, 2);
  assert.match(rows[0].title, /server #12/);
  assert.equal(rows[0].children[1].textContent, '42ms \u00b7 120');
  assert.equal(rows[1].children[1].textContent, '88ms \u00b7 64');
  const savedBox = body(app).children.find((el) => el && String(el.className).includes('sob-srv-saved'));
  assert.ok(savedBox, 'the saved server box exists');
  const saved = savedBox.children.filter((el) => String(el.className).includes('sob-srv-row'));
  assert.equal(saved.length, 2);
  const firstBtn = saved[0].children[0];
  assert.match(firstBtn.title, /server #12/);
  assert.equal(firstBtn.children[1].textContent, '42ms \u00b7 120');
  const secondBtn = saved[1].children[0];
  assert.equal(secondBtn.children[1].textContent, 'saved');
  assert.equal(secondBtn.title, 'Join saved server 9.9.9.9:443');
});

test('the docs describe the 6.68.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.68.0.md'), 'utf8');
  assert.ok(readme.includes('6.68.0'), 'README names 6.68.0');
  assert.ok(readme.includes('tab title') && readme.includes('tabTitle'), 'README mentions tab title');
  assert.ok(readme.includes('scroll'), 'README mentions the panel scroll memory');
  assert.ok(readme.includes('goal line'), 'README mentions the HUD goal line');
  assert.ok(readme.includes('budget'), 'README mentions the budget line');
  assert.ok(readme.includes('food cluster'), 'README mentions the food cluster fix');
  assert.ok(readme.includes('server #') || readme.includes('server id'), 'README mentions server id');
  assert.ok(panel.includes('tabTitle') && panel.includes('tab title'), 'PANEL lists tab title');
  assert.ok(panel.includes('scroll'), 'PANEL mentions scroll memory');
  assert.ok(panel.includes('goal line'), 'PANEL mentions the HUD goal line');
  assert.ok(panel.includes('budget'), 'PANEL mentions the budget line');
  assert.ok(panel.includes('food cluster'), 'PANEL mentions food cluster');
  assert.ok(security.includes('tab title'), 'SECURITY mentions tab title');
  assert.ok(security.includes('server id') || security.includes('server #'), 'SECURITY mentions server id');
  assert.ok(changelog.includes('6.68.0'), 'CHANGELOG has 6.68.0');
  assert.ok(research.includes('6.68.0'), 'research note names 6.68.0');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
