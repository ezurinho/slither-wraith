'use strict';

// Round 6.60: menu guard for the game skin, server and cosmetic menus, the
// champion screen (pill, auto continue and shot), the team mode pill and the
// reset panel button. Every test is offline: a stub DOM, mocked localStorage,
// a fake socket and a fake canvas. No real game or service is touched.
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
    recap: find('sob-recap'),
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
  return body(app).children.find((el) => el.className === 'sob-row' && el.children[1] && el.children[1].textContent === label);
}

function toggleRow(app, label) {
  const row = rowByLabel(app, label);
  assert.ok(row, 'row ' + label + ' exists');
  row._box.checked = !row._box.checked;
  for (const fn of row._box.listeners.change || []) fn();
}

function diagPill(app, prefix) {
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  return diag.children.find((el) => el.textContent === prefix || el.textContent.startsWith(prefix + ' '));
}

test('the userscript carries 6.71.0 and exposes the round 13 helpers', () => {
  assert.equal(VERSION, '6.71.0');
  assert.ok(source.includes('// @version      6.71.0'));
  assert.ok(source.includes('const VERSION = "6.71.0";'));
  assert.ok(meta.includes('// @version      6.71.0'));
  const app = boot();
  for (const name of ['menuOpen', 'championInfo', 'teamInfo', 'championTick', 'saveButton', 'resetPanelPos']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('menuOpen, championInfo and teamInfo read the game menu and victory flags', () => {
  const app = boot();
  const { menuOpen, championInfo, teamInfo } = app.hook.dbg;
  assert.equal(menuOpen({}), null);
  assert.equal(menuOpen({ choosing_skin: true }), 'skin');
  assert.equal(menuOpen({ choosing_server: true }), 'server');
  assert.equal(menuOpen({ selecting_cosmetic: true }), 'cosmetic');
  assert.equal(menuOpen({ want_victory_message: true }), 'champion');
  assert.equal(menuOpen({ choosing_skin: true, want_victory_message: true }), 'champion', 'the champion screen wins');
  assert.equal(menuOpen({ choosing_skin: false, choosing_server: false }), null);
  assert.equal(championInfo({}), null);
  assert.equal(championInfo({ want_victory_message: false }), null);
  const ch = championInfo({ want_victory_message: true, victory_score: 12345.6, victory_nick: ' ana ' });
  assert.equal(ch.score, 12346);
  assert.equal(ch.nick, 'ana');
  const noScore = championInfo({ want_victory_message: true, victory_score: 'x' });
  assert.equal(noScore.score, 0);
  assert.equal(noScore.nick, '');
  assert.equal(teamInfo({}), null);
  assert.equal(teamInfo({ team_mode: false }), null);
  const tm = teamInfo({ team_mode: true, team1_score: 120.4, team2_score: 98.6 });
  assert.equal(tm.a, 120);
  assert.equal(tm.b, 99);
  const zero = teamInfo({ team_mode: true, team1_score: 0, team2_score: 0 });
  assert.equal(zero.a, 0);
  assert.equal(zero.b, 0);
});

test('auto join and auto restart stand down while a game menu is open', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  app.window.playing = false;
  S.wasLive = true;
  CFG.autoJoin = true;
  CFG.fullAuto = false;
  CFG.autoRestart = false;
  for (const flag of ['choosing_skin', 'choosing_server', 'selecting_cosmetic', 'want_victory_message']) {
    app.window[flag] = true;
    S.joinAt = 0;
    assert.equal(dbg.autoJoin(10000), false, 'auto join waits on ' + flag);
    assert.equal(S.joinAt, 0, 'no join is scheduled on ' + flag);
    delete app.window[flag];
  }
  assert.equal(dbg.autoJoin(10000), false);
  assert.ok(S.joinAt > 10000, 'auto join schedules once the menu closes');
  S.joinAt = 0;
  CFG.autoJoin = false;
  CFG.autoRestart = true;
  for (const flag of ['choosing_skin', 'choosing_server', 'selecting_cosmetic', 'want_victory_message']) {
    app.window[flag] = true;
    S.restartAt = 0;
    assert.equal(dbg.autoRestart(10000), false, 'auto restart waits on ' + flag);
    assert.equal(S.restartAt, 0, 'no restart is scheduled on ' + flag);
    delete app.window[flag];
  }
  assert.equal(dbg.autoRestart(10000), true);
  assert.ok(S.restartAt > 10000, 'auto restart schedules once the menu closes');
});

test('championTick logs the win, waits and presses Save Message once', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  assert.equal(CFG.autoChampion, true, 'champion continue is on by default');
  let clicks = 0;
  app.window.save_btn = { elem: { click() { clicks += 1; } }, disabled: false };
  app.window.want_victory_message = true;
  app.window.victory_score = 12345;
  app.window.victory_nick = 'me';
  assert.equal(dbg.championTick(10000), true);
  assert.equal(S.champSeen, true);
  assert.ok(S.champAt > 10000, 'the save waits a short random time');
  assert.equal(clicks, 0, 'no click before the wait ends');
  assert.equal(dbg.championTick(S.champAt - 1), true);
  assert.equal(clicks, 0);
  assert.equal(dbg.championTick(S.champAt), true);
  assert.equal(clicks, 1, 'Save Message is pressed once');
  assert.ok(S.champAt > 10000, 'a retry is scheduled in case the screen stays');
  assert.equal(dbg.championTick(S.champAt - 1), true);
  assert.equal(clicks, 1, 'no double click');
  app.window.want_victory_message = false;
  assert.equal(dbg.championTick(20000), false);
  assert.equal(S.champSeen, false, 'closing the screen resets the state');
  assert.equal(S.champAt, 0);
});

test('champion continue off or a stopped bot never presses Save Message', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  let clicks = 0;
  app.window.save_btn = { elem: { click() { clicks += 1; } }, disabled: false };
  app.window.want_victory_message = true;
  CFG.autoChampion = false;
  dbg.championTick(10000);
  dbg.championTick(99999);
  assert.equal(clicks, 0, 'champion continue off keeps the screen');
  CFG.autoChampion = true;
  CFG.enabled = false;
  dbg.championTick(10000);
  dbg.championTick(99999);
  assert.equal(clicks, 0, 'a stopped bot does not click');
  CFG.enabled = true;
  S.halted = true;
  dbg.championTick(10000);
  dbg.championTick(99999);
  assert.equal(clicks, 0, 'a halted bot does not click');
});

