'use strict';

// Round 6.45: self update. The script checks GitHub releases, downloads from
// raw at the tag (CORS *), checks the SHA-256 against the release asset digest
// and SHA256SUMS.txt, checks the @version, and saves the verified code for the
// next load. On boot the saved copy runs first; if it fails to boot the script
// rolls back to the installed copy and never runs that hash again.
// Every test is offline: fetch and localStorage are mocks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'slither-wraith.user.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const TAG = '9.9.9';
const ASSET = 'https://github.com/ezurinho/slither-wraith/releases/download/v9.9.9/slither-wraith.user.js';
const RAW = 'https://raw.githubusercontent.com/ezurinho/slither-wraith/v9.9.9/slither-wraith.user.js';
const SUMS = 'https://raw.githubusercontent.com/ezurinho/slither-wraith/v9.9.9/SHA256SUMS.txt';
const API = 'https://api.github.com/repos/ezurinho/slither-wraith/releases/latest';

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

function collectSob(node, out) {
  if (!node) return;
  if (typeof node.className === 'string' && node.className.split(/\s+/).includes('sob')) out.push(node);
  const kids = node.children || [];
  for (let i = 0; i < kids.length; i += 1) collectSob(kids[i], out);
}

function boot(initialStore, options) {
  const opts = options || {};
  const elements = opts.elements || {};
  const store = new Map(Object.entries(initialStore || {}));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      if (opts.setItemThrows && opts.setItemThrows(key, String(value))) throw new Error('QuotaExceededError');
      store.set(key, String(value));
    },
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
    querySelectorAll(sel) {
      if (sel !== '.sob') return [];
      const out = [];
      collectSob(document.body, out);
      return out;
    },
  };
  document.documentElement = document.body;
  let painted = null;
  const reloads = [];
  const opened = [];
  const window = {
    addEventListener() {},
    removeEventListener() {},
    location: { reload: () => { reloads.push(1); } },
    open: (url) => { opened.push(String(url)); },
  };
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
    location: { origin: 'https://slither.io', protocol: 'https:', hostname: 'slither.io', reload: () => { reloads.push(1); } },
    fetch: opts.fetch,
    Blob: function (parts, init) { this.parts = parts; this.type = init && init.type; },
    console,
  };
  sandbox.document.defaultView = window;
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => el.className.includes(cls));
  return {
    store, window, document, reloads, opened,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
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

const tick = (ms) => new Promise((resolve) => setTimeout(resolve, ms || 30));
const isFavicon = (url) => String(url).includes('/favicon.ico');
const shaOf = (text) => crypto.createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex');
const bytesOf = (text) => new TextEncoder().encode(text).buffer;

function headerOf(version, extra) {
  return '// ==UserScript==\n// @name Slither Wraith\n// @version      ' + version + '\n' + (extra || '') + '// ==/UserScript==\n';
}

function newerSource(version) {
  return source
    .replace(/\/\/ @version\s+6\.52\.0/, '// @version      ' + version)
    .replace('const VERSION = "6.52.0";', 'const VERSION = "' + version + '";');
}

function stageRecord(code, version) {
  return JSON.stringify({ v: version, sha256: shaOf(code), at: Date.now(), from: VERSION, code: code });
}

function releaseJson(body, opts) {
  const o = opts || {};
  const code = o.code || body;
  const sha = o.sha || shaOf(code);
  const assets = o.assets || [
    { name: 'slither-wraith.user.js', browser_download_url: ASSET, digest: o.digest === undefined ? 'sha256:' + sha : o.digest },
    { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/ezurinho/slither-wraith/releases/download/v9.9.9/SHA256SUMS.txt', digest: 'sha256:' + 'c'.repeat(64) },
  ];
  return { tag_name: 'v' + TAG, body: body, assets: assets };
}

test('6.45 source contract: version pins, bootstrap order and update helpers', () => {
  assert.match(source, /\/\/ @version\s+6\.52\.0/);
  assert.match(source, /const VERSION = "6\.52\.0";/);
  assert.equal(VERSION, '6.52.0');
  assert.match(source, /const UPDATE_STAGE_KEY = "sl\.upd\.stage";/);
  assert.match(source, /const UPDATE_FAIL_KEY = "sl\.upd\.failed";/);
  assert.match(source, /const UPDATE_LAST_KEY = "sl\.upd\.last";/);
  assert.match(source, /const BOOT_OK = Symbol\.for\("f7a4"\);/);
  assert.match(source, /stagedBoot = runStagedUpdate\(\)/);
  assert.ok(source.indexOf('stagedBoot = runStagedUpdate()') < source.indexOf('document[GUARD] = 1;'), 'the staged copy runs before the guard is set');
  assert.match(source, /new Function\(stage\.code\)/);
  assert.match(source, /if \(document\[UPDATE_BOOTSTRAP\]\) return false;/);
  assert.match(source, /document\[BOOT_OK\] = VERSION;/);
  assert.match(source, /UPDATE_RAW_BASE \+ tag \+ "\/slither-wraith\.user\.js"/);
  assert.match(source, /function parseDigest\(digest\)/);
  assert.match(source, /function verifyBytes\(bytes, tag, expected\)/);
  assert.match(source, /function stageVerifiedUpdate\(info\)/);
  assert.match(source, /function runStagedUpdate\(\)/);
  assert.match(source, /\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/slither-wraith\/releases\/latest\/download\/slither-wraith\.meta\.js/);
  assert.match(source, /\/\/ @downloadURL\s+https:\/\/github\.com\/ezurinho\/slither-wraith\/releases\/latest\/download\/slither-wraith\.user\.js/);
});

test('parseDigest reads sha256 digests and fails closed on junk', () => {
  const app = boot();
  const { parseDigest } = app.hook.dbg;
  const hex = 'ab'.repeat(32);
  assert.equal(parseDigest('sha256:' + hex), hex);
  assert.equal(parseDigest('SHA256:' + hex.toUpperCase()), hex);
  assert.equal(parseDigest('  sha256:' + hex + '  '), hex);
  assert.equal(parseDigest('sha512:' + hex), '');
  assert.equal(parseDigest('sha256:abc'), '');
  assert.equal(parseDigest(''), '');
  assert.equal(parseDigest(null), '');
});

test('utf8 helpers match node and sha256Hex agrees with node crypto', () => {
  const app = boot();
  const { utf8Bytes, utf8Text, sha256Hex } = app.hook.dbg;
  for (const text of ['', 'abc', 'hola · ni\u00f1o', 'snake \ud83d\udc0d', '\u4e2d\u6587']) {
    const bytes = utf8Bytes(text);
    assert.deepEqual([...bytes], [...Buffer.from(text, 'utf8')]);
    assert.equal(utf8Text(bytes), text);
    assert.equal(sha256Hex(bytes), shaOf(text));
  }
});

test('verifyBytes requires a matching hash and the tag version', () => {
  const app = boot();
  const { verifyBytes } = app.hook.dbg;
  const body = headerOf(TAG, '// @description ok\n');
  const bytes = new TextEncoder().encode(body);
  const good = shaOf(body);
  const bad = 'ab'.repeat(32);
  assert.equal(verifyBytes(bytes, TAG, []), 'checksum missing');
  assert.equal(verifyBytes(bytes, TAG, undefined), 'checksum missing');
  assert.equal(verifyBytes(bytes, TAG, [bad]), 'checksum mismatch');
  assert.equal(verifyBytes(bytes, TAG, [good, bad]), 'checksum mismatch');
  assert.equal(verifyBytes(bytes, TAG, [good, good]), '');
  assert.equal(verifyBytes(bytes, 'v' + TAG, [good]), '');
  const old = headerOf('9.9.8', '// @description old\n');
  assert.equal(verifyBytes(new TextEncoder().encode(old), TAG, [shaOf(old)]), 'version mismatch');
  assert.equal(verifyBytes(new TextEncoder().encode('no header here'), TAG, [shaOf('no header here')]), 'version mismatch');
  assert.equal(verifyBytes(bytes, '', [good]), 'version mismatch');
});

test('expectedHashes collects the API digest and the SHA256SUMS line', async () => {
  const body = headerOf(TAG);
  const good = shaOf(body);
  const sums = good + '  slither-wraith.user.js\n' + 'cd'.repeat(32) + '  slither-wraith.meta.js\n';
  const calls = [];
  const app = boot({}, {
    fetch: async (url) => {
      if (isFavicon(url)) return { ok: false, status: 404 };
      calls.push(String(url));
      if (String(url) === SUMS) return { ok: true, status: 200, text: async () => sums };
      return { ok: false, status: 404 };
    },
  });
  const { expectedHashes } = app.hook.dbg;
  const both = await expectedHashes(TAG, 'sha256:' + good, '');
  assert.deepEqual(Array.from(both), [good, good]);
  assert.equal(calls[0], SUMS);
  assert.equal(calls.length, 1, 'stops after the digest and one sum');

  const digestOnly = await expectedHashes(TAG, 'sha256:' + good, 'https://evil.example/SHA256SUMS.txt');
  assert.deepEqual(Array.from(digestOnly), [good, good]);

  const noDigest = await expectedHashes(TAG, '', '');
  assert.deepEqual(Array.from(noDigest), [good], 'without a digest the SHA256SUMS line is enough');

  const empty = boot({}, { fetch: async () => ({ ok: false, status: 404 }) });
  assert.deepEqual(Array.from(await empty.hook.dbg.expectedHashes(TAG, '', '')), []);
  assert.deepEqual(Array.from(await empty.hook.dbg.expectedHashes(TAG, 'sha256:' + good, 'https://evil.example/x')), [good]);
});

test('stageVerifiedUpdate downloads from raw, verifies and saves the stage', async () => {
  const body = headerOf(TAG, '// @description new build\n');
  const sha = shaOf(body);
  const sums = sha + '  slither-wraith.user.js\n';
  const calls = [];
  const app = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(body) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sums };
      throw new Error('CORS blocked: ' + u);
    },
  });
  const res = await app.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW, ASSET], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(res.ok, true);
  assert.equal(res.v, TAG);
  assert.equal(res.sha256, sha);
  assert.equal(calls[0], RAW, 'raw at the tag is tried first');
  assert.ok(!calls.includes(ASSET), 'the release asset URL is not needed');
  const saved = JSON.parse(app.store.get('sl.upd.stage'));
  assert.equal(saved.v, TAG);
  assert.equal(saved.sha256, sha);
  assert.equal(saved.code, body);
  assert.equal(saved.from, VERSION);
  const read = app.hook.dbg.readStagedUpdate();
  assert.equal(read.v, TAG);
  assert.equal(read.code, body);
});

