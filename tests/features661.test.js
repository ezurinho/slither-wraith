'use strict';

// Round 6.61: real Play button and joining state, menu guard for code entry
// and the skin builder, champion message and win record, champion sound cue
// and the reset panel row. Every test is offline: a stub DOM, mocked
// localStorage, a fake socket and a fake canvas. No real game or service is
// touched.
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
    querySelector(sel) {
      return typeof opts.query === 'function' ? opts.query(sel) : null;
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

function panelHead(app) {
  return app.panel.children[0];
}

function savedText(app) {
  const el = body(app).children.find((x) => x.className === 'sob-saved');
  return el ? el.textContent : '';
}

function diagPill(app, prefix) {
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  return diag.children.find((el) => el.textContent === prefix || el.textContent.startsWith(prefix + ' '));
}

function button(app, label) {
  return body(app).children.find((el) => el.tagName === 'BUTTON' && el.textContent === label);
}

test('the userscript carries 6.67.0 and exposes the round 14 helpers', () => {
  assert.equal(VERSION, '6.67.0');
  assert.ok(source.includes('// @version      6.67.0'));
  assert.ok(source.includes('const VERSION = "6.67.0";'));
  assert.ok(meta.includes('// @version      6.67.0'));
  const app = boot();
  for (const name of ['gameJoining', 'normChampionMsg', 'championInput', 'applyChampionMsg', 'emptyChamp', 'readChamp', 'writeChamp', 'playButton', 'menuOpen', 'championTick']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('menuOpen covers the skin builder and code entry, and gameJoining reads want_play', () => {
  const app = boot();
  const { menuOpen, gameJoining } = app.hook.dbg;
  assert.equal(menuOpen({ building_skin: true }), 'skin', 'the skin builder is the skin menu');
  assert.equal(menuOpen({ choosing_skin: true, building_skin: true }), 'skin');
  assert.equal(menuOpen({ entering_code: true }), 'code', 'the code box is a menu too');
  assert.equal(menuOpen({ entering_code: true, choosing_server: true }), 'server', 'the server picker wins over code');
  assert.equal(menuOpen({ entering_code: true, want_victory_message: true }), 'champion', 'the champion screen wins over code');
  assert.equal(menuOpen({ entering_code: false, building_skin: false }), null);
  assert.equal(gameJoining({}), false);
  assert.equal(gameJoining({ want_play: true }), true);
  assert.equal(gameJoining({ connecting: true }), true);
  assert.equal(gameJoining({ want_play: false, connecting: false }), false);
  assert.equal(gameJoining(null), false);
});

test('playButton uses the real game play_btn and skips a disabled button', () => {
  const real = makeElement('div');
  const app = boot({}, { query: () => null });
  const { playButton } = app.hook.dbg;
  app.window.play_btn = { elem: real, disabled: false };
  assert.equal(playButton(), real, 'the game play button element is used');
  app.window.play_btn = { elem: real, disabled: true };
  assert.equal(playButton(), null, 'a disabled play button is not clicked');
  delete app.window.play_btn;
  assert.equal(playButton(), null, 'no play button on an empty page');

  const domBtn = makeElement('button');
  const wrap = { querySelector: (sel) => (sel === '.btnt' ? domBtn : null) };
  const app2 = boot({}, { elements: { playh: wrap } });
  assert.equal(app2.hook.dbg.playButton(), domBtn, 'the DOM play button is the fallback');
  domBtn.disabled = true;
  assert.equal(app2.hook.dbg.playButton(), null, 'a disabled DOM button is not clicked');

  const qBtn = makeElement('button');
  const app3 = boot({}, { query: (sel) => (sel.indexOf('#playh') === 0 ? qBtn : null) });
  assert.equal(app3.hook.dbg.playButton(), qBtn, 'the querySelector fallback still works');
});

test('auto join and auto restart wait while a Play click is pending or a code box is open', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  app.window.playing = false;
  S.wasLive = true;
  S.halted = false;
  CFG.enabled = true;
  CFG.fullAuto = false;
  CFG.autoJoin = true;
  CFG.autoRestart = false;
  app.window.want_play = true;
  S.joinAt = 0;
  assert.equal(dbg.autoJoin(10000), false, 'auto join waits while want_play is true');
  assert.equal(S.joinAt, 0, 'no join timer while a Play click is pending');
  app.window.want_play = false;
  assert.equal(dbg.autoJoin(10000), false);
  assert.ok(S.joinAt > 10000, 'auto join arms after want_play clears');
  S.joinAt = 0;
  CFG.autoJoin = false;
  CFG.autoRestart = true;
  app.window.want_play = true;
  S.restartAt = 0;
  assert.equal(dbg.autoRestart(10000), false, 'auto restart waits while want_play is true');
  assert.equal(S.restartAt, 0);
  app.window.want_play = false;
  S.restartAt = 0;
  assert.equal(dbg.autoRestart(10000), true);
  assert.ok(S.restartAt > 10000, 'auto restart arms after want_play clears');
  S.restartAt = 0;
  CFG.autoRestart = false;
  CFG.autoJoin = true;
  for (const flag of ['entering_code', 'building_skin']) {
    app.window[flag] = true;
    S.joinAt = 0;
    assert.equal(dbg.autoJoin(10000), false, 'auto join waits on ' + flag);
    assert.equal(S.joinAt, 0, 'no join timer on ' + flag);
    delete app.window[flag];
  }
  S.joinAt = 0;
});

test('the state tag and game pill say joining while the game connects', () => {
  const app = boot();
  const { S, CFG } = app.hook;
  const tag = panelHead(app).children.find((el) => el.className.startsWith('sob-state-tag'));
  const game = diagPill(app, 'game');
  app.window.playing = true;
  app.paint();
  assert.equal(tag.textContent, 'live');
  app.window.playing = false;
  app.window.connecting = true;
  app.paint();
  assert.equal(tag.textContent, 'joining', 'connecting shows joining');
  assert.equal(tag.className, 'sob-state-tag warn');
  assert.equal(game.textContent, 'game joining');
  assert.equal(game.className, 'warn');
  app.window.connecting = false;
  app.window.want_play = true;
  app.paint();
  assert.equal(tag.textContent, 'joining', 'want_play shows joining');
  assert.equal(game.textContent, 'game joining');
  S.joinAt = app.now() + 2000;
  app.paint();
  assert.equal(game.textContent, 'game joining', 'the join countdown waits while joining');
  app.window.want_play = false;
  S.joinAt = 0;
  app.paint();
  assert.equal(tag.textContent, 'menu');
  assert.equal(tag.className, 'sob-state-tag warn');
  assert.equal(game.textContent, 'game menu');
  CFG.enabled = false;
  app.paint();
  assert.equal(tag.textContent, 'off');
});

test('normChampionMsg cleans the message and config carries it', () => {
  const app = boot();
  const { normChampionMsg, exportCfg, importCfg } = app.hook.dbg;
  assert.equal(normChampionMsg(null), '');
  assert.equal(normChampionMsg('  gg wp  '), 'gg wp');
  assert.equal(normChampionMsg('hi\nthere\tfriend'), 'hi there friend');
  assert.equal(normChampionMsg('a\u0000b'), 'a b');
  assert.equal(normChampionMsg('x'.repeat(200)).length, 140, 'the game limit is 140 chars');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ championMsg: '  gg wp  ' }) }).hook.CFG.championMsg, 'gg wp');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ championMsg: 'y'.repeat(200) }) }).hook.CFG.championMsg.length, 140);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ championMsg: 42 }) }).hook.CFG.championMsg, '42');
  const CFG = app.hook.CFG;
  assert.equal(CFG.championMsg, '', 'empty by default');
  const row = body(app).children.find((el) => el.className === 'sob-champ-msg');
  assert.ok(row, 'the champion message row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  const input = row.children[1].children[0];
  const setBtn = row.children[1].children[1];
  const clearBtn = row.children[1].children[2];
  assert.equal(input.className, 'sob-champ-input');
  assert.equal(input.placeholder, 'save message');
  assert.equal(input.maxLength, 140);
  assert.equal(setBtn.textContent, 'save message');
  assert.equal(clearBtn.textContent, 'clear message');
  input.value = '  gg wp \n';
  setBtn.click();
  assert.equal(CFG.championMsg, 'gg wp');
  assert.equal(input.value, 'gg wp');
  assert.equal(JSON.parse(app.store.get('sl.ui')).championMsg, 'gg wp');
  assert.equal(savedText(app), 'champion message saved');
  const exp = JSON.parse(exportCfg());
  assert.equal(exp.championMsg, 'gg wp');
  const cfgIo = body(app).children.find((el) => el.className === 'sob-io');
  const cfgSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('config'));
  const importBtn = cfgSec.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'import');
  cfgIo.value = JSON.stringify({ championMsg: 'hello' });
  importBtn.click();
  assert.equal(CFG.championMsg, 'hello');
  assert.equal(input.value, 'hello', 'the import button refreshes the input');
  assert.equal(importCfg(JSON.stringify({ championMsg: 'other' })), true);
  assert.equal(CFG.championMsg, 'other');
  for (const fn of input.listeners.keydown || []) fn({ key: 'Enter', preventDefault() {} });
  assert.equal(CFG.championMsg, 'hello');
  input.value = 'enter text';
  for (const fn of input.listeners.keydown || []) fn({ key: 'Enter', preventDefault() {} });
  assert.equal(CFG.championMsg, 'enter text', 'Enter saves the message');
  clearBtn.click();
  assert.equal(CFG.championMsg, '');
  assert.equal(input.value, '');
  assert.equal(JSON.parse(app.store.get('sl.ui')).championMsg, '');
  assert.equal(savedText(app), 'champion message cleared');
  input.value = 'reset me';
  setBtn.click();
  const reset = body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.championMsg, '', 'reset defaults clears the champion message');
  assert.equal(input.value, '');
});

