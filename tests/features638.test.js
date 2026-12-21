'use strict';

// Round 6.38: the update pill is silent unless a newer release exists, and it
// survives reloads. The finished check (tag, short note, asset URL) is cached
// in localStorage next to this release: a fresh cache repaints the footer with
// no network call (update pill when newer, hidden when up to date), and the
// pill is hidden in every state except "new" (idle, checking, ok, err).
// saveVerifiedUpdate fails closed: no matching SHA-256 or a file whose
// @version does not match the tag is never saved.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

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
    removeChild(child) {
      this.children = this.children.filter((c) => c !== child);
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
  window.URL = { createObjectURL: () => 'blob:slither', revokeObjectURL() {} };
  const navigator = { clipboard: { writeText: () => Promise.resolve() } };
  const sandbox = {
    window, document, localStorage, navigator,
    performance: { now: () => Date.now() },
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(Number(ms) || 0, 5)), clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: { origin: 'https://slither.io', protocol: 'https:' },
    fetch: opts.fetch,
    Blob: function (parts, init) { this.parts = parts; this.type = init && init.type; },
    console,
  };
  sandbox.document.defaultView = window;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return {
    store, window,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    paint: () => painted(),
  };
}

function els() {
  return {
    'sob-upd': makeElement('a'),
    'sob-upd-label': makeElement('span'),
    'sob-upd-get': makeElement('a'),
    'sob-upd-note': makeElement('div'),
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const ASSET = 'https://github.com/ezurinho/slither-wraith/releases/download/v9.9.9/slither-wraith.user.js';

test('6.38 source contract: version pins, silent idle pill and the cache helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.38\.0/);
  assert.match(source, /const VERSION = "6\.38\.0";/);
  assert.match(meta, /\/\/ @version\s+6\.38\.0/);
  assert.equal(VERSION, '6.38.0');
  assert.match(source, /link\.style\.display = \(state === "new"\) \? "" : "none";/);
  assert.match(source, /data-state="idle" style="display:none"/);
  assert.match(source, /function readUpdateCache\(\)/);
  assert.match(source, /function saveUpdateCache\(latest, note, asset\)/);
  assert.match(source, /function paintUpdateFromCache\(saved\)/);
  assert.match(source, /checksum missing - opening GitHub/);
  assert.match(source, /version mismatch - opening GitHub/);
  assert.match(source, /function bytesHead\(bytes, max\)/);
});

test('idle and checking states keep the pill hidden', async () => {
  const e = els();
  // A fetch that never settles leaves the pill in "checking": it must be hidden.
  boot({}, { elements: e, fetch: () => new Promise(() => {}) });
  await tick();
  assert.equal(e['sob-upd'].dataset.state, 'checking');
  assert.equal(e['sob-upd'].style.display, 'none', 'checking is silent');
});

test('a fresh cached newer release repaints the pill with no network call', async () => {
  const e = els();
  let calls = 0;
  const cache = JSON.stringify({ v: VERSION, at: Date.now(), latest: '9.9.9', note: 'Radar update', asset: ASSET });
  boot({ 'sl.upd.at': cache }, { elements: e, fetch: async (url) => { if (String(url).includes('github')) calls += 1; throw new Error('offline'); } });
  await tick();
  assert.equal(calls, 0, 'the cached result is painted without a fetch');
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd'].style.display, '');
  assert.equal(e['sob-upd-label'].textContent, 'update v9.9.9');
  assert.equal(e['sob-upd-note'].textContent, 'Radar update');
  assert.equal(e['sob-upd-note'].className, 'sob-note on');
  assert.equal(e['sob-upd-get'].hidden, false);
  assert.equal(e['sob-upd-get'].href, ASSET);
  assert.equal(e['sob-upd-get'].textContent, 'download v9.9.9');
});

test('a fresh cached up-to-date check stays silent and a stale one re-checks', async () => {
  const fresh = els();
  let freshCalls = 0;
  boot(
    { 'sl.upd.at': JSON.stringify({ v: VERSION, at: Date.now(), latest: VERSION, note: '', asset: '' }) },
    { elements: fresh, fetch: async (url) => { if (String(url).includes('github')) freshCalls += 1; throw new Error('offline'); } }
  );
  await tick();
  assert.equal(freshCalls, 0);
  assert.equal(fresh['sob-upd'].dataset.state, 'ok');
  assert.equal(fresh['sob-upd'].style.display, 'none');
  assert.equal(fresh['sob-upd-note'].className, 'sob-note');

  const stale = els();
  let staleCalls = 0;
  const old = Date.now() - 7 * 60 * 60 * 1000;
  boot(
    { 'sl.upd.at': JSON.stringify({ v: VERSION, at: old, latest: VERSION, note: '', asset: '' }) },
    {
      elements: stale,
      fetch: async (url) => {
        if (!String(url).includes('github')) return { ok: true, status: 200 };
        staleCalls += 1;
        return { ok: true, json: async () => ({ tag_name: 'v9.9.9', body: '- Fresh note\n- More', assets: [] }) };
      },
    }
  );
  await tick();
  assert.equal(staleCalls, 1, 'a stale cache re-checks');
  assert.equal(stale['sob-upd'].dataset.state, 'new');
  assert.equal(stale['sob-upd-label'].textContent, 'update v9.9.9');
  assert.equal(stale['sob-upd-note'].textContent, 'Fresh note');
});

test('a finished check stores the tag, note and asset URL for the next load', async () => {
  const e = els();
  const app = boot(
    {},
    { elements: e, fetch: async (url) => (String(url).includes('github') ? { ok: true, json: async () => ({ tag_name: 'v9.9.9', body: '- Cached note', assets: [] }) } : { ok: true, status: 200 }) }
  );
  await tick();
  const saved = JSON.parse(app.store.get('sl.upd.at'));
  assert.equal(saved.v, VERSION);
  assert.ok(Date.now() - saved.at < 60000);
  assert.equal(saved.latest, '9.9.9');
  assert.equal(saved.note, 'Cached note');
  assert.equal(saved.asset, ASSET);

  // A second load with the saved cache shows the same pill without the network.
  const again = els();
  let calls = 0;
  boot({ 'sl.upd.at': app.store.get('sl.upd.at') }, { elements: again, fetch: async (url) => { if (String(url).includes('github')) calls += 1; throw new Error('offline'); } });
  await tick();
  assert.equal(calls, 0);
  assert.equal(again['sob-upd'].dataset.state, 'new');
  assert.equal(again['sob-upd-note'].textContent, 'Cached note');
  assert.equal(again['sob-upd-get'].href, ASSET);
  void app.panel;
});

function bodyOf(version, extra) {
  return '// ==UserScript==\n// @name Slither Wraith\n// @version      ' + version + '\n' + (extra || '') + '// ==/UserScript==\n';
}

function updateFetch(body, opts) {
  const o = opts || {};
  const sha = crypto.createHash('sha256').update(body).digest('hex');
  const sums = o.sums === undefined ? sha + '  slither-wraith.user.js\n' : o.sums;
  return async (url) => {
    const u = String(url);
    if (u.endsWith('SHA256SUMS.txt')) {
      if (o.sumsThrow) throw new Error('offline');
      return { ok: true, status: 200, text: async () => sums };
    }
    return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
  };
}

test('saveVerifiedUpdate fails closed on missing or wrong checksum and wrong version', async () => {
  const body = bodyOf('9.9.9', '// @description ok\n');
  const okApp = boot({}, { fetch: updateFetch(body) });
  // Missing sums: never saved.
  const missing = boot({}, { fetch: updateFetch(body, { sumsThrow: true }) });
  const box1 = makeElement('div');
  assert.equal(await missing.hook.dbg.saveVerifiedUpdate(ASSET, '9.9.9', box1), false);
  assert.match(box1.textContent, /checksum missing/);

  // Wrong checksum: never saved.
  const wrong = boot({}, { fetch: updateFetch(body, { sums: 'ab'.repeat(32) + '  slither-wraith.user.js\n' }) });
  const box2 = makeElement('div');
  assert.equal(await wrong.hook.dbg.saveVerifiedUpdate(ASSET, '9.9.9', box2), false);
  assert.match(box2.textContent, /checksum mismatch/);

  // Right checksum, but the file says another version: never saved.
  const other = bodyOf('9.9.8', '// @description old\n');
  const mismatch = boot({}, { fetch: updateFetch(other) });
  const box3 = makeElement('div');
  assert.equal(await mismatch.hook.dbg.saveVerifiedUpdate(ASSET, '9.9.9', box3), false);
  assert.match(box3.textContent, /version mismatch/);

  // Good file: saved through the Blob link and reported with the sha256 mark.
  const box4 = makeElement('div');
  assert.equal(await okApp.hook.dbg.saveVerifiedUpdate(ASSET, '9.9.9', box4), true);
  assert.match(box4.textContent, /saved slither-wraith-9\.9\.9\.user\.js \(sha256 ok\)/);
});