test('stageVerifiedUpdate falls back to the release asset URL when raw fails', async () => {
  const body = headerOf(TAG, '// @description fallback\n');
  const sha = shaOf(body);
  const calls = [];
  const app = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === ASSET) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(body) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sha + '  slither-wraith.user.js\n' };
      throw new Error('offline');
    },
  });
  const res = await app.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW, ASSET], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(res.ok, true);
  assert.ok(calls.includes(RAW) && calls.includes(ASSET));
  assert.equal(JSON.parse(app.store.get('sl.upd.stage')).v, TAG);
});

test('stageVerifiedUpdate fails closed on bad hash, missing sum, wrong version, bad url and full storage', async () => {
  const body = headerOf(TAG, '// @description ok\n');
  const sha = shaOf(body);
  const sums = sha + '  slither-wraith.user.js\n';
  const serve = (opts) => async (url) => {
    const u = String(url);
    if (isFavicon(u)) return { ok: false, status: 404 };
    if (u === RAW) {
      const bytes = opts.tamper ? headerOf(TAG, '// @description evil\n') : body;
      return { ok: true, status: 200, arrayBuffer: async () => bytesOf(bytes) };
    }
    if (u === SUMS) {
      if (opts.noSums) return { ok: false, status: 404 };
      return { ok: true, status: 200, text: async () => (opts.wrongSums ? 'ef'.repeat(32) + '  slither-wraith.user.js\n' : sums) };
    }
    throw new Error('offline');
  };

  const tampered = boot({}, { fetch: serve({ tamper: true }) });
  const r1 = await tampered.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r1.ok, false);
  assert.equal(r1.reason, 'checksum mismatch');
  assert.equal(tampered.store.has('sl.upd.stage'), false);

  const cross = boot({}, { fetch: serve({ wrongSums: true }) });
  const r2 = await cross.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r2.reason, 'checksum mismatch', 'the digest and SHA256SUMS must agree');
  assert.equal(cross.store.has('sl.upd.stage'), false);

  const missing = boot({}, { fetch: serve({ noSums: true }) });
  const r3 = await missing.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: '', sumsUrl: '' });
  assert.equal(r3.reason, 'checksum missing');
  assert.equal(missing.store.has('sl.upd.stage'), false);

  const old = headerOf('9.9.8', '// @description old\n');
  const oldSha = shaOf(old);
  const wrongVer = boot({}, {
    fetch: async (url) => {
      if (isFavicon(url)) return { ok: false, status: 404 };
      if (String(url) === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(old) };
      return { ok: true, status: 200, text: async () => oldSha + '  slither-wraith.user.js\n' };
    },
  });
  const r4 = await wrongVer.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: 'sha256:' + oldSha, sumsUrl: '' });
  assert.equal(r4.reason, 'version mismatch');
  assert.equal(wrongVer.store.has('sl.upd.stage'), false);

  let fetched = 0;
  const badUrl = boot({}, { fetch: async (url) => { if (isFavicon(url)) return { ok: false, status: 404 }; fetched += 1; throw new Error('no'); } });
  const r5 = await badUrl.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: ['https://evil.example/slither-wraith.user.js'], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r5.reason, 'bad url');
  assert.equal(fetched, 0);

  const notNewer = boot({}, { fetch: async (url) => { if (isFavicon(url)) return { ok: false, status: 404 }; fetched += 1; throw new Error('no'); } });
  const r6 = await notNewer.hook.dbg.stageVerifiedUpdate({ tag: VERSION, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r6.reason, 'not newer');
  assert.equal(fetched, 0);

  const full = boot({}, {
    setItemThrows: (key) => key === 'sl.upd.stage',
    fetch: serve({}),
  });
  const r7 = await full.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r7.reason, 'storage full');
  assert.equal(full.store.has('sl.upd.stage'), false);

  const failedBefore = boot({ 'sl.upd.failed': JSON.stringify({ v: TAG, sha256: sha, reason: 'boot' }) }, { fetch: serve({}) });
  const r8 = await failedBefore.hook.dbg.stageVerifiedUpdate({ tag: TAG, urls: [RAW], digest: 'sha256:' + sha, sumsUrl: '' });
  assert.equal(r8.reason, 'boot failed before');
  assert.equal(failedBefore.store.has('sl.upd.stage'), false);
});

