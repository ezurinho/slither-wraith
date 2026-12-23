'use strict';

// Round 6.64: auto low graphics on low fps, server list sort by players,
// shot on goal, Enter to apply in text boxes and the reconnect sound cue.
// Every test is offline: a stub DOM, mocked localStorage and fake page hooks.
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
  const document = {
    hidden: false,
    head: makeElement('head'),
    body: makeElement('body'),
    createElement: (tag) => makeElement(tag),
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
  const window = { addEventListener() {}, removeEventListener() {} };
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
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const find = (cls) => document.body.children.find((el) => String(el.className).includes(cls));
  const paintInterval = intervals.find((i) => i.ms === 250);
  return {
    store, window, document, accel,
    hook: document[Symbol.for('f7a2')],
    bootOk: document[Symbol.for('f7a4')],
    panel: find('sob-panel'),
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

function rowByLabel(app, label) {
  return body(app).children.find((el) => el && el.className === 'sob-row' && el.children.some((c) => c.textContent === label));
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

function inputBy(app, pred) {
  return findDeep(body(app), (el) => el && el.tagName === 'INPUT' && pred(el));
}

function pressEnter(el, key) {
  let prevented = false;
  for (const fn of el.listeners.keydown || []) {
    fn({ key: key || 'Enter', preventDefault() { prevented = true; } });
  }
  return prevented;
}

function makeAudio() {
  const log = { contexts: 0, oscillators: 0 };
  class FakeAudioContext {
    constructor() {
      log.contexts += 1;
      this.state = 'suspended';
      this.currentTime = 1.5;
      this.destination = {};
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      log.oscillators += 1;
      return {
        type: '',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
  }
  return { log, FakeAudioContext };
}

test('the userscript carries 6.70.0 and exposes the round 17 helper', () => {
  assert.equal(VERSION, '6.70.0');
  assert.ok(source.includes('// @version      6.70.0'));
  assert.ok(source.includes('const VERSION = "6.70.0";'));
  assert.ok(meta.includes('// @version      6.70.0'));
  const app = boot();
  assert.equal(typeof app.hook.dbg.autoLowTick, 'function', 'autoLowTick is exposed');
  assert.equal(app.bootOk, VERSION);
  assert.ok(source.includes('playCue("reconnect");'), 'reconnect plays a cue');
});

test('auto low graphics is off by default, sanitized and carried by export and import', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  assert.equal(CFG.autoLowGraphics, false, 'off by default');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoLowGraphics: true }) }).hook.CFG.autoLowGraphics, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoLowGraphics: 1 }) }).hook.CFG.autoLowGraphics, false, 'only a real true turns it on');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoLowGraphics: 'yes' }) }).hook.CFG.autoLowGraphics, false);
  CFG.autoLowGraphics = true;
  const exp = JSON.parse(app.hook.dbg.exportCfg());
  assert.equal(exp.autoLowGraphics, true, 'export carries autoLowGraphics');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoLowGraphics: false })), true);
  assert.equal(CFG.autoLowGraphics, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoLowGraphics: true })), true);
  assert.equal(CFG.autoLowGraphics, true);
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.autoLowGraphics, false, 'reset defaults turns auto low graphics off');
});

test('auto low graphics turns low graphics on after a long low fps stretch', () => {
  const app = boot({ qual: '1' });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const prevLog = S.log.length;
  w.want_quality = 1;
  w.high_quality = true;
  w.gla = 1;
  w.qsm = 1;
  w.wdfg = 3;
  CFG.autoLowGraphics = true;
  CFG.lowGraphics = false;
  CFG.lagGuard = false;
  S.fps = 18;
  S.lowFpsMs = 3000;
  assert.equal(dbg.autoLowTick(), true, 'the helper turns on low graphics');
  assert.equal(CFG.lowGraphics, true);
  assert.equal(S.lowApplied, true);
  assert.equal(app.store.get('qual'), '0');
  assert.equal(w.want_quality, 0);
  assert.equal(w.high_quality, false);
  assert.equal(w.gla, 0);
  assert.equal(w.qsm, 1.7);
  assert.equal(w.wdfg, 0);
  assert.ok(S.log.slice(prevLog).some((e) => /auto low graphics: 18 fps for 3\.0 s/.test(String(e && e.msg))), 'the log names the low fps stretch');
  assert.equal(dbg.autoLowTick(), false, 'it does not fire twice');
  assert.equal(S.log.filter((e) => /auto low graphics/.test(String(e && e.msg))).length, 1);
  assert.equal(rowByLabel(app, 'auto low graphics').children[0].checked, true, 'the row follows the setting');

  const app2 = boot();
  const h2 = app2.hook;
  h2.CFG.autoLowGraphics = true;
  h2.CFG.lowGraphics = false;
  h2.CFG.lagGuard = false;
  h2.S.fps = 30;
  h2.S.lowFpsMs = 3000;
  assert.equal(h2.dbg.autoLowTick(), false, 'a good frame rate never triggers it');
  h2.S.fps = 12;
  h2.S.lowFpsMs = 1000;
  assert.equal(h2.dbg.autoLowTick(), false, 'a short drop does not trigger it');
  h2.CFG.autoLowGraphics = false;
  h2.S.lowFpsMs = 3000;
  assert.equal(h2.dbg.autoLowTick(), false, 'the row off never triggers it');
  assert.equal(h2.CFG.lowGraphics, false);
});

