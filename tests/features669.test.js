'use strict';

// Round 6.69: server filter, load file, remember tab, tab keys, smooth zoom
// and Escape closing the theme picker first. Every test is offline: a stub
// DOM, mocked localStorage and fake page hooks.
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

function savedText(app) {
  const el = body(app).children.find((x) => x.className === 'sob-saved');
  return el ? el.textContent : '';
}

function findDeep(el, pred) {
  if (!el) return null;
  if (pred(el)) return el;
  for (const c of el.children || []) {
    const r = findDeep(c, pred);
    if (r) return r;
  }
  return null;
}

function button(app, text) {
  return findDeep(body(app), (el) => el && el.tagName === 'BUTTON' && el.textContent === text);
}

function searchParts(app) {
  const row = body(app).children.find((el) => el.className === 'sob-search-row');
  const input = row ? row.children.find((el) => el.className === 'sob-search') : null;
  const count = row ? row.children.find((el) => el.className === 'sob-search-n') : null;
  const clear = row ? row.children.find((el) => el.className === 'sob-search-x') : null;
  return { row, input, count, clear };
}

function dayKeyNow() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function backupStore() {
  return {
    'sl.ui': JSON.stringify({ mode: 'advanced', zoom: 1.2, theme: 'ember' }),
    'sl.sess': JSON.stringify({ d: dayKeyNow(), ms: 60000, cap: 3600000 }),
    'sl.runs': JSON.stringify([{ len: 900, peak: 900, ms: 60000, cause: 'enemy', at: 111 }]),
    'sl.life': JSON.stringify({ runs: 3, best: 900, ms: 120000, kills: 2, causes: { wall: 1, enemy: 2, menu: 0 } }),
    'sl.daily': JSON.stringify({ days: { '2026-12-23': { runs: 2, best: 900, ms: 60000 } } }),
    'sl.goalhist': JSON.stringify({ count: 1, lastAt: 111, lastMode: 'length', lastTarget: 5000 }),
    'sl.name': 'ana',
    'sl.names': JSON.stringify(['ana', 'bo']),
    'sl.srv': JSON.stringify(['1.2.3.4:443']),
    'sl.pace': JSON.stringify({ len: 900, ms: 60000, pts: [[0, 100], [2000, 300]] }),
    'sl.champ': JSON.stringify({ wins: 1, best: 5000 }),
    'sl.panel': JSON.stringify({ left: 100, top: 80 }),
  };
}


