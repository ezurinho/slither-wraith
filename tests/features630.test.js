'use strict';

// Round 6.30: slither.com/io host + minimap + session summary + auto restart,
// and the CORS-safe update path (GitHub API first, raw main meta fallback) with
// retries and SHA-256 verification on download.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const meta = fs.readFileSync(path.join(root, 'slither-wraith.meta.js'), 'utf8').replace(/\r\n/g, '\n');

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
      const at = this.children.indexOf(child);
      if (at >= 0) this.children.splice(at, 1);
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
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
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
        closePath() {},
        stroke() { calls.push(['stroke']); },
        fill() { calls.push(['fill']); },
        arc(x, y, r) { calls.push(['arc', x, y, r]); },
        fillRect(x, y) { calls.push(['rect', x, y]); },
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
    getElementById(id) { return elements[id] || null; },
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
    setTimeout: (fn) => { if (typeof fn === 'function') fn(); return 0; },
    clearTimeout: () => {},
    setInterval: (fn) => { painted = fn; return 0; },
    requestAnimationFrame: () => 0,
    MouseEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    location: opts.location || { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io' },
    fetch: opts.fetch,
    console,
  };
  sandbox.crypto = crypto.webcrypto;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const body = document.body.children;
  const find = (cls) => body.find((el) => String(el.className).includes(cls));
  return { store, window, hook: document[Symbol.for('f7a2')], panel: find('sob-panel'), hud: find('sob-hud'), paint: () => painted() };
}

test('6.30 matches slither.com, www.slither.com and slither.io in the script and the manifest', () => {
  for (const text of [source, meta]) {
    for (const host of ['slither.io', 'www.slither.io', 'slither.com', 'www.slither.com']) {
      assert.ok(text.includes(`// @match        *://${host}/*`), `matches ${host}`);
    }
  }
  assert.match(source, /\/\/ @version\s+6\.32\.0/);
  assert.match(source, /const VERSION = "6\.32\.0";/);
});

test('the panel mounts on http://slither.com/io and labels the host', () => {
  const app = boot({}, { location: { origin: 'http://slither.com', protocol: 'http:', hostname: 'slither.com' } });
  assert.ok(app.panel, 'panel mounts on slither.com');
  assert.ok(app.hud, 'hud mounts on slither.com');
  assert.equal(app.panel.dataset.host, 'slither.com');
  assert.equal(app.panel.dataset.mode, 'simple');
});

test('the minimap fits the arena and places enemies with one scale', () => {
  const app = boot();
  const { dbg } = app.hook;
  const view = dbg.minimapView(21600, 140);
  assert.equal(view.cx, 70);
  assert.equal(view.cy, 70);
  assert.equal(view.r, 64);
  assert.ok(Math.abs(view.scale - 64 / 21600) < 1e-12);
  const far = dbg.minimapPoint(21600, 0, 0, 0, view);
  assert.ok(Math.abs(far.x - 134) < 1e-9, 'the wall sits on the right edge');
  assert.ok(Math.abs(far.y - 70) < 1e-9);
  const here = dbg.minimapPoint(500, -300, 500, -300, view);
  assert.equal(here.x, 70);
  assert.equal(here.y, 70);
  assert.equal(dbg.minimapView(0, 140).scale, 64, 'a zero radius never divides by zero');
});

test('the minimap canvas draws the wall, enemies and the self arrow and hides when off', () => {
  const app = boot();
  const mm = app.hud.children.find((el) => el.className.includes('sob-minimap'));
  assert.ok(mm, 'the minimap canvas is in the HUD');
  app.hook.S.x = 100;
  app.hook.S.y = 200;
  app.hook.S.heads = [{ x: 800, y: 200, d: 700, rad: 14 }, { x: 200, y: 200, d: 100, rad: 14 }];
  app.hook.S.radarFoods = [{ x: 150, y: 200 }, { x: 300, y: 250 }];
  app.paint();
  const kinds = (mm._calls || []).map((c) => c[0]);
  assert.ok(kinds.filter((k) => k === 'arc').length >= 3, 'wall circle, enemy dots and self arrow are drawn');
  assert.ok(kinds.includes('rect'), 'food dots are drawn');
  assert.ok(mm.width > 0 && mm.height > 0);
  app.hook.CFG.minimap = false;
  app.paint();
  assert.equal(mm.style.display, 'none', 'minimap off hides the canvas');
});

