'use strict';

// Round 6.57: real game length, real kills, tainted servers, game server ping,
// best rank, moving food and a custom background color. Every test is offline:
// a stub DOM, mocked localStorage, a fake socket and a fake canvas. No real
// game or service is touched.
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

function row(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => String(c.textContent).toLowerCase() === label));
}

// The game builds fpsls and fmlts on connect from the server mscps value.
function tables(mscps) {
  const fmlts = [];
  const fpsls = [];
  for (let i = 0; i <= mscps; i++) {
    if (i >= mscps) fmlts.push(fmlts[i - 1]);
    else fmlts.push(Math.pow(1 - i / mscps, 2.25));
    if (i === 0) fpsls.push(0);
    else fpsls.push(fpsls[i - 1] + 1 / fmlts[i - 1]);
  }
  const tFmlt = fmlts[fmlts.length - 1];
  const tFpsl = fpsls[fpsls.length - 1];
  for (let i = 0; i < 2048; i++) {
    fmlts.push(tFmlt);
    fpsls.push(tFpsl);
  }
  return { fmlts: fmlts, fpsls: fpsls };
}

function scoreOf(t, sct, fam) {
  return Math.floor((t.fpsls[sct] + (fam || 0) / t.fmlts[sct] - 1) * 15 - 5);
}

function live(app, x, y, extra) {
  const self = Object.assign({ xx: x, yy: y, sc: 1, sct: 100, wang: 0, pts: [] }, extra || {});
  app.window.slither = self;
  app.window.slithers = [self];
  app.window.foods = [];
  app.window.playing = true;
  return { self: self, snakes: [self], foods: [], foodCount: 0, preys: [] };
}

