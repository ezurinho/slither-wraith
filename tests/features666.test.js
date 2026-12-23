'use strict';

// Round 6.66: kills goal mode, tab close warning, HUD kills line, recent name
// chips and the server list refresh fix. Every test is offline: a stub DOM,
// mocked localStorage and fake page hooks.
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
    min: '',
    max: '',
    step: '',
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
  const winListeners = {};
  const window = {
    addEventListener(type, fn) {
      (winListeners[type] = winListeners[type] || []).push(fn);
    },
    removeEventListener() {},
  };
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
    store, window, document, accel, winListeners,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
    fireWindow: (type, ev) => {
      for (const fn of winListeners[type] || []) fn(ev);
    },
  };
}

function body(app) {
  return app.panel.children[1];
}

function rowByLabel(app, label) {
  return body(app).children.find((el) => el && el.className === 'sob-row' && el.children.some((c) => c.textContent === label));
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

function inputBy(app, pred) {
  return findDeep(body(app), (el) => el && el.tagName === 'INPUT' && pred(el));
}

test('goal mode kills: target, label, progress, eta and history', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  assert.equal(CFG.goalKills, 3, 'the kills goal starts at 3');
  assert.equal(CFG.goalMode, 'length');
  assert.equal(dbg.importCfg(JSON.stringify({ goalMode: 'kills', goalKills: 4 })), true);
  assert.equal(CFG.goalMode, 'kills');
  assert.equal(CFG.goalKills, 4);
  assert.equal(dbg.goalTarget(), 4);
  assert.equal(dbg.goalLabelText(), 'kill goal \u00b7 4 kills');
  CFG.goalKills = 1;
  assert.equal(dbg.goalLabelText(), 'kill goal \u00b7 1 kill');
  CFG.goalKills = 4;
  S.killSession = 2;
  S.goalKillBase = 0;
  assert.equal(dbg.goalCurrent(Date.now()), 2, 'kills since the goal reset count');
  S.goalKillBase = 1;
  assert.equal(dbg.goalCurrent(Date.now()), 1, 'the reset base is subtracted');
  S.killSession = 0;
  S.goalKillBase = 0;
  dbg.resetGoalState();
  S.killSession = 3;
  assert.equal(S.goalKillBase, 0, 'reset from zero kills keeps a zero base');
  dbg.resetGoalState();
  assert.equal(S.goalKillBase, 3, 'reset from three kills starts from three');
  S.killSession = 5;
  dbg.resetGoalState();
  assert.equal(S.goalKillBase, 5, 'reset from five kills starts from five');
  assert.equal(dbg.goalCurrent(Date.now()), 0);
  assert.equal(dbg.goalEta([], 4, 1, 'kills'), 'eta \u2014', 'kills eta stays honest');
  assert.equal(dbg.goalEta([], 4, 4, 'kills'), 'eta 0:00', 'a reached kills goal has no wait');

  const junk = boot({ 'sl.ui': JSON.stringify({ goalMode: 'kills', goalKills: 0 }) });
  assert.equal(junk.hook.CFG.goalMode, 'kills');
  assert.equal(junk.hook.CFG.goalKills, 1, 'zero kills clamps to one');
  const high = boot({ 'sl.ui': JSON.stringify({ goalKills: 999 }) });
  assert.equal(high.hook.CFG.goalKills, 50, 'a huge kills goal clamps to fifty');
  const bad = boot({ 'sl.ui': JSON.stringify({ goalKills: 'many', goalMode: 'weird' }) });
  assert.equal(bad.hook.CFG.goalKills, 3, 'junk kills falls back to the default');
  assert.equal(bad.hook.CFG.goalMode, 'length', 'an unknown mode stays length');
  const exported = JSON.parse(app.hook.dbg.exportCfg());
  assert.equal(exported.goalKills, 4, 'export carries the kills goal');
});

