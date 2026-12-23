'use strict';

// Round 6.70: stop at champion, daily kills, minimap death marks and the game
// view filter. Every test is offline: a stub DOM, mocked localStorage and fake
// page hooks.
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


test('the userscript carries ' + VERSION + ' and the round 6.70 hooks', () => {
  assert.equal(VERSION, '6.70.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /stopChampion: false,/);
  assert.match(source, /filter: "none",/);
  assert.match(source, /const FILTERS = \{/);
  assert.match(source, /function normFilter\(v\) \{/);
  assert.match(source, /function filterCss\(v\) \{/);
  assert.match(source, /function filterLabel\(v\) \{/);
  assert.match(source, /function applyFilter\(\) \{/);
  assert.match(source, /function haltForChampion\(\) \{/);
  assert.match(source, /const rStopChamp = checkRow\("stop at champion", \(\) => CFG\.stopChampion === true, \(v\) => \(CFG\.stopChampion = v\)\);/);
  assert.match(source, /const filterNow = node\("div", "sob-skin-now", "filter none"\);/);
  assert.match(source, /const dayKills = node\("div", "sob-daykills", "today kills 0"\);/);
  assert.match(source, /const zones = S\.deadZones \|\| \[\];/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG } = app.hook;
  assert.equal(CFG.stopChampion, false, 'stop at champion starts off');
  assert.equal(CFG.filter, 'none', 'the game filter starts at none');
  const kids = body(app).children;
  const stop = kids.find((el) => el && el._box && el.children.some((c) => c.textContent === 'stop at champion'));
  assert.ok(stop, 'the stop at champion row exists');
  assert.equal(stop.getAttribute('data-tab'), 'play');
  assert.equal(stop.getAttribute('data-adv'), undefined, 'the row stays visible in simple mode');
  assert.equal(stop._box.checked, false);
  assert.match(stop.title, /Stop the autopilot when you are the new champion/);
  const filterNow = kids.find((el) => el.className === 'sob-skin-now' && /^filter /.test(el.textContent));
  assert.ok(filterNow, 'the filter line exists');
  assert.equal(filterNow.textContent, 'filter none');
  assert.equal(filterNow.getAttribute('data-tab'), 'play');
  assert.equal(filterNow.getAttribute('data-adv'), '1');
  const filterBtns = kids.find((el) => el.className === 'sob-srv-row' && el.children.length === 4 && el.children[0].textContent === 'none');
  assert.ok(filterBtns, 'the filter buttons exist');
  assert.deepEqual(filterBtns.children.map((b) => b.textContent), ['none', 'bright', 'night', 'warm']);
  assert.equal(filterBtns.getAttribute('data-tab'), 'play');
  assert.equal(filterBtns.getAttribute('data-adv'), '1');
  assert.equal(filterBtns.children[0].className, 'sob-mini on');
  assert.equal(filterBtns.children[0].getAttribute('aria-pressed'), 'true');
  const dayKills = kids.find((el) => el.className === 'sob-daykills');
  assert.ok(dayKills, 'the today kills line exists');
  assert.equal(dayKills.textContent, 'today kills 0');
  assert.equal(dayKills.getAttribute('data-tab'), 'stats');
  assert.equal(dayKills.getAttribute('data-adv'), undefined, 'the today kills line stays visible in simple mode');
  const cfgTab = kids.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the new rows add no config body child');
});

test('stop at champion halts the autopilot and never presses save message', () => {
  const victory = makeElement('input');
  const app = boot({}, { elements: { victory: victory } });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const clicks = [];
  CFG.enabled = true;
  CFG.autoChampion = true;
  CFG.stopChampion = true;
  CFG.championMsg = 'gg wp';
  CFG.autoShotChampion = false;
  S.halted = false;
  S.champSeen = false;
  S.champAt = 0;
  S.champShot = false;
  w.want_victory_message = true;
  w.victory_score = 900;
  w.save_btn = { elem: { click() { clicks.push(victory.value); } }, disabled: false };
  victory.value = 'old';
  const logLen = S.log.length;
  dbg.championTick(10000);
  assert.equal(S.halted, true, 'the autopilot stops');
  assert.equal(S.state, 'CHAMP');
  assert.equal(S.kind, 'off');
  assert.equal(S.joinAt, 0);
  assert.equal(S.restartAt, 0);
  assert.equal(S.backoffMs, 0);
  assert.equal(S.champSeen, true, 'the win is still counted');
  assert.equal(S.champ.wins, 1);
  assert.equal(victory.value, 'gg wp', 'the saved message still fills the box');
  assert.ok(S.log.slice(logLen).some((e) => /champion: stop at champion, autopilot stopped/.test(String(e && e.msg))), 'the log says why it stopped');
  dbg.championTick(S.champAt + 5000);
  dbg.championTick(S.champAt + 9000);
  assert.equal(clicks.length, 0, 'save message is never pressed');
  assert.equal(dbg.loopState({ halted: true, code: 'CHAMP', loops: 2, full: true }, 0).text, 'fullauto: stopped: champion ' + DOT + ' loop 2');
  assert.equal(dbg.loopState({ halted: true, code: 'CHAMP', loops: 2, full: false }, 0).text, 'loop 2 ' + DOT + ' stopped: champion');
  CFG.tabTitle = true;
  assert.equal(dbg.tabTitleText(), 'champion', 'the tab title says champion');
  CFG.tabTitle = false;
  const off = boot({}, { elements: { victory: makeElement('input') } });
  off.hook.CFG.enabled = false;
  off.hook.CFG.stopChampion = true;
  off.hook.CFG.autoChampion = true;
  off.hook.CFG.autoShotChampion = false;
  off.hook.S.halted = false;
  off.hook.S.champSeen = false;
  off.hook.S.champAt = 0;
  off.window.want_victory_message = true;
  off.window.victory_score = 500;
  off.hook.dbg.championTick(10000);
  assert.equal(off.hook.S.halted, false, 'a stopped bot is not halted again');
  assert.equal(off.hook.S.champSeen, true);
  const st = off.hook.S;
  st.joinAt = 123;
  st.restartAt = 456;
  st.backoffMs = 789;
  off.hook.dbg.haltForChampion();
  assert.equal(st.halted, true);
  assert.equal(st.state, 'CHAMP');
  assert.equal(st.kind, 'off');
  assert.equal(st.joinAt, 0);
  assert.equal(st.restartAt, 0);
  assert.equal(st.backoffMs, 0);
});

test('the stop at champion row saves the choice and syncs', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const row = body(app).children.find((el) => el && el._box && el.children.some((c) => c.textContent === 'stop at champion'));
  row._box.checked = true;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.stopChampion, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).stopChampion, true, 'the choice is saved');
  assert.equal(savedText(app), 'saved');
  CFG.stopChampion = false;
  dbg.syncPanel();
  assert.equal(row._box.checked, false, 'syncPanel follows the row');
  CFG.stopChampion = true;
  dbg.syncPanel();
  assert.equal(row._box.checked, true);
  assert.ok(dbg.exportCfg().includes('"stopChampion": true'), 'export carries the choice');
  assert.equal(dbg.importCfg(JSON.stringify({ stopChampion: true, filter: 'night' })), true);
  assert.equal(CFG.stopChampion, true);
  assert.equal(CFG.filter, 'night');
  assert.equal(dbg.importCfg(JSON.stringify({ stopChampion: 'yes', filter: 'zzz' })), true);
  assert.equal(CFG.stopChampion, false, 'only true turns stop at champion on');
  assert.equal(CFG.filter, 'none', 'a bad filter falls back to none');
  const reload = boot({ 'sl.ui': JSON.stringify({ stopChampion: true, filter: 'warm' }) });
  assert.equal(reload.hook.CFG.stopChampion, true, 'the choice survives a reload');
  assert.equal(reload.hook.CFG.filter, 'warm');
});

test('daily kills add up per day and stay out of old days', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const t = Date.UTC(2026, 11, 20, 12, 0, 0);
  const key = dbg.dayStamp(t);
  S.kills = 0;
  dbg.recordDaily(1234, 110000, 'enemy', t);
  let stored = JSON.parse(app.store.get('sl.daily'));
  assert.deepEqual(stored.days[key], { runs: 1, best: 1234, ms: 110000, last: 1234 }, 'a run with no kills keeps the old day shape');
  S.kills = 3;
  dbg.recordDaily(500, 50000, 'wall', t);
  stored = JSON.parse(app.store.get('sl.daily'));
  assert.deepEqual(stored.days[key], { runs: 2, best: 1234, ms: 160000, last: 500, kills: 3 });
  S.kills = 2;
  dbg.recordDaily(700, 40000, 'enemy', t);
  stored = JSON.parse(app.store.get('sl.daily'));
  assert.equal(stored.days[key].kills, 5, 'kills add up across runs');
  const daily = dbg.readDaily();
  assert.equal(daily.days[key].kills, 5, 'readDaily keeps kills');
  const legacy = boot({ 'sl.daily': JSON.stringify({ days: { '2026-12-19': { runs: 2, best: 800, ms: 1000 } } }) });
  const old = legacy.hook.dbg.readDaily();
  assert.equal('kills' in old.days['2026-12-19'], false, 'readDaily does not invent kills for old days');
  const bad = boot({ 'sl.daily': JSON.stringify({ days: { '2026-12-19': { runs: 1, best: 100, ms: 1000, kills: 'abc' }, '2026-12-18': { runs: 1, best: 100, ms: 1000, kills: -4 } } }) });
  const badDaily = bad.hook.dbg.readDaily();
  assert.equal('kills' in badDaily.days['2026-12-19'], false, 'junk kills are dropped');
  assert.equal(badDaily.days['2026-12-18'].kills, 0, 'negative kills clamp to zero');
  S.kills = 4;
  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 900;
  dbg.finishRun(61000, 'enemy');
  const after = JSON.parse(app.store.get('sl.daily')).days[dbg.dayStamp(Date.now())];
  assert.equal(after.kills, 4, 'finishRun adds the run kills to today');
});

test('paintDaily shows today kills and kills per minute', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const todayKey = dbg.dayStamp(Date.now());
  const dayKills = body(app).children.find((el) => el.className === 'sob-daykills');
  S.runOpen = false;
  S.daily = { days: { [todayKey]: { runs: 2, best: 900, ms: 60000, last: 500, kills: 5 } } };
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 5 ' + DOT + ' 5.0/min');
  assert.equal(dayKills.getAttribute('data-kills'), '5');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 0', 'old days without kills read as zero');
  assert.equal(dayKills.getAttribute('data-kills'), '0');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 0, last: 500, kills: 3 } } };
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 3', 'no time yet means no rate');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 120000, last: 500, kills: 2 } } };
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 2 ' + DOT + ' 1.0/min');
});

