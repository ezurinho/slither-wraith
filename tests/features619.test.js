'use strict';

// Round 6.19: opt-in sound cues (death, goal, danger) synthesized with the Web
// Audio API and no audio files, plus a measured ETA line on the session goal.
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

test('6.19 source contract: sound cues and goal eta exist and are exposed', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /sound: false,/);
  assert.match(source, /soundVol: 0\.5,/);
  assert.match(source, /const SOUND_CUES = \{/);
  assert.match(source, /function cueTones\(name\) \{/);
  assert.match(source, /function playCue\(name, force\) \{/);
  assert.match(source, /function goalEta\(hist, target, current, mode\) \{/);
  assert.match(source, /const rSound = checkRow\("sound cues"/);
  assert.match(source, /const soundTest = node\("button", "sob-mini", "test sound"\);/);
  assert.match(source, /const sSoundVol = slider\("cue volume"/);
  assert.match(source, /const sessGoalEta = node\("div", "sob-sgoal-eta", "eta \\u2014"\);/);
  assert.match(source, /playCue\("goal"\);/);
  assert.match(source, /playCue\("death"\);/);
  assert.match(source, /playCue\("danger"\);/);
  assert.match(source, /cueTones: cueTones, playCue: playCue, goalEta: goalEta/);
  assert.match(source, /\.sob-sgoal-eta\{/);
});

test('sound cues: off by default, row saves, cues schedule oscillators lazily', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  assert.equal(CFG.sound, false);
  assert.equal(CFG.soundVol, 0.5);

  // Tone definitions are short, positive and copy-safe.
  assert.deepEqual(JSON.parse(JSON.stringify(dbg.cueTones('goal'))), [[520, 0, 0.1], [780, 0.1, 0.18]]);
  assert.equal(dbg.cueTones('nope'), null);
  const copy = dbg.cueTones('death');
  copy[0][0] = 1;
  assert.equal(dbg.cueTones('death')[0][0], 440, 'cueTones returns copies');

  // Toggle off: playCue is silent and never creates an AudioContext.
  assert.equal(dbg.playCue('goal'), false);
  assert.equal(app.audioLog.contexts, 0);

  // The row in the panel turns it on and saves the choice.
  const body = panelBody(app);
  const row = body.children.find(
    (el) => el.className === 'sob-row' && el.children.some((c) => /sound cues/.test(c.textContent))
  );
  assert.ok(row, 'the sound cues row sits in the play section');
  row._box.checked = true;
  row._box.listeners.change.forEach((fn) => fn());
  assert.equal(CFG.sound, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).sound, true);

  // First cue creates one AudioContext, resumes it and schedules two tones.
  assert.equal(dbg.playCue('goal'), true);
  assert.equal(app.audioLog.contexts, 1);
  assert.equal(app.audioLog.resumed, 1);
  assert.equal(app.audioLog.oscillators.length, 2);
  assert.equal(app.audioLog.oscillators[0].stops.length, 1);
  assert.ok(app.audioLog.oscillators[0].stops[0] > app.audioLog.oscillators[0].starts[0]);
  // A second cue reuses the same context.
  assert.equal(dbg.playCue('danger'), true);
  assert.equal(app.audioLog.contexts, 1);
  assert.equal(app.audioLog.oscillators.length, 3);

  // Volume slider drives soundVol, clamps and re-fires through syncPanel.
  const vol = body.children.find(
    (el) => el.className === 'sob-slider' && el.children[0].children.some((c) => c.textContent === 'cue volume')
  );
  assert.ok(vol, 'the cue volume slider exists');
  vol._input.value = '80';
  vol._input.listeners.input.forEach((fn) => fn());
  assert.equal(CFG.soundVol, 0.8);
  assert.equal(JSON.parse(app.store.get('sl.ui')).soundVol, 0.8);
  assert.equal(vol._val.textContent, '80%');
  vol._input.value = '100';
  vol._input.listeners.input.forEach((fn) => fn());
  assert.equal(CFG.soundVol, 1);
  assert.equal(vol._input.min, '0');
  assert.equal(vol._input.max, '100');
  assert.equal(vol._input.step, '5');

  // Junk values through import clamp instead of poisoning the config.
  assert.equal(dbg.importCfg(JSON.stringify({ sound: 'yes', soundVol: 'loud' })), true);
  assert.equal(CFG.sound, false, 'only a real true turns the cues on');
  assert.equal(CFG.soundVol, 0.5, 'junk volume falls back to the default');
  assert.equal(dbg.importCfg(JSON.stringify({ sound: true, soundVol: 4 })), true);
  assert.equal(CFG.sound, true);
  assert.equal(CFG.soundVol, 1);

  // The panel test button plays a cue even while the toggle is off.
  const sec = body.children.find(
    (el) => el.className === 'sob-sec' && el.children.some((c) => c.textContent === 'test sound')
  );
  const btn = sec && sec.children.find((c) => c.textContent === 'test sound');
  assert.ok(btn, 'test sound sits in the play header');
  const before = app.audioLog.oscillators.length;
  CFG.sound = false;
  btn.click();
  assert.equal(app.audioLog.oscillators.length, before + 2, 'test button forces the cue');
  const saved = body.children.find((el) => el.className === 'sob-saved');
  assert.equal(saved.textContent, 'cue played');

  // Without a Web Audio constructor the cue fails quietly, never throws.
  const bare = boot({}, false);
  bare.hook.CFG.sound = true;
  assert.equal(bare.hook.dbg.playCue('death'), false);
});

test('sound cues fire on death, goal and closing danger with a cooldown', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.sound = true;

  // Death: finishing a run fires the death cue.
  S.runOpen = true;
  S.peak = 1234;
  S.x = 100;
  S.y = 200;
  S.kills = 1;
  S.runStartAt = Date.now() - 5000;
  assert.equal(dbg.finishRun(Date.now(), 'enemy'), true);
  assert.equal(app.audioLog.oscillators.length, 2, 'death cue has two tones');
  assert.ok(S.cueAt.death, 'the death cue time is recorded');

  // Goal: the one-shot goal alert fires the rising cue.
  const beforeGoal = app.audioLog.oscillators.length;
  dbg.showGoalAlert();
  assert.equal(app.audioLog.oscillators.length, beforeGoal + 2, 'goal cue has two tones');

  // Danger: only on the edge into closing and not within the 3 s cooldown.
  S.heads = [{ d: 180 }];
  S.headsAt = Date.now();
  dbg.setNearRate(60);
  const beforeDanger = app.audioLog.oscillators.length;
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 1, 'closing danger fires one tick');
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 1, 'held danger does not re-fire');
  dbg.setNearRate(0);
  app.paint();
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 1, 'not closing stays silent');
  dbg.setNearRate(60);
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 1, 'cooldown holds the next tick back');
  S.cueAt.danger = Date.now() - 3500;
  S.nearCue = false;
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 2, 'after the cooldown closing fires again');
  // With the toggle off nothing fires.
  CFG.sound = false;
  S.nearCue = false;
  S.cueAt.danger = 0;
  app.paint();
  assert.equal(app.audioLog.oscillators.length, beforeDanger + 2);
});