test('the panel goal box has a kills mode and syncs it', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const modes = findDeep(body(app), (el) => el && el.className === 'sob-sgoal-modes');
  assert.ok(modes, 'the goal mode buttons exist');
  assert.equal(modes.children.length, 3, 'length, time and kills');
  const labels = modes.children.map((b) => b.textContent);
  assert.deepEqual(labels, ['length', 'time', 'kills']);
  const killsBtn = modes.children[2];
  assert.match(killsBtn.title, /kills/);
  killsBtn.click();
  assert.equal(CFG.goalMode, 'kills', 'the kills button switches the mode');
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalMode, 'kills');
  const input = inputBy(app, (el) => el.className === 'sob-sgoal-input');
  const unit = findDeep(body(app), (el) => el && el.className === 'sob-sgoal-unit');
  assert.equal(input.min, '1');
  assert.equal(input.max, '50');
  assert.equal(input.step, '1');
  assert.equal(input.value, '3');
  assert.equal(unit.textContent, 'kills');
  input.value = '7';
  for (const fn of input.listeners.change || []) fn();
  assert.equal(CFG.goalKills, 7, 'the input saves the kills goal');
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalKills, 7);
  input.value = '0';
  for (const fn of input.listeners.change || []) fn();
  assert.equal(CFG.goalKills, 1, 'the input clamps to one');
  assert.equal(input.value, '1');
  assert.equal(dbg.importCfg(JSON.stringify({ goalMode: 'kills', goalKills: 5 })), true);
  dbg.syncPanel();
  assert.equal(input.value, '5', 'import syncs the kills input');
  assert.equal(killsBtn.className, 'sob-sgoal-mode on');
  const reset = body(app).children.find((el) => el && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.goalMode, 'length', 'reset defaults returns to length');
  assert.equal(CFG.goalKills, 3, 'reset defaults returns the kills goal to three');
  assert.equal(unit.textContent, 'length');
  assert.equal(input.value, '5000');
});

test('paintGoal, the HUD goal line and the tab title show kills progress', () => {
  const app = boot({}, { title: 'slither.io' });
  const { CFG, S, dbg } = app.hook;
  CFG.goalMode = 'kills';
  CFG.goalKills = 3;
  CFG.sessionGoal = true;
  CFG.tabTitle = true;
  app.window.playing = true;
  S.killSession = 1;
  S.goalKillBase = 0;
  S.goalHit = true;
  dbg.paint();
  const box = findDeep(body(app), (el) => el && el.className === 'sob-sgoal');
  assert.ok(box, 'the goal box exists');
  assert.equal(box.getAttribute('data-mode'), 'kills');
  assert.equal(box.getAttribute('data-target'), '3');
  assert.equal(box.getAttribute('data-current'), '1');
  assert.equal(box.getAttribute('data-progress'), '33');
  const val = findDeep(box, (el) => el && el.className === 'sob-sgoal-val');
  assert.equal(val.textContent, '1 / 3');
  const hud = app.document.body.children.find((el) => String(el.className).includes('sob-hud'));
  const line = hud.children.find((el) => String(el.className).includes('sob-hline') && el.children[0] && el.children[0].textContent === 'goal');
  assert.equal(line.children[1].textContent, '1 / 3');
  assert.equal(line.className, 'sob-hline');
  assert.equal(app.document.title, '1 / 3 \u00b7 slither.io');
  S.killSession = 3;
  S.goalHit = false;
  dbg.paint();
  assert.equal(val.textContent, '3 / 3');
  assert.equal(box.getAttribute('data-progress'), '100');
  assert.equal(line.children[1].textContent, '3 / 3 done');
  assert.equal(line.className, 'sob-hline done');
  assert.equal(app.document.title, '3 / 3 done \u00b7 slither.io');
  const toast = app.document.body.children.find((el) => String(el.className).includes('sob-goal-alert'));
  assert.equal(toast.dataset.mode, 'kills', 'the goal toast names the kills mode');
  assert.equal(toast.dataset.target, '3');
  const hist = findDeep(body(app), (el) => el && el.className === 'sob-sgoal-hist');
  assert.match(hist.textContent, /done 1 \u00b7 last kills 3 \u00b7 /, 'goal history names the kills goal');
  CFG.sessionGoal = false;
  dbg.paint();
  assert.equal(val.textContent, 'goal off');
  assert.equal(line.children[1].textContent, 'goal off');
});