test('the minimap draws dim crosses for recent death zones', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const mm = app.hud.children.find((el) => el.className.includes('sob-minimap'));
  assert.ok(mm, 'the minimap canvas is in the HUD');
  S.x = 100;
  S.y = 200;
  S.heads = [];
  S.radarFoods = [];
  S.deadZones = [];
  S.deathSpot = null;
  const count = (kind) => (mm._calls || []).filter((c) => c[0] === kind).length;
  mm._calls = [];
  app.paint();
  const baseMoves = count('move');
  const baseLines = count('line');
  assert.equal(baseMoves, 1, 'only the self arrow moves');
  assert.equal(baseLines, 2);
  S.deadZones = [
    { x: 800, y: 200, until: Date.now() + 60000 },
    { x: 200, y: 200, until: Date.now() - 1000 },
    { x: NaN, y: 5, until: Date.now() + 60000 },
    { x: 300, y: 300 },
  ];
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves + 4, 'two live zones draw two crosses');
  assert.equal(count('line'), baseLines + 4);
  const view = dbg.minimapView(dbg.wallR(), 140);
  const zp = dbg.minimapPoint(800, 200, 100, 200, view);
  const firstMove = mm._calls.find((c) => c[0] === 'move');
  assert.ok(Math.abs(firstMove[1] - (zp.x - 2.5)) < 1e-9, 'the cross sits on the zone');
  assert.ok(Math.abs(firstMove[2] - (zp.y - 2.5)) < 1e-9);
  S.deathSpot = { x: 500, y: 500 };
  mm._calls = [];
  app.paint();
  assert.equal(count('move'), baseMoves + 6, 'the last death spot adds its own cross');
  assert.equal(count('line'), baseLines + 6);
});

