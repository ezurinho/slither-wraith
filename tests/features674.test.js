'use strict';

// Round 6.74: the break pauses auto join, auto restart and auto reconnect, the
// loop line and tab title show the break, the victory box stays alone while
// the bot is off, the sparkline and accent swatch follow the theme, reset
// defaults re-arms the goal and clears the server filter, the play budget
// flushes on hide and unload, and the saved daily totals export as CSV. Every
// test is offline: a stub DOM, mocked localStorage and fake page hooks.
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
const DOT = '·';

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
    focused: false,
    _calls: null,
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
      if (this.tagName !== 'CANVAS') return null;
      if (!this._calls) this._calls = [];
      const calls = this._calls;
      return {
        setTransform() {},
        clearRect() { calls.push(['clear']); },
        beginPath() {},
        moveTo(x, y) { calls.push(['move', x, y]); },
        lineTo(x, y) { calls.push(['line', x, y]); },
        stroke() { calls.push(['stroke']); },
        closePath() {},
        fill() { calls.push(['fill']); },
        arc(x, y, r) { calls.push(['arc', x, y, r]); },
        fillRect(x, y) { calls.push(['rect', x, y]); },
        save() {},
        restore() {},
        translate() {},
        rotate(a) { calls.push(['rotate', a]); },
        clip() {},
        set fillStyle(v) {},
        set strokeStyle(v) {},
        set lineWidth(v) {},
        set globalAlpha(v) {},
      };
    },
    focus() { this.focused = true; },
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
  const created = [];
  const document = {
    hidden: false,
    title: opts.title || '',
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => {
      const el = makeElement(tag);
      created.push(el);
      return el;
    },
    listeners: {},
    addEventListener(type, fn) {
      (document.listeners[type] = document.listeners[type] || []).push(fn);
    },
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
  const blobs = [];
  const links = [];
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
  if (opts.blob) {
    sandbox.Blob = class {
      constructor(parts, init) {
        this.parts = parts;
        this.type = init && init.type;
        blobs.push(this);
      }
    };
    sandbox.URL = {
      createObjectURL: (b) => {
        links.push(b);
        return 'blob:test';
      },
      revokeObjectURL() {},
    };
  }
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel, winListeners, blobs, links, created,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
    fireWindow: (type, ev) => {
      for (const fn of winListeners[type] || []) fn(ev);
    },
    fireDoc: (type, ev) => {
      for (const fn of document.listeners[type] || []) fn(ev);
    },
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

function button(app, text) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && el.textContent === text);
}

function searchParts(app) {
  const row = body(app).children.find((el) => el.className === 'sob-search-row');
  const input = row ? row.children.find((el) => el.className === 'sob-search') : null;
  const count = row ? row.children.find((el) => el.className === 'sob-search-n') : null;
  const clear = row ? row.children.find((el) => el.className === 'sob-search-x') : null;
  return { row, input, count, clear };
}

function dayKeyNow() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function backupStore() {
  return {
    'sl.ui': JSON.stringify({ mode: 'advanced', zoom: 1.2, theme: 'ember' }),
    'sl.sess': JSON.stringify({ d: dayKeyNow(), ms: 60000, cap: 3600000 }),
    'sl.runs': JSON.stringify([{ len: 900, peak: 900, ms: 60000, cause: 'enemy', at: 111 }]),
    'sl.life': JSON.stringify({ runs: 3, best: 900, ms: 120000, kills: 2, causes: { wall: 1, enemy: 2, menu: 0 } }),
    'sl.daily': JSON.stringify({ days: { '2026-12-23': { runs: 2, best: 900, ms: 60000 } } }),
    'sl.goalhist': JSON.stringify({ count: 1, lastAt: 111, lastMode: 'length', lastTarget: 5000 }),
    'sl.name': 'ana',
    'sl.names': JSON.stringify(['ana', 'bo']),
    'sl.srv': JSON.stringify(['1.2.3.4:443']),
    'sl.pace': JSON.stringify({ len: 900, ms: 60000, pts: [[0, 100], [2000, 300]] }),
    'sl.champ': JSON.stringify({ wins: 1, best: 5000 }),
    'sl.panel': JSON.stringify({ left: 100, top: 80 }),
  };
}