test('applyChampionMsg fills the victory box and championTick writes it before saving', () => {
  const victory = makeElement('input');
  const app = boot({}, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  assert.equal(dbg.applyChampionMsg(app.window), '', 'no message does nothing');
  assert.equal(victory.value, '');
  CFG.championMsg = '  gg wp  ';
  assert.equal(dbg.applyChampionMsg(app.window), 'gg wp');
  assert.equal(victory.value, 'gg wp', 'the #victory input is filled');
  assert.equal(dbg.championInput(app.window), victory);
  const other = makeElement('input');
  app.window.victory = other;
  assert.equal(dbg.championInput(app.window), other, 'window.victory wins when present');
  assert.equal(dbg.applyChampionMsg(app.window), 'gg wp');
  assert.equal(other.value, 'gg wp');
  delete app.window.victory;

  let seen = '';
  app.window.save_btn = { elem: { click() { seen = victory.value; } }, disabled: false };
  app.window.want_victory_message = true;
  app.window.victory_score = 12345;
  CFG.autoShotChampion = false;
  victory.value = '';
  dbg.championTick(10000);
  assert.equal(victory.value, 'gg wp', 'the message is ready on the first sight');
  victory.value = 'typed by hand';
  dbg.championTick(S.champAt);
  assert.equal(seen, 'gg wp', 'the saved message is written again right before the click');
});

test('championTick records wins and the best champion score', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(boot({ 'sl.champ': '{"wins":"x","best":-5}' }).hook.S.champ)), { wins: 0, best: 0 });
  const app = boot({ 'sl.champ': JSON.stringify({ wins: 2, best: 12000 }) });
  const { S, CFG, dbg } = app.hook;
  assert.deepEqual(JSON.parse(JSON.stringify(S.champ)), { wins: 2, best: 12000 });
  assert.deepEqual(JSON.parse(JSON.stringify(dbg.emptyChamp())), { wins: 0, best: 0 });
  const champLineOf = (a) => {
    const sec = body(a).children.find((el) => el.className === 'sob-sec' && el.children.some((c) => c.className === 'sob-champ-line'));
    return sec.children.find((c) => c.className === 'sob-champ-line');
  };
  app.paint();
  const line = () => champLineOf(app).textContent;
  assert.equal(line(), 'champion wins 2 \u00b7 best 12,000');
  const fresh = boot();
  fresh.paint();
  assert.equal(champLineOf(fresh).textContent, 'champion wins \u2014');

  app.window.playing = false;
  app.window.want_victory_message = true;
  app.window.victory_score = 12345;
  let clicks = 0;
  app.window.save_btn = { elem: { click() { clicks += 1; } }, disabled: false };
  CFG.autoChampion = true;
  dbg.championTick(10000);
  assert.deepEqual(JSON.parse(app.store.get('sl.champ')), { wins: 3, best: 12345 });
  assert.equal(S.champ.wins, 3);
  dbg.championTick(11000);
  assert.equal(S.champ.wins, 3, 'one count per champion screen');
  app.paint();
  assert.equal(line(), 'champion wins 3 \u00b7 best 12,345');
  app.window.want_victory_message = false;
  dbg.championTick(12000);
  app.window.want_victory_message = true;
  app.window.victory_score = 9000;
  dbg.championTick(13000);
  assert.equal(S.champ.wins, 4);
  assert.equal(S.champ.best, 12345, 'a lower score keeps the best');
  app.window.want_victory_message = false;
  dbg.championTick(14000);
  assert.equal(clicks, 0, 'no Save Message while champion continue never reached the wait');

  const lifeSec = body(app).children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset lifetime/.test(c.textContent)));
  const resetBtn = lifeSec.children.find((c) => c.tagName === 'BUTTON' && c.textContent === 'reset lifetime');
  resetBtn.click();
  assert.deepEqual(JSON.parse(app.store.get('sl.champ')), { wins: 0, best: 0 });
  assert.equal(line(), 'champion wins \u2014');
});