test('the userscript carries ' + VERSION + ' and exposes the length and ping helpers', () => {
  assert.equal(VERSION, '6.59.0');
  assert.ok(source.includes('// @version      6.59.0'));
  assert.ok(source.includes('const VERSION = "6.59.0";'));
  assert.ok(meta.includes('// @version      6.59.0'));
  const app = boot();
  for (const name of ['lengthOf', 'gamePing', 'rankInfo', 'serverList', 'bestServer']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('lengthOf uses the game fpsls and fmlts tables and falls back to sct * 10', () => {
  const app = boot();
  const { lengthOf } = app.hook.dbg;
  const t = tables(300);
  app.window.fpsls = t.fpsls;
  app.window.fmlts = t.fmlts;
  assert.equal(lengthOf({ sct: 10 }, app.window), scoreOf(t, 10, 0));
  assert.equal(lengthOf({ sct: 100 }, app.window), scoreOf(t, 100, 0));
  assert.ok(lengthOf({ sct: 100 }, app.window) > 1000, 'the real length is far above sct * 10');
  assert.equal(lengthOf({ sct: 100, rsc: 5, fam: 0.5 }, app.window), scoreOf(t, 105, 0.5));
  assert.equal(lengthOf({ sct: 100, rsc: 5, fam: 0.5 }, app.window) > lengthOf({ sct: 100 }, app.window), true, 'rsc and fam add length');
  assert.equal(lengthOf({ sct: 0 }, app.window), 0, 'a zero snake falls back to zero');
  assert.equal(lengthOf(null, app.window), 0);
  delete app.window.fpsls;
  delete app.window.fmlts;
  assert.equal(lengthOf({ sct: 100 }, app.window), 1000, 'without tables the old sct * 10 stays');
  app.window.fpsls = [0, 1];
  app.window.fmlts = [1, 1];
  assert.equal(lengthOf({ sct: 100 }, app.window), 1000, 'a short table falls back');
});

test('perceive stores the real length and the session peak', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const t = tables(300);
  app.window.fpsls = t.fpsls;
  app.window.fmlts = t.fmlts;
  dbg.perceive(live(app, 4000, 4000, { sct: 100, fam: 0.25, rsc: 2 }));
  assert.equal(S.size, scoreOf(t, 102, 0.25));
  assert.equal(S.peak, S.size);
  dbg.perceive(live(app, 4000, 4000, { sct: 60 }));
  assert.equal(S.size, scoreOf(t, 60, 0));
  assert.equal(S.peak, scoreOf(t, 102, 0.25), 'the peak keeps the best real length');
});

test('the stats strip paints the real length and keeps the peak', () => {
  const app = boot();
  const t = tables(300);
  const cells = app.stats.children.slice(0, 5);
  app.window.playing = true;
  app.window.fpsls = t.fpsls;
  app.window.fmlts = t.fmlts;
  app.window.slither = { sct: 100 };
  app.window.slithers = [app.window.slither];
  app.paint();
  const want = scoreOf(t, 100, 0);
  assert.equal(cells[2].children[1].textContent, String(want).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  assert.equal(cells[3].children[1].textContent, cells[2].children[1].textContent);
  app.window.slither = { sct: 60 };
  app.paint();
  assert.equal(cells[2].children[1].textContent, String(scoreOf(t, 60, 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  assert.equal(cells[3].children[1].textContent, String(want).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
});

test('kill_count drives the real kill count and local contact is the fallback', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  S.alive = true;
  S.runOpen = true;
  const self = { xx: 4000, yy: 4000, sc: 1, sct: 100, wang: 0, pts: [], kill_count: 0 };
  app.window.slither = self;
  app.window.playing = true;
  const view = (list) => ({ self: self, snakes: list, foods: [], foodCount: 0, preys: [] });
  dbg.perceive(view([self]));
  assert.equal(S.kills, 0);
  self.kill_count = 1;
  dbg.perceive(view([self]));
  assert.equal(S.kills, 1, 'one game kill is recorded');
  assert.equal(S.killSession, 1);
  assert.equal(S.life.kills, 1);
  assert.equal(JSON.parse(app.store.get('sl.life')).kills, 1, 'the lifetime kill is saved');
  self.kill_count = 3;
  dbg.perceive(view([self]));
  assert.equal(S.kills, 3, 'a jump of two counts twice');
  self.kill_count = 2;
  dbg.perceive(view([self]));
  assert.equal(S.kills, 3, 'a lower value does not take a kill back');
  // With kill_count present, a vanished enemy on our body is not counted twice.
  const enemy = { xx: 4006, yy: 4000, sc: 1, sct: 20, wang: 0, pts: [] };
  dbg.perceive(view([self, enemy]));
  dbg.perceive(view([self]));
  assert.equal(S.kills, 3, 'local contact does not double count when kill_count exists');
  // Without kill_count the local contact rule still credits one kill.
  delete self.kill_count;
  S.killSeen = 0;
  const enemy2 = { xx: 4006, yy: 4000, sc: 1, sct: 20, wang: 0, pts: [] };
  dbg.perceive(view([self, enemy2]));
  dbg.perceive(view([self]));
  assert.equal(S.kills, 4, 'local contact is the fallback');
});

test('a new run resets the seen kill count', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  S.alive = true;
  S.runOpen = true;
  S.killSeen = 2;
  S.kills = 2;
  const self = { xx: 4000, yy: 4000, sc: 1, sct: 100, wang: 0, pts: [], kill_count: 0 };
  app.window.slither = self;
  app.window.playing = true;
  const view = { self: self, snakes: [self], foods: [], foodCount: 0, preys: [] };
  dbg.perceive(view);
  assert.equal(S.killSeen, 0, 'a fresh snake starts at zero');
  assert.equal(S.kills, 2, 'the reset does not add kills');
  self.kill_count = 1;
  dbg.perceive(view);
  assert.equal(S.kills, 3, 'the first kill of the new run counts once');
});

test('serverList and bestServer skip tainted servers like the game does', () => {
  const app = boot();
  const { serverList, bestServer } = app.hook.dbg;
  app.window.sos = [
    { ip: '1.1.1.1', po: 443, ptm: 10, ac: 200, active: true, tainted: true },
    { ip: '2.2.2.2', po: 443, ptm: 50, ac: 50, active: true },
    { ip: '3.3.3.3', po: 444, ptm: 80, ac: 90, active: true, tainted: false },
  ];
  const list = serverList(app.window, 10);
  assert.equal(list.length, 2, 'the tainted server is dropped');
  assert.equal(list[0].label, '2.2.2.2:443');
  assert.equal(bestServer(app.window).label, '2.2.2.2:443', 'the best server skips the tainted one');
  app.window.sos = [{ ip: '1.1.1.1', po: 443, ptm: 10, ac: 200, active: true, tainted: true }];
  assert.equal(serverList(app.window, 4).length, 0);
  assert.equal(bestServer(app.window), null);
});

test('gamePing reads the chosen server ping and falls back to the server list', () => {
  const app = boot();
  const { gamePing } = app.hook.dbg;
  assert.equal(gamePing(app.window), null, 'no server means no game ping');
  app.window.bso = { ip: '1.2.3.4', po: '443', ptm: 42 };
  assert.equal(gamePing(app.window), 42);
  app.window.bso = { ip: '1.2.3.4', po: '443', ptm: 0 };
  assert.equal(gamePing(app.window), 0, 'a zero ping is a real value');
  app.window.bso = { ip: '1.2.3.4', po: '443', ptm: 9999999 };
  app.window.sos = [
    { ip: '9.9.9.9', po: 443, ptm: 5, active: true },
    { ip: '1.2.3.4', po: 443, ptm: 55, active: true },
  ];
  assert.equal(gamePing(app.window), 55, 'the matching server row supplies the ping');
  app.window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 9999999, active: true }];
  assert.equal(gamePing(app.window), null, 'no measured ping yet');
  app.window.bso = { ip: '1.2.3.4', po: '443', ptm: -5 };
  assert.equal(gamePing(app.window), null, 'a negative ping is ignored');
});

test('the stats strip paints the game ping and its title', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  app.window.bso = { ip: '1.2.3.4', po: '443', ptm: 42 };
  app.paint();
  assert.equal(cells[1].children[1].textContent, '42 ms');
  assert.equal(cells[1].title, 'Game server ping from the server list');
  delete app.window.bso;
  app.hook.S.ping = 20;
  app.paint();
  assert.equal(cells[1].children[1].textContent, '20 ms');
  assert.equal(cells[1].title, 'Page probe round trip');
  app.hook.S.ping = null;
  app.paint();
  assert.equal(cells[1].children[1].textContent, '\u2014');
});

test('rankInfo keeps the best rank and the biggest lobby from the game', () => {
  const app = boot();
  const { rankInfo } = app.hook.dbg;
  const self = { sct: 120 };
  app.window.playing = true;
  app.window.rank = 3;
  app.window.slither_count = 412;
  app.window.best_rank = 2;
  app.window.biggest_slither_count = 430;
  const info = rankInfo(app.window, self, [self]);
  assert.equal(info.rank, 3);
  assert.equal(info.total, 412);
  assert.equal(info.best, 2);
  assert.equal(info.biggest, 430);
  app.window.best_rank = 999999999;
  assert.equal(rankInfo(app.window, self, [self]).best, null, 'the sentinel best rank is ignored');
  app.window.best_rank = 5;
  assert.equal(rankInfo(app.window, self, [self]).best, null, 'a best rank above the current rank is ignored');
  app.window.playing = false;
  const local = rankInfo(app.window, self, [self]);
  assert.equal(local.best, null);
  assert.equal(local.biggest, 0);
});

test('the rank title adds the best rank only when it is better', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  app.window.playing = true;
  app.window.rank = 3;
  app.window.slither_count = 412;
  app.window.best_rank = 2;
  app.window.slither = { sct: 120 };
  app.window.slithers = [app.window.slither];
  app.paint();
  assert.equal(cells[4].children[1].textContent, '#3 / 412');
  assert.equal(cells[4].title, 'Rank 3 of 412 players \u00b7 best #2');
  app.window.best_rank = 3;
  app.paint();
  assert.equal(cells[4].title, 'Rank 3 of 412 players', 'the same rank adds no best suffix');
});

test('api returns moving food and perceive adds it with a higher weight', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const self = { xx: 4000, yy: 4000, sc: 1, sct: 100, wang: 0, pts: [] };
  app.window.slither = self;
  app.window.playing = true;
  app.window.foods = [{ xx: 4050, yy: 4000, sz: 1 }];
  app.window.foods_c = 1;
  app.window.preys = [{ xx: 4000, yy: 4050, sz: 2 }];
  const got = dbg.api();
  assert.equal(got.preys.length, 1, 'api exposes the game prey list');
  assert.equal(got.preys[0].xx, 4000);
  const view = { self: self, snakes: [self], foods: app.window.foods, foodCount: 1, preys: app.window.preys };
  dbg.perceive(view);
  assert.equal(S.preyFood, 1, 'one moving food is in range');
  const preyDot = S.radarFoods.find((f) => f.prey === true);
  assert.ok(preyDot, 'the radar list marks the moving food');
  assert.equal(preyDot.x, 4000);
  assert.equal(preyDot.y, 4050);
  const preyValue = dbg.foodAt(4000, 4050, 70);
  const pelletValue = dbg.foodAt(4050, 4000, 70);
  assert.ok(preyValue > pelletValue, 'moving food is worth more than a pellet at the same distance');
  dbg.perceive({ self: self, snakes: [self], foods: [], foodCount: 0, preys: [{ xx: 4000, yy: 4050, sz: 2, eaten: true }] });
  assert.equal(S.preyFood, 0, 'eaten moving food is ignored');
});