test('the auto low graphics row sits in the play tab and saves', () => {
  const app = boot();
  const row = rowByLabel(app, 'auto low graphics');
  assert.ok(row, 'the auto low graphics row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /low graphics|fps/);
  const box = row.children[0];
  assert.equal(box.checked, false);
  box.checked = true;
  for (const fn of box.listeners.change || []) fn({});
  assert.equal(app.hook.CFG.autoLowGraphics, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoLowGraphics, true);
  app.hook.dbg.syncPanel();
  assert.equal(row.children[0].checked, true, 'syncPanel keeps the box in step');
});

test('serverList can sort by players and bestServer stays on ping', () => {
  const app = boot();
  const { dbg } = app.hook;
  const w = {
    sos: [
      { ip: '1.1.1.1', po: 443, ptm: 10, ac: 5, active: true },
      { ip: '2.2.2.2', po: 444, ptm: 80, ac: 200, active: true },
      { ip: '3.3.3.3', po: 445, ptm: 40, ac: 500, active: true, tainted: true },
      { ip: '4.4.4.4', po: 446, ptm: 120, ac: 100, active: true },
      { ip: '5.5.5.5', po: 447, ptm: 5, ac: 999, active: false },
      { ip: '6.6.6.6', po: 448, ptm: 10, ac: 100, active: true },
    ],
  };
  const labels = (list) => Array.from(list, (s) => s.label);
  assert.deepEqual(labels(dbg.serverList(w, 10)), ['6.6.6.6:448', '1.1.1.1:443', '2.2.2.2:444', '4.4.4.4:446'], 'the default stays on ping, players break ties');
  assert.deepEqual(labels(dbg.serverList(w, 10, true)), ['2.2.2.2:444', '6.6.6.6:448', '4.4.4.4:446', '1.1.1.1:443'], 'players first, ping breaks ties');
  assert.equal(dbg.serverList(w, 10, true).length, 4, 'tainted, inactive and duplicate servers stay out');
  assert.equal(dbg.bestServer(w).label, '6.6.6.6:448', 'best server is still the lowest ping, players break ties');
});

test('the sort by players row re-sorts the server list and saves', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const w = app.window;
  w.sos = [
    { ip: '1.1.1.1', po: 443, ptm: 10, ac: 5, active: true },
    { ip: '2.2.2.2', po: 444, ptm: 80, ac: 200, active: true },
    { ip: '4.4.4.4', po: 446, ptm: 120, ac: 100, active: true },
  ];
  const row = rowByLabel(app, 'sort by players');
  assert.ok(row, 'the sort by players row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /players/);
  const box = body(app).children.find((el) => el.className === 'sob-srv-box');
  const labels = () => box.children.map((c) => (c.children[0] ? c.children[0].textContent : c.textContent));
  CFG.serverSortPlayers = false;
  dbg.syncPanel();
  app.advance(3000);
  app.paint();
  assert.deepEqual(labels(), ['1.1.1.1:443', '2.2.2.2:444', '4.4.4.4:446'], 'off sorts by ping');
  const check = row.children[0];
  assert.equal(check.checked, false);
  check.checked = true;
  for (const fn of check.listeners.change || []) fn({});
  assert.equal(CFG.serverSortPlayers, true);
  assert.equal(JSON.parse(app.store.get('sl.ui')).serverSortPlayers, true);
  assert.deepEqual(labels(), ['2.2.2.2:444', '4.4.4.4:446', '1.1.1.1:443'], 'on sorts by players');
  dbg.syncPanel();
  assert.equal(check.checked, true, 'syncPanel keeps the box in step');
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.serverSortPlayers, false);
  assert.equal(check.checked, false, 'reset defaults clears the box');
  app.advance(3000);
  app.paint();
  assert.deepEqual(labels(), ['1.1.1.1:443', '2.2.2.2:444', '4.4.4.4:446'], 'reset defaults puts ping order back');
});

