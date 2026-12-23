'use strict';

// Round 6.59: real game turn rate and body heading for the planner, minimap
// size slider and custom accent color. Every test is offline: a stub DOM,
// mocked localStorage, a fake socket and a fake canvas. No real game or
// service is touched.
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
    spellcheck: false,
    rows: 0,
    width: 0,
    height: 0,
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

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const docListeners = {};
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
    addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      docListeners[type] = (docListeners[type] || []).filter((f) => f !== fn);
    },
    getElementById(id) {
      return elements[id] || null;
    },
  };
  document.documentElement = document.body;
  let nowMs = opts.now || 10000;
  const intervals = [];
  const accel = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  window.playing = false;
  window.xm = 0;
  window.ym = 0;
  window.setAcceleration = (v) => accel.push(v);
  if (opts.oef !== false) {
    window.no_raf = false;
    window.oef = function () {};
  }
  const navigator = opts.navigator || { clipboard: { writeText: () => Promise.resolve() } };
  const math = Object.create(Math);
  math.random = typeof opts.random === 'function' ? opts.random : Math.random;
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
  if (typeof opts.fetch === 'function') sandbox.fetch = opts.fetch;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    stats: find('sob-stats'),
    chip: find('sob-chip'),
    recap: find('sob-recap'),
    intervals,
    now: () => nowMs,
    setNow: (v) => { nowMs = v; },
    advance: (ms) => { nowMs += ms; },
    paint: () => paintInterval.fn(),
  };
}

function body(app) {
  return app.panel.children[1];
}

function findDeep(el, pred) {
  if (!el) return null;
  if (pred(el)) return el;
  for (const child of el.children || []) {
    const hit = findDeep(child, pred);
    if (hit) return hit;
  }
  return null;
}

function sliderByLabel(app, label) {
  return body(app).children.find((el) => el.className === 'sob-slider' && el.children[0] && el.children[0].children[0].textContent === label);
}

function roots(app) {
  return [app.panel, app.hud, app.chip, app.stats, app.recap].filter(Boolean);
}

test('the userscript carries 6.66.0 and exposes the round 12 helpers', () => {
  assert.equal(VERSION, '6.66.0');
  assert.ok(source.includes('// @version      6.66.0'));
  assert.ok(source.includes('const VERSION = "6.66.0";'));
  assert.ok(meta.includes('// @version      6.66.0'));
  const app = boot();
  for (const name of ['gameTurnRate', 'normAccent', 'accentVars', 'themeAccent']) {
    assert.equal(typeof app.hook.dbg[name], 'function', name + ' is exposed');
  }
  assert.equal(app.bootOk, VERSION);
});

test('gameTurnRate reads the game turn values and falls back safely', () => {
  const app = boot();
  const rate = app.hook.dbg.gameTurnRate;
  assert.ok(Math.abs(rate({ slither: { scang: 1, spang: 0.4167 }, mamu: 0.033 }) - 1.7188875) < 1e-6, 'small snake turns at the game rate');
  assert.ok(Math.abs(rate({ slither: { scang: 0.5, spang: 0.4167 }, mamu: 0.033 }) - 0.85944375) < 1e-6, 'bigger snake turns slower');
  assert.ok(Math.abs(rate({ slither: { scang: 1, spang: 0.4167 } }) - 1.7188875) < 1e-6, 'missing mamu uses 0.033');
  assert.ok(Math.abs(rate({ slither: { scang: 1, spang: 0.4167 }, mamu: 0 }) - 1.7188875) < 1e-6, 'zero mamu uses 0.033');
  assert.ok(Math.abs(rate({ slither: { scang: 1, spang: 0.4167 }, mamu: 5 }) - 1.7188875) < 1e-6, 'huge mamu uses 0.033');
  assert.equal(rate({}), null, 'no slither means no game rate');
  assert.equal(rate({ slither: {} }), null, 'missing scang and spang means no game rate');
  assert.equal(rate({ slither: { scang: 0, spang: 0.4167 } }), null, 'zero scang is ignored');
  assert.equal(rate({ slither: { scang: 1, spang: 0 } }), null, 'zero spang is ignored');
  assert.equal(rate({ slither: { scang: 'x', spang: 0.4167 } }), null, 'junk scang is ignored');
  assert.equal(rate({ slither: { scang: 1, spang: 9 } }), null, 'out of range spang is ignored');
});

