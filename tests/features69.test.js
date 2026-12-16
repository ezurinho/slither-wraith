'use strict';

// Round 6.9 features: hunt assist, value food, run history and lifetime totals.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');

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
    width: 0,
    height: 0,
    appendChild(child) {
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener() {},
    setAttribute(key, value) {
      this.attributes[key] = String(value);
    },
    getAttribute(key) {
      return this.attributes[key];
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

function boot(initialStore) {
  const elements = {};
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener() {},
    getElementById(id) { return elements[id] || null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const sandbox = {
    window, document, localStorage,
    performance: { now: () => Date.now() },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:' },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return { store, window, hook: document[Symbol.for('f7a2')], panel: find('sob-panel'), paint: () => painted() };
}

function calm(S) {
  S.x = 0; S.y = 0; S.cursor = 0; S.speed = 0.32; S.threat = 0; S.prey = null;
  S.hotspots = []; S.escDir = null; S.escAt = 0; S.shieldUntil = 0; S.lagging = false;
  S.wallDist = 20000;
}

test('hunt assist is off by default, leads a smaller head and stays silent near the wall or lag guard', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  calm(S);
  S.ptsLen = 40;
  S.heads = [{ x: 300, y: 0, rad: 14, d: 300, vx: 0, vy: 0.2, len: 10 }];
  app.hook.dbg.grid.clear();
  app.hook.dbg.foodGrid.clear();
  assert.equal(CFG.huntAssist, false, 'hunt assist is off by default');
  assert.equal(app.hook.dbg.huntAssistDir(), null, 'no target while the row is off');
  const body = app.panel.children[1];
  const diag = body.children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'hunt assist');
  assert.ok(pill, 'the hunt assist pill exists');
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /hunt assist/i.test(c.textContent)));
  assert.ok(row, 'the hunt assist row exists');
  assert.equal(row._box.checked, false);
  row._box.checked = true;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.huntAssist, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).huntAssist, true, 'the choice is saved');
  const tip = app.hook.dbg.huntAssistDir();
  assert.ok(tip, 'a smaller head in range gives an intercept');
  const expected = Math.atan2(0.2 * Math.min(520, 300 / 0.32), 300);
  const lead = Math.atan2(tip.y - S.y, tip.x - S.x);
  assert.ok(Math.abs(lead - expected) < 0.05, `the intercept leads the target velocity (${lead} vs ${expected})`);
  app.hook.dbg.plan();
  assert.ok(S.huntTip, 'the plan stores the intercept');
  app.paint();
  assert.notEqual(pill.style.display, 'none', 'the pill shows while the assist leads a target');
  assert.equal(pill.className, 'warn');
  S.lagging = true;
  assert.equal(app.hook.dbg.huntAssistDir(), null, 'the lag guard silences the assist');
  S.lagging = false;
  S.wallDist = CFG.wallRadius * 0.05;
  assert.equal(app.hook.dbg.huntAssistDir(), null, 'the edge band silences the assist');
  S.wallDist = 20000;
  S.heads = [{ x: 300, y: 0, rad: 14, d: 300, vx: 0, vy: 0, len: 60 }];
  assert.equal(app.hook.dbg.huntAssistDir(), null, 'a bigger head is not a hunt assist target');
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  app.hook.dbg.plan();
  assert.equal(S.huntTip, null);
  app.paint();
  assert.equal(pill.style.display, 'none');
});

test('value food weights larger orbs above pellets and the row turns it off', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  calm(S);
  S.ptsLen = 40;
  S.heads = [];
  app.hook.dbg.grid.clear();
  app.hook.dbg.foodGrid.clear();
  assert.equal(CFG.valueFood, true, 'value food is on by default');
  const big = app.hook.dbg.foodWeight(4);
  const small = app.hook.dbg.foodWeight(1);
  assert.ok(big / small > 8 && big / small < 8.5, 'size is squared when value food is on: ' + (big / small));
  CFG.valueFood = false;
  assert.ok(Math.abs(app.hook.dbg.foodWeight(4) / app.hook.dbg.foodWeight(1) - 2.875) < 0.01, 'linear when off');
  CFG.valueFood = true;
  app.hook.dbg.foodGrid.add(120, 0, 1);
  app.hook.dbg.foodGrid.add(0, 150, 4);
  const cluster = app.hook.dbg.clusterDir();
  assert.ok(cluster, 'a cluster forms');
  assert.ok(cluster.dir > 0.5, 'the larger orb pulls the cluster toward +y, got ' + cluster.dir);
  app.hook.dbg.foodGrid.clear();
  app.hook.dbg.foodGrid.add(120, 0, 1);
  app.hook.dbg.foodGrid.add(0, 150, 4);
  CFG.valueFood = false;
  const linear = app.hook.dbg.clusterDir();
  assert.ok(linear.dir < cluster.dir, 'without value food the cluster leans back toward the pellet');
  CFG.valueFood = true;
  const body = app.panel.children[1];
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /value food/i.test(c.textContent)));
  assert.ok(row, 'the value food row exists');
  assert.equal(row._box.checked, true);
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.valueFood, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).valueFood, false, 'the choice is saved');
});