test('the userscript carries ' + VERSION + ' and the round 6.69 hooks', () => {
  assert.equal(VERSION, '6.71.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /function normTab\(v\) \{/);
  assert.match(source, /const serverFilterRow = node\("div", "sob-srv-row sob-srv-filter-row"\);/);
  assert.match(source, /serverFilter\.placeholder = "filter servers";/);
  assert.match(source, /serverFilter\.setAttribute\("aria-label", "Filter servers"\);/);
  assert.match(source, /const serverCount = node\("span", "sob-srv-count", ""\);/);
  assert.match(source, /function serverMatch\(s, q\) \{/);
  assert.match(source, /const cfgLoad = node\("button", "sob-mini", "load file"\);/);
  assert.match(source, /cfgFile\.type = "file";/);
  assert.match(source, /function loadFileText\(text\) \{/);
  assert.match(source, /const rSmooth = checkRow\("smooth zoom", \(\) => CFG\.smoothZoom !== false, \(v\) => \(CFG\.smoothZoom = v\)\);/);
  assert.match(source, /if \(key === "Escape" && pickOpen\) \{/);
  assert.match(source, /if \(panel\.style\.display !== "none" && normMode\(CFG\.mode\) === "advanced" && !keyAction\(key\) && \/\^\[1-4\]\$\/\.test\(key\)\) \{/);
  assert.match(source, /b\.title = t\.title \+ " \(key " \+ \(i \+ 1\) \+ "\)";/);
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const kids = body(app).children;
  const row = kids.find((el) => String(el.className).includes('sob-srv-filter-row'));
  assert.ok(row, 'the server filter row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  const input = row.children.find((el) => el.className === 'sob-srv-filter');
  const count = row.children.find((el) => el.className === 'sob-srv-count');
  assert.ok(input && count, 'the filter box and the count line exist');
  assert.equal(input.placeholder, 'filter servers');
  assert.equal(input.getAttribute('aria-label'), 'Filter servers');
  const smooth = kids.find((el) => el && el._box && el.children.some((c) => c.textContent === 'smooth zoom'));
  assert.ok(smooth, 'the smooth zoom row exists');
  assert.equal(smooth.getAttribute('data-tab'), 'tune');
  assert.equal(smooth.getAttribute('data-adv'), '1');
  assert.equal(smooth.children[0].checked, true, 'smooth zoom starts on');
  const tabs = kids.find((el) => el.className === 'sob-tabs');
  assert.match(tabs.children[0].title, /\(key 1\)$/);
  assert.match(tabs.children[3].title, /\(key 4\)$/);
  const cfgSec = kids.find((el) => el.className === 'sob-sec' && el.textContent === 'config');
  const cfgRow = cfgSec.children.find((el) => el.className === 'sob-cfg-row');
  assert.deepEqual(cfgRow.children.map((b) => b.textContent), ['backup', 'restore', 'load file']);
  const cfgTab = kids.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the load file button adds no body child');
});

test('the server filter searches the full list and shows the count', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = app.window;
  w.sos = [
    { ip: '1.1.1.1', po: 443, ptm: 10, ac: 100, sid: 1, active: true },
    { ip: '2.2.2.2', po: 444, ptm: 20, ac: 90, sid: 12, active: true },
    { ip: '3.3.3.3', po: 445, ptm: 30, ac: 80, sid: 3, active: true },
    { ip: '4.4.4.4', po: 446, ptm: 40, ac: 70, sid: 4, active: true },
    { ip: '5.5.5.5', po: 447, ptm: 50, ac: 60, sid: 5, active: true },
    { ip: '6.6.6.6', po: 448, ptm: 60, ac: 50, sid: 6, active: true },
  ];
  dbg.refreshServerList(true);
  const box = body(app).children.find((el) => el.className === 'sob-srv-box');
  const row = body(app).children.find((el) => String(el.className).includes('sob-srv-filter-row'));
  const input = row.children.find((el) => el.className === 'sob-srv-filter');
  const count = row.children.find((el) => el.className === 'sob-srv-count');
  assert.equal(box.children.length, 4, 'the card shows the top four servers');
  assert.equal(count.textContent, '6 servers');
  const type = (v) => {
    input.value = v;
    for (const fn of input.listeners.input || []) fn();
  };
  type('444');
  assert.equal(box.children.length, 1, 'the filter searches the full list');
  assert.equal(box.children[0].children[0].textContent, '2.2.2.2:444');
  assert.equal(count.textContent, '1 of 6 servers');
  type('#12');
  assert.equal(box.children.length, 1);
  assert.equal(box.children[0].children[0].textContent, '2.2.2.2:444', 'a #id finds the server by its id');
  assert.equal(count.textContent, '1 of 6 servers');
  type('zzz');
  assert.equal(box.children.length, 1);
  assert.equal(box.children[0].textContent, 'no server matches');
  assert.equal(count.textContent, '0 of 6 servers');
  type('443');
  assert.equal(box.children.length, 1);
  assert.equal(box.children[0].children[0].textContent, '1.1.1.1:443');
  w.sos.push({ ip: '7.7.7.7', po: 443, ptm: 70, ac: 40, sid: 7, active: true });
  app.advance(3000);
  app.paint();
  assert.equal(box.children.length, 2, 'a fresh list keeps the filter');
  assert.equal(count.textContent, '2 of 7 servers');
  type('');
  assert.equal(box.children.length, 4, 'clearing the filter shows the top four again');
  assert.equal(count.textContent, '7 servers');
  w.sos = [];
  dbg.refreshServerList(true);
  assert.equal(box.children.length, 1);
  assert.equal(box.children[0].textContent, 'server list loading');
  assert.equal(count.textContent, '');
});

test('load file reads a backup or config into the box', async () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { dbg } = app.hook;
  const cfgSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'config');
  const cfgRow = cfgSec.children.find((el) => el.className === 'sob-cfg-row');
  const loadBtn = cfgRow.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'load file');
  const restoreBtn = cfgRow.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'restore');
  const cfgIo = body(app).children.find((el) => el.className === 'sob-io');
  const fileInput = app.created.find((el) => el.tagName === 'INPUT' && el.type === 'file');
  assert.ok(loadBtn && restoreBtn && fileInput, 'the load file button and the hidden file input exist');
  assert.equal(fileInput.style.display, 'none');
  assert.equal(fileInput.accept, '.json,application/json');
  assert.equal(fileInput.getAttribute('aria-label'), 'Load config or backup file');
  assert.match(loadBtn.title, /config or backup JSON file/);
  const backup = dbg.backupText();
  assert.equal(dbg.loadFileText(backup), 'file loaded \u00b7 press restore');
  assert.equal(cfgIo.value, backup);
  assert.equal(restoreBtn.textContent, 'press again', 'a backup file arms the restore');
  assert.equal(restoreBtn.className, 'sob-mini on');
  const cfgText = dbg.exportCfg();
  assert.equal(dbg.loadFileText(cfgText), 'file loaded \u00b7 press import');
  assert.equal(cfgIo.value, cfgText);
  assert.equal(restoreBtn.textContent, 'restore', 'a config file disarms the restore');
  assert.equal(restoreBtn.className, 'sob-mini');
  assert.equal(dbg.loadFileText('not json'), 'bad file');
  assert.equal(dbg.loadFileText('[]'), 'bad file');
  assert.equal(dbg.loadFileText('123'), 'bad file');
  assert.equal(dbg.loadFileText(''), 'bad file');
  assert.equal(cfgIo.value, cfgText, 'a bad file leaves the box alone');
  let clicks = 0;
  fileInput.addEventListener('click', () => { clicks += 1; });
  loadBtn.click();
  assert.equal(clicks, 1, 'load file opens the file picker');
  fileInput.files = [{ name: 'slither-backup.json', text: () => Promise.resolve(backup) }];
  for (const fn of fileInput.listeners.change || []) fn({ target: fileInput });
  await new Promise((r) => setImmediate(r));
  assert.equal(cfgIo.value, backup, 'the picked file fills the box');
  assert.equal(savedText(app), 'file loaded \u00b7 press restore');
  assert.equal(restoreBtn.textContent, 'press again');
  fileInput.files = [{ name: 'slither-config.json', text: () => Promise.resolve(cfgText) }];
  for (const fn of fileInput.listeners.change || []) fn({ target: fileInput });
  await new Promise((r) => setImmediate(r));
  assert.equal(savedText(app), 'file loaded \u00b7 press import');
  assert.equal(restoreBtn.textContent, 'restore');
  fileInput.files = [{ name: 'junk.json', text: () => Promise.resolve('nope') }];
  for (const fn of fileInput.listeners.change || []) fn({ target: fileInput });
  await new Promise((r) => setImmediate(r));
  assert.equal(savedText(app), 'bad file');
});

test('the panel opens on the last tab and saves tab changes', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced', tab: 'tune' }) });
  const { CFG, dbg } = app.hook;
  assert.equal(CFG.tab, 'tune');
  assert.equal(body(app).dataset.tab, 'tune', 'the saved tab opens after a reload');
  const tabs = body(app).children.find((el) => el.className === 'sob-tabs');
  assert.equal(tabs.children[2].className, 'sob-tab on');
  tabs.children[1].click();
  assert.equal(body(app).dataset.tab, 'stats');
  assert.equal(JSON.parse(app.store.get('sl.ui')).tab, 'stats', 'a tab click saves the tab');
  const junk = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced', tab: 'zzz' }) });
  assert.equal(junk.hook.CFG.tab, 'play', 'junk falls back to play');
  assert.equal(body(junk).dataset.tab, 'play');
  const cfgIo = body(app).children.find((el) => el.className === 'sob-io');
  cfgIo.value = JSON.stringify({ mode: 'advanced', tab: 'config' });
  button(app, 'import').click();
  assert.equal(CFG.tab, 'config');
  assert.equal(body(app).dataset.tab, 'config', 'an imported tab opens right away');
  button(app, 'reset defaults').click();
  assert.equal(CFG.tab, 'play');
  assert.equal(body(app).dataset.tab, 'play', 'reset defaults returns to the play tab');
  assert.equal(JSON.parse(app.store.get('sl.ui')).tab, 'play');
  const backup = JSON.stringify({
    app: 'slither-wraith',
    version: '6.71.0',
    at: 1,
    data: { 'sl.ui': JSON.stringify({ mode: 'advanced', tab: 'stats', zoom: 1.1 }) },
  });
  cfgIo.value = backup;
  const restore = button(app, 'restore');
  restore.click();
  restore.click();
  assert.equal(savedText(app), 'restored');
  assert.equal(CFG.tab, 'stats');
  assert.equal(body(app).dataset.tab, 'stats', 'a restored tab opens right away');
  assert.equal(dbg.normTab('tune'), 'tune');
  assert.equal(dbg.normTab('nope'), 'play');
});

