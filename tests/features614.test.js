'use strict';

// Round 6.14: boost guard (no boost into tight water), farm boost (use turbo
// on dense food clusters) and the boost tuning sliders (gap, duty, min size).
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

function boot(initialStore) {
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const downloads = [];
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener() {},
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const accel = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.setAcceleration = (v) => accel.push(v);
  const blobs = new Map();
  let blobId = 0;
  class Blob {
    constructor(parts, opts) {
      this.parts = parts;
      this.type = opts && opts.type;
    }
  }
  const URL = {
    createObjectURL(blob) {
      blobId += 1;
      const href = 'blob:test-' + blobId;
      blobs.set(href, blob);
      return href;
    },
    revokeObjectURL() {},
  };
  const sandbox = {
    window, document, localStorage, Blob, URL,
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
  return {
    store, window, downloads, accel,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}

function sliderByLabel(app, label) {
  return panelBody(app).children.find(
    (el) => el && el.className === 'sob-slider' && el.children[0].children.some((c) => c.textContent === label)
  );
}

function rowByLabel(app, label) {
  return panelBody(app).children.find(
    (el) => el && el.className === 'sob-row' && el.children.some((c) => c.textContent === label)
  );
}

function diagPill(app, text) {
  const diag = panelBody(app).children.find((el) => el.className === 'sob-diag');
  return diag.children.find((el) => el.textContent === text);
}

// A live, safe snake: big enough to boost, open water, no burst pending.
function baseState(app) {
  const { S, CFG } = app.hook;
  window_slither(app);
  S.boosting = false;
  S.boostLog = [];
  S.boostHeld = false;
  S.burstEnd = 0;
  S.burstReady = 0;
  S.mistakeUntil = 0;
  S.size = 1200;
  S.threat = 0;
  S.gain = 0;
  S.esc = false;
  S.prey = null;
  S.cluster = null;
  S.stuck = false;
  S.stuckUntil = 0;
  S.lagging = false;
  S.x = 0;
  S.y = 0;
  S.wallDist = 100000;
  S.heads = [];
  S.headsAt = Date.now();
  CFG.boost = true;
  CFG.boostGuard = true;
  CFG.boostSafe = 260;
  CFG.farmBoost = false;
  CFG.encircle = true;
  CFG.hunt = false;
  return S;
}

function window_slither(app) {
  app.window.slither = { xx: 0, yy: 0 };
}

function withHead(app, d) {
  const S = app.hook.S;
  S.heads = [{ d: d, x: d, y: 0 }];
  S.headsAt = Date.now();
}

test('6.14 source contract: boost guard, farm boost and boost sliders exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /boostGuard: true,/);
  assert.match(source, /boostSafe: 260,/);
  assert.match(source, /farmBoost: false,/);
  assert.match(source, /num\("boostSafe", 100, 600\);/);
  assert.match(source, /c\.boostGuard = c\.boostGuard !== false;/);
  assert.match(source, /c\.farmBoost = c\.farmBoost === true;/);
  assert.match(source, /function nearHeadDist\(\) \{/);
  assert.match(source, /const gapClose = CFG\.boostGuard && near != null && near < CFG\.boostSafe;/);
  assert.match(source, /const activeGap = CFG\.boostGuard && near != null && near < CFG\.boostSafe \* 0\.6;/);
  assert.match(source, /const farm = CFG\.farmBoost && S\.cluster && S\.cluster\.strength >= 0\.55 && S\.threat < 0\.25;/);
  assert.match(source, /const rBoostGuard = checkRow\("boost guard"/);
  assert.match(source, /const rFarmBoost = checkRow\("farm boost"/);
  assert.match(source, /const sBoostGap = slider\("boost gap", 100, 600, 10,/);
  assert.match(source, /const sBoostDuty = slider\("boost duty", 5, 100, 1,/);
  assert.match(source, /const sBoostMin = slider\("boost min size", 0, 2000, 10,/);
  assert.match(source, /const dBoostHold = node\("span", "", "boost guard"\);/);
  assert.match(source, /if \(CFG\.boostGuard && S\.boostHeld\) \{/);
  assert.match(source, /\[sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sLoopCap, sZoom\]\.forEach\(function \(s\) \{/);
  assert.match(source, /nearHeadDist: nearHeadDist, updateBoost: updateBoost/);
  // Existing contract lines stay untouched.
  assert.match(source, /\[sCaution, sLook, sTurn, sClear, sKill, sHot\]\.forEach\(function \(s\) \{/);
});

test('boost guard holds a boost in tight water, allows open water and escape', () => {
  const app = boot();
  const S = baseState(app);
  const { CFG, dbg } = app.hook;

  // A smaller prey inside 460 px makes the boost wanted; the enemy head at
  // 150 px is inside the 260 px gap, so the guard holds it back.
  S.prey = { x: 200, y: 0 };
  withHead(app, 150);
  dbg.updateBoost(Date.now());
  assert.equal(S.boosting, false, 'no boost while the head is inside the gap');
  assert.equal(S.boostHeld, true, 'the guard reports it held a boost back');
  assert.equal(app.accel.length, 0);
  assert.equal(dbg.nearHeadDist(), 150);

  // Escape is the way out: the guard never blocks an escape boost.
  S.esc = true;
  dbg.updateBoost(Date.now());
  assert.equal(S.boosting, true, 'escape still boosts inside the gap');
  assert.equal(app.accel[app.accel.length - 1], 1);
  S.esc = false;

  // Fresh state, open water: the same wanted boost starts normally.
  const open = baseState(app);
  open.prey = { x: 200, y: 0 };
  withHead(app, 400);
  dbg.updateBoost(Date.now());
  assert.equal(open.boosting, true, 'open water boosts');
  assert.equal(open.boostHeld, false);

  // Stale head samples never hold a boost back.
  const stale = baseState(app);
  stale.prey = { x: 200, y: 0 };
  withHead(app, 100);
  stale.headsAt = Date.now() - 5000;
  dbg.updateBoost(Date.now());
  assert.equal(stale.boosting, true, 'a stale reading does not hold the boost');
  assert.equal(dbg.nearHeadDist(), null);

  // The guard switch turns the hold off.
  const off = baseState(app);
  CFG.boostGuard = false;
  off.prey = { x: 200, y: 0 };
  withHead(app, 150);
  dbg.updateBoost(Date.now());
  assert.equal(off.boosting, true, 'guard off boosts in tight water');
  assert.equal(off.boostHeld, false);
  CFG.boostGuard = true;
});

test('boost guard drops a running boost when a head closes inside 60% of the gap', () => {
  const app = boot();
  const S = baseState(app);
  const { dbg } = app.hook;
  const t = Date.now();
  withHead(app, 400);
  S.prey = { x: 200, y: 0 };
  dbg.updateBoost(t);
  assert.equal(S.boosting, true);

  // Far enough inside the gap but outside the drop band: the burst keeps going.
  withHead(app, 200);
  S.burstEnd = t + 5000;
  dbg.updateBoost(t + 10);
  assert.equal(S.boosting, true, 'a head inside the gap does not kill a running burst');
  assert.equal(S.boostHeld, false);

  // Inside 156 px (60% of 260) the live boost is dropped and flagged.
  withHead(app, 120);
  dbg.updateBoost(t + 20);
  assert.equal(S.boosting, false, 'a closing head drops the live boost');
  assert.equal(S.boostHeld, true);
  assert.equal(app.accel[app.accel.length - 1], 0);

  // Escape keeps the boost alive even in the drop band.
  const esc = baseState(app);
  withHead(app, 120);
  esc.esc = true;
  dbg.updateBoost(t + 30);
  assert.equal(esc.boosting, true, 'escape keeps boosting in the drop band');
});

test('farm boost is opt-in and fires on a dense cluster with clear water', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;

  // Default: no prey, no escape, no hunt: nothing asks for a boost.
  const plain = baseState(app);
  plain.cluster = { dir: 0, strength: 0.9 };
  dbg.updateBoost(Date.now());
  assert.equal(CFG.farmBoost, false, 'farm boost starts off');
  assert.equal(plain.boosting, false, 'the cluster alone does not boost when the row is off');

  // Farm boost on with a strong cluster and clear water: boost starts.
  const farm = baseState(app);
  CFG.farmBoost = true;
  farm.cluster = { dir: 0, strength: 0.8 };
  dbg.updateBoost(Date.now());
  assert.equal(farm.boosting, true, 'a dense cluster starts a farm boost');
  assert.equal(app.accel[app.accel.length - 1], 1);

  // Weak cluster: no boost.
  const weak = baseState(app);
  CFG.farmBoost = true;
  weak.cluster = { dir: 0, strength: 0.3 };
  dbg.updateBoost(Date.now());
  assert.equal(weak.boosting, false, 'a scattered field does not boost');

  // Threat present: no farm boost.
  const hot = baseState(app);
  CFG.farmBoost = true;
  hot.cluster = { dir: 0, strength: 0.9 };
  hot.threat = 0.4;
  dbg.updateBoost(Date.now());
  assert.equal(hot.boosting, false, 'farm boost stays off when the water is not clear');

  // Enemy inside the gap: the guard still holds the farm boost back.
  const tight = baseState(app);
  CFG.farmBoost = true;
  tight.cluster = { dir: 0, strength: 0.9 };
  withHead(app, 150);
  dbg.updateBoost(Date.now());
  assert.equal(tight.boosting, false, 'boost guard holds a farm boost in tight water');
  assert.equal(tight.boostHeld, true);
  CFG.farmBoost = false;
});

test('boost rows and sliders save, clamp and reset, and the pill shows while held', () => {
  const app = boot();
  const { CFG, S } = app.hook;

  // Rows toggle and save.
  const guardRow = rowByLabel(app, 'boost guard');
  const farmRow = rowByLabel(app, 'farm boost');
  assert.ok(guardRow, 'boost guard row exists');
  assert.ok(farmRow, 'farm boost row exists');
  assert.equal(guardRow.children[0].checked, true);
  assert.equal(farmRow.children[0].checked, false);
  farmRow.children[0].checked = true;
  for (const fn of farmRow.children[0].listeners.change || []) fn();
  assert.equal(CFG.farmBoost, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).farmBoost, true);
  assert.equal(CFG.preset, 'custom', 'a manual change switches the preset to custom');
  guardRow.children[0].checked = false;
  for (const fn of guardRow.children[0].listeners.change || []) fn();
  assert.equal(CFG.boostGuard, false);
  assert.equal(JSON.parse(app.store.get('sl.ui')).boostGuard, false);

  // Sliders write the config, show the formatted value and save.
  const gap = sliderByLabel(app, 'boost gap');
  const duty = sliderByLabel(app, 'boost duty');
  const min = sliderByLabel(app, 'boost min size');
  assert.ok(gap && duty && min, 'the three boost sliders exist');
  assert.equal(gap.children[0].children[1].textContent, '260 px');
  assert.equal(duty.children[0].children[1].textContent, '34%');
  assert.equal(min.children[0].children[1].textContent, '320');
  gap.children[1].value = '420';
  for (const fn of gap.children[1].listeners.input || []) fn();
  duty.children[1].value = '55';
  for (const fn of duty.children[1].listeners.input || []) fn();
  min.children[1].value = '900';
  for (const fn of min.children[1].listeners.input || []) fn();
  assert.equal(CFG.boostSafe, 420);
  assert.equal(CFG.boostDuty, 0.55);
  assert.equal(CFG.boostMinSize, 900);
  assert.equal(gap.children[0].children[1].textContent, '420 px');
  assert.equal(duty.children[0].children[1].textContent, '55%');
  assert.equal(min.children[0].children[1].textContent, '900');
  const stored = JSON.parse(app.store.get('sl.ui'));
  assert.equal(stored.boostSafe, 420);
  assert.equal(stored.boostDuty, 0.55);
  assert.equal(stored.boostMinSize, 900);

  // Out-of-range stored values clamp on load; junk booleans fall back.
  const clamped = boot({ 'sl.ui': JSON.stringify({ boostSafe: 5000, boostDuty: 9, boostMinSize: 99999, boostGuard: 'nope', farmBoost: 1 }) });
  assert.equal(clamped.hook.CFG.boostSafe, 600);
  assert.equal(clamped.hook.CFG.boostDuty, 1);
  assert.equal(clamped.hook.CFG.boostMinSize, 5000);
  assert.equal(clamped.hook.CFG.boostGuard, true, 'a truthy non-false value keeps the guard on');
  assert.equal(clamped.hook.CFG.farmBoost, false, 'farm boost only turns on for a real true');

  // Reset defaults brings the boost settings back.
  const reset = panelBody(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(CFG.boostSafe, 260);
  assert.equal(CFG.boostDuty, 0.34);
  assert.equal(CFG.boostMinSize, 320);
  assert.equal(CFG.boostGuard, true);
  assert.equal(CFG.farmBoost, false);

  // Pill: shown only while the guard holds a boost with the row on.
  const pill = diagPill(app, 'boost guard');
  assert.ok(pill, 'the boost guard pill exists');
  S.boostHeld = true;
  app.hook.dbg.paint();
  assert.notEqual(pill.style.display, 'none');
  assert.equal(pill.className, 'warn');
  CFG.boostGuard = false;
  app.hook.dbg.paint();
  assert.equal(pill.style.display, 'none', 'the row switch hides the pill');
  CFG.boostGuard = true;
  S.boostHeld = false;
  app.hook.dbg.paint();
  assert.equal(pill.style.display, 'none');
});