test('checkUpdate auto-downloads, verifies and stages with no clicks', async () => {
  const body = headerOf(TAG, '// @description auto\n');
  const sha = shaOf(body);
  const sums = sha + '  slither-wraith.user.js\n';
  const calls = [];
  const e = els();
  boot({}, {
    elements: e,
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === API) return { ok: true, status: 200, json: async () => releaseJson('- New auto update\n- More', { code: body, sha: sha }) };
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(body) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sums };
      throw new Error('CORS blocked: ' + u);
    },
  });
  await tick();
  assert.equal(calls[0], API);
  assert.ok(calls.includes(RAW), 'downloads from raw at the tag');
  assert.ok(calls.includes(SUMS), 'reads SHA256SUMS.txt from raw at the tag');
  assert.ok(!calls.includes(ASSET), 'never needs the CORS-blocked release asset URL');
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd'].dataset.ready, '1');
  assert.equal(e['sob-upd'].dataset.tag, TAG);
  assert.equal(e['sob-upd-label'].textContent, 'update v' + TAG + ' ready');
  assert.equal(e['sob-upd-get'].textContent, 'reload');
  assert.equal(e['sob-upd-get'].hidden, false);
  assert.equal(e['sob-upd-note'].textContent, 'reload to use v' + TAG);
  assert.equal(e['sob-upd-note'].className, 'sob-note on');
});