test('championTick retries when the Save Message button is missing', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  app.window.want_victory_message = true;
  app.window.save_btn = null;
  dbg.championTick(10000);
  const first = S.champAt;
  assert.ok(first > 10000);
  dbg.championTick(first);
  assert.equal(S.champAt, first + 800, 'a missing button retries in 0.8 s');
  let clicks = 0;
  app.window.save_btn = { elem: { click() { clicks += 1; } }, disabled: false };
  dbg.championTick(S.champAt);
  assert.equal(clicks, 1, 'the button is pressed when it appears');
  app.window.save_btn.disabled = true;
  dbg.championTick(S.champAt);
  assert.equal(clicks, 1, 'a disabled button is not pressed');
});

test('shot on champion saves one PNG per champion screen when the row is on', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  assert.equal(CFG.autoShotChampion, false, 'shot on champion starts off');
  const origMc = app.window.mc;
  const origCreate = app.document.createElement;
  let anchor = null;
  app.window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
  app.document.createElement = function (tag) {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'a') el.click = function () { anchor = el; };
    return el;
  };
  app.window.want_victory_message = true;
  dbg.championTick(10000);
  assert.equal(anchor, null, 'off by default');
  toggleRow(app, 'shot on champion');
  assert.equal(CFG.autoShotChampion, true);
  app.window.want_victory_message = false;
  dbg.championTick(11000);
  app.window.want_victory_message = true;
  dbg.championTick(12000);
  assert.ok(anchor, 'a champion win saves a PNG');
  assert.match(anchor.download, /^slither-\d+\.png$/);
  assert.equal(savedText(app), 'screenshot');
  assert.equal(S.champShot, true);
  anchor = null;
  dbg.championTick(13000);
  assert.equal(anchor, null, 'one shot per champion screen');
  app.window.mc = origMc;
  app.document.createElement = origCreate;
});

test('the champion, menu open and team pills show the game state', () => {
  const app = boot();
  app.paint();
  assert.equal(diagPill(app, 'champion').style.display, 'none');
  assert.equal(diagPill(app, 'menu open').style.display, 'none');
  assert.equal(diagPill(app, 'team').style.display, 'none');
  app.window.want_victory_message = true;
  app.window.victory_score = 12345;
  app.paint();
  const champ = diagPill(app, 'champion');
  assert.equal(champ.textContent, 'champion \u00b7 12,345');
  assert.equal(champ.className, 'ok');
  assert.equal(champ.style.display, '');
  assert.equal(diagPill(app, 'menu open').style.display, 'none', 'the champion pill replaces the menu pill');
  app.window.want_victory_message = false;
  app.window.victory_score = 0;
  app.window.choosing_skin = true;
  app.paint();
  const menu = diagPill(app, 'menu open');
  assert.equal(menu.textContent, 'menu open \u00b7 skin');
  assert.equal(menu.className, 'warn');
  assert.equal(menu.style.display, '');
  app.window.choosing_skin = false;
  app.window.choosing_server = true;
  app.paint();
  assert.equal(diagPill(app, 'menu open').textContent, 'menu open \u00b7 server');
  app.window.choosing_server = false;
  app.window.selecting_cosmetic = true;
  app.paint();
  assert.equal(diagPill(app, 'menu open').textContent, 'menu open \u00b7 cosmetic');
  app.window.selecting_cosmetic = false;
  app.window.team_mode = true;
  app.window.team1_score = 120;
  app.window.team2_score = 98;
  app.paint();
  const team = diagPill(app, 'team');
  assert.equal(team.textContent, 'team 120 \u00b7 98');
  assert.equal(team.style.display, '');
  app.window.team1_score = 0;
  app.window.team2_score = 0;
  app.paint();
  assert.equal(diagPill(app, 'team').textContent, 'team mode');
  app.window.team_mode = false;
  app.paint();
  assert.equal(diagPill(app, 'team').style.display, 'none');
});