test('the champion cue has its own rising tones', () => {
  const app = boot();
  const { cueTones, championTick } = app.hook.dbg;
  const tones = cueTones('champion');
  assert.deepEqual(JSON.parse(JSON.stringify(tones)), [[660, 0, 0.1], [880, 0.1, 0.1], [1100, 0.2, 0.24]]);
  tones[0][0] = 1;
  assert.equal(cueTones('champion')[0][0], 660, 'cueTones returns copies');
  assert.ok(source.includes('playCue("champion");'), 'championTick plays the champion cue');
  app.window.want_victory_message = true;
  app.window.victory_score = 500;
  app.hook.CFG.autoChampion = false;
  assert.doesNotThrow(() => championTick(10000));
});

test('setBoost writes slither.wmd when the game has no setAcceleration', () => {
  assert.ok(source.includes('} else if (window.slither && typeof window.slither === "object") {'));
  assert.ok(source.includes('try { window.slither.wmd = !!on; } catch (e) {}'));
});

test('the reset defaults and reset panel buttons share one row', () => {
  const app = boot();
  const reset = button(app, 'reset defaults');
  const resetPanel = button(app, 'reset panel');
  assert.ok(reset && resetPanel);
  assert.equal(reset.style.width, 'calc(50% - 5px)');
  assert.equal(resetPanel.style.width, 'calc(50% - 5px)');
  assert.equal(resetPanel.style.marginLeft, '10px');
  assert.equal(reset.style.display, undefined, 'no inline display so simple mode still hides them');
  assert.equal(reset.getAttribute('data-tab'), 'config');
  assert.equal(resetPanel.getAttribute('data-tab'), 'config');
  assert.equal(reset.getAttribute('data-adv'), '1');
  assert.equal(resetPanel.getAttribute('data-adv'), '1');
});

