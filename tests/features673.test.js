'use strict';

// Round 6.73: daily kills goal, live week kills, kills in run history, the
// server filter count and two small fixes. Every test is offline: a stub DOM,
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




test('the userscript carries ' + VERSION + ' and the round 6.73 hooks', () => {
  assert.equal(VERSION, '6.83.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /goalDayKills: 5,/);
  assert.match(source, /num\("goalDayKills", 1, 50\);/);
  assert.match(source, /const goalKillsBox = node\("div", "sob-goals sob-goals-kills"\);/);
  assert.match(source, /const sGoalDayKills = slider\("daily kills", 1, 50, 1, \(\) => CFG\.goalDayKills/);
  assert.match(source, /const matches = q \? all\.filter\(function \(s\) \{ return serverMatch\(s, q\); \}\) : all;/);
  assert.match(source, /S\.goalKillBase = 0;/);
  assert.match(source, /kills: Math\.max\(0, Math\.round\(Number\(S\.kills\) \|\| 0\)\) \}\);/);
  assert.match(source, /kills: Math\.max\(0, Math\.round\(Number\(r\.kills\) \|\| 0\)\),/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const kids = body(app).children;
  const goals = kids.find((el) => el.className === 'sob-goals');
  assert.ok(goals, 'the three goal rows box exists');
  assert.equal(goals.children.length, 3, 'the pinned goals box still has three rows');
  const killsBox = kids.find((el) => el.className === 'sob-goals sob-goals-kills');
  assert.ok(killsBox, 'the daily kills goal box exists');
  assert.equal(killsBox.children.length, 1, 'one kills goal row');
  const row = killsBox.children[0];
  assert.equal(row.className, 'sob-goal');
  assert.equal(row.getAttribute('data-goal'), 'kills');
  assert.equal(row.children[0].textContent, 'kills');
  assert.equal(killsBox.getAttribute('data-tab'), 'stats');
  assert.equal(killsBox.getAttribute('data-adv'), undefined, 'the kills goal shows in simple mode');
  const dayKills = kids.find((el) => el.className === 'sob-daykills');
  assert.ok(kids.indexOf(killsBox) > kids.indexOf(goals), 'the kills goal sits under the three goals');
  assert.ok(kids.indexOf(killsBox) < kids.indexOf(dayKills), 'the kills goal sits above the today kills line');
  const slider = kids.find((el) => el.className === 'sob-slider' && el.children[0].children.some((c) => c.textContent === 'daily kills'));
  assert.ok(slider, 'the daily kills slider exists');
  assert.equal(slider.getAttribute('data-tab'), 'tune');
  assert.equal(slider.getAttribute('data-adv'), '1');
  assert.equal(slider.title, 'Kills today that fill the daily kills goal bar');
  const cfgTab = kids.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the new slider adds no config body child');
});

test('the daily kills goal counts live day kills and follows the slider', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, S, dbg } = app.hook;
  const kids = body(app).children;
  const goals = kids.find((el) => el.className === 'sob-goals');
  const killsBox = kids.find((el) => el.className === 'sob-goals sob-goals-kills');
  const row = killsBox.children[0];
  const todayKey = dbg.dayStamp(Date.now());
  S.daily = { days: { [todayKey]: { runs: 2, best: 900, ms: 60000, last: 500, kills: 2 } } };
  S.runOpen = true;
  S.runStartAt = app.now() - 30000;
  S.kills = 3;
  app.paint();
  assert.equal(row.children[2].textContent, '5 / 5');
  assert.equal(row.className, 'sob-goal done');
  assert.equal(row.children[1].children[0].style.width, '100%');
  assert.equal(killsBox.getAttribute('data-kills'), '5');
  assert.equal(killsBox.getAttribute('data-goal-kills'), '5');
  assert.equal(goals.getAttribute('data-kills'), '5');
  assert.equal(goals.getAttribute('data-goal-kills'), '5');
  S.kills = 1;
  app.paint();
  assert.equal(row.children[2].textContent, '3 / 5');
  assert.equal(row.className, 'sob-goal');
  assert.equal(row.children[1].children[0].style.width, '60%');
  assert.equal(killsBox.getAttribute('data-kills'), '3');
  const slider = kids.find((el) => el.className === 'sob-slider' && el.children[0].children.some((c) => c.textContent === 'daily kills'));
  slider._input.value = '12';
  for (const fn of slider._input.listeners.input || []) fn();
  assert.equal(CFG.goalDayKills, 12);
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalDayKills, 12);
  assert.equal(JSON.parse(app.store.get('sl.ui')).preset, 'custom');
  assert.equal(slider._val.textContent, '12');
  app.paint();
  assert.equal(row.children[2].textContent, '3 / 12');
  assert.equal(row.children[1].children[0].style.width, '25%');
  const clampHigh = boot({ 'sl.ui': JSON.stringify({ goalDayKills: 999 }) });
  assert.equal(clampHigh.hook.CFG.goalDayKills, 50);
  const clampLow = boot({ 'sl.ui': JSON.stringify({ goalDayKills: 0 }) });
  assert.equal(clampLow.hook.CFG.goalDayKills, 1);
  const junk = boot({ 'sl.ui': JSON.stringify({ goalDayKills: 'x' }) });
  assert.equal(junk.hook.CFG.goalDayKills, 5);
  assert.equal(dbg.importCfg(JSON.stringify({ goalDayKills: 9 })), true);
  assert.equal(CFG.goalDayKills, 9);
  const reset = kids.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.goalDayKills, 5);
  assert.equal(slider._val.textContent, '5');
  S.runOpen = false;
  S.kills = 0;
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
  app.paint();
  assert.equal(row.children[2].textContent, '0 / 5');
  assert.equal(row.className, 'sob-goal');
  assert.equal(row.children[1].children[0].style.width, '0%');
});

