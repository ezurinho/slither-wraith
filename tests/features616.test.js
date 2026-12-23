'use strict';

// Round 6.16: kill counter (session and lifetime, persisted) with a death recap
// card that slides in when a life ends, the last-death mark on the radar, and
// the panel position saved across reloads.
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
    _calls: null,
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
        set fillStyle(v) {},
        set strokeStyle(v) {},
        set lineWidth(v) {},
        set globalAlpha(v) {},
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
  return {
    store, window,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    recap: find('sob-recap'),
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}

const OWN_PTS = [{ xx: 4000, yy: 4000, r: 14 }];
const makeSelf = () => ({ xx: 4000, yy: 4000, sc: 1, sct: 120, wang: 0, pts: OWN_PTS });
const makeSnake = (x, y) => ({ xx: x, yy: y, sc: 1, wang: 0, pts: [{ xx: x, yy: y, r: 14 }] });
const view = (self, snakes) => ({ self, snakes, foods: [], foodCount: 0 });

test('6.16 source contract: kill credit, recap, radar mark and panel position exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /const PANEL_KEY = "sl\.panel";/);
  assert.match(source, /function ownHitAt\(x, y, extra\) \{/);
  assert.match(source, /function recordKill\(t\) \{/);
  assert.match(source, /function showRecap\(rec\) \{/);
  assert.match(source, /function hideRecap\(\) \{/);
  assert.match(source, /function readPanelPos\(\) \{/);
  assert.match(source, /function writePanelPos\(left, top\) \{/);
  assert.match(source, /const recap = node\("div", "sob sob-recap"\);/);
  assert.match(source, /\.sob-recap\{left:50%;margin-left:-136px;bottom:16px;width:272px;/);
  assert.match(source, /if \(!hasKills && S\.alive && S\.runOpen && !killed\.has\(e\.s\) && ownHitAt\(e\.x, e\.y, e\.rad\)\) \{/);
  assert.match(source, /S\.deathSpot = \{ x: S\.x, y: S\.y \};/);
  assert.match(source, /if \(S\.deathSpot && isFinite\(S\.deathSpot\.x\) && isFinite\(S\.deathSpot\.y\)\) \{/);
  assert.match(source, /const runKills = runCell\("kills"\);/);
  assert.match(source, /const lifeKills = lifeCell\("kills"\);/);
  assert.match(source, /window\.addEventListener\("resize", applyPanelPos\);/);
  assert.match(source, /applyPanelPos\(\);/);
  assert.match(source, /perceive: perceive, ownHitAt: ownHitAt, recordKill: recordKill, showRecap: showRecap, hideRecap: hideRecap, readPanelPos: readPanelPos, writePanelPos: writePanelPos/);
});

test('kill credit: an enemy that vanishes on the body counts once and far deaths do not', () => {
  const app = boot();
  const S = app.hook.S;
  const { perceive, recordKill } = app.hook.dbg;
  const self = makeSelf();
  app.window.slither = self;
  app.window.playing = true;
  S.alive = true;
  S.runOpen = true;
  const enemy = makeSnake(4006, 4000);
  perceive(view(self, [self, enemy]));
  assert.equal(S.kills, 0, 'a living enemy is not a kill');
  // The enemy disappears with its last sample on the head: one kill.
  perceive(view(self, [self]));
  assert.equal(S.kills, 1);
  assert.equal(S.killSession, 1);
  assert.equal(S.life.kills, 1);
  assert.equal(JSON.parse(app.store.get('sl.life')).kills, 1, 'the lifetime kill is persisted');
  perceive(view(self, [self]));
  assert.equal(S.kills, 1, 'a vanished enemy is never counted twice');

  // A dead-flagged body that stays in the list counts once as well.
  const body = makeSnake(4004, 4004);
  perceive(view(self, [self, body]));
  body.dead = true;
  perceive(view(self, [self, body]));
  assert.equal(S.kills, 2, 'a dead flag on the body is a kill');
  perceive(view(self, [self, body]));
  assert.equal(S.kills, 2, 'the lingering body is not counted again');

  // A death far from the body (hotspot only) is not a kill.
  const far = makeSnake(5000, 4000);
  perceive(view(self, [self, far]));
  assert.equal(S.kills, 2);
  app.hook.dbg.perceive(view(self, [self]));
  assert.equal(S.kills, 2, 'a death 1,000 px away does not credit a kill');

  // A dead snake can never credit while the run is closed.
  S.runOpen = false;
  const last = makeSnake(4000, 4000);
  perceive(view(self, [self, last]));
  perceive(view(self, [self]));
  assert.equal(S.kills, 2);
  // recordKill is guarded against junk in the saved life.
  S.life.kills = 'oops';
  recordKill(0);
  assert.equal(S.life.kills, 1, 'a junk kill count becomes a number');
});

test('death recap shows the last life, marks a new best and fades on click', () => {
  const app = boot();
  const S = app.hook.S;
  assert.ok(app.recap, 'the recap root mounts');
  assert.equal(app.recap.className, 'sob sob-recap');
  assert.equal(app.recap.dataset.open, 'false');
  S.x = 100;
  S.y = 200;
  S.alive = true;
  S.runOpen = true;
  S.runStartAt = 1000;
  S.peak = 1200;
  app.hook.dbg.recordKill(0);
  app.hook.dbg.recordKill(0);
  app.hook.dbg.finishRun(5000, 'wall');
  assert.equal(app.recap.className, 'sob sob-recap on');
  assert.equal(app.recap.dataset.open, 'true');
  assert.equal(app.recap.dataset.cause, 'wall');
  assert.equal(app.recap.dataset.theme, 'carbon');
  const head = app.recap.children[0];
  assert.equal(head.children[1].textContent, 'died \u00b7 wall');
  assert.equal(head.children[2].style.display, '', 'a first life above zero shows new best');
  const grid = app.recap.children[1];
  assert.deepEqual(grid.children.map((c) => c.children[1].textContent), ['1,200', '1,200', '2', '0:04']);
  assert.deepEqual(JSON.parse(JSON.stringify(S.deathSpot)), { x: 100, y: 200 }, 'the death position is kept for the radar');
  app.paint();
  const body = panelBody(app);
  const lifeBox = body.children.find((el) => el.className === 'sob-life');
  assert.deepEqual(lifeBox.children.map((c) => c.children[1].textContent), ['1,200', '1', '0:04', '2']);
  const runsBox = body.children.find((el) => el.className === 'sob-runs');
  assert.equal(runsBox.children[3].children[1].textContent, '2', 'session kills are painted');
  app.recap.click();
  assert.equal(app.recap.className, 'sob sob-recap');
  assert.equal(app.recap.dataset.open, 'false');

  // A shorter second life does not claim a new best.
  S.alive = true;
  S.runOpen = true;
  S.runStartAt = 6000;
  S.peak = 400;
  app.hook.dbg.finishRun(8000, 'menu');
  assert.equal(app.recap.children[0].children[1].textContent, 'ended \u00b7 menu');
  assert.equal(app.recap.children[0].children[2].style.display, 'none');

  // reset lifetime clears the kills; reset runs clears the session kills.
  const lifeSec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset lifetime/.test(c.textContent)));
  lifeSec.children[0].click();
  assert.equal(S.life.kills, 0);
  app.paint();
  assert.equal(lifeBox.children[3].children[1].textContent, '0');
  const runSec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset runs/.test(c.textContent)));
  runSec.children[0].click();
  app.paint();
  assert.equal(runsBox.children[3].children[1].textContent, '0');
  // Old saves without a kill count load as zero.
  const old = boot({ 'sl.life': JSON.stringify({ runs: 7, best: 2400, ms: 305000 }) });
  assert.equal(old.hook.S.life.kills, 0);
  assert.equal(JSON.parse(app.hook.dbg.statsJson([], S.life, null, 0)).lifetime.kills, 0);
});

test('the radar draws the death mark only while the spot is inside the window', () => {
  const app = boot();
  const S = app.hook.S;
  const radar = app.hud.children.find((el) => el.className.includes('sob-radar'));
  S.x = 1000;
  S.y = 1000;
  S.cursor = 0;
  const strokes = () => radar._calls.filter((c) => c[0] === 'stroke').length;
  S.deathSpot = null;
  app.paint();
  const base = strokes();
  S.deathSpot = { x: 1050, y: 1000 };
  app.paint();
  const nearDelta = strokes() - base;
  S.deathSpot = { x: 9000, y: 9000 };
  app.paint();
  const farDelta = strokes() - base - nearDelta;
  assert.ok(nearDelta > 0, 'a red cross is stroked for the nearby death spot');
  // Each paint already strokes the radar ring, the crosshair and the warning
  // ring; the far spot adds none of its own on top.
  const one = (() => { const a = strokes(); app.paint(); return strokes() - a; })();
  assert.equal(farDelta, one, 'a death spot outside the radar span draws nothing');
});

test('the panel position is saved on drag, restored on reload and clamped', () => {
  const app = boot();
  const head = app.panel.children[0];
  head.listeners.pointerdown.forEach((fn) => fn({ clientX: 10, clientY: 10, pointerId: 1, target: null }));
  head.listeners.pointermove.forEach((fn) => fn({ clientX: 70, clientY: 40 }));
  assert.equal(app.panel.style.left, '60px');
  assert.equal(app.panel.style.top, '30px');
  assert.equal(app.panel.style.right, 'auto');
  head.listeners.pointerup.forEach((fn) => fn({}));
  assert.deepEqual(JSON.parse(app.store.get('sl.panel')), { left: 60, top: 30 });

  const restored = boot({ 'sl.panel': JSON.stringify({ left: 60, top: 30 }) });
  assert.equal(restored.panel.style.left, '60px');
  assert.equal(restored.panel.style.top, '30px');
  assert.equal(restored.panel.style.right, 'auto');

  const clamped = boot({ 'sl.panel': JSON.stringify({ left: 5000, top: 5000 }) });
  assert.equal(clamped.panel.style.left, '978px', 'the panel is pulled back inside a 1280 viewport');
  assert.equal(clamped.panel.style.top, '752px', 'the header stays reachable');

  const junk = boot({ 'sl.panel': JSON.stringify({ left: 'x', top: null }) });
  assert.equal(junk.panel.style.left, undefined, 'junk falls back to the default dock');
  assert.equal(boot({ 'sl.panel': '{bad' }).panel.style.left, undefined);
});