test('checkUpdate fails closed and shows the reason when the download is bad', async () => {
  const body = headerOf(TAG, '// @description real\n');
  const sha = shaOf(body);
  const e = els();
  const app = boot({}, {
    elements: e,
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      if (u === API) return { ok: true, status: 200, json: async () => releaseJson('- New thing', { code: body, sha: sha }) };
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(headerOf(TAG, '// @description evil\n')) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sha + '  slither-wraith.user.js\n' };
      throw new Error('offline');
    },
  });
  await tick();
  assert.equal(app.store.has('sl.upd.stage'), false, 'a bad file is never staged');
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd'].dataset.ready, '');
  assert.equal(e['sob-upd-label'].textContent, 'update v' + TAG);
  assert.equal(e['sob-upd-get'].textContent, 'download v' + TAG);
  assert.equal(e['sob-upd-note'].textContent, 'checksum mismatch - not updated');
  assert.equal(app.store.has('sl.upd.at'), false, 'the cache is cleared so the next load retries');
});

test('checkUpdate does not auto-download without the API asset digest', async () => {
  const calls = [];
  const e = els();
  const app = boot({}, {
    elements: e,
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === API) {
        return { ok: true, status: 200, json: async () => ({ tag_name: 'v' + TAG, body: '- New thing', assets: [] }) };
      }
      throw new Error('unexpected ' + u);
    },
  });
  await tick();
  assert.deepEqual(calls, [API], 'no download without an API asset and digest');
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd-label'].textContent, 'update v' + TAG);
  assert.equal(e['sob-upd-note'].textContent, 'New thing');
  assert.equal(app.store.has('sl.upd.stage'), false);
});

