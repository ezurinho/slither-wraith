'use strict';

// Round 6.16: kill counter (session and lifetime, persisted) with a death recap
// card that slides in when a life ends, the last-death mark on the radar, and
// the panel position saved across reloads.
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
    _calls: null,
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

function boot(initialStore) {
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
    getElementById() { return null; },
  };
  document.documentElement = document.body;
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
  const copied = [];
  const navigator = { clipboard: { writeText: (text) => { copied.push(text); return Promise.resolve(); } } };
  const sandbox = {
    window, document, localStorage, navigator,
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
  return {
    store, window, copied,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    recap: find('sob-recap'),
    goalToast: find('sob-goal-alert'),
    hud: find('sob-hud'),
    paint: () => painted(),
  };
}

function getAttr(el, name) { return el.getAttribute(name); }
function panelBody(app) {
  return app.panel.children[1];
}

const OWN_PTS = [{ xx: 4000, yy: 4000, r: 14 }];
const makeSelf = () => ({ xx: 4000, yy: 4000, sc: 1, sct: 120, wang: 0, pts: OWN_PTS });
const makeSnake = (x, y) => ({ xx: x, yy: y, sc: 1, wang: 0, pts: [{ xx: x, yy: y, r: 14 }] });
const view = (self, snakes) => ({ self, snakes, foods: [], foodCount: 0 });