test('the HUD shows a kills line with session kills and rate', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const hud = app.document.body.children.find((el) => String(el.className).includes('sob-hud'));
  const line = hud.children.find((el) => String(el.className).includes('sob-hline') && el.children[0] && el.children[0].textContent === 'kills');
  assert.ok(line, 'the HUD has a kills line');
  const val = line.children[1];
  S.killSession = 0;
  dbg.paint();
  assert.equal(val.textContent, '0');
  S.killSession = 3;
  S.sessionStart = Date.now() - 120000;
  dbg.paint();
  assert.equal(val.textContent, '3 \u00b7 1.5/min');
  S.sessionStart = 0;
  dbg.paint();
  assert.equal(val.textContent, '3', 'no session time shows the count only');
});

test('the close warning row saves and guards beforeunload', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, S, dbg } = app.hook;
  const row = rowByLabel(app, 'close warning');
  assert.ok(row, 'the close warning row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /closing or reloading/);
  assert.equal(row.children[0].checked, false, 'close warning starts off');
  assert.equal(CFG.closeWarn, false);
  const junk = boot({ 'sl.ui': JSON.stringify({ closeWarn: 'yes' }) });
  assert.equal(junk.hook.CFG.closeWarn, false, 'only a real true turns close warning on');
  const on = boot({ 'sl.ui': JSON.stringify({ closeWarn: true }) });
  assert.equal(on.hook.CFG.closeWarn, true);
  assert.equal(rowByLabel(on, 'close warning').children[0].checked, true);
  assert.equal(dbg.importCfg(JSON.stringify({ closeWarn: true })), true);
  dbg.syncPanel();
  assert.equal(row.children[0].checked, true, 'import syncs the close warning box');

  const ev = () => ({ prevented: false, returnValue: undefined, preventDefault() { this.prevented = true; } });
  CFG.closeWarn = true;
  CFG.enabled = true;
  S.halted = false;
  S.runOpen = true;
  app.window.playing = true;
  const live = ev();
  app.fireWindow('beforeunload', live);
  assert.equal(live.prevented, true, 'a live run asks before leaving');
  assert.equal(live.returnValue, '');
  CFG.closeWarn = false;
  const off = ev();
  app.fireWindow('beforeunload', off);
  assert.equal(off.prevented, false, 'close warning off never asks');
  CFG.closeWarn = true;
  S.halted = true;
  const halted = ev();
  app.fireWindow('beforeunload', halted);
  assert.equal(halted.prevented, false, 'a halted bot never asks');
  S.halted = false;
  app.window.playing = false;
  const menu = ev();
  app.fireWindow('beforeunload', menu);
  assert.equal(menu.prevented, false, 'the menu never asks');
  app.window.playing = true;
  S.runOpen = false;
  const idle = ev();
  app.fireWindow('beforeunload', idle);
  assert.equal(idle.prevented, false, 'no open run never asks');
});