test('simTurnCap uses the real game turn rate and falls back to the human rate', () => {
  const app = boot();
  const { dbg, CFG } = app.hook;
  assert.equal(CFG.turnStep, 0.26);
  assert.equal(CFG.human.turnRate, 6.2);
  CFG.turnStep = 0.6;
  assert.ok(Math.abs(dbg.simTurnCap(50) - 0.31) < 1e-9, 'without game values the human rate is used');
  assert.equal(dbg.simTurnCap(100), 0.6, 'turnStep still caps a long step');
  assert.equal(dbg.simTurnCap(500), 0.6, 'turnStep still caps the step');
  app.window.slither = { scang: 1, spang: 0.4167 };
  app.window.mamu = 0.033;
  assert.ok(Math.abs(dbg.simTurnCap(50) - 0.085944375) < 1e-9, 'the game rate wins when present');
  assert.ok(Math.abs(dbg.simTurnCap(100) - 0.17188875) < 1e-9);
  assert.equal(dbg.simTurnCap(500), 0.6, 'turnStep still caps the step');
  CFG.turnStep = 0.26;
  assert.equal(dbg.simTurnCap(500), 0.26, 'the default turnStep caps a long step');
  app.window.slither = { scang: 0.5, spang: 0.4167 };
  assert.ok(Math.abs(dbg.simTurnCap(100) - 0.085944375) < 1e-9, 'a bigger snake gets a smaller turn cap');
});

test('perceive stores the real body heading and falls back to the cursor', () => {
  const app = boot();
  const { dbg, S } = app.hook;
  S.cursor = 0.5;
  dbg.perceive({ self: { xx: 4000, yy: 4000, sc: 1, sct: 100, ang: 1.2, pts: [] }, snakes: [], foods: [], foodCount: 0, preys: [] });
  assert.ok(Math.abs(S.heading - 1.2) < 1e-9, 'the game body angle is the heading');
  dbg.perceive({ self: { xx: 4000, yy: 4000, sc: 1, sct: 100, pts: [] }, snakes: [], foods: [], foodCount: 0, preys: [] });
  assert.equal(S.heading, 0.5, 'without ang the cursor is the heading');
  dbg.perceive({ self: { xx: 4000, yy: 4000, sc: 1, sct: 100, ang: 'x', pts: [] }, snakes: [], foods: [], foodCount: 0, preys: [] });
  assert.equal(S.heading, 0.5, 'junk ang falls back to the cursor');
  dbg.perceive({ self: { xx: 4000, yy: 4000, sc: 1, sct: 100, ang: -3.5, pts: [] }, snakes: [], foods: [], foodCount: 0, preys: [] });
  assert.ok(Math.abs(S.heading - (-3.5 + Math.PI * 2)) < 1e-9, 'the heading is wrapped to one turn');
});

test('the planner, map and radar use the real heading with a cursor fallback', () => {
  assert.match(source, /S\.heading = typeof self\.ang === "number" && Number\.isFinite\(self\.ang\) \? wrap\(self\.ang\) : S\.cursor;/);
  assert.match(source, /S\.heading = typeof w\.self\.ang === "number" \? w\.self\.ang : S\.cursor;/);
  assert.match(source, /let h = S\.heading != null \? S\.heading : S\.cursor;/);
  assert.match(source, /const base = S\.heading != null \? S\.heading : S\.cursor;/);
  assert.match(source, /const back = Math\.cos\(angDiff\(Math\.atan2\(y - S\.y, x - S\.x\), S\.heading != null \? S\.heading : S\.cursor\)\);/);
  assert.match(source, /ctx\.rotate\(\(S\.heading != null \? S\.heading : S\.cursor\) \|\| 0\);/);
  assert.match(source, /heading: null,/);
});