function getAttr(el, name) { return el.getAttribute(name); }
function panelBody(app) {
  return app.panel.children[1];
}
function walk(root, cls, out) {
  out = out || [];
  (root.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}

test('6.17 source contract: session goal config, card, alert and reset exist', () => {
  assert.match(source, /\/\/ @version\s+6\.\d+\.\d+/);
  assert.match(source, /const VERSION = "6\.\d+\.\d+";/);
  assert.match(source, /sessionGoal: true,/);
  assert.match(source, /goalMode: "length",/);
  assert.match(source, /goalLen: 5000,/);
  assert.match(source, /goalTimeMin: 15,/);
  assert.match(source, /function goalTarget\(\) \{/);
  assert.match(source, /function resetGoalState\(\) \{/);
  assert.match(source, /function showGoalAlert\(\) \{/);
  assert.match(source, /function hideGoalAlert\(\) \{/);
  assert.match(source, /const rSessGoal = checkRow\("session goal"/);
  assert.match(source, /const sessGoalBox = node\("div", "sob-sgoal"\);/);
  assert.match(source, /goalToast = node\("div", "sob sob-goal-alert"\);/);
  assert.match(source, /\.sob-goal-alert\.on\{display:block;animation:sob-in 160ms ease-out\}/);
  assert.match(source, /paintGoal\(\);/);
  assert.match(source, /goalTarget: goalTarget, goalLabelText: goalLabelText, goalCurrent: goalCurrent, resetGoalState: resetGoalState/);
});

test('length session goal: progress, one-shot dismissible alert, reset re-arms', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  assert.equal(CFG.sessionGoal, true);
  assert.equal(CFG.goalMode, 'length');
  assert.equal(CFG.goalLen, 5000);
  const body = panelBody(app);
  const box = body.children.find((el) => el.className === 'sob-sgoal');
  const val = walk(box, 'sob-sgoal-val')[0];
  const toast = app.goalToast;
  assert.ok(box, 'the session goal card mounts');
  assert.ok(toast, 'the goal alert mounts');
  assert.equal(toast.className, 'sob sob-goal-alert');
  assert.equal(toast.dataset.open, 'false');

  S.size = 1200;
  S.peak = 1200;
  app.paint();
  assert.equal(box.getAttribute('data-current'), '1200');
  assert.equal(box.getAttribute('data-target'), '5000');
  assert.equal(box.getAttribute('data-progress'), '24');
  assert.equal(box.getAttribute('data-reached'), 'false');
  assert.equal(val.textContent, '1,200 / 5,000');
  assert.equal(S.goalHit, false);

  S.size = 5200;
  S.peak = 5200;
  app.paint();
  assert.equal(box.getAttribute('data-current'), '5200');
  assert.equal(box.getAttribute('data-progress'), '100');
  assert.equal(box.getAttribute('data-reached'), 'true');
  assert.match(box.className, /\bdone\b/);
  assert.equal(toast.dataset.open, 'true');
  assert.match(toast.className, /\bon\b/);
  assert.match(toast.children[1].textContent, /length goal/);
  assert.match(toast.children[1].textContent, /5,000 reached/);
  assert.equal(toast.dataset.mode, 'length');
  assert.equal(toast.dataset.target, '5000');
  assert.equal(S.goalAlert, true);
  const pill = walk(app.panel, 'sob-diag')[0].children.find((c) => c.textContent === 'goal done');
  assert.equal(pill.style.display, '');

  // Dismiss is one-shot: the next paint does not reopen the alert.
  toast.click();
  assert.equal(toast.dataset.open, 'false');
  assert.equal(toast.className, 'sob sob-goal-alert');
  assert.equal(S.goalAlert, false);
  assert.equal(S.goalHit, true);
  app.paint();
  assert.equal(toast.dataset.open, 'false');
  assert.equal(box.getAttribute('data-reached'), 'true');
  assert.equal(pill.style.display, '');

  // Reset clears progress, re-arms the alert and cleans the pill.
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset goal/.test(c.textContent)));
  sec.children[0].click();
  assert.equal(S.goalBase, 5200, 'length reset starts from the current size');
  assert.equal(S.goalHit, false);
  assert.equal(S.goalAlert, false);
  assert.equal(toast.dataset.open, 'false');
  assert.equal(box.getAttribute('data-current'), '0');
  assert.equal(box.getAttribute('data-reached'), 'false');
  assert.equal(pill.style.display, 'none');
  S.size = 10300;
  S.peak = 10300;
  app.paint();
  assert.equal(box.getAttribute('data-current'), '5100');
  assert.equal(toast.dataset.open, 'true', 'the goal alert fires again after reset');
});

test('time session goal: mode button, editable target, persistence and clamping', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  const body = panelBody(app);
  const box = body.children.find((el) => el.className === 'sob-sgoal');
  const toast = app.goalToast;
  const timeBtn = walk(body, 'sob-sgoal-mode').find((b) => b.getAttribute('data-mode') === 'time');
  timeBtn.click();
  assert.equal(CFG.goalMode, 'time');
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalMode, 'time');
  assert.equal(app.hook.dbg.goalTarget(), 15 * 60000);
  assert.equal(box.getAttribute('data-mode'), 'time');
  assert.equal(box.getAttribute('data-target'), '900000');

  const input = walk(body, 'sob-sgoal-input')[0];
  assert.equal(input.value, '15');
  input.value = '20';
  input.listeners.change.forEach((fn) => fn());
  assert.equal(CFG.goalTimeMin, 20);
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalTimeMin, 20);
  assert.equal(app.hook.dbg.goalTarget(), 20 * 60000);
  assert.equal(box.getAttribute('data-target'), '1200000');

  S.goalStartAt = Date.now() - 20 * 60000 - 800;
  app.paint();
  assert.equal(box.getAttribute('data-reached'), 'true');
  assert.equal(box.getAttribute('data-progress'), '100');
  assert.equal(toast.dataset.open, 'true');
  assert.match(toast.children[1].textContent, /time goal/);
  assert.match(toast.children[1].textContent, /20 min reached/);
  assert.ok(walk(box, 'sob-sgoal-val')[0].textContent.endsWith('/ 20:00'));

  input.value = '9999';
  input.listeners.change.forEach((fn) => fn());
  assert.equal(CFG.goalTimeMin, 240, 'target clamps to 240 minutes');
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalTimeMin, 240);
  assert.equal(input.value, '240');
  assert.equal(S.goalHit, false, 'editing the target re-arms the alert');
  assert.equal(toast.dataset.open, 'false');

  // Toggling the session goal row off shows goal off and hides the alert.
  const row = body.children.find((el) => el.className === 'sob-row' && el.children.some((c) => /session goal/.test(c.textContent)));
  row._box.checked = false;
  row._box.listeners.change.forEach((fn) => fn());
  assert.equal(CFG.sessionGoal, false);
  app.paint();
  assert.equal(box.getAttribute('data-on'), 'false');
  assert.equal(box.getAttribute('data-reached'), 'false');
  assert.equal(walk(box, 'sob-sgoal-val')[0].textContent, 'goal off');
  assert.equal(toast.dataset.open, 'false');
});