test('a cached check with a staged update paints ready with no network call and reloads on click', async () => {
  const body = headerOf(TAG, '// @description staged\n');
  const e = els();
  let calls = 0;
  const app = boot({}, {
    elements: e,
    fetch: async (url) => { if (String(url).includes('github')) calls += 1; throw new Error('offline'); },
  });
  await tick();
  calls = 0;
  app.hook.dbg.saveStagedUpdate(TAG, shaOf(body), body);
  app.hook.dbg.paintUpdateFromCache({ latest: TAG, note: 'Radar update', asset: ASSET });
  assert.equal(calls, 0, 'the cached result is painted without a fetch');
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd'].dataset.ready, '1');
  assert.equal(e['sob-upd-label'].textContent, 'update v' + TAG + ' ready');
  assert.equal(e['sob-upd-get'].textContent, 'reload');
  assert.equal(e['sob-upd-note'].textContent, 'reload to use v' + TAG);
  e['sob-upd-get'].click();
  assert.equal(app.reloads.length, 1, 'the reload link reloads the page');
  assert.equal(app.opened.length, 0);
});

test('a verified staged script boots on the next load and keeps the stage', () => {
  const newer = newerSource(TAG);
  const app = boot({ 'sl.upd.stage': stageRecord(newer, TAG) });
  assert.equal(app.bootOk, TAG, 'the staged version booted');
  assert.ok(app.hook && app.hook.dbg, 'the staged copy exposed its hook');
  assert.equal(app.panel && app.panel.className.includes('sob-panel'), true);
  const panels = [];
  collectSob(app.document.body, panels);
  assert.equal(panels.filter((n) => n.className.includes('sob-panel')).length, 1, 'only the staged copy mounts a panel');
  assert.ok(app.store.has('sl.upd.stage'), 'the stage stays for the next load until the installed copy catches up');
  const last = JSON.parse(app.store.get('sl.upd.last'));
  assert.equal(last.ok, true);
  assert.equal(last.v, TAG);
  assert.equal(last.from, VERSION);
  assert.equal(app.store.has('sl.upd.failed'), false);
});