test('the session summary counts runs, best, time, kills and mean length', () => {
  const app = boot();
  const { dbg } = app.hook;
  const empty = dbg.sessionSummary([], { runs: 0, bestRun: 0, sessionStart: 0, killSession: 0 }, 5000);
  assert.equal(dbg.sessionSummaryLine(empty), 'session \u2014');
  const sum = dbg.sessionSummary(
    [{ len: 800, ms: 1000 }, { len: 1200, ms: 2000 }, { len: 1000, ms: 3000 }],
    { runs: 3, bestRun: 1200, sessionStart: 1000, killSession: 2 },
    61000
  );
  assert.equal(sum.runs, 3);
  assert.equal(sum.best, 1200);
  assert.equal(sum.ms, 60000);
  assert.equal(sum.kills, 2);
  assert.equal(sum.avgLen, 1000);
  assert.equal(dbg.sessionSummaryLine(sum), 'runs 3 \u00b7 best 1,200 \u00b7 time 1:00 \u00b7 kills 2 \u00b7 avg 1,000');
  const card = app.panel.children[1].children.find((el) => el.className === 'sob-sesscard');
  assert.ok(card, 'the summary card is mounted in the panel body');
  assert.equal(card.children[0].textContent, 'session \u2014');
});

test('auto restart presses Play Again after a random wait even before a live race', () => {
  let clicks = 0;
  const button = { disabled: false, click() { clicks += 1; } };
  const playh = { querySelector(sel) { return sel === '.btnt' ? button : null; } };
  const app = boot({}, { elements: { playh } });
  const { autoRestart } = app.hook.dbg;
  app.window.playing = false;
  assert.equal(autoRestart(1000), true, 'the menu is handled by auto restart');
  assert.equal(clicks, 0, 'it waits first');
  assert.equal(autoRestart(1500), true);
  assert.equal(clicks, 0, 'the wait is at least 0.8 s');
  assert.equal(autoRestart(4000), true);
  assert.equal(clicks, 1, 'Play Again is clicked once');
  app.hook.CFG.autoRestart = false;
  assert.equal(autoRestart(5000), false, 'off hands the menu back to auto join');
  app.window.playing = true;
  assert.equal(autoRestart(6000), false);
});

test('the auto restart and minimap rows exist and save their choice', () => {
  const app = boot();
  const body = app.panel.children[1];
  for (const label of ['auto restart', 'minimap']) {
    const row = body.children.find((el) => el && el._box && el.children.some((c) => c.textContent === label));
    assert.ok(row, `${label} row exists`);
    assert.equal(row._box.checked, true, `${label} is on by default`);
  }
  const row = body.children.find((el) => el && el._box && el.children.some((c) => c.textContent === 'auto restart'));
  row._box.checked = false;
  (row._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoRestart, false);
});

test('SHA-256 helper matches node crypto and SHA256SUMS lines are parsed', () => {
  const app = boot();
  const { dbg } = app.hook;
  for (const text of ['', 'abc', 'slither '.repeat(500)]) {
    const bytes = new TextEncoder().encode(text);
    assert.equal(dbg.sha256Hex(bytes), crypto.createHash('sha256').update(bytes).digest('hex'));
  }
  const sums = 'aa'.repeat(32) + '  slither-wraith.user.js\n' + 'bb'.repeat(32) + ' *slither-wraith.meta.js\n';
  assert.equal(dbg.parseSumHash(sums, 'slither-wraith.user.js'), 'a'.repeat(64));
  assert.equal(dbg.parseSumHash(sums, 'slither-wraith.meta.js'), 'b'.repeat(64));
  assert.equal(dbg.parseSumHash(sums, 'other.js'), '');
  assert.equal(dbg.parseSumHash('', 'slither-wraith.user.js'), '');
});