test('number keys switch tabs in advanced mode', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const press = (key, target) => dbg.onKeyDown({ key: key, target: target || app.document.body, preventDefault() {} });
  press('2');
  assert.equal(body(app).dataset.tab, 'stats', '2 opens the stats tab');
  press('3');
  assert.equal(body(app).dataset.tab, 'tune', '3 opens the tune tab');
  press('4');
  assert.equal(body(app).dataset.tab, 'config', '4 opens the config tab');
  press('1');
  assert.equal(body(app).dataset.tab, 'play', '1 opens the play tab');
  assert.equal(JSON.parse(app.store.get('sl.ui')).tab, 'play');
  const input = app.created.find((el) => el.tagName === 'INPUT' && el.className === 'sob-name-input');
  press('2', input);
  assert.equal(body(app).dataset.tab, 'play', 'typing in a box never switches tabs');
  CFG.mode = 'simple';
  press('2');
  assert.equal(body(app).dataset.tab, 'play', 'simple mode has no tabs to switch');
  CFG.mode = 'advanced';
  dbg.setKey('shot', '2');
  press('2');
  assert.equal(body(app).dataset.tab, 'play', 'a bound key keeps its action');
  assert.equal(savedText(app), 'no screenshot', 'the bound action still runs');
  dbg.resetKeys();
});