test('the userscript carries ' + VERSION + ' and the round 6.74 hooks', () => {
  assert.equal(VERSION, '6.84.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /function onBreak\(\) \{/);
  assert.match(source, /return CFG\.breaks === true && Number\(S\.breakUntil\) > Date\.now\(\);/);
  assert.match(source, /const resting = onBreak\(\);/);
  assert.match(source, /if \(CFG\.enabled\) applyChampionMsg\(window\);/);
  assert.match(source, /pickAccent\.value = normAccent\(CFG\.accent\) \|\| themeAccent\(theme\);/);
  assert.match(source, /function daysCsv\(daily\) \{/);
  assert.match(source, /const insDays = node\("button", "sob-mini", "export days"\);/);
  assert.match(source, /downloadText\("slither-days-" \+ dayKey\(\) \+ "\.csv", daysCsv\(S\.daily\), "text\/csv"\)/);
  assert.match(source, /function hudAccent\(fallback\) \{/);
  assert.match(source, /daysCsv: daysCsv,/);
  assert.match(source, /onBreak: onBreak,/);
  assert.match(source, /window\.addEventListener\("pagehide", function \(\) \{/);
  assert.match(source, /if \(S\.state === "BREAK"\) return "break" \+ base;/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const cfgTab = body(app).children.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the round adds no config body child');
});

test('a break pauses auto join, auto restart and auto reconnect', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  app.window.playing = false;
  app.window.connected = false;
  app.window.connecting = false;
  app.window.dead_mtm = -1;
  app.window.connect = function () {};
  CFG.breaks = true;
  CFG.autoJoin = true;
  CFG.autoRestart = true;
  CFG.autoReconnect = true;
  S.wasLive = true;
  S.wsClosed = true;
  S.joinAt = 0;
  S.restartAt = 0;
  S.reconnectAt = 0;
  S.breakUntil = Date.now() + 30000;
  assert.equal(dbg.onBreak(), true, 'the break is running');
  dbg.tick();
  assert.equal(S.state, 'BREAK');
  assert.equal(S.joinAt, 0, 'auto join schedules nothing during a break');
  assert.equal(S.restartAt, 0, 'auto restart schedules nothing during a break');
  assert.equal(S.reconnectAt, 0, 'auto reconnect schedules nothing during a break');
  S.breakUntil = Date.now() - 1;
  assert.equal(dbg.onBreak(), false, 'an expired break is over');
  dbg.tick();
  assert.ok(S.reconnectAt > app.now(), 'auto reconnect arms again after the break');
  assert.equal(S.joinAt, 0, 'auto join waits while a reconnect is pending');
  S.wsClosed = false;
  S.reconnectAt = 0;
  S.wasLive = true;
  dbg.tick();
  assert.ok(S.joinAt > app.now(), 'auto join schedules again once the break is over');
  S.breakUntil = Date.now() + 30000;
  CFG.breaks = false;
  assert.equal(dbg.onBreak(), false, 'the breaks row off clears the break');
});

test('the human model starts a break and clears the loop timers', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.breaks = true;
  S.sessionStart = Date.now() - 60000;
  S.sessionEnd = Date.now() - 1000;
  S.joinAt = 12345;
  S.restartAt = 23456;
  S.backoffMs = 1000;
  S.reconnectAt = 34567;
  assert.equal(dbg.humanTick(10000, 0.016), false, 'a break holds the bot');
  assert.equal(S.state, 'BREAK');
  assert.equal(S.kind, 'warn');
  assert.ok(S.breakUntil > Date.now() + 40000, 'the break lasts at least 45 s');
  assert.equal(S.joinAt, 0, 'the pending join timer clears');
  assert.equal(S.restartAt, 0, 'the pending restart timer clears');
  assert.equal(S.backoffMs, 0, 'the join backoff clears');
  assert.equal(S.reconnectAt, 0, 'the pending reconnect timer clears');
  assert.equal(dbg.onBreak(), true);
});

test('the loop line, tab title and game pill show a break', () => {
  const direct = boot().hook.dbg;
  const full = direct.loopState({ loops: 3, enabled: true, live: false, code: 'BREAK', breakLeft: 42000, full: true }, 0);
  assert.equal(full.code, 'break');
  assert.equal(full.tone, 'warn');
  assert.equal(full.text, 'fullauto: break 42 s ' + DOT + ' loop 3');
  assert.equal(direct.loopState({ loops: 3, enabled: true, live: false, code: 'BREAK', breakLeft: 42000, full: false }, 0).text, 'loop 3 ' + DOT + ' break');
  assert.equal(direct.loopState({ loops: 2, enabled: true, live: false, code: 'BREAK', breakLeft: 0, full: true }, 0).text, 'fullauto: break ' + DOT + ' loop 2');

  const app = boot({}, { title: 'slither.io' });
  const { CFG, S, dbg } = app.hook;
  CFG.breaks = true;
  CFG.enabled = true;
  CFG.fullAuto = true;
  CFG.tabTitle = true;
  S.state = 'BREAK';
  S.loops = 3;
  S.breakUntil = Date.now() + 42000;
  app.window.playing = false;
  app.paint();
  const loop = body(app).children.find((el) => String(el.className).includes('sob-loop'));
  assert.ok(loop, 'the loop line exists');
  assert.equal(loop.children[0].textContent, 'fullauto: break 42 s ' + DOT + ' loop 3');
  assert.equal(loop.getAttribute('data-code'), 'break');
  assert.match(loop.className, /sob-loop warn/);
  const diag = body(app).children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => /^game menu/.test(el.textContent));
  assert.ok(pill, 'the game pill exists');
  assert.equal(pill.textContent, 'game menu ' + DOT + ' break 42s');
  assert.equal(dbg.tabTitleText(), 'break ' + DOT + ' slither.io');
  dbg.paintTabTitle();
  assert.equal(app.document.title, 'break ' + DOT + ' slither.io');
});

test('a win while the bot is off leaves the victory box alone', () => {
  const victory = makeElement('input');
  victory.value = 'typed by hand';
  const app = boot({ 'sl.champ': JSON.stringify({ wins: 2, best: 12000 }) }, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  CFG.championMsg = 'gg wp';
  CFG.enabled = false;
  app.window.want_victory_message = true;
  app.window.victory_score = 20000;
  app.window.victory_nick = 'me';
  assert.equal(dbg.championTick(10000), true);
  assert.equal(victory.value, 'typed by hand', 'the box keeps what the player typed');
  assert.equal(S.champ.wins, 3, 'the win is still counted');
  assert.equal(S.champ.best, 20000, 'the best score is still recorded');
  assert.equal(JSON.parse(app.store.get('sl.champ')).wins, 3);
  app.window.want_victory_message = false;
  dbg.championTick(11000);
  CFG.enabled = true;
  app.window.want_victory_message = true;
  app.window.victory_score = 21000;
  dbg.championTick(12000);
  assert.equal(victory.value, 'gg wp', 'the box is filled again while the bot is on');
  assert.equal(S.champ.wins, 4);
});

test('the sparkline follows the HUD accent and falls back to green', () => {
  const app = boot();
  const { S } = app.hook;
  const spark = findDeep(app.hud, (el) => el.className === 'sob-spark');
  assert.ok(spark, 'the sparkline canvas exists');
  const rec = [];
  spark.getContext = () => ({
    setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    stroke() { rec.push({ op: 'stroke', color: this.strokeStyle }); },
    fill() { rec.push({ op: 'fill', color: this.fillStyle, alpha: this.globalAlpha }); },
  });
  S.hist = [100, 200, 300];
  app.window.getComputedStyle = () => ({ getPropertyValue: (k) => (k === '--acc' ? ' #ff8a4c ' : '') });
  app.advance(3000);
  app.paint();
  assert.equal(rec.length, 2, 'the sparkline strokes and fills once');
  assert.equal(rec[0].color, '#ff8a4c', 'the line uses the HUD accent');
  assert.equal(rec[1].color, '#ff8a4c', 'the fill uses the HUD accent');
  assert.equal(rec[1].alpha, 0.1, 'the fill stays soft');
  rec.length = 0;
  delete app.window.getComputedStyle;
  S.hist = [100, 200, 300];
  app.advance(3000);
  app.paint();
  assert.equal(rec.length, 2);
  assert.equal(rec[0].color, '#3ddc8f', 'without computed styles the line stays green');
  assert.equal(rec[1].color, '#3ddc8f', 'without computed styles the fill stays green');
  rec.length = 0;
  app.window.getComputedStyle = () => { throw new Error('no style'); };
  S.hist = [100, 200, 300];
  app.advance(3000);
  app.paint();
  assert.equal(rec[0].color, '#3ddc8f', 'a throwing getComputedStyle falls back too');
  assert.equal(rec[1].color, '#3ddc8f');
});

test('switching the theme updates the accent swatch in the picker', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const pick = body(app).children.find((el) => el.className === 'sob-pick');
  const input = findDeep(pick, (el) => el.className === 'sob-accent-color');
  assert.ok(input, 'the accent swatch exists');
  assert.equal(input.value, '#3ddc8f', 'carbon accent fills the swatch at boot');
  const ember = pick.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'ember');
  assert.ok(ember, 'the ember theme button exists');
  ember.click();
  assert.equal(CFG.theme, 'ember');
  assert.equal(input.value, '#ff8a4c', 'the swatch follows the new theme');
  CFG.accent = '#123456';
  dbg.syncPanel();
  assert.equal(input.value, '#123456', 'a custom accent wins over the theme');
  CFG.accent = '';
  CFG.theme = 'tide';
  dbg.applyTheme();
  assert.equal(input.value, '#49c6e5', 'the swatch follows the tide theme');
});

test('reset defaults re-arms the goal and clears the server filter', () => {
  const app = boot({ 'sl.sess': JSON.stringify({ d: dayKeyNow(), ms: 60000, cap: 3600000 }) });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.sos = [];
  for (let i = 0; i < 4; i += 1) {
    w.sos.push({ ip: '10.0.0.' + (i + 1), po: 443, ptm: 20 + i, ac: 50 - i, sid: i + 1, active: true });
  }
  dbg.refreshServerList(true);
  const row = body(app).children.find((el) => String(el.className).includes('sob-srv-filter-row'));
  const input = row.children.find((el) => el.className === 'sob-srv-filter');
  const count = row.children.find((el) => el.className === 'sob-srv-count');
  input.value = '443';
  for (const fn of input.listeners.input || []) fn();
  assert.equal(S.srvFilter, '443');
  assert.equal(count.textContent, '4 of 4 servers');
  CFG.goalMode = 'kills';
  CFG.goalKills = 2;
  S.killSession = 5;
  S.goalHit = true;
  S.goalKillBase = 0;
  S.goalAlert = true;
  const reset = body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  assert.ok(reset, 'the reset defaults button exists');
  reset.click();
  assert.equal(CFG.goalMode, 'length', 'the goal mode goes back to length');
  assert.equal(S.goalHit, false, 'the reached flag clears');
  assert.equal(S.goalAlert, false, 'the goal alert clears');
  assert.equal(S.goalKillBase, 5, 'the kills goal base starts from the current session kills');
  assert.equal(S.srvFilter, '', 'the server filter clears');
  assert.equal(input.value, '', 'the filter box clears');
  assert.equal(count.textContent, '4 servers', 'the full list count is back');
  const sess = JSON.parse(app.store.get('sl.sess'));
  assert.equal(sess.ms, 60000, 'today play time is kept');
  assert.equal(sess.cap, 3600000, 'today budget cap is kept');
});

test('the play budget flushes on hide, beforeunload and pagehide', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const today = dayKeyNow();
  app.store.set('sl.sess', JSON.stringify({ d: today, ms: 60000, cap: 3600000 }));
  S.playedMs = 0;
  app.fireWindow('beforeunload', {});
  assert.equal(JSON.parse(app.store.get('sl.sess')).ms, 60000, 'a tiny sliver of play time is ignored');
  S.playedMs = 2500;
  app.fireWindow('beforeunload', {});
  assert.equal(S.playedMs, 0, 'the open play time is flushed');
  assert.equal(JSON.parse(app.store.get('sl.sess')).ms, 62500, 'beforeunload adds the play time to today');
  S.playedMs = 1500;
  app.fireWindow('pagehide', {});
  assert.equal(S.playedMs, 0);
  assert.equal(JSON.parse(app.store.get('sl.sess')).ms, 64000, 'pagehide flushes the rest');
  S.playedMs = 1200;
  app.document.hidden = true;
  app.fireDoc('visibilitychange', {});
  assert.equal(S.playedMs, 0, 'hiding the tab flushes too');
  assert.equal(JSON.parse(app.store.get('sl.sess')).ms, 65200);
  assert.equal(JSON.parse(app.store.get('sl.sess')).cap, 3600000, 'the daily cap stays the same');
});

test('daysCsv writes the saved daily totals oldest first with a clean header', () => {
  const app = boot();
  const { dbg } = app.hook;
  const csv = dbg.daysCsv({ days: {
    '2026-12-25': { runs: 3, best: 900, ms: 60000, last: 500, kills: 2 },
    '2026-12-24': { runs: 1, best: 400, ms: 12000, last: 400 },
    '2026-12-26': { runs: 2, best: 1200, ms: 90000, last: 1200, kills: 0 },
    bad: { runs: 9, best: 9, ms: 9 },
    '2026-12-23': null,
    '2026-12-22': 'junk',
  } });
  assert.equal(csv, 'date,runs,best,ms,kills,last\n2026-12-24,1,400,12000,0,400\n2026-12-25,3,900,60000,2,500\n2026-12-26,2,1200,90000,0,1200\n');
  assert.equal(dbg.daysCsv(null), 'date,runs,best,ms,kills,last\n');
  assert.equal(dbg.daysCsv({}), 'date,runs,best,ms,kills,last\n');
  assert.equal(dbg.daysCsv({ days: { '2026-12-27': { runs: 'x', best: -5, ms: '7.6', last: 'abc', kills: -2 } } }), 'date,runs,best,ms,kills,last\n2026-12-27,0,0,8,0,\n');
  assert.equal(dbg.daysCsv({ days: { '2026-12-28': { runs: 1, best: 100, ms: 1000 } } }), 'date,runs,best,ms,kills,last\n2026-12-28,1,100,1000,0,\n');
});

test('the export days button downloads the saved daily totals as CSV', () => {
  const app = boot({ 'sl.daily': JSON.stringify({ days: { '2026-12-25': { runs: 3, best: 900, ms: 60000, last: 500, kills: 2 } } }) }, { blob: true });
  const btn = button(app, 'export days');
  assert.ok(btn, 'the export days button exists');
  assert.equal(btn.className, 'sob-mini');
  assert.match(btn.title, /daily totals as CSV/);
  const sec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('insights'));
  assert.ok(sec && sec.children.includes(btn), 'export days sits in the insights header');
  btn.click();
  assert.equal(app.links.length, 1, 'one CSV download starts');
  assert.equal(app.links[0].type, 'text/csv');
  assert.equal(app.links[0].parts[0], 'date,runs,best,ms,kills,last\n2026-12-25,3,900,60000,2,500\n');
  assert.equal(savedText(app), 'exported');
});

test('the docs describe the 6.84.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.84.0.md'), 'utf8');
  assert.ok(readme.includes('6.84.0'), 'README names 6.84.0');
  assert.ok(readme.includes('break timer'), 'README mentions the break timer pause');
  assert.ok(readme.includes('export days'), 'README mentions the daily totals export');
  assert.ok(readme.includes('accent swatch'), 'README mentions the accent swatch');
  assert.ok(panel.includes('onBreak'), 'PANEL lists onBreak');
  assert.ok(panel.includes('daysCsv'), 'PANEL lists daysCsv');
  assert.ok(panel.includes('export days'), 'PANEL lists the export days button');
  assert.ok(panel.includes('game menu \u00b7 break') || panel.includes('game menu · break'), 'PANEL lists the break game pill');
  assert.ok(security.includes('daysCsv'), 'SECURITY lists daysCsv');
  assert.ok(security.includes('pagehide'), 'SECURITY mentions pagehide');
  assert.ok(security.includes('onBreak'), 'SECURITY mentions the break pause');
  assert.ok(changelog.includes('## 6.84.0'), 'CHANGELOG has the 6.84.0 entry');
  assert.ok(research.includes('6.84.0'), 'round 6.84.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