test('recent names are saved and shown as chips', () => {
  const nick = makeElement('input');
  const app = boot({}, { elements: { nick: nick } });
  const { dbg } = app.hook;
  const names = () => JSON.parse(JSON.stringify(dbg.readNames()));
  assert.deepEqual(names(), []);
  assert.equal(dbg.writeName('ana'), 'ana');
  assert.deepEqual(names(), ['ana']);
  dbg.writeName('bob');
  assert.deepEqual(names(), ['bob', 'ana'], 'newest name first');
  dbg.writeName('ana');
  assert.deepEqual(names(), ['ana', 'bob'], 'a repeated name moves to the front');
  dbg.writeName('');
  assert.deepEqual(names(), ['ana', 'bob'], 'clearing the name keeps the history');
  dbg.pushName('carla');
  dbg.pushName('dave');
  dbg.pushName('erin');
  assert.deepEqual(names(), ['erin', 'dave', 'carla', 'ana', 'bob'], 'five names are kept');
  dbg.pushName('frank');
  assert.deepEqual(names(), ['frank', 'erin', 'dave', 'carla', 'ana'], 'the oldest name drops off');
  const junk = boot({ 'sl.names': 'not json' });
  assert.deepEqual(JSON.parse(JSON.stringify(junk.hook.dbg.readNames())), [], 'bad name history reads as empty');
  const clean = boot({ 'sl.names': JSON.stringify(['x', '', 7, 'x', 'y']) });
  assert.deepEqual(JSON.parse(JSON.stringify(clean.hook.dbg.readNames())), ['x', '7', 'y'], 'junk entries are cleaned');

  dbg.syncPanel();
  const row = body(app).children.find((el) => el.className === 'sob-name-row');
  assert.ok(row, 'the name row exists');
  const hist = findDeep(row, (el) => el && el.className === 'sob-name-hist');
  assert.ok(hist, 'the name history sits in the name row');
  const chips = hist.children.filter((el) => el.className === 'sob-name-chip');
  assert.deepEqual(chips.map((b) => b.textContent), ['frank', 'erin', 'dave', 'carla', 'ana']);
  assert.match(chips[1].title, /Use saved name erin/);
  chips[1].click();
  assert.equal(app.store.get('sl.name'), 'erin', 'a chip saves the name');
  assert.equal(nick.value, 'erin', 'a chip fills the game name box');
  assert.equal(savedText(app), 'name erin');
  assert.deepEqual(names(), ['erin', 'frank', 'dave', 'carla', 'ana'], 'the picked name moves to the front');
  const empty = boot();
  empty.hook.dbg.syncPanel();
  const emptyHist = findDeep(body(empty), (el) => el && el.className === 'sob-name-hist');
  assert.equal(emptyHist.style.display, 'none', 'an empty history hides the chips');
});

test('the server list refreshes when a server id changes', () => {
  const app = boot();
  const { dbg } = app.hook;
  app.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 12, active: true }];
  dbg.refreshServerList(true);
  const box = body(app).children.find((el) => el && String(el.className).includes('sob-srv-box'));
  const first = () => box.children.find((el) => String(el.className).includes('sob-srv'));
  assert.match(first().title, /server #12/);
  app.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 34, active: true }];
  app.advance(3000);
  dbg.refreshServerList(false);
  assert.match(first().title, /server #34/, 'a new server id refreshes the row title');
});

test('the docs describe the 6.70.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.70.0.md'), 'utf8');
  assert.ok(readme.includes('6.70.0'), 'README names 6.70.0');
  assert.ok(readme.includes('kill goal') && readme.includes('goalKills'), 'README mentions the kills goal');
  assert.ok(readme.includes('close warning') && readme.includes('closeWarn'), 'README mentions close warning');
  assert.ok(readme.includes('kills line'), 'README mentions the HUD kills line');
  assert.ok(readme.includes('name chips') || readme.includes('recent names'), 'README mentions the name chips');
  assert.ok(panel.includes('goalKills') && panel.includes('kill goal'), 'PANEL lists the kills goal');
  assert.ok(panel.includes('closeWarn') && panel.includes('close warning'), 'PANEL lists close warning');
  assert.ok(panel.includes('kills line'), 'PANEL mentions the HUD kills line');
  assert.ok(panel.includes('name chips') || panel.includes('recent names'), 'PANEL mentions the name chips');
  assert.ok(security.includes('closeWarn'), 'SECURITY lists closeWarn');
  assert.ok(security.includes('goalKills'), 'SECURITY lists goalKills');
  assert.ok(security.includes('sl.names'), 'SECURITY lists sl.names');
  assert.ok(changelog.includes('## 6.70.0'), 'CHANGELOG has the 6.70.0 entry');
  assert.ok(research.includes('6.70.0'), 'round 6.70.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