test('goal eta: honest measured estimate in length and time mode', () => {
  const app = boot();
  const { goalEta } = app.hook.dbg;

  // Length goal: needs eight samples (14 s) and a positive gain.
  assert.equal(goalEta([], 5000, 0, 'length'), 'eta \u2014');
  assert.equal(goalEta([100, 200, 300, 400, 500, 600, 700], 5000, 700, 'length'), 'eta \u2014');
  const hist = [100, 200, 300, 400, 500, 600, 700, 800];
  // 700 over 7 * 2 s = 50 per second; 4200 left -> 84 s.
  assert.equal(goalEta(hist, 5000, 800, 'length'), 'eta 1:24 \u00b7 50/s');
  assert.equal(goalEta(hist, 800, 800, 'length'), 'eta 0:00');
  assert.equal(goalEta([800, 700, 600, 500, 400, 300, 200, 100], 5000, 100, 'length'), 'eta \u2014');
  assert.equal(goalEta([100, 100, 100, 100, 100, 100, 100, 100], 5000, 100, 'length'), 'eta \u2014');
  assert.equal(goalEta(null, 5000, 100, 'length'), 'eta \u2014');

  // Time goal: simply the remaining clock.
  assert.equal(goalEta([], 900000, 300000, 'time'), 'eta 10:00');
  assert.equal(goalEta([], 900000, 900000, 'time'), 'eta 0:00');

  // The card paints it: length growth from the real S.hist, and off resets it.
  const S = app.hook.S;
  const body = panelBody(app);
  const box = body.children.find((el) => el.className === 'sob-sgoal');
  const eta = walk(box, 'sob-sgoal-eta')[0];
  assert.ok(eta, 'the eta line sits in the session goal card');
  S.size = 1000;
  S.peak = 1000;
  S.hist = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700];
  app.paint();
  // 700 gain over 14 s = 50/s, 4000 left -> 80 s.
  assert.equal(eta.textContent, 'eta 1:20 \u00b7 50/s');
  assert.equal(box.getAttribute('data-current'), '1000');
  const row = body.children.find(
    (el) => el.className === 'sob-row' && el.children.some((c) => /session goal/.test(c.textContent))
  );
  row._box.checked = false;
  row._box.listeners.change.forEach((fn) => fn());
  app.paint();
  assert.equal(eta.textContent, 'eta \u2014');
  row._box.checked = true;
  row._box.listeners.change.forEach((fn) => fn());
  app.paint();
  // Re-arming resets the goal base to the current size, so the 5,000 target is
  // 5,000 away again: 5,000 / 50 per second = 100 s.
  assert.equal(box.getAttribute('data-current'), '0');
  assert.equal(eta.textContent, 'eta 1:40 \u00b7 50/s');
});
