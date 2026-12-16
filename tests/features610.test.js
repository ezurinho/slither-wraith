'use strict';

// Round 6.10 features: config export/import and the lifetime death-cause breakdown.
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
  const elements = {};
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
  const sandbox = {
    window, document, localStorage,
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
  return { store, window, hook: document[Symbol.for('f7a2')], panel: find('sob-panel'), paint: () => painted() };
}

function panelBody(app) {
  return app.panel.children[1];
}

function configParts(app) {
  const body = panelBody(app);
  const sec = body.children.find((el) => el.className === 'sob-sec' && /config/.test(el.textContent));
  const io = body.children.find((el) => el.className === 'sob-io');
  const saved = body.children.find((el) => el.className === 'sob-saved');
  const btn = (name) => sec && sec.children.find((b) => b.textContent === name);
  return { sec, io, saved, exportBtn: btn('export'), importBtn: btn('import') };
}

test('config export and import round-trip a tuned setup, merge defaults and reject junk', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  const parts = configParts(app);
  assert.ok(parts.sec, 'the config section exists');
  assert.ok(parts.io, 'the config textarea exists');
  assert.equal(parts.io.tagName, 'TEXTAREA');
  assert.equal(parts.exportBtn.tagName, 'BUTTON');
  assert.equal(parts.importBtn.tagName, 'BUTTON');

  CFG.edgeGuard = false;
  CFG.radar = false;
  CFG.theme = 'ember';
  CFG.caution = 1.4;
  CFG.human.turnRate = 5;
  parts.exportBtn.click();
  const exported = JSON.parse(parts.io.value);
  assert.equal(exported.edgeGuard, false, 'export carries the toggles');
  assert.equal(exported.radar, false);
  assert.equal(exported.theme, 'ember');
  assert.equal(exported.caution, 1.4);
  assert.equal(exported.human.turnRate, 5);
  assert.equal(parts.saved.textContent, 'copied');

  CFG.edgeGuard = true;
  CFG.radar = true;
  CFG.theme = 'carbon';
  CFG.caution = 1.0;
  CFG.human.turnRate = 6.2;
  parts.importBtn.click();
  assert.equal(CFG.edgeGuard, false, 'import restores a toggle');
  assert.equal(CFG.radar, false);
  assert.equal(CFG.theme, 'ember', 'import restores the skin');
  assert.equal(CFG.caution, 1.4);
  assert.equal(CFG.human.turnRate, 5, 'import restores the human block');
  const stored = JSON.parse(app.store.get('sl.ui'));
  assert.equal(stored.edgeGuard, false, 'import is saved');
  assert.equal(stored.theme, 'ember');
  assert.equal(parts.saved.textContent, 'saved');
  const body = panelBody(app);
  const rowBox = (label) => {
    const row = body.children.find((el) => el && el._box && el.children.some((c) => c.textContent === label));
    return row ? row._box.checked : null;
  };
  assert.equal(rowBox('edge guard'), false, 'the edge guard row follows the import');
  assert.equal(rowBox('radar'), false, 'the radar row follows the import');
  assert.equal(app.panel.children[0].children[2].textContent, 'ember', 'the theme button shows the imported skin');

  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ lagGuard: false })), true);
  assert.equal(CFG.lagGuard, false);
  assert.equal(CFG.boost, true, 'a partial import keeps the defaults for missing keys');
  assert.equal(CFG.theme, 'carbon', 'missing theme falls back to carbon');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ theme: 'dark', caution: 999, lagMinFps: 0, huntAssist: true })), true);
  assert.equal(CFG.theme, 'carbon', 'dark is still accepted as the carbon alias');
  assert.equal(CFG.caution, 2, 'out-of-range numbers are clamped');
  assert.equal(CFG.lagMinFps, 5, 'the fps floor is clamped');
  assert.equal(CFG.huntAssist, true);

  const before = JSON.stringify(CFG);
  assert.equal(app.hook.dbg.importCfg('{oops'), false, 'broken json is refused');
  assert.equal(app.hook.dbg.importCfg('[1,2,3]'), false, 'an array is not a config');
  assert.equal(app.hook.dbg.importCfg('null'), false);
  assert.equal(app.hook.dbg.importCfg(''), false);
  assert.equal(JSON.stringify(CFG), before, 'a rejected import leaves the settings alone');
  parts.io.value = 'not json';
  parts.importBtn.click();
  assert.equal(parts.saved.textContent, 'bad config', 'a failed import says so');
  assert.equal(JSON.stringify(CFG), before);
});

test('lifetime causes count each death cause, persist across reloads and reset cleanly', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  const body = panelBody(app);
  const causes = body.children.find((el) => el.className === 'sob-causes');
  assert.ok(causes, 'the causes line lives in the panel body');
  assert.equal(causes.textContent, 'causes \u2014', 'a fresh install shows no causes');
  assert.deepEqual(JSON.parse(JSON.stringify(S.life.causes)), { wall: 0, enemy: 0, menu: 0 });

  const finish = (cause, peak) => {
    S.runOpen = true;
    S.runStartAt = 1000;
    S.peak = peak;
    app.hook.dbg.finishRun(3000, cause);
  };
  finish('wall', 500);
  finish('enemy', 700);
  finish('menu', 300);
  finish('enemy', 900);
  finish('nonsense', 200);
  assert.deepEqual(JSON.parse(JSON.stringify(S.life.causes)), { wall: 1, enemy: 3, menu: 1 }, 'each run lands under its cause');
  assert.deepEqual(JSON.parse(app.store.get('sl.life')).causes, { wall: 1, enemy: 3, menu: 1 }, 'causes are persisted');
  app.paint();
  assert.equal(causes.textContent, 'causes wall 1 \u00b7 enemy 3 \u00b7 menu 1');
  assert.ok(CFG, 'config is loaded');

  const lifeSec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset lifetime/.test(c.textContent)));
  lifeSec.children[0].click();
  assert.deepEqual(JSON.parse(JSON.stringify(S.life.causes)), { wall: 0, enemy: 0, menu: 0 }, 'reset lifetime clears the causes');
  assert.deepEqual(JSON.parse(app.store.get('sl.life')).causes, { wall: 0, enemy: 0, menu: 0 });
  app.paint();
  assert.equal(causes.textContent, 'causes \u2014');

  const old = boot({ 'sl.life': JSON.stringify({ runs: 7, best: 2400, ms: 305000 }) });
  const oldCauses = panelBody(old).children.find((el) => el.className === 'sob-causes');
  old.paint();
  assert.deepEqual(JSON.parse(JSON.stringify(old.hook.S.life.causes)), { wall: 0, enemy: 0, menu: 0 }, 'an old saved life gets zero causes');
  assert.equal(oldCauses.textContent, 'causes wall 0 \u00b7 enemy 0 \u00b7 menu 0');

  const restored = boot({
    'sl.life': JSON.stringify({ runs: 10, best: 2400, ms: 305000, causes: { wall: 3, enemy: 5, menu: 2 } }),
  });
  const newCauses = panelBody(restored).children.find((el) => el.className === 'sob-causes');
  restored.paint();
  assert.equal(newCauses.textContent, 'causes wall 3 \u00b7 enemy 5 \u00b7 menu 2', 'saved causes come back after reload');
});