test('champion continue and shot on champion rows toggle and save', () => {
  const app = boot();
  const { CFG } = app.hook;
  const champ = rowByLabel(app, 'champion continue');
  assert.ok(champ, 'the champion continue row exists');
  assert.equal(champ.getAttribute('data-tab'), 'play');
  assert.equal(champ.getAttribute('data-adv'), '1', 'the champion continue row is advanced only');
  assert.equal(champ._box.checked, true);
  toggleRow(app, 'champion continue');
  assert.equal(CFG.autoChampion, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoChampion, false);
  const shot = rowByLabel(app, 'shot on champion');
  assert.ok(shot, 'the shot on champion row exists');
  assert.equal(shot.getAttribute('data-tab'), 'play');
  assert.equal(shot.getAttribute('data-adv'), '1');
  assert.equal(shot._box.checked, false);
  toggleRow(app, 'shot on champion');
  assert.equal(CFG.autoShotChampion, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoShotChampion, true);
});

test('autoChampion and autoShotChampion sanitize, export, import and reset', () => {
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoChampion: false }) }).hook.CFG.autoChampion, false);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoChampion: 0 }) }).hook.CFG.autoChampion, true, 'only false turns it off');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoChampion: 'no' }) }).hook.CFG.autoChampion, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoShotChampion: true }) }).hook.CFG.autoShotChampion, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoShotChampion: 1 }) }).hook.CFG.autoShotChampion, false, 'only true turns it on');
  const app = boot();
  const { CFG, dbg } = app.hook;
  CFG.autoChampion = false;
  CFG.autoShotChampion = true;
  const out = JSON.parse(dbg.exportCfg());
  assert.equal(out.autoChampion, false);
  assert.equal(out.autoShotChampion, true);
  assert.equal(dbg.importCfg(JSON.stringify({ autoChampion: false, autoShotChampion: true })), true);
  assert.equal(CFG.autoChampion, false);
  assert.equal(CFG.autoShotChampion, true);
  const reset = body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.autoChampion, true, 'reset puts champion continue back on');
  assert.equal(CFG.autoShotChampion, false, 'reset puts shot on champion back off');
});

test('reset panel docks the panel back and clears the saved position', () => {
  const app = boot({ 'sl.panel': JSON.stringify({ left: 100, top: 80 }) });
  assert.equal(app.panel.style.left, '100px');
  assert.equal(app.panel.style.top, '80px');
  assert.equal(app.panel.style.right, 'auto');
  const btn = body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset panel');
  assert.ok(btn, 'the reset panel button exists');
  assert.equal(btn.getAttribute('data-tab'), 'config');
  assert.equal(btn.getAttribute('data-adv'), '1');
  btn.click();
  assert.equal(app.store.has('sl.panel'), false, 'the saved position is removed');
  assert.equal(app.panel.style.left, '');
  assert.equal(app.panel.style.top, '');
  assert.equal(app.panel.style.right, '');
  assert.equal(savedText(app), 'panel reset');
  assert.equal(app.hook.dbg.resetPanelPos(), true);
});

test('the docs describe the 6.71.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(readme.includes('6.71.0'), 'README names 6.71.0');
  assert.ok(readme.includes('menu guard'), 'README mentions the menu guard');
  assert.ok(readme.includes('champion'), 'README mentions the champion screen');
  assert.ok(readme.includes('team mode'), 'README mentions the team mode pill');
  assert.ok(readme.includes('reset panel'), 'README mentions the reset panel button');
  assert.ok(panel.includes('menuOpen'), 'PANEL lists menuOpen');
  assert.ok(panel.includes('autoChampion'), 'PANEL lists autoChampion');
  assert.ok(panel.includes('autoShotChampion'), 'PANEL lists autoShotChampion');
  assert.ok(panel.includes('reset panel'), 'PANEL lists the reset panel button');
  assert.ok(security.includes('choosing_skin'), 'SECURITY lists the skin menu hook');
  assert.ok(security.includes('choosing_server'), 'SECURITY lists the server menu hook');
  assert.ok(security.includes('selecting_cosmetic'), 'SECURITY lists the cosmetic menu hook');
  assert.ok(security.includes('want_victory_message'), 'SECURITY lists the champion screen hook');
  assert.ok(security.includes('team_mode'), 'SECURITY lists the team mode hook');
  assert.ok(changelog.includes('## 6.71.0'), 'CHANGELOG has the 6.71.0 entry');
});