test('the docs describe the 6.67.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(readme.includes('6.67.0'), 'README names 6.67.0');
  assert.ok(readme.includes('play_btn'), 'README mentions the real Play button');
  assert.ok(readme.includes('joining'), 'README mentions the joining state');
  assert.ok(readme.includes('champion message'), 'README mentions the champion message');
  assert.ok(readme.includes('champion wins'), 'README mentions the champion win record');
  assert.ok(readme.includes('code entry'), 'README mentions the code entry guard');
  assert.ok(panel.includes('play_btn'), 'PANEL lists play_btn');
  assert.ok(panel.includes('want_play'), 'PANEL lists want_play');
  assert.ok(panel.includes('entering_code'), 'PANEL lists entering_code');
  assert.ok(panel.includes('building_skin'), 'PANEL lists building_skin');
  assert.ok(panel.includes('championMsg'), 'PANEL lists championMsg');
  assert.ok(panel.includes('joining'), 'PANEL lists the joining state');
  assert.ok(panel.includes('champion wins'), 'PANEL lists the champion wins line');
  assert.ok(security.includes('play_btn'), 'SECURITY lists the play_btn hook');
  assert.ok(security.includes('want_play'), 'SECURITY lists the want_play hook');
  assert.ok(security.includes('entering_code'), 'SECURITY lists the entering_code hook');
  assert.ok(security.includes('building_skin'), 'SECURITY lists the building_skin hook');
  assert.ok(security.includes('window.victory'), 'SECURITY lists the victory box hook');
  assert.ok(security.includes('sl.champ'), 'SECURITY lists the sl.champ key');
  assert.ok(changelog.includes('## 6.67.0'), 'CHANGELOG has the 6.67.0 entry');
});