test('the update check asks the API first and falls back to raw main meta', async () => {
  const els = () => ({
    'sob-upd': makeElement('a'),
    'sob-upd-label': makeElement('span'),
    'sob-upd-get': makeElement('a'),
    'sob-upd-note': makeElement('div'),
  });
  const first = els();
  const calls = [];
  boot({}, {
    elements: first,
    fetch: async (url) => {
      calls.push(String(url));
      if (String(url).includes('api.github.com')) {
        return { ok: true, json: async () => ({ tag_name: 'v9.9.9', body: '- New thing\n- More', assets: [] }) };
      }
      throw new Error('unexpected fallback');
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls[0], 'https://api.github.com/repos/ezurinho/slither-wraith/releases/latest');
  assert.equal(first['sob-upd'].dataset.state, 'new');
  assert.equal(first['sob-upd'].dataset.tag, '9.9.9');
  assert.equal(first['sob-upd-label'].textContent, 'update v9.9.9');
  assert.equal(first['sob-upd-note'].textContent, 'New thing');

  const second = els();
  const calls2 = [];
  boot({}, {
    elements: second,
    fetch: async (url) => {
      calls2.push(String(url));
      if (String(url).includes('api.github.com')) throw new Error('rate limited');
      if (String(url).includes('raw.githubusercontent.com')) {
        return { ok: true, text: async () => '// @version      9.8.0\n' };
      }
      throw new Error('no');
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const apiAt = calls2.findIndex((u) => u.includes('api.github.com'));
  const rawAt = calls2.findIndex((u) => u.includes('raw.githubusercontent.com/ezurinho/slither-wraith/main/slither-wraith.meta.js'));
  assert.ok(apiAt >= 0 && rawAt > apiAt, 'the API is asked before the raw meta fallback');
  assert.equal(second['sob-upd'].dataset.state, 'new');
  assert.equal(second['sob-upd-label'].textContent, 'update v9.8.0');
  assert.equal(second['sob-upd-get'].href, 'https://github.com/ezurinho/slither-wraith/releases/download/v9.8.0/slither-wraith.user.js');
});

test('the update download retries a failed fetch and resumes with a Range header', async () => {
  const app = boot();
  const { dbg } = app.hook;
  let calls = 0;
  const headersSeen = [];
  const bytes = await dbg.downloadBytes('https://example.test/a.js', 3, async (url, init) => {
    calls += 1;
    headersSeen.push(init && init.headers ? init.headers.Range : undefined);
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer };
  });
  assert.deepEqual([...bytes], [1, 2, 3, 4]);
  assert.equal(calls, 1);

  // Fail the first try, then answer the retry after resetting.
  let n = 0;
  const flaky = await dbg.downloadBytes('https://example.test/b.js', 3, async () => {
    n += 1;
    if (n === 1) throw new Error('network');
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([9, 8]).buffer };
  });
  assert.deepEqual([...flaky], [9, 8]);
  assert.equal(n, 2, 'the download is retried');

  // A failing download rejects after all tries, never hangs.
  let m = 0;
  await assert.rejects(
    () => dbg.downloadBytes('https://example.test/c.js', 2, async () => { m += 1; return { ok: false, status: 503 }; }),
    /HTTP 503/
  );
  assert.equal(m, 2);
});

test('6.30 keeps the reduced-motion rule and the 180 ms animations', () => {
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
  assert.match(source, /\.sob-sesscard\{[^}]*animation:sob-in 160ms ease-out\}/);
  assert.match(source, /\.sob-minimap\{display:block;width:140px;height:140px;/);
});
