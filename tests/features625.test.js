'use strict';

// Round 6.25: time and best-length deltas in the this week against last week
// chip. deltaSpan/weekDeltaTime format the played-time change and weekDeltaBest
// names the best-length change; the chip paints both next to the run delta
// and carries them as data attributes.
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
  const copied = [];
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty() {} };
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
    paint: () => painted(),
  };
}

function panelBody(app) {
  return app.panel.children[1];
}
function walk(rootEl, cls, out) {
  out = out || [];
  (rootEl.children || []).forEach((c) => {
    if (String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
    walk(c, cls, out);
  });
  return out;
}
test('6.25 source contract: time and best deltas in the chip', () => {
  assert.match(source, /\/\/ @version\s+6.32.0/);
  assert.match(source, /const VERSION = "6.32.0";/);
  assert.match(source, /function deltaSpan\(ms\) \{/);
  assert.match(source, /function weekDeltaTime\(ms\) \{/);
  assert.match(source, /function weekDeltaBest\(delta\) \{/);
  assert.match(source, /return "vs last week \\u00b7 runs " \+ runs \+ pct \+ " \\u00b7 time " \+ weekDeltaTime\(d\.diffMs\) \+ " \\u00b7 " \+ weekDeltaBest\(d\);/);
  assert.match(source, /weekDeltaChip\.setAttribute\("data-diff-ms", String\(delta\.diffMs\)\);/);
  assert.match(source, /weekDeltaChip\.setAttribute\("data-best-now", String\(\(delta\.now && delta\.now\.best\) \|\| 0\)\);/);
  assert.match(source, /weekDeltaChip\.setAttribute\("data-best-before", String\(\(delta\.before && delta\.before\.best\) \|\| 0\)\);/);
  assert.match(source, /weekDeltaTime: weekDeltaTime, weekDeltaBest: weekDeltaBest, deltaSpan: deltaSpan,/);
  assert.match(source, /\.sob-week-delta\.pop\{animation:sob-delta-in 180ms ease-out\}/);
  assert.match(source, /@media \(prefers-reduced-motion:reduce\)\{\.sob,\.sob \*\{transition:none!important;animation:none!important\}/);
});

test('deltaSpan and weekDeltaTime format seconds, minutes and hours', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.deltaSpan(0), '0s');
  assert.equal(dbg.deltaSpan(450), '0s');
  assert.equal(dbg.deltaSpan(45000), '45s');
  assert.equal(dbg.deltaSpan(240000), '4m');
  assert.equal(dbg.deltaSpan(250000), '4m 10s');
  assert.equal(dbg.deltaSpan(3720000), '1h 2m');
  assert.equal(dbg.deltaSpan(-65000), '1m 5s');
  assert.equal(dbg.weekDeltaTime(0), '0s');
  assert.equal(dbg.weekDeltaTime(45000), '+45s');
  assert.equal(dbg.weekDeltaTime(-65000), '-1m 5s');
  assert.equal(dbg.weekDeltaTime(250000), '+4m 10s');
  assert.equal(dbg.weekDeltaTime(119999), '+2m');
  assert.equal(dbg.weekDeltaTime('x'), '0s');
  assert.equal(dbg.weekDeltaTime(null), '0s');
});

test('weekDeltaBest shows the best length change and stays flat when equal', () => {
  const app = boot();
  const { dbg } = app.hook;
  assert.equal(dbg.weekDeltaBest({ now: { best: 98 }, before: { best: 72 } }), 'best 72 \u2192 98');
  assert.equal(dbg.weekDeltaBest({ now: { best: 98 }, before: { best: 98 } }), 'best 98');
  assert.equal(dbg.weekDeltaBest({ now: { best: 0 }, before: { best: 0 } }), 'best 0');
  assert.equal(dbg.weekDeltaBest({ now: { best: 2500 }, before: { best: 1500 } }), 'best 1,500 \u2192 2,500');
  assert.equal(dbg.weekDeltaBest({}), 'best 0');
  assert.equal(dbg.weekDeltaBest(null), 'best 0');
});

test('weekDeltaLine adds the time delta and the best length change', () => {
  const app = boot();
  const { dbg } = app.hook;

  // Equal runs, more time this week and a new best: the chip still reads flat.
  const daily = {
    days: {
      '2026-12-17': { runs: 3, best: 98, ms: 100000 },
      '2026-12-12': { runs: 2, best: 120, ms: 50000 },
      '2026-12-08': { runs: 5, best: 72, ms: 60000 },
      '2026-12-19': { runs: 9, best: 9999, ms: 999999 },
    },
  };
  const same = dbg.weekDelta(daily, '2026-12-17');
  assert.equal(same.now.runs, 5);
  assert.equal(same.before.runs, 5);
  assert.equal(same.diffMs, 90000);
  assert.equal(dbg.weekDeltaClass(same), 'flat');
  assert.equal(dbg.weekDeltaLine(same), 'vs last week · runs 0 (0%) · time +1m 30s · best 72 → 120');

  // Fewer runs and less time: the time delta carries a minus sign.
  const less = dbg.weekDelta({ days: { '2026-12-17': { runs: 1, best: 40, ms: 20000 }, '2026-12-09': { runs: 4, best: 90, ms: 80000 } } }, '2026-12-17');
  assert.equal(less.diffRuns, -3);
  assert.equal(less.diffMs, -60000);
  assert.equal(dbg.weekDeltaLine(less), 'vs last week · runs -3 (-75%) · time -1m · best 90 → 40');

  // Day records with no time or best stay at zero, never NaN.
  const bare = dbg.weekDelta({ days: { '2026-12-17': { runs: 1 }, '2026-12-09': { runs: 1 } } }, '2026-12-17');
  assert.equal(dbg.weekDeltaLine(bare), 'vs last week · runs 0 (0%) · time 0s · best 0');

  // No earlier week: the empty state is unchanged and shows no time or best.
  const empty = dbg.weekDelta({ days: { '2026-12-17': { runs: 2, best: 300, ms: 40000 } } }, '2026-12-17');
  assert.equal(dbg.weekDeltaLine(empty), 'vs last week \u2014 no earlier week yet');
});

test('the chip carries the time and best data and keeps the pop animation', () => {
  const app = boot();
  const { S, dbg } = app.hook;
  const body = panelBody(app);
  const chip = walk(body, 'sob-week-delta')[0];
  assert.ok(chip, 'the week delta chip is mounted in the panel');
  dbg.paintWeek();
  assert.equal(chip.getAttribute('data-diff-ms'), '0');
  assert.equal(chip.getAttribute('data-best-now'), '0');
  assert.equal(chip.getAttribute('data-best-before'), '0');
  assert.equal(walk(chip, 'sob-delta-text')[0].textContent, 'vs last week \u2014 no earlier week yet');

  const today = new Date();
  const stamp = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  const back = (n) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, 12, 0, 0); return stamp(d); };
  S.daily = { days: {} };
  S.daily.days[back(0)] = { runs: 3, best: 500, ms: 60000 };
  S.daily.days[back(8)] = { runs: 1, best: 300, ms: 30000 };
  dbg.paintWeek();
  assert.ok(chip.className.startsWith('sob-week-delta up'), chip.className);
  assert.match(chip.className, / pop$/, 'a changed value animates in');
  assert.equal(chip.getAttribute('data-class'), 'up');
  assert.equal(chip.getAttribute('data-diff'), '2');
  assert.equal(chip.getAttribute('data-diff-ms'), '30000');
  assert.equal(chip.getAttribute('data-best-now'), '500');
  assert.equal(chip.getAttribute('data-best-before'), '300');
  assert.equal(walk(chip, 'sob-delta-arrow')[0].textContent, '↑');
  assert.equal(walk(chip, 'sob-delta-text')[0].textContent, 'vs last week · runs +2 (+200%) · time +30s · best 300 → 500');
  assert.equal(chip.title, 'Runs, time and best length this week against the seven local days before');
});