test('week kills and the last 14 days count the open run kills right away', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const kids = body(app).children;
  const weekKills = kids.find((el) => el.className === 'sob-focus sob-week-kills');
  const weekBox = kids.find((el) => el.className === 'sob-week');
  const strip = kids.find((el) => el.className === 'sob-lastbars');
  const todayKey = dbg.dayStamp(Date.now());
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500, kills: 2 } } };
  app.store.set('sl.daily', JSON.stringify(S.daily));
  S.runOpen = true;
  S.runStartAt = app.now() - 30000;
  S.kills = 2;
  app.paint();
  assert.equal(weekKills.textContent, 'week kills 4 ' + DOT + ' 2.7/min');
  assert.equal(weekKills.getAttribute('data-kills'), '4');
  assert.equal(weekBox.getAttribute('data-kills'), '4');
  let todayCell = strip.children[strip.children.length - 1];
  assert.equal(todayCell.getAttribute('data-key'), todayKey);
  assert.equal(todayCell.getAttribute('data-kills'), '4');
  assert.match(todayCell.title, /4 kills$/);
  assert.equal(dbg.finishRun(app.now(), 'enemy'), true);
  assert.equal(S.runOpen, false);
  assert.equal(JSON.parse(app.store.get('sl.daily')).days[todayKey].kills, 4, 'the run kills are saved once');
  app.paint();
  assert.equal(weekKills.textContent, 'week kills 4 ' + DOT + ' 2.7/min', 'the saved kills are not counted twice');
  assert.equal(weekKills.getAttribute('data-kills'), '4');
  todayCell = strip.children[strip.children.length - 1];
  assert.equal(todayCell.getAttribute('data-kills'), '4');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
  app.paint();
  assert.equal(weekKills.textContent, 'week kills 0');
  assert.equal(weekKills.getAttribute('data-kills'), '0');
  todayCell = strip.children[strip.children.length - 1];
  assert.equal(todayCell.getAttribute('data-kills'), '0');
  assert.equal(/kills/.test(todayCell.title), false, 'a day without kills adds no kills text');
});

