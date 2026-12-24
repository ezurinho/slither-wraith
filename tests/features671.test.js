'use strict';

// Round 6.71: UI pass. Simple mode keeps only the essentials, the panel gets
// bigger touch targets, a real checkbox and slider, a sticky footer that never
// clips, and hover feedback only on hover devices. Offline stub DOM tests.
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
const css = source.slice(source.indexOf('const CSS = `'), source.indexOf('const styleEl = document.createElement("style")'));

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

function rowByLabel(app, label) {
  return body(app).children.find((el) => el && el._box && el.children.some((c) => c.textContent === label));
}

function sliderByName(app, name) {
  return body(app).children.find((el) => el && el.className === 'sob-slider' && el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === name);
}

function hasClass(el, cls) {
  return String(el.className).split(' ').includes(cls);
}

test('the userscript carries ' + VERSION + ' and the round 6.71 UI pass', () => {
  assert.equal(VERSION, '6.71.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /Simple mode keeps the essentials: start\/stop, presets, full auto, loop/);
  assert.match(css, /\/\* 6\.71 UI pass:/);
  assert.match(source, /rRestart, rReconnect, rChampion, rChampionMsg, rBg, rAwake, rRadar/);
  assert.match(source, /rMinimap, runRate, runSurvive, runKpm, runBoost, runLoop, runFps, runTilt, runPace, runBudget, rWarn/);
  assert.match(source, /rAutoLow, rNet, rStuck/);
});

test('simple mode keeps only the essentials and hides the rest', () => {
  const app = boot();
  assert.equal(app.panel.dataset.mode, 'simple');
  const kids = body(app).children;
  for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
    const row = rowByLabel(app, label);
    assert.ok(row, label + ' row exists');
    assert.equal(row.getAttribute('data-adv'), '1', label + ' is advanced only');
    assert.equal(row.getAttribute('data-tab'), 'play', label + ' stays on the play tab');
  }
  for (const cls of ['sob-rate', 'sob-survive', 'sob-kpm', 'sob-boost', 'sob-loop', 'sob-fpsrow', 'sob-tilt', 'sob-pace', 'sob-budget']) {
    const line = kids.find((el) => hasClass(el, cls));
    assert.ok(line, cls + ' line exists');
    assert.equal(line.getAttribute('data-adv'), '1', cls + ' is advanced only');
    assert.equal(line.getAttribute('data-tab'), 'stats', cls + ' stays on the stats tab');
  }
  for (const label of ['full auto', 'tilt guard', 'stop at champion']) {
    const row = rowByLabel(app, label);
    assert.ok(row, label + ' row exists');
    assert.equal(row.getAttribute('data-adv'), undefined, label + ' stays in simple mode');
    assert.equal(row.getAttribute('data-tab'), 'play', label + ' stays on the play tab');
  }
  for (const name of ['loop cap', 'tilt limit']) {
    const sl = sliderByName(app, name);
    assert.ok(sl, name + ' slider exists');
    assert.equal(sl.getAttribute('data-adv'), undefined, name + ' slider stays in simple mode');
    assert.equal(sl.getAttribute('data-tab'), 'play');
  }
  const careful = sliderByName(app, 'careful');
  assert.ok(careful, 'the careful slider exists');
  assert.equal(careful.getAttribute('data-adv'), '1', 'tuning sliders are advanced only');
  for (const cls of ['sob-runs', 'sob-sesscard', 'sob-goals', 'sob-daykills', 'sob-bars', 'sob-week', 'sob-diag', 'sob-foot', 'sob-pick']) {
    const el = kids.find((x) => hasClass(x, cls));
    assert.ok(el, cls + ' exists');
    assert.equal(el.getAttribute('data-adv'), undefined, cls + ' stays in simple mode');
  }
  const sec = (title) => kids.find((el) => el.className === 'sob-sec' && el.textContent.startsWith(title));
  for (const title of ['session', 'today', 'weekly recap']) {
    assert.ok(sec(title), title + ' section exists');
    assert.equal(sec(title).getAttribute('data-adv'), undefined, title + ' stays in simple mode');
  }
  const adv = kids.filter((el) => el.getAttribute && el.getAttribute('data-adv') === '1');
  assert.ok(adv.length >= 50, 'advanced nodes are marked: ' + adv.length);
});

