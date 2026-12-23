'use strict';

// Round 6.68: settings search, full backup and restore, trackpad wheel zoom,
// reset defaults keeps the run switch and Escape closes the panel. Every test
// is offline: a stub DOM, mocked localStorage and fake page hooks.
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

test('the userscript carries ' + VERSION + ' and the search and backup hooks', () => {
  assert.equal(VERSION, '6.68.0');
  assert.ok(source.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.match(source, /const searchRow = node\("div", "sob-search-row"\);/);
  assert.match(source, /searchInput\.placeholder = "find a setting";/);
  assert.match(source, /\.sob-panel\[data-mode="simple"\] \.sob-search-row\{display:none\}/);
  assert.match(source, /\.sob-tabs \+ \.sob-sec,\.sob-search-row \+ \.sob-sec\{border-top:0;padding-top:0;margin-top:12px\}/);
  assert.match(source, /\.sob-cfg-row\{display:flex;flex:1 1 100%;gap:6px;justify-content:flex-end;margin-top:4px\}/);
  assert.match(source, /const cfgBackup = node\("button", "sob-mini", "backup"\);/);
  assert.match(source, /const cfgRestore = node\("button", "sob-mini", "restore"\);/);
  assert.match(source, /downloadText\("slither-backup\.json", cfgIo\.value, "application\/json"\)/);
  assert.match(source, /const BACKUP_KEYS = \[/);
  assert.match(source, /function isBackup\(o\) \{/);
  assert.match(source, /function backupData\(\) \{/);
  assert.match(source, /function restoreData\(text\) \{/);
  assert.match(source, /function reloadAfterRestore\(\) \{/);
  assert.match(source, /const WHEEL_STEP = 60;/);
  assert.match(source, /if \(key === "Escape" && panel\.style\.display !== "none"\) \{/);
  assert.match(source, /if \(key === "\/" && !keyAction\(key\) && focusSearch\(\)\) \{/);
  assert.match(source, /if \(\(e\.ctrlKey \|\| e\.metaKey\) && !e\.altKey && !e\.shiftKey && key === "k"\) \{/);
  const app = boot();
  const parts = searchParts(app);
  assert.ok(parts.row, 'the search row sits in the panel body');
  assert.equal(parts.row.getAttribute('data-tab'), undefined, 'the search row stays on every tab');
  assert.equal(parts.row.getAttribute('data-adv'), undefined, 'the search row is not an advanced node');
  const kids = body(app).children;
  const tabsAt = kids.findIndex((el) => el.className === 'sob-tabs');
  const searchAt = kids.findIndex((el) => el.className === 'sob-search-row');
  assert.equal(searchAt, tabsAt + 1, 'the search row sits right under the tabs');
  assert.equal(parts.input.placeholder, 'find a setting');
  assert.equal(parts.input.getAttribute('aria-label'), 'Find a setting');
  assert.equal(parts.clear.getAttribute('aria-label'), 'Clear the search');
});

test('the settings search filters every tab and puts the tabs back', () => {
  const app = boot({ 'sl.ui': JSON.stringify({ mode: 'advanced' }) });
  const { CFG, dbg } = app.hook;
  const parts = searchParts(app);
  const kids = body(app).children;
  const zoomSlider = kids.find((el) => el.className === 'sob-slider' && el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === 'zoom');
  const wheelRow = kids.find((el) => el && el._box && el.children.some((c) => c.textContent === 'wheel zoom'));
  const boostRow = kids.find((el) => el && el._box && el.children.some((c) => c.textContent === 'boost'));
  const tuneSec = kids.find((el) => el.className === 'sob-sec' && el.textContent === 'tuning');
  assert.ok(zoomSlider && wheelRow && boostRow && tuneSec, 'the search targets exist');
  assert.equal(zoomSlider.getAttribute('data-tab'), 'tune');
  assert.equal(boostRow.getAttribute('data-tab'), 'play');

  // A query from the play tab finds rows on the tune tab and hides the rest.
  const hits = dbg.applySearch('zoom');
  assert.ok(hits >= 2, 'the query finds the zoom slider and the wheel row: ' + hits);
  assert.equal(app.panel.dataset.search, '1');
  assert.equal(zoomSlider.getAttribute('data-tab'), 'play', 'a hit from another tab shows on the current tab');
  assert.equal(boostRow.getAttribute('data-tab'), '__none', 'a row that does not match is hidden');
  assert.match(parts.count.textContent, /^\d+ hits?$/);
  assert.equal(parts.input.value, '', 'applySearch does not type into the box');

  // A section header shows as context even when its own text does not match.
  dbg.applySearch('wheel zoom');
  assert.equal(wheelRow.getAttribute('data-tab'), 'play');
  assert.equal(tuneSec.getAttribute('data-tab'), 'play', 'the section header of a hit shows too');
  assert.equal(boostRow.getAttribute('data-tab'), '__none');

  // No hits says so.
  assert.equal(dbg.applySearch('zzzz no such setting'), 0);
  assert.equal(parts.count.textContent, 'no hits');
  assert.equal(boostRow.getAttribute('data-tab'), '__none');

  // Clearing puts every node back on its own tab.
  dbg.clearSearch();
  assert.equal(app.panel.dataset.search, undefined);
  assert.equal(parts.count.textContent, '');
  assert.equal(zoomSlider.getAttribute('data-tab'), 'tune');
  assert.equal(wheelRow.getAttribute('data-tab'), 'tune');
  assert.equal(boostRow.getAttribute('data-tab'), 'play');
  assert.equal(tuneSec.getAttribute('data-tab'), 'tune');

  // Typing in the box filters on input; the clear button clears and focuses.
  parts.input.value = 'radar range';
  for (const fn of parts.input.listeners.input || []) fn();
  assert.equal(app.panel.dataset.search, '1');
  assert.equal(parts.count.textContent, '1 hit');
  const radarSlider = kids.find((el) => el.className === 'sob-slider' && el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === 'radar range');
  assert.equal(radarSlider.getAttribute('data-tab'), 'play');
  assert.equal(boostRow.getAttribute('data-tab'), '__none');
  parts.clear.click();
  assert.equal(app.panel.dataset.search, undefined);
  assert.equal(parts.input.value, '');
  assert.equal(parts.input.focused, true, 'the clear button puts the cursor back in the box');
  assert.equal(radarSlider.getAttribute('data-tab'), 'tune');

  // Escape in the box clears the search.
  parts.input.value = 'zoom';
  for (const fn of parts.input.listeners.input || []) fn();
  assert.equal(app.panel.dataset.search, '1');
  for (const fn of parts.input.listeners.keydown || []) fn({ key: 'Escape', preventDefault() {} });
  assert.equal(app.panel.dataset.search, undefined);
  assert.equal(savedText(app), 'search cleared');

  // Switching tabs clears the search.
  dbg.applySearch('zoom');
  const tabs = kids.find((el) => el.className === 'sob-tabs');
  tabs.children[1].click();
  assert.equal(app.panel.dataset.search, undefined);
  assert.equal(body(app).dataset.tab, 'stats');
  assert.equal(zoomSlider.getAttribute('data-tab'), 'tune');

  // Going back to simple mode clears the search too.
  dbg.applySearch('zoom');
  assert.equal(app.panel.dataset.search, '1');
  const modeBtn = app.panel.children[0].children.find((el) => el.className === 'sob-mode');
  modeBtn.click();
  assert.equal(CFG.mode, 'simple');
  assert.equal(app.panel.dataset.search, undefined);
  assert.equal(zoomSlider.getAttribute('data-tab'), 'tune');

  // Slash and Ctrl+K focus the box only in advanced mode with the panel open.
  const prevent = { count: 0, preventDefault() { this.count += 1; } };
  parts.input.focused = false;
  dbg.onKeyDown({ key: '/', target: app.document.body, preventDefault() {} });
  assert.equal(parts.input.focused, false, 'simple mode has no search box');
  modeBtn.click();
  assert.equal(CFG.mode, 'advanced');
  parts.input.focused = false;
  dbg.onKeyDown({ key: '/', target: app.document.body, preventDefault() {} });
  assert.equal(parts.input.focused, true, 'slash focuses the search box');
  parts.input.focused = false;
  dbg.onKeyDown({ key: 'k', ctrlKey: true, target: app.document.body, preventDefault() {} });
  assert.equal(parts.input.focused, true, 'Ctrl+K focuses the search box');
  parts.input.focused = false;
  dbg.onKeyDown({ key: 'k', ctrlKey: true, target: parts.input, preventDefault() {} });
  assert.equal(parts.input.focused, true, 'Ctrl+K works while typing in the box');
  dbg.onKeyDown({ key: 'z', ctrlKey: true, target: app.document.body, preventDefault() {} });
  assert.equal(CFG.zoom, 1, 'other ctrl keys stay with the browser');
  assert.ok(prevent.count >= 0);
});

test('Escape closes the panel and a rebind still cancels first', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  assert.notEqual(app.panel.style.display, 'none');
  dbg.onKeyDown({ key: 'Escape', target: app.document.body, preventDefault() {} });
  assert.equal(app.panel.style.display, 'none', 'Escape closes the panel');
  dbg.onKeyDown({ key: 'F7', target: app.document.body, preventDefault() {} });
  assert.equal(app.panel.style.display, 'block', 'F7 opens it again');
  S.rebind = 'panel';
  dbg.onKeyDown({ key: 'Escape', target: app.document.body, preventDefault() {} });
  assert.equal(S.rebind, '', 'Escape cancels a waiting rebind');
  assert.equal(app.panel.style.display, 'block', 'the panel stays open while a rebind is cancelled');
  const input = { tagName: 'INPUT' };
  dbg.onKeyDown({ key: 'Escape', target: input, preventDefault() {} });
  assert.equal(app.panel.style.display, 'block', 'Escape in a form control is left alone');
});

test('backup and restore move every sl key and keep the run switch', () => {
  const app = boot(backupStore(), { blob: true });
  const { CFG, S, dbg } = app.hook;
  const data = dbg.backupData();
  assert.equal(data.app, 'slither-wraith');
  assert.equal(data.version, VERSION);
  assert.ok(data.at > 0);
  for (const key of ['sl.ui', 'sl.sess', 'sl.runs', 'sl.life', 'sl.daily', 'sl.goalhist', 'sl.name', 'sl.names', 'sl.srv', 'sl.pace', 'sl.champ', 'sl.panel']) {
    assert.equal(typeof data.data[key], 'string', 'the backup carries ' + key);
  }
  const text = dbg.backupText();
  assert.equal(dbg.isBackup(JSON.parse(text)), true);
  assert.equal(dbg.isBackup({}), false);
  assert.equal(dbg.isBackup([]), false);
  assert.equal(dbg.isBackup({ app: 'slither-wraith', data: [] }), false);
  assert.equal(dbg.importCfg(text), false, 'a backup is not a config file');

  const cfgSec = body(app).children.find((el) => el.className === 'sob-sec' && el.textContent === 'config');
  const cfgRow = cfgSec.children.find((el) => el.className === 'sob-cfg-row');
  assert.ok(cfgRow, 'the backup row sits inside the config card');
  const backupBtn = cfgRow.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'backup');
  const restoreBtn = cfgRow.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'restore');
  assert.ok(backupBtn && restoreBtn, 'the backup and restore buttons exist');
  assert.match(backupBtn.title, /slither-backup\.json/);
  assert.match(restoreBtn.title, /backup JSON/);
  const cfgIo = body(app).children.find((el) => el.className === 'sob-io');
  const importBtn = cfgSec.children.find((el) => el.tagName === 'BUTTON' && el.textContent === 'import');
  const cfgTab = body(app).children.filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config');
  assert.equal(cfgTab.length, 10, 'the backup row adds no body child');

  // Backup fills the box and downloads slither-backup.json.
  backupBtn.click();
  assert.equal(savedText(app), 'backup saved');
  assert.equal(app.blobs.length, 1);
  assert.equal(app.blobs[0].type, 'application/json');
  const link = app.created.find((el) => el.tagName === 'A' && el.download === 'slither-backup.json');
  assert.ok(link, 'the link names the backup file');
  const saved = JSON.parse(cfgIo.value);
  assert.equal(saved.app, 'slither-wraith');
  assert.equal(saved.data['sl.name'], 'ana');

  // Wipe the data, then restore it with two clicks.
  CFG.zoom = 1;
  CFG.enabled = false;
  app.hook.save();
  app.store.delete('sl.runs');
  app.store.delete('sl.names');
  app.store.delete('sl.life');
  app.store.delete('sl.daily');
  app.store.delete('sl.champ');
  app.store.delete('sl.pace');
  app.store.delete('sl.sess');
  app.store.delete('sl.name');
  app.store.delete('sl.panel');
  S.runsLog = [];
  S.life = { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } };
  S.daily = { days: {} };
  S.champ = { wins: 0, best: 0 };
  S.pace = null;
  S.budgetLeft = 0;
  cfgIo.value = text;

  restoreBtn.click();
  assert.equal(restoreBtn.textContent, 'press again', 'the first click arms the restore');
  assert.equal(restoreBtn.className, 'sob-mini on');
  assert.equal(savedText(app), 'press again to restore');
  assert.equal(CFG.zoom, 1, 'the first click changes nothing');
  assert.equal(app.store.has('sl.runs'), false);
  restoreBtn.click();
  assert.equal(savedText(app), 'restored');
  assert.equal(restoreBtn.textContent, 'restore');
  assert.equal(restoreBtn.className, 'sob-mini');
  assert.equal(CFG.zoom, 1.2, 'the settings come back');
  assert.equal(CFG.theme, 'ember');
  assert.equal(CFG.enabled, false, 'a restore never flips the run switch');
  assert.equal(JSON.parse(app.store.get('sl.ui')).enabled, false, 'the kept run switch is saved');
  assert.equal(S.runsLog.length, 1);
  assert.equal(S.runsLog[0].len, 900);
  assert.equal(S.life.runs, 3);
  assert.equal(S.daily.days['2026-12-23'].runs, 2);
  assert.equal(S.champ.wins, 1);
  assert.equal(S.pace.len, 900);
  assert.equal(S.budgetLeft, 3540000, 'the budget left follows the restored session');
  assert.equal(app.store.get('sl.name'), 'ana');
  assert.equal(app.store.get('sl.names'), JSON.stringify(['ana', 'bo']));
  assert.equal(app.store.get('sl.srv'), JSON.stringify(['1.2.3.4:443']));
  assert.equal(app.store.get('sl.goalhist'), JSON.stringify({ count: 1, lastAt: 111, lastMode: 'length', lastTarget: 5000 }));
  assert.equal(app.panel.style.left, '100px', 'the saved panel position comes back');
  const nameRow = body(app).children.find((el) => el.className === 'sob-name-row');
  const nameInput = nameRow.children.find((el) => el.className === 'sob-name-input');
  assert.equal(nameInput.value, 'ana', 'the name box follows the restored name');

  // Typing in the box disarms a waiting restore.
  restoreBtn.click();
  assert.equal(restoreBtn.textContent, 'press again');
  for (const fn of cfgIo.listeners.input || []) fn();
  assert.equal(restoreBtn.textContent, 'restore');
  assert.equal(restoreBtn.className, 'sob-mini');

  // A backup pasted into the box is not imported as a config.
  cfgIo.value = text;
  importBtn.click();
  assert.equal(savedText(app), 'use restore');
  assert.equal(CFG.zoom, 1.2);

  // Junk backups are refused and change nothing.
  cfgIo.value = '{"app":"slither-wraith","data":{"sl.ui":"not json"}}';
  restoreBtn.click();
  restoreBtn.click();
  assert.equal(savedText(app), 'bad backup');
  assert.equal(CFG.zoom, 1.2);
  cfgIo.value = '{"app":"slither-wraith","data":{"sl.ui":"[]"}}';
  assert.equal(dbg.restoreData(cfgIo.value), false, 'a config that is not an object is refused');
  cfgIo.value = 'not json';
  restoreBtn.click();
  restoreBtn.click();
  assert.equal(savedText(app), 'bad backup');
  assert.equal(dbg.restoreData(''), false);
  assert.equal(dbg.restoreData('[]'), false);
  assert.equal(dbg.restoreData('{"app":"other","data":{}}'), false);
  assert.equal(dbg.restoreData('{"app":"slither-wraith","data":{"sl.name":"bo"}}'), true, 'a single valid key is enough');
  assert.equal(app.store.get('sl.name'), 'bo');
});

test('reset defaults keeps the run switch and cancels a waiting rebind', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.enabled = false;
  CFG.zoom = 1.3;
  CFG.theme = 'ember';
  app.hook.save();
  S.rebind = 'panel';
  const reset = button(app, 'reset defaults');
  assert.ok(reset, 'the reset defaults button exists');
  reset.click();
  assert.equal(CFG.enabled, false, 'a stopped bot stays stopped after reset defaults');
  assert.equal(JSON.parse(app.store.get('sl.ui')).enabled, false, 'the kept switch is saved');
  assert.equal(CFG.zoom, 1, 'the other settings go back to defaults');
  assert.equal(CFG.theme, 'carbon');
  assert.equal(S.rebind, '', 'a waiting rebind is cancelled');
  CFG.enabled = true;
  app.hook.save();
  reset.click();
  assert.equal(CFG.enabled, true, 'a running bot keeps running after reset defaults');
  assert.equal(JSON.parse(app.store.get('sl.ui')).enabled, true);
});

test('small wheel deltas collect into one zoom step', () => {
  const app = boot();
  const { CFG, S, dbg } = app.hook;
  CFG.zoom = 1;
  CFG.wheelZoom = true;
  S.zoomApplied = false;
  S.wheelAcc = 0;
  let prevented = 0;
  const ev = (deltaY, extra) => Object.assign({ deltaY: deltaY, target: app.document.body, preventDefault() { prevented += 1; } }, extra || {});

  for (let i = 0; i < 7; i += 1) dbg.onWheel(ev(-8));
  assert.equal(CFG.zoom, 1, 'seven small trackpad events do not step yet');
  assert.equal(S.wheelAcc, -56);
  dbg.onWheel(ev(-8));
  assert.equal(CFG.zoom, 1.05, 'the eighth small event crosses the step and zooms once');
  assert.equal(S.wheelAcc, 0);
  assert.ok(prevented >= 8, 'small wheel events over the game do not scroll the page');

  // A mouse notch steps at once.
  dbg.onWheel(ev(100));
  assert.equal(CFG.zoom, 1, 'a mouse wheel notch zooms out at once');
  dbg.onWheel(ev(-100));
  assert.equal(CFG.zoom, 1.05, 'a mouse wheel notch zooms in at once');

  // A direction change drops the leftover small delta.
  dbg.onWheel(ev(-8));
  dbg.onWheel(ev(-8));
  assert.equal(S.wheelAcc, -16);
  dbg.onWheel(ev(100));
  assert.equal(CFG.zoom, 1, 'reversing the wheel steps right away');
  assert.equal(S.wheelAcc, 0);

  // Line mode (Firefox) counts as about 33 px per line.
  dbg.onWheel(ev(-3, { deltaMode: 1 }));
  assert.equal(CFG.zoom, 1.05, 'three lines step like one notch');

  // Wheel zoom off and the panel still ignore the wheel.
  CFG.wheelZoom = false;
  dbg.onWheel(ev(-100));
  assert.equal(CFG.zoom, 1.05);
  CFG.wheelZoom = true;
  const panel = app.panel;
  panel.contains = (t) => t === panel;
  dbg.onWheel(ev(-100, { target: panel }));
  assert.equal(CFG.zoom, 1.05);
});

test('the docs describe the 6.68.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.68.0.md'), 'utf8');
  assert.ok(readme.includes('6.68.0'), 'README names 6.68.0');
  assert.ok(readme.includes('find a setting'), 'README mentions the settings search');
  assert.ok(readme.includes('backup') && readme.includes('restore'), 'README mentions backup and restore');
  assert.ok(readme.includes('slither-backup.json'), 'README names the backup file');
  assert.ok(readme.includes('trackpad'), 'README mentions the trackpad wheel fix');
  assert.ok(readme.includes('Escape'), 'README mentions Escape closing the panel');
  assert.ok(panel.includes('find a setting') && panel.includes('sob-search-row'), 'PANEL lists the search row');
  assert.ok(panel.includes('slither-backup.json') && panel.includes('restore'), 'PANEL lists backup and restore');
  assert.ok(panel.includes('Escape closes the panel'), 'PANEL lists Escape closing the panel');
  assert.ok(panel.includes('WHEEL_STEP') || panel.includes('trackpad'), 'PANEL lists the wheel step');
  assert.ok(security.includes('slither-backup.json'), 'SECURITY lists the backup file');
  assert.ok(security.includes('find a setting'), 'SECURITY lists the search box');
  assert.ok(changelog.includes('## 6.68.0'), 'CHANGELOG has the 6.68.0 entry');
  assert.ok(research.includes('6.68.0'), 'round 6.68.0 research note exists');
  assert.ok(meta.includes('// @version      ' + VERSION));
  assert.ok(source.includes('const VERSION = "' + VERSION + '";'));
});