test('the best on join box follows config reset and import', () => {
  const app = boot();
  const { CFG, dbg } = app.hook;
  const row = rowByLabel(app, 'best on join');
  assert.ok(row, 'the best on join row exists');
  CFG.autoBestServer = true;
  dbg.syncPanel();
  assert.equal(row.children[0].checked, true);
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.autoBestServer, false);
  assert.equal(row.children[0].checked, false, 'reset defaults clears the best on join box');
});

test('shot on goal is off by default, sanitized and saves a PNG when the goal is reached', () => {
  const app = boot();
  const CFG = app.hook.CFG;
  assert.equal(CFG.autoShotGoal, false, 'off by default');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoShotGoal: true }) }).hook.CFG.autoShotGoal, true);
  assert.equal(boot({ 'sl.ui': JSON.stringify({ autoShotGoal: 1 }) }).hook.CFG.autoShotGoal, false, 'only a real true turns it on');
  CFG.autoShotGoal = true;
  assert.equal(JSON.parse(app.hook.dbg.exportCfg()).autoShotGoal, true, 'export carries autoShotGoal');
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoShotGoal: false })), true);
  assert.equal(CFG.autoShotGoal, false);
  assert.equal(app.hook.dbg.importCfg(JSON.stringify({ autoShotGoal: true })), true);
  assert.equal(CFG.autoShotGoal, true);
  body(app).children.find((el) => el.className === 'sob-btn ghost' && el.textContent === 'reset defaults').click();
  assert.equal(CFG.autoShotGoal, false, 'reset defaults turns shot on goal off');

  const row = rowByLabel(app, 'shot on goal');
  assert.ok(row, 'the shot on goal row exists');
  assert.equal(row.getAttribute('data-tab'), 'play');
  assert.equal(row.getAttribute('data-adv'), '1');
  assert.match(row.title, /goal/);

  const shot = boot();
  const shots = [];
  shot.document.createElement = (tag) => {
    const el = makeElement(tag);
    if (tag === 'a') el.click = () => shots.push({ href: el.href, download: el.download });
    return el;
  };
  shot.window.mc = { toDataURL: () => 'data:image/png;base64,AAA' };
  shot.hook.CFG.autoShotGoal = true;
  shot.hook.dbg.showGoalAlert();
  assert.equal(shots.length, 1, 'the goal saves one PNG');
  assert.match(shots[0].download, /^slither-\d+\.png$/);
  assert.equal(savedText(shot), 'screenshot');

  const failed = boot();
  failed.window.mc = { toDataURL: () => { throw new Error('blocked'); } };
  failed.hook.CFG.autoShotGoal = true;
  failed.hook.dbg.showGoalAlert();
  assert.equal(savedText(failed), 'no screenshot', 'a blocked canvas says so');
});