test('a staged script that throws rolls back to the installed copy and is remembered as failed', () => {
  const bad = headerOf(TAG) + '(function () { window.__stagedRan = (window.__stagedRan || 0) + 1; throw new Error("boom"); })();\n';
  const record = stageRecord(bad, TAG);
  const app = boot({ 'sl.upd.stage': record });
  assert.equal(app.window.__stagedRan, 1, 'the staged copy ran once');
  assert.equal(app.bootOk, VERSION, 'the installed copy booted after the rollback');
  assert.ok(app.hook && app.hook.dbg);
  assert.equal(app.store.has('sl.upd.stage'), false, 'the bad stage is dropped');
  const failed = JSON.parse(app.store.get('sl.upd.failed'));
  assert.equal(failed.v, TAG);
  assert.equal(failed.sha256, shaOf(bad));
  assert.equal(failed.reason, 'boot');
  const last = JSON.parse(app.store.get('sl.upd.last'));
  assert.equal(last.ok, false);
  assert.equal(last.reason, 'boot');
  assert.equal(app.document[Symbol.for('f7a1')], 1, 'the guard is reset for the installed copy');

  // The same hash is never tried again, even if it shows up in the stage key.
  const again = boot({ 'sl.upd.stage': record, 'sl.upd.failed': JSON.stringify(failed) });
  assert.equal(again.window.__stagedRan, undefined, 'a failed hash is not evaluated again');
  assert.equal(again.bootOk, VERSION);
  assert.equal(again.store.has('sl.upd.stage'), false);
});

test('a staged script that never sets the boot marker rolls back too', () => {
  const quiet = headerOf(TAG) + '(function () { window.__quiet = 1; })();\n';
  const app = boot({ 'sl.upd.stage': stageRecord(quiet, TAG) });
  assert.equal(app.window.__quiet, 1);
  assert.equal(app.bootOk, VERSION);
  assert.equal(app.store.has('sl.upd.stage'), false);
  assert.equal(JSON.parse(app.store.get('sl.upd.failed')).reason, 'boot');
});

test('a tampered or mislabeled stage is dropped without running', () => {
  const code = headerOf(TAG) + '(function () { window.__pwned = 1; })();\n';
  const other = headerOf(TAG) + '(function () { window.__other = 1; })();\n';
  const tampered = JSON.stringify({ v: TAG, sha256: shaOf(code), at: Date.now(), from: VERSION, code: other });
  const app = boot({ 'sl.upd.stage': tampered });
  assert.equal(app.window.__pwned, undefined);
  assert.equal(app.window.__other, undefined, 'a hash mismatch is never evaluated');
  assert.equal(app.bootOk, VERSION);
  assert.equal(app.store.has('sl.upd.stage'), false);
  assert.equal(app.store.has('sl.upd.failed'), false, 'tamper is not a boot failure');

  const mislabeled = JSON.stringify({ v: TAG, sha256: shaOf(code), at: Date.now(), from: VERSION, code: headerOf('9.9.8') + '(function () { window.__pwned = 1; })();\n' });
  const app2 = boot({ 'sl.upd.stage': mislabeled });
  assert.equal(app2.window.__pwned, undefined, 'a header version mismatch is never evaluated');
  assert.equal(app2.bootOk, VERSION);
  assert.equal(app2.store.has('sl.upd.stage'), false);
});