test('the game view filter sets the canvas filter and sanitizes', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  assert.equal(dbg.normFilter('bright'), 'bright');
  assert.equal(dbg.normFilter(' BRIGHT '), 'bright');
  assert.equal(dbg.normFilter('night'), 'night');
  assert.equal(dbg.normFilter('warm'), 'warm');
  assert.equal(dbg.normFilter('none'), 'none');
  assert.equal(dbg.normFilter('zzz'), 'none');
  assert.equal(dbg.normFilter(null), 'none');
  assert.equal(dbg.normFilter(undefined), 'none');
  assert.equal(dbg.normFilter(5), 'none');
  assert.equal(dbg.filterCss('none'), '');
  assert.equal(dbg.filterCss('bright'), 'brightness(1.15)');
  assert.equal(dbg.filterCss('night'), 'brightness(0.85) contrast(1.1)');
  assert.equal(dbg.filterCss('warm'), 'sepia(0.25) saturate(1.15)');
  assert.equal(dbg.filterCss('zzz'), '');
  assert.equal(dbg.filterLabel('warm'), 'filter warm');
  assert.equal(dbg.filterLabel('zzz'), 'filter none');
  assert.equal(dbg.applyFilter(), '', 'no canvas means no filter and no error');
  const mc = { style: {} };
  app.window.mc = mc;
  CFG.filter = 'night';
  assert.equal(dbg.applyFilter(), 'brightness(0.85) contrast(1.1)');
  assert.equal(mc.style.filter, 'brightness(0.85) contrast(1.1)');
  CFG.filter = 'none';
  dbg.applyFilter();
  assert.equal(mc.style.filter, '', 'none clears the filter');
  CFG.filter = 'bright';
  app.paint();
  assert.equal(mc.style.filter, 'brightness(1.15)', 'paint applies the filter');
  const night = boot({ 'sl.ui': JSON.stringify({ filter: 'night' }) });
  assert.equal(night.hook.CFG.filter, 'night', 'a saved filter loads');
  const junk = boot({ 'sl.ui': JSON.stringify({ filter: 'zzz' }) });
  assert.equal(junk.hook.CFG.filter, 'none', 'junk falls back to none');
  const upper = boot({ 'sl.ui': JSON.stringify({ filter: 'WARM' }) });
  assert.equal(upper.hook.CFG.filter, 'warm');
});