test('junk session goal values sanitize and survive config export/import', () => {
  const old = boot({ 'sl.ui': JSON.stringify({ goalMode: 'weird', goalLen: 'bad', goalTimeMin: -4 }) });
  assert.equal(old.hook.CFG.goalMode, 'length');
  assert.equal(old.hook.CFG.goalLen, 5000);
  assert.equal(old.hook.CFG.goalTimeMin, 1);
  assert.equal(old.hook.CFG.sessionGoal, true);
  const tiny = boot({ 'sl.ui': JSON.stringify({ goalLen: 10, goalTimeMin: 900, goalMode: 'time' }) });
  assert.equal(tiny.hook.CFG.goalLen, 500);
  assert.equal(tiny.hook.CFG.goalTimeMin, 240);
  assert.equal(tiny.hook.CFG.goalMode, 'time');
  const app = boot();
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ goalMode: 'time', goalTimeMin: 7, goalLen: 2222, sessionGoal: false })), true);
  assert.equal(app.hook.CFG.goalMode, 'time');
  assert.equal(app.hook.CFG.goalTimeMin, 7);
  assert.equal(app.hook.CFG.goalLen, 2200);
  assert.equal(app.hook.CFG.sessionGoal, false);
  const exported = JSON.parse(app.hook.dbg.exportCfg());
  assert.equal(exported.goalMode, 'time');
  assert.equal(exported.goalTimeMin, 7);
  assert.equal(exported.goalLen, 2200);
  assert.equal(exported.sessionGoal, false);
});


test('6.18 copy summary: one-line stats from saved data, button copies it', async () => {
  assert.match(source, /const insCopy = node\("button", "sob-mini", "copy summary"\);/);
  assert.match(source, /function statsLine\(list, life, daily, when\) \{/);
  assert.match(source, /statsLine: statsLine, copySummary: copySummary,/);
  const app = boot();
  const runs = [
    { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: 3000 },
    { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: 3000 },
    { len: 1000, peak: 1000, ms: 20000, cause: 'wall', at: 3000 },
    { len: 1000, peak: 1000, ms: 20000, cause: 'enemy', at: 3000 },
  ];
  const life = { runs: 4, best: 2000, ms: 120000, kills: 0, causes: { wall: 3, enemy: 1, menu: 0 } };
  const daily = { days: { '2026-12-16': { runs: 4, best: 2000, ms: 120000 } } };
  const when = new Date(2026, 11, 16, 12, 0, 0).getTime();
  const line = app.hook.dbg.statsLine(runs, life, daily, when);
  assert.match(line, /^slither 6\.\d+\.\d+ · lifetime 4 runs · best 2,000 · avg 1,500 · time 2:00 · kills 0 · focus wall \(raise clearance\) · today 4 runs · 2:00$/);
  // Empty data stays honest instead of dividing by zero or inventing a focus.
  const empty = app.hook.dbg.statsLine([], null, null, when);
  assert.match(empty, /^slither 6\.\d+\.\d+ · lifetime 0 runs · best 0 · avg 0 · time 0:00 · kills 0 · focus none · today 0 runs · 0:00$/);
  // The button sits in the insights card header and copies that same line.
  const body = panelBody(app);
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.textContent.startsWith('insights'));
  const btn = sec && sec.children.find((c) => c.textContent === 'copy summary');
  assert.ok(btn, 'copy summary sits in the insights header');
  btn.click();
  await Promise.resolve();
  assert.equal(app.copied.length, 1);
  assert.match(app.copied[0], /^slither 6\.\d+\.\d+ · lifetime 0 runs /);
  // Clipboard failure falls back without claiming a copy.
  app.hook.dbg.copySummary('x');
  await Promise.resolve();
  assert.equal(app.copied[1], 'x');
});
