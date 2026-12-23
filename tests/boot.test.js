'use strict';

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
    contains() {
      return false;
    },
    isConnected: true,
    click() {
      for (const fn of listeners.click || []) fn({ target: this, preventDefault() {} });
    },
  };
}

function boot(initialStore, options) {
  const opts = options || {};
  const registerCalls = [];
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
  const timers = [];
  let painted = null;
  const window = { addEventListener() {}, removeEventListener() {} };
  window.window = window;
  window.CSS = { registerProperty(def) { registerCalls.push(def); } };
  const sandbox = {
    window,
    document,
    localStorage,
    performance: { now: () => Date.now() },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: (fn) => {
      painted = fn;
      return 0;
    },
    requestAnimationFrame: () => 0,
    MouseEvent: class {
      constructor(type, init) {
        this.type = type;
        Object.assign(this, init);
      }
    },
    location: { origin: 'https://slither.io', protocol: 'https:' },
    fetch: opts.fetch,
    console,
    timers,
    painted: () => painted,
  };
  vm.runInNewContext(source, sandbox, { filename: 'slither-wraith.user.js' });
  const body = document.body.children;
  const find = (cls) => body.find((el) => el.className.includes(cls));
  return {
    store,
    window,
    hook: document[Symbol.for('f7a2')],
    panel: find('sob-panel'),
    hud: find('sob-hud'),
    chip: find('sob-chip'),
    stats: find('sob-stats'),
    registerCalls,
    paint: () => painted(),
  };
}

function headButton(panel) {
  const head = panel.children[0];
  return head.children.find((el) => el.className.includes('sob-theme'));
}

test('a fresh install boots carbon and the picker switches to any of the six skins', () => {
  const app = boot();
  assert.ok(app.panel && app.hud && app.chip && app.stats, 'all four roots mount');
  for (const root of [app.panel, app.hud, app.chip, app.stats]) {
    assert.equal(root.dataset.theme, 'carbon');
  }
  const toggle = headButton(app.panel);
  assert.equal(toggle.textContent, 'carbon');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  const pick = app.panel.children[1].children.find((el) => el.className === 'sob-pick');
  assert.ok(pick, 'the flat picker lives in the panel body');
  assert.equal(pick.style.display, 'none');
  assert.deepEqual(pick.children.filter((b) => b.getAttribute('data-theme-option')).map((b) => b.textContent), ['carbon', 'ember', 'moss', 'tide', 'light', 'rgb']);
  toggle.click();
  assert.equal(pick.style.display, 'flex', 'the header button opens the picker');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  pick.children[1].click();
  for (const root of [app.panel, app.hud, app.chip, app.stats]) {
    assert.equal(root.dataset.theme, 'ember');
  }
  assert.equal(toggle.textContent, 'ember');
  assert.equal(pick.style.display, 'none', 'choosing a skin closes the picker');
  assert.equal(pick.children[1].className, 'on');
  assert.equal(pick.children[0].className, '');
  assert.equal(JSON.parse(app.store.get('sl.ui')).theme, 'ember');
  toggle.click();
  pick.children[5].click();
  for (const root of [app.panel, app.hud, app.chip, app.stats]) {
    assert.equal(root.dataset.theme, 'rgb');
  }
  assert.equal(JSON.parse(app.store.get('sl.ui')).theme, 'rgb');
  toggle.click();
  pick.children[4].click();
  assert.equal(app.panel.dataset.theme, 'light');
});

test('a saved skin comes back and dark or an unknown theme falls back to carbon', () => {
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'tide' }) }).panel.dataset.theme, 'tide');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'light' }) }).panel.dataset.theme, 'light');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'rgb' }) }).panel.dataset.theme, 'rgb');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'dark' }) }).panel.dataset.theme, 'carbon');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'paper' }) }).panel.dataset.theme, 'carbon');
  assert.equal(boot({ 'sl.ui': JSON.stringify({ theme: 'light', stats: false }) }).stats.style.display, 'none');
});

test('the rgb hue property is registered before the stylesheet and the hud reports it', () => {
  const app = boot();
  assert.equal(app.registerCalls.length, 1);
  const def = app.registerCalls[0];
  assert.equal(def.name, '--sl-hue');
  assert.equal(def.syntax, '<number>');
  assert.equal(def.inherits, true);
  assert.equal(def.initialValue, '0');
});

