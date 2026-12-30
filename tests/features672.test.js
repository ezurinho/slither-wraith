'use strict';

// Round 6.71: the death zones row turns the recent death crosses on the minimap
// on or off. Every test is offline: a stub DOM, mocked localStorage and fake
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



test('the userscript carries ' + VERSION + ' and the round 6.72 hooks', () => {
  assert.equal(VERSION, '6.77.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /champContinue: false,/);
  assert.match(source, /S\.champContinue = !!championInfo\(window\);/);
  assert.match(source, /if \(CFG\.stopChampion === true && S\.champContinue !== true\) \{/);
  assert.match(source, /const weekKills = node\("div", "sob-focus sob-week-kills", "week kills 0"\);/);
  assert.match(source, /weekSec, weekBox, weekLine, weekKills, weekDeltaChip/);
  assert.match(source, /const dayKillsN = Math\.max\(0, Math\.round\(Number\(rec\.kills\) \|\| 0\)\) \+ \(S\.runOpen \? Math\.max\(0, Math\.round\(Number\(S\.kills\) \|\| 0\)\) : 0\);/);
  assert.match(source, /const hadForcing = Object\.prototype\.hasOwnProperty\.call\(w, "forcing"\);/);
  assert.match(source, /w\.forcing = false;/);
  assert.match(source, /if \(hadForcing\) w\.forcing = wasForcing;/);
  assert.match(source, /function bestServer\(win\) \{\n    const list = serverList\(win, 1000\);/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const kids = body(app).children;
  const wk = kids.find((el) => el.className === 'sob-focus sob-week-kills');
  assert.ok(wk, 'the week kills line exists');
  assert.equal(wk.textContent, 'week kills 0');
  assert.equal(wk.getAttribute('data-tab'), 'stats');
  assert.equal(wk.getAttribute('data-adv'), undefined, 'the week kills line stays visible in simple mode');
  const weekLine = kids.find((el) => el.className === 'sob-focus sob-week-line');
  assert.ok(kids.indexOf(wk) > kids.indexOf(weekLine), 'the week kills line sits under the week line');
  const cfgTab = kids.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the new line adds no config body child');
});

test('start after a stop at champion halt continues past the champion screen', () => {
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
  S.champContinue = false;
  S.champAt = 0;
  S.champShot = false;
  w.want_victory_message = true;
  w.victory_score = 900;
  w.save_btn = { elem: { click() { clicks.push(victory.value); } }, disabled: false };
  victory.value = 'old';
  dbg.championTick(10000);
  assert.equal(S.halted, true, 'the first champion screen still stops the bot');
  assert.equal(S.state, 'CHAMP');
  assert.equal(S.champContinue, false);
  assert.equal(clicks.length, 0, 'save message is not pressed while stopped');
  dbg.toggleBot();
  assert.equal(S.halted, false, 'start clears the halt');
  assert.equal(CFG.enabled, true);
  assert.equal(S.champContinue, true, 'start on the champion screen arms continue');
  dbg.championTick(11000);
  assert.equal(S.halted, false, 'the bot does not halt again on the same screen');
  assert.equal(clicks.length, 0, 'save message waits for the short delay');
  dbg.championTick(S.champAt + 5000);
  assert.equal(clicks.length, 1, 'save message is pressed once');
  assert.equal(clicks[0], 'gg wp');
  w.want_victory_message = false;
  dbg.championTick(S.champAt + 9000);
  assert.equal(S.champSeen, false);
  assert.equal(S.champContinue, false, 'leaving the champion screen clears continue');
  w.want_victory_message = true;
  w.victory_score = 1200;
  dbg.championTick(S.champAt + 12000);
  assert.equal(S.halted, true, 'a new champion screen stops again');
  assert.equal(S.champContinue, false);
  w.want_victory_message = false;
  dbg.championTick(S.champAt + 15000);
  dbg.toggleBot();
  assert.equal(S.champContinue, false, 'start on the menu keeps continue off');
});

test('today kills include the open run and never double count', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const todayKey = dbg.dayStamp(Date.now());
  const dayKills = body(app).children.find((el) => el.className === 'sob-daykills');
  const seed = { days: { [todayKey]: { runs: 2, best: 900, ms: 60000, last: 500, kills: 5 } } };
  app.store.set('sl.daily', JSON.stringify(seed));
  S.daily = seed;
  S.runOpen = true;
  S.runStartAt = app.now();
  S.peak = 900;
  S.kills = 3;
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 8 ' + DOT + ' 8.0/min');
  assert.equal(dayKills.getAttribute('data-kills'), '8');
  const bars = body(app).children.find((el) => el.className === 'sob-bars');
  const todayBar = bars.children[bars.children.length - 1];
  assert.match(todayBar.title, /8 kills$/, 'the today bar title shows the live kills');
  dbg.finishRun(70000, 'enemy');
  assert.equal(S.runOpen, false);
  assert.equal(JSON.parse(app.store.get('sl.daily')).days[todayKey].kills, 8, 'the run kills are saved once');
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 8 ' + DOT + ' 4.0/min', 'the saved kills are not counted twice');
  assert.equal(dayKills.getAttribute('data-kills'), '8');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
  S.runOpen = false;
  S.kills = 0;
  app.paint();
  assert.equal(dayKills.textContent, 'today kills 0');
  assert.equal(/kills/.test(todayBar.title), false, 'a day without kills adds no kills text');
});

test('weekly recap counts kills and paints the week kills line', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const daily = {
    days: {
      '2026-12-17': { runs: 3, best: 800, ms: 120000, kills: 4 },
      '2026-12-16': { runs: 2, best: 400, ms: 60000, kills: 2 },
      '2026-12-15': { runs: 0, best: 0, ms: 0 },
      '2026-12-14': { runs: 1, best: 1500, ms: 30000, kills: 1 },
      '2026-12-13': { runs: 1, best: 300, ms: 15000 },
      '2026-12-12': { runs: 1, best: 200, ms: 10000 },
      '2026-12-11': { runs: 1, best: 100, ms: 5000 },
      '2026-12-05': { runs: 9, best: 9999, ms: 1, kills: 99 },
    },
  };
  const r = dbg.weekRecap(daily, '2026-12-17');
  assert.equal(r.kills, 7, 'kills add up only inside the seven day window');
  assert.equal(dbg.weekRecapLine(r), 'week 6/7 days \u00b7 9 runs \u00b7 avg 2/day \u00b7 best 1,500 (12-14) \u00b7 streak 2 (best 4)', 'the one-line recap stays the same');
  const junk = dbg.weekRecap({ days: { '2026-12-17': { runs: 1, best: 10, ms: 1000, kills: 'x' }, '2026-12-16': { runs: 1, best: 10, ms: 1000, kills: -4 } } }, '2026-12-17');
  assert.equal(junk.kills, 0, 'junk and negative kills read as zero');
  const todayKey = dbg.dayStamp(Date.now());
  const wk = body(app).children.find((el) => el.className === 'sob-focus sob-week-kills');
  const box = body(app).children.find((el) => el.className === 'sob-week');
  S.daily = { days: { [todayKey]: { runs: 2, best: 900, ms: 120000, last: 500, kills: 4 } } };
  app.paint();
  assert.equal(wk.textContent, 'week kills 4 ' + DOT + ' 2.0/min');
  assert.equal(wk.getAttribute('data-kills'), '4');
  assert.equal(box.getAttribute('data-kills'), '4');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 0, last: 500, kills: 3 } } };
  app.paint();
  assert.equal(wk.textContent, 'week kills 3', 'no time yet means no rate');
  S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
  app.paint();
  assert.equal(wk.textContent, 'week kills 0');
  assert.equal(wk.getAttribute('data-kills'), '0');
  assert.equal(box.getAttribute('data-kills'), '0');
});