test('the filter buttons pick a filter and save it', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const mc = { style: {} };
  app.window.mc = mc;
  const kids = body(app).children;
  const filterNow = kids.find((el) => el.className === 'sob-skin-now' && /^filter /.test(el.textContent));
  const filterBtns = kids.find((el) => el.className === 'sob-srv-row' && el.children.length === 4 && el.children[0].textContent === 'none');
  assert.equal(filterNow.title, 'Game view filter: none, bright, night or warm');
  assert.equal(filterBtns.children[1].title, 'Game view filter: bright');
  filterBtns.children[3].click();
  assert.equal(CFG.filter, 'warm');
  assert.equal(JSON.parse(app.store.get('sl.ui')).filter, 'warm', 'the choice is saved');
  assert.equal(filterNow.textContent, 'filter warm');
  assert.equal(filterBtns.children[3].className, 'sob-mini on');
  assert.equal(filterBtns.children[3].getAttribute('aria-pressed'), 'true');
  assert.equal(filterBtns.children[0].className, 'sob-mini');
  assert.equal(filterBtns.children[0].getAttribute('aria-pressed'), 'false');
  assert.equal(mc.style.filter, 'sepia(0.25) saturate(1.15)', 'the game canvas gets the filter');
  assert.equal(savedText(app), 'filter warm');
  filterBtns.children[2].click();
  assert.equal(CFG.filter, 'night');
  assert.equal(filterNow.textContent, 'filter night');
  assert.equal(mc.style.filter, 'brightness(0.85) contrast(1.1)');
  assert.equal(filterBtns.children[3].className, 'sob-mini');
  filterBtns.children[0].click();
  assert.equal(CFG.filter, 'none');
  assert.equal(filterNow.textContent, 'filter none');
  assert.equal(mc.style.filter, '');
  assert.equal(savedText(app), 'filter none');
  CFG.filter = 'bright';
  dbg.syncPanel();
  assert.equal(filterNow.textContent, 'filter bright');
  assert.equal(filterBtns.children[1].className, 'sob-mini on');
  assert.equal(filterBtns.children[1].getAttribute('aria-pressed'), 'true');
});

test('the docs describe the 6.70.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.70.0.md'), 'utf8');
  assert.ok(readme.includes('6.70.0'), 'README names 6.70.0');
  assert.ok(readme.includes('stop at champion'), 'README mentions stop at champion');
  assert.ok(readme.includes('today kills'), 'README mentions daily kills');
  assert.ok(readme.includes('death marks'), 'README mentions minimap death marks');
  assert.ok(readme.includes('game view filter'), 'README mentions the game view filter');
  assert.ok(panel.includes('stop at champion') && panel.includes('stopChampion'), 'PANEL lists stop at champion');
  assert.ok(panel.includes('sob-daykills') && panel.includes('today kills'), 'PANEL lists the today kills line');
  assert.ok(panel.includes('sob-skin-now') && panel.includes('filter none'), 'PANEL lists the filter line');
  assert.ok(panel.includes('death zones'), 'PANEL lists the minimap death zones');
  assert.ok(panel.includes('`filter`'), 'PANEL lists the filter setting');
  assert.ok(security.includes('stop at champion'), 'SECURITY lists stop at champion');
  assert.ok(security.includes('game view filter'), 'SECURITY lists the game filter');
  assert.ok(security.includes('today kills'), 'SECURITY lists daily kills');
  assert.ok(changelog.includes('## 6.70.0'), 'CHANGELOG has the 6.70.0 entry');
  assert.ok(research.includes('6.70.0'), 'round 6.70.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