test('minimapSize defaults to 140 and sanitizes to 100-220', () => {
  const app = boot();
  assert.equal(app.hook.CFG.minimapSize, 140, 'minimap size starts at 140');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ minimapSize: 999 }) }).hook.CFG.minimapSize, 220, 'high values clamp to 220');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ minimapSize: 1 }) }).hook.CFG.minimapSize, 100, 'low values clamp to 100');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ minimapSize: 'x' }) }).hook.CFG.minimapSize, 140, 'junk falls back to 140');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ minimapSize: 185.4 }) }).hook.CFG.minimapSize, 185, 'the size is rounded');
});

test('the minimap size slider changes the canvas and saves the value', () => {
  const app = boot();
  const sl = sliderByLabel(app, 'minimap size');
  assert.ok(sl, 'the minimap size slider exists');
  assert.equal(sl.getAttribute('data-tab'), 'tune');
  assert.equal(sl.getAttribute('data-adv'), '1');
  assert.equal(sl._input.min, '100');
  assert.equal(sl._input.max, '220');
  assert.equal(sl._input.step, '10');
  assert.equal(sl._val.textContent, '140 px');
  const mm = app.hud.children.find((el) => String(el.className).includes('sob-minimap'));
  assert.ok(mm, 'the minimap canvas is in the HUD');
  app.paint();
  assert.equal(mm.style.width, '140px');
  assert.equal(mm.style.height, '140px');
  assert.equal(mm.width, 140);
  sl._input.value = '180';
  for (const fn of sl._input.listeners.input || []) fn();
  assert.equal(app.hook.CFG.minimapSize, 180);
  assert.equal(JSON.parse(app.store.get('sl.ui')).minimapSize, 180);
  assert.equal(sl._val.textContent, '180 px');
  app.paint();
  assert.equal(mm.style.width, '180px');
  assert.equal(mm.style.height, '180px');
  assert.equal(mm.width, 180);
  assert.equal(mm.height, 180);
  sl._input.value = '100';
  for (const fn of sl._input.listeners.input || []) fn();
  app.paint();
  assert.equal(mm.width, 100);
  sl._input.value = '220';
  for (const fn of sl._input.listeners.input || []) fn();
  app.paint();
  assert.equal(mm.width, 220);
});

test('minimapSize survives export and import', () => {
  const app = boot();
  const { dbg, CFG } = app.hook;
  CFG.minimapSize = 190;
  const out = JSON.parse(dbg.exportCfg());
  assert.equal(out.minimapSize, 190, 'export keeps the minimap size');
  assert.equal(dbg.importCfg(JSON.stringify({ minimapSize: 200 })), true);
  assert.equal(CFG.minimapSize, 200);
  assert.equal(dbg.importCfg(JSON.stringify({ minimapSize: 999 })), true);
  assert.equal(CFG.minimapSize, 220, 'import clamps high values');
  assert.equal(dbg.importCfg(JSON.stringify({ minimapSize: 1 })), true);
  assert.equal(CFG.minimapSize, 100, 'import clamps low values');
});

test('normAccent accepts only a six digit hex color', () => {
  const app = boot();
  const norm = app.hook.dbg.normAccent;
  assert.equal(norm('#ABCDEF'), '#abcdef', 'uppercase is lowered');
  assert.equal(norm('  #123456  '), '#123456', 'spaces are trimmed');
  assert.equal(norm('#123456'), '#123456');
  assert.equal(norm(''), '');
  assert.equal(norm(null), '');
  assert.equal(norm(undefined), '');
  assert.equal(norm('red'), '', 'names are not colors here');
  assert.equal(norm('#abc'), '', 'short hex is not accepted');
  assert.equal(norm('#1234567'), '', 'long hex is not accepted');
  assert.equal(norm('#gggggg'), '', 'bad hex is not accepted');
});