test('smooth zoom glides the zoom and snaps when off', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  w.slither = { sct: 100 };
  const base = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
  dbg.applyZoom();
  assert.equal(S.zoomShown, 1, 'zoom 1 keeps the shown zoom at 1');
  app.advance(16);
  CFG.zoom = 1.05;
  dbg.applyZoom();
  assert.ok(w.gsc > base && w.gsc < 1.05 * base, 'a small zoom step glides toward the new level');
  assert.ok(S.zoomShown > 1 && S.zoomShown < 1.05);
  for (let i = 0; i < 40; i += 1) {
    app.advance(16);
    dbg.applyZoom();
  }
  assert.ok(Math.abs(w.gsc - 1.05 * base) < 1e-4, 'the glide lands on the new zoom');
  assert.equal(S.zoomApplied, true);
  app.advance(16);
  CFG.zoom = 1;
  dbg.applyZoom();
  assert.ok(w.gsc > base && w.gsc < 1.05 * base, 'the way back to 1.00x glides too');
  for (let i = 0; i < 40; i += 1) {
    app.advance(16);
    dbg.applyZoom();
  }
  assert.ok(Math.abs(w.gsc - base) < 1e-9, 'the glide lands on the game zoom');
  assert.equal(S.zoomApplied, false);
  CFG.smoothZoom = false;
  dbg.syncPanel();
  const row = body(app).children.find((el) => el && el._box && el.children.some((c) => c.textContent === 'smooth zoom'));
  assert.equal(row.children[0].checked, false, 'syncPanel follows the smooth zoom row');
  app.advance(16);
  CFG.zoom = 1.05;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - 1.05 * base) < 1e-4, 'smooth zoom off snaps at once');
  assert.equal(S.zoomShown, 1.05);
  CFG.zoom = 1;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - base) < 1e-9);
  assert.equal(S.zoomApplied, false);
  CFG.smoothZoom = true;
  dbg.syncPanel();
  assert.equal(row.children[0].checked, true);
  app.advance(16);
  CFG.zoom = 0.5;
  dbg.applyZoom();
  assert.ok(Math.abs(w.gsc - 0.5 * base) < 1e-4, 'a big jump snaps at once');
  assert.equal(S.zoomShown, 0.5);
});