test('last days and day bars show kills in their titles', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const todayKey = dbg.dayStamp(Date.now());
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yKey = dbg.dayStamp(d.getTime());
  const rows = dbg.lastDays({ days: { [todayKey]: { runs: 2, best: 900, last: 500, kills: 3 }, [yKey]: { runs: 1, best: 400, last: 400 } } }, todayKey, 14);
  assert.equal(rows.find((r) => r.key === todayKey).kills, 3);
  assert.equal(rows.find((r) => r.key === yKey).kills, 0);
  const junk = dbg.lastDays({ days: { [todayKey]: { runs: 1, best: 10, kills: 'x' } } }, todayKey, 14);
  assert.equal(junk.find((r) => r.key === todayKey).kills, 0);
  S.daily = { days: { [todayKey]: { runs: 2, best: 900, ms: 60000, last: 500, kills: 3 }, [yKey]: { runs: 1, best: 400, ms: 30000, last: 400 } } };
  app.paint();
  const strip = body(app).children.find((el) => el.className === 'sob-lastbars');
  const cells = strip.children;
  const todayCell = cells[cells.length - 1];
  assert.equal(todayCell.getAttribute('data-kills'), '3');
  assert.match(todayCell.title, /3 kills$/);
  const oldCell = cells.find((c) => c.getAttribute('data-key') === yKey);
  assert.ok(oldCell, 'yesterday cell exists');
  assert.equal(oldCell.getAttribute('data-kills'), '0');
  assert.equal(/kills/.test(oldCell.title), false, 'a day without kills adds no kills text');
  const bars = body(app).children.find((el) => el.className === 'sob-bars');
  const todayBar = bars.children[bars.children.length - 1];
  assert.match(todayBar.title, /3 kills$/);
  const oldBar = bars.children[bars.children.length - 2];
  assert.equal(/kills/.test(oldBar.title), false, 'yesterday has no kills text');
});