test('accentVars builds the five accent variables and themeAccent maps the skins', () => {
  const app = boot();
  const { accentVars, themeAccent } = app.hook.dbg;
  const v = accentVars('#abcdef');
  assert.equal(v['--acc'], '#abcdef');
  assert.ok(v['--acc-2'].includes('color-mix') && v['--acc-2'].includes('#abcdef'), 'the soft accent is mixed');
  assert.ok(v['--acc-bg'].includes('color-mix') && v['--acc-bg'].includes('#abcdef'), 'the accent background is mixed');
  assert.ok(v['--acc-line'].includes('color-mix') && v['--acc-line'].includes('#abcdef'), 'the accent line is mixed');
  assert.ok(v['--acc-hover'].includes('color-mix') && v['--acc-hover'].includes('#abcdef'), 'the accent hover is mixed');
  assert.equal(accentVars(''), null);
  assert.equal(accentVars('red'), null);
  assert.equal(themeAccent('carbon'), '#3ddc8f');
  assert.equal(themeAccent('ember'), '#ff8a4c');
  assert.equal(themeAccent('moss'), '#a8d95b');
  assert.equal(themeAccent('tide'), '#49c6e5');
  assert.equal(themeAccent('light'), '#0b7a4c');
  assert.equal(themeAccent('nope'), '#3ddc8f');
});

test('the accent color input applies inline variables on every root and resets to the theme', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ accent: '#ff0000' }) });
  const { CFG } = app.hook;
  assert.equal(CFG.accent, '#ff0000');
  for (const el of roots(app)) {
    assert.equal(el.style['--acc'], '#ff0000', 'the accent variable is set on every root');
    assert.ok(String(el.style['--acc-2']).includes('color-mix'), 'the soft accent is set');
    assert.ok(String(el.style['--acc-bg']).includes('color-mix'), 'the accent background is set');
    assert.ok(String(el.style['--acc-line']).includes('color-mix'), 'the accent line is set');
    assert.ok(String(el.style['--acc-hover']).includes('color-mix'), 'the accent hover is set');
  }
  const pick = body(app).children.find((el) => el.className === 'sob-pick');
  const row = pick.children.find((el) => el.className === 'sob-pick-accent');
  assert.ok(row, 'the accent row lives in the theme picker');
  const input = findDeep(row, (el) => el.className === 'sob-accent-color');
  assert.ok(input, 'the accent color input exists');
  assert.equal(input.type, 'color');
  assert.equal(input.value, '#ff0000');
  input.value = '#00ff00';
  for (const fn of input.listeners.input || []) fn();
  assert.equal(CFG.accent, '#00ff00');
  assert.equal(JSON.parse(app.store.get('sl.ui')).accent, '#00ff00');
  for (const el of roots(app)) {
    assert.equal(el.style['--acc'], '#00ff00', 'the new accent is applied');
  }
  const reset = findDeep(row, (el) => el.tagName === 'BUTTON' && el.textContent === 'theme accent');
  assert.ok(reset, 'the theme accent reset button exists');
  reset.click();
  assert.equal(CFG.accent, '');
  assert.equal(JSON.parse(app.store.get('sl.ui')).accent, '');
  for (const el of roots(app)) {
    assert.equal(el.style['--acc'], undefined, 'the inline accent is cleared');
    assert.equal(el.style['--acc-2'], undefined);
    assert.equal(el.style['--acc-bg'], undefined);
    assert.equal(el.style['--acc-line'], undefined);
    assert.equal(el.style['--acc-hover'], undefined);
  }
  assert.equal(input.value, '#3ddc8f', 'the input shows the carbon accent again');
});

test('the accent input shows the theme accent when no custom color is set', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ theme: 'ember' }) });
  const pick = body(app).children.find((el) => el.className === 'sob-pick');
  const input = findDeep(pick, (el) => el.className === 'sob-accent-color');
  assert.equal(input.value, '#ff8a4c', 'the ember accent fills the input');
  app.hook.CFG.accent = '#123456';
  app.hook.dbg.syncPanel();
  assert.equal(input.value, '#123456', 'a custom accent wins');
  app.hook.CFG.accent = '';
  app.hook.dbg.syncPanel();
  assert.equal(input.value, '#ff8a4c', 'clearing the accent shows the theme accent again');
});

