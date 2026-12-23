'use strict';

// Round 6.44: panel UI pass.
// - Header state tag (live / menu / off / halted) next to the title, and a
//   pulse ring on the running dot.
// - Advanced mode splits the long settings list into four tabs (play, stats,
//   tune, config). Every control stays a direct child of the panel body.
//   Simple mode keeps the basics and hides the tab bar.
// - Bigger text, checked contrast, scoped range inputs, real buttons for the
//   close and chip controls, status live region.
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
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener() {},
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
    _calls: null,
    getContext() {
      if (this.tagName !== 'CANVAS') return null;
      if (!this._calls) this._calls = [];
      const calls = this._calls;
      return {
        setTransform() {},
        clearRect() { calls.push(['clear']); },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() { calls.push(['stroke']); },
        closePath() {},
        fill() { calls.push(['fill']); },
        arc() {},
        fillRect() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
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

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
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
    getElementById(id) {
      return elements[id] || null;
    },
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
    fetch: opts.fetch,
    console,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return {
    store, window,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    chip: find('sob-chip'),
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function panelHead(app) {
  return app.panel.children[0];
}
function walk(rootEl, cls, out) {
  out = out || [];
  (rootEl.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}
function hexLum(hex) {
  const c = String(hex).replace('#', '');
  const v = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function contrast(a, b) {
  const l1 = hexLum(a);
  const l2 = hexLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function themeBlock(name) {
  const start = source.indexOf(`  .sob[data-theme="${name}"]{`);
  assert.ok(start >= 0, `missing ${name} theme block`);
  const end = source.indexOf('}', start);
  return source.slice(start, end);
}
function token(block, name) {
  const m = new RegExp(`--${name}:(#[0-9a-fA-F]{6})`).exec(block);
  assert.ok(m, `missing --${name}`);
  return m[1];
}

test('the userscript carries ' + VERSION + ' and the panel deck contract', () => {
  assert.equal(VERSION, '6.69.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /const TABS = \[\n    \{ id: "play", label: "play", title: /);
  assert.match(source, /function setTab\(id\) \{\n    panelTab = tabBtns\[id\] \? id : "play";\n    body\.dataset\.tab = panelTab;/);
  assert.match(source, /const pState = node\("span", "sob-state-tag", "starting"\);/);
  assert.match(source, /const pClose = node\("button", "sob-x", "\\u00d7"\);/);
  assert.match(source, /pClose\.setAttribute\("aria-label", "Close the panel"\);/);
  assert.match(source, /const chip = node\("button", "sob sob-chip", "A"\);/);
  assert.match(source, /chip\.setAttribute\("aria-label", "Open the panel"\);/);
  assert.match(source, /saved\.setAttribute\("role", "status"\);/);
  for (const id of ['play', 'stats', 'tune', 'config']) {
    assert.ok(source.includes(`.sob-panel[data-mode="advanced"] .sob-body[data-tab="${id}"] > [data-tab]:not([data-tab="${id}"]){display:none}`), `tab rule ${id}`);
  }
  assert.match(source, /\.sob-tabs\{[^}]*position:sticky;top:0;z-index:3\}/);
  assert.match(source, /@keyframes sob-ping\{/);
  assert.match(source, /\.sob-dot\.on::after\{/);
  assert.match(source, /\.sob\[data-theme="light"\] \.sob-btn:not\(\.stop\):not\(\.ghost\):not\(\.armed\)\{color:#fff\}/);
  assert.match(source, /\.sob input\[type=range\]\{/);
  const rangeRules = source.match(/input\[type=range\]\{/g) || [];
  const scopedRangeRules = source.match(/\.sob input\[type=range\]\{/g) || [];
  assert.equal(rangeRules.length, scopedRangeRules.length, 'range inputs are scoped to the panel');
  assert.ok(source.includes('@media (prefers-reduced-motion:reduce){.sob *::before,.sob *::after{animation:none!important;transition:none!important}}'));
  assert.ok(!/gradient\(/.test(source), 'no gradients');
  assert.ok(!source.includes('text-transform:uppercase'));
});

test('the header state tag follows the autopilot state', () => {
  const app = boot();
  const head = panelHead(app);
  const tag = head.children.find((el) => el.className.startsWith('sob-state-tag'));
  assert.ok(tag, 'the state tag sits in the header');
  assert.equal(head.children[2].className.includes('sob-theme'), true, 'the theme button keeps its header slot');
  const { S, CFG, dbg } = app.hook;
  dbg.paint();
  assert.equal(tag.textContent, 'live');
  assert.equal(tag.className, 'sob-state-tag ok');
  app.window.playing = false;
  dbg.paint();
  assert.equal(tag.textContent, 'menu');
  assert.equal(tag.className, 'sob-state-tag warn');
  app.window.playing = true;
  S.halted = true;
  dbg.paint();
  assert.equal(tag.textContent, 'halted');
  assert.equal(tag.className, 'sob-state-tag bad');
  S.halted = false;
  CFG.enabled = false;
  dbg.paint();
  assert.equal(tag.textContent, 'off');
  assert.equal(tag.className, 'sob-state-tag');
});

test('advanced mode splits the long list into four workspace tabs', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const body = panelBody(app);
  const tabs = body.children.find((el) => el.className === 'sob-tabs');
  assert.ok(tabs, 'the tab bar lives in the panel body');
  assert.equal(tabs.getAttribute('role'), 'tablist');
  assert.deepEqual(tabs.children.map((b) => b.textContent), ['play', 'stats', 'tune', 'config']);
  assert.equal(tabs.getAttribute('data-adv'), '1', 'the tab bar is advanced only');
  assert.equal(body.dataset.tab, 'play', 'advanced mode opens on play');
  assert.equal(tabs.children[0].className, 'sob-tab on');
  assert.equal(tabs.children[0].getAttribute('aria-selected'), 'true');
  tabs.children[1].click();
  assert.equal(body.dataset.tab, 'stats');
  assert.equal(tabs.children[1].className, 'sob-tab on');
  assert.equal(tabs.children[1].getAttribute('aria-selected'), 'true');
  assert.equal(tabs.children[0].className, 'sob-tab');
  assert.equal(tabs.children[0].getAttribute('aria-selected'), 'false');
  tabs.children[2].click();
  assert.equal(body.dataset.tab, 'tune');
  tabs.children[3].click();
  assert.equal(body.dataset.tab, 'config');
  tabs.children[0].click();
  assert.equal(body.dataset.tab, 'play');

  const tagged = body.children.filter((el) => el.getAttribute && el.getAttribute('data-tab'));
  const byTab = {};
  for (const el of tagged) {
    const id = el.getAttribute('data-tab');
    byTab[id] = (byTab[id] || 0) + 1;
  }
  for (const id of ['play', 'stats', 'tune', 'config']) assert.ok(byTab[id] > 0, `the ${id} tab owns nodes`);
  assert.ok(byTab.play >= 25, 'the play tab holds the behaviour toggles: ' + byTab.play);
  assert.ok(byTab.stats >= 30, 'the stats tab holds the readouts: ' + byTab.stats);
  assert.ok(byTab.tune >= 20, 'the tune tab holds the sliders and diagnostics: ' + byTab.tune);
  assert.equal(byTab.config, 10, 'the config tab holds the box, the buttons, the name card, the name row, the name line, the keys card, the keys line, the reset and the panel reset');
  const adv = body.children.filter((el) => el.getAttribute && el.getAttribute('data-adv') === '1');
  for (const el of adv) {
    if (el === tabs) continue;
    if (el.className === 'sob-btn ghost' || el.className === 'sob-btn armed') continue;
    assert.ok(el.getAttribute('data-tab'), `advanced node ${el.className || el.textContent} carries a tab`);
  }
  for (const keep of ['sob-btn', 'sob-seg', 'sob-diag', 'sob-foot']) {
    const el = body.children.find((x) => String(x.className).split(/\s+/).includes(keep));
    assert.ok(el, `${keep} exists`);
    assert.equal(el.getAttribute('data-tab'), undefined, `${keep} stays on every tab`);
  }
  const subs = body.children.filter((el) => el.className === 'sob-sub');
  assert.deepEqual(subs.map((el) => el.textContent), ['boost', 'hunting', 'loop', 'safety', 'hud and sound', 'server', 'skin', 'cosmetic', 'background']);
  for (const el of subs) {
    assert.equal(el.getAttribute('data-adv'), '1');
    assert.equal(el.getAttribute('data-tab'), 'play');
  }
});

test('simple mode hides the tab bar and keeps the essentials untagged', () => {
  const app = boot();
  const body = panelBody(app);
  const tabs = body.children.find((el) => el.className === 'sob-tabs');
  assert.equal(tabs.getAttribute('data-adv'), '1');
  const sec = (title) => body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith(title));
  for (const title of ['session', 'today', 'weekly recap']) {
    const el = sec(title);
    assert.ok(el, `${title} section exists`);
    assert.equal(el.getAttribute('data-adv'), undefined, `${title} stays in simple mode`);
    assert.equal(el.getAttribute('data-tab'), 'stats', `${title} belongs to the stats workspace`);
  }
  const modeBtn = panelHead(app).children.find((el) => el.className === 'sob-mode');
  modeBtn.click();
  assert.equal(app.panel.dataset.mode, 'advanced');
  assert.equal(body.dataset.tab, 'play', 'switching to advanced opens the play workspace');
  modeBtn.click();
  assert.equal(app.panel.dataset.mode, 'simple');
});

test('the palette keeps readable contrast across every skin', () => {
  const carbon = source.slice(source.indexOf('  .sob{--bg:'), source.indexOf('  .sob *{box-sizing:border-box}'));
  const themes = {
    carbon: {
      bg: token(carbon, 'bg'), raise: token(carbon, 'raise'), ink: token(carbon, 'ink'),
      mut: token(carbon, 'mut'), dim: token(carbon, 'dim'), acc: token(carbon, 'acc'),
    },
  };
  for (const name of ['light', 'ember', 'moss', 'tide']) {
    const block = themeBlock(name);
    themes[name] = {
      bg: token(block, 'bg'), raise: token(block, 'raise'), ink: token(block, 'ink'),
      mut: token(block, 'mut'), dim: token(block, 'dim'), acc: token(block, 'acc'),
      warn: token(block, 'warn'),
    };
  }
  assert.equal(themes.carbon.dim, '#75937f');
  assert.equal(themes.light.dim, '#5d7165');
  assert.equal(themes.ember.dim, '#9a7d6c');
  assert.equal(themes.moss.dim, '#82966f');
  assert.equal(themes.tide.dim, '#6f919d');
  assert.equal(themes.light.acc, '#0b7a4c');
  assert.equal(themes.light.warn, '#8a5f0c');
  for (const [name, t] of Object.entries(themes)) {
    assert.ok(contrast(t.ink, t.bg) >= 10, `${name} ink contrast`);
    assert.ok(contrast(t.mut, t.bg) >= 6, `${name} mut contrast`);
    assert.ok(contrast(t.dim, t.bg) >= 4.5, `${name} dim contrast on bg: ${contrast(t.dim, t.bg).toFixed(2)}`);
    assert.ok(contrast(t.dim, t.raise) >= 4.5, `${name} dim contrast on raise: ${contrast(t.dim, t.raise).toFixed(2)}`);
    assert.ok(contrast(t.acc, t.bg) >= 4.5, `${name} accent contrast`);
  }
  assert.ok(contrast('#06140d', themes.carbon.acc) >= 4.5, 'dark start button text');
  assert.ok(contrast('#ffffff', themes.light.acc) >= 4.5, 'light start button text');
});

test('the theme picker shows a swatch per skin and the close and chip are real buttons', () => {
  const app = boot();
  const head = panelHead(app);
  const close = head.children.find((el) => el.className === 'sob-x');
  assert.equal(close.tagName, 'BUTTON');
  assert.equal(close.getAttribute('aria-label'), 'Close the panel');
  assert.equal(app.chip.tagName, 'BUTTON');
  assert.equal(app.chip.getAttribute('aria-label'), 'Open the panel');
  for (const name of ['carbon', 'ember', 'moss', 'tide', 'light', 'rgb']) {
    assert.ok(source.includes(`.sob-pick button[data-theme-option="${name}"]::before{`), `swatch for ${name}`);
  }
  const body = panelBody(app);
  const pick = body.children.find((el) => el.className === 'sob-pick');
  assert.deepEqual(pick.children.filter((b) => b.getAttribute('data-theme-option')).map((b) => b.getAttribute('data-theme-option')), ['carbon', 'ember', 'moss', 'tide', 'light', 'rgb']);
  const saved = body.children.find((el) => el.className === 'sob-saved');
  assert.equal(saved.getAttribute('role'), 'status');
  assert.equal(saved.getAttribute('aria-live'), 'polite');
});