test('the radar canvas draws rings, enemy dots, food and the self arrow, and its row turns it off', () => {
  const app = boot();
  assert.equal(app.hook.CFG.radar, true, 'radar is on by default');
  const radar = app.hud.children.find((el) => el.className.includes('sob-radar'));
  assert.ok(radar, 'radar canvas is in the HUD');
  app.hook.S.x = 1000;
  app.hook.S.y = 1000;
  app.hook.S.cursor = 0.7;
  app.hook.S.radarFoods = [{ x: 1050, y: 1000 }, { x: 980, y: 1010 }];
  app.hook.S.heads = [{ x: 1200, y: 1000, rad: 20, d: 200 }, { x: 1400, y: 1100, rad: 14, d: 412 }];
  app.paint();
  const calls = radar._calls || [];
  assert.ok(calls.some((c) => c[0] === 'arc'), 'enemy and ring arcs are drawn');
  assert.ok(calls.filter((c) => c[0] === 'rect').length >= 2, 'food pixels are drawn');
  assert.ok(calls.some((c) => c[0] === 'rotate' && Math.abs(c[1] - 0.7) < 1e-9), 'self arrow follows the cursor');
  const body = app.panel.children[1];
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /radar/i.test(c.textContent)));
  assert.ok(row, 'the Radar row lives in the panel body');
  assert.equal(row._box.checked, true);
  row._box.checked = false;
  (row._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(app.hook.CFG.radar, false);
  assert.equal(radar.style.display, 'none');
  assert.equal(JSON.parse(app.store.get('sl.ui')).radar, false);
});

test('the stats strip paints fps, ping, length, peak and rank and hides on the x', () => {
  const app = boot();
  const cells = app.stats.children.slice(0, 5);
  assert.deepEqual(cells.map((c) => c.children[0].textContent), ['fps', 'ping', 'len', 'peak', 'rank']);
  app.window.slither = { sct: 120 };
  app.window.slithers = [{ sct: 300 }, { sct: 120 }, { sct: 40 }];
  app.paint();
  assert.equal(cells[2].children[1].textContent, '1,200');
  assert.equal(cells[3].children[1].textContent, '1,200');
  assert.equal(cells[4].children[1].textContent, '#2');
  assert.equal(cells[1].children[1].textContent, '\u2014');
  // The peak keeps the best length when the body shrinks again.
  app.window.slither = { sct: 60 };
  app.paint();
  assert.equal(cells[2].children[1].textContent, '600');
  assert.equal(cells[3].children[1].textContent, '1,200');
  const close = app.stats.children[5];
  assert.ok(close.className.includes('sob-stats-x'));
  close.click();
  assert.equal(app.stats.style.display, 'none');
  assert.equal(JSON.parse(app.store.get('sl.ui')).stats, false);
});