test('saved runs keep kills and the history, bars and last pill show them', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const kids = body(app).children;
  const hist = kids.find((el) => el.className === 'sob-hist');
  const bars = kids.find((el) => el.className === 'sob-runbars');
  const diag = kids.find((el) => el.className === 'sob-diag');
  S.runOpen = true;
  S.runStartAt = 1000;
  S.peak = 1200;
  S.kills = 2;
  assert.equal(dbg.finishRun(5000, 'enemy'), true);
  assert.equal(S.runsLog[0].kills, 2, 'the saved run keeps its kills');
  const stored = JSON.parse(app.store.get('sl.runs'));
  assert.equal(stored[0].kills, 2);
  app.paint();
  assert.equal(hist.children.length, 1);
  assert.match(hist.children[0].children[2].textContent, /0:04 \u00b7 \d{2}:\d{2} \u00b7 2 kills$/);
  const bar = bars.children[0];
  assert.equal(bar.getAttribute('data-kills'), '2');
  assert.match(bar.title, /2 kills$/);
  const pill = diag.children.find((el) => /^last /.test(el.textContent));
  assert.equal(pill.textContent, 'last 1,200 ' + DOT + ' 0:04 ' + DOT + ' enemy ' + DOT + ' 2 kills');
  const recBars = kids.find((el) => el.className === 'sob-runbars sob-recbars');
  assert.match(recBars.children[0].title, /1,200 .*2 kills/);
  const csv = dbg.runsCsv(S.runsLog);
  assert.match(csv, /^cause,at,len,peak,ms\nenemy,[^,]+,[^,]+,[^,]+,[^,]+\n$/, 'the CSV keeps its five columns');
  assert.equal(csv.trim().split('\n')[1].split(',').length, 5);
  const old = boot({ 'sl.runs': JSON.stringify([{ len: 900, peak: 900, ms: 60000, cause: 'wall', at: 111 }]) });
  assert.equal(old.hook.S.runsLog[0].kills, 0, 'old runs read as zero kills');
  const oldBody = body(old);
  old.paint();
  const oldHist = oldBody.children.find((el) => el.className === 'sob-hist');
  assert.equal(/kills/.test(oldHist.children[0].children[2].textContent), false, 'a run without kills adds no kills text');
  const oldBars = oldBody.children.find((el) => el.className === 'sob-runbars');
  assert.equal(oldBars.children[0].getAttribute('data-kills'), '0');
  assert.equal(/kills/.test(oldBars.children[0].title), false);
  const oldPill = oldBody.children.find((el) => el.className === 'sob-diag').children.find((el) => /^last /.test(el.textContent));
  assert.equal(oldPill.textContent, 'last 900 ' + DOT + ' 1:00 ' + DOT + ' wall');
});

test('the HUD length delta clears when a new run starts', () => {
  const app = boot();
  const { S } = app.hook;
  const big = app.hud.children.find((el) => el.className === 'sob-big');
  const delta = big.children.find((el) => el.className === 'sob-delta');
  assert.ok(delta, 'the HUD delta node exists');
  S.size = 1500;
  S.hist = [1000, 1100, 1200, 1300];
  app.paint();
  assert.equal(delta.textContent, '+500');
  assert.equal(delta.className, 'sob-delta');
  S.size = 200;
  S.hist = [];
  app.paint();
  assert.equal(delta.textContent, '', 'a new run with a short history clears the old delta');
  assert.equal(delta.className, 'sob-delta');
  S.size = 900;
  S.hist = [1000, 950, 950, 950];
  app.paint();
  assert.equal(delta.textContent, '-100');
  assert.equal(delta.className, 'sob-delta neg');
  S.hist = [1000, 990, 980];
  app.paint();
  assert.equal(delta.textContent, '', 'fewer than four samples clear the delta too');
});