test('Enter applies the server, skin, name and session goal text boxes', () => {
  const nick = makeElement('input');
  const app = boot({}, { elements: { nick: nick } });
  const { CFG, S, dbg } = app.hook;
  const w = app.window;
  const forced = [];
  w.forceOnce = (ip, po, extra) => forced.push([ip, po, extra]);
  w.max_skin_cv = 64;
  const serverInput = inputBy(app, (el) => /Server address/.test(el.title));
  const skinInput = inputBy(app, (el) => /Skin number/.test(el.title));
  const nameInput = inputBy(app, (el) => el.className === 'sob-name-input');
  const goalInput = inputBy(app, (el) => el.className === 'sob-sgoal-input');
  assert.ok(serverInput && skinInput && nameInput && goalInput, 'the four text boxes exist');

  serverInput.value = '1.2.3.4:443';
  assert.equal(pressEnter(serverInput, 'a'), false, 'other keys do nothing');
  assert.equal(forced.length, 0);
  assert.equal(pressEnter(serverInput), true, 'Enter is handled');
  assert.deepEqual(forced, [['1.2.3.4', 443, null]], 'Enter joins the typed server');
  assert.equal(S.forcedServer, '1.2.3.4:443');
  assert.equal(savedText(app), 'server set');

  skinInput.value = '12';
  assert.equal(pressEnter(skinInput), true);
  assert.equal(app.store.get('snakercv'), '12', 'Enter sets the skin');
  assert.equal(savedText(app), 'skin 12');

  nameInput.value = 'capy';
  assert.equal(pressEnter(nameInput), true);
  assert.equal(app.store.get('sl.name'), 'capy', 'Enter saves the name');
  assert.equal(nick.value, 'capy', 'Enter fills the game name box');
  assert.equal(savedText(app), 'name saved');

  CFG.goalMode = 'length';
  goalInput.value = '700';
  assert.equal(pressEnter(goalInput), true);
  assert.equal(CFG.goalLen, 700, 'Enter applies the session goal');
  assert.equal(JSON.parse(app.store.get('sl.ui')).goalLen, 700);

  assert.equal(pressEnter(nameInput, 'a'), false, 'a plain key does not save the name');
  nameInput.value = 'other';
  pressEnter(nameInput, 'a');
  assert.equal(app.store.get('sl.name'), 'capy');
});

test('the reconnect cue is short, rising and plays when the game is back', () => {
  const app = boot();
  const { S, CFG, dbg } = app.hook;
  const tones = dbg.cueTones('reconnect');
  assert.deepEqual(JSON.parse(JSON.stringify(tones)), [[640, 0, 0.08], [860, 0.08, 0.14]]);
  tones[0][0] = 1;
  assert.equal(dbg.cueTones('reconnect')[0][0], 640, 'cueTones returns copies');
  const audio = makeAudio();
  app.window.AudioContext = audio.FakeAudioContext;
  CFG.sound = true;
  S.reconnectDoneAt = 9000;
  S.reconnectBack = false;
  app.window.playing = true;
  assert.equal(dbg.reconnectTick(10000), false);
  assert.equal(S.reconnectBack, true, 'the reconnect is marked back');
  assert.ok(S.cueAt.reconnect, 'the reconnect cue is scheduled');
  assert.equal(audio.log.oscillators, 2, 'two tones play');
  assert.ok(S.log.some((e) => /auto reconnect: back in game/.test(String(e && e.msg))), 'the log names the return');
});

test('the docs describe the 6.70.0 hooks in simple English', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const panel = fs.readFileSync(path.join(root, 'docs', 'PANEL.md'), 'utf8');
  const security = fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-6.70.0.md'), 'utf8');
  assert.ok(readme.includes('6.70.0'), 'README names 6.70.0');
  assert.ok(readme.includes('auto low graphics') && readme.includes('autoLowGraphics'), 'README mentions auto low graphics');
  assert.ok(readme.includes('sort by players') && readme.includes('serverSortPlayers'), 'README mentions sort by players');
  assert.ok(readme.includes('shot on goal') && readme.includes('autoShotGoal'), 'README mentions shot on goal');
  assert.ok(readme.includes('reconnect') && readme.includes('Enter'), 'README mentions the reconnect cue and Enter');
  assert.ok(panel.includes('autoLowGraphics') && panel.includes('auto low graphics'), 'PANEL lists auto low graphics');
  assert.ok(panel.includes('serverSortPlayers') && panel.includes('sort by players'), 'PANEL lists sort by players');
  assert.ok(panel.includes('autoShotGoal') && panel.includes('shot on goal'), 'PANEL lists shot on goal');
  assert.ok(panel.includes('reconnect') && panel.includes('Enter'), 'PANEL lists reconnect and Enter');
  assert.ok(security.includes('autoLowGraphics'), 'SECURITY lists autoLowGraphics');
  assert.ok(security.includes('serverSortPlayers'), 'SECURITY lists serverSortPlayers');
  assert.ok(security.includes('autoShotGoal'), 'SECURITY lists autoShotGoal');
  assert.ok(security.includes('reconnect cue'), 'SECURITY lists the reconnect cue');
  assert.ok(changelog.includes('## 6.70.0'), 'CHANGELOG has the 6.70.0 entry');
  assert.ok(research.includes('6.70.0'), 'round 6.70.0 research note exists');
});