test('a newer release turns the footer into update plus a short note', async () => {
  const link = makeElement('a');
  const note = makeElement('div');
  const label = makeElement('span');
  const get = makeElement('a');
  const app = boot(
    {},
    {
      elements: { 'sob-upd': link, 'sob-upd-note': note, 'sob-upd-label': label, 'sob-upd-get': get, 'sob-upd-dot': makeElement('span') },
      fetch: async () => ({
        ok: true,
        json: async () => ({ tag_name: 'v7.0.0', body: '- Fix the panel edges\n\nMore text' }),
      }),
    }
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  // 6.22.0: the footer pill reads "update vX.Y.Z", shows ONE short changelog line and a download link.
  assert.equal(label.textContent, 'update v7.0.0');
  assert.equal(link.className, 'sob-upd-pill new');
  assert.equal(link.dataset.state, 'new');
  assert.equal(note.textContent, 'Fix the panel edges');
  assert.equal(note.className, 'sob-note on');
  assert.equal(get.hidden, false);
  assert.equal(get.textContent, 'download v7.0.0');
  assert.equal(get.href, 'https://github.com/ezurinho/slither-wraith/releases/download/v7.0.0/slither-wraith.user.js');
});

test('the assist button arms and disarms and is off after a reset', () => {
  const app = boot();
  const body = app.panel.children[1];
  const assist = body.children.find((el) => /assist (on|off)/.test(el.textContent));
  assert.ok(assist, 'the assist button lives in the panel body');
  assert.equal(assist.textContent, 'assist off');
  assert.equal(assist.getAttribute('aria-pressed'), 'false');
  assist.click();
  assert.equal(assist.textContent, 'assist on');
  assert.equal(assist.className, 'sob-btn armed');
  assert.equal(assist.getAttribute('aria-pressed'), 'true');
  assert.equal(JSON.parse(app.store.get('sl.ui')).assist, true);
  assist.click();
  assert.equal(assist.textContent, 'assist off');
  assert.equal(JSON.parse(app.store.get('sl.ui')).assist, false);
});

test('auto join presses Play Again once after a death and never before a live game', () => {
  let clicks = 0;
  const button = { disabled: false, click() { clicks += 1; } };
  const playh = { querySelector(sel) { return sel === '.btnt' ? button : null; } };
  const app = boot({}, { elements: { playh } });
  const { autoJoin } = app.hook.dbg;
  const state = app.hook.S;
  assert.equal(app.hook.CFG.fullAuto, true, 'full auto is on by default');
  // Classic rule (6.34): with full auto off the first game still starts by hand.
  app.hook.CFG.fullAuto = false;
  assert.equal(app.hook.CFG.autoJoin, true, 'auto join is on by default');
  app.window.playing = false;
  autoJoin(1000);
  assert.equal(clicks, 0, 'a player who never raced is not clicked into a game');
  assert.equal(state.joinAt, 0);
  app.window.playing = true;
  app.window.slither = { xx: 0, yy: 0 };
  autoJoin(2000);
  assert.equal(state.wasLive, true);
  app.window.slither = null;
  app.window.playing = false;
  autoJoin(3000);
  assert.ok(state.joinAt > 3000, 'the join is scheduled after a short wait');
  assert.equal(clicks, 0, 'not clicked before the wait ends');
  autoJoin(3000 + 3900);
  assert.equal(clicks, 1, 'Play Again is pressed once');
  assert.equal(state.joinAt, 0);
  assert.equal(state.wasLive, false, 'no second click without a new live race');
  autoJoin(9000);
  assert.equal(clicks, 1);
});

test('the Auto join row turns the feature off and keeps it saved', () => {
  const app = boot();
  const body = app.panel.children[1];
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /auto join/i.test(c.textContent)));
  assert.ok(row, 'the Auto join row lives in the panel body');
  assert.equal(row._box.checked, true);
  row._box.checked = false;
  (row._box.listeners.change || []).forEach((fn) => fn());
  assert.equal(JSON.parse(app.store.get('sl.ui')).autoJoin, false);
});


test('a finished run updates runs, last and best once, and reset runs clears them', () => {
  const app = boot();
  const { finishRun } = app.hook.dbg;
  const state = app.hook.S;
  finishRun(100);
  assert.equal(state.runs, 0, 'a run that never opened is not counted');
  state.runOpen = true;
  state.runStartAt = 1000;
  state.peak = 1200;
  finishRun(5000);
  assert.equal(state.runs, 1);
  assert.equal(state.lastRun, 1200);
  assert.equal(state.bestRun, 1200);
  assert.equal(state.lastRunMs, 4000);
  finishRun(5100);
  assert.equal(state.runs, 1, 'the same life is not counted twice');
  state.runOpen = true;
  state.runStartAt = 6000;
  state.peak = 800;
  finishRun(6500);
  assert.equal(state.runs, 2);
  assert.equal(state.lastRun, 800);
  assert.equal(state.bestRun, 1200);
  state.x = 100;
  state.y = 200;
  state.size = 800;
  state.wallDist = 20000;
  app.paint();
  const body = app.panel.children[1];
  const box = body.children.find((el) => el.className === 'sob-runs');
  assert.ok(box, 'run cells live in the panel body');
  assert.deepEqual(box.children.map((c) => c.children[1].textContent), ['2', '800', '1,200', '0']);
  const sec = body.children.find((el) => el.className === 'sob-sec' && el.children.some((c) => /reset runs/.test(c.textContent)));
  assert.ok(sec, 'the session section holds the reset button');
  const reset = sec.children.find((c) => c.className === 'sob-mini');
  reset.click();
  assert.equal(state.runs, 0);
  assert.equal(state.lastRun, 0);
  assert.equal(state.bestRun, 0);
  assert.deepEqual(box.children.map((c) => c.children[1].textContent), ['0', '\u2014', '\u2014', '0']);
});