test('reset runs re-bases the kills session goal', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.goalMode = 'kills';
  CFG.goalKills = 3;
  S.killSession = 5;
  dbg.resetGoalState();
  assert.equal(S.goalKillBase, 5);
  const sec = body(app).children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset runs/.test(c.textContent)));
  const reset = sec.children.find((c) => c.className === 'sob-mini');
  reset.click();
  assert.equal(S.killSession, 0);
  assert.equal(S.goalKillBase, 0, 'the kills goal base resets with the session kills');
  S.killSession = 3;
  assert.equal(dbg.goalCurrent(Date.now()), 3, 'the kills goal can be reached again');
  app.paint();
  const box = body(app).children.find((el) => String(el.className).split(' ').includes('sob-sgoal'));
  assert.equal(box.getAttribute('data-reached'), 'true');
  assert.equal(S.goalHit, true);
});

test('the server filter count shows every match while the box lists twelve', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = app.window;
  w.sos = [];
  for (let i = 0; i < 20; i += 1) {
    w.sos.push({ ip: '10.0.0.' + (i + 1), po: 443, ptm: 20 + i, ac: 50 - i, sid: i + 1, active: true });
  }
  for (let i = 0; i < 5; i += 1) {
    w.sos.push({ ip: '10.1.0.' + (i + 1), po: 444, ptm: 100 + i, ac: 10, sid: 100 + i, active: true });
  }
  dbg.refreshServerList(true);
  const box = body(app).children.find((el) => el.className === 'sob-srv-box');
  const row = body(app).children.find((el) => String(el.className).includes('sob-srv-filter-row'));
  const input = row.children.find((el) => el.className === 'sob-srv-filter');
  const count = row.children.find((el) => el.className === 'sob-srv-count');
  assert.equal(count.textContent, '25 servers');
  assert.equal(count.title, '');
  const type = (v) => {
    input.value = v;
    for (const fn of input.listeners.input || []) fn();
  };
  type('443');
  assert.equal(box.children.length, 12, 'the box lists at most twelve rows');
  assert.equal(count.textContent, '20 of 25 servers', 'the count names every match');
  assert.equal(count.title, 'Showing the top 12 of 20 matches');
  type('444');
  assert.equal(box.children.length, 5);
  assert.equal(count.textContent, '5 of 25 servers');
  assert.equal(count.title, '', 'no title when every match is listed');
  type('443');
  w.sos.push({ ip: '10.0.0.99', po: 443, ptm: 30, ac: 80, sid: 99, active: true });
  app.advance(3000);
  app.paint();
  assert.equal(count.textContent, '21 of 26 servers', 'a new matching server updates the count');
  assert.equal(count.title, 'Showing the top 12 of 21 matches');
  type('zzz');
  assert.equal(box.children.length, 1);
  assert.equal(box.children[0].textContent, 'no server matches');
  assert.equal(count.textContent, '0 of 26 servers');
  assert.equal(count.title, '');
  w.sos = [];
  dbg.refreshServerList(true);
  assert.equal(count.textContent, '');
  assert.equal(count.title, '');
});

test('the docs describe the 6.83.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.83.0.md'), 'utf8');
  assert.ok(readme.includes('6.83.0'), 'README names 6.83.0');
  assert.ok(readme.includes('daily kills goal'), 'README mentions the daily kills goal');
  assert.ok(readme.includes('kills in run history'), 'README mentions kills in run history');
  assert.ok(readme.includes('week kills'), 'README mentions week kills');
  assert.ok(panel.includes('goalDayKills'), 'PANEL lists goalDayKills');
  assert.ok(panel.includes('sob-goals-kills'), 'PANEL lists the daily kills goal box');
  assert.ok(panel.includes('daily kills'), 'PANEL lists the daily kills slider');
  assert.ok(panel.includes('goalKillBase'), 'PANEL lists the reset runs kills base fix');
  assert.ok(security.includes('goalDayKills'), 'SECURITY lists goalDayKills');
  assert.ok(security.includes('per-run'), 'SECURITY lists the per-run kills');
  assert.ok(changelog.includes('## 6.83.0'), 'CHANGELOG has the 6.83.0 entry');
  assert.ok(research.includes('6.83.0'), 'round 6.83.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