test('moving food off ignores the game prey list', () => {
  const app = boot();
  const { dbg, S, CFG } = app.hook;
  CFG.movingFood = false;
  const self = { xx: 4000, yy: 4000, sc: 1, sct: 100, wang: 0, pts: [] };
  app.window.slither = self;
  app.window.playing = true;
  dbg.perceive({ self: self, snakes: [self], foods: [], foodCount: 0, preys: [{ xx: 4000, yy: 4050, sz: 2 }] });
  assert.equal(S.preyFood, 0);
  assert.equal(S.radarFoods.some((f) => f.prey), false);
  assert.equal(dbg.foodAt(4000, 4050, 70), 0, 'the moving food is not in the food grid');
});

test('moving food config sanitizes and the row is wired into the play tab', () => {
  const app = boot();
  assert.equal(app.hook.CFG.movingFood, true, 'moving food is on by default');
  const off = boot({ 'sl.ui': JSON.stringify({ movingFood: false }) });
  assert.equal(off.hook.CFG.movingFood, false);
  const junk = boot({ 'sl.ui': JSON.stringify({ movingFood: 'nope' }) });
  assert.equal(junk.hook.CFG.movingFood, true, 'junk falls back to on');
  const r = row(app, 'moving food');
  assert.ok(r, 'the moving food row exists');
  assert.equal(r.getAttribute('data-tab'), 'play');
  assert.equal(r.getAttribute('data-adv'), '1');
  r._box.checked = false;
  for (const fn of r._box.listeners.change || []) fn();
  assert.equal(app.hook.CFG.movingFood, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).movingFood, false);
  app.hook.CFG.movingFood = true;
  app.hook.dbg.syncPanel();
  assert.equal(r._box.checked, true, 'syncPanel refreshes moving food');
});