test('accent is sanitized on boot and import', () => {
  assert.equal(boot({ 'sl.ui': JSON.stringify({ accent: 'red' }) }).hook.CFG.accent, '', 'names are dropped');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ accent: '#ABCDEF' }) }).hook.CFG.accent, '#abcdef', 'hex is lowered');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ accent: 123 }) }).hook.CFG.accent, '', 'numbers are dropped');
  const app = boot();
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ accent: '#00FF00' })), true);
  assert.equal(app.hook.CFG.accent, '#00ff00');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ accent: 'nope' })), true);
  assert.equal(app.hook.CFG.accent, '');
});

test('reset defaults clears the accent and the minimap size', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ accent: '#ff0000', minimapSize: 200 }) });
  assert.equal(app.hook.CFG.accent, '#ff0000');
  assert.equal(app.hook.CFG.minimapSize, 200);
  const reset = body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults');
  assert.ok(reset, 'the reset defaults button exists');
  reset.click();
  assert.equal(app.hook.CFG.accent, '', 'reset clears the accent');
  assert.equal(app.hook.CFG.minimapSize, 140, 'reset puts the minimap size back');
  for (const el of roots(app)) {
    assert.equal(el.style['--acc'], undefined, 'reset clears the inline accent');
  }
  const mm = app.hud.children.find((el) => String(el.className).includes('sob-minimap'));
  app.paint();
  assert.equal(mm.style.width, '140px');
});

test('the theme picker keeps the six theme chips and the accent row', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ accent: '#ff0000' }) });
  const pick = body(app).children.find((el) => el.className === 'sob-pick');
  const chips = pick.children.filter((el) => el.getAttribute('data-theme-option'));
  assert.deepEqual(chips.map((el) => el.getAttribute('data-theme-option')), ['carbon', 'ember', 'moss', 'tide', 'light', 'rgb']);
  const row = pick.children.find((el) => el.className === 'sob-pick-accent');
  assert.ok(row, 'the accent row is part of the picker');
  const label = row.children.find((el) => el.className === 'sob-pick-label');
  assert.equal(label.textContent, 'accent');
  const toggle = app.panel.children[0].children.find((el) => String(el.className).includes('sob-theme'));
  toggle.click();
  assert.equal(pick.style.display, 'flex', 'the picker opens');
  chips[1].click();
  assert.equal(app.hook.CFG.theme, 'ember');
  assert.equal(pick.style.display, 'none', 'choosing a theme closes the picker');
  for (const el of roots(app)) {
    assert.equal(el.style['--acc'], '#ff0000', 'a custom accent stays over the new theme');
  }
});

test('the docs describe the 6.66.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(readme.includes('6.66.0'), 'README names 6.66.0');
  assert.ok(readme.includes('turn rate'), 'README mentions the real turn rate');
  assert.ok(readme.includes('heading'), 'README mentions the real heading');
  assert.ok(readme.includes('minimap size'), 'README mentions the minimap size slider');
  assert.ok(readme.includes('accent'), 'README mentions the custom accent color');
  assert.ok(panel.includes('minimapSize'), 'PANEL lists minimapSize');
  assert.ok(panel.includes('accent'), 'PANEL lists accent');
  assert.ok(panel.includes('minimap size'), 'PANEL lists the minimap size slider');
  assert.ok(security.includes('scang'), 'SECURITY lists the scang hook');
  assert.ok(security.includes('spang'), 'SECURITY lists the spang hook');
  assert.ok(security.includes('mamu'), 'SECURITY lists the mamu hook');
  assert.ok(security.includes('slither.ang'), 'SECURITY lists the body heading hook');
  assert.ok(changelog.includes('## 6.66.0'), 'CHANGELOG has the 6.66.0 entry');
});