test('finished runs keep a ten-row history and lifetime totals across reloads, with clear buttons', () => {
  const app = boot();
  const S = app.hook.S;
  const body = app.panel.children[1];
  assert.ok(S.runsLog.length === 0 && S.life.runs === 0, 'a fresh install starts empty');
  const hist = body.children.find((el) => el.className === 'sob-hist');
  assert.ok(hist, 'the run history card lives in the panel body');
  app.paint();
  assert.equal(hist.children[0].textContent, 'no runs yet', 'empty card says so');
  S.runOpen = true;
  S.runStartAt = 1000;
  S.peak = 1200;
  app.hook.dbg.finishRun(5000, 'wall');
  assert.equal(S.runsLog.length, 1);
  assert.deepEqual(
    { len: S.runsLog[0].len, ms: S.runsLog[0].ms, cause: S.runsLog[0].cause },
    { len: 1200, ms: 4000, cause: 'wall' }
  );
  assert.deepEqual(JSON.parse(JSON.stringify(S.life)), { runs: 1, best: 1200, ms: 4000, kills: 0, causes: { wall: 1, enemy: 0, menu: 0 } });
  assert.equal(JSON.parse(app.store.get('sl.runs')).length, 1, 'history is persisted');
  assert.deepEqual(JSON.parse(app.store.get('sl.life')), { runs: 1, best: 1200, ms: 4000, kills: 0, causes: { wall: 1, enemy: 0, menu: 0 } }, 'lifetime is persisted');
  S.runOpen = true;
  S.runStartAt = 6000;
  S.peak = 700;
  app.hook.dbg.finishRun(8000, 'nonsense');
  assert.equal(S.runsLog[0].cause, 'enemy', 'an unknown cause falls back to enemy');
  assert.deepEqual(JSON.parse(JSON.stringify(S.life)), { runs: 2, best: 1200, ms: 6000, kills: 0, causes: { wall: 1, enemy: 1, menu: 0 } });
  for (let i = 0; i < 12; i += 1) {
    S.runOpen = true;
    S.runStartAt = 1000;
    S.peak = 100 + i;
    app.hook.dbg.finishRun(2000, 'menu');
  }
  assert.equal(S.runsLog.length, 10, 'history is capped at ten rows');
  assert.equal(S.runsLog[0].len, 111);
  assert.equal(S.life.runs, 14);
  assert.equal(S.life.ms, 6000 + 12 * 1000);
  app.paint();
  const diag = body.children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => /^last /.test(el.textContent));
  assert.ok(pill, 'the last run pill exists');
  assert.equal(pill.textContent, 'last 111 \u00b7 0:01 \u00b7 menu');
  assert.equal(pill.style.display, '');
  const lifeBox = body.children.find((el) => el.className === 'sob-life');
  assert.ok(lifeBox, 'the lifetime card exists');
  assert.deepEqual(lifeBox.children.map((c) => c.children[1].textContent), ['1,200', '14', '0:18', '0']);
  assert.equal(hist.children.length, 10, 'ten history rows are drawn');
  assert.equal(hist.children[0].children[0].textContent, '111');
  assert.equal(hist.children[0].children[2].textContent.startsWith('0:01'), true);
  const histSec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /clear history/.test(c.textContent)));
  assert.ok(histSec, 'the history header holds clear history');
  histSec.children[0].click();
  assert.equal(S.runsLog.length, 0);
  assert.equal(JSON.parse(app.store.get('sl.runs')).length, 0);
  app.paint();
  assert.equal(hist.children[0].textContent, 'no runs yet');
  assert.equal(pill.style.display, 'none');
  const lifeSec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset lifetime/.test(c.textContent)));
  assert.ok(lifeSec, 'the lifetime header holds reset lifetime');
  lifeSec.children[0].click();
  assert.deepEqual(JSON.parse(JSON.stringify(S.life)), { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } });
  assert.deepEqual(JSON.parse(app.store.get('sl.life')), { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } });
  assert.equal(S.runs, 14, 'session counters are not touched by reset lifetime');

  const restored = boot({
    'sl.runs': JSON.stringify([{ len: 1500, peak: 1500, ms: 65000, cause: 'wall', at: 1700000000000 }]),
    'sl.life': JSON.stringify({ runs: 7, best: 2400, ms: 305000 }),
  });
  const rbody = restored.panel.children[1];
  restored.paint();
  const rlife = rbody.children.find((el) => el.className === 'sob-life');
  assert.deepEqual(rlife.children.map((c) => c.children[1].textContent), ['2,400', '7', '5:05', '0']);
  const rhist = rbody.children.find((el) => el.className === 'sob-hist');
  assert.equal(rhist.children.length, 1);
  assert.equal(rhist.children[0].children[0].textContent, '1,500');
  assert.equal(rhist.children[0].children[1].textContent, 'wall');
  const rpill = rbody.children.find((el) => el.className === 'sob-diag').children.find((el) => /^last /.test(el.textContent));
  assert.equal(rpill.textContent, 'last 1,500 \u00b7 1:05 \u00b7 wall');
  assert.equal(rpill.className, 'bad');
});