test('the custom background color input paints any flat color', () => {
  const app = boot();
  const { CFG, S } = app.hook;
  const pattern = { pattern: true };
  app.window.bgp2 = pattern;
  const line = body(app).children.find((el) => el.className === 'sob-skin-now' && el.textContent === 'background game');
  const pick = findDeep(body(app), (el) => el.className === 'sob-bg-color');
  assert.ok(pick, 'the color input exists');
  assert.equal(pick.type, 'color');
  assert.equal(pick.parentNode.getAttribute('data-tab'), 'play', 'the custom row sits on the play tab');
  assert.equal(pick.parentNode.getAttribute('data-adv'), '1');
  assert.equal(pick.getAttribute('data-adv'), '1');
  assert.equal(pick.value, '#000000', 'game starts the picker on black');
  pick.value = '#123456';
  for (const fn of pick.listeners.input || []) fn();
  assert.equal(CFG.bg, '#123456');
  assert.equal(app.window.bgp2, '#123456');
  assert.equal(line.textContent, 'background #123456');
  assert.equal(savedText(app), 'background #123456');
  assert.equal(JSON.parse(app.store.get('sl.ui')).bg, '#123456');
  assert.equal(S.bgOrig, pattern, 'the game pattern is saved for the way back');
  const black = button(app, 'black');
  black.click();
  assert.equal(CFG.bg, 'black');
  assert.equal(pick.value, '#000000', 'syncPanel moves the picker to the named color');
  const game = button(app, 'game');
  game.click();
  assert.equal(CFG.bg, 'game');
  assert.equal(app.window.bgp2, pattern);
  assert.equal(pick.value, '#000000');
});

test('the prey pill shows moving food in range and hides when clear', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const self = { xx: 4000, yy: 4000, sc: 1, sct: 100, wang: 0, pts: [] };
  app.window.slither = self;
  app.window.playing = true;
  const pill = body(app).children.find((el) => el.className === 'sob-diag').children.find((el) => el.textContent === 'prey');
  assert.ok(pill, 'the prey pill exists in diagnostics');
  assert.equal(pill.style.display, 'none', 'the prey pill starts hidden');
  dbg.perceive({ self: self, snakes: [self], foods: [], foodCount: 0, preys: [{ xx: 4000, yy: 4050, sz: 2 }, { xx: 4100, yy: 4000, sz: 1 }] });
  app.paint();
  assert.equal(pill.textContent, 'prey 2');
  assert.equal(pill.className, 'ok');
  assert.equal(pill.style.display, '');
  dbg.perceive({ self: self, snakes: [self], foods: [], foodCount: 0, preys: [] });
  app.paint();
  assert.equal(pill.style.display, 'none');
});

test('the HUD big number is labelled length', () => {
  const app = boot();
  const big = app.hud.children[1];
  assert.equal(big.children[1].textContent, 'length');
  assert.ok(source.includes('hBig.appendChild(node("em", "", "length"));'));
});