test('the wall pill shows near the arena edge and the radar draws the wall arc', () => {
  const app = boot();
  const state = app.hook.S;
  const body = app.panel.children[1];
  const diag = body.children.find((el) => el.className === 'sob-diag');
  const wall = diag.children.find((el) => /^wall /.test(el.textContent));
  assert.ok(wall, 'the wall pill exists in diagnostics');
  state.wallDist = 20000;
  app.paint();
  assert.equal(wall.style.display, 'none', 'far from the wall the pill is hidden');
  const radar = app.hud.children.find((el) => el.className.includes('sob-radar'));
  radar._calls = null;
  state.x = 18000;
  state.y = 9000;
  state.wallDist = 21600 - Math.hypot(18000, 9000);
  app.paint();
  assert.equal(wall.style.display, '');
  assert.equal(wall.textContent, 'wall 1.5k');
  assert.equal(wall.className, 'bad');
  const arcs = (radar._calls || []).filter((c) => c[0] === 'arc');
  assert.ok(arcs.some((c) => c[3] > 100), 'the arena wall arc is drawn with its own radius');
  state.x = 8000;
  state.y = 8000;
  state.wallDist = 21600 - Math.hypot(8000, 8000);
  app.paint();
  assert.equal(wall.textContent, 'wall 10.3k');
  assert.equal(wall.className, 'warn');
});

test('edge guard turns the plan straight inward near the wall and turns off from its row', () => {
  const app = boot();
  const state = app.hook.S;
  const body = app.panel.children[1];
  const diag = body.children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'edge guard');
  assert.ok(pill, 'the edge guard pill exists in diagnostics');
  assert.equal(pill.style.display, 'none');
  state.x = 21000;
  state.y = 0;
  state.wallDist = 21600 - 21000;
  state.speed = 0.32;
  state.cursor = 0;
  state.want = 0;
  state.heads = [];
  state.prey = null;
  state.escDir = null;
  state.escAt = 0;
  app.hook.dbg.plan();
  assert.equal(state.edge, true, 'the edge band arms the guard');
  const diff = Math.atan2(Math.sin(state.want - Math.PI), Math.cos(state.want - Math.PI));
  assert.ok(Math.abs(diff) < 0.01, 'the plan points at the arena centre, got ' + state.want);
  assert.equal(app.hook.dbg.atEdge(), true);
  app.paint();
  assert.notEqual(pill.style.display, 'none', 'the pill shows inside the edge band');
  assert.equal(pill.className, 'bad');
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /edge guard/i.test(c.textContent)));
  assert.ok(row, 'the Edge guard row exists');
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(app.hook.CFG.edgeGuard, false);
  assert.equal(app.hook.dbg.atEdge(), false);
  app.hook.dbg.plan();
  assert.equal(state.edge, false);
  app.paint();
  assert.equal(pill.style.display, 'none', 'the pill hides when the guard is off');
  const saved = JSON.parse(app.store.get('sl.ui'));
  assert.equal(saved.edgeGuard, false, 'the choice is saved');
});

test('lag guard grows the safety pad, stops boost and shows its diagnostics pill', () => {
  const app = boot();
  const state = app.hook.S;
  state.speed = 0.32;
  state.rad = 14.5;
  state.fatigue = 0;
  state.lagging = false;
  const base = app.hook.dbg.ownPad();
  state.lagging = true;
  const lag = app.hook.dbg.ownPad();
  assert.ok(lag > base * 1.2 && lag < base * 1.3, 'pad grows about a quarter: ' + base + ' -> ' + lag);
  state.fps = 12;
  app.paint();
  const diag = app.panel.children[1].children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => /^lag guard/.test(el.textContent));
  assert.ok(pill, 'the lag guard pill exists');
  assert.notEqual(pill.style.display, 'none');
  assert.equal(pill.textContent, 'lag guard \u00b7 12 fps');
  assert.equal(pill.className, 'warn');
  const row = app.panel.children[1].children.find((el) => el && el._box && el.children.some((c) => /lag guard/i.test(c.textContent)));
  assert.ok(row, 'the Lag guard row exists');
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(app.hook.CFG.lagGuard, false);
  app.paint();
  assert.equal(pill.style.display, 'none');
  assert.ok(/if \(CFG\.lagGuard && S\.lagging\)/.test(source), 'updateBoost stops boost under the lag guard');
  assert.ok(/safety margin grows/.test(source), 'the row explains the margin');
});

