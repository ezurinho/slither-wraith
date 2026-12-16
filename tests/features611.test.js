'use strict';

// Round 6.11: both slither domains (slither.io and slither.com/io) plus the
// anti-stuck recovery, which notices a pinned snake and holds an escape heading.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');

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

function boot(initialStore, hostname) {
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
  const boosts = [];
  const window = {
    addEventListener() {},
    removeEventListener() {},
    setAcceleration(on) { boosts.push(on); },
  };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const sandbox = {
    window, document, localStorage,
    performance: { now: () => Date.now() },
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://' + hostname, protocol: 'https:', hostname },
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return { store, window, boosts, hook: document[Symbol.for('f7a2')], panel: find('sob-panel'), paint: () => painted() };
}

function calm(S) {
  S.x = 0; S.y = 0; S.cursor = 0; S.speed = 0.32; S.speedBase = 0.32; S.threat = 0; S.prey = null;
  S.hotspots = []; S.escDir = null; S.escAt = 0; S.shieldUntil = 0; S.lagging = false;
  S.wallDist = 20000; S.alive = true; S.wakeAt = 0; S.stuck = false; S.stuckUntil = 0;
  S.boosting = false; S.bait = false; S.roam = null; S.heads = []; S.ptsLen = 40;
}

test('metadata and snapshots cover slither.io and slither.com/io with the same live page', () => {
  for (const host of ['slither.io', 'www.slither.io', 'slither.com', 'www.slither.com']) {
    const line = `// @match        *://${host}/*`;
    assert.ok(meta.includes(line), `meta matches ${host}`);
    assert.ok(source.includes(line), `userscript matches ${host}`);
  }
  // Normalise CRLF first so a Windows checkout hashes the same LF snapshot the
  // upstream fixture was pinned to.
  const io = fs.readFileSync(path.join(root, 'tests/fixtures/slither-io.html'), 'utf8').replace(/\r\n/g, '\n');
  const com = fs.readFileSync(path.join(root, 'tests/fixtures/slither-com-io.html'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(io, com, 'slither.io and slither.com/io serve the same start page');
  const sha = crypto.createHash('sha256').update(io).digest('hex');
  assert.equal(sha, '86a86bbada89f63b57d567ce78558c35a448e294bcbd677169b4ca8c9e465643');
  assert.match(io, /slither\.io\/s\/game1107249518\.js/, 'snapshot is the real game page');
});

test('slither.com host is detected and the anti-stuck row exists with its defaults', () => {
  const app = boot({}, 'www.slither.com');
  const CFG = app.hook.CFG;
  assert.equal(app.panel.dataset.host, 'slither.com', 'www is stripped from the host label');
  assert.equal(app.panel.dataset.theme, 'carbon');
  const body = app.panel.children[1];
  assert.ok(body.children.some((el) => el.className === 'sob-diag'), 'diagnostics render on slither.com');
  const pill = body.children.find((el) => el.className === 'sob-diag').children.find((el) => el.textContent === 'anti-stuck');
  assert.ok(pill, 'the anti-stuck pill exists');
  assert.equal(pill.style.display, 'none', 'the pill starts hidden');
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /anti-stuck/i.test(c.textContent)));
  assert.ok(row, 'the anti-stuck row exists');
  assert.equal(CFG.antiStuck, true, 'anti-stuck is on by default');
  assert.equal(CFG.stuckMs, 1200);
  assert.equal(CFG.stuckHoldMs, 1800);
  assert.equal(row._box.checked, true);
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.antiStuck, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).antiStuck, false, 'turning it off is saved');
  row._box.checked = true;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(JSON.parse(app.store.get('sl.ui')).antiStuck, true);
});

test('a pinned snake triggers anti-stuck, holds the escape heading, stops boosting and can be turned off', () => {
  const app = boot({}, 'slither.com');
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  calm(S);
  app.hook.dbg.grid.clear();
  app.hook.dbg.foodGrid.clear();

  assert.equal(app.hook.dbg.stuckTick(2500, 4000, 4000), false, 'first sample only anchors the tracker');
  assert.equal(S.stuck, false);
  S.boosting = true;
  assert.equal(app.hook.dbg.stuckTick(3800, 4004, 4000), true, 'no net progress past stuckMs triggers recovery');
  assert.equal(S.stuck, true);
  assert.equal(S.stuckTries, 1);
  assert.equal(S.stuckUntil, 3800 + CFG.stuckHoldMs);
  assert.equal(typeof S.stuckDir, 'number', 'one escape heading is locked');
  assert.equal(S.boosting, false, 'boost stops during recovery');
  assert.deepEqual(app.boosts, [0]);

  S.stuckUntil = Date.now() + 1500;
  S.x = 4000; S.y = 4000; S.charge = 0; S.threat = 0; S.size = 400; S.runOpen = true;
  S.boosts = [];
  app.paint();
  const body = app.panel.children[1];
  const pill = body.children.find((el) => el.className === 'sob-diag').children.find((el) => el.textContent === 'anti-stuck');
  assert.notEqual(pill.style.display, 'none', 'the pill shows during recovery');
  assert.equal(pill.className, 'warn');

  S.stuckUntil = Date.now() + 2000;
  S.stuckDir = 1.25;
  app.hook.dbg.plan();
  assert.equal(S.esc, true, 'the planner is held in escape');
  assert.equal(S.escDir, 1.25, 'the escape heading is the locked one');
  assert.equal(S.gain, 0, 'no reward is chased while pinned');

  S.stuckUntil = 0; S.stuck = false; S.trackAt = 0; S.boosting = false;
  CFG.antiStuck = false;
  assert.equal(app.hook.dbg.stuckTick(6000, 4000, 4000), false, 'turned off: no detection');
  assert.equal(S.stuck, false);
  assert.equal(app.hook.dbg.stuckTick(7500, 4002, 4000), false, 'turned off: a pinned snake is left alone');
  assert.equal(S.stuckTries, 1, 'no new recovery is counted while off');
  CFG.antiStuck = true;
  S.trackAt = 0;
  app.hook.dbg.stuckTick(7600, 4000, 4000);
  assert.equal(app.hook.dbg.stuckTick(9000, 4002, 4000), true, 'back on: recovery triggers again');
  assert.equal(S.stuckTries, 2);
});