test('an older or equal staged copy never runs (no downgrade)', () => {
  const oldCode = headerOf('6.44.0') + '(function () { window.__old = 1; })();\n';
  const old = boot({ 'sl.upd.stage': stageRecord(oldCode, '6.44.0') });
  assert.equal(old.window.__old, undefined);
  assert.equal(old.bootOk, VERSION);
  assert.equal(old.store.has('sl.upd.stage'), false);

  const sameCode = headerOf(VERSION) + '(function () { window.__same = 1; })();\n';
  const same = boot({ 'sl.upd.stage': stageRecord(sameCode, VERSION) });
  assert.equal(same.window.__same, undefined);
  assert.equal(same.bootOk, VERSION);
  assert.equal(same.store.has('sl.upd.stage'), false);
});

test('saveVerifiedUpdate tries raw at the tag first and keeps the fail-closed checks', async () => {
  const body = headerOf(TAG, '// @description manual\n');
  const sha = shaOf(body);
  const sums = sha + '  slither-wraith.user.js\n';
  const calls = [];
  const app = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === RAW) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(body) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sums };
      throw new Error('CORS blocked: ' + u);
    },
  });
  const box = makeElement('div');
  assert.equal(await app.hook.dbg.saveVerifiedUpdate(ASSET, TAG, box), true);
  assert.equal(calls[0], RAW, 'raw at the tag is tried before the release asset URL');
  assert.ok(!calls.includes(ASSET));
  assert.match(box.textContent, /saved slither-wraith-9\.9\.9\.user\.js \(sha256 ok\)/);

  const fallbackCalls = [];
  const fallback = boot({}, {
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      fallbackCalls.push(u);
      if (u === ASSET) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(body) };
      if (u === SUMS) return { ok: true, status: 200, text: async () => sums };
      throw new Error('offline');
    },
  });
  const box2 = makeElement('div');
  assert.equal(await fallback.hook.dbg.saveVerifiedUpdate(ASSET, TAG, box2), true);
  assert.ok(fallbackCalls.includes(RAW) && fallbackCalls.includes(ASSET));
});

test('checkUpdate falls back to raw main meta without auto-downloading', async () => {
  const calls = [];
  const e = els();
  const app = boot({}, {
    elements: e,
    fetch: async (url) => {
      const u = String(url);
      if (isFavicon(u)) return { ok: false, status: 404 };
      calls.push(u);
      if (u === API) throw new Error('rate limited');
      if (u === 'https://raw.githubusercontent.com/ezurinho/slither-wraith/main/slither-wraith.meta.js') {
        return { ok: true, status: 200, text: async () => '// @version      ' + TAG + '\n' };
      }
      throw new Error('offline');
    },
  });
  await tick();
  assert.equal(e['sob-upd'].dataset.state, 'new');
  assert.equal(e['sob-upd'].dataset.ready, '');
  assert.equal(e['sob-upd-label'].textContent, 'update v' + TAG);
  assert.equal(e['sob-upd-get'].textContent, 'download v' + TAG);
  assert.equal(app.store.has('sl.upd.stage'), false, 'no auto-download without the API digest');
  assert.ok(!calls.includes(RAW), 'the script is not downloaded on the fallback path');
});

test('newerVersion compares dotted versions and ignores a leading v', () => {
  const app = boot();
  const { newerVersion } = app.hook.dbg;
  assert.equal(newerVersion('6.52.0', '6.52.0'), false);
  assert.equal(newerVersion('6.52.1', '6.52.0'), true);
  assert.equal(newerVersion('6.51.9', '6.52.0'), false);
  assert.equal(newerVersion('v6.52.0', '6.47.0'), true);
  assert.equal(newerVersion('7.0', '6.99.99'), true);
  assert.equal(newerVersion('6.47', '6.52.0'), false);
});