test('Escape closes the theme picker before the panel', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { dbg } = app.hook;
  const head = app.panel.children[0];
  const themeBtn = head.children.find((el) => String(el.className).includes('sob-theme'));
  const pick = body(app).children.find((el) => el.className === 'sob-pick');
  assert.ok(themeBtn && pick, 'the theme button and picker exist');
  assert.equal(pick.style.display, 'none');
  themeBtn.click();
  assert.equal(pick.style.display, 'flex');
  dbg.onKeyDown({ key: 'Escape', target: app.document.body, preventDefault() {} });
  assert.equal(pick.style.display, 'none', 'Escape closes the picker');
  assert.notEqual(app.panel.style.display, 'none', 'the panel stays open');
  dbg.onKeyDown({ key: 'Escape', target: app.document.body, preventDefault() {} });
  assert.equal(app.panel.style.display, 'none', 'a second Escape closes the panel');
  dbg.onKeyDown({ key: 'F7', target: app.document.body, preventDefault() {} });
  assert.equal(app.panel.style.display, 'block', 'F7 opens the panel again');
});

test('the docs describe the 6.71.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.71.0.md'), 'utf8');
  assert.ok(readme.includes('6.71.0'), 'README names 6.71.0');
  assert.ok(readme.includes('filter servers'), 'README mentions the server filter');
  assert.ok(readme.includes('load file'), 'README mentions load file');
  assert.ok(readme.includes('smooth zoom'), 'README mentions smooth zoom');
  assert.ok(readme.includes('Remember tab'), 'README mentions the saved tab');
  assert.ok(panel.includes('filter servers') && panel.includes('sob-srv-filter'), 'PANEL lists the server filter');
  assert.ok(panel.includes('load file') && panel.includes('sob-file'), 'PANEL lists load file');
  assert.ok(panel.includes('smoothZoom') && panel.includes('smooth zoom'), 'PANEL lists smooth zoom');
  assert.ok(panel.includes('1') && panel.includes('switch tabs'), 'PANEL lists the tab keys');
  assert.ok(security.includes('filter servers'), 'SECURITY lists the server filter');
  assert.ok(security.includes('load file'), 'SECURITY lists load file');
  assert.ok(changelog.includes('## 6.71.0'), 'CHANGELOG has the 6.71.0 entry');
  assert.ok(research.includes('6.71.0'), 'round 6.71.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
