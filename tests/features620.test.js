'use strict';

// Round 6.20: run timeline bars in the history card and persistent session
// goal completion history in the session goal card.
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

function makeAudio() {
  const log = { contexts: 0, oscillators: [], resumed: 0 };
  class FakeAudioContext {
    constructor() {
      log.contexts += 1;
      this.state = 'suspended';
      this.currentTime = 1.5;
      this.destination = {};
    }
    resume() {
      log.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      const osc = { starts: [], stops: [], connected: 0, types: [], ramps: [] };
      log.oscillators.push(osc);
      return {
        type: '',
        frequency: {
          setValueAtTime(v, t) { osc.starts.push(t); osc.types.push(v); },
          exponentialRampToValueAtTime() { osc.ramps.push('freq'); },
        },
        connect() { osc.connected += 1; },
        start(t) { osc.starts.push(t); },
        stop(t) { osc.stops.push(t); },
      };
    }
    createGain() {
      const gain = { ramps: [] };
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() { gain.ramps.push('gain'); },
        },
        connect() {},
      };
    }
  }
  return { log, FakeAudioContext };
}

function boot(initialStore, withAudio) {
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
  const audio = makeAudio();
  if (withAudio !== false) window.AudioContext = audio.FakeAudioContext;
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
    store, window, audio, audioLog: audio.log,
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


test('6.20 source contract: run timeline and goal history exist and are exposed', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /const GOAL_KEY = "sl\.goalhist";/);
  assert.match(source, /function runTimeline\(list\) \{/);
  assert.match(source, /function readGoalHist\(\) \{/);
  assert.match(source, /function recordGoalDone\(mode, target, when\) \{/);
  assert.match(source, /function goalHistLine\(h, when\) \{/);
  assert.match(source, /const histBars = node\("div", "sob-runbars"\);/);
  assert.match(source, /const histLine = node\("div", "sob-runline"/);
  assert.match(source, /const sessGoalHist = node\("div", "sob-sgoal-hist"/);
  assert.match(source, /\.sob-runbars\{/);
  assert.match(source, /runTimeline: runTimeline, .*readGoalHist: readGoalHist/);
});

test('run timeline: bars oldest to newest, best marked, median honest, paints empty', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const tl = dbg.runTimeline([
    { len: 3000, ms: 60000, cause: 'wall', at: 4000 },
    { len: 1000, ms: 20000, cause: 'enemy', at: 3000 },
    { len: 2000, ms: 30000, cause: 'menu', at: 2000 },
  ]);
  assert.equal(tl.count, 3);
  assert.equal(tl.longest, 3000);
  assert.equal(tl.median, 2000);
  assert.deepEqual(tl.rows.map((r) => r.cause), ['menu', 'enemy', 'wall'], 'oldest input run comes first');
  assert.deepEqual(tl.rows.map((r) => r.len), [2000, 1000, 3000]);
  assert.deepEqual(tl.rows.map((r) => r.best), [false, false, true]);
  assert.equal(tl.rows[0].pct, 67);
  assert.equal(tl.rows[1].pct, 33);
  assert.equal(tl.rows[2].pct, 100);
  assert.equal(dbg.runTimeline([]).count, 0);
  assert.equal(dbg.runTimeline([{ len: 0, cause: 'enemy' }]).rows[0].pct, 0);
  assert.equal(dbg.runTimeline(null).count, 0);

  const body = panelBody(app);
  const bars = walk(body, 'sob-runbars')[0];
  const line = walk(body, 'sob-runline')[0];
  assert.ok(bars && line, 'the timeline strip sits under the history header');
  S.runsLog = [];
  app.paint();
  assert.equal(bars.children[0].textContent, 'no runs yet');
  assert.equal(line.textContent, 'last 0 runs');
  S.runsLog = [
    { len: 3000, ms: 60000, cause: 'wall', at: 4000 },
    { len: 1000, ms: 20000, cause: 'enemy', at: 3000 },
  ];
  app.paint();
  assert.equal(line.textContent, 'last 2 · longest 3,000 · median 2,000');
  assert.equal(bars.children.length, 2);
  assert.equal(bars.children[0].getAttribute('data-len'), '1000');
  assert.equal(bars.children[1].getAttribute('data-best'), 'true');
  assert.match(bars.children[1].title, /3,000/);
  assert.equal(bars.children[1].children[0].style.height, '100%');
});

test('goal history: reaching a goal records once per arm, persists, reads junk as zero', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const body = panelBody(app);
  const box = body.children.find((el) => el.className === 'sob-sgoal');
  const hist = walk(box, 'sob-sgoal-hist')[0];
  assert.ok(hist, 'the goal history line sits in the session goal card');
  assert.equal(hist.textContent, 'done 0');
  assert.equal(dbg.readGoalHist().count, 0);

  CFG.sessionGoal = true;
  CFG.goalMode = 'length';
  CFG.goalLen = 2000;
  const base = Date.now();
  S.size = 0;
  S.peak = 0;
  dbg.resetGoalState();
  S.size = 1500;
  S.peak = 1500;
  app.paint();
  assert.equal(dbg.readGoalHist().count, 0, 'below target records nothing');
  S.size = 2500;
  S.peak = 2500;
  app.paint();
  app.paint();
  const one = dbg.readGoalHist();
  assert.equal(one.count, 1, 'a reached goal counts once');
  assert.equal(JSON.parse(app.store.get('sl.goalhist')).count, 1, 'the count persists in localStorage');
  assert.equal(box.getAttribute('data-goal-done'), '1');
  assert.match(hist.textContent, /^done 1 · last length 2,000 · /);
  assert.equal(dbg.goalHistLine({ count: 0 }, base), 'done 0');
  assert.match(dbg.goalHistLine({ count: 2, lastAt: base, lastMode: 'time', lastTarget: 900000 }, base), /^done 2 · last time 15 min · \d\d:\d\d$/);

  // Reset re-arms the alert; the next reach adds another completion.
  dbg.resetGoalState();
  S.size = 9000;
  S.peak = 9000;
  app.paint();
  assert.equal(dbg.readGoalHist().count, 2, 'reset arms the goal again');
  assert.match(hist.textContent, /^done 2 · last length 2,000 · /);

  // Junk never crashes or invents a count.
  const junk = boot({ 'sl.goalhist': '{bad json' });
  assert.equal(junk.hook.dbg.readGoalHist().count, 0);
  assert.equal(junk.hook.dbg.goalHistLine(null, Date.now()), 'done 0');
  const neg = boot({ 'sl.goalhist': JSON.stringify({ count: -5, lastAt: 'x', lastMode: 'weird', lastTarget: 'z' }) });
  const ng = neg.hook.dbg.readGoalHist();
  assert.equal(ng.count, 0);
  assert.equal(ng.lastAt, 0);
  assert.equal(ng.lastMode, '');
  assert.equal(ng.lastTarget, 0);
});