test('food cluster steers toward the densest side and turns off from its row', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  S.x = 0;
  S.y = 0;
  S.cursor = 0;
  S.speed = 0.32;
  S.threat = 0;
  S.heads = [];
  S.prey = null;
  S.hotspots = [];
  S.escDir = null;
  S.escAt = 0;
  S.shieldUntil = 0;
  app.hook.dbg.grid.clear();
  app.hook.dbg.foodGrid.clear();
  for (let i = 0; i < 14; i += 1) {
    app.hook.dbg.foodGrid.add(240 + (i % 3) * 18, -40 + i * 6, 1);
  }
  const cluster = app.hook.dbg.clusterDir();
  assert.ok(cluster, 'a dense side gives a cluster direction');
  assert.ok(Math.abs(cluster.dir) < 0.2, 'the cluster points at +x, got ' + cluster.dir);
  assert.ok(cluster.strength > 0.6, 'the cluster is coherent: ' + cluster.strength);
  app.hook.dbg.plan();
  assert.ok(S.cluster && Math.abs(S.cluster.dir) < 0.2, 'plan stores the cluster');
  const want = Math.atan2(Math.sin(S.want - 0), Math.cos(S.want - 0));
  assert.ok(Math.abs(want) < 0.5, 'the plan heads toward the food cluster, got ' + S.want);
  const body = app.panel.children[1];
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /food cluster/i.test(c.textContent)));
  assert.ok(row, 'the Food cluster row exists');
  assert.equal(row._box.checked, true);
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.clusterFeed, false);
  app.hook.dbg.plan();
  assert.equal(S.cluster, null, 'the cluster is off when the row is off');
  assert.equal(JSON.parse(app.store.get('sl.ui')).clusterFeed, false, 'the choice is saved');
});

test('spawn shield steers away from the nearest head and shows its diagnostics pill', () => {
  const app = boot();
  const S = app.hook.S;
  const CFG = app.hook.CFG;
  S.x = 0;
  S.y = 0;
  S.cursor = 0;
  S.speed = 0.32;
  S.threat = 0;
  S.prey = null;
  S.hotspots = [];
  S.escDir = null;
  S.escAt = 0;
  S.heads = [{ x: 300, y: 0, rad: 14, d: 300, vx: 0, vy: 0 }];
  app.hook.dbg.grid.clear();
  app.hook.dbg.foodGrid.clear();
  S.shieldUntil = Date.now() + 4000;
  const away = app.hook.dbg.shieldDir(Date.now());
  assert.ok(away, 'the shield gives an escape direction');
  assert.ok(Math.abs(Math.abs(away.dir) - Math.PI) < 0.05, 'the shield points away from the head, got ' + away.dir);
  app.hook.dbg.plan();
  assert.equal(S.shield, true, 'the plan reports the shield');
  const diff = Math.atan2(Math.sin(S.want - away.dir), Math.cos(S.want - away.dir));
  assert.ok(Math.abs(diff) < 0.35, 'the plan steers away from the nearest head, got ' + S.want);
  app.paint();
  const body = app.panel.children[1];
  const diag = body.children.find((el) => el.className === 'sob-diag');
  const pill = diag.children.find((el) => el.textContent === 'spawn shield');
  assert.ok(pill, 'the spawn shield pill exists in diagnostics');
  assert.notEqual(pill.style.display, 'none', 'the pill shows while the shield is up');
  assert.equal(pill.className, 'warn');
  const row = body.children.find((el) => el && el._box && el.children.some((c) => /spawn shield/i.test(c.textContent)));
  assert.ok(row, 'the Spawn shield row exists');
  row._box.checked = false;
  for (const fn of row._box.listeners.change || []) fn();
  assert.equal(CFG.spawnShield, false);
  assert.equal(app.hook.dbg.shieldDir(Date.now()), null, 'the shield turns off from its row');
  app.paint();
  assert.equal(pill.style.display, 'none', 'the pill hides when the shield is off');
  assert.equal(JSON.parse(app.store.get('sl.ui')).spawnShield, false, 'the choice is saved');
  CFG.spawnShield = true;
  S.shieldUntil = Date.now() - 1;
  app.paint();
  assert.equal(pill.style.display, 'none', 'the pill hides once the shield expires');
});