test('server refresh works while a forced server is set and counts the full list', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = app.window;
  const many = [];
  for (let i = 0; i < 70; i += 1) {
    many.push({ ip: '10.0.0.' + (i + 1), po: 443, ptm: 200 - i, ac: 10 + i, active: true });
  }
  const seen = [];
  w.forcing = true;
  w.getData = (url, o) => {
    w.sos = many;
    o.f('raw list', 'success', o);
  };
  w.loadSos = (data) => {
    seen.push([data, w.forcing]);
  };
  const done = [];
  assert.equal(dbg.requestServerList(w, (ok, n) => done.push([ok, n])), 'fetch');
  assert.deepEqual(seen, [['raw list', false]], 'loadSos runs with forcing off');
  assert.equal(w.forcing, true, 'the forced server is put back after the refresh');
  assert.deepEqual(done, [[true, 70]], 'the count is not capped at 64');
  assert.equal(dbg.serverList(w, 1000).length, 70, 'the full list is visible');
  assert.equal(dbg.bestServer(w).label, '10.0.0.70:443', 'best server picks the lowest ping');
  w.loadSos = () => { throw new Error('bad list'); };
  const bad = [];
  assert.equal(dbg.requestServerList(w, (ok) => bad.push(ok)), 'fetch');
  assert.deepEqual(bad, [false]);
  assert.equal(w.forcing, true, 'forcing is restored after a throw');
  const plain = boot();
  plain.window.getData = (url, o) => {
    plain.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 10, ac: 5, active: true }];
    o.f('raw', 'success', o);
  };
  plain.window.loadSos = () => {};
  const ok = [];
  plain.hook.dbg.requestServerList(plain.window, (good, n) => ok.push([good, n]));
  assert.deepEqual(ok, [[true, 1]]);
  assert.equal('forcing' in plain.window, false, 'no forcing key is added when there was none');
});

test('the docs describe the 6.77.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.77.0.md'), 'utf8');
  assert.ok(readme.includes('6.77.0'), 'README names 6.77.0');
  assert.ok(readme.includes('champion start'), 'README mentions the champion start fix');
  assert.ok(readme.includes('week kills'), 'README mentions the week kills line');
  assert.ok(readme.includes('today kills'), 'README mentions live today kills');
  assert.ok(readme.includes('forced server'), 'README mentions the server refresh fix');
  assert.ok(panel.includes('champContinue'), 'PANEL lists champContinue');
  assert.ok(panel.includes('weekKills') && panel.includes('week kills'), 'PANEL lists the week kills line');
  assert.ok(panel.includes('sob-week-kills'), 'PANEL lists the week kills class');
  assert.ok(panel.includes('forcing'), 'PANEL lists the forcing fix');
  assert.ok(security.includes('champContinue'), 'SECURITY lists champContinue');
  assert.ok(security.includes('week kills'), 'SECURITY lists the week kills line');
  assert.ok(security.includes('forcing'), 'SECURITY lists the forcing fix');
  assert.ok(changelog.includes('## 6.77.0'), 'CHANGELOG has the 6.77.0 entry');
  assert.ok(research.includes('6.77.0'), 'round 6.77.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
