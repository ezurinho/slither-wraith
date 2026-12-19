'use strict';

// Round 6.26: simple/advanced panel mode and the update pill that shows only
// when a newer release truly exists. Simple is the default: the header toggle
// flips the panel, the choice is saved in sl.ui and reset defaults returns to
// simple. The update pill hides on ok and err.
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
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function headMode(app) {
  return app.panel.children[0].children.find((el) => el.className === 'sob-mode');
}
function walk(rootEl, cls, out) {
  out = out || [];
  (rootEl.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}

test('6.26 source contract: simple/advanced mode and hidden update pill', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function normMode\(v\) \{\n    return v === "advanced" \? "advanced" : "simple";\n  \}/);
  assert.match(source, /mode: "simple",/);
  assert.match(source, /const pMode = node\("button", "sob-mode", "simple"\);/);
  assert.match(source, /\.sob-panel\[data-mode="simple"\] \[data-adv\]\{display:none\}/);
  assert.match(source, /\.sob-panel\[data-mode="advanced"\] \.sob-body\{animation:sob-mode-in 180ms ease-out\}/);
  assert.match(source, /@keyframes sob-mode-in\{from\{opacity:\.6;transform:translateY\(4px\)\}to\{opacity:1;transform:none\}\}/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
  assert.match(source, /function applyMode\(\) \{/);
  assert.match(source, /panel\.dataset\.mode = mode;/);
  assert.match(source, /pMode\.addEventListener\("click", function \(\) \{\n    CFG\.mode = normMode\(CFG\.mode\) === "advanced" \? "simple" : "advanced";/);
  assert.match(source, /link\.style\.display = \(state === "ok" \|\| state === "err"\) \? "none" : "";/);
  assert.match(source, /el\.setAttribute\("data-adv", "1"\)/);
});

test('a fresh panel boots simple and the header toggle flips and saves the mode', () => {
  const app = boot();
  const btn = headMode(app);
  assert.ok(btn, 'the mode button sits in the panel header');
  assert.equal(app.panel.dataset.mode, 'simple');
  assert.equal(btn.textContent, 'simple');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.equal(app.hook.CFG.mode, 'simple');

  btn.click();
  assert.equal(app.panel.dataset.mode, 'advanced');
  assert.equal(btn.textContent, 'advanced');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(JSON.parse(app.store.get('sl.ui')).mode, 'advanced');

  btn.click();
  assert.equal(app.panel.dataset.mode, 'simple');
  assert.equal(JSON.parse(app.store.get('sl.ui')).mode, 'simple');
});

test('advanced sections carry data-adv and the essentials do not', () => {
  const app = boot();
  const body = panelBody(app);
  const adv = body.children.filter((el) => el.getAttribute && el.getAttribute('data-adv') === '1');
  assert.ok(adv.length >= 40, 'the advanced nodes are marked: ' + adv.length);
  const isAdv = (el) => el.getAttribute && el.getAttribute('data-adv') === '1';
  const sec = (title) => body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith(title));
  assert.ok(isAdv(sec('tuning')), 'tuning is advanced');
  assert.ok(isAdv(sec('config')), 'config is advanced');
  assert.ok(isAdv(sec('run history')), 'run history is advanced');
  assert.ok(isAdv(sec('insights')), 'insights is advanced');
  assert.ok(isAdv(sec('health')), 'health is advanced');
  assert.ok(isAdv(sec('steer trace')), 'steer trace is advanced');
  assert.ok(isAdv(sec('lifetime')), 'lifetime is advanced');
  assert.ok(isAdv(sec('kill')), 'kill is advanced');
  assert.ok(!isAdv(sec('session')), 'session stays in simple');
  assert.ok(!isAdv(sec('today')), 'today stays in simple');
  assert.ok(!isAdv(sec('weekly recap')), 'weekly recap stays in simple');
  assert.ok(!isAdv(body.children.find((el) => el.className === 'sob-diag')), 'diagnostics stay in simple');
  assert.ok(!isAdv(body.children.find((el) => el.className === 'sob-foot')), 'the footer stays in simple');
  assert.ok(!isAdv(body.children.find((el) => el.className === 'sob-pick')), 'the theme picker stays reachable');
});

test('a saved mode comes back and an unknown mode falls back to simple', () => {
  assert.equal(boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) }).panel.dataset.mode, 'advanced');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) }).hook.CFG.mode, 'advanced');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ mode: 'simple' }) }).panel.dataset.mode, 'simple');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ mode: 'paper' }) }).panel.dataset.mode, 'simple');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ mode: 7 }) }).panel.dataset.mode, 'simple');
});

test('reset defaults returns the panel to simple', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  assert.equal(app.panel.dataset.mode, 'advanced');
  const body = panelBody(app);
  const reset = body.children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  assert.ok(reset, 'the reset button exists');
  reset.click();
  assert.equal(app.panel.dataset.mode, 'simple');
  assert.equal(app.hook.CFG.mode, 'simple');
  assert.equal(JSON.parse(app.store.get('sl.ui')).mode, 'simple');
});

test('import carries the mode and a bad mode imports as simple', () => {
  const app = boot();
  const body = panelBody(app);
  const io = body.children.find((el) => el.className === 'sob-io');
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('config'));
  const imp = sec.children.find((c) => c.textContent === 'import');
  io.value = JSON.stringify({ mode: 'advanced', theme: 'ember' });
  imp.click();
  assert.equal(app.panel.dataset.mode, 'advanced');
  assert.equal(app.hook.CFG.mode, 'advanced');
  io.value = JSON.stringify({ mode: 'nope' });
  imp.click();
  assert.equal(app.panel.dataset.mode, 'simple');
});

function updateElements() {
  return {
    'sob-upd': makeElement('a'),
    'sob-upd-label': makeElement('span'),
    'sob-upd-get': makeElement('a'),
    'sob-upd-note': makeElement('div'),
  };
}

test('the update pill hides when up to date and when the check fails', async () => {
  const els = updateElements();
  boot({}, {
    elements: els,
    fetch: async () => ({ ok: true, json: async () => ({ tag_name: 'v6.26.0', body: '- nothing new' }) }),
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(els['sob-upd'].dataset.state, 'ok');
  assert.equal(els['sob-upd'].style.display, 'none', 'up to date hides the pill');
  assert.equal(els['sob-upd-get'].hidden, true);
  assert.equal(els['sob-upd-note'].className, 'sob-note');

  const bad = updateElements();
  boot({}, {
    elements: bad,
    fetch: async () => { throw new Error('offline'); },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(bad['sob-upd'].dataset.state, 'err');
  assert.equal(bad['sob-upd'].style.display, 'none', 'a failed check hides the pill');

  const missing = updateElements();
  boot({}, {
    elements: missing,
    fetch: async () => ({ ok: false }),
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(missing['sob-upd'].dataset.state, 'err');
  assert.equal(missing['sob-upd'].style.display, 'none');
});

test('the update pill shows only when a newer release exists', async () => {
  const els = updateElements();
  boot({}, {
    elements: els,
    fetch: async () => ({ ok: true, json: async () => ({ tag_name: 'v9.9.9', body: '- New thing\n- More' }) }),
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(els['sob-upd'].dataset.state, 'new');
  assert.equal(els['sob-upd'].style.display, '');
  assert.equal(els['sob-upd-label'].textContent, 'update v9.9.9');
  assert.equal(els['sob-upd-get'].hidden, false);
  assert.equal(els['sob-upd-note'].className, 'sob-note on');
});
