'use strict';

// Round 6.12: run history CSV export and the clearance steering slider.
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
    createElement: (tag) => {
      const el = makeElement(tag);
      if (tag === 'a') {
        const baseClick = el.click;
        el.click = function () {
          const blob = blobs.get(el.href);
          downloads.push({ name: el.download, type: blob && blob.type, text: blob ? blob.parts.join('') : '' });
          baseClick.call(el);
        };
      }
      return el;
    },
    addEventListener() {},
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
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
    store, window, downloads,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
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

test('run history CSV export and the clearance slider are part of the source contract', () => {
  assert.match(source, /const histCsv = node\("button", "sob-mini", "export csv"\);/);
  assert.match(source, /function runsCsv\(list\) \{/);
  assert.match(source, /function downloadText\(name, text, type\) \{/);
  assert.match(source, /downloadText\("slither-runs-" \+ dayKey\(\) \+ "\.csv", runsCsv\(S\.runsLog\), "text\/csv"\)/);
  assert.match(source, /const rows = \["cause,at,len,peak,ms"\];/);
  assert.match(source, /const sClear = slider\("clearance", 0, 240, 1, \(\) => CFG\.padExtra, \(v\) => \(CFG\.padExtra = v\), \(v\) => "\+" \+ Math\.round\(v\) \+ " px"\);/);
  assert.match(source, /num\("padExtra", 0, 240\);/);
  assert.match(source, /\[sCaution, sLook, sTurn, sClear, sKill, sHot\]\.forEach\(function \(s\) \{/);
  assert.match(source, /runsCsv: runsCsv, downloadText: downloadText/);
  assert.ok(source.includes('<b>f6</b> log'), 'the F6 JSON log stays untouched');
});

test('runsCsv writes a header plus one numeric row per run and tolerates junk', () => {
  const app = boot();
  const S = app.hook.S;
  const csv = app.hook.dbg.runsCsv;
  assert.equal(csv([]), 'cause,at,len,peak,ms\n', 'an empty history still has the header');
  assert.equal(csv(null), 'cause,at,len,peak,ms\n', 'a missing list is not a crash');

  S.runOpen = true;
  S.runStartAt = 1000;
  S.peak = 1400;
  app.hook.dbg.finishRun(2500, 'wall');
  const lines = csv(S.runsLog).split('\n');
  assert.equal(lines[0], 'cause,at,len,peak,ms');
  assert.match(lines[1], /^wall,\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z,1400,1400,1500$/);
  assert.equal(lines.length, 3, 'header, one run, trailing newline');

  const mixed = csv([
    { len: 10, ms: 5, cause: 'boss', at: 0 },
    { len: 'x', peak: 20, ms: -4, cause: 'menu', at: 'nope' },
    null,
  ]);
  const m = mixed.trim().split('\n');
  assert.equal(m[1], 'enemy,,10,10,5', 'unknown cause falls back to enemy, bad time is empty');
  assert.equal(m[2], 'menu,,0,20,0', 'negative durations clamp to zero and peak survives');
  assert.equal(m[3], 'enemy,,0,0,0', 'a null entry becomes a zero row, never a crash');
});

test('the export csv button downloads the saved runs as text/csv', () => {
  const app = boot();
  const S = app.hook.S;
  const body = panelBody(app);
  const histSec = body.children.find((el) => el.className === 'sob-sec' && /run history/.test(el.textContent));
  assert.ok(histSec, 'the run history section exists');
  const btn = histSec.children.find((b) => b.textContent === 'export csv');
  assert.ok(btn, 'the export csv button is in the run history section');
  assert.match(btn.title, /CSV/);

  S.runOpen = true;
  S.runStartAt = 0;
  S.peak = 900;
  app.hook.dbg.finishRun(2000, 'wall');
  assert.equal(JSON.parse(app.store.get('sl.runs')).length, 1, 'finishRun persisted the run');
  btn.click();
  assert.equal(app.downloads.length, 1, 'one download is triggered');
  assert.match(app.downloads[0].name, /^slither-runs-\d{8}\.csv$/, 'the file name carries the day key');
  assert.equal(app.downloads[0].type, 'text/csv');
  assert.match(app.downloads[0].text, /^cause,at,len,peak,ms\nwall,\d{4}-\d{2}-\d{2}T.*,900,900,2000\n$/);
  const saved = body.children.find((el) => el.className === 'sob-saved');
  assert.equal(saved.textContent, 'exported', 'the footer confirms the export');

  // With no saved runs the export is still a valid header-only file.
  S.runsLog = [];
  btn.click();
  assert.equal(app.downloads.length, 2);
  assert.equal(app.downloads[1].text, 'cause,at,len,peak,ms\n');
});

test('the clearance slider drives padExtra, saves it and widens the safety pad', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  const S = app.hook.S;
  const sl = sliderByLabel(app, 'clearance');
  assert.ok(sl, 'the clearance slider is in the panel');
  assert.equal(sl._input.type, 'range');
  assert.equal(sl._input.min, '0');
  assert.equal(sl._input.max, '240');
  assert.equal(sl._val.textContent, '+26 px', 'default pad is shown');
  assert.equal(CFG.padExtra, 26);

  S.rad = 14.5;
  S.speed = 0.32;
  S.lagging = false;
  S.fatigue = 0;
  const before = app.hook.dbg.ownPad();
  sl._input.value = '200';
  for (const fn of sl._input.listeners.input || []) fn();
  assert.equal(CFG.padExtra, 200);
  assert.equal(sl._val.textContent, '+200 px');
  assert.equal(JSON.parse(app.store.get('sl.ui')).padExtra, 200, 'the clearance is saved');
  assert.equal(CFG.preset, 'custom', 'a manual change marks the preset custom');
  const after = app.hook.dbg.ownPad();
  assert.ok(after > before, 'the safety pad grows with the clearance');
  assert.equal(after, 14.5 * 2 + 200, 'a wide clearance wins over the turn radius');
});

test('padExtra is clamped on load and the slider follows reset defaults', () => {
  const high = boot({ 'sl.ui': JSON.stringify({ padExtra: 9999 }) });
  assert.equal(high.hook.CFG.padExtra, 240, 'out-of-range clearance clamps to the slider top');
  const low = boot({ 'sl.ui': JSON.stringify({ padExtra: -50 }) });
  assert.equal(low.hook.CFG.padExtra, 0, 'negative clearance clamps to zero');

  const app = boot({ 'sl.ui': JSON.stringify({ padExtra: 120, preset: 'custom' }) });
  const sl = sliderByLabel(app, 'clearance');
  assert.equal(sl._val.textContent, '+120 px', 'a saved clearance shows on the slider');
  const body = panelBody(app);
  const reset = body.children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  reset.click();
  assert.equal(app.hook.CFG.padExtra, 26, 'reset defaults puts the clearance back');
  assert.equal(sl._val.textContent, '+26 px');
  assert.equal(sl._input.value, '26');
});
