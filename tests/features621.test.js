'use strict';

// Round 6.21: steer trace card. The planner records why it picked its heading
// (reason, turn, scored/rejected candidates, margin, danger, reward) and the
// panel paints the last decision plus a bounded mix of recent reasons.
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
  const navigator = { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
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
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function walk(root, cls, out) {
  out = out || [];
  (root.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}

test('6.21 source contract: steer trace helpers, card and dbg exports exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /function traceInfo\(raw\) \{/);
  assert.match(source, /function traceHeadline\(raw\) \{/);
  assert.match(source, /function traceMix\(log\) \{/);
  assert.match(source, /function recordTrace\(raw\) \{/);
  assert.match(source, /function resetTrace\(\) \{/);
  assert.match(source, /const traceSec = node\("div", "sob-sec", "steer trace"\);/);
  assert.match(source, /const traceBox = node\("div", "sob-trace"\);/);
  assert.match(source, /const traceWhy = node\("div", "sob-trace-why", "why \\u2014"\);/);
  assert.match(source, /const traceMixLine = node\("div", "sob-trace-mix", "recent \\u2014"\);/);
  assert.match(source, /traceInfo: traceInfo, traceHeadline: traceHeadline, traceMix: traceMix, recordTrace: recordTrace, resetTrace: resetTrace/);
});

test('trace helpers sanitize junk and paint the card plus recent mix', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  const body = panelBody(app);
  const box = walk(body, 'sob-trace')[0];
  const why = walk(body, 'sob-trace-why')[0];
  const mix = walk(body, 'sob-trace-mix')[0];
  assert.ok(box && why && mix, 'the steer trace card is mounted in the panel');
  app.paint();
  assert.equal(box.getAttribute('data-reason'), '');
  assert.equal(why.textContent, 'why \u2014');
  assert.equal(mix.textContent, 'recent \u2014');
  assert.equal(dbg.traceInfo(null).valid, false);
  assert.equal(dbg.traceHeadline(null), 'why \u2014');
  const junk = dbg.traceInfo({ reason: 'bogus', deg: 999, scored: -5, rejected: '3', margin: 'x', danger: NaN, reward: '7', wall: -2 });
  assert.equal(junk.reason, 'cruise');
  assert.equal(junk.deg, 180);
  assert.equal(junk.scored, 0);
  assert.equal(junk.rejected, 3);
  assert.equal(junk.margin, null);
  assert.equal(junk.danger, 0);
  assert.equal(junk.reward, 7);
  assert.equal(junk.wall, 0);
  assert.equal(dbg.traceInfo({ reason: 'escape', margin: null }).valid, true);
  assert.equal(dbg.traceHeadline({ reason: 'escape', deg: 12, rejected: 2 }), 'why escape \u00b7 +12\u00b0 \u00b7 2 rejected');
  assert.equal(dbg.traceHeadline({ reason: 'hold', deg: 0, rejected: 0 }), 'why hold \u00b7 hold \u00b7 0 rejected');
  assert.equal(dbg.traceMix([]), 'recent \u2014');
  assert.equal(dbg.traceMix(['escape', 'escape', 'hunt', 'bogus']), 'recent 4 \u00b7 escape 2 \u00b7 hunt 1 \u00b7 cruise 1');

  dbg.recordTrace({ reason: 'escape', deg: 12.4, scored: 15, rejected: 3, margin: 2.44, danger: 0.123, reward: 1.24, wall: 0.01, switch: true, locked: true });
  dbg.recordTrace({ reason: 'escape', deg: 11, scored: 16, rejected: 2, margin: 2.1, danger: 0.11, reward: 1.5, wall: 0, switch: true });
  dbg.recordTrace({ reason: 'hunt', deg: -4, scored: 20, rejected: 1, margin: 1.2, danger: 0.1, reward: 2, wall: 0, switch: true });
  assert.deepEqual(Array.from(S.traceLog), ['escape', 'hunt'], 'the mix records reason changes, not every frame');
  app.paint();
  assert.equal(box.getAttribute('data-reason'), 'hunt');
  assert.equal(box.getAttribute('data-deg'), '-4');
  assert.equal(box.getAttribute('data-scored'), '20');
  assert.equal(box.getAttribute('data-rejected'), '1');
  assert.equal(why.textContent, 'why hunt \u00b7 -4\u00b0 \u00b7 1 rejected');
  const cells = box.children.map((c) => [c.children[0].textContent, c.children[1].textContent]);
  assert.deepEqual(cells, [['margin', '+1.2'], ['danger', '0.10'], ['scored', '20/21'], ['reward', '2.0']]);
  assert.equal(mix.textContent, 'recent 2 \u00b7 escape 1 \u00b7 hunt 1');

  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('steer trace'));
  assert.ok(sec, 'the steer trace section header exists');
  const reset = sec.children.find((c) => c.textContent === 'reset trace');
  assert.ok(reset, 'reset trace sits in the section header');
  reset.click();
  assert.equal(S.trace, null);
  assert.deepEqual(Array.from(S.traceLog), []);
  assert.equal(box.getAttribute('data-reason'), '');
  assert.equal(why.textContent, 'why \u2014');
  assert.equal(mix.textContent, 'recent \u2014');
});

test('planner records a trace for the anti-stuck hold and normal plans', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.enabled = false;
  CFG.antiStuck = true;
  S.alive = true;
  S.wakeAt = 0;
  S.x = 300;
  S.y = 0;
  S.speed = 0.32;
  S.cursor = 0;
  S.want = 0;
  S.heads = [];
  S.prey = null;
  S.escDir = null;
  S.escAt = 0;
  S.roam = null;
  S.bait = false;
  S.cluster = null;
  S.huntTip = null;
  S.shieldUntil = 0;
  S.stuck = true;
  S.stuckDir = 1;
  S.stuckUntil = Date.now() + 10000;
  dbg.grid.clear();
  dbg.foodGrid.clear();
  dbg.plan();
  const tr = S.trace;
  assert.ok(tr && tr.valid, 'plan() records a valid trace');
  assert.equal(tr.reason, 'anti-stuck');
  assert.equal(tr.switch, true);
  assert.equal(tr.locked, true);
  assert.equal(tr.deg, 57, 'the heading is the committed anti-stuck turn in degrees');
  assert.ok(tr.scored >= 0 && tr.rejected >= 0, 'counts are bounded non-negative numbers');
  app.paint();
  const body = panelBody(app);
  const box = walk(body, 'sob-trace')[0];
  const why = walk(body, 'sob-trace-why')[0];
  assert.equal(box.getAttribute('data-reason'), 'anti-stuck');
  assert.match(why.textContent, /^why anti-stuck \u00b7 \+57\u00b0 \u00b7 \d+ rejected$/);

  // A normal plan still records a valid reason and resets the anti-stuck flag.
  S.stuck = false;
  S.stuckUntil = 0;
  dbg.plan();
  assert.ok(S.trace && S.trace.valid);
  assert.notEqual(S.trace.reason, 'anti-stuck');
});