test('advanced mode shows the moved rows on their tabs', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  assert.equal(app.panel.dataset.mode, 'advanced');
  for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
    const row = rowByLabel(app, label);
    assert.equal(row.getAttribute('data-adv'), '1', label + ' is advanced only');
    assert.equal(row.getAttribute('data-tab'), 'play', label + ' is on the play tab');
  }
  const budget = body(app).children.find((el) => hasClass(el, 'sob-budget'));
  assert.equal(budget.getAttribute('data-tab'), 'stats', 'the budget line is on the stats tab');
  assert.equal(budget.getAttribute('data-adv'), '1');
});

test('the checkbox is a real 18 px box with a check mark in both themes', () => {
  assert.match(css, /\.sob-check\{-webkit-appearance:none;appearance:none;width:18px;height:18px;padding:0;margin:0;flex:0 0 auto;border:1\.5px solid var\(--dim\);border-radius:6px;background:var\(--bg\);cursor:pointer;transition:transform 140ms ease\}/);
  assert.match(css, /\.sob-check:checked\{border-color:var\(--acc\);background:var\(--acc\) url\("data:image\/svg\+xml,/);
  assert.match(css, /stroke='%2306140d'/);
  assert.match(css, /\.sob\[data-theme="light"\] \.sob-check:checked\{background-image:url\("data:image\/svg\+xml,[^"]*stroke='%23ffffff'/);
  assert.match(css, /\.sob-check:hover\{border-color:var\(--acc\)\}/);
  assert.match(css, /\.sob-check:active\{transform:scale\(\.94\)\}/);
  assert.ok(!/\.sob-check\{[^}]*transition:[^}]*background/.test(css), 'the checkbox only animates transform');
  const app = boot();
  const box = rowByLabel(app, 'full auto')._box;
  assert.equal(box.className, 'sob-check');
  assert.equal(box.type, 'checkbox');
});

test('the sliders get a 16 px thumb, a visible track and a focus ring', () => {
  assert.match(css, /\.sob input\[type=range\]\{height:26px\}/);
  assert.match(css, /\.sob input\[type=range\]::-webkit-slider-runnable-track\{height:4px;border-radius:999px;background:var\(--line-2\)\}/);
  assert.match(css, /\.sob input\[type=range\]::-webkit-slider-thumb\{width:16px;height:16px;margin-top:-6px;border:2px solid var\(--bg\);border-radius:50%;background:var\(--acc\);box-shadow:0 0 0 1px var\(--acc-line\),0 0 0 4px var\(--acc-bg\);transition:transform 140ms ease\}/);
  assert.match(css, /\.sob input\[type=range\]:hover::-webkit-slider-thumb\{transform:scale\(1\.08\)\}/);
  assert.match(css, /\.sob input\[type=range\]:focus-visible::-webkit-slider-thumb\{box-shadow:0 0 0 2px var\(--bg\),0 0 0 4px var\(--acc\)\}/);
  assert.match(css, /\.sob input\[type=range\]::-moz-range-thumb\{width:16px;height:16px;border:2px solid var\(--bg\);border-radius:50%;background:var\(--acc\)/);
});

test('the footer sticks at the bottom without clipping and the sheet is wider on desktop', () => {
  assert.match(css, /\.sob-body\{padding-bottom:0\}/);
  assert.match(css, /\.sob-foot\{margin:16px -16px 0;padding:10px 16px 14px;bottom:0;font-size:10\.5px;line-height:1\.75\}/);
  const footBottomRules = (css.match(/\.sob-foot\{[^}]*\}/g) || []).filter((r) => /bottom:/.test(r));
  assert.ok(footBottomRules.length >= 2, 'the footer bottom rules exist');
  assert.match(footBottomRules[footBottomRules.length - 1], /bottom:0/, 'the last footer bottom rule sticks at the bottom');
  assert.ok(!/bottom:-/.test(footBottomRules[footBottomRules.length - 1]), 'the last footer bottom rule has no negative bottom');
  assert.match(css, /@media \(max-width:560px\)\{\s*\.sob-foot\{margin:12px -14px 0;padding:8px 14px 12px\}\s*\}/);
  assert.match(css, /@media \(min-width:561px\)\{\s*\.sob-panel\{width:320px\}\s*\.sob-hud\{width:248px\}/);
  assert.match(css, /\.sob-body\{padding:14px 16px 16px;max-height:calc\(100vh - 76px\)\}/);
  assert.ok(!/\.sob-panel\{width:320px\}/.test(css.slice(0, css.indexOf('@media (min-width:561px)'))), 'the 320 px width is desktop only');
});

test('every control has a bigger touch target', () => {
  assert.match(css, /\.sob-btn\{min-height:42px;padding:11px 14px;font-size:13px;border-radius:var\(--r-3\)\}/);
  assert.match(css, /\.sob-btn\.ghost,\.sob-btn\.armed\{min-height:32px;padding:6px 12px;font-size:12px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-btn:active\{transform:scale\(\.97\)\}/);
  assert.match(css, /\.sob-mini\{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:24px;padding:3px 9px;font-size:11px;border-radius:var\(--r-1\)\}/);
  assert.match(css, /\.sob-srv\{min-height:32px;margin:4px 0;padding:6px 9px;font-size:11px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-tab\{min-height:34px;padding:8px 4px;font-size:11\.5px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-theme,\.sob-mode\{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:26px;padding:4px 10px;font-size:11px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-x\{width:28px;height:28px;font-size:17px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-search\{min-height:30px;padding:6px 9px;font-size:11\.5px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-row\{min-height:36px;margin:2px -8px;padding:6px 8px;gap:10px;border-radius:9px\}/);
  assert.match(css, /\.sob-seg button\{min-height:32px;padding:7px 8px;font-size:12px;border-radius:var\(--r-1\)\}/);
  assert.match(css, /\.sob-srv-row input,\.sob-name-row input,\.sob-champ-row input\{min-height:28px;padding:5px 8px;font-size:11\.5px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-keybox\{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px\}/);
  assert.match(css, /\.sob-key-btn\{min-width:56px;min-height:24px;padding:2px 8px;font-size:10\.5px\}/);
  assert.match(css, /\.sob-filter\{min-height:28px;padding:5px 0;font-size:11px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-sgoal-mode\{min-height:28px;padding:4px 10px;font-size:11px;border-radius:var\(--r-2\)\}/);
  assert.match(css, /\.sob-pick button\{min-height:30px;padding:6px 8px;font-size:11px;border-radius:var\(--r-2\)\}/);
});

test('the header shows the accent dot, the mode state and the sub headers get a rail', () => {
  assert.match(css, /\.sob-theme::before\{content:"";width:8px;height:8px;border-radius:50%;background:var\(--acc\);box-shadow:0 0 0 2px var\(--acc-bg\);flex:0 0 auto\}/);
  assert.match(css, /\.sob-panel\[data-mode="advanced"\] \.sob-mode\{color:var\(--acc-2\);border-color:var\(--acc-line\);background:var\(--acc-bg\)\}/);
  assert.match(css, /\.sob-sub\{margin:12px 0 4px;padding-left:8px;border-left:2px solid var\(--line-2\);font-size:10\.5px;font-weight:700;letter-spacing:\.06em\}/);
  assert.match(css, /\.sob-title\{font-size:13px\}/);
  assert.match(css, /\.sob-head\{padding:12px 14px;gap:8px;min-height:48px\}/);
});

test('empty states are centered and the new pass keeps motion and hover rules', () => {
  assert.match(css, /\.sob-hist \.empty\{padding:10px;font-size:11px;text-align:center;color:var\(--mut\)\}/);
  assert.match(css, /\.sob-rbar-empty\{flex:1;text-align:center;font-size:11px;line-height:28px;color:var\(--mut\)\}/);
  assert.match(css, /\.sob-runs span,\.sob-life span,\.sob-health span,\.sob-insight span,\.sob-week span,\.sob-records span,\.sob-trace span\{padding:8px 10px;gap:2px;border-radius:var\(--r-3\)\}/);
  assert.match(css, /\.sob-sesscard\{margin:10px 0 2px;padding:10px 12px;border-radius:var\(--r-3\);font-size:11px;line-height:1\.55;gap:5px 0\}/);
  assert.ok(css.indexOf('@media (hover:none)') > css.indexOf('/* 6.71 UI pass:'), 'hover feedback is gated for touch');
  assert.ok(css.lastIndexOf('@media (prefers-reduced-motion:reduce)') > css.indexOf('@media (hover:none)'), 'reduced motion stays last');
  assert.ok(!/transition:[^;}]*background/.test(css), 'no background transitions');
  assert.ok(!/transition:\s*all/.test(css), 'no transition: all');
  assert.ok(!/gradient\(/.test(css), 'no gradients');
});
