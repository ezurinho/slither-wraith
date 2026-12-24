'use strict';

/*
 * Headless Chrome check of the built userscript against a local replica of
 * the slither.io start screen and game globals. No visible window opens: the
 * browser runs with --headless=new and its own temporary profile.
 *
 * It drives the real UI: the theme button (dark -> light -> rgb), the saved
 * skin after reload, the RGB hue moving between two moments, the radar canvas
 * pixels, the update pill with its two-line note, and Auto join pressing the
 * Play Again button after a death.
 *
 *   node tools/browser-e2e.js            checks only
 *   node tools/browser-e2e.js --shots    also writes docs/renders/*.png
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { connect } = require('./cdp');
const { findBrowser, launch } = require('./chrome');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = fs.readFileSync(path.join(ROOT, 'slither-wraith.user.js'), 'utf8');
const RENDERS = path.join(ROOT, 'docs', 'renders');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const SHOTS = process.argv.includes('--shots');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FIXTURE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>slither replica</title>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#0b0d0c;color:#c8d6cc;font-family:ui-sans-serif,system-ui,"Segoe UI",Roboto,sans-serif}
canvas#game{position:absolute;inset:0;width:100%;height:100%}
#playh{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#111814;border:1px solid #26362d;border-radius:14px;padding:26px 36px;text-align:center;box-shadow:0 18px 48px rgba(0,0,0,.5)}
#playh h1{margin:0;font-size:30px;letter-spacing:.02em;color:#e4f2e8}
#playh p{margin:7px 0 16px;font-size:12px;color:#7fa992}
.btnt{font:inherit;font-size:13px;font-weight:600;padding:10px 28px;border-radius:999px;border:1px solid #24503a;background:#153a25;color:#8fe3b8;cursor:pointer}
</style></head>
<body>
<canvas id="game"></canvas>
<input id="nick" value="" style="position:absolute;left:-9999px;top:-9999px" aria-hidden="true">
<div id="playh" style="display:none"><h1>slither.io</h1><p>local replica &middot; game menu</p><button class="btnt" id="btn-play">Play Again</button></div>
<script>
(function(){
  var g = document.getElementById('game');
  var ctx = g.getContext('2d');
  function paint(){
    g.width = innerWidth; g.height = innerHeight;
    ctx.fillStyle = '#0b0e0c'; ctx.fillRect(0,0,g.width,g.height);
    // faint arena grid
    ctx.strokeStyle = 'rgba(70,110,88,.13)'; ctx.lineWidth = 1;
    for (var x = 0; x < g.width; x += 48) { ctx.beginPath(); ctx.moveTo(x+.5,0); ctx.lineTo(x+.5,g.height); ctx.stroke(); }
    for (var y = 0; y < g.height; y += 48) { ctx.beginPath(); ctx.moveTo(0,y+.5); ctx.lineTo(g.width,y+.5); ctx.stroke(); }
    // food field
    for (var i = 0; i < 140; i++) {
      var fx = (Math.sin(i*12.9898)*0.5+0.5)*g.width, fy = (Math.sin(i*78.233)*0.5+0.5)*g.height;
      ctx.fillStyle = i%3===0 ? 'rgba(226,177,60,.7)' : 'rgba(61,220,143,.55)';
      ctx.beginPath(); ctx.arc(fx, fy, i%5===0 ? 3 : 1.6, 0, Math.PI*2); ctx.fill();
    }
    // snakes
    function snake(cx, cy, len, color, rad){
      for (var k = 0; k < len; k++) {
        var t = k/len;
        var x = cx - k*7 + Math.sin(t*6)*26, y = cy + Math.cos(t*5)*18;
        ctx.fillStyle = color; ctx.globalAlpha = 1 - t*0.55;
        ctx.beginPath(); ctx.arc(x, y, rad*(1-t*0.35), 0, Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    snake(g.width*0.42, g.height*0.50, 46, '#3ddc8f', 15);
    snake(g.width*0.66, g.height*0.33, 34, '#e2b13c', 13);
    snake(g.width*0.72, g.height*0.68, 28, '#e2573c', 11);
  }
  paint(); addEventListener('resize', paint);

  window.playing = true;
  window.xm = 0; window.ym = 0;
  window.setAcceleration = function(){};
  window.no_raf = false;
  window.__oef = 0;
  window.oef = function(){ window.__oef += 1; };
  window.__plays = 0;
  var selfPts = []; for (var i = 0; i < 30; i++) selfPts.push({ xx: 4000 - i*8, yy: 4000, r: 14 });
  window.slither = { xx: 4000, yy: 4000, sc: 1, sct: 120, wang: 0.55, pts: selfPts };
  window.slithers = [window.slither];
  [[4400,4000,1.2,300,0.3,'#e2b13c'],[4140,4050,1.4,420,2.4,'#e2573c'],[4700,3720,1.8,520,1.1,'#e2b13c']].forEach(function(o){
    var s = { xx:o[0], yy:o[1], sc:o[2], sct:o[3], wang:o[4], pts: [] };
    for (var k = 0; k < 26; k++) s.pts.push({ xx: o[0] - Math.cos(o[4])*k*7, yy: o[1] - Math.sin(o[4])*k*7, r: 14*o[2] });
    window.slithers.push(s);
  });
  window.foods = [];
  for (var f = 0; f < 90; f++) {
    window.foods.push({ xx: 4000 + Math.cos(f*0.7)*(120+f*9), yy: 4000 + Math.sin(f*0.7)*(120+f*9), sz: 1 });
  }
  window.foods_c = window.foods.length;
  window.mc = g;
  window.bgp2 = { pattern: true };
  window.__setLb = function(rows){
    function fill(el, vals, boldIdx){
      el.innerHTML = '';
      vals.forEach(function(v, i){
        var s = document.createElement('span');
        s.textContent = v;
        if (i === boldIdx) s.style.fontWeight = 'bold';
        el.appendChild(s);
      });
    }
    window.lbs = document.createElement('div');
    window.lbn = document.createElement('div');
    window.lbp = document.createElement('div');
    fill(window.lbs, rows.map(function(r){ return r[0]; }), -1);
    fill(window.lbn, rows.map(function(r){ return r[1]; }), rows.findIndex(function(r){ return r[3]; }));
    fill(window.lbp, rows.map(function(r){ return r[2]; }), -1);
  };
  window.__setLb([
    ['#1', 'alpha', '12,000', false],
    ['#2', 'bravo', '9,500', false],
    ['#3', 'you', '8,100', true],
    ['#4', 'delta', '7,200', false],
    ['#5', 'echo', '6,300', false],
  ]);
  document.getElementById('btn-play').addEventListener('click', function(){
    window.__plays += 1;
    window.playing = true;
    document.getElementById('playh').style.display = 'none';
  });
})();
</script></body></html>`;

// GitHub release body used by the update badge check.
const RELEASE = {
  tag_name: 'v9.9.9',
  body: '- Radar shows enemies and food around the head\n- RGB skin animates its hue\n- Third line stays out of the footer',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/' || req.url.startsWith('/?')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(FIXTURE);
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function main() {
  const browser = findBrowser();
  assert.ok(browser, 'Chrome not found; set CHROME_PATH');
  const { server, url } = await serve();
  const chrome = await launch(browser);
  const cdp = await connect(chrome.wsUrl);

  const exceptions = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    const d = params.exceptionDetails;
    exceptions.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
  });

  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  const evaluate = (expression) => cdp.evaluate(expression, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });

  // A fetch stub so the update badge sees a newer release without the network.
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const real = window.fetch ? window.fetch.bind(window) : null;
      window.fetch = function(url, opts){
        if (String(url).includes('api.github.com')) {
          return Promise.resolve({ ok: true, json: function(){ return Promise.resolve(${JSON.stringify(RELEASE)}); } });
        }
        return real ? real(url, opts) : Promise.resolve({ ok: true });
      };
    })();`,
  });

  await send('Page.navigate', { url });
  await sleep(900);
  await evaluate(SCRIPT);
  await sleep(600);

  // 10ab. Real game fps, game lag pill, relative zoom, server id, live nick, ui scale and biggest lobby (6.58.0).
  const nextUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const prev = {
      fps: window.fps, lrd: window.lrd_mtm, lagging: window.lagging, lagMult: window.lag_mult,
      realSid: window.real_sid, myNick: window.my_nick, gsc: window.gsc, desired: window.desired_gsc,
      zoom: CFG.zoom, uiScale: CFG.uiScale, sct: window.slither.sct,
      fpsVal: S.fps, fpsSrc: S.fpsSrc, zoomApplied: S.zoomApplied,
      name: localStorage.getItem('sl.name'), ui: localStorage.getItem('sl.ui'),
      biggest: window.biggest_slither_count, bestRank: window.best_rank,
      rank: window.rank, count: window.slither_count, playing: window.playing,
      bso: window.bso,
    };
    const cells = [...document.querySelectorAll('.sob-stat')];
    const cell = (label) => cells.find((el) => el.children[0] && el.children[0].textContent === label);
    const diag = [...document.querySelectorAll('.sob-diag span')];
    const pill = (text) => diag.find((el) => el.textContent === text || el.textContent.startsWith(text + ' '));
    window.fps = 30;
    window.lrd_mtm = performance.now() - 500;
    S.fpsAt = 0;
    h.dbg.tick();
    h.dbg.paint();
    const fpsCell = cell('fps');
    const fps = { value: fpsCell ? fpsCell.children[1].textContent : '', title: fpsCell ? fpsCell.title : '', src: S.fpsSrc };
    delete window.fps;
    delete window.lrd_mtm;
    S.fpsAt = 0;
    h.dbg.tick();
    h.dbg.paint();
    const fpsFallback = { title: fpsCell ? fpsCell.title : '', src: S.fpsSrc };
    window.lagging = true;
    window.lag_mult = 0.6;
    h.dbg.paint();
    const lagPill = pill('game lag');
    const lag = { text: lagPill ? lagPill.textContent : '', shown: lagPill ? lagPill.style.display : 'missing', cls: lagPill ? lagPill.className : '' };
    window.lagging = false;
    h.dbg.paint();
    const lagOff = lagPill ? lagPill.style.display : 'missing';
    window.slither.sct = 100;
    const base = h.dbg.gameZoom(window);
    CFG.zoom = 0.5;
    h.dbg.applyZoom();
    const zoomHalf = { gsc: window.gsc, want: 0.5 * base };
    CFG.zoom = 1;
    h.dbg.applyZoom();
    const zoomBack = { gsc: window.gsc, want: base, applied: S.zoomApplied };
    window.bso = { ip: '1.2.3.4', po: '443', ptm: 42 };
    window.real_sid = 12;
    h.dbg.paint();
    const srvPill = pill('server');
    const srvLine = document.querySelector('.sob-srv-now');
    const server = { pill: srvPill ? srvPill.textContent : '', line: srvLine ? srvLine.textContent : '' };
    window.my_nick = 'live1';
    h.dbg.writeName('saved1');
    h.dbg.paint();
    const nameLine = document.querySelector('.sob-name-now');
    const name = { text: nameLine ? nameLine.textContent : '' };
    const sl = [...document.querySelectorAll('.sob-slider')].find((el) => el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === 'ui scale');
    const panel = document.querySelector('.sob-panel');
    const hud = document.querySelector('.sob-hud');
    const stats = document.querySelector('.sob-stats');
    const widthBefore = panel ? panel.getBoundingClientRect().width : 0;
    sl._input.value = '0.85';
    sl._input.dispatchEvent(new Event('input', { bubbles: true }));
    const widthAfter = panel ? panel.getBoundingClientRect().width : 0;
    const scale = { panel: panel ? panel.style.zoom : '', hud: hud ? hud.style.zoom : '', stats: stats ? stats.style.zoom : '', val: sl._val ? sl._val.textContent : '', widthBefore: widthBefore, widthAfter: widthAfter };
    CFG.uiScale = 1;
    h.dbg.syncPanel();
    const scaleOff = { panel: panel ? panel.style.zoom : '' };
    window.playing = true;
    window.rank = 3;
    window.slither_count = 412;
    window.best_rank = 2;
    window.biggest_slither_count = 430;
    h.dbg.paint();
    const rankCell = cell('rank');
    const biggest = { title: rankCell ? rankCell.title : '' };
    if (prev.fps === undefined) delete window.fps; else window.fps = prev.fps;
    if (prev.lrd === undefined) delete window.lrd_mtm; else window.lrd_mtm = prev.lrd;
    if (prev.lagging === undefined) delete window.lagging; else window.lagging = prev.lagging;
    if (prev.lagMult === undefined) delete window.lag_mult; else window.lag_mult = prev.lagMult;
    if (prev.realSid === undefined) delete window.real_sid; else window.real_sid = prev.realSid;
    if (prev.myNick === undefined) delete window.my_nick; else window.my_nick = prev.myNick;
    if (prev.gsc === undefined) delete window.gsc; else window.gsc = prev.gsc;
    if (prev.desired === undefined) delete window.desired_gsc; else window.desired_gsc = prev.desired;
    CFG.zoom = prev.zoom;
    CFG.uiScale = prev.uiScale;
    window.slither.sct = prev.sct;
    S.fps = prev.fpsVal;
    S.fpsSrc = prev.fpsSrc;
    S.zoomApplied = prev.zoomApplied;
    if (prev.name == null) localStorage.removeItem('sl.name'); else localStorage.setItem('sl.name', prev.name);
    if (prev.ui == null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prev.ui);
    if (prev.biggest === undefined) delete window.biggest_slither_count; else window.biggest_slither_count = prev.biggest;
    if (prev.bestRank === undefined) delete window.best_rank; else window.best_rank = prev.bestRank;
    if (prev.rank === undefined) delete window.rank; else window.rank = prev.rank;
    if (prev.count === undefined) delete window.slither_count; else window.slither_count = prev.count;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { fps, fpsFallback, lag, lagOff, zoomHalf, zoomBack, server, name, scale, scaleOff, biggest };
  })()`);
  assert.equal(nextUi.fps.value, '60', 'the stats strip shows the game fps');
  assert.equal(nextUi.fps.title, 'Game fps from the game loop');
  assert.equal(nextUi.fps.src, 'game');
  assert.equal(nextUi.fpsFallback.title, 'Script frame rate');
  assert.equal(nextUi.fpsFallback.src, 'script');
  assert.equal(nextUi.lag.text, 'game lag \u00b7 x0.6');
  assert.equal(nextUi.lag.shown, '');
  assert.equal(nextUi.lag.cls, 'bad');
  assert.equal(nextUi.lagOff, 'none');
  assert.ok(Math.abs(nextUi.zoomHalf.gsc - nextUi.zoomHalf.want) < 1e-4, '0.50x is half of the game zoom');
  assert.ok(Math.abs(nextUi.zoomBack.gsc - nextUi.zoomBack.want) < 1e-9, '1.00x snaps to the game zoom');
  assert.equal(nextUi.zoomBack.applied, false);
  assert.equal(nextUi.server.pill, 'server 1.2.3.4:443 \u00b7 #12');
  assert.equal(nextUi.server.line, 'server 1.2.3.4:443 \u00b7 #12');
  assert.equal(nextUi.name.text, 'name saved1 \u00b7 live live1');
  assert.equal(nextUi.scale.panel, '0.85');
  assert.equal(nextUi.scale.hud, '0.85');
  assert.equal(nextUi.scale.stats, '0.85');
  assert.equal(nextUi.scale.val, '0.85x');
  assert.ok(nextUi.scale.widthAfter < nextUi.scale.widthBefore, 'the panel box shrinks with the ui scale');
  assert.equal(nextUi.scaleOff.panel, '');
  assert.equal(nextUi.biggest.title, 'Rank 3 of 412 players \u00b7 best #2 \u00b7 biggest 430');

  // 10ac. Real turn rate and heading, minimap size and custom accent color (6.59.0).
  const nextUi2 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const prev = {
      scang: window.slither.scang, spang: window.slither.spang, mamu: window.mamu,
      ang: window.slither.ang, turnStep: CFG.turnStep, minimapSize: CFG.minimapSize,
      accent: CFG.accent,
    };
    window.slither.scang = 1;
    window.slither.spang = 0.4167;
    window.mamu = 0.033;
    const rate = h.dbg.gameTurnRate(window);
    CFG.turnStep = 0.6;
    const cap = h.dbg.simTurnCap(50);
    CFG.turnStep = prev.turnStep;
    const view = { self: window.slither, snakes: window.slithers || [window.slither], foods: window.foods || [], foodCount: (window.foods || []).length, preys: window.preys || [] };
    window.slither.ang = 1.2;
    h.dbg.perceive(view);
    const heading = S.heading;
    delete window.slither.ang;
    h.dbg.perceive(view);
    const headingBack = { heading: S.heading, cursor: S.cursor };
    if (prev.ang === undefined) delete window.slither.ang; else window.slither.ang = prev.ang;
    h.dbg.perceive(view);
    if (prev.scang === undefined) delete window.slither.scang; else window.slither.scang = prev.scang;
    if (prev.spang === undefined) delete window.slither.spang; else window.slither.spang = prev.spang;
    if (prev.mamu === undefined) delete window.mamu; else window.mamu = prev.mamu;
    const mm = document.querySelector('.sob-minimap');
    const sl = [...document.querySelectorAll('.sob-slider')].find((el) => el.children[0] && el.children[0].children[0] && el.children[0].children[0].textContent === 'minimap size');
    sl._input.value = '180';
    sl._input.dispatchEvent(new Event('input', { bubbles: true }));
    h.dbg.paint();
    const mini = { size: CFG.minimapSize, val: sl._val ? sl._val.textContent : '', width: mm ? mm.style.width : '', height: mm ? mm.style.height : '', px: mm ? mm.width : 0 };
    sl._input.value = '140';
    sl._input.dispatchEvent(new Event('input', { bubbles: true }));
    h.dbg.paint();
    const miniBack = { size: CFG.minimapSize, width: mm ? mm.style.width : '', px: mm ? mm.width : 0 };
    const pick = document.querySelector('.sob-pick-accent');
    const input = pick ? pick.querySelector('.sob-accent-color') : null;
    const reset = pick ? [...pick.querySelectorAll('button')].find((b) => b.textContent === 'theme accent') : null;
    const panel = document.querySelector('.sob-panel');
    const before = { value: input ? input.value : '', acc: panel ? panel.style.getPropertyValue('--acc') : '' };
    input.value = '#00ff00';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const on = { accent: CFG.accent, acc: panel ? panel.style.getPropertyValue('--acc') : '', soft: panel ? panel.style.getPropertyValue('--acc-2') : '', bg: panel ? panel.style.getPropertyValue('--acc-bg') : '', line: panel ? panel.style.getPropertyValue('--acc-line') : '', hover: panel ? panel.style.getPropertyValue('--acc-hover') : '' };
    reset.click();
    const off = { accent: CFG.accent, acc: panel ? panel.style.getPropertyValue('--acc') : '', value: input ? input.value : '' };
    CFG.minimapSize = prev.minimapSize;
    CFG.accent = prev.accent;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { rate, cap, heading, headingBack, mini, miniBack, before, on, off, dpr: window.devicePixelRatio || 1 };
  })()`);
  assert.ok(Math.abs(nextUi2.rate - 1.7188875) < 1e-6, 'the game turn rate is read from the live values');
  assert.ok(Math.abs(nextUi2.cap - 0.085944375) < 1e-6, 'the planner turn cap uses the game rate');
  assert.ok(Math.abs(nextUi2.heading - 1.2) < 1e-6, 'perceive stores the real body heading');
  assert.equal(nextUi2.headingBack.heading, nextUi2.headingBack.cursor, 'without ang the cursor is the heading');
  assert.equal(nextUi2.mini.size, 180);
  assert.equal(nextUi2.mini.val, '180 px');
  assert.equal(nextUi2.mini.width, '180px');
  assert.equal(nextUi2.mini.height, '180px');
  assert.equal(nextUi2.mini.px, Math.round(180 * nextUi2.dpr));
  assert.equal(nextUi2.miniBack.size, 140);
  assert.equal(nextUi2.miniBack.width, '140px');
  assert.equal(nextUi2.miniBack.px, Math.round(140 * nextUi2.dpr));
  assert.equal(nextUi2.before.value, '#3ddc8f');
  assert.equal(nextUi2.before.acc, '');
  assert.equal(nextUi2.on.accent, '#00ff00');
  assert.equal(nextUi2.on.acc, '#00ff00');
  assert.ok(nextUi2.on.soft.includes('color-mix'), 'the soft accent is a color mix');
  assert.ok(nextUi2.on.bg.includes('color-mix'), 'the accent background is a color mix');
  assert.ok(nextUi2.on.line.includes('color-mix'), 'the accent line is a color mix');
  assert.ok(nextUi2.on.hover.includes('color-mix'), 'the accent hover is a color mix');
  assert.equal(nextUi2.off.accent, '');
  assert.equal(nextUi2.off.acc, '');
  assert.equal(nextUi2.off.value, '#3ddc8f');

  // 10ad. Menu guard, champion screen, team mode and reset panel (6.60.0).
  const nextUi3 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const pills = () => [...document.querySelectorAll('.sob-diag span')];
    const pill = (text) => pills().find((el) => el.textContent === text || el.textContent.startsWith(text + ' '));
    const panel = document.querySelector('.sob-panel');
    const prev = {
      playing: window.playing, joinAt: S.joinAt, restartAt: S.restartAt, wasLive: S.wasLive, halted: S.halted,
      autoJoin: CFG.autoJoin, autoRestart: CFG.autoRestart, fullAuto: CFG.fullAuto,
      autoChampion: CFG.autoChampion, autoShotChampion: CFG.autoShotChampion,
      panel: localStorage.getItem('sl.panel'),
      left: panel.style.left, top: panel.style.top, right: panel.style.right,
    };
    // Menu guard: auto join and auto restart wait on every game menu.
    window.playing = false;
    CFG.enabled = true;
    S.halted = false;
    S.wasLive = true;
    CFG.fullAuto = false;
    CFG.autoJoin = true;
    CFG.autoRestart = false;
    const joinWait = {};
    const restartWait = {};
    for (const pair of [['choosing_skin', 'skin'], ['choosing_server', 'server'], ['selecting_cosmetic', 'cosmetic'], ['want_victory_message', 'champion']]) {
      const flag = pair[0];
      const name = pair[1];
      window[flag] = true;
      S.joinAt = 0;
      joinWait[name] = { open: h.dbg.menuOpen(window), ret: h.dbg.autoJoin(5000), joinAt: S.joinAt };
      S.restartAt = 0;
      CFG.autoJoin = false;
      CFG.autoRestart = true;
      restartWait[name] = { ret: h.dbg.autoRestart(5000), restartAt: S.restartAt };
      CFG.autoJoin = true;
      CFG.autoRestart = false;
      delete window[flag];
    }
    S.joinAt = 0;
    const joinFree = { ret: h.dbg.autoJoin(5000), armed: S.joinAt > 5000 };
    S.joinAt = 0;
    CFG.autoJoin = false;
    CFG.autoRestart = true;
    S.restartAt = 0;
    const restartFree = { ret: h.dbg.autoRestart(5000), armed: S.restartAt > 5000 };
    S.restartAt = 0;
    CFG.autoRestart = false;
    window.playing = true;
    // Champion screen: log, pill, Save Message and shot on champion.
    const saveBtn = document.createElement('button');
    saveBtn.id = 'saveh-btn';
    saveBtn.className = 'btnt';
    saveBtn.textContent = 'Save Message';
    document.body.appendChild(saveBtn);
    let saveClicks = 0;
    saveBtn.addEventListener('click', () => { saveClicks += 1; });
    window.save_btn = { elem: saveBtn, disabled: false };
    window.want_victory_message = true;
    window.victory_score = 12345;
    window.victory_nick = 'me';
    CFG.autoChampion = false;
    S.champSeen = false; S.champAt = 0; S.champShot = false;
    const champOpen = { open: h.dbg.menuOpen(window), info: h.dbg.championInfo(window), hasBtn: h.dbg.saveButton() === saveBtn };
    h.dbg.championTick(5000);
    h.dbg.paint();
    const champPill = pill('champion');
    const menuPillChamp = pill('menu open');
    const champOff = {
      seen: S.champSeen, armed: S.champAt > 5000, clicks: saveClicks,
      pill: champPill ? champPill.textContent : '', cls: champPill ? champPill.className : '', shown: champPill ? champPill.style.display : 'missing',
      menuShown: menuPillChamp ? menuPillChamp.style.display : 'missing',
    };
    CFG.autoChampion = true;
    S.champSeen = true;
    S.champAt = 1;
    const champClick = { ret: h.dbg.championTick(5000), clicks: saveClicks, next: S.champAt };
    h.dbg.championTick(5001);
    const champOnce = saveClicks;
    const origMc = window.mc;
    const origCreate = document.createElement.bind(document);
    let shotAnchor = null;
    window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (String(tag).toLowerCase() === 'a') el.click = function () { shotAnchor = el; };
      return el;
    };
    window.want_victory_message = false;
    h.dbg.championTick(5002);
    CFG.autoShotChampion = true;
    window.want_victory_message = true;
    h.dbg.championTick(6000);
    const shot = { name: shotAnchor ? shotAnchor.download : '', flag: S.champShot, saved: (document.querySelector('.sob-saved') || {}).textContent || '' };
    shotAnchor = null;
    h.dbg.championTick(6001);
    const shotOnce = shotAnchor ? shotAnchor.download : '';
    window.mc = origMc;
    document.createElement = origCreate;
    CFG.autoShotChampion = false;
    // Team mode pill.
    window.want_victory_message = false;
    h.dbg.championTick(6002);
    window.team_mode = true;
    window.team1_score = 120;
    window.team2_score = 98;
    h.dbg.paint();
    const teamPill = pill('team');
    const teamOn = { text: teamPill ? teamPill.textContent : '', shown: teamPill ? teamPill.style.display : 'missing', info: h.dbg.teamInfo(window) };
    window.team1_score = 0;
    window.team2_score = 0;
    h.dbg.paint();
    const teamZero = teamPill ? teamPill.textContent : '';
    window.team_mode = false;
    h.dbg.paint();
    const teamOff = teamPill ? teamPill.style.display : 'missing';
    // Menu open pill when no champion screen.
    window.choosing_skin = true;
    h.dbg.paint();
    const menuPill = pill('menu open');
    const menuOn = { text: menuPill ? menuPill.textContent : '', cls: menuPill ? menuPill.className : '', shown: menuPill ? menuPill.style.display : 'missing' };
    delete window.choosing_skin;
    h.dbg.paint();
    const menuOff = menuPill ? menuPill.style.display : 'missing';
    // Champion continue and shot on champion rows toggle and save.
    const rowOf = (label) => [...document.querySelectorAll('.sob-row')].find((r) => r.children[1] && r.children[1].textContent === label);
    const champRow = rowOf('champion continue');
    const shotChampRow = rowOf('shot on champion');
    const rows = {
      champ: champRow ? champRow.getAttribute('data-tab') : null, champAdv: champRow ? champRow.getAttribute('data-adv') : null,
      shot: shotChampRow ? shotChampRow.getAttribute('data-tab') : null, shotAdv: shotChampRow ? shotChampRow.getAttribute('data-adv') : null,
    };
    const champBox = champRow.querySelector('input');
    const shotBox = shotChampRow.querySelector('input');
    champBox.click();
    const champRowOff = { cfg: CFG.autoChampion, saved: JSON.parse(localStorage.getItem('sl.ui')).autoChampion };
    champBox.click();
    const champRowOn = { cfg: CFG.autoChampion, saved: JSON.parse(localStorage.getItem('sl.ui')).autoChampion };
    shotBox.click();
    const shotRowOn = { cfg: CFG.autoShotChampion, saved: JSON.parse(localStorage.getItem('sl.ui')).autoShotChampion };
    shotBox.click();
    const shotRowOff = { cfg: CFG.autoShotChampion, saved: JSON.parse(localStorage.getItem('sl.ui')).autoShotChampion };
    h.dbg.syncPanel();
    // Reset panel button.
    localStorage.setItem('sl.panel', JSON.stringify({ left: 100, top: 80 }));
    panel.style.left = '100px';
    panel.style.top = '80px';
    panel.style.right = 'auto';
    const resetBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'reset panel');
    const resetInfo = { tab: resetBtn ? resetBtn.getAttribute('data-tab') : null, adv: resetBtn ? resetBtn.getAttribute('data-adv') : null };
    resetBtn.click();
    const resetDone = { key: localStorage.getItem('sl.panel'), left: panel.style.left, top: panel.style.top, right: panel.style.right, saved: (document.querySelector('.sob-saved') || {}).textContent || '' };
    // Cleanup.
    saveBtn.remove();
    delete window.save_btn;
    delete window.victory_score;
    delete window.victory_nick;
    delete window.team1_score;
    delete window.team2_score;
    delete window.team_mode;
    delete window.choosing_skin; delete window.choosing_server; delete window.selecting_cosmetic; delete window.want_victory_message;
    CFG.autoChampion = prev.autoChampion; CFG.autoShotChampion = prev.autoShotChampion;
    CFG.autoJoin = prev.autoJoin; CFG.autoRestart = prev.autoRestart; CFG.fullAuto = prev.fullAuto;
    S.joinAt = prev.joinAt; S.restartAt = prev.restartAt; S.wasLive = prev.wasLive; S.halted = prev.halted;
    S.champSeen = false; S.champAt = 0; S.champShot = false;
    window.playing = prev.playing;
    if (prev.panel === null) localStorage.removeItem('sl.panel'); else localStorage.setItem('sl.panel', prev.panel);
    panel.style.left = prev.left; panel.style.top = prev.top; panel.style.right = prev.right;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { joinWait, restartWait, joinFree, restartFree, champOpen, champOff, champClick, champOnce, shot, shotOnce, teamOn, teamZero, teamOff, menuOn, menuOff, rows, champRowOff, champRowOn, shotRowOn, shotRowOff, resetInfo, resetDone };
  })()`);
  for (const name of ['skin', 'server', 'cosmetic', 'champion']) {
    assert.equal(nextUi3.joinWait[name].open, name, 'menuOpen names the ' + name + ' menu');
    assert.equal(nextUi3.joinWait[name].ret, false, 'auto join waits on the ' + name + ' menu');
    assert.equal(nextUi3.joinWait[name].joinAt, 0, 'auto join schedules nothing on the ' + name + ' menu');
    assert.equal(nextUi3.restartWait[name].ret, false, 'auto restart waits on the ' + name + ' menu');
    assert.equal(nextUi3.restartWait[name].restartAt, 0, 'auto restart schedules nothing on the ' + name + ' menu');
  }
  assert.equal(nextUi3.joinFree.ret, false);
  assert.equal(nextUi3.joinFree.armed, true, 'auto join arms once the menu closes');
  assert.equal(nextUi3.restartFree.ret, true);
  assert.equal(nextUi3.restartFree.armed, true, 'auto restart arms once the menu closes');
  assert.equal(nextUi3.champOpen.open, 'champion');
  assert.deepEqual(nextUi3.champOpen.info, { nick: 'me', score: 12345 });
  assert.equal(nextUi3.champOpen.hasBtn, true, 'saveButton returns the Save Message button');
  assert.equal(nextUi3.champOff.seen, true);
  assert.equal(nextUi3.champOff.armed, true);
  assert.equal(nextUi3.champOff.clicks, 0, 'champion continue off keeps the screen');
  assert.equal(nextUi3.champOff.pill, 'champion \u00b7 12,345');
  assert.equal(nextUi3.champOff.cls, 'ok');
  assert.notEqual(nextUi3.champOff.shown, 'none');
  assert.equal(nextUi3.champOff.menuShown, 'none', 'the champion pill replaces the menu pill');
  assert.equal(nextUi3.champClick.ret, true);
  assert.equal(nextUi3.champClick.clicks, 1, 'Save Message is pressed once');
  assert.equal(nextUi3.champClick.next, 8000);
  assert.equal(nextUi3.champOnce, 1, 'no double click');
  assert.match(nextUi3.shot.name, /^slither-\d+\.png$/);
  assert.equal(nextUi3.shot.flag, true);
  assert.equal(nextUi3.shot.saved, 'screenshot');
  assert.equal(nextUi3.shotOnce, '', 'one shot per champion screen');
  assert.equal(nextUi3.teamOn.text, 'team 120 \u00b7 98');
  assert.notEqual(nextUi3.teamOn.shown, 'none');
  assert.deepEqual(nextUi3.teamOn.info, { a: 120, b: 98 });
  assert.equal(nextUi3.teamZero, 'team mode');
  assert.equal(nextUi3.teamOff, 'none');
  assert.equal(nextUi3.menuOn.text, 'menu open \u00b7 skin');
  assert.equal(nextUi3.menuOn.cls, 'warn');
  assert.notEqual(nextUi3.menuOn.shown, 'none');
  assert.equal(nextUi3.menuOff, 'none');
  assert.deepEqual(nextUi3.rows, { champ: 'play', champAdv: '1', shot: 'play', shotAdv: '1' });
  assert.deepEqual(nextUi3.champRowOff, { cfg: false, saved: false });
  assert.deepEqual(nextUi3.champRowOn, { cfg: true, saved: true });
  assert.deepEqual(nextUi3.shotRowOn, { cfg: true, saved: true });
  assert.deepEqual(nextUi3.shotRowOff, { cfg: false, saved: false });
  assert.deepEqual(nextUi3.resetInfo, { tab: 'config', adv: '1' });
  assert.equal(nextUi3.resetDone.key, null, 'reset panel clears sl.panel');
  assert.equal(nextUi3.resetDone.left, '');
  assert.equal(nextUi3.resetDone.top, '');
  assert.equal(nextUi3.resetDone.right, '');
  assert.equal(nextUi3.resetDone.saved, 'panel reset');

  // 10ae. Real Play button, joining state, code entry guard, champion message, champion wins, champion cue and reset row (6.61.0).
  const nextUi4 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const pills = () => [...document.querySelectorAll('.sob-diag span')];
    const pill = (text) => pills().find((el) => el.textContent === text || el.textContent.startsWith(text + ' '));
    const panel = document.querySelector('.sob-panel');
    const bodyEl = document.querySelector('.sob-body');
    const tag = document.querySelector('.sob-state-tag');
    const prev = {
      playing: window.playing, victory: window.victory, saveBtn: window.save_btn, winMsg: window.want_victory_message,
      winScore: window.victory_score, winNick: window.victory_nick,
      autoChampion: CFG.autoChampion, autoShotChampion: CFG.autoShotChampion, championMsg: CFG.championMsg,
      joinAt: S.joinAt, restartAt: S.restartAt, wasLive: S.wasLive, halted: S.halted,
      champ: JSON.parse(JSON.stringify(S.champ || { wins: 0, best: 0 })), champSeen: S.champSeen,
      champAt: S.champAt, champShot: S.champShot, champStore: localStorage.getItem('sl.champ'),
      ui: localStorage.getItem('sl.ui'),
    };
    // Real play button and joining helpers.
    const fakePlay = document.createElement('button');
    fakePlay.textContent = 'fake play';
    window.play_btn = { elem: fakePlay, disabled: false };
    const playOn = h.dbg.playButton() === fakePlay;
    window.play_btn.disabled = true;
    const playOff = h.dbg.playButton();
    delete window.play_btn;
    const joinStates = {
      none: h.dbg.gameJoining(window),
      want: h.dbg.gameJoining({ want_play: true }),
      conn: h.dbg.gameJoining({ connecting: true }),
      code: h.dbg.menuOpen({ entering_code: true }),
      builder: h.dbg.menuOpen({ building_skin: true }),
      cue: h.dbg.cueTones('champion'),
    };
    // Auto join waits while want_play is true or a code box / skin builder is open.
    window.playing = false;
    CFG.enabled = true;
    CFG.fullAuto = false;
    CFG.autoJoin = true;
    CFG.autoRestart = false;
    S.halted = false;
    S.wasLive = true;
    window.want_play = true;
    S.joinAt = 0;
    const waitJoin = { ret: h.dbg.autoJoin(5000), joinAt: S.joinAt };
    delete window.want_play;
    window.entering_code = true;
    S.joinAt = 0;
    const waitCode = { ret: h.dbg.autoJoin(5000), joinAt: S.joinAt };
    delete window.entering_code;
    window.building_skin = true;
    S.joinAt = 0;
    const waitBuilder = { ret: h.dbg.autoJoin(5000), joinAt: S.joinAt };
    delete window.building_skin;
    S.joinAt = 0;
    // State tag and game pill while connecting.
    window.playing = false;
    window.connecting = true;
    h.dbg.paint();
    const tagJoin = { text: tag.textContent, cls: tag.className };
    const joinPill = pill('game');
    const joinPillText = joinPill ? joinPill.textContent : '';
    window.connecting = false;
    window.want_play = true;
    h.dbg.paint();
    const tagWant = tag.textContent;
    delete window.want_play;
    h.dbg.paint();
    const tagMenu = tag.textContent;
    // Reset row shares one line on the config tab.
    bodyEl.scrollTop = 0;
    const modeBtn = document.querySelector('.sob-mode');
    modeBtn.click();
    const configTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'config');
    configTab.click();
    const resetDefaults = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'reset defaults');
    const resetPanel = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'reset panel');
    const r1 = resetDefaults.getBoundingClientRect();
    const r2 = resetPanel.getBoundingClientRect();
    const bodyBox = bodyEl.getBoundingClientRect();
    const resetRow = { sameTop: Math.abs(r1.top - r2.top) < 2, leftFirst: r1.left < r2.left, w1: Math.round(r1.width), w2: Math.round(r2.width), inView: r2.bottom <= bodyBox.bottom + 1 && r2.top >= bodyBox.top - 1, gap: Math.round(bodyBox.bottom - r2.bottom), tab: resetPanel.getAttribute('data-tab'), adv: resetPanel.getAttribute('data-adv') };
    const playTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'play');
    playTab.click();
    modeBtn.click();
    const modeAfter = panel.dataset.mode;
    const tabAfter = bodyEl.dataset.tab;
    // Champion message input row.
    const msgRow = document.querySelector('.sob-champ-msg');
    const msgInput = document.querySelector('.sob-champ-input');
    const msgSet = [...msgRow.querySelectorAll('button')].find((b) => b.textContent === 'save message');
    const msgClear = [...msgRow.querySelectorAll('button')].find((b) => b.textContent === 'clear message');
    msgInput.value = '  gg wp  ';
    msgSet.click();
    const msgSaved = { cfg: CFG.championMsg, val: msgInput.value, stored: JSON.parse(localStorage.getItem('sl.ui')).championMsg };
    msgClear.click();
    const msgCleared = { cfg: CFG.championMsg, val: msgInput.value };
    msgInput.value = 'gg wp';
    msgSet.click();
    const msgInfo = { tab: msgRow.getAttribute('data-tab'), adv: msgRow.getAttribute('data-adv'), placeholder: msgInput.placeholder, max: msgInput.maxLength };
    // Champion screen: message fill, wins record and cue.
    const victoryBox = document.createElement('input');
    victoryBox.id = 'victory';
    victoryBox.type = 'text';
    document.body.appendChild(victoryBox);
    window.victory = victoryBox;
    const saveBtn = document.createElement('button');
    saveBtn.className = 'btnt';
    saveBtn.textContent = 'Save Message';
    document.body.appendChild(saveBtn);
    let saveClicks = 0;
    let clickSaw = '';
    saveBtn.addEventListener('click', () => { saveClicks += 1; clickSaw = victoryBox.value; });
    window.save_btn = { elem: saveBtn, disabled: false };
    window.want_victory_message = true;
    window.victory_score = 54321;
    window.victory_nick = 'me';
    window.playing = false;
    CFG.autoChampion = true;
    CFG.autoShotChampion = false;
    S.champSeen = false; S.champAt = 0; S.champShot = false;
    const chOpen = { info: h.dbg.championInfo(window), input: h.dbg.championInput(window) === victoryBox };
    h.dbg.championTick(7000);
    h.dbg.paint();
    const lineEl = document.querySelector('.sob-champ-line');
    const firstAt = S.champAt;
    const champFirst = { msg: victoryBox.value, wins: S.champ.wins, best: S.champ.best, stored: JSON.parse(localStorage.getItem('sl.champ')), line: lineEl ? lineEl.textContent : '', armed: S.champAt > 7000, clicks: saveClicks };
    victoryBox.value = 'typed by hand';
    h.dbg.championTick(S.champAt);
    const champClick = { clicks: saveClicks, saw: clickSaw, next: S.champAt, firstAt: firstAt };
    h.dbg.championTick(S.champAt - 1);
    const champOnce = saveClicks;
    delete window.want_victory_message;
    h.dbg.championTick(9000);
    // Cleanup.
    victoryBox.remove();
    saveBtn.remove();
    delete window.victory;
    delete window.save_btn;
    delete window.want_victory_message;
    delete window.want_play;
    delete window.connecting;
    delete window.entering_code;
    delete window.building_skin;
    delete window.play_btn;
    CFG.autoChampion = prev.autoChampion;
    CFG.autoShotChampion = prev.autoShotChampion;
    CFG.championMsg = prev.championMsg;
    S.joinAt = prev.joinAt;
    S.restartAt = prev.restartAt;
    S.wasLive = prev.wasLive;
    S.halted = prev.halted;
    S.champ = prev.champ;
    S.champSeen = prev.champSeen;
    S.champAt = prev.champAt;
    S.champShot = prev.champShot;
    if (prev.champStore === null) localStorage.removeItem('sl.champ'); else localStorage.setItem('sl.champ', prev.champStore);
    if (prev.ui === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prev.ui);
    window.playing = prev.playing;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { playOn, playOff, joinStates, waitJoin, waitCode, waitBuilder, tagJoin, tagWant, tagMenu, joinPillText, resetRow, modeAfter, tabAfter, msgSaved, msgCleared, msgInfo, chOpen, champFirst, champClick, champOnce, beforeWins: prev.champ.wins, beforeBest: prev.champ.best };
  })()`);
  assert.equal(nextUi4.playOn, true, 'playButton returns the real play_btn element');
  assert.equal(nextUi4.playOff, null, 'a disabled play_btn is skipped');
  assert.equal(nextUi4.joinStates.none, false);
  assert.equal(nextUi4.joinStates.want, true, 'want_play means joining');
  assert.equal(nextUi4.joinStates.conn, true, 'connecting means joining');
  assert.equal(nextUi4.joinStates.code, 'code', 'menuOpen names the code box');
  assert.equal(nextUi4.joinStates.builder, 'skin', 'menuOpen names the skin builder');
  assert.deepEqual(nextUi4.joinStates.cue, [[660, 0, 0.1], [880, 0.1, 0.1], [1100, 0.2, 0.24]]);
  assert.equal(nextUi4.waitJoin.ret, false);
  assert.equal(nextUi4.waitJoin.joinAt, 0, 'auto join waits while want_play is true');
  assert.equal(nextUi4.waitCode.ret, false);
  assert.equal(nextUi4.waitCode.joinAt, 0, 'auto join waits on the code box');
  assert.equal(nextUi4.waitBuilder.ret, false);
  assert.equal(nextUi4.waitBuilder.joinAt, 0, 'auto join waits on the skin builder');
  assert.deepEqual(nextUi4.tagJoin, { text: 'joining', cls: 'sob-state-tag warn' });
  assert.equal(nextUi4.tagWant, 'joining');
  assert.equal(nextUi4.tagMenu, 'menu');
  assert.equal(nextUi4.joinPillText, 'game joining');
  assert.equal(nextUi4.resetRow.sameTop, true, 'reset defaults and reset panel share one row');
  assert.equal(nextUi4.resetRow.leftFirst, true);
  assert.ok(nextUi4.resetRow.w1 > 60 && nextUi4.resetRow.w2 > 60, 'both reset buttons have real width');
  assert.equal(nextUi4.resetRow.inView, true, 'the reset row fits on screen: gap ' + nextUi4.resetRow.gap);
  assert.equal(nextUi4.resetRow.tab, 'config');
  assert.equal(nextUi4.resetRow.adv, '1');
  assert.equal(nextUi4.modeAfter, 'simple');
  assert.equal(nextUi4.tabAfter, 'play');
  assert.deepEqual(nextUi4.msgSaved, { cfg: 'gg wp', val: 'gg wp', stored: 'gg wp' });
  assert.deepEqual(nextUi4.msgCleared, { cfg: '', val: '' });
  assert.deepEqual(nextUi4.msgInfo, { tab: 'play', adv: '1', placeholder: 'save message', max: 140 });
  assert.equal(nextUi4.chOpen.input, true, 'championInput finds window.victory');
  assert.deepEqual(nextUi4.chOpen.info, { nick: 'me', score: 54321 });
  assert.equal(nextUi4.champFirst.msg, 'gg wp', 'the champion message fills the victory box');
  assert.equal(nextUi4.champFirst.wins, nextUi4.beforeWins + 1, 'one champion win is recorded');
  assert.equal(nextUi4.champFirst.best, 54321);
  assert.equal(nextUi4.champFirst.stored.wins, nextUi4.beforeWins + 1);
  assert.equal(nextUi4.champFirst.stored.best, 54321);
  assert.equal(nextUi4.champFirst.line, 'champion wins ' + (nextUi4.beforeWins + 1) + ' \u00b7 best 54,321');
  assert.equal(nextUi4.champFirst.armed, true);
  assert.equal(nextUi4.champFirst.clicks, 0, 'no Save Message before the wait ends');
  assert.equal(nextUi4.champClick.clicks, 1, 'Save Message is pressed once');
  assert.equal(nextUi4.champClick.saw, 'gg wp', 'the saved message is written before the click');
  assert.equal(nextUi4.champClick.next, nextUi4.champClick.firstAt + 3000);
  assert.equal(nextUi4.champOnce, 1, 'no double click');

  // 10af. Stop at goal, real server list refresh, copy server, kill cue and stale champion message (6.62.0).
  const nextUi5 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const bodyEl = document.querySelector('.sob-body');
    const savedEl = () => (document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '');
    const diagPill = (text) => [...document.querySelectorAll('.sob-diag span')].find((el) => el.textContent === text || el.textContent.startsWith(text + ' '));
    const copyBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'copy');
    const refreshBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'refresh');
    const prev = {
      playing: window.playing, bso: window.bso, sos: window.sos, getData: window.getData, loadSos: window.loadSos,
      victory: window.victory, championMsg: CFG.championMsg,
      enabled: CFG.enabled, sessionGoal: CFG.sessionGoal, stopAtGoal: CFG.stopAtGoal, goalMode: CFG.goalMode,
      goalLen: CFG.goalLen, fullAuto: CFG.fullAuto, preset: CFG.preset, autoBestServer: CFG.autoBestServer,
      sound: CFG.sound, autoShotKill: CFG.autoShotKill,
      halted: S.halted, state: S.state, kind: S.kind, goalHit: S.goalHit, goalAlert: S.goalAlert, goalMax: S.goalMax,
      goalBase: S.goalBase, goalStartAt: S.goalStartAt, size: S.size, peak: S.peak, joinAt: S.joinAt,
      restartAt: S.restartAt, backoffMs: S.backoffMs, forcedServer: S.forcedServer,
      logLen: Array.isArray(S.log) ? S.log.length : 0,
      ui: localStorage.getItem('sl.ui'),
    };
    const out = {};

    // Stop at goal row exists in the play tab as an advanced row.
    CFG.stopAtGoal = false;
    h.dbg.syncPanel();
    const goalRow = [...document.querySelectorAll('.sob-row')].find((r) => r.textContent.includes('stop at goal'));
    out.goalRow = goalRow ? { tab: goalRow.getAttribute('data-tab'), adv: goalRow.getAttribute('data-adv'), checked: goalRow.querySelector('input').checked, title: goalRow.title } : null;
    if (goalRow) {
      goalRow.querySelector('input').click();
    }
    out.goalRowSaved = CFG.stopAtGoal;

    // Goal reached with stop at goal off: no halt. With it on: halt once, start resumes, reset re-arms.
    CFG.enabled = true;
    CFG.sessionGoal = true;
    CFG.stopAtGoal = false;
    CFG.goalMode = 'length';
    CFG.goalLen = 500;
    CFG.fullAuto = true;
    S.halted = false;
    S.state = 'RUN';
    S.kind = 'ok';
    S.goalHit = false;
    S.goalAlert = false;
    S.goalMax = 0;
    S.goalBase = 0;
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    S.size = 800;
    S.peak = 800;
    h.dbg.paint();
    out.off = { hit: S.goalHit, halted: S.halted, state: S.state };

    S.goalHit = false;
    S.goalAlert = false;
    S.goalMax = 0;
    S.goalBase = 0;
    S.size = 800;
    S.peak = 800;
    CFG.stopAtGoal = true;
    h.dbg.paint();
    const mainBtn = document.querySelector('.sob-body > .sob-btn');
    const loopVal = document.querySelector('.sob-loop-val');
    const runPill = diagPill('halted');
    out.on = {
      hit: S.goalHit, halted: S.halted, state: S.state, kind: S.kind,
      loop: loopVal ? loopVal.textContent : '', loops: S.loops, main: mainBtn ? mainBtn.textContent : '',
      pill: runPill ? runPill.textContent : '',
      goalPill: diagPill('goal done') ? diagPill('goal done').textContent : '',
      logged: Array.isArray(S.log) && S.log.some((e) => /goal: session goal reached/.test(String(e && e.msg))),
    };
    h.dbg.paint();
    out.on.loggedOnce = Array.isArray(S.log) ? S.log.filter((e) => /goal: session goal reached/.test(String(e && e.msg))).length : 0;
    if (mainBtn) mainBtn.click();
    out.started = { halted: S.halted, enabled: CFG.enabled, main: mainBtn ? mainBtn.textContent : '' };
    h.dbg.paint();
    out.startedAgain = { halted: S.halted };
    const goalSec = [...document.querySelectorAll('.sob-sec')].find((s) => s.textContent.startsWith('session goal'));
    const resetGoal = goalSec ? [...goalSec.querySelectorAll('button')].find((b) => b.textContent === 'reset goal') : null;
    if (resetGoal) resetGoal.click();
    S.size = 1600;
    S.peak = 1600;
    h.dbg.paint();
    out.rearmed = { hit: S.goalHit, halted: S.halted, state: S.state };

    // Kill cue tones.
    out.killCue = h.dbg.cueTones('kill');

    // Stale champion message box is cleared when the saved message is empty.
    const box = document.createElement('input');
    box.value = 'old text from last win';
    window.victory = box;
    CFG.championMsg = '';
    out.staleOne = { ret: h.dbg.applyChampionMsg(window), value: box.value };
    CFG.championMsg = 'gg wp';
    out.staleTwo = { ret: h.dbg.applyChampionMsg(window), value: box.value };
    CFG.championMsg = '';
    box.value = 'typed before';
    out.staleThree = { ret: h.dbg.applyChampionMsg(window), value: box.value };
    delete window.victory;

    // Copy server address to the clipboard.
    const copied = [];
    let clipStubbed = false;
    try {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { copied.push(t); return Promise.resolve(); } }, configurable: true });
      clipStubbed = true;
    } catch (e) {}
    window.playing = true;
    window.bso = { ip: '1.2.3.4', po: 443 };
    S.forcedServer = '';
    h.dbg.syncPanel();
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    const copyLive = { copied: copied.slice(), saved: savedEl() };
    window.playing = false;
    S.forcedServer = '5.6.7.8:444';
    h.dbg.syncPanel();
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    const copyMenu = { copied: copied.slice(), saved: savedEl() };
    delete window.bso;
    S.forcedServer = '';
    h.dbg.syncPanel();
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    const copyNone = { copied: copied.slice(), saved: savedEl() };
    if (clipStubbed) {
      try { delete navigator.clipboard; } catch (e) {}
    }
    out.copy = { live: copyLive, menu: copyMenu, none: copyNone, stubbed: clipStubbed, hasBtn: !!copyBtn, title: copyBtn ? copyBtn.title : '' };

    // Refresh asks the page getData and loadSos pair for a fresh server list.
    const seen = [];
    window.playing = false;
    CFG.autoBestServer = false;
    window.sos = [{ ip: '1.1.1.1', po: 443, ptm: 12, ac: 100, active: true }];
    window.getData = (url, o) => {
      seen.push(url);
      window.sos = [
        { ip: '1.2.3.4', po: 443, ptm: 12, ac: 120, active: true },
        { ip: '5.6.7.8', po: 444, ptm: 80, ac: 64, active: true },
        { ip: '9.9.9.9', po: 443, ptm: 140, ac: 5, active: true },
      ];
      o.f('raw', 'success', o);
    };
    window.loadSos = (d) => seen.push('load:' + d);
    refreshBtn.click();
    out.refresh = { seen: seen.slice(), saved: savedEl(), rows: document.querySelectorAll('.sob-srv-box .sob-srv').length };
    window.getData = (url, o) => o.f('', 'error', o);
    refreshBtn.click();
    out.refreshFail = { saved: savedEl() };
    delete window.getData;
    delete window.loadSos;
    window.sos = [
      { ip: '7.7.7.7', po: 443, ptm: 30, ac: 20, active: true },
      { ip: '8.8.8.8', po: 444, ptm: 60, ac: 10, active: true },
    ];
    refreshBtn.click();
    out.refreshLocal = { saved: savedEl(), rows: document.querySelectorAll('.sob-srv-box .sob-srv').length };

    // Cleanup.
    h.dbg.hideGoalAlert();
    if (prev.getData === undefined) delete window.getData; else window.getData = prev.getData;
    if (prev.loadSos === undefined) delete window.loadSos; else window.loadSos = prev.loadSos;
    if (prev.victory === undefined) delete window.victory; else window.victory = prev.victory;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    CFG.championMsg = prev.championMsg;
    CFG.enabled = prev.enabled;
    CFG.sessionGoal = prev.sessionGoal;
    CFG.stopAtGoal = prev.stopAtGoal;
    CFG.goalMode = prev.goalMode;
    CFG.goalLen = prev.goalLen;
    CFG.fullAuto = prev.fullAuto;
    CFG.preset = prev.preset;
    CFG.autoBestServer = prev.autoBestServer;
    CFG.sound = prev.sound;
    CFG.autoShotKill = prev.autoShotKill;
    S.halted = prev.halted;
    S.state = prev.state;
    S.kind = prev.kind;
    S.goalHit = prev.goalHit;
    S.goalAlert = prev.goalAlert;
    S.goalMax = prev.goalMax;
    S.goalBase = prev.goalBase;
    S.goalStartAt = prev.goalStartAt;
    S.size = prev.size;
    S.peak = prev.peak;
    S.joinAt = prev.joinAt;
    S.restartAt = prev.restartAt;
    S.backoffMs = prev.backoffMs;
    S.forcedServer = prev.forcedServer;
    if (Array.isArray(S.log)) S.log.length = prev.logLen;
    if (prev.ui === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prev.ui);
    h.dbg.syncPanel();
    h.dbg.paint();
    return out;
  })()`);
  assert.ok(nextUi5.goalRow, 'the stop at goal row exists');
  assert.deepEqual(nextUi5.goalRow.tab, 'play');
  assert.equal(nextUi5.goalRow.adv, '1');
  assert.equal(nextUi5.goalRow.checked, false, 'stop at goal is off by default');
  assert.match(nextUi5.goalRow.title, /goal/);
  assert.equal(nextUi5.goalRowSaved, true, 'the stop at goal row saves');
  assert.deepEqual(nextUi5.off, { hit: true, halted: false, state: 'RUN' }, 'stop at goal off never halts');
  assert.equal(nextUi5.on.hit, true);
  assert.equal(nextUi5.on.halted, true, 'stop at goal halts the autopilot');
  assert.equal(nextUi5.on.state, 'GOAL');
  assert.equal(nextUi5.on.kind, 'off');
  assert.equal(nextUi5.on.loop, 'fullauto: stopped: goal \u00b7 loop ' + nextUi5.on.loops, 'the loop line names the goal');
  assert.equal(nextUi5.on.main, 'start', 'the main button shows start after the halt');
  assert.equal(nextUi5.on.pill, 'halted');
  assert.equal(nextUi5.on.goalPill, 'goal done');
  assert.equal(nextUi5.on.logged, true, 'the halt is logged');
  assert.equal(nextUi5.on.loggedOnce, 1, 'one halt per goal');
  assert.deepEqual(nextUi5.started, { halted: false, enabled: true, main: 'stop' }, 'start resumes after a goal halt');
  assert.deepEqual(nextUi5.startedAgain, { halted: false }, 'the same goal does not halt again after start');
  assert.deepEqual(nextUi5.rearmed, { hit: true, halted: true, state: 'GOAL' }, 'reset goal arms the goal again');
  assert.deepEqual(nextUi5.killCue, [[880, 0, 0.07], [1175, 0.07, 0.12]], 'the kill cue has its own tones');
  assert.deepEqual(nextUi5.staleOne, { ret: '', value: '' }, 'a stale victory box is cleared when no message is saved');
  assert.deepEqual(nextUi5.staleTwo, { ret: 'gg wp', value: 'gg wp' });
  assert.deepEqual(nextUi5.staleThree, { ret: '', value: '' });
  assert.equal(nextUi5.copy.hasBtn, true, 'the copy server button exists');
  assert.match(nextUi5.copy.title, /copy|share/i);
  assert.deepEqual(nextUi5.copy.live, { copied: ['1.2.3.4:443'], saved: 'copied' }, 'copy takes the live server address');
  assert.deepEqual(nextUi5.copy.menu, { copied: ['1.2.3.4:443', '5.6.7.8:444'], saved: 'copied' }, 'copy takes the forced next server on the menu');
  assert.deepEqual(nextUi5.copy.none, { copied: ['1.2.3.4:443', '5.6.7.8:444'], saved: 'no server' }, 'no server says so');
  assert.deepEqual(nextUi5.refresh.seen, ['https://slither.io/i80124.txt', 'load:raw'], 'refresh calls the page server list fetch');
  assert.equal(nextUi5.refresh.saved, 'servers 3', 'refresh flashes the fresh count');
  assert.equal(nextUi5.refresh.rows, 3, 'refresh rebuilds the list with the fresh servers');
  assert.equal(nextUi5.refreshFail.saved, 'refresh failed', 'a failed fetch says so');
  assert.equal(nextUi5.refreshLocal.saved, 'servers 2', 'without page hooks refresh reads the local list');
  assert.equal(nextUi5.refreshLocal.rows, 2);


  // 10ag. Full low graphics state, hand typed champion message, random cosmetic and reconnect best server (6.63.0).
  const nextUi6 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
    const restoreKey = (obj, key, val) => {
      if (val === undefined) delete obj[key];
      else obj[key] = val;
    };
    const out = {};

    // Low graphics: full game quality state on and off.
    const prevLow = {
      low: CFG.lowGraphics, applied: S.lowApplied, qual: localStorage.getItem('qual'),
      want: window.want_quality, high: window.high_quality, gla: window.gla,
      qsm: window.qsm, wdfg: window.wdfg, ui: localStorage.getItem('sl.ui'),
    };
    window.want_quality = 1;
    window.high_quality = true;
    window.gla = 1;
    window.qsm = 1;
    window.wdfg = 3;
    localStorage.setItem('qual', '1');
    CFG.lowGraphics = false;
    h.dbg.syncPanel();
    const lowRow = [...document.querySelectorAll('.sob-row')].find((r) => r.textContent.trim().toLowerCase() === 'low graphics');
    const lowInp = lowRow ? lowRow.querySelector('input') : null;
    const readLow = () => ({
      qual: localStorage.getItem('qual'), want: window.want_quality, high: window.high_quality,
      gla: window.gla, qsm: window.qsm, wdfg: window.wdfg,
      applied: S.lowApplied === true, cfg: CFG.lowGraphics === true,
    });
    out.lowRow = lowRow ? { tab: lowRow.getAttribute('data-tab'), adv: lowRow.getAttribute('data-adv'), title: lowRow.title } : null;
    let lowOn = null;
    let lowOff = null;
    if (lowInp) {
      lowInp.click();
      lowOn = readLow();
      lowInp.click();
      lowOff = readLow();
    }
    out.lowOn = lowOn;
    out.lowOff = lowOff;

    // Champion message typed by hand is kept when no saved message is set.
    const prevChamp = {
      championMsg: CFG.championMsg, autoChampion: CFG.autoChampion, enabled: CFG.enabled,
      sound: CFG.sound, shotChampion: CFG.autoShotChampion, halted: S.halted,
      champSeen: S.champSeen, champAt: S.champAt, champShot: S.champShot, champ: clone(S.champ),
      champStore: localStorage.getItem('sl.champ'), logLen: Array.isArray(S.log) ? S.log.length : 0,
      victory: window.victory, wantVictory: window.want_victory_message,
      victoryScore: window.victory_score, saveBtn: window.save_btn,
    };
    const box = document.createElement('input');
    window.victory = box;
    window.want_victory_message = true;
    window.victory_score = 777;
    const clicks = [];
    window.save_btn = { elem: { click() { clicks.push(box.value); } }, disabled: false };
    CFG.championMsg = '';
    CFG.autoChampion = true;
    CFG.enabled = true;
    CFG.sound = false;
    CFG.autoShotChampion = false;
    S.halted = false;
    S.champSeen = false;
    S.champAt = 0;
    S.champShot = false;
    box.value = 'old win text';
    h.dbg.championTick(100000);
    out.champFirst = { value: box.value, seen: S.champSeen === true };
    box.value = 'typed by hand';
    h.dbg.championTick(S.champAt);
    out.champTyped = { value: box.value, clicked: clicks.slice() };
    CFG.championMsg = 'gg wp';
    S.champSeen = false;
    S.champAt = 0;
    S.champShot = false;
    box.value = 'old again';
    h.dbg.championTick(120000);
    out.champSavedFirst = { value: box.value, seen: S.champSeen === true };
    box.value = 'typed again';
    h.dbg.championTick(S.champAt);
    out.champSaved = { value: box.value, clicked: clicks.slice() };
    restoreKey(window, 'victory', prevChamp.victory);
    restoreKey(window, 'want_victory_message', prevChamp.wantVictory);
    restoreKey(window, 'victory_score', prevChamp.victoryScore);
    restoreKey(window, 'save_btn', prevChamp.saveBtn);
    CFG.championMsg = prevChamp.championMsg;
    CFG.autoChampion = prevChamp.autoChampion;
    CFG.enabled = prevChamp.enabled;
    CFG.sound = prevChamp.sound;
    CFG.autoShotChampion = prevChamp.shotChampion;
    S.halted = prevChamp.halted;
    S.champSeen = prevChamp.champSeen;
    S.champAt = prevChamp.champAt;
    S.champShot = prevChamp.champShot;
    S.champ = prevChamp.champ;
    if (prevChamp.champStore === null) localStorage.removeItem('sl.champ');
    else localStorage.setItem('sl.champ', prevChamp.champStore);
    if (Array.isArray(S.log)) S.log.length = prevChamp.logLen;

    // Random cosmetic helper and row.
    const prevCos = {
      accessories: window.accessories, actco: window.actco,
      acc: window.slither ? window.slither.accessory : undefined,
      cosmetic: localStorage.getItem('cosmetic'), cosmeticRandom: CFG.cosmeticRandom,
    };
    window.accessories = ['oakley', 'grad', 'hat', 'bow'];
    window.actco = [1, 0, 1, 1];
    if (window.slither) window.slither.accessory = -1;
    const picks = [];
    for (let i = 0; i < 8; i += 1) picks.push(h.dbg.cosmeticRandom());
    out.cosmeticPick = {
      picks: picks.slice(), saved: localStorage.getItem('cosmetic'),
      acc: window.slither ? window.slither.accessory : null, label: h.dbg.cosmeticLabel(),
    };
    window.actco = [0, 0, 0, 0];
    out.cosmeticNone = { ret: h.dbg.cosmeticRandom(), saved: localStorage.getItem('cosmetic'), label: h.dbg.cosmeticLabel() };
    window.actco = [1, 0, 1, 1];
    CFG.cosmeticRandom = false;
    h.dbg.syncPanel();
    const cosRow = [...document.querySelectorAll('.sob-row')].find((r) => r.textContent.trim().toLowerCase() === 'random cosmetic');
    const cosInp = cosRow ? cosRow.querySelector('input') : null;
    out.cosmeticRow = cosRow ? { tab: cosRow.getAttribute('data-tab'), adv: cosRow.getAttribute('data-adv'), checked: cosInp ? cosInp.checked : null, title: cosRow.title } : null;
    let cosmeticRowOn = null;
    if (cosInp) {
      cosInp.click();
      h.dbg.syncPanel();
      cosmeticRowOn = {
        cfg: CFG.cosmeticRandom === true,
        saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').cosmeticRandom === true,
        checked: cosInp.checked,
      };
    }
    out.cosmeticRowOn = cosmeticRowOn;
    restoreKey(window, 'accessories', prevCos.accessories);
    restoreKey(window, 'actco', prevCos.actco);
    if (window.slither && prevCos.acc !== undefined) window.slither.accessory = prevCos.acc;
    if (prevCos.cosmetic === null) localStorage.removeItem('cosmetic');
    else localStorage.setItem('cosmetic', prevCos.cosmetic);
    CFG.cosmeticRandom = prevCos.cosmeticRandom;
    h.dbg.syncPanel();

    // Best server on auto reconnect.
    const prevRec = {
      connect: window.connect, forceOnce: window.forceOnce, forceServer: window.forceServer,
      sos: window.sos, playBtn: window.play_btn, playing: window.playing,
      connected: window.connected, connecting: window.connecting, dead: window.dead_mtm,
      enabled: CFG.enabled, autoReconnect: CFG.autoReconnect, autoBestServer: CFG.autoBestServer,
      halted: S.halted, wasLive: S.wasLive, everLive: S.everLive, wsClosed: S.wsClosed,
      forcedServer: S.forcedServer, at: S.reconnectAt, tries: S.reconnectTries,
      winAt: S.reconnectWindowAt, doneAt: S.reconnectDoneAt, gaveUp: S.reconnectGaveUp,
      back: S.reconnectBack, count: S.reconnectCount, joinAt: S.joinAt,
      restartAt: S.restartAt, backoffMs: S.backoffMs, logLen: Array.isArray(S.log) ? S.log.length : 0,
    };
    window.play_btn = { elem: document.getElementById('btn-play'), disabled: true };
    window.playing = false;
    window.connected = false;
    window.connecting = false;
    window.dead_mtm = -1;
    window.sos = [
      { ip: '9.9.9.9', po: 443, ptm: 180, ac: 9, active: true },
      { ip: '1.2.3.4', po: 443, ptm: 20, ac: 50, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 90, ac: 10, active: true },
      { ip: '7.7.7.7', po: 444, ptm: 5, ac: 1, active: true, tainted: true },
    ];
    const forced = [];
    const connects = [];
    window.forceOnce = (ip, po) => forced.push(String(ip) + ':' + String(po));
    window.connect = () => connects.push(1);
    CFG.enabled = true;
    CFG.autoReconnect = true;
    CFG.autoBestServer = true;
    S.halted = false;
    S.wasLive = true;
    S.everLive = true;
    S.wsClosed = true;
    S.forcedServer = '';
    S.reconnectAt = 0;
    S.reconnectTries = 0;
    S.reconnectWindowAt = 0;
    S.reconnectDoneAt = 0;
    S.reconnectGaveUp = false;
    S.reconnectBack = false;
    S.reconnectCount = 0;
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    const armed = h.dbg.reconnectTick(500000);
    out.recArm = { armed: armed, connects: connects.length, forced: forced.slice(), at: S.reconnectAt, tries: S.reconnectTries };
    const at = S.reconnectAt || 500001;
    h.dbg.reconnectTick(at);
    out.recOn = {
      connects: connects.length, forced: forced.slice(), server: S.forcedServer, tries: S.reconnectTries,
      logBest: S.log.some((e) => String(e && e.msg).indexOf('auto best server: 1.2.3.4:443') >= 0),
      logConnect: S.log.some((e) => String(e && e.msg).indexOf('auto reconnect: called connect') >= 0),
    };
    S.reconnectAt = 0;
    S.reconnectTries = 0;
    S.reconnectWindowAt = 0;
    S.reconnectGaveUp = false;
    S.forcedServer = '';
    CFG.autoBestServer = false;
    forced.length = 0;
    connects.length = 0;
    const armedOff = h.dbg.reconnectTick(600000);
    h.dbg.reconnectTick(S.reconnectAt || 600001);
    out.recOff = { armed: armedOff, connects: connects.length, forced: forced.slice(), server: S.forcedServer };
    restoreKey(window, 'connect', prevRec.connect);
    restoreKey(window, 'forceOnce', prevRec.forceOnce);
    restoreKey(window, 'forceServer', prevRec.forceServer);
    restoreKey(window, 'sos', prevRec.sos);
    restoreKey(window, 'play_btn', prevRec.playBtn);
    restoreKey(window, 'playing', prevRec.playing);
    restoreKey(window, 'connected', prevRec.connected);
    restoreKey(window, 'connecting', prevRec.connecting);
    restoreKey(window, 'dead_mtm', prevRec.dead);
    CFG.enabled = prevRec.enabled;
    CFG.autoReconnect = prevRec.autoReconnect;
    CFG.autoBestServer = prevRec.autoBestServer;
    S.halted = prevRec.halted;
    S.wasLive = prevRec.wasLive;
    S.everLive = prevRec.everLive;
    S.wsClosed = prevRec.wsClosed;
    S.forcedServer = prevRec.forcedServer;
    S.reconnectAt = prevRec.at;
    S.reconnectTries = prevRec.tries;
    S.reconnectWindowAt = prevRec.winAt;
    S.reconnectDoneAt = prevRec.doneAt;
    S.reconnectGaveUp = prevRec.gaveUp;
    S.reconnectBack = prevRec.back;
    S.reconnectCount = prevRec.count;
    S.joinAt = prevRec.joinAt;
    S.restartAt = prevRec.restartAt;
    S.backoffMs = prevRec.backoffMs;
    if (Array.isArray(S.log)) S.log.length = prevRec.logLen;

    // Restore low graphics and storage.
    restoreKey(window, 'want_quality', prevLow.want);
    restoreKey(window, 'high_quality', prevLow.high);
    restoreKey(window, 'gla', prevLow.gla);
    restoreKey(window, 'qsm', prevLow.qsm);
    restoreKey(window, 'wdfg', prevLow.wdfg);
    if (prevLow.qual === null) localStorage.removeItem('qual');
    else localStorage.setItem('qual', prevLow.qual);
    CFG.lowGraphics = prevLow.low;
    S.lowApplied = prevLow.applied;
    if (prevLow.ui === null) localStorage.removeItem('sl.ui');
    else localStorage.setItem('sl.ui', prevLow.ui);
    h.dbg.syncPanel();
    h.dbg.paint();
    return out;
  })()`);
  assert.ok(nextUi6.lowRow, 'the low graphics row exists');
  assert.equal(nextUi6.lowRow.tab, 'play');
  assert.equal(nextUi6.lowRow.adv, '1');
  assert.deepEqual(nextUi6.lowOn, { qual: '0', want: 0, high: false, gla: 0, qsm: 1.7, wdfg: 0, applied: true, cfg: true }, 'low graphics sets the full game low quality state');
  assert.deepEqual(nextUi6.lowOff, { qual: '1', want: 1, high: true, gla: 1, qsm: 1, wdfg: 0, applied: false, cfg: false }, 'turning low graphics off restores the quality values');
  assert.deepEqual(nextUi6.champFirst, { value: '', seen: true }, 'the champion screen clears old text on the first frame');
  assert.deepEqual(nextUi6.champTyped, { value: 'typed by hand', clicked: ['typed by hand'] }, 'a hand typed champion message is sent when no message is saved');
  assert.deepEqual(nextUi6.champSavedFirst, { value: 'gg wp', seen: true }, 'a saved champion message fills the box');
  assert.deepEqual(nextUi6.champSaved, { value: 'gg wp', clicked: ['typed by hand', 'gg wp'] }, 'a saved champion message replaces typed text before the click');
  assert.equal(nextUi6.cosmeticPick.picks.length, 8);
  assert.ok(nextUi6.cosmeticPick.picks.every((n) => n === 0 || n === 2 || n === 3), 'random cosmetic only picks unlocked items');
  assert.equal(nextUi6.cosmeticPick.saved, String(nextUi6.cosmeticPick.picks[7]), 'the picked cosmetic is saved for the game');
  assert.equal(nextUi6.cosmeticPick.acc, nextUi6.cosmeticPick.picks[7], 'the live game accessory follows the pick');
  assert.match(nextUi6.cosmeticPick.label, /^cosmetic (oakley|hat|bow)$/);
  assert.deepEqual(nextUi6.cosmeticNone, { ret: -1, saved: '-1', label: 'cosmetic none' }, 'no unlocked cosmetic clears the look');
  assert.ok(nextUi6.cosmeticRow, 'the random cosmetic row exists');
  assert.equal(nextUi6.cosmeticRow.tab, 'play');
  assert.equal(nextUi6.cosmeticRow.adv, '1');
  assert.equal(nextUi6.cosmeticRow.checked, false, 'random cosmetic is off by default');
  assert.match(nextUi6.cosmeticRow.title, /cosmetic/);
  assert.deepEqual(nextUi6.cosmeticRowOn, { cfg: true, saved: true, checked: true }, 'the random cosmetic row toggles and saves');
  assert.equal(nextUi6.recArm.armed, true, 'the reconnect wait is armed');
  assert.equal(nextUi6.recArm.connects, 0, 'connect is not called at once');
  assert.deepEqual(nextUi6.recArm.forced, [], 'no server is forced before the wait ends');
  assert.ok(nextUi6.recArm.at > 500000);
  assert.equal(nextUi6.recOn.connects, 1, 'connect is called when the reconnect wait ends');
  assert.deepEqual(nextUi6.recOn.forced, ['1.2.3.4:443'], 'auto reconnect forces the best active server');
  assert.equal(nextUi6.recOn.server, '1.2.3.4:443', 'the forced server label is saved');
  assert.equal(nextUi6.recOn.tries, 1);
  assert.equal(nextUi6.recOn.logBest, true, 'the log names the auto best server');
  assert.equal(nextUi6.recOn.logConnect, true, 'the log names the reconnect');
  assert.equal(nextUi6.recOff.armed, true);
  assert.equal(nextUi6.recOff.connects, 1, 'reconnect runs with best on join off');
  assert.deepEqual(nextUi6.recOff.forced, [], 'best on join off leaves the server alone');
  assert.equal(nextUi6.recOff.server, '');

  // 10ah. Auto low graphics, sort by players, shot on goal, Enter to apply and reconnect cue (6.64.0).
  const nextUi7 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const restoreKey = (obj, key, val) => {
      if (val === undefined) delete obj[key];
      else obj[key] = val;
    };
    const savedEl = () => (document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '');
    const rows = () => [...document.querySelectorAll('.sob-row')];
    const rowByText = (text) => rows().find((r) => r.textContent.trim().toLowerCase() === text);
    const origUi = localStorage.getItem('sl.ui');

    // Auto low graphics.
    const prevLow = {
      auto: CFG.autoLowGraphics, low: CFG.lowGraphics, lag: CFG.lagGuard,
      fps: S.fps, lowMs: S.lowFpsMs, lowApplied: S.lowApplied,
      qual: localStorage.getItem('qual'), want: window.want_quality, high: window.high_quality,
      gla: window.gla, qsm: window.qsm, wdfg: window.wdfg,
      logLen: Array.isArray(S.log) ? S.log.length : 0,
    };
    const lowRow = rowByText('auto low graphics');
    window.want_quality = 1; window.high_quality = true; window.gla = 1; window.qsm = 1; window.wdfg = 3;
    localStorage.setItem('qual', '1');
    CFG.autoLowGraphics = true; CFG.lowGraphics = false; CFG.lagGuard = false;
    S.fps = 18; S.lowFpsMs = 3000; S.lowApplied = false;
    const lowFired = h.dbg.autoLowTick();
    out.autoLow = {
      fired: lowFired,
      row: lowRow ? { tab: lowRow.getAttribute('data-tab'), adv: lowRow.getAttribute('data-adv'), checked: lowRow.querySelector('input').checked, title: lowRow.title } : null,
      cfgLow: CFG.lowGraphics === true, applied: S.lowApplied === true,
      qual: localStorage.getItem('qual'), want: window.want_quality, high: window.high_quality,
      gla: window.gla, qsm: window.qsm, wdfg: window.wdfg,
      logged: Array.isArray(S.log) && S.log.some((e) => String(e && e.msg).indexOf('auto low graphics: 18 fps for 3.0 s') >= 0),
      again: h.dbg.autoLowTick(),
    };
    restoreKey(window, 'want_quality', prevLow.want);
    restoreKey(window, 'high_quality', prevLow.high);
    restoreKey(window, 'gla', prevLow.gla);
    restoreKey(window, 'qsm', prevLow.qsm);
    restoreKey(window, 'wdfg', prevLow.wdfg);
    if (prevLow.qual === null) localStorage.removeItem('qual'); else localStorage.setItem('qual', prevLow.qual);
    CFG.autoLowGraphics = prevLow.auto; CFG.lowGraphics = prevLow.low; CFG.lagGuard = prevLow.lag;
    S.fps = prevLow.fps; S.lowFpsMs = prevLow.lowMs; S.lowApplied = prevLow.lowApplied;
    if (Array.isArray(S.log)) S.log.length = prevLow.logLen;
    h.dbg.syncPanel();

    // Sort server list by players.
    const prevSort = { sos: window.sos, sort: CFG.serverSortPlayers, ui: localStorage.getItem('sl.ui') };
    window.sos = [
      { ip: '1.1.1.1', po: 443, ptm: 10, ac: 5, active: true },
      { ip: '2.2.2.2', po: 444, ptm: 80, ac: 200, active: true },
      { ip: '4.4.4.4', po: 446, ptm: 120, ac: 100, active: true },
    ];
    CFG.serverSortPlayers = false;
    h.dbg.syncPanel();
    h.dbg.refreshServerList(true);
    const boxLabels = () => [...document.querySelectorAll('.sob-srv-box .sob-srv')].map((b) => { const e = b.querySelector('b'); return e ? e.textContent : b.textContent; });
    const sortRow = rowByText('sort by players');
    const sortCheck = sortRow ? sortRow.querySelector('input') : null;
    const beforeSort = boxLabels();
    if (sortCheck) sortCheck.click();
    out.sort = {
      row: sortRow ? { tab: sortRow.getAttribute('data-tab'), adv: sortRow.getAttribute('data-adv'), title: sortRow.title, checked: sortCheck.checked } : null,
      before: beforeSort,
      after: boxLabels(),
      cfg: CFG.serverSortPlayers === true,
      saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').serverSortPlayers === true,
    };
    restoreKey(window, 'sos', prevSort.sos);
    CFG.serverSortPlayers = prevSort.sort;
    if (prevSort.ui === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prevSort.ui);
    h.dbg.syncPanel();
    h.dbg.refreshServerList(true);

    // Shot on goal.
    const prevShot = { goalRow: rowByText('shot on goal'), goal: CFG.autoShotGoal, stop: CFG.stopAtGoal, sound: CFG.sound, mc: window.mc, create: document.createElement, goalAlert: S.goalAlert };
    const shots = [];
    document.createElement = function (tag) {
      const el = prevShot.create.call(document, tag);
      if (String(tag).toLowerCase() === 'a') el.click = function () { shots.push(el.download); };
      return el;
    };
    window.mc = { toDataURL: () => 'data:image/png;base64,AAA' };
    CFG.autoShotGoal = true; CFG.stopAtGoal = false; CFG.sound = false;
    h.dbg.showGoalAlert();
    out.shot = {
      row: prevShot.goalRow ? { tab: prevShot.goalRow.getAttribute('data-tab'), adv: prevShot.goalRow.getAttribute('data-adv'), title: prevShot.goalRow.title } : null,
      shots: shots.slice(),
      saved: savedEl(),
    };
    h.dbg.hideGoalAlert();
    S.goalAlert = prevShot.goalAlert === true;
    document.createElement = prevShot.create;
    restoreKey(window, 'mc', prevShot.mc);
    CFG.autoShotGoal = prevShot.goal; CFG.stopAtGoal = prevShot.stop; CFG.sound = prevShot.sound;

    // Enter in the text boxes.
    const inputs = [...document.querySelectorAll('input')];
    const byTitle = (text) => inputs.find((el) => String(el.title).indexOf(text) >= 0);
    const serverInput = byTitle('Server address');
    const skinInput = byTitle('Skin number');
    const nameInput = document.querySelector('.sob-name-input');
    const goalInput = document.querySelector('.sob-sgoal-input');
    const press = (el, key) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: key || 'Enter', bubbles: true, cancelable: true })); };
    const forced = [];
    const prevEnter = {
      forceOnce: window.forceOnce, connect: window.connect, playBtn: window.play_btn,
      btnDisabled: document.getElementById('btn-play') ? document.getElementById('btn-play').disabled : null,
      forcedServer: S.forcedServer, serverVal: serverInput ? serverInput.value : '',
      setSkin: window.setSkin, rcv: window.slither ? window.slither.rcv : undefined,
      snakercv: localStorage.getItem('snakercv'), wantSkin: localStorage.getItem('want_custom_skin'),
      skinVal: skinInput ? skinInput.value : '',
      name: localStorage.getItem('sl.name'), nick: document.getElementById('nick') ? document.getElementById('nick').value : '',
      nameVal: nameInput ? nameInput.value : '',
      goalMode: CFG.goalMode, goalLen: CFG.goalLen, preset: CFG.preset,
      goalMax: S.goalMax, goalBase: S.goalBase, goalStartAt: S.goalStartAt, goalHit: S.goalHit, goalAlert: S.goalAlert,
      goalVal: goalInput ? goalInput.value : '', ui: localStorage.getItem('sl.ui'),
    };
    window.play_btn = { elem: document.getElementById('btn-play'), disabled: true };
    window.forceOnce = (ip, po) => forced.push(String(ip) + ':' + String(po));
    delete window.connect;
    const prevPlaying = window.playing;
    window.playing = false;
    serverInput.value = '1.2.3.4:443';
    press(serverInput);
    const enterServer = { forced: forced.slice(), server: S.forcedServer, saved: savedEl() };
    window.setSkin = function () {};
    skinInput.value = '12';
    press(skinInput);
    const enterSkin = { saved: localStorage.getItem('snakercv'), footer: savedEl() };
    nameInput.value = 'capy';
    press(nameInput);
    const enterName = {
      saved: localStorage.getItem('sl.name'),
      nick: document.getElementById('nick') ? document.getElementById('nick').value : '',
      footer: savedEl(),
    };
    CFG.goalMode = 'length';
    goalInput.value = '700';
    press(goalInput);
    const enterGoal = { goalLen: CFG.goalLen, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').goalLen };
    out.enter = { has: !!(serverInput && skinInput && nameInput && goalInput), server: enterServer, skin: enterSkin, name: enterName, goal: enterGoal };
    restoreKey(window, 'forceOnce', prevEnter.forceOnce);
    restoreKey(window, 'connect', prevEnter.connect);
    window.playing = prevPlaying;
    restoreKey(window, 'play_btn', prevEnter.playBtn);
    const playEl = document.getElementById('btn-play');
    if (playEl && prevEnter.btnDisabled !== null) playEl.disabled = prevEnter.btnDisabled;
    S.forcedServer = prevEnter.forcedServer;
    if (serverInput) serverInput.value = prevEnter.serverVal;
    restoreKey(window, 'setSkin', prevEnter.setSkin);
    if (window.slither && prevEnter.rcv !== undefined) window.slither.rcv = prevEnter.rcv;
    if (prevEnter.snakercv === null) localStorage.removeItem('snakercv'); else localStorage.setItem('snakercv', prevEnter.snakercv);
    if (prevEnter.wantSkin === null) localStorage.removeItem('want_custom_skin'); else localStorage.setItem('want_custom_skin', prevEnter.wantSkin);
    if (skinInput) skinInput.value = prevEnter.skinVal;
    if (prevEnter.name === null) localStorage.removeItem('sl.name'); else localStorage.setItem('sl.name', prevEnter.name);
    const nickEl = document.getElementById('nick');
    if (nickEl) nickEl.value = prevEnter.nick;
    if (nameInput) nameInput.value = prevEnter.nameVal;
    CFG.goalMode = prevEnter.goalMode; CFG.goalLen = prevEnter.goalLen; CFG.preset = prevEnter.preset;
    S.goalMax = prevEnter.goalMax; S.goalBase = prevEnter.goalBase; S.goalStartAt = prevEnter.goalStartAt;
    S.goalHit = prevEnter.goalHit; S.goalAlert = prevEnter.goalAlert;
    if (goalInput) goalInput.value = prevEnter.goalVal;
    if (prevEnter.ui === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prevEnter.ui);
    h.dbg.hideGoalAlert();

    // Reconnect cue.
    const prevCue = {
      sound: CFG.sound, enabled: CFG.enabled, autoReconnect: CFG.autoReconnect, halted: S.halted,
      playing: window.playing, everLive: S.everLive, wsClosed: S.wsClosed,
      reconnectDoneAt: S.reconnectDoneAt, reconnectBack: S.reconnectBack, reconnectAt: S.reconnectAt,
      reconnectTries: S.reconnectTries, reconnectWindowAt: S.reconnectWindowAt, reconnectGaveUp: S.reconnectGaveUp,
      logLen: Array.isArray(S.log) ? S.log.length : 0, cueAt: S.cueAt ? S.cueAt.reconnect : undefined,
    };
    const t = performance.now();
    CFG.sound = true; CFG.enabled = true; CFG.autoReconnect = true; S.halted = false;
    window.playing = true;
    S.everLive = true; S.wsClosed = true;
    S.reconnectDoneAt = t - 1000; S.reconnectBack = false;
    S.reconnectAt = 0; S.reconnectTries = 0; S.reconnectWindowAt = 0; S.reconnectGaveUp = false;
    h.dbg.reconnectTick(t);
    out.cue = {
      tones: h.dbg.cueTones('reconnect'),
      back: S.reconnectBack === true,
      cue: !!(S.cueAt && S.cueAt.reconnect),
      logged: Array.isArray(S.log) && S.log.some((e) => String(e && e.msg).indexOf('auto reconnect: back in game') >= 0),
    };
    CFG.sound = prevCue.sound; CFG.enabled = prevCue.enabled; CFG.autoReconnect = prevCue.autoReconnect; S.halted = prevCue.halted;
    restoreKey(window, 'playing', prevCue.playing);
    S.everLive = prevCue.everLive; S.wsClosed = prevCue.wsClosed;
    S.reconnectDoneAt = prevCue.reconnectDoneAt; S.reconnectBack = prevCue.reconnectBack;
    S.reconnectAt = prevCue.reconnectAt; S.reconnectTries = prevCue.reconnectTries;
    S.reconnectWindowAt = prevCue.reconnectWindowAt; S.reconnectGaveUp = prevCue.reconnectGaveUp;
    if (S.cueAt) {
      if (prevCue.cueAt === undefined) delete S.cueAt.reconnect;
      else S.cueAt.reconnect = prevCue.cueAt;
    }
    if (Array.isArray(S.log)) S.log.length = prevCue.logLen;

    if (origUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', origUi);
    h.dbg.syncPanel();
    h.dbg.paint();
    return out;
  })()`);
  assert.ok(nextUi7.autoLow, 'the auto low graphics result exists');
  assert.ok(nextUi7.autoLow.row, 'the auto low graphics row exists');
  assert.equal(nextUi7.autoLow.row.tab, 'play');
  assert.equal(nextUi7.autoLow.row.adv, '1');
  assert.equal(nextUi7.autoLow.row.checked, true, 'the auto low graphics row is checked after it fires');
  assert.equal(nextUi7.autoLow.fired, true, 'auto low graphics fires on a long low fps stretch');
  assert.equal(nextUi7.autoLow.cfgLow, true);
  assert.equal(nextUi7.autoLow.applied, true);
  assert.deepEqual({ qual: nextUi7.autoLow.qual, want: nextUi7.autoLow.want, high: nextUi7.autoLow.high, gla: nextUi7.autoLow.gla, qsm: nextUi7.autoLow.qsm, wdfg: nextUi7.autoLow.wdfg }, { qual: '0', want: 0, high: false, gla: 0, qsm: 1.7, wdfg: 0 }, 'auto low graphics sets the full low quality state');
  assert.equal(nextUi7.autoLow.logged, true, 'auto low graphics logs the fps stretch');
  assert.equal(nextUi7.autoLow.again, false, 'auto low graphics fires once');
  assert.ok(nextUi7.sort.row, 'the sort by players row exists');
  assert.equal(nextUi7.sort.row.tab, 'play');
  assert.equal(nextUi7.sort.row.adv, '1');
  assert.match(nextUi7.sort.row.title, /players/);
  assert.deepEqual(nextUi7.sort.before, ['1.1.1.1:443', '2.2.2.2:444', '4.4.4.4:446'], 'the server list starts on ping order');
  assert.deepEqual(nextUi7.sort.after, ['2.2.2.2:444', '4.4.4.4:446', '1.1.1.1:443'], 'sort by players reorders the server list');
  assert.equal(nextUi7.sort.cfg, true, 'the sort row saves');
  assert.equal(nextUi7.sort.saved, true);
  assert.ok(nextUi7.shot.row, 'the shot on goal row exists');
  assert.equal(nextUi7.shot.row.tab, 'play');
  assert.equal(nextUi7.shot.row.adv, '1');
  assert.match(nextUi7.shot.row.title, /goal/);
  assert.equal(nextUi7.shot.shots.length, 1, 'shot on goal saves one PNG');
  assert.match(nextUi7.shot.shots[0], /^slither-\d+\.png$/);
  assert.equal(nextUi7.shot.saved, 'screenshot');
  assert.equal(nextUi7.enter.has, true, 'the text boxes exist');
  assert.deepEqual(nextUi7.enter.server.forced, ['1.2.3.4:443'], 'Enter joins the typed server');
  assert.equal(nextUi7.enter.server.server, '1.2.3.4:443');
  assert.equal(nextUi7.enter.server.saved, 'server set');
  assert.deepEqual(nextUi7.enter.skin, { saved: '12', footer: 'skin 12' }, 'Enter sets the skin');
  assert.deepEqual(nextUi7.enter.name, { saved: 'capy', nick: 'capy', footer: 'name saved' }, 'Enter saves the name and fills the game box');
  assert.deepEqual(nextUi7.enter.goal, { goalLen: 700, saved: 700 }, 'Enter applies the session goal');
  assert.deepEqual(nextUi7.cue.tones, [[640, 0, 0.08], [860, 0.08, 0.14]], 'the reconnect cue has its own tones');
  assert.equal(nextUi7.cue.back, true, 'the reconnect completes');
  assert.equal(nextUi7.cue.cue, true, 'the reconnect cue plays');
  assert.equal(nextUi7.cue.logged, true, 'the reconnect log is written');

  // 10ai. Food cluster sync fix, panel scroll memory, tab title, HUD goal line, budget line and server details (6.65.0).
  const nextUi8 = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const restoreKey = (obj, key, val) => {
      if (val === undefined) delete obj[key];
      else obj[key] = val;
    };
    const body = document.querySelector('.sob-body');
    const rows = () => [...document.querySelectorAll('.sob-row')];
    const rowByText = (text) => rows().find((r) => r.textContent.trim().toLowerCase() === text);
    const origUi = localStorage.getItem('sl.ui');
    const origTitle = document.title;
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevSos = window.sos;
    const prevSrv = localStorage.getItem('sl.srv');
    const prevSess = localStorage.getItem('sl.sess');
    const prevPlaying = window.playing;
    const prevSize = S.size;
    const prevGoal = { mode: CFG.goalMode, len: CFG.goalLen, time: CFG.goalTimeMin, on: CFG.sessionGoal, max: S.goalMax, base: S.goalBase, start: S.goalStartAt, hit: S.goalHit, alert: S.goalAlert };
    const prevPlayed = S.playedMs;
    const prevHalted = S.halted;
    const prevState = S.state;
    const prevEnabled = CFG.enabled;

    // Food cluster box sync after import and reset defaults.
    const clusterRow = rowByText('food cluster');
    const clusterBox = clusterRow ? clusterRow.querySelector('input') : null;
    CFG.clusterFeed = false;
    h.dbg.syncPanel();
    const clusterOff = clusterBox ? clusterBox.checked : null;
    h.dbg.importCfg(JSON.stringify({ clusterFeed: true }));
    h.dbg.syncPanel();
    const clusterImport = clusterBox ? clusterBox.checked : null;
    CFG.clusterFeed = false;
    h.dbg.syncPanel();
    const resetBtn = [...document.querySelectorAll('.sob-btn')].find((b) => b.textContent === 'reset defaults');
    if (resetBtn) resetBtn.click();
    const clusterReset = clusterBox ? clusterBox.checked : null;
    out.cluster = { has: !!clusterRow, off: clusterOff, imported: clusterImport, reset: clusterReset, cfg: CFG.clusterFeed === true };

    // Restore config and UI before the next checks.
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    if (origUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', origUi);
    h.dbg.syncPanel();
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    const tabs = [...document.querySelectorAll('.sob-tab')];
    const tabBtn = (name) => tabs.find((b) => b.textContent === name);
    const playTab = tabBtn('play');
    const statsTab = tabBtn('stats');
    const tuneTab = tabBtn('tune');
    const configTab = tabBtn('config');
    body.scrollTop = 140;
    statsTab.click();
    body.scrollTop = 60;
    playTab.click();
    const playBack = body.scrollTop;
    statsTab.click();
    const statsBack = body.scrollTop;
    body.scrollTop = 75;
    statsTab.click();
    const sameTab = body.scrollTop;
    tuneTab.click();
    configTab.click();
    playTab.click();
    const playAgain = body.scrollTop;
    out.scroll = { playBack: playBack, statsBack: statsBack, sameTab: sameTab, playAgain: playAgain, tab: body.dataset.tab };

    // Tab title row and states.
    const titleRow = rowByText('tab title');
    const titleBox = titleRow ? titleRow.querySelector('input') : null;
    const titleInfo = titleRow ? { tab: titleRow.getAttribute('data-tab'), adv: titleRow.getAttribute('data-adv'), title: titleRow.title, checked: titleBox ? titleBox.checked : null } : null;
    CFG.tabTitle = true;
    window.playing = true;
    S.size = 1200;
    CFG.goalMode = 'length';
    CFG.goalLen = 5000;
    CFG.sessionGoal = true;
    S.goalMax = 1200;
    S.goalBase = 0;
    S.goalHit = true;
    h.dbg.paintTabTitle();
    const titleLen = document.title;
    S.goalMax = 5000;
    h.dbg.paintTabTitle();
    const titleDone = document.title;
    CFG.goalMode = 'time';
    CFG.goalTimeMin = 15;
    S.goalStartAt = Date.now() - 90000;
    h.dbg.paintTabTitle();
    const titleTime = document.title;
    CFG.sessionGoal = false;
    h.dbg.paintTabTitle();
    const titleNoGoal = document.title;
    window.playing = false;
    h.dbg.paintTabTitle();
    const titleMenu = document.title;
    S.halted = true;
    S.state = 'GOAL';
    h.dbg.paintTabTitle();
    const titleGoalDone = document.title;
    S.state = 'LOOPS';
    h.dbg.paintTabTitle();
    const titleStopped = document.title;
    CFG.enabled = false;
    h.dbg.paintTabTitle();
    const titleOff = document.title;
    CFG.tabTitle = false;
    h.dbg.paintTabTitle();
    const titleRestored = document.title;
    out.title = { row: titleInfo, len: titleLen, done: titleDone, time: titleTime, noGoal: titleNoGoal, menu: titleMenu, goalDone: titleGoalDone, stopped: titleStopped, off: titleOff, restored: titleRestored, base: origTitle };

    // HUD goal line.
    const hud = document.querySelector('.sob-hud');
    const goalLine = [...hud.querySelectorAll('.sob-hline')].find((l) => l.children[0] && l.children[0].textContent === 'goal');
    const goalVal = goalLine ? goalLine.children[1] : null;
    CFG.enabled = prevEnabled;
    S.halted = false;
    S.state = prevState;
    window.playing = true;
    S.size = 1200;
    S.goalMax = 1200;
    S.goalBase = 0;
    S.goalHit = true;
    CFG.goalMode = 'length';
    CFG.goalLen = 5000;
    CFG.sessionGoal = true;
    h.dbg.paint();
    const hudLen = goalVal ? goalVal.textContent : null;
    S.goalMax = 5000;
    h.dbg.paint();
    const hudDone = goalVal ? goalVal.textContent : null;
    const hudDoneCls = goalLine ? goalLine.className : null;
    CFG.goalMode = 'time';
    CFG.goalTimeMin = 15;
    S.goalStartAt = Date.now() - 90000;
    S.goalHit = true;
    h.dbg.paint();
    const hudTime = goalVal ? goalVal.textContent : null;
    CFG.sessionGoal = false;
    h.dbg.paint();
    const hudOff = goalVal ? goalVal.textContent : null;
    out.hud = { has: !!goalLine, len: hudLen, done: hudDone, doneCls: hudDoneCls, time: hudTime, off: hudOff };

    // Budget line.
    const budgetLine = document.querySelector('.sob-budget');
    const budgetVal = budgetLine ? budgetLine.children[0] : null;
    const d = new Date();
    const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    localStorage.setItem('sl.sess', JSON.stringify({ d: key, ms: 10 * 60000, cap: 60 * 60000 }));
    S.playedMs = 5 * 60000;
    h.dbg.paint();
    out.budget = { has: !!budgetLine, tab: budgetLine ? budgetLine.getAttribute('data-tab') : null, text: budgetVal ? budgetVal.textContent : null, left: budgetLine ? budgetLine.getAttribute('data-left') : null, cap: budgetLine ? budgetLine.getAttribute('data-cap') : null };
    localStorage.setItem('sl.sess', JSON.stringify({ d: key, ms: 0, cap: 0 }));
    h.dbg.paint();
    out.budget.empty = budgetVal ? budgetVal.textContent : null;

    // Server id and saved server live details.
    window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 12, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, sid: 0, active: true },
    ];
    localStorage.setItem('sl.srv', JSON.stringify(['1.2.3.4:443', '9.9.9.9:443']));
    h.dbg.refreshServerList(true);
    const srvBox = document.querySelector('.sob-srv-box');
    const srvRows = srvBox ? [...srvBox.querySelectorAll('.sob-srv')] : [];
    const savedBox = document.querySelector('.sob-srv-saved');
    const savedRows = savedBox ? [...savedBox.querySelectorAll('.sob-srv')] : [];
    out.server = {
      list: srvRows.map((b) => ({ title: b.title, text: b.children[1] ? b.children[1].textContent : '' })),
      saved: savedRows.map((b) => ({ title: b.title, text: b.children[1] ? b.children[1].textContent : '' })),
    };

    // Restore everything.
    restoreKey(window, 'sos', prevSos);
    if (prevSrv === null) localStorage.removeItem('sl.srv'); else localStorage.setItem('sl.srv', prevSrv);
    if (prevSess === null) localStorage.removeItem('sl.sess'); else localStorage.setItem('sl.sess', prevSess);
    window.playing = prevPlaying;
    S.size = prevSize;
    CFG.goalMode = prevGoal.mode;
    CFG.goalLen = prevGoal.len;
    CFG.goalTimeMin = prevGoal.time;
    CFG.sessionGoal = prevGoal.on;
    S.goalMax = prevGoal.max;
    S.goalBase = prevGoal.base;
    S.goalStartAt = prevGoal.start;
    S.goalHit = prevGoal.hit;
    S.goalAlert = prevGoal.alert;
    S.playedMs = prevPlayed;
    S.halted = prevHalted;
    S.state = prevState;
    CFG.enabled = prevEnabled;
    CFG.tabTitle = prevCfg.tabTitle;
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    h.dbg.syncPanel();
    h.dbg.paintTabTitle();
    if (document.title !== origTitle) document.title = origTitle;
    h.dbg.refreshServerList(true);
    h.dbg.paint();
    if (origUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', origUi);
    return out;
  })()`);
  assert.ok(nextUi8.cluster.has, 'the food cluster row exists');
  assert.equal(nextUi8.cluster.off, false, 'the food cluster box follows the config');
  assert.equal(nextUi8.cluster.imported, true, 'import syncs the food cluster box');
  assert.equal(nextUi8.cluster.reset, true, 'reset defaults syncs the food cluster box');
  assert.equal(nextUi8.cluster.cfg, true);
  assert.deepEqual(nextUi8.scroll, { playBack: 140, statsBack: 60, sameTab: 75, playAgain: 140, tab: 'play' }, 'each tab keeps its own scroll position');
  assert.ok(nextUi8.title.row, 'the tab title row exists');
  assert.equal(nextUi8.title.row.tab, 'play');
  assert.equal(nextUi8.title.row.adv, '1');
  assert.match(nextUi8.title.row.title, /tab title/);
  assert.equal(nextUi8.title.row.checked, false, 'tab title starts off');
  assert.equal(nextUi8.title.len, '1,200 / 5,000 \u00b7 slither replica');
  assert.equal(nextUi8.title.done, '5,000 / 5,000 done \u00b7 slither replica');
  assert.equal(nextUi8.title.time, '1:30 / 15:00 \u00b7 slither replica');
  assert.equal(nextUi8.title.noGoal, '1,200 \u00b7 slither replica');
  assert.equal(nextUi8.title.menu, 'menu \u00b7 slither replica');
  assert.equal(nextUi8.title.goalDone, 'goal done \u00b7 slither replica');
  assert.equal(nextUi8.title.stopped, 'stopped \u00b7 slither replica');
  assert.equal(nextUi8.title.off, 'off \u00b7 slither replica');
  assert.equal(nextUi8.title.restored, 'slither replica', 'turning tab title off restores the page title');
  assert.equal(nextUi8.hud.has, true, 'the HUD goal line exists');
  assert.equal(nextUi8.hud.len, '1,200 / 5,000');
  assert.equal(nextUi8.hud.done, '5,000 / 5,000 done');
  assert.match(nextUi8.hud.doneCls, /done/);
  assert.equal(nextUi8.hud.time, '1:30 / 15:00');
  assert.equal(nextUi8.hud.off, 'goal off');
  assert.equal(nextUi8.budget.has, true, 'the budget line exists');
  assert.equal(nextUi8.budget.tab, 'stats');
  assert.equal(nextUi8.budget.text, 'budget 45m left');
  assert.equal(nextUi8.budget.left, '2700000');
  assert.equal(nextUi8.budget.cap, '3600000');
  assert.equal(nextUi8.budget.empty, 'budget \u2014');
  assert.equal(nextUi8.server.list.length, 2);
  assert.match(nextUi8.server.list[0].title, /server #12/);
  assert.equal(nextUi8.server.list[0].text, '42ms \u00b7 120');
  assert.equal(nextUi8.server.list[1].text, '88ms \u00b7 64');
  assert.equal(nextUi8.server.saved.length, 2);
  assert.match(nextUi8.server.saved[0].title, /server #12/);
  assert.equal(nextUi8.server.saved[0].text, '42ms \u00b7 120');
  assert.equal(nextUi8.server.saved[1].text, 'saved');
  assert.equal(nextUi8.server.saved[1].title, 'Join saved server 9.9.9.9:443');

  // 10aj. Kills goal, close warning, HUD kills line, name chips and server id refresh (6.66.0).
  const nextUi9 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const rows = () => [...document.querySelectorAll('.sob-row')];
    const rowByText = (text) => rows().find((r) => r.textContent.trim().toLowerCase() === text);
    const origUi = localStorage.getItem('sl.ui');
    const origTitle = document.title;
    const origName = localStorage.getItem('sl.name');
    const origNames = localStorage.getItem('sl.names');
    const origGoalHist = localStorage.getItem('sl.goalhist');
    const origSos = window.sos;
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevPlaying = window.playing;
    const prevGoal = { mode: CFG.goalMode, kills: CFG.goalKills, len: CFG.goalLen, time: CFG.goalTimeMin, on: CFG.sessionGoal, hit: S.goalHit, alert: S.goalAlert, killBase: S.goalKillBase, killSession: S.killSession, sessionStart: S.sessionStart, halted: S.halted, state: S.state, enabled: CFG.enabled, runOpen: S.runOpen, tabTitle: CFG.tabTitle, closeWarn: CFG.closeWarn };
    const nick = document.getElementById('nick');
    const prevNick = nick ? nick.value : null;
    localStorage.removeItem('sl.names');

    // Kills goal mode in the panel card.
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    const goalBox = document.querySelector('.sob-sgoal');
    const modeBtns = goalBox ? [...goalBox.querySelectorAll('.sob-sgoal-mode')] : [];
    const killsBtn = modeBtns.find((b) => b.textContent === 'kills');
    if (killsBtn) killsBtn.click();
    const goalInput = goalBox ? goalBox.querySelector('.sob-sgoal-input') : null;
    const goalUnit = goalBox ? goalBox.querySelector('.sob-sgoal-unit') : null;
    const goalVal = goalBox ? goalBox.querySelector('.sob-sgoal-val') : null;
    const goalHist = goalBox ? goalBox.querySelector('.sob-sgoal-hist') : null;
    out.goal = {
      modes: modeBtns.map((b) => b.textContent),
      mode: CFG.goalMode,
      min: goalInput ? goalInput.min : null,
      max: goalInput ? goalInput.max : null,
      step: goalInput ? goalInput.step : null,
      value: goalInput ? goalInput.value : null,
      unit: goalUnit ? goalUnit.textContent : null,
    };
    if (goalInput) {
      goalInput.value = '2';
      goalInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    out.goal.saved = CFG.goalKills;
    out.goal.savedUi = JSON.parse(localStorage.getItem('sl.ui') || '{}').goalKills;
    window.playing = true;
    S.killSession = 1;
    S.goalKillBase = 0;
    S.goalHit = true;
    S.goalAlert = false;
    CFG.sessionGoal = true;
    CFG.tabTitle = true;
    h.dbg.paint();
    out.goal.one = goalVal ? goalVal.textContent : null;
    out.goal.oneMode = goalBox ? goalBox.getAttribute('data-mode') : null;
    out.goal.oneTarget = goalBox ? goalBox.getAttribute('data-target') : null;
    out.goal.oneCurrent = goalBox ? goalBox.getAttribute('data-current') : null;
    out.goal.oneProgress = goalBox ? goalBox.getAttribute('data-progress') : null;
    const hud = document.querySelector('.sob-hud');
    const goalLine = [...hud.querySelectorAll('.sob-hline')].find((l) => l.children[0] && l.children[0].textContent === 'goal');
    const goalHudVal = goalLine ? goalLine.children[1] : null;
    out.goal.hudOne = goalHudVal ? goalHudVal.textContent : null;
    out.goal.titleOne = document.title;
    S.killSession = 2;
    S.goalHit = false;
    h.dbg.paint();
    out.goal.two = goalVal ? goalVal.textContent : null;
    out.goal.hudTwo = goalHudVal ? goalHudVal.textContent : null;
    out.goal.hudDoneCls = goalLine ? goalLine.className : null;
    out.goal.titleTwo = document.title;
    const toast = document.querySelector('.sob-goal-alert');
    out.goal.toastMode = toast ? toast.dataset.mode : null;
    out.goal.toastTarget = toast ? toast.dataset.target : null;
    out.goal.hist = goalHist ? goalHist.textContent : null;

    // HUD kills line.
    const killsLine = [...hud.querySelectorAll('.sob-hline')].find((l) => l.children[0] && l.children[0].textContent === 'kills');
    const killsVal = killsLine ? killsLine.children[1] : null;
    S.killSession = 0;
    S.sessionStart = 0;
    h.dbg.paint();
    out.kills = { has: !!killsLine, zero: killsVal ? killsVal.textContent : null };
    S.killSession = 3;
    S.sessionStart = Date.now() - 120000;
    h.dbg.paint();
    out.kills.rate = killsVal ? killsVal.textContent : null;
    S.sessionStart = 0;
    h.dbg.paint();
    out.kills.count = killsVal ? killsVal.textContent : null;

    // Close warning row and beforeunload guard.
    const closeRow = rowByText('close warning');
    const closeBox = closeRow ? closeRow.querySelector('input') : null;
    out.close = {
      has: !!closeRow,
      tab: closeRow ? closeRow.getAttribute('data-tab') : null,
      adv: closeRow ? closeRow.getAttribute('data-adv') : null,
      title: closeRow ? closeRow.title : null,
      checked: closeBox ? closeBox.checked : null,
    };
    const fireClose = () => {
      const ev = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    CFG.closeWarn = true;
    CFG.enabled = true;
    S.halted = false;
    S.runOpen = true;
    window.playing = true;
    out.close.live = fireClose();
    CFG.closeWarn = false;
    out.close.off = fireClose();
    CFG.closeWarn = true;
    S.halted = true;
    out.close.halted = fireClose();
    S.halted = false;
    window.playing = false;
    out.close.menu = fireClose();
    window.playing = true;
    S.runOpen = false;
    out.close.idle = fireClose();

    // Name chips.
    h.dbg.writeName('ana');
    h.dbg.writeName('bob');
    h.dbg.syncPanel();
    const nameRow = document.querySelector('.sob-name-row');
    const nameHist = nameRow ? nameRow.querySelector('.sob-name-hist') : null;
    const chips = () => (nameHist ? [...nameHist.querySelectorAll('.sob-name-chip')] : []);
    out.names = { first: chips().map((b) => b.textContent) };
    const anaChip = chips().find((b) => b.textContent === 'ana');
    if (anaChip) anaChip.click();
    out.names.saved = localStorage.getItem('sl.name');
    out.names.nick = nick ? nick.value : null;
    out.names.after = chips().map((b) => b.textContent);
    const savedEl = document.querySelector('.sob-saved');
    out.names.savedText = savedEl ? savedEl.textContent : null;
    h.dbg.clearName();
    out.names.kept = JSON.parse(localStorage.getItem('sl.names') || '[]');

    // Server id refresh fix.
    window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 12, active: true }];
    h.dbg.refreshServerList(true);
    const srvBox = document.querySelector('.sob-srv-box');
    const srvTitle = () => {
      const b = srvBox ? [...srvBox.querySelectorAll('.sob-srv')][0] : null;
      return b ? b.title : '';
    };
    out.srv = { first: srvTitle() };
    window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, sid: 34, active: true }];
    await new Promise((r) => setTimeout(r, 2100));
    h.dbg.refreshServerList(false);
    out.srv.second = srvTitle();

    // Restore everything.
    if (origSos === undefined) delete window.sos; else window.sos = origSos;
    if (origName === null) localStorage.removeItem('sl.name'); else localStorage.setItem('sl.name', origName);
    if (origNames === null) localStorage.removeItem('sl.names'); else localStorage.setItem('sl.names', origNames);
    if (origGoalHist === null) localStorage.removeItem('sl.goalhist'); else localStorage.setItem('sl.goalhist', origGoalHist);
    if (nick && prevNick !== null) nick.value = prevNick;
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    CFG.goalMode = prevGoal.mode;
    CFG.goalKills = prevGoal.kills;
    CFG.goalLen = prevGoal.len;
    CFG.goalTimeMin = prevGoal.time;
    CFG.sessionGoal = prevGoal.on;
    CFG.tabTitle = prevGoal.tabTitle;
    CFG.closeWarn = prevGoal.closeWarn;
    CFG.enabled = prevGoal.enabled;
    S.goalHit = prevGoal.hit;
    S.goalAlert = prevGoal.alert;
    S.goalKillBase = prevGoal.killBase;
    S.killSession = prevGoal.killSession;
    S.sessionStart = prevGoal.sessionStart;
    S.halted = prevGoal.halted;
    S.state = prevGoal.state;
    S.runOpen = prevGoal.runOpen;
    window.playing = prevPlaying;
    h.dbg.syncPanel();
    h.dbg.paintTabTitle();
    if (document.title !== origTitle) document.title = origTitle;
    h.dbg.refreshServerList(true);
    h.dbg.paint();
    if (origUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', origUi);
    return out;
  })()`);
  assert.deepEqual(nextUi9.goal.modes, ['length', 'time', 'kills'], 'the goal card has a kills mode');
  assert.equal(nextUi9.goal.mode, 'kills');
  assert.equal(nextUi9.goal.min, '1');
  assert.equal(nextUi9.goal.max, '50');
  assert.equal(nextUi9.goal.step, '1');
  assert.equal(nextUi9.goal.value, '3');
  assert.equal(nextUi9.goal.unit, 'kills');
  assert.equal(nextUi9.goal.saved, 2, 'the input saves the kills goal');
  assert.equal(nextUi9.goal.savedUi, 2);
  assert.equal(nextUi9.goal.one, '1 / 2');
  assert.equal(nextUi9.goal.oneMode, 'kills');
  assert.equal(nextUi9.goal.oneTarget, '2');
  assert.equal(nextUi9.goal.oneCurrent, '1');
  assert.equal(nextUi9.goal.oneProgress, '50');
  assert.equal(nextUi9.goal.hudOne, '1 / 2');
  assert.equal(nextUi9.goal.titleOne, '1 / 2 \u00b7 slither replica');
  assert.equal(nextUi9.goal.two, '2 / 2');
  assert.equal(nextUi9.goal.hudTwo, '2 / 2 done');
  assert.match(nextUi9.goal.hudDoneCls, /done/);
  assert.equal(nextUi9.goal.titleTwo, '2 / 2 done \u00b7 slither replica');
  assert.equal(nextUi9.goal.toastMode, 'kills');
  assert.equal(nextUi9.goal.toastTarget, '2');
  assert.match(nextUi9.goal.hist, /done \d+ \u00b7 last kills 2 \u00b7 /);
  assert.equal(nextUi9.kills.has, true, 'the HUD kills line exists');
  assert.equal(nextUi9.kills.zero, '0');
  assert.equal(nextUi9.kills.rate, '3 \u00b7 1.5/min');
  assert.equal(nextUi9.kills.count, '3');
  assert.equal(nextUi9.close.has, true, 'the close warning row exists');
  assert.equal(nextUi9.close.tab, 'play');
  assert.equal(nextUi9.close.adv, '1');
  assert.match(nextUi9.close.title, /closing or reloading/);
  assert.equal(nextUi9.close.checked, false, 'close warning starts off');
  assert.equal(nextUi9.close.live, true, 'a live run asks before leaving');
  assert.equal(nextUi9.close.off, false, 'close warning off never asks');
  assert.equal(nextUi9.close.halted, false, 'a halted bot never asks');
  assert.equal(nextUi9.close.menu, false, 'the menu never asks');
  assert.equal(nextUi9.close.idle, false, 'no open run never asks');
  assert.deepEqual(nextUi9.names.first, ['bob', 'ana'], 'newest name first');
  assert.equal(nextUi9.names.saved, 'ana', 'a chip saves the name');
  assert.equal(nextUi9.names.nick, 'ana', 'a chip fills the game name box');
  assert.deepEqual(nextUi9.names.after, ['ana', 'bob'], 'the picked name moves to the front');
  assert.equal(nextUi9.names.savedText, 'name ana');
  assert.deepEqual(nextUi9.names.kept, ['ana', 'bob'], 'clearing the name keeps the history');
  assert.match(nextUi9.srv.first, /server #12/);
  assert.match(nextUi9.srv.second, /server #34/, 'a new server id refreshes the row title');

  // 10ak. Join wait, wake wait, radar range and daily budget sliders, config download, minimap death mark, skin picker zoom fix and name line fix (6.67.0).
  const nextUi10 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const sliderBy = (label) => [...document.querySelectorAll('.sob-slider')].find((s) => s.children[0] && s.children[0].children[0] && s.children[0].children[0].textContent === label);
    const sliderInfo = (s) => {
      const inp = s ? s.querySelector('input') : null;
      const val = s ? s.querySelector('.val') : null;
      return {
        has: !!s,
        tab: s ? s.getAttribute('data-tab') : null,
        adv: s ? s.getAttribute('data-adv') : null,
        min: inp ? inp.min : null,
        max: inp ? inp.max : null,
        step: inp ? inp.step : null,
        value: inp ? inp.value : null,
        label: val ? val.textContent : null,
        title: s ? s.title : null,
      };
    };
    const setSlider = (s, v) => {
      const inp = s ? s.querySelector('input') : null;
      if (!inp) return;
      inp.value = String(v);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const origUi = localStorage.getItem('sl.ui');
    const origSess = localStorage.getItem('sl.sess');
    const origName = localStorage.getItem('sl.name');
    const origNames = localStorage.getItem('sl.names');
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevPlaying = window.playing;
    const prevZoom = CFG.zoom;
    const prevZoomApplied = S.zoomApplied;
    const prevGsc = window.gsc;
    const prevDesired = window.desired_gsc;
    const prevSkin = window.choosing_skin;
    const prevSlither = window.slither;
    const prevDeath = S.deathSpot;
    const prevX = S.x;
    const prevY = S.y;
    const prevCursor = S.cursor;
    const prevHeading = S.heading;
    const prevWallDist = S.wallDist;
    const prevArena = { cx: S.arenaCx, cy: S.arenaCy, r: S.arenaR };
    const prevRadarFoods = S.radarFoods;
    const prevHeads = S.heads;
    const nick = document.getElementById('nick');
    const prevNick = nick ? nick.value : null;
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    localStorage.removeItem('sl.sess');
    h.dbg.syncPanel();

    // Sliders in the panel.
    const join = sliderBy('join wait');
    const wake = sliderBy('wake wait');
    const radar = sliderBy('radar range');
    const budget = sliderBy('daily budget');
    out.join = sliderInfo(join);
    out.wake = sliderInfo(wake);
    out.radar = sliderInfo(radar);
    out.budget = sliderInfo(budget);
    setSlider(join, 6);
    out.join.cfg = { max: CFG.joinMaxMs, min: CFG.joinMinMs, label: join.querySelector('.val').textContent, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').joinMaxMs };
    setSlider(wake, 1.2);
    out.wake.cfg = { max: CFG.human.respawnMax, min: CFG.human.respawnMin, label: wake.querySelector('.val').textContent };
    setSlider(radar, 1400);
    out.radar.cfg = { radius: CFG.senseRadius, label: radar.querySelector('.val').textContent };
    setSlider(budget, 60);
    out.budget.cfg = { min: h.dbg.dailyBudgetMin(), label: budget.querySelector('.val').textContent, cap: JSON.parse(localStorage.getItem('sl.sess') || '{}').cap, left: S.budgetLeft };
    setSlider(budget, 0);
    out.budget.auto = { min: h.dbg.dailyBudgetMin(), label: budget.querySelector('.val').textContent, cap: JSON.parse(localStorage.getItem('sl.sess') || '{}').cap };

    // Import and sync.
    h.dbg.importCfg(JSON.stringify({ mode: 'advanced', joinMaxMs: 5000, joinMinMs: 1850, senseRadius: 1200 }));
    h.dbg.setDailyBudget(45);
    h.dbg.syncPanel();
    out.sync = {
      join: join.querySelector('input').value,
      joinLabel: join.querySelector('.val').textContent,
      radar: radar.querySelector('input').value,
      radarLabel: radar.querySelector('.val').textContent,
      budget: budget.querySelector('input').value,
      budgetLabel: budget.querySelector('.val').textContent,
    };

    // Config download.
    CFG.zoom = 1.25;
    const got = {};
    const origCreate = URL.createObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (b) { got.blob = b; return 'blob:stub'; };
    HTMLAnchorElement.prototype.click = function () { got.name = this.download; };
    const cfgSec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    const dl = cfgSec && [...cfgSec.querySelectorAll('button')].find((b) => b.textContent === 'download');
    if (dl) dl.click();
    URL.createObjectURL = origCreate;
    HTMLAnchorElement.prototype.click = origClick;
    out.dl = {
      has: !!dl,
      inSec: !!dl && dl.parentNode === cfgSec,
      name: got.name || '',
      type: got.blob ? got.blob.type : null,
      saved: document.querySelector('.sob-saved').textContent,
      cfgTab: [...body.children].filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config').length,
      goalKills: CFG.goalKills,
    };
    try {
      const parsed = JSON.parse(got.blob ? await got.blob.text() : '{}');
      out.dl.zoom = parsed.zoom;
      out.dl.parsedKills = parsed.goalKills;
    } catch (e) { out.dl.zoom = null; }

    // Minimap death mark and radar span.
    const minimap = document.querySelector('.sob-minimap');
    const radarCv = document.querySelector('.sob-radar');
    S.x = 1000;
    S.y = 1000;
    S.cursor = 0;
    S.heading = 0;
    S.arenaCx = 0;
    S.arenaCy = 0;
    S.arenaR = 21600;
    S.wallDist = Infinity;
    S.radarFoods = [];
    S.heads = [];
    const countStrokes = (cv) => {
      const ctx = cv.getContext('2d');
      if (!ctx.__counted) {
        const orig = ctx.stroke.bind(ctx);
        ctx.__n = 0;
        ctx.stroke = function () { ctx.__n += 1; return orig(); };
        ctx.__counted = true;
      }
      return ctx.__n;
    };
    S.deathSpot = null;
    h.dbg.paint();
    const mmBase = countStrokes(minimap);
    S.deathSpot = { x: 1050, y: 1000 };
    h.dbg.paint();
    const mmNear = countStrokes(minimap) - mmBase;
    S.deathSpot = { x: 9000, y: 9000 };
    h.dbg.paint();
    const mmFar = countStrokes(minimap) - mmBase - mmNear;
    h.dbg.paint();
    const mmOne = countStrokes(minimap) - mmBase - mmNear - mmFar;
    out.minimap = { near: mmNear, far: mmFar, one: mmOne };
    S.deathSpot = { x: 2500, y: 1000 };
    const rBase = countStrokes(radarCv);
    CFG.senseRadius = 1000;
    h.dbg.paint();
    const rNear = countStrokes(radarCv) - rBase;
    CFG.senseRadius = 1800;
    h.dbg.paint();
    const rWide = countStrokes(radarCv) - rBase - rNear;
    out.radarSpan = { near: rNear, wide: rWide };

    // Zoom leaves the skin picker preview alone.
    window.slither = { sct: 100 };
    CFG.zoom = 0.8;
    S.zoomApplied = false;
    window.choosing_skin = true;
    window.gsc = 1.3;
    window.desired_gsc = 1.3;
    h.dbg.applyZoom();
    out.zoom = { picker: window.gsc, desired: window.desired_gsc, applied: S.zoomApplied };
    window.choosing_skin = false;
    h.dbg.applyZoom();
    const zbase = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
    out.zoom.after = window.gsc;
    out.zoom.expect = 0.8 * zbase;
    out.zoom.appliedAfter = S.zoomApplied;
    window.choosing_skin = true;
    CFG.zoom = 1;
    window.gsc = 1.3;
    h.dbg.applyZoom();
    out.zoom.backPicker = window.gsc;
    window.choosing_skin = false;
    h.dbg.applyZoom();
    out.zoom.back = window.gsc;
    out.zoom.base = zbase;
    out.zoom.backApplied = S.zoomApplied;

    // Name line updates right away.
    const nameRow = document.querySelector('.sob-name-row');
    const nameInput = nameRow ? nameRow.querySelector('.sob-name-input') : null;
    const nameSet = nameRow && [...nameRow.querySelectorAll('button')].find((b) => b.textContent === 'set');
    const nameClear = nameRow && [...nameRow.querySelectorAll('button')].find((b) => b.textContent === 'clear');
    const nameNow = document.querySelector('.sob-name-now');
    if (nameInput) nameInput.value = 'ana';
    if (nameSet) nameSet.click();
    out.name = { set: nameNow ? nameNow.textContent : null, saved: localStorage.getItem('sl.name'), nick: nick ? nick.value : null };
    if (nameClear) nameClear.click();
    out.name.clear = nameNow ? nameNow.textContent : null;
    out.name.nickAfter = nick ? nick.value : null;

    // Restore everything.
    if (origSess === null) localStorage.removeItem('sl.sess'); else localStorage.setItem('sl.sess', origSess);
    if (origName === null) localStorage.removeItem('sl.name'); else localStorage.setItem('sl.name', origName);
    if (origNames === null) localStorage.removeItem('sl.names'); else localStorage.setItem('sl.names', origNames);
    if (nick && prevNick !== null) nick.value = prevNick;
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    CFG.zoom = prevZoom;
    S.zoomApplied = prevZoomApplied;
    if (prevGsc === undefined) { try { delete window.gsc; } catch (e) {} } else window.gsc = prevGsc;
    if (prevDesired === undefined) { try { delete window.desired_gsc; } catch (e) {} } else window.desired_gsc = prevDesired;
    if (prevSkin === undefined) { try { delete window.choosing_skin; } catch (e) {} } else window.choosing_skin = prevSkin;
    if (prevSlither === undefined) { try { delete window.slither; } catch (e) {} } else window.slither = prevSlither;
    S.deathSpot = prevDeath;
    S.x = prevX;
    S.y = prevY;
    S.cursor = prevCursor;
    S.heading = prevHeading;
    S.wallDist = prevWallDist;
    S.arenaCx = prevArena.cx;
    S.arenaCy = prevArena.cy;
    S.arenaR = prevArena.r;
    S.radarFoods = prevRadarFoods;
    S.heads = prevHeads;
    window.playing = prevPlaying;
    h.dbg.syncPanel();
    h.dbg.paint();
    if (origUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', origUi);
    return out;
  })()`);
  assert.equal(nextUi10.join.has, true, 'the join wait slider exists');
  assert.equal(nextUi10.join.tab, 'play');
  assert.equal(nextUi10.join.adv, '1');
  assert.equal(nextUi10.join.min, '1.5');
  assert.equal(nextUi10.join.max, '10');
  assert.equal(nextUi10.join.step, '0.1');
  assert.equal(nextUi10.join.value, '3.8');
  assert.equal(nextUi10.join.label, '3.8 s');
  assert.match(nextUi10.join.title, /auto join/);
  assert.equal(nextUi10.join.cfg.max, 6000, 'the join wait slider sets the max wait');
  assert.equal(nextUi10.join.cfg.min, 2220, 'the min wait is about a third of the max');
  assert.equal(nextUi10.join.cfg.label, '6.0 s');
  assert.equal(nextUi10.join.cfg.saved, 6000);
  assert.equal(nextUi10.wake.has, true, 'the wake wait slider exists');
  assert.equal(nextUi10.wake.tab, 'tune');
  assert.equal(nextUi10.wake.adv, '1');
  assert.equal(nextUi10.wake.min, '0.4');
  assert.equal(nextUi10.wake.max, '1.8');
  assert.equal(nextUi10.wake.step, '0.1');
  assert.equal(nextUi10.wake.value, '1.8');
  assert.equal(nextUi10.wake.label, '1.8 s');
  assert.match(nextUi10.wake.title, /spawn/);
  assert.equal(nextUi10.wake.cfg.max, 1200);
  assert.equal(nextUi10.wake.cfg.min, 264);
  assert.equal(nextUi10.wake.cfg.label, '1.2 s');
  assert.equal(nextUi10.radar.has, true, 'the radar range slider exists');
  assert.equal(nextUi10.radar.tab, 'tune');
  assert.equal(nextUi10.radar.adv, '1');
  assert.equal(nextUi10.radar.min, '400');
  assert.equal(nextUi10.radar.max, '1800');
  assert.equal(nextUi10.radar.step, '100');
  assert.equal(nextUi10.radar.value, '1000');
  assert.equal(nextUi10.radar.label, '1000 px');
  assert.match(nextUi10.radar.title, /Radar span/);
  assert.equal(nextUi10.radar.cfg.radius, 1400);
  assert.equal(nextUi10.radar.cfg.label, '1400 px');
  assert.equal(nextUi10.budget.has, true, 'the daily budget slider exists');
  assert.equal(nextUi10.budget.tab, 'tune');
  assert.equal(nextUi10.budget.adv, '1');
  assert.equal(nextUi10.budget.min, '0');
  assert.equal(nextUi10.budget.max, '240');
  assert.equal(nextUi10.budget.step, '1');
  assert.equal(nextUi10.budget.value, '0');
  assert.equal(nextUi10.budget.label, 'auto');
  assert.match(nextUi10.budget.title, /Play time limit for today/);
  assert.equal(nextUi10.budget.cfg.min, 60, 'the daily budget slider sets today\'s cap');
  assert.equal(nextUi10.budget.cfg.label, '60m');
  assert.equal(nextUi10.budget.cfg.cap, 3600000);
  assert.ok(nextUi10.budget.cfg.left > 0 && nextUi10.budget.cfg.left <= 3600000, 'the budget left updates right away');
  assert.equal(nextUi10.budget.auto.min, 0, 'zero goes back to auto');
  assert.equal(nextUi10.budget.auto.label, 'auto');
  assert.equal(nextUi10.budget.auto.cap, 0);
  assert.equal(nextUi10.sync.join, '5');
  assert.equal(nextUi10.sync.joinLabel, '5.0 s');
  assert.equal(nextUi10.sync.radar, '1200');
  assert.equal(nextUi10.sync.radarLabel, '1200 px');
  assert.equal(nextUi10.sync.budget, '45');
  assert.equal(nextUi10.sync.budgetLabel, '45m');
  assert.equal(nextUi10.dl.has, true, 'the config download button exists');
  assert.equal(nextUi10.dl.inSec, true, 'the download button sits in the config card');
  assert.equal(nextUi10.dl.name, 'slither-config.json');
  assert.equal(nextUi10.dl.type, 'application/json');
  assert.equal(nextUi10.dl.saved, 'config saved');
  assert.equal(nextUi10.dl.cfgTab, 10, 'the download button adds no body child');
  assert.equal(nextUi10.dl.zoom, 1.25, 'the file carries the current zoom');
  assert.equal(nextUi10.dl.parsedKills, nextUi10.dl.goalKills);
  assert.ok(nextUi10.minimap.near > 0, 'the minimap draws the nearby death mark');
  assert.equal(nextUi10.minimap.far, nextUi10.minimap.one, 'a far death spot draws nothing on the minimap');
  assert.equal(nextUi10.radarSpan.wide - nextUi10.radarSpan.near, 1, 'the radar span follows the radar range slider');
  assert.equal(nextUi10.zoom.picker, 1.3, 'the skin picker preview zoom is not overwritten');
  assert.equal(nextUi10.zoom.desired, 1.3);
  assert.equal(nextUi10.zoom.applied, false);
  assert.ok(Math.abs(nextUi10.zoom.after - nextUi10.zoom.expect) < 1e-4, 'the zoom applies again after the picker closes');
  assert.equal(nextUi10.zoom.appliedAfter, true);
  assert.equal(nextUi10.zoom.backPicker, 1.3, 'the picker keeps its zoom on the way back to 1.00x');
  assert.ok(Math.abs(nextUi10.zoom.back - nextUi10.zoom.base) < 1e-9, 'the game zoom snaps back after the picker closes');
  assert.equal(nextUi10.zoom.backApplied, false);
  assert.equal(nextUi10.name.set, 'name ana', 'the name line updates right away');
  assert.equal(nextUi10.name.saved, 'ana');
  assert.equal(nextUi10.name.nick, 'ana');
  assert.equal(nextUi10.name.clear, 'name \u2014', 'the name line clears right away');
  assert.equal(nextUi10.name.nickAfter, '');

  // 10al. Settings search, backup and restore, trackpad wheel zoom, Escape close and reset defaults run switch (6.68.0).
  const nextUi11 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const panel = document.querySelector('.sob-panel');
    const keys = ['sl.ui', 'sl.sess', 'sl.runs', 'sl.life', 'sl.daily', 'sl.goalhist', 'sl.name', 'sl.names', 'sl.srv', 'sl.pace', 'sl.champ', 'sl.panel'];
    const orig = {};
    keys.forEach((k) => { orig[k] = localStorage.getItem(k); });
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevPlaying = window.playing;
    const prevZoom = CFG.zoom;
    const prevZoomApplied = S.zoomApplied;
    const prevGsc = window.gsc;
    const prevDesired = window.desired_gsc;
    const prevRuns = S.runsLog;
    const prevLife = JSON.parse(JSON.stringify(S.life));
    const prevDaily = JSON.parse(JSON.stringify(S.daily));
    const prevChamp = JSON.parse(JSON.stringify(S.champ));
    const prevPace = S.pace;
    const prevBudget = S.budgetLeft;
    const prevDisplay = panel.style.display;
    const prevLeft = panel.style.left;
    const prevTop = panel.style.top;
    const prevRight = panel.style.right;
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    const tabs = document.querySelector('.sob-tabs');
    const searchRow = document.querySelector('.sob-search-row');
    const searchInput = document.querySelector('.sob-search');
    const searchCount = document.querySelector('.sob-search-n');
    const searchClear = document.querySelector('.sob-search-x');
    const sliderBy = (label) => [...document.querySelectorAll('.sob-slider')].find((s) => s.children[0] && s.children[0].children[0] && s.children[0].children[0].textContent === label);
    const rowBy = (label) => [...document.querySelectorAll('.sob-row')].find((r) => r.textContent.trim() === label);
    const zoomSlider = sliderBy('zoom');
    const radarSlider = sliderBy('radar range');
    const boostRow = rowBy('boost');
    const wheelRow = rowBy('wheel zoom');
    const tuneSec = [...document.querySelectorAll('.sob-sec')].find((s) => s.textContent.startsWith('tuning'));
    const vis = (el) => (el ? getComputedStyle(el).display : null);
    const type = (v) => {
      searchInput.value = v;
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    };
    out.prev = { zoom: prevZoom, enabled: prevCfg.enabled };
    out.search = {
      hasRow: !!searchRow,
      nextToTabs: !!searchRow && !!tabs && searchRow.previousElementSibling === tabs,
      tab: searchRow ? searchRow.getAttribute('data-tab') : 'x',
      adv: searchRow ? searchRow.getAttribute('data-adv') : 'x',
      placeholder: searchInput ? searchInput.placeholder : '',
      aria: searchInput ? searchInput.getAttribute('aria-label') : '',
      clearAria: searchClear ? searchClear.getAttribute('aria-label') : '',
    };
    type('zoom');
    out.search.zoom = {
      flag: panel.dataset.search || '',
      count: searchCount.textContent,
      zoomTab: zoomSlider.getAttribute('data-tab'),
      zoomVis: vis(zoomSlider),
      boostTab: boostRow.getAttribute('data-tab'),
      boostVis: vis(boostRow),
    };
    type('wheel zoom');
    out.search.wheel = {
      wheelTab: wheelRow.getAttribute('data-tab'),
      wheelVis: vis(wheelRow),
      secTab: tuneSec.getAttribute('data-tab'),
      secVis: vis(tuneSec),
      boostVis: vis(boostRow),
    };
    type('zzzz no such setting');
    out.search.none = { count: searchCount.textContent, zoomVis: vis(zoomSlider), boostVis: vis(boostRow) };
    searchClear.click();
    out.search.cleared = {
      flag: panel.dataset.search || '',
      count: searchCount.textContent,
      value: searchInput.value,
      focused: document.activeElement === searchInput,
      zoomTab: zoomSlider.getAttribute('data-tab'),
      boostTab: boostRow.getAttribute('data-tab'),
      secTab: tuneSec.getAttribute('data-tab'),
      zoomVis: vis(zoomSlider),
      boostVis: vis(boostRow),
    };
    type('radar range');
    out.search.radar = { count: searchCount.textContent, radarTab: radarSlider.getAttribute('data-tab'), radarVis: vis(radarSlider), boostVis: vis(boostRow) };
    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    out.search.escBox = { flag: panel.dataset.search || '', value: searchInput.value, saved: document.querySelector('.sob-saved').textContent, radarTab: radarSlider.getAttribute('data-tab') };
    type('zoom');
    const statsTab = tabs && [...tabs.querySelectorAll('button')].find((b) => b.textContent === 'stats');
    if (statsTab) statsTab.click();
    out.search.tabSwitch = { flag: panel.dataset.search || '', tab: body.dataset.tab, zoomTab: zoomSlider.getAttribute('data-tab') };
    const playTab = tabs && [...tabs.querySelectorAll('button')].find((b) => b.textContent === 'play');
    if (playTab) playTab.click();
    searchInput.blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    out.search.slash = document.activeElement === searchInput;
    searchInput.blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    out.search.ctrlK = document.activeElement === searchInput;
    searchInput.blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    out.search.escPanel = panel.style.display;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F7', bubbles: true, cancelable: true }));
    out.search.f7 = panel.style.display;
    if (modeBtn) modeBtn.click();
    out.search.simple = { mode: CFG.mode, rowVis: vis(searchRow) };
    if (modeBtn) modeBtn.click();
    out.search.advAgain = { mode: CFG.mode, rowVis: vis(searchRow) };

    // Backup and restore.
    const d = new Date();
    const dayKey = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    const known = {
      runs: JSON.stringify([{ len: 777, peak: 777, ms: 30000, cause: 'enemy', at: 123 }]),
      name: 'bo',
      names: JSON.stringify(['bo']),
      life: JSON.stringify({ runs: 4, best: 777, ms: 90000, kills: 3, causes: { wall: 1, enemy: 3, menu: 0 } }),
      daily: JSON.stringify({ days: { '2026-12-23': { runs: 2, best: 777, ms: 30000 } } }),
      champ: JSON.stringify({ wins: 2, best: 6000 }),
      pace: JSON.stringify({ len: 777, ms: 30000, pts: [[0, 100], [2000, 400]] }),
      goalhist: JSON.stringify({ count: 3, lastAt: 123, lastMode: 'kills', lastTarget: 4 }),
      srv: JSON.stringify(['5.6.7.8:443']),
      sess: JSON.stringify({ d: dayKey, ms: 60000, cap: 3600000 }),
      panel: JSON.stringify({ left: 40, top: 40 }),
    };
    localStorage.setItem('sl.runs', known.runs);
    localStorage.setItem('sl.name', known.name);
    localStorage.setItem('sl.names', known.names);
    localStorage.setItem('sl.life', known.life);
    localStorage.setItem('sl.daily', known.daily);
    localStorage.setItem('sl.champ', known.champ);
    localStorage.setItem('sl.pace', known.pace);
    localStorage.setItem('sl.goalhist', known.goalhist);
    localStorage.setItem('sl.srv', known.srv);
    localStorage.setItem('sl.sess', known.sess);
    localStorage.setItem('sl.panel', known.panel);
    const cfgSec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    const cfgRow = cfgSec ? cfgSec.querySelector('.sob-cfg-row') : null;
    const backupBtn = cfgRow ? [...cfgRow.querySelectorAll('button')].find((b) => b.textContent === 'backup') : null;
    const restoreBtn = cfgRow ? [...cfgRow.querySelectorAll('button')].find((b) => b.textContent === 'restore') : null;
    const cfgIo = document.querySelector('.sob-io');
    const importBtn = cfgSec ? [...cfgSec.querySelectorAll('button')].find((b) => b.textContent === 'import') : null;
    const got = {};
    const origCreate = URL.createObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (b) { got.blob = b; return 'blob:stub'; };
    HTMLAnchorElement.prototype.click = function () { got.name = this.download; };
    if (backupBtn) backupBtn.click();
    URL.createObjectURL = origCreate;
    HTMLAnchorElement.prototype.click = origClick;
    let parsed = null;
    try { parsed = JSON.parse(got.blob ? await got.blob.text() : '{}'); } catch (e) {}
    out.backup = {
      hasRow: !!cfgRow,
      inSec: !!cfgRow && cfgRow.parentNode === cfgSec,
      hasBackup: !!backupBtn,
      hasRestore: !!restoreBtn,
      backupTitle: backupBtn ? backupBtn.title : '',
      restoreTitle: restoreBtn ? restoreBtn.title : '',
      name: got.name || '',
      type: got.blob ? got.blob.type : null,
      saved: document.querySelector('.sob-saved').textContent,
      cfgTab: [...body.children].filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config').length,
      app: parsed ? parsed.app : null,
      version: parsed ? parsed.version : null,
      keys: parsed && parsed.data ? Object.keys(parsed.data).sort() : [],
      boxApp: (() => { try { return JSON.parse(cfgIo.value).app; } catch (e) { return null; } })(),
    };
    const backupText = cfgIo.value;
    CFG.zoom = 1.3;
    CFG.enabled = false;
    h.save();
    localStorage.setItem('sl.runs', '[]');
    localStorage.setItem('sl.name', 'zz');
    localStorage.setItem('sl.names', '[]');
    S.runsLog = [];
    S.life = { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } };
    S.daily = { days: {} };
    S.champ = { wins: 0, best: 0 };
    S.pace = null;
    h.dbg.syncPanel();
    h.dbg.paint();
    cfgIo.value = backupText;
    if (restoreBtn) restoreBtn.click();
    out.restore = {
      armedText: restoreBtn ? restoreBtn.textContent : '',
      armedClass: restoreBtn ? restoreBtn.className : '',
      armedSaved: document.querySelector('.sob-saved').textContent,
      zoomArmed: CFG.zoom,
      runsArmed: localStorage.getItem('sl.runs'),
    };
    if (restoreBtn) restoreBtn.click();
    const nameRow = document.querySelector('.sob-name-row');
    const nameInput = nameRow ? nameRow.querySelector('.sob-name-input') : null;
    out.restore.done = {
      saved: document.querySelector('.sob-saved').textContent,
      text: restoreBtn ? restoreBtn.textContent : '',
      cls: restoreBtn ? restoreBtn.className : '',
      zoom: CFG.zoom,
      enabled: CFG.enabled,
      savedEnabled: JSON.parse(localStorage.getItem('sl.ui') || '{}').enabled,
      runs: S.runsLog.length,
      runLen: S.runsLog[0] ? S.runsLog[0].len : 0,
      lifeRuns: S.life.runs,
      dayRuns: S.daily.days && S.daily.days['2026-12-23'] ? S.daily.days['2026-12-23'].runs : 0,
      champWins: S.champ.wins,
      paceLen: S.pace ? S.pace.len : 0,
      name: localStorage.getItem('sl.name'),
      names: localStorage.getItem('sl.names'),
      goalhist: localStorage.getItem('sl.goalhist'),
      srv: localStorage.getItem('sl.srv'),
      nameBox: nameInput ? nameInput.value : null,
      panelLeft: panel.style.left,
      budgetLeft: S.budgetLeft,
    };
    cfgIo.value = backupText;
    if (importBtn) importBtn.click();
    out.restore.useRestore = { saved: document.querySelector('.sob-saved').textContent, zoom: CFG.zoom };
    cfgIo.value = '{"app":"slither-wraith","data":{"sl.ui":"not json"}}';
    if (restoreBtn) restoreBtn.click();
    if (restoreBtn) restoreBtn.click();
    out.restore.bad = { saved: document.querySelector('.sob-saved').textContent, zoom: CFG.zoom };
    if (restoreBtn) restoreBtn.click();
    cfgIo.dispatchEvent(new Event('input', { bubbles: true }));
    out.restore.disarm = { text: restoreBtn ? restoreBtn.textContent : '', cls: restoreBtn ? restoreBtn.className : '' };

    // Trackpad wheel step.
    CFG.zoom = 1;
    CFG.wheelZoom = true;
    S.zoomApplied = false;
    S.wheelAcc = 0;
    const wheel = (dy) => document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
    for (let i = 0; i < 7; i += 1) wheel(-8);
    const small7 = { zoom: CFG.zoom, acc: S.wheelAcc };
    wheel(-8);
    const small8 = { zoom: CFG.zoom, acc: S.wheelAcc };
    wheel(100);
    const notchOut = CFG.zoom;
    wheel(-100);
    const notchIn = CFG.zoom;
    out.wheel = { small7, small8, notchOut, notchIn };

    // Reset defaults keeps the run switch.
    CFG.enabled = false;
    CFG.zoom = 1.3;
    h.save();
    const resetBtn = [...document.querySelectorAll('.sob-btn')].find((b) => b.textContent === 'reset defaults');
    if (resetBtn) resetBtn.click();
    out.reset = {
      has: !!resetBtn,
      enabled: CFG.enabled,
      savedEnabled: JSON.parse(localStorage.getItem('sl.ui') || '{}').enabled,
      zoom: CFG.zoom,
    };

    // Restore everything.
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    CFG.zoom = prevZoom;
    S.zoomApplied = prevZoomApplied;
    S.wheelAcc = 0;
    if (prevGsc === undefined) { try { delete window.gsc; } catch (e) {} } else window.gsc = prevGsc;
    if (prevDesired === undefined) { try { delete window.desired_gsc; } catch (e) {} } else window.desired_gsc = prevDesired;
    S.runsLog = prevRuns;
    S.life = prevLife;
    S.daily = prevDaily;
    S.champ = prevChamp;
    S.pace = prevPace;
    S.budgetLeft = prevBudget;
    window.playing = prevPlaying;
    panel.style.left = prevLeft;
    panel.style.top = prevTop;
    panel.style.right = prevRight;
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    keys.forEach((k) => {
      if (orig[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, orig[k]);
    });
    h.dbg.clearSearch();
    h.dbg.syncPanel();
    h.dbg.applyTheme();
    h.dbg.applyVisibility();
    h.dbg.applyName();
    if (nameInput) nameInput.value = orig['sl.name'] || '';
    h.dbg.paint();
    if (prevDisplay === 'none') panel.style.display = 'none'; else panel.style.display = prevDisplay;
    return out;
  })()`);
  assert.equal(nextUi11.search.hasRow, true, 'the search row exists');
  assert.equal(nextUi11.search.nextToTabs, true, 'the search row sits right under the tabs');
  assert.equal(nextUi11.search.tab, null, 'the search row stays on every tab');
  assert.equal(nextUi11.search.adv, null, 'the search row is not an advanced node');
  assert.equal(nextUi11.search.placeholder, 'find a setting');
  assert.equal(nextUi11.search.aria, 'Find a setting');
  assert.equal(nextUi11.search.clearAria, 'Clear the search');
  assert.equal(nextUi11.search.zoom.flag, '1');
  assert.match(nextUi11.search.zoom.count, /^\d+ hits?$/);
  assert.equal(nextUi11.search.zoom.zoomTab, 'play', 'a hit from the tune tab shows on the play tab');
  assert.notEqual(nextUi11.search.zoom.zoomVis, 'none', 'the zoom slider shows while searching');
  assert.equal(nextUi11.search.zoom.boostTab, '__none');
  assert.equal(nextUi11.search.zoom.boostVis, 'none', 'a row that does not match is hidden');
  assert.equal(nextUi11.search.wheel.wheelTab, 'play');
  assert.notEqual(nextUi11.search.wheel.wheelVis, 'none');
  assert.equal(nextUi11.search.wheel.secTab, 'play', 'the section header of a hit shows too');
  assert.notEqual(nextUi11.search.wheel.secVis, 'none');
  assert.equal(nextUi11.search.wheel.boostVis, 'none');
  assert.equal(nextUi11.search.none.count, 'no hits');
  assert.equal(nextUi11.search.none.zoomVis, 'none');
  assert.equal(nextUi11.search.cleared.flag, '');
  assert.equal(nextUi11.search.cleared.count, '');
  assert.equal(nextUi11.search.cleared.value, '');
  assert.equal(nextUi11.search.cleared.focused, true, 'the clear button puts the cursor back in the box');
  assert.equal(nextUi11.search.cleared.zoomTab, 'tune');
  assert.equal(nextUi11.search.cleared.boostTab, 'play');
  assert.equal(nextUi11.search.cleared.secTab, 'tune');
  assert.equal(nextUi11.search.cleared.zoomVis, 'none', 'the zoom slider goes back to the tune tab');
  assert.notEqual(nextUi11.search.cleared.boostVis, 'none', 'the boost row is back on the play tab');
  assert.equal(nextUi11.search.radar.count, '1 hit');
  assert.equal(nextUi11.search.radar.radarTab, 'play');
  assert.notEqual(nextUi11.search.radar.radarVis, 'none');
  assert.equal(nextUi11.search.radar.boostVis, 'none');
  assert.equal(nextUi11.search.escBox.flag, '');
  assert.equal(nextUi11.search.escBox.value, '');
  assert.equal(nextUi11.search.escBox.saved, 'search cleared');
  assert.equal(nextUi11.search.escBox.radarTab, 'tune');
  assert.equal(nextUi11.search.tabSwitch.flag, '');
  assert.equal(nextUi11.search.tabSwitch.tab, 'stats');
  assert.equal(nextUi11.search.tabSwitch.zoomTab, 'tune');
  assert.equal(nextUi11.search.slash, true, 'slash focuses the search box');
  assert.equal(nextUi11.search.ctrlK, true, 'Ctrl+K focuses the search box');
  assert.equal(nextUi11.search.escPanel, 'none', 'Escape closes the panel');
  assert.equal(nextUi11.search.f7, 'block', 'F7 opens it again');
  assert.equal(nextUi11.search.simple.mode, 'simple');
  assert.equal(nextUi11.search.simple.rowVis, 'none', 'simple mode hides the search row');
  assert.equal(nextUi11.search.advAgain.mode, 'advanced');
  assert.notEqual(nextUi11.search.advAgain.rowVis, 'none');
  assert.equal(nextUi11.backup.hasRow, true, 'the backup row sits in the config card');
  assert.equal(nextUi11.backup.inSec, true);
  assert.equal(nextUi11.backup.hasBackup, true);
  assert.equal(nextUi11.backup.hasRestore, true);
  assert.match(nextUi11.backup.backupTitle, /slither-backup\.json/);
  assert.match(nextUi11.backup.restoreTitle, /backup JSON/);
  assert.equal(nextUi11.backup.name, 'slither-backup.json');
  assert.equal(nextUi11.backup.type, 'application/json');
  assert.equal(nextUi11.backup.saved, 'backup saved');
  assert.equal(nextUi11.backup.cfgTab, 10, 'the backup row adds no body child');
  assert.equal(nextUi11.backup.app, 'slither-wraith');
  assert.equal(nextUi11.backup.version, PKG_VERSION);
  assert.deepEqual(nextUi11.backup.keys, ['sl.champ', 'sl.daily', 'sl.goalhist', 'sl.life', 'sl.name', 'sl.names', 'sl.pace', 'sl.panel', 'sl.runs', 'sl.sess', 'sl.srv', 'sl.ui']);
  assert.equal(nextUi11.backup.boxApp, 'slither-wraith');
  assert.equal(nextUi11.restore.armedText, 'press again');
  assert.equal(nextUi11.restore.armedClass, 'sob-mini on');
  assert.equal(nextUi11.restore.armedSaved, 'press again to restore');
  assert.equal(nextUi11.restore.zoomArmed, 1.3, 'the first click changes nothing');
  assert.equal(nextUi11.restore.runsArmed, '[]');
  assert.equal(nextUi11.restore.done.saved, 'restored');
  assert.equal(nextUi11.restore.done.text, 'restore');
  assert.equal(nextUi11.restore.done.cls, 'sob-mini');
  assert.equal(nextUi11.restore.done.zoom, nextUi11.prev.zoom, 'the restored settings come back');
  assert.equal(nextUi11.restore.done.enabled, false, 'a restore never flips the run switch');
  assert.equal(nextUi11.restore.done.savedEnabled, false, 'the kept run switch is saved');
  assert.equal(nextUi11.restore.done.runs, 1);
  assert.equal(nextUi11.restore.done.runLen, 777);
  assert.equal(nextUi11.restore.done.lifeRuns, 4);
  assert.equal(nextUi11.restore.done.dayRuns, 2);
  assert.equal(nextUi11.restore.done.champWins, 2);
  assert.equal(nextUi11.restore.done.paceLen, 777);
  assert.equal(nextUi11.restore.done.name, 'bo');
  assert.equal(nextUi11.restore.done.names, '["bo"]');
  assert.equal(nextUi11.restore.done.goalhist, '{"count":3,"lastAt":123,"lastMode":"kills","lastTarget":4}');
  assert.equal(nextUi11.restore.done.srv, '["5.6.7.8:443"]');
  assert.equal(nextUi11.restore.done.nameBox, 'bo', 'the name box follows the restored name');
  assert.equal(nextUi11.restore.done.panelLeft, '40px', 'the saved panel position comes back');
  assert.ok(nextUi11.restore.done.budgetLeft > 3400000 && nextUi11.restore.done.budgetLeft <= 3540000, 'the budget left follows the restored session');
  assert.equal(nextUi11.restore.useRestore.saved, 'use restore', 'a backup pasted into the box is not imported as a config');
  assert.equal(nextUi11.restore.useRestore.zoom, nextUi11.prev.zoom);
  assert.equal(nextUi11.restore.bad.saved, 'bad backup');
  assert.equal(nextUi11.restore.bad.zoom, nextUi11.prev.zoom);
  assert.equal(nextUi11.restore.disarm.text, 'restore');
  assert.equal(nextUi11.restore.disarm.cls, 'sob-mini');
  assert.equal(nextUi11.wheel.small7.zoom, 1, 'seven small trackpad events do not step yet');
  assert.equal(nextUi11.wheel.small7.acc, -56);
  assert.equal(nextUi11.wheel.small8.zoom, 1.05, 'the eighth small event zooms once');
  assert.equal(nextUi11.wheel.small8.acc, 0);
  assert.equal(nextUi11.wheel.notchOut, 1, 'a mouse wheel notch zooms out at once');
  assert.equal(nextUi11.wheel.notchIn, 1.05, 'a mouse wheel notch zooms in at once');
  assert.equal(nextUi11.reset.has, true, 'the reset defaults button exists');
  assert.equal(nextUi11.reset.enabled, false, 'a stopped bot stays stopped after reset defaults');
  assert.equal(nextUi11.reset.savedEnabled, false, 'the kept run switch is saved');
  assert.equal(nextUi11.reset.zoom, 1, 'the other settings go back to defaults');

  assert.equal(exceptions.length, 0, `page threw: ${exceptions.join(' | ')}`);

  // 1. Dark default.
  const boot = await evaluate(`(() => {
    const q = (s) => document.querySelector(s);
    const roots = ['.sob-panel', '.sob-hud', '.sob-stats'];
    const tag = q('.sob-state-tag');
    const close = q('.sob-x');
    const chip = q('.sob-chip');
    return {
      roots: roots.map((s) => q(s) && q(s).dataset.theme),
      toggle: q('.sob-theme') && q('.sob-theme').textContent,
      panels: document.querySelectorAll('.sob-panel').length,
      hud: !!q('.sob-hud'),
      stats: !!q('.sob-stats'),
      state: tag ? { text: tag.textContent, cls: tag.className } : null,
      close: close ? { tag: close.tagName, label: close.getAttribute('aria-label') } : null,
      chip: chip ? { tag: chip.tagName, label: chip.getAttribute('aria-label') } : null,
    };
  })()`);
  assert.equal(boot.panels, 1, 'one panel mounts');
  assert.ok(boot.hud && boot.stats, 'HUD and stats strip mount');
  assert.deepEqual(boot.roots, ['carbon', 'carbon', 'carbon'], 'fresh install starts carbon');
  assert.equal(boot.toggle, 'carbon');
  assert.deepEqual(boot.state, { text: 'live', cls: 'sob-state-tag ok' }, 'the header names the live state');
  assert.deepEqual(boot.close, { tag: 'BUTTON', label: 'Close the panel' }, 'the close control is a labelled button');
  assert.deepEqual(boot.chip, { tag: 'BUTTON', label: 'Open the panel' }, 'the chip is a labelled button');
  let pulse = null;
  for (let i = 0; i < 25; i += 1) {
    pulse = await evaluate(`(() => { const dot = document.querySelector('.sob-head .sob-dot'); return dot ? { cls: dot.className, anim: getComputedStyle(dot, '::after').animationName } : null; })()`);
    if (pulse && pulse.cls.includes('on') && /sob-ping/.test(pulse.anim)) break;
    await sleep(100);
  }
  assert.match(pulse && pulse.anim, /sob-ping/, 'the running dot pulses');

  // 2. Update pill and short changelog note.
  await sleep(150);
  const upd = await evaluate(`(() => {
    const a = document.getElementById('sob-upd');
    const n = document.getElementById('sob-upd-note');
    return { text: a.textContent, cls: a.className, state: a.dataset.state, note: n.textContent, noteCls: n.className,
      pill: getComputedStyle(a).borderRadius, title: a.title };
  })()`);
  assert.equal(upd.text, 'update v9.9.9');
  assert.equal(upd.cls, 'sob-upd-pill new');
  assert.equal(upd.state, 'new');
  assert.equal(upd.note, 'Radar shows enemies and food around the head');
  assert.equal(upd.noteCls, 'sob-note on');
  assert.equal(upd.pill, '999px');

  // 2b. 6.27: score rate line in the session card from the last run.
  const rate = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const el = document.querySelector('.sob-rate');
    const val = () => document.querySelector('.sob-rate-val').textContent;
    h.S.runs = 0; h.S.lastRun = 0; h.S.lastRunMs = 0; h.dbg.paint();
    const before = { text: val(), kmin: el.getAttribute('data-kmin'), khh: el.getAttribute('data-khh'), cls: el.className };
    h.S.runs = 1; h.S.lastRun = 12000; h.S.lastRunMs = 120000; h.dbg.paint();
    const normal = { text: val(), kmin: el.getAttribute('data-kmin'), khh: el.getAttribute('data-khh'), cls: el.className };
    h.S.lastRun = 50000; h.S.lastRunMs = 60000; h.dbg.paint();
    const fast = { text: val(), kmin: el.getAttribute('data-kmin'), khh: el.getAttribute('data-khh'), cls: el.className };
    h.S.runs = 0; h.S.lastRun = 0; h.S.lastRunMs = 0; h.dbg.paint();
    return { before, normal, fast, empty: val(), display: getComputedStyle(el).display };
  })()`);
  assert.equal(rate.before.text, 'rate \u2014', 'no run yet reads empty');
  assert.equal(rate.before.kmin, '');
  assert.equal(rate.normal.text, '6.0 K/min \u00b7 180.0 K/hh');
  assert.equal(rate.normal.kmin, '6');
  assert.equal(rate.normal.khh, '180');
  assert.equal(rate.normal.cls, 'sob-rate');
  assert.equal(rate.fast.text, '1500.0 K/hh', '50K/min shows K/hh only');
  assert.equal(rate.fast.cls, 'sob-rate fast');
  assert.equal(rate.empty, 'rate \u2014');
  assert.equal(rate.display, 'none', 'the rate line is hidden in simple mode');

  // 2c. 6.28: survival line in the session card from the saved runs.
  const surv = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const el = document.querySelector('.sob-survive');
    const val = () => document.querySelector('.sob-survive-val').textContent;
    const prev = h.S.runsLog;
    h.S.runsLog = []; h.dbg.paint();
    const empty = { text: val(), best: el.getAttribute('data-best-ms'), avg: el.getAttribute('data-avg-len'), runs: el.getAttribute('data-runs') };
    h.S.runsLog = [
      { len: 1200, ms: 60000, cause: 'enemy' },
      { len: 900, ms: 252000, cause: 'wall' },
      { len: 600, ms: 30000, cause: 'enemy' },
    ];
    h.dbg.paint();
    const full = { text: val(), best: el.getAttribute('data-best-ms'), avg: el.getAttribute('data-avg-len'), runs: el.getAttribute('data-runs') };
    h.S.runsLog = prev; h.dbg.paint();
    return { empty, full, display: getComputedStyle(el).display, adv: el.getAttribute('data-adv') };
  })()`);
  assert.equal(surv.empty.text, 'best time \u2014 \u00b7 avg length \u2014', 'no saved runs reads empty');
  assert.equal(surv.empty.best, '');
  assert.equal(surv.full.text, 'best time 4m 12s \u00b7 avg length 900');
  assert.equal(surv.full.best, '252000');
  assert.equal(surv.full.avg, '900');
  assert.equal(surv.full.runs, '3');
  assert.equal(surv.adv, '1', 'the survival line is advanced only');
  assert.equal(surv.display, 'none', 'the survival line is hidden in simple mode');

  // 2d. 6.29: kill pace line from the session kills and elapsed time.
  const kpmUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const el = document.querySelector('.sob-kpm');
    const val = () => document.querySelector('.sob-kpm-val').textContent;
    const prevKills = h.S.killSession; const prevStart = h.S.sessionStart;
    h.S.killSession = 0; h.S.sessionStart = 0; h.dbg.paint();
    const empty = { text: val(), kpm: el.getAttribute('data-kpm'), kills: el.getAttribute('data-kills') };
    h.S.killSession = 3; h.S.sessionStart = Date.now() - 60000; h.dbg.paint();
    const full = { text: val(), kpm: el.getAttribute('data-kpm'), khh: el.getAttribute('data-khh'), kills: el.getAttribute('data-kills') };
    h.S.killSession = prevKills; h.S.sessionStart = prevStart; h.dbg.paint();
    return { empty, full, display: getComputedStyle(el).display, adv: el.getAttribute('data-adv') };
  })()`);
  assert.equal(kpmUi.empty.text, 'kills \u2014', 'no kills reads empty');
  assert.equal(kpmUi.empty.kpm, '');
  assert.equal(kpmUi.empty.kills, '');
  assert.equal(kpmUi.full.text, '3.0 kills/min \u00b7 90.0 kills/hh');
  assert.equal(kpmUi.full.kpm, '3.0');
  assert.equal(kpmUi.full.khh, '90.0');
  assert.equal(kpmUi.full.kills, '3');
  assert.equal(kpmUi.adv, '1', 'the kill pace line is advanced only');
  assert.equal(kpmUi.display, 'none', 'the kill pace line is hidden in simple mode');

  // 3. Radar canvas paints real pixels (ring, self arrow, enemy dots, food).
  await sleep(400);
  const radar = await evaluate(`(() => {
    const c = document.querySelector('.sob-radar');
    if (!c) return null;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let lit = 0, amber = 0, red = 0, green = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 20) continue;
      lit += 1;
      if (d[i] > 190 && d[i + 1] > 120 && d[i + 1] < 200 && d[i + 2] < 110) amber += 1;
      if (d[i] > 190 && d[i + 1] < 120 && d[i + 2] < 110) red += 1;
      if (d[i + 1] > 150 && d[i] < 150) green += 1;
    }
    return { w: c.width, h: c.height, lit, amber, red, green, display: getComputedStyle(c).display };
  })()`);
  assert.ok(radar && radar.w > 100 && radar.h > 60, 'radar canvas has a real size');
  assert.ok(radar.lit > 150, `radar drew ${radar && radar.lit} pixels`);
  assert.ok(radar.amber > 0, 'an amber enemy dot is drawn');
  assert.ok(radar.red > 0, 'a red close enemy dot is drawn');
  assert.ok(radar.green > 30, 'the accent green ring/arrow is drawn');
  assert.equal(radar.display, 'block');

  // 3b. Wall warning pill: shows near the arena edge in red, hides away from it.
  await evaluate(`(() => { window.slither.xx = 18000; window.slither.yy = 9000; })()`);
  let nearWall = null;
  for (let i = 0; i < 40; i += 1) {
    await sleep(100);
    nearWall = await evaluate(`(() => {
      const w = [...document.querySelectorAll('.sob-diag span')].find((s) => /^wall /.test(s.textContent));
      return w ? { text: w.textContent, cls: w.className, display: getComputedStyle(w).display } : null;
    })()`);
    if (nearWall && nearWall.display !== 'none') break;
  }
  assert.ok(nearWall, 'the wall pill exists in the diagnostics row');
  assert.notEqual(nearWall.display, 'none', 'the wall pill shows near the edge');
  assert.equal(nearWall.text, 'wall 1.5k');
  assert.equal(nearWall.cls, 'bad');
  const wallPixels = await evaluate(`(() => {
    const c = document.querySelector('.sob-radar');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let red = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 40 && d[i] > 190 && d[i + 1] < 120 && d[i + 2] < 110) red += 1;
    }
    return red;
  })()`);
  assert.ok(wallPixels > 20, `the wall arc draws red pixels (${wallPixels})`);
  await evaluate(`(() => { window.slither.xx = 4000; window.slither.yy = 4000; })()`);
  let farWall = null;
  for (let i = 0; i < 40; i += 1) {
    await sleep(100);
    farWall = await evaluate(`(() => {
      const w = [...document.querySelectorAll('.sob-diag span')].find((s) => /^wall /.test(s.textContent));
      return w ? getComputedStyle(w).display : null;
    })()`);
    if (farWall === 'none') break;
  }
  assert.equal(farWall, 'none', 'the wall pill hides away from the edge');

  // 3c. Edge guard: inside the last 6% of the radius the plan turns the head
  // straight inward (window.xm goes negative), the pill shows, and the Edge
  // guard row turns it off and on again with the choice saved.
  await evaluate(`(() => { window.slither.xx = 20500; window.slither.yy = 0; })()`);
  await sleep(1200);
  const edgeOn = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'edge guard');
    const raw = localStorage.getItem('sl.ui');
    return {
      pill: p ? { display: getComputedStyle(p).display, cls: p.className } : null,
      xm: window.xm,
      saved: raw ? JSON.parse(raw) : null,
    };
  })()`);
  assert.ok(edgeOn.pill, 'the edge guard pill exists in the diagnostics row');
  assert.notEqual(edgeOn.pill.display, 'none', 'the edge guard pill shows in the edge band');
  assert.equal(edgeOn.pill.cls, 'bad');
  assert.ok(edgeOn.xm < -100, `the cursor turned inward toward the centre (xm ${edgeOn.xm})`);
  const clickEdge = `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /Edge guard/i.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickEdge);
  await sleep(450);
  const edgeOff = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'edge guard');
    return { display: getComputedStyle(p).display, saved: JSON.parse(localStorage.getItem('sl.ui')).edgeGuard };
  })()`);
  assert.equal(edgeOff.display, 'none', 'the pill hides when Edge guard is off');
  assert.equal(edgeOff.saved, false, 'Edge guard off is saved');
  await evaluate(clickEdge);
  await sleep(450);
  const edgeBack = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'edge guard');
    return { display: getComputedStyle(p).display, saved: JSON.parse(localStorage.getItem('sl.ui')).edgeGuard };
  })()`);
  assert.notEqual(edgeBack.display, 'none', 'Edge guard on brings the pill back');
  assert.equal(edgeBack.saved, true, 'Edge guard on is saved');

  // 3d. Lag guard row exists, toggles and saves; its pill follows the lag state
  // and stays hidden at full frame rate.
  const lagIdle = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => /^lag guard/.test(s.textContent));
    if (!p) return { exists: false };
    h.dbg.paint();
    const live = { exists: true, display: getComputedStyle(p).display, lagging: !!S.lagging, guard: !!CFG.lagGuard };
    const prevFps = S.fps;
    const prevLagging = S.lagging;
    S.fps = 60;
    S.lagging = false;
    h.dbg.paint();
    const calm = getComputedStyle(p).display;
    S.fps = prevFps;
    S.lagging = prevLagging;
    h.dbg.paint();
    return Object.assign(live, { calm });
  })()`);
  assert.ok(lagIdle.exists, 'the lag guard pill exists');
  assert.equal(lagIdle.display !== 'none', !!(lagIdle.guard && lagIdle.lagging), 'the lag guard pill follows the live lag state');
  assert.equal(lagIdle.calm, 'none', 'the lag guard pill is hidden at full frame rate');
  const clickLag = `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /Lag guard/i.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickLag);
  await sleep(200);
  const lagOff = await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).lagGuard`);
  assert.equal(lagOff, false, 'Lag guard off is saved');
  await evaluate(clickLag);
  await sleep(200);
  const lagOn = await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).lagGuard`);
  assert.equal(lagOn, true, 'Lag guard on is saved');

  // 3e. Food cluster: a dense side produces a cluster direction, the row turns
  // it off and on, and Spawn shield shows its pill while the spawn window is up.
  await evaluate(`(() => { window.slither.xx = 4000; window.slither.yy = 4000; })()`);
  await sleep(500);
  await evaluate(`(() => {
    window.foods = [];
    for (let i = 0; i < 14; i += 1) window.foods.push({ xx: 4300 + (i % 3) * 18, yy: 3960 + i * 6, sz: 1 });
    window.foods_c = window.foods.length;
  })()`);
  await sleep(600);
  const clusterOn = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    return { cluster: h.S.cluster ? { dir: h.S.cluster.dir, strength: h.S.cluster.strength } : null,
      saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').clusterFeed };
  })()`);
  assert.ok(clusterOn.cluster, 'a dense food side produces a cluster direction');
  assert.ok(Math.abs(clusterOn.cluster.dir) < 0.45, `the cluster points at the food side (dir ${clusterOn.cluster.dir})`);
  assert.ok(clusterOn.cluster.strength > 0.4, `cluster strength ${clusterOn.cluster.strength}`);
  const clickCluster = `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /Food cluster/i.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickCluster);
  await sleep(450);
  const clusterOff = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    return { cluster: h.S.cluster, saved: JSON.parse(localStorage.getItem('sl.ui')).clusterFeed };
  })()`);
  assert.equal(clusterOff.cluster, null, 'the cluster clears when Food cluster is off');
  assert.equal(clusterOff.saved, false, 'Food cluster off is saved');
  await evaluate(clickCluster);
  await sleep(450);
  const clusterBack = await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).clusterFeed`);
  assert.equal(clusterBack, true, 'Food cluster on is saved');

  await evaluate(`(() => { const S = document[Symbol.for('f7a2')].S; S.alive = true; S.lastMove = performance.now(); S.shieldUntil = 0; })()`);
  await sleep(400);
  const shieldIdle = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'spawn shield');
    return p ? { exists: true, display: getComputedStyle(p).display } : { exists: false };
  })()`);
  assert.ok(shieldIdle.exists, 'the spawn shield pill exists');
  assert.equal(shieldIdle.display, 'none', 'the spawn shield pill is hidden outside the spawn window');
  await evaluate(`(() => { const S = document[Symbol.for('f7a2')].S; S.alive = true; S.lastMove = performance.now(); S.shieldUntil = Date.now() + 5000; })()`);
  await sleep(450);
  const shieldOn = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'spawn shield');
    return { display: getComputedStyle(p).display, cls: p.className };
  })()`);
  assert.notEqual(shieldOn.display, 'none', 'the spawn shield pill shows in the spawn window');
  assert.equal(shieldOn.cls, 'warn');
  const clickShield = `(() => {
    const S = document[Symbol.for('f7a2')].S;
    S.alive = true; S.lastMove = performance.now();
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /Spawn shield/i.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickShield);
  await sleep(450);
  const shieldOff = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'spawn shield');
    return { display: getComputedStyle(p).display, saved: JSON.parse(localStorage.getItem('sl.ui')).spawnShield };
  })()`);
  assert.equal(shieldOff.display, 'none', 'the spawn shield pill hides when the row is off');
  assert.equal(shieldOff.saved, false, 'Spawn shield off is saved');
  await evaluate(clickShield);
  await sleep(450);
  const shieldBack = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'spawn shield');
    return { display: getComputedStyle(p).display, saved: JSON.parse(localStorage.getItem('sl.ui')).spawnShield };
  })()`);
  assert.notEqual(shieldBack.display, 'none', 'Spawn shield on brings the pill back');
  assert.equal(shieldBack.saved, true, 'Spawn shield on is saved');
  await evaluate(`(() => { const S = document[Symbol.for('f7a2')].S; S.alive = true; S.lastMove = performance.now(); S.shieldUntil = 0; })()`);
  await sleep(300);

  // 4. Theme picker: carbon default, six flat options, choose light then rgb, saved, hue moves.
  await evaluate(`document.querySelector('.sob-theme').click()`);
  await sleep(120);
  const picker = await evaluate(`(() => {
    const p = document.querySelector('.sob-pick');
    const chips = [...p.querySelectorAll('button[data-theme-option]')];
    const swatches = chips.map((b) => getComputedStyle(b, '::before').backgroundColor);
    return { display: getComputedStyle(p).display, items: chips.map((b) => b.textContent), swatches };
  })()`);
  assert.equal(picker.display, 'flex', 'the header button opens the picker');
  assert.deepEqual(picker.items, ['carbon', 'ember', 'moss', 'tide', 'light', 'rgb']);
  assert.equal(picker.swatches.length, 6, 'every skin chip carries a swatch');
  assert.ok(picker.swatches.every((c) => c && c !== 'rgba(0, 0, 0, 0)'), 'the swatches paint a colour: ' + picker.swatches.join(' | '));
  await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'ember').click()`);
  await sleep(160);
  const ember = await evaluate(`(() => {
    const p = document.querySelector('.sob-panel');
    const pick = document.querySelector('.sob-pick');
    return { theme: p.dataset.theme, accent: getComputedStyle(p).getPropertyValue('--acc').trim(),
      stored: JSON.parse(localStorage.getItem('sl.ui')).theme, open: getComputedStyle(pick).display,
      toggle: document.querySelector('.sob-theme').textContent };
  })()`);
  assert.equal(ember.theme, 'ember', 'ember skin applies');
  assert.equal(ember.stored, 'ember', 'ember choice is saved');
  assert.equal(ember.open, 'none', 'choosing a skin closes the picker');
  assert.equal(ember.toggle, 'ember');
  assert.equal(ember.accent.toLowerCase(), '#ff8a4c');
  await evaluate(`document.querySelector('.sob-theme').click()`);
  await sleep(100);
  await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'light').click()`);
  await sleep(120);
  let t = await evaluate(`document.querySelector('.sob-panel').dataset.theme`);
  assert.equal(t, 'light');
  await evaluate(`document.querySelector('.sob-theme').click()`);
  await sleep(100);
  await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'rgb').click()`);
  await sleep(400);
  const rgb0 = await evaluate(`(() => {
    const p = document.querySelector('.sob-panel');
    const hud = document.querySelector('.sob-hud');
    const cs = getComputedStyle(p);
    return {
      theme: p.dataset.theme, toggle: document.querySelector('.sob-theme').textContent,
      anim: cs.animationName,
      hue: parseFloat(getComputedStyle(hud).getPropertyValue('--sl-hue')),
      border: cs.borderTopColor,
      title: getComputedStyle(document.querySelector('.sob-title')).color,
      stored: JSON.parse(localStorage.getItem('sl.ui')).theme,
    };
  })()`);
  assert.equal(rgb0.theme, 'rgb');
  assert.equal(rgb0.toggle, 'rgb');
  assert.match(rgb0.anim, /sl-rgb-hue/, 'the hue animation is running');
  assert.equal(rgb0.stored, 'rgb');
  await sleep(1600);
  const rgb1 = await evaluate(`(() => {
    const p = document.querySelector('.sob-panel');
    const hud = document.querySelector('.sob-hud');
    const cs = getComputedStyle(p);
    return {
      hue: parseFloat(getComputedStyle(hud).getPropertyValue('--sl-hue')),
      border: cs.borderTopColor,
      title: getComputedStyle(document.querySelector('.sob-title')).color,
    };
  })()`);
  assert.ok(Math.abs(rgb1.hue - rgb0.hue) > 20, `hue moved: ${rgb0.hue} -> ${rgb1.hue}`);
  assert.notEqual(rgb1.border, rgb0.border, 'the panel border colour changed');
  assert.notEqual(rgb1.title, rgb0.title, 'the title colour changed');
  console.log(`rgb: anim=${rgb0.anim} hue ${rgb0.hue} -> ${rgb1.hue} border ${rgb0.border} -> ${rgb1.border}`);

  // 5. Reduced motion holds the hue at one tone and stops the animation.
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await sleep(150);
  const red0 = await evaluate(`(() => {
    const p = document.querySelector('.sob-panel');
    const hud = document.querySelector('.sob-hud');
    const dot = document.querySelector('.sob-head .sob-dot');
    return { anim: getComputedStyle(p).animationName, hue: parseFloat(getComputedStyle(hud).getPropertyValue('--sl-hue')), pulse: dot ? getComputedStyle(dot, '::after').animationName : null };
  })()`);
  await sleep(900);
  const red1 = await evaluate(`(() => {
    const p = document.querySelector('.sob-panel');
    const hud = document.querySelector('.sob-hud');
    return { anim: getComputedStyle(p).animationName, hue: parseFloat(getComputedStyle(hud).getPropertyValue('--sl-hue')) };
  })()`);
  assert.equal(red0.anim, 'none', 'reduced motion stops the RGB animation');
  assert.equal(red0.hue, 190, 'reduced motion pins the teal hue');
  assert.equal(red0.pulse, 'none', 'reduced motion stops the dot pulse');
  assert.equal(red1.hue, red0.hue);
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await sleep(200);

  // 5b. Lowercase labels, value food and hunt assist rows work and save.
  const labels = await evaluate(`[...document.querySelectorAll('.sob-lab')].map((l) => l.textContent)`);
  assert.ok(labels.length >= 12, 'panel rows exist');
  assert.ok(labels.every((l) => l === l.toLowerCase()), 'all panel labels are lowercase: ' + labels.join(', '));
  const plain = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const box = (re) => { const r = [...document.querySelectorAll('.sob-row')].find((x) => re.test(x.textContent)); return r ? r.querySelector('input') : null; };
    return { value: box(/value food/i).checked, hunt: box(/hunt assist/i).checked, cfgValue: h.CFG.valueFood, cfgHunt: h.CFG.huntAssist };
  })()`);
  assert.equal(plain.cfgValue, true, 'value food is on by default');
  assert.equal(plain.cfgHunt, false, 'hunt assist is off by default');
  assert.equal(plain.value, true);
  assert.equal(plain.hunt, false);
  const clickRow = (re) => `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => ${re}.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickRow('/value food/i'));
  await sleep(160);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).valueFood`), false, 'value food off is saved');
  await evaluate(clickRow('/value food/i'));
  await sleep(160);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).valueFood`), true, 'value food on is saved');
  await evaluate(clickRow('/hunt assist/i'));
  await sleep(160);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).huntAssist`), true, 'hunt assist on is saved');
  const hunt = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    S.ptsLen = 40; S.lagging = false; S.wallDist = 20000;
    S.x = 0; S.y = 0;
    const heads = [{ x: 300, y: 0, rad: 14, d: 300, vx: 0, vy: 0.2, len: 10 }];
    const saved = S.heads;
    S.heads = heads;
    const tip = h.dbg.huntAssistDir();
    S.heads = saved;
    return tip ? { dir: tip.dir, d: tip.d } : null;
  })()`);
  assert.ok(hunt && hunt.d === 300, 'hunt assist builds an intercept on a smaller head');
  await evaluate(clickRow('/hunt assist/i'));
  await sleep(160);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).huntAssist`), false, 'hunt assist off is saved');

  // 5c. Config card: export fills the box with the live settings, import puts
  // them back and saves, junk is refused with a visible message.
  const cfgExport = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.CFG.edgeGuard = false;
    h.CFG.theme = 'moss';
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    [...sec.querySelectorAll('button')].find((b) => b.textContent === 'export').click();
    const io = document.querySelector('.sob-io');
    const text = io ? io.value : '';
    return { hasIo: !!io, text: text, saved: document.querySelector('.sob-saved').textContent };
  })()`);
  assert.equal(cfgExport.hasIo, true, 'the config textarea exists');
  assert.equal(cfgExport.saved, 'copied', 'export reports copied');
  const exportedCfg = JSON.parse(cfgExport.text);
  assert.equal(exportedCfg.edgeGuard, false);
  assert.equal(exportedCfg.theme, 'moss');
  const cfgImport = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.CFG.edgeGuard = true;
    h.CFG.theme = 'carbon';
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    [...sec.querySelectorAll('button')].find((b) => b.textContent === 'import').click();
    const box = (re) => { const r = [...document.querySelectorAll('.sob-row')].find((x) => re.test(x.textContent)); return r ? r.querySelector('input').checked : null; };
    return {
      edgeGuard: h.CFG.edgeGuard,
      theme: h.CFG.theme,
      edgeBox: box(/edge guard/i),
      themeBtn: document.querySelector('.sob-theme').textContent,
      stored: JSON.parse(localStorage.getItem('sl.ui')),
      saved: document.querySelector('.sob-saved').textContent,
    };
  })()`);
  assert.equal(cfgImport.edgeGuard, false, 'import restores the exported edge guard');
  assert.equal(cfgImport.theme, 'moss', 'import restores the exported skin');
  assert.equal(cfgImport.edgeBox, false, 'the edge guard row follows the import');
  assert.equal(cfgImport.themeBtn, 'moss');
  assert.equal(cfgImport.stored.theme, 'moss', 'the imported config is saved');
  assert.equal(cfgImport.stored.edgeGuard, false);
  assert.equal(cfgImport.saved, 'saved');
  const cfgBad = await evaluate(`(() => {
    const io = document.querySelector('.sob-io');
    io.value = '{oops';
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    [...sec.querySelectorAll('button')].find((b) => b.textContent === 'import').click();
    return { saved: document.querySelector('.sob-saved').textContent, cfg: JSON.parse(localStorage.getItem('sl.ui')) };
  })()`);
  assert.equal(cfgBad.saved, 'bad config', 'junk json is refused visibly');
  assert.equal(cfgBad.cfg.theme, 'moss', 'a refused import leaves the stored config alone');
  // Put the neutral skin and the edge guard back for the shots below.
  await evaluate(`(() => {
    document.querySelector('.sob-theme').click();
    [...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'carbon').click();
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /edge guard/i.test(r.textContent));
    const box = row && row.querySelector('input');
    if (box && !box.checked) box.click();
  })()`);
  await sleep(200);
  const cfgRestored = await evaluate(`(() => JSON.parse(localStorage.getItem('sl.ui')))()`);
  assert.equal(cfgRestored.theme, 'carbon', 'the carbon skin is back on after the config checks');
  assert.equal(cfgRestored.edgeGuard, true, 'the edge guard is back on after the config checks');

  // 5c-bis. Clearance slider: dragging it moves padExtra in the live config and
  // saves it, then goes back so the shots keep the default pad.
  const clearSlide = await evaluate(`(() => {
    const wrap = [...document.querySelectorAll('.sob-slider')].find((s) => s.querySelector('.name') && s.querySelector('.name').textContent === 'clearance');
    if (!wrap) return null;
    const inp = wrap.querySelector('input');
    const val = wrap.querySelector('.val');
    const before = { value: inp.value, label: val.textContent, pad: document[Symbol.for('f7a2')].CFG.padExtra };
    inp.value = '160';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const after = { label: val.textContent, pad: document[Symbol.for('f7a2')].CFG.padExtra, stored: JSON.parse(localStorage.getItem('sl.ui')).padExtra };
    inp.value = '26';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    return { before, after, restored: document[Symbol.for('f7a2')].CFG.padExtra, restoredLabel: val.textContent };
  })()`);
  assert.ok(clearSlide, 'the clearance slider is in the panel');
  assert.equal(clearSlide.before.pad, 26, 'clearance starts at the default pad');
  assert.equal(clearSlide.before.label, '+26 px');
  assert.equal(clearSlide.after.pad, 160, 'the slider writes padExtra');
  assert.equal(clearSlide.after.stored, 160, 'the clearance is saved');
  assert.equal(clearSlide.after.label, '+160 px');
  assert.equal(clearSlide.restored, 26, 'the clearance returns to the default for the shots');
  assert.equal(clearSlide.restoredLabel, '+26 px');

  // 5c-quater. Boost controls: the boost gap, duty and min size sliders and the
  // boost guard / farm boost rows save, and the guard pill shows while held.
  const boostCtl = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const wrapFor = (name) => [...document.querySelectorAll('.sob-slider')].find((s) => s.querySelector('.name') && s.querySelector('.name').textContent === name);
    const gap = wrapFor('boost gap');
    const duty = wrapFor('boost duty');
    const min = wrapFor('boost min size');
    if (!gap || !duty || !min) return null;
    const setSlide = (w, v) => { const i = w.querySelector('input'); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); return w.querySelector('.val').textContent; };
    const before = { gap: h.CFG.boostSafe, duty: h.CFG.boostDuty, min: h.CFG.boostMinSize };
    const labels = [setSlide(gap, 420), setSlide(duty, 55), setSlide(min, 900)];
    const stored = JSON.parse(localStorage.getItem('sl.ui'));
    const after = { gap: h.CFG.boostSafe, duty: h.CFG.boostDuty, min: h.CFG.boostMinSize, stored: { gap: stored.boostSafe, duty: stored.boostDuty, min: stored.boostMinSize } };
    setSlide(gap, 260); setSlide(duty, 34); setSlide(min, 320);
    const rows = {};
    for (const name of ['boost guard', 'farm boost']) {
      const row = [...document.querySelectorAll('.sob-row')].find((r) => new RegExp(name, 'i').test(r.textContent));
      const box = row && row.querySelector('input');
      if (!box) return { before, labels, after, rows: null };
      const start = box.checked;
      box.click();
      const flipped = h.CFG[name === 'farm boost' ? 'farmBoost' : 'boostGuard'];
      box.click();
      rows[name] = { start, flipped, end: h.CFG[name === 'farm boost' ? 'farmBoost' : 'boostGuard'] };
    }
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'boost guard');
    h.S.boostHeld = true; h.dbg.paint();
    const shown = pill && getComputedStyle(pill).display;
    h.S.boostHeld = false; h.dbg.paint();
    const hidden = pill && getComputedStyle(pill).display;
    return { before, labels, after, rows, restored: { gap: h.CFG.boostSafe, duty: h.CFG.boostDuty, min: h.CFG.boostMinSize }, shown, hidden };
  })()`);
  assert.ok(boostCtl, 'the boost sliders are in the panel');
  assert.deepEqual(boostCtl.before, { gap: 260, duty: 0.34, min: 320 });
  assert.deepEqual(boostCtl.labels, ['420 px', '55%', '900']);
  assert.deepEqual(boostCtl.after, { gap: 420, duty: 0.55, min: 900, stored: { gap: 420, duty: 0.55, min: 900 } });
  assert.ok(boostCtl.rows && boostCtl.rows['boost guard'].start === true && boostCtl.rows['boost guard'].flipped === false && boostCtl.rows['boost guard'].end === true, 'the boost guard row toggles and saves');
  assert.ok(boostCtl.rows && boostCtl.rows['farm boost'].start === false && boostCtl.rows['farm boost'].flipped === true && boostCtl.rows['farm boost'].end === false, 'the farm boost row toggles and saves');
  assert.deepEqual(boostCtl.restored, { gap: 260, duty: 0.34, min: 320 });
  assert.notEqual(boostCtl.shown, 'none', 'the boost guard pill shows while held');
  assert.equal(boostCtl.hidden, 'none', 'the boost guard pill hides when clear');

  // 5c-ter. Run history CSV export: the real button hands a text/csv blob to
  // the anchor with the header and one row per saved run.
  const csvExport = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    S.runsLog = [{ len: 1200, peak: 1200, ms: 45000, cause: 'enemy', at: 0 }];
    const got = {};
    const origCreate = URL.createObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (b) { got.blob = b; return 'blob:stub'; };
    HTMLAnchorElement.prototype.click = function () { got.name = this.download; };
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^run history/.test(s.textContent));
    const btn = sec && [...sec.querySelectorAll('button')].find((b) => b.textContent === 'export csv');
    if (btn) btn.click();
    URL.createObjectURL = origCreate;
    HTMLAnchorElement.prototype.click = origClick;
    got.hasBtn = !!btn;
    got.type = got.blob ? got.blob.type : null;
    got.text = got.blob ? await got.blob.text() : '';
    got.saved = document.querySelector('.sob-saved').textContent;
    return got;
  })()`);
  assert.equal(csvExport.hasBtn, true, 'the export csv button is in the run history card');
  assert.equal(csvExport.type, 'text/csv', 'the download is a csv blob');
  assert.match(csvExport.name || '', /^slither-runs-\d{8}\.csv$/, 'the file name carries the day key');
  assert.equal(csvExport.text, 'cause,at,len,peak,ms\nenemy,,1200,1200,45000\n', 'header plus one row per run');
  assert.equal(csvExport.saved, 'exported', 'the footer confirms the export');

  // 5c-quinquies. Insights card and history cause filters: saved runs paint
  // real averages, trend and focus, filters narrow the rows, and export json
  // hands a JSON blob with version and the stored shapes.
  const insights = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = {
      runs: S.runsLog.slice(),
      life: JSON.parse(JSON.stringify(S.life)),
      runsLS: localStorage.getItem('sl.runs'),
      lifeLS: localStorage.getItem('sl.life'),
    };
    const now = Date.now();
    S.runsLog = [
      { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: now - 3000 },
      { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: now - 2000 },
      { len: 1000, peak: 1000, ms: 20000, cause: 'wall', at: now - 1000 },
      { len: 1000, peak: 1000, ms: 20000, cause: 'enemy', at: now },
    ];
    S.life = { runs: 4, best: 2000, ms: 120000, causes: { wall: 3, enemy: 1, menu: 0 } };
    h.dbg.paint();
    const box = document.querySelector('.sob-insight');
    const cells = box ? [...box.querySelectorAll('b')].map((b) => b.textContent) : [];
    const focus = document.querySelector('.sob-focus');
    const trendCls = box ? box.querySelectorAll('b')[2].className : '';
    const focusText = focus ? focus.textContent : '';
    const focusCls = focus ? focus.className : '';
    const focusData = focus ? focus.dataset.focus : '';
    const runsData = box ? box.dataset.runs : '';
    const trendData = box ? box.dataset.trend : '';
    const filterRow = document.querySelector('.sob-filters');
    const btns = filterRow ? [...filterRow.children] : [];
    const snap = () => ({
      rows: [...document.querySelectorAll('.sob-hist .row')].length,
      empty: document.querySelector('.sob-hist .empty') ? document.querySelector('.sob-hist .empty').textContent : '',
      pressed: btns.map((b) => b.getAttribute('aria-pressed')),
    });
    const before = snap();
    const click = (name) => { const b = btns.find((x) => x.textContent === name); if (b) b.click(); return snap(); };
    const wall = click('wall');
    const enemy = click('enemy');
    const menu = click('menu');
    const all = click('all');
    const got = {};
    const origCreate = URL.createObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (b) { got.blob = b; return 'blob:stub'; };
    HTMLAnchorElement.prototype.click = function () { got.name = this.download; };
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^insights/.test(s.textContent));
    const exp = sec && [...sec.querySelectorAll('button')].find((b) => b.textContent === 'export json');
    if (exp) exp.click();
    URL.createObjectURL = origCreate;
    HTMLAnchorElement.prototype.click = origClick;
    got.hasBtn = !!exp;
    got.type = got.blob ? got.blob.type : null;
    got.name = got.name || '';
    got.text = got.blob ? await got.blob.text() : '';
    got.saved = document.querySelector('.sob-saved').textContent;
    S.runsLog = prev.runs;
    S.life = prev.life;
    if (prev.runsLS == null) localStorage.removeItem('sl.runs'); else localStorage.setItem('sl.runs', prev.runsLS);
    if (prev.lifeLS == null) localStorage.removeItem('sl.life'); else localStorage.setItem('sl.life', prev.lifeLS);
    h.dbg.paint();
    return {
      cells, trendCls,
      focus: focusText, focusCls, focusData, runsData, trendData,
      filterLabels: btns.map((b) => b.textContent),
      before, wall, enemy, menu, all, got,
    };
  })()`);
  assert.deepEqual(insights.cells, ['1,500', '0:30', '+100%'], 'insights paints avg length, avg time and trend');
  assert.equal(insights.trendCls, 'up', 'positive trend uses the up class');
  assert.equal(insights.focus, 'focus wall \u00b7 raise clearance');
  assert.equal(insights.focusCls, 'sob-focus wall');
  assert.equal(insights.focusData, 'wall');
  assert.equal(insights.runsData, '4');
  assert.equal(insights.trendData, '100');
  assert.deepEqual(insights.filterLabels, ['all', 'wall', 'enemy', 'menu'], 'four cause filters exist');
  assert.deepEqual(insights.before, { rows: 4, empty: '', pressed: ['true', 'false', 'false', 'false'] });
  assert.equal(insights.wall.rows, 3, 'wall filter shows the three wall runs');
  assert.deepEqual(insights.wall.pressed, ['false', 'true', 'false', 'false']);
  assert.ok(insights.wall.empty === '');
  assert.equal(insights.enemy.rows, 1, 'enemy filter shows the one enemy run');
  assert.equal(insights.enemy.empty, '');
  assert.equal(insights.menu.rows, 0);
  assert.equal(insights.menu.empty, 'no menu runs yet');
  assert.equal(insights.all.rows, 4, 'all filter brings the four rows back');
  assert.deepEqual(insights.all.pressed, ['true', 'false', 'false', 'false']);
  assert.equal(insights.got.hasBtn, true, 'export json sits in the insights header');
  assert.equal(insights.got.type, 'application/json', 'the stats download is a JSON blob');
  assert.match(insights.got.name || '', /^slither-stats-\d{8}\.json$/, 'the stats file name carries the day key');
  const statsOut = JSON.parse(insights.got.text);
  assert.equal(statsOut.version, PKG_VERSION);
  assert.equal(statsOut.runs.length, 4);
  assert.equal(statsOut.lifetime.runs, 4);
  assert.equal(statsOut.lifetime.causes.wall, 3);
  assert.ok(statsOut.daily && typeof statsOut.daily === 'object', 'the export includes daily totals');
  assert.match(statsOut.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(insights.got.saved, 'exported', 'the footer confirms the stats export');

  // 5d. Anti-stuck: a pinned snake holds an escape heading, stops boosting,
  // shows the pill in diagnostics, and the matrix row turns it off and on.
  await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    window.slither.xx = 4000; window.slither.yy = 4000;
    window.__stuckMover = setInterval(() => {
      window.slither.xx = window.slither.xx === 4000 ? 4004 : 4000;
      window.slither.yy = 4000;
    }, 80);
    S.alive = true; S.wakeAt = 0; S.stuckUntil = 0; S.stuck = false; S.stuckTries = 0;
    S.trackAt = 0; S.lastMove = Date.now(); S.x = 4000; S.y = 4000;
    S.wallDist = 20000; S.boosting = true;
  })()`);
  let stuck = null;
  for (let i = 0; i < 30; i += 1) {
    await sleep(150);
    stuck = await evaluate(`(() => {
      const h = document[Symbol.for('f7a2')]; const S = h.S;
      const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'anti-stuck');
      return { stuck: S.stuck, tries: S.stuckTries, state: S.state, xm: window.xm,
        pill: p ? { display: getComputedStyle(p).display, cls: p.className, title: p.title } : null };
    })()`);
    // The pill is painted on the next animation frame; wait for both.
    if (stuck.stuck && stuck.pill && stuck.pill.display !== 'none') break;
  }
  assert.ok(stuck && stuck.stuck, 'anti-stuck triggers while the snake is pinned');
  assert.ok(stuck.tries >= 1, 'anti-stuck counts the recovery');
  assert.equal(stuck.state, 'UNSTICK', 'the HUD state switches to UNSTICK');
  assert.ok(stuck.pill && stuck.pill.display !== 'none', 'the anti-stuck pill shows');
  assert.equal(stuck.pill.cls, 'warn');
  const clickStuck = `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /anti-stuck/i.test(r.textContent));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickStuck);
  await sleep(500);
  const stuckOff = await evaluate(`(() => {
    const p = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'anti-stuck');
    return { saved: JSON.parse(localStorage.getItem('sl.ui')).antiStuck, pill: getComputedStyle(p).display };
  })()`);
  assert.equal(stuckOff.saved, false, 'Anti-stuck off is saved');
  assert.equal(stuckOff.pill, 'none', 'the anti-stuck pill hides when off');
  await evaluate(clickStuck);
  await sleep(300);
  assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sl.ui')).antiStuck`), true, 'Anti-stuck on is saved');
  await evaluate(`(() => {
    clearInterval(window.__stuckMover);
    const h = document[Symbol.for('f7a2')]; const S = h.S;
    S.stuck = false; S.stuckUntil = 0; S.alive = false; S.boosting = false;
    window.slither.xx = 4000; window.slither.yy = 4000;
  })()`);
  await sleep(300);

  // 5b. Simple/Advanced mode: a fresh panel starts simple. The header toggle
  // flips it, hides or shows the advanced sections and saves the choice. In
  // advanced mode four tabs split the long list. Each tab shows its own nodes
  // and hides the rest. The command bar and footer stay visible.
  const modeUi = await evaluate(`(() => {
    const panel = document.querySelector('.sob-panel');
    const btn = document.querySelector('.sob-mode');
    const body = document.querySelector('.sob-body');
    const tabs = document.querySelector('.sob-tabs');
    const advShown = () => [...document.querySelectorAll('.sob-panel [data-adv]')].filter((el) => getComputedStyle(el).display !== 'none').length;
    const tabShown = (id) => [...document.querySelectorAll('.sob-panel [data-tab]')].filter((el) => el.getAttribute('data-tab') === id && getComputedStyle(el).display !== 'none').length;
    const before = { mode: panel.dataset.mode, label: btn && btn.textContent, adv: advShown(), tabs: tabs ? getComputedStyle(tabs).display : null, stored: JSON.parse(localStorage.getItem('sl.ui') || '{}').mode };
    btn.click();
    const after = { mode: panel.dataset.mode, label: btn.textContent, adv: advShown(), tabs: tabs ? getComputedStyle(tabs).display : null, tab: body.dataset.tab, stored: JSON.parse(localStorage.getItem('sl.ui') || '{}').mode };
    const labels = [...document.querySelectorAll('.sob-tab')].map((b) => b.textContent);
    const counts = {};
    let total = 0;
    for (const b of [...document.querySelectorAll('.sob-tab')]) {
      b.click();
      counts[b.textContent] = tabShown(b.textContent);
      total += counts[b.textContent];
    }
    const active = [...document.querySelectorAll('.sob-tab')].filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.textContent);
    const tab = body.dataset.tab;
    const hidden = [...document.querySelectorAll('.sob-panel [data-tab]')].filter((el) => el.getAttribute('data-tab') !== tab && getComputedStyle(el).display !== 'none').length;
    const cmd = document.querySelector('.sob-btn');
    const cmdShown = cmd ? getComputedStyle(cmd).display : null;
    btn.click();
    const back = { mode: panel.dataset.mode, adv: advShown(), tabs: tabs ? getComputedStyle(tabs).display : null };
    return { before, after, labels, counts, total, active, hidden, cmdShown, back };
  })()`);
  assert.equal(modeUi.before.mode, 'simple', 'a fresh panel starts in simple mode');
  assert.equal(modeUi.before.label, 'simple');
  assert.equal(modeUi.before.adv, 0, 'simple mode hides every advanced section');
  assert.equal(modeUi.before.tabs, 'none', 'the tab bar stays hidden in simple mode');
  assert.equal(modeUi.after.mode, 'advanced');
  assert.equal(modeUi.after.label, 'advanced');
  assert.equal(modeUi.after.tabs, 'flex', 'advanced mode shows the workspace tabs');
  assert.equal(modeUi.after.tab, 'play', 'advanced mode opens on the play tab');
  assert.ok(modeUi.after.adv >= 20, 'the play tab shows its advanced controls: ' + modeUi.after.adv);
  assert.equal(modeUi.after.stored, 'advanced', 'the mode is saved in sl.ui');
  assert.deepEqual(modeUi.labels, ['play', 'stats', 'tune', 'config'], 'four short workspace tabs');
  assert.ok(modeUi.total >= 40, 'the four tabs hold every advanced node: ' + modeUi.total);
  for (const id of ['play', 'stats', 'tune', 'config']) assert.ok(modeUi.counts[id] > 0, `the ${id} tab shows its own nodes`);
  assert.equal(modeUi.active.length, 1, 'one tab is selected at a time');
  assert.equal(modeUi.hidden, 0, 'the active tab hides every node from the other tabs');
  assert.notEqual(modeUi.cmdShown, 'none', 'the start/stop command stays visible on every tab');
  assert.equal(modeUi.back.mode, 'simple');
  assert.equal(modeUi.back.adv, 0);
  assert.equal(modeUi.back.tabs, 'none');

  // 6. Shots: 1920 carbon, 1366 carbon, picker open, RGB two moments.
  if (SHOTS) {
    fs.mkdirSync(RENDERS, { recursive: true });
    const shot = async (file) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(RENDERS, file), Buffer.from(data, 'base64'));
      return path.join(RENDERS, file);
    };
    const openTab = async (id) => {
      await evaluate(`(() => { const b = [...document.querySelectorAll('.sob-tab')].find((x) => x.textContent === '${id}'); if (b) b.click(); })()`);
      await sleep(240);
    };
    const scrollToSec = async (re) => {
      await evaluate(`(() => { const b = document.querySelector('.sob-body'); const s = [...document.querySelectorAll('.sob-sec')].find((x) => ${re}.test(x.textContent.trim())); if (s) b.scrollTop = Math.max(0, s.offsetTop - b.offsetTop - 8); })()`);
      await sleep(200);
    };
    // Dark default, panel closed is not wanted: reload fresh with theme dark.
    await evaluate(`localStorage.removeItem('sl.ui'); localStorage.removeItem('sl.upd.at'); location.reload()`);
    await sleep(900);
    await evaluate(SCRIPT);
    await sleep(700);
    const d1920 = await evaluate(`document.querySelector('.sob-panel').dataset.theme`);
    assert.equal(d1920, 'carbon');
    await shot('panel-simple-1920x1080-carbon.png');
    await evaluate(`document.querySelector('.sob-mode').click()`);
    await sleep(260);
    await shot('panel-advanced-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; window.__prevSos = window.sos; window.__prevBso = window.bso; window.__prevRcv = window.slither ? window.slither.rcv : undefined; window.__prevSkinRandom = h.CFG.skinRandom; window.sos = [{ ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true }, { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true }, { ip: '9.9.9.9', po: 443, ptm: 9999999, ac: 0, active: false }]; window.bso = { ip: '1.2.3.4', po: '443' }; if (window.slither) window.slither.rcv = 12; h.CFG.skinRandom = true; h.dbg.refreshServerList(true); h.dbg.paint(); const b = document.querySelector('.sob-body'); const s = [...document.querySelectorAll('.sob-sub')].find((x) => x.textContent.trim() === 'server'); if (s) b.scrollTop = Math.max(0, s.offsetTop - b.offsetTop - 8); })()`);
    await sleep(260);
    await shot('panel-server-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; window.__prevSrv = localStorage.getItem('sl.srv'); localStorage.setItem('sl.srv', JSON.stringify(['1.2.3.4:443', '5.6.7.8:444'])); h.dbg.refreshSavedServers(); const b = document.querySelector('.sob-body'); const s = [...document.querySelectorAll('.sob-sub')].find((x) => x.textContent.trim() === 'server'); if (s) b.scrollTop = Math.max(0, s.offsetTop - b.offsetTop - 8); })()`);
    await sleep(220);
    await shot('panel-saved-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (window.__prevSrv === null) localStorage.removeItem('sl.srv'); else localStorage.setItem('sl.srv', window.__prevSrv); delete window.__prevSrv; h.dbg.refreshSavedServers(); document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(160);
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; window.__prevAcc = window.accessories; window.__prevActco = window.actco; window.__prevAccessory = window.slither ? window.slither.accessory : undefined; window.accessories = ['oakley', 'graduation', 'funkystar', 'headphones', 'crown', 'cape']; window.actco = [1, 0, 1, 0, 1, 1]; if (window.slither) window.slither.accessory = 4; h.dbg.paint(); const b = document.querySelector('.sob-body'); const s = [...document.querySelectorAll('.sob-sub')].find((x) => x.textContent.trim() === 'cosmetic'); if (s) b.scrollTop = Math.max(0, s.offsetTop - b.offsetTop - 8); })()`);
    await sleep(220);
    await shot('panel-cosmetic-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (window.__prevAcc === undefined) delete window.accessories; else window.accessories = window.__prevAcc; if (window.__prevActco === undefined) delete window.actco; else window.actco = window.__prevActco; if (window.slither && window.__prevAccessory !== undefined) window.slither.accessory = window.__prevAccessory; delete window.__prevAcc; delete window.__prevActco; delete window.__prevAccessory; h.dbg.paint(); document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(160);
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; window.__prevBg = h.CFG.bg; window.__prevBgp2 = window.bgp2; h.CFG.bg = 'black'; h.dbg.applyBackground(); h.dbg.syncPanel(); h.dbg.paint(); const b = document.querySelector('.sob-body'); const s = [...document.querySelectorAll('.sob-sub')].find((x) => x.textContent.trim() === 'background'); if (s) b.scrollTop = Math.max(0, s.offsetTop - b.offsetTop - 8); })()`);
    await sleep(220);
    await shot('panel-background-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; h.CFG.bg = window.__prevBg; window.bgp2 = window.__prevBgp2; h.S.bgOrig = null; h.dbg.syncPanel(); h.dbg.paint(); delete window.__prevBg; delete window.__prevBgp2; document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(160);
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (window.__prevSos === undefined) delete window.sos; else window.sos = window.__prevSos; if (window.__prevBso === undefined) delete window.bso; else window.bso = window.__prevBso; if (window.slither && window.__prevRcv !== undefined) window.slither.rcv = window.__prevRcv; h.CFG.skinRandom = window.__prevSkinRandom === true; delete window.__prevSos; delete window.__prevBso; delete window.__prevRcv; delete window.__prevSkinRandom; h.dbg.paint(); document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(200);
    await openTab('stats');
    await shot('panel-stats-1920x1080-carbon.png');
    await scrollToSec('/^leaderboard/');
    await evaluate(`(() => { const b = document.querySelector('.sob-body'); b.scrollTop = Math.max(0, b.scrollTop - 72); const rc = document.querySelector('.sob-recap'); if (rc) { window.__prevRecap = rc.classList.contains('on'); rc.classList.remove('on'); } })()`);
    await sleep(180);
    await shot('panel-leaderboard-1920x1080-carbon.png');
    await evaluate(`(() => { const rc = document.querySelector('.sob-recap'); if (rc && window.__prevRecap) rc.classList.add('on'); delete window.__prevRecap; document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(160);
    await openTab('tune');
    await shot('panel-tune-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; window.bso = { ip: '1.2.3.4', po: '443' }; h.dbg.zoomStep(-0.15); h.dbg.paint(); })()`);
    await sleep(260);
    await shot('panel-zoom-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; delete window.bso; h.dbg.resetZoom(); h.dbg.paint(); })()`);
    await sleep(160);
    await openTab('config');
    await shot('panel-config-1920x1080-carbon.png');
    await evaluate(`(() => { const b = document.querySelector('.sob-key-btn'); if (b) b.click(); const s = [...document.querySelectorAll('.sob-sec')].find((x) => x.textContent.trim() === 'keys'); const body = document.querySelector('.sob-body'); if (s) body.scrollTop = Math.max(0, s.offsetTop - body.offsetTop - 8); })()`);
    await sleep(220);
    await shot('panel-keys-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (h && h.dbg && h.dbg.cancelRebind) h.dbg.cancelRebind(); document.querySelector('.sob-body').scrollTop = 0; })()`);
    await sleep(160);
    await openTab('tune');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (h) { h.dbg.plan(); h.dbg.paint(); } })()`);
    await scrollToSec('/^steer trace/');
    await shot('panel-trace-1920x1080-carbon.png');
    await openTab('stats');
    await scrollToSec('/^weekly recap/');
    // 6.25: seed a deterministic week plus an earlier week so the delta chip
    // renders and asserts its time and best parts at all three sizes.
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (!h) return;
      const st = (n) => { const d = new Date(); d.setDate(d.getDate() - n);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      h.S.daily = { days: {} };
      h.S.daily.days[st(0)] = { runs: 3, best: 1200, ms: 180000 };
      h.S.daily.days[st(1)] = { runs: 2, best: 800, ms: 90000 };
      h.S.daily.days[st(8)] = { runs: 2, best: 900, ms: 120000 };
      h.dbg.paintWeek(); })()`);
    await sleep(250);
    const weekDeltaView = await evaluate(`(() => { const c = document.querySelector('.sob-week-delta'); if (!c) return null;
      return { cls: c.className, text: c.textContent, ms: c.getAttribute('data-diff-ms'),
        bn: c.getAttribute('data-best-now'), bb: c.getAttribute('data-best-before') }; })()`);
    assert.ok(weekDeltaView, 'the week delta chip is in the panel');
    assert.equal(weekDeltaView.cls.replace(' pop', ''), 'sob-week-delta up');
    assert.match(weekDeltaView.text, /runs \+3 \(\+150%\) \u00b7 time \+2m 30s \u00b7 best 900 \u2192 1,200/);
    assert.equal(weekDeltaView.ms, '150000');
    assert.equal(weekDeltaView.bn, '1200');
    assert.equal(weekDeltaView.bb, '900');
    await shot('panel-week-1920x1080-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; h.S.runs = 1; h.S.lastRun = 12000; h.S.lastRunMs = 120000; h.dbg.paint(); })()`);
    await sleep(150);
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    await openTab('play');
    await evaluate(`document.querySelector('.sob-body').scrollTop = 0`);
    await sleep(150);
    await shot('page-1920x1080-carbon.png');

    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await shot('page-1440x900-carbon.png');
    const fit1440 = await evaluate(`(() => {
      const p = document.querySelector('.sob-panel').getBoundingClientRect();
      const body = document.querySelector('.sob-body');
      return { left: p.left, right: p.right, bottom: p.bottom, inner: innerWidth, innerH: innerHeight, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, bodyOverflowX: body.scrollWidth > body.clientWidth + 1 };
    })()`);
    assert.ok(fit1440.left >= 0 && fit1440.right <= fit1440.inner, 'the panel fits horizontally at 1440');
    assert.ok(fit1440.bottom <= fit1440.innerH + 1, 'the panel stays inside the viewport at 1440x900');
    assert.equal(fit1440.overflow, false, 'the page does not scroll horizontally at 1440');
    assert.equal(fit1440.bodyOverflowX, false, 'the panel body does not overflow horizontally at 1440');
    await openTab('tune');
    await scrollToSec('/^steer trace/');
    await shot('panel-trace-1440x900-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (!h) return;
      const st = (n) => { const d = new Date(); d.setDate(d.getDate() - n);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      h.S.daily = { days: {} };
      h.S.daily.days[st(0)] = { runs: 3, best: 1200, ms: 180000 };
      h.S.daily.days[st(1)] = { runs: 2, best: 800, ms: 90000 };
      h.S.daily.days[st(8)] = { runs: 2, best: 900, ms: 120000 };
      h.dbg.paintWeek(); })()`);
    await sleep(250);
    await openTab('stats');
    await scrollToSec('/^weekly recap/');
    await shot('panel-week-1440x900-carbon.png');

    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await openTab('play');
    await evaluate(`document.querySelector('.sob-body').scrollTop = 0`);
    await sleep(150);
    await shot('page-1366x768-carbon.png');
    await evaluate(`document.querySelector('.sob-body').scrollTop = document.querySelector('.sob-body').scrollHeight`);
    await sleep(250);
    await shot('panel-bottom-1366x768-carbon.png');
    await openTab('stats');
    await evaluate(`(() => { const b = document.querySelector('.sob-body'); const g = document.querySelector('.sob-goals'); b.scrollTop = Math.max(0, g.offsetTop - b.offsetTop - 8); })()`);
    await sleep(250);
    await shot('panel-cards-1366x768-carbon.png');
    await openTab('tune');
    await scrollToSec('/^tuning/');
    await shot('panel-tuning-1366x768-carbon.png');
    await openTab('play');
    await evaluate(`document.querySelector('.sob-body').scrollTop = 0`);
    await sleep(150);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await shot('page-1280x800-carbon.png');
    const fit1280 = await evaluate(`(() => {
      const p = document.querySelector('.sob-panel').getBoundingClientRect();
      const body = document.querySelector('.sob-body');
      return { left: p.left, right: p.right, bottom: p.bottom, inner: innerWidth, innerH: innerHeight, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, bodyOverflowX: body.scrollWidth > body.clientWidth + 1 };
    })()`);
    assert.ok(fit1280.left >= 0 && fit1280.right <= fit1280.inner, 'the panel fits horizontally at 1280');
    assert.ok(fit1280.bottom <= fit1280.innerH + 1, 'the panel stays inside the viewport at 1280x800');
    assert.equal(fit1280.overflow, false, 'the page does not scroll horizontally at 1280');
    assert.equal(fit1280.bodyOverflowX, false, 'the panel body does not overflow horizontally');
    await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await shot('page-1024x768-carbon.png');
    const fit1024 = await evaluate(`(() => {
      const p = document.querySelector('.sob-panel').getBoundingClientRect();
      const body = document.querySelector('.sob-body');
      return { left: p.left, right: p.right, bottom: p.bottom, inner: innerWidth, innerH: innerHeight, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, bodyOverflowX: body.scrollWidth > body.clientWidth + 1 };
    })()`);
    assert.ok(fit1024.left >= 0 && fit1024.right <= fit1024.inner, 'the panel fits horizontally at 1024');
    assert.ok(fit1024.bottom <= fit1024.innerH + 1, 'the panel stays inside the viewport at 1024x768');
    assert.equal(fit1024.overflow, false, 'the page does not scroll horizontally at 1024');
    assert.equal(fit1024.bodyOverflowX, false, 'the panel body does not overflow horizontally at 1024');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await sleep(450);
    await evaluate(`document.querySelector('.sob-body').scrollTop = 0`);
    await sleep(150);
    await shot('page-390x844-carbon.png');
    await evaluate(`document.querySelector('.sob-mode').click()`);
    await sleep(260);
    await shot('panel-simple-390x844-carbon.png');
    await evaluate(`document.querySelector('.sob-mode').click()`);
    await sleep(260);
    const fit390 = await evaluate(`(() => {
      const p = document.querySelector('.sob-panel').getBoundingClientRect();
      const body = document.querySelector('.sob-body');
      return { left: p.left, right: p.right, bottom: p.bottom, inner: innerWidth, innerH: innerHeight, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, bodyOverflowX: body.scrollWidth > body.clientWidth + 1 };
    })()`);
    assert.ok(fit390.left >= 0 && fit390.right <= fit390.inner, 'the panel fits horizontally at 390');
    assert.ok(fit390.bottom <= fit390.innerH + 1, 'the panel stays inside the viewport at 390x844');
    assert.equal(fit390.overflow, false, 'the page does not scroll horizontally at 390');
    assert.equal(fit390.bodyOverflowX, false, 'the panel body does not overflow horizontally at 390');
    await openTab('tune');
    await scrollToSec('/^steer trace/');
    await shot('panel-trace-390x844-carbon.png');
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; if (!h) return;
      const st = (n) => { const d = new Date(); d.setDate(d.getDate() - n);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
      h.S.daily = { days: {} };
      h.S.daily.days[st(0)] = { runs: 3, best: 1200, ms: 180000 };
      h.S.daily.days[st(1)] = { runs: 2, best: 800, ms: 90000 };
      h.S.daily.days[st(8)] = { runs: 2, best: 900, ms: 120000 };
      h.dbg.paintWeek(); })()`);
    await sleep(250);
    await openTab('stats');
    await scrollToSec('/^weekly recap/');
    await shot('panel-week-390x844-carbon.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    await openTab('play');
    await evaluate(`document.querySelector('.sob-body').scrollTop = 0`);
    await sleep(150);

    // Death recap card at 1366.
    await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; h.S.x = 4100; h.S.y = 4000; h.dbg.showRecap({ len: 2400, peak: 2400, kills: 3, ms: 252000, cause: 'wall', best: true }); })()`);
    await sleep(260);
    await shot('recap-1366x768-carbon.png');
    await evaluate(`document.querySelector('.sob-recap').click()`);
    await sleep(120);

    // Theme picker open at 1366.
    await evaluate(`document.querySelector('.sob-theme').click()`);
    await sleep(200);
    await shot('picker-1366x768-carbon.png');
    await evaluate(`document.querySelector('.sob-theme').click()`);
    await sleep(120);

    // Light skin at 1366: same layout, light palette.
    await evaluate(`document.querySelector('.sob-theme').click()`);
    await sleep(120);
    await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'light').click()`);
    await sleep(300);
    await shot('panel-advanced-1366x768-light.png');
    await evaluate(`document.querySelector('.sob-theme').click()`);
    await sleep(120);
    await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'carbon').click()`);
    await sleep(200);

    // RGB proof at 1366: same panel two moments apart.
    await evaluate(`document.querySelector('.sob-theme').click()`);
    await sleep(120);
    await evaluate(`[...document.querySelectorAll('.sob-pick button')].find((b) => b.textContent === 'rgb').click()`);
    await sleep(500);
    const hueBefore = await evaluate(`parseFloat(getComputedStyle(document.querySelector('.sob-hud')).getPropertyValue('--sl-hue'))`);
    await shot('rgb-1366x768-t0.png');
    await sleep(2200);
    const hueAfter = await evaluate(`parseFloat(getComputedStyle(document.querySelector('.sob-hud')).getPropertyValue('--sl-hue'))`);
    await shot('rgb-1366x768-t1.png');
    assert.notEqual(Math.round(hueBefore), Math.round(hueAfter), 'RGB proof frames landed at different hues');
    console.log(`renders: 1920/1440/1366/1280/1024/390 dark, steer trace card, death recap and RGB proof hue ${hueBefore.toFixed(1)} -> ${hueAfter.toFixed(1)}`);
  }

  // 6c. Anti-stuck: no net progress triggers the hold, forces the escape
  // heading and shows the diag pill; the row turns it off and saves.
  const stuckCore = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const t = performance.now();
    S.alive = true; S.wakeAt = 0; S.x = 300; S.y = 0; S.cursor = 0;
    S.wallDist = 100000; S.heads = []; S.escDir = null; S.trackAt = 0;
    S.stuck = false; S.stuckUntil = 0; S.stuckTries = 0;
    window.__stuckPrevEnabled = h.CFG.enabled;
    h.CFG.enabled = false;
    h.dbg.grid.clear(); h.dbg.foodGrid.clear();
    h.dbg.stuckTick(t, 300, 0);
    const hit = h.dbg.stuckTick(t + 1300, 304, 0);
    h.dbg.plan();
    return { hit, stuck: S.stuck, tries: S.stuckTries, want: S.want, dir: S.stuckDir, esc: S.esc };
  })()`);
  assert.equal(stuckCore.hit, true, 'no net progress triggers anti-stuck');
  assert.equal(stuckCore.stuck, true);
  assert.equal(stuckCore.tries, 1);
  assert.equal(stuckCore.esc, true, 'the planner commits to escape while stuck');
  assert.ok(Math.abs(stuckCore.want - stuckCore.dir) < 0.06, `planner holds the stuck heading (${stuckCore.want} vs ${stuckCore.dir})`);
  await sleep(350);
  const stuckUi = await evaluate(`(() => {
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'anti-stuck');
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /anti-stuck/i.test(r.textContent));
    const h = document[Symbol.for('f7a2')];
    const out = { shown: pill && getComputedStyle(pill).display, cls: pill && pill.className, box: row && row.querySelector('input').checked };
    row.querySelector('input').click();
    out.off = h.CFG.antiStuck;
    out.saved = JSON.parse(localStorage.getItem('sl.ui')).antiStuck;
    row.querySelector('input').click();
    h.S.stuck = false; h.S.stuckUntil = 0;
    h.CFG.enabled = window.__stuckPrevEnabled !== false;
    return out;
  })()`);
  assert.notEqual(stuckUi.shown, 'none', 'anti-stuck pill is visible while recovering');
  assert.equal(stuckUi.box, true, 'anti-stuck row is on by default');
  assert.equal(stuckUi.off, false, 'row turns anti-stuck off');
  assert.equal(stuckUi.saved, false, 'anti-stuck off is saved');
  await sleep(120);

  // 7. Auto join: death -> Play Again pressed once after the wait.
  // Clear the counters and the history in the same tick as the death so the
  // run that ends at the menu is the only recorded one.
  const runsBefore = await evaluate(`(() => {
    for (const name of ['clear history', 'reset lifetime', 'reset runs', 'reset today']) {
      [...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === name).click();
    }
    const h = document[Symbol.for('f7a2')];
    h.S.alive = true; h.S.runOpen = true; h.S.runStartAt = performance.now() - 2500;
    window.slither = null; window.playing = false; window.__plays = 0;
    document.getElementById('playh').style.display = 'block';
    return Number([...document.querySelectorAll('.sob-runs b')].map((b) => b.textContent)[0]);
  })()`);
  assert.equal(runsBefore, 0, 'session and history are clear before the final death');
  await sleep(800);
  const waiting = await evaluate(`(() => { const d = document.querySelector('.sob-diag span'); return d && d.textContent; })()`);
  assert.match(waiting || '', /game menu · join /, `diagnostics show the join countdown (got ${waiting})`);
  let plays = 0;
  for (let i = 0; i < 30; i += 1) {
    await sleep(200);
    plays = await evaluate(`window.__plays`);
    if (plays > 0) break;
  }
  assert.equal(plays, 1, 'Play Again was pressed exactly once');
  await sleep(2500);
  plays = await evaluate(`window.__plays`);
  assert.equal(plays, 1, 'no second click without a new live race');

  // 7b. Run stats: the life that ended was counted once; history and lifetime
  // are stored, shown with the last-run pill, and the clear buttons reset them.
  const runs = await evaluate(`[...document.querySelectorAll('.sob-runs b')].map((b) => b.textContent)`);
  assert.equal(Number(runs[0]), runsBefore + 1, `one more run counted after the death: ${runsBefore} -> ${runs}`);
  assert.equal(runs[1], '1,200');
  assert.equal(runs[2], '1,200');
  const history = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const row = document.querySelector('.sob-hist .row');
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => /^last /.test(s.textContent));
    const life = [...document.querySelectorAll('.sob-life b')].map((b) => b.textContent);
    const causes = document.querySelector('.sob-causes');
    return {
      stored: JSON.parse(localStorage.getItem('sl.runs') || '[]'),
      lifeStored: JSON.parse(localStorage.getItem('sl.life') || 'null'),
      row: row ? row.textContent : null,
      rows: document.querySelectorAll('.sob-hist .row').length,
      pill: pill ? pill.textContent : null,
      pillShown: pill ? getComputedStyle(pill).display : null,
      life,
      causes: causes ? causes.textContent : null,
      log: h.S.runsLog.length,
    };
  })()`);
  assert.equal(history.log, 1, 'one run recorded in history');
  assert.equal(history.stored.length, 1, 'history persisted in localStorage');
  assert.equal(history.stored[0].len, 1200);
  assert.equal(history.stored[0].cause, 'menu', 'ending at the menu is recorded as menu');
  assert.equal(history.rows, 1, 'one history row is drawn');
  assert.match(history.row || '', /1,200/);
  assert.match(history.row || '', /menu/);
  assert.match(history.pill || '', /^last 1,200 \u00b7 /);
  assert.notEqual(history.pillShown, 'none', 'the last run pill is visible');
  assert.equal(history.life[0], '1,200', 'lifetime best matches the run');
  assert.equal(history.life[1], '1', 'lifetime runs counts the run');
  assert.match(history.life[2], /^\d+:[0-5][0-9]$/, 'lifetime played time is a clock: ' + history.life[2]);
  assert.notEqual(history.life[2], '0:00', 'lifetime played time is above zero');
  assert.equal(history.lifeStored.best, 1200);
  assert.equal(history.lifeStored.runs, 1);
  assert.ok(history.lifeStored.ms > 0, 'lifetime play time is accumulated');
  assert.deepEqual(history.lifeStored.causes, { wall: 0, enemy: 0, menu: 1 }, 'the menu death is counted under causes');
  assert.equal(history.causes, 'causes wall 0 \u00b7 enemy 0 \u00b7 menu 1', 'the causes line shows the breakdown');
  await evaluate(`[...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'clear history').click()`);
  await sleep(160);
  const histCleared = await evaluate(`({
    rows: document.querySelectorAll('.sob-hist .row').length,
    text: document.querySelector('.sob-hist').textContent,
    stored: JSON.parse(localStorage.getItem('sl.runs')).length,
  })`);
  assert.equal(histCleared.rows, 0, 'clear history removes the rows');
  assert.equal(histCleared.text, 'no runs yet');
  assert.equal(histCleared.stored, 0, 'clear history empties the stored list');
  await evaluate(`[...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset lifetime').click()`);
  await sleep(160);
  const lifeCleared = await evaluate(`({
    cells: [...document.querySelectorAll('.sob-life b')].map((b) => b.textContent),
    causes: document.querySelector('.sob-causes').textContent,
    stored: JSON.parse(localStorage.getItem('sl.life')),
    runs: document.querySelectorAll('.sob-runs b')[0].textContent,
  })`);
  assert.deepEqual(lifeCleared.cells, ['\u2014', '0', '0:00', '0'], 'reset lifetime clears the card');
  assert.equal(lifeCleared.causes, 'causes \u2014', 'reset lifetime clears the causes line');
  assert.deepEqual(lifeCleared.stored, { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } });
  assert.equal(lifeCleared.runs, String(runsBefore + 1), 'reset lifetime keeps the session cells');
  await evaluate(`[...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset runs').click()`);
  await sleep(150);
  const cleared = await evaluate(`[...document.querySelectorAll('.sob-runs b')].map((b) => b.textContent)`);
  assert.deepEqual(cleared, ['0', '\u2014', '\u2014', '0']);
  const stillOn = await evaluate(`document.querySelector('.sob-big') && document.querySelector('.sob-btn').textContent`);
  assert.equal(stillOn, 'stop', 'reset runs leaves the autopilot on');

  // 7c. Today goals: the finished run wrote today's real totals; three goal
  // rows, seven day bars and the reset-today button work in the real panel.
  const dailyUi = await evaluate(`(() => {
    const box = document.querySelector('.sob-goals');
    const bars = document.querySelector('.sob-bars');
    const rows = [...box.querySelectorAll('.sob-goal')].map((r) => r.querySelector('b').textContent);
    const stored = JSON.parse(localStorage.getItem('sl.daily') || 'null');
    return {
      rows,
      runs: box.getAttribute('data-runs'),
      best: box.getAttribute('data-best'),
      ms: Number(box.getAttribute('data-ms')),
      goalRuns: box.getAttribute('data-goal-runs'),
      goalBest: box.getAttribute('data-goal-best'),
      goalMin: box.getAttribute('data-goal-min'),
      cols: bars.querySelectorAll('.sob-bday').length,
      todayOn: bars.querySelectorAll('.sob-bday')[6].className,
      height: bars.querySelectorAll('.sob-bday')[6].querySelector('em').style.height,
      stored,
      days: stored ? Object.keys(stored.days).length : 0,
    };
  })()`);
  assert.deepEqual(dailyUi.rows.slice(0, 2), ['1 / 10', '1,200 / 8,000'], 'today card counts the finished run');
  assert.equal(dailyUi.runs, '1');
  assert.equal(dailyUi.best, '1200');
  assert.ok(dailyUi.ms > 0, 'today play time came from the run duration');
  assert.equal(dailyUi.goalRuns, '10');
  assert.equal(dailyUi.goalBest, '8000');
  assert.equal(dailyUi.goalMin, '20');
  assert.equal(dailyUi.cols, 7, 'seven day bars are drawn');
  assert.match(dailyUi.todayOn, /\bon\b/, 'today is highlighted');
  assert.equal(dailyUi.height, '10%', 'one run is a tenth of the default runs goal');
  assert.equal(dailyUi.days, 1, 'daily totals are stored in sl.daily');
  assert.ok(dailyUi.stored.days[Object.keys(dailyUi.stored.days)[0]].runs === 1);
  await evaluate(`[...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset today').click()`);
  await sleep(180);
  const dailyReset = await evaluate(`(() => {
    const box = document.querySelector('.sob-goals');
    const bars = document.querySelector('.sob-bars');
    return {
      rows: [...box.querySelectorAll('.sob-goal')].map((r) => r.querySelector('b').textContent),
      runs: box.getAttribute('data-runs'),
      height: bars.querySelectorAll('.sob-bday')[6].querySelector('em').style.height,
      stored: JSON.parse(localStorage.getItem('sl.daily') || 'null'),
    };
  })()`);
  assert.deepEqual(dailyReset.rows, ['0 / 10', '0 / 8,000', '0 / 20m'], 'reset today puts the goal rows back to zero');
  assert.equal(dailyReset.runs, '0');
  assert.equal(dailyReset.height, '0%');
  assert.deepEqual(dailyReset.stored.days, {}, 'reset today removes only the current day');

  // 7d. Daily goal sliders save, and the danger distance slider feeds the alert.
  const goalSliders = await evaluate(`(() => {
    const set = (label, value) => {
      const wrap = [...document.querySelectorAll('.sob-slider')].find((s) => s.querySelector('.name') && s.querySelector('.name').textContent === label);
      if (!wrap) return null;
      const inp = wrap.querySelector('input');
      inp.value = String(value);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return { label: wrap.querySelector('.val').textContent, stored: JSON.parse(localStorage.getItem('sl.ui')) };
    };
    const out = { runs: set('daily runs', 12), best: set('daily best', 10000), mins: set('daily minutes', 30), dist: set('danger distance', 420) };
    return out;
  })()`);
  assert.ok(goalSliders.runs && goalSliders.best && goalSliders.mins && goalSliders.dist, 'all four new sliders exist');
  assert.equal(goalSliders.runs.label, '12');
  assert.equal(goalSliders.runs.stored.goalRuns, 12);
  assert.equal(goalSliders.best.label, '10,000');
  assert.equal(goalSliders.best.stored.goalBest, 10000);
  assert.equal(goalSliders.mins.label, '30m');
  assert.equal(goalSliders.mins.stored.goalMin, 30);
  assert.equal(goalSliders.dist.label, '420 px');
  assert.equal(goalSliders.dist.stored.warnDist, 420);
  await sleep(320);
  assert.equal(await evaluate(`document.querySelector('.sob-goals').getAttribute('data-goal-runs')`), '12');

  // 7e. Danger alert: a fresh close head turns the badge, diagnostics pill and
  // radar ring on; far, stale, or switched off hides them; the row saves.
  const alertOn = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.CFG.warnDist = 300;
    h.S.heads = [{ d: 180, x: h.S.x + 180, y: h.S.y, rad: 14 }];
    h.S.headsAt = performance.now();
    h.S.nearRate = 55;
    h.S.alive = true;
    h.dbg.paint();
    const a = document.querySelector('.sob-alert');
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => /^danger /.test(s.textContent));
    return {
      text: a.textContent, cls: a.className, shown: getComputedStyle(a).display,
      near: document.querySelector('.sob-hud').getAttribute('data-near'),
      state: document.querySelector('.sob-hud').getAttribute('data-near-state'),
      pill: pill ? pill.textContent : null, pillCls: pill ? pill.className : null,
    };
  })()`);
  assert.equal(alertOn.text, 'enemy 180 px \u00b7 closing', 'the HUD names the distance and closing trend');
  assert.equal(alertOn.cls, 'sob-alert on bad');
  assert.notEqual(alertOn.shown, 'none');
  assert.equal(alertOn.near, '180');
  assert.equal(alertOn.state, 'closing');
  assert.equal(alertOn.pill, 'danger 180');
  assert.equal(alertOn.pillCls, 'bad');
  const alertCalm = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.S.nearRate = 0;
    h.S.heads = [{ d: 240, x: h.S.x + 240, y: h.S.y, rad: 14 }];
    h.S.headsAt = performance.now();
    h.dbg.paint();
    const a = document.querySelector('.sob-alert');
    const near = { text: a.textContent, cls: a.className };
    h.S.heads = [{ d: 520, x: h.S.x + 520, y: h.S.y, rad: 14 }];
    h.dbg.paint();
    const far = { text: document.querySelector('.sob-alert').textContent, cls: document.querySelector('.sob-alert').className };
    h.S.heads = [{ d: 120, x: h.S.x + 120, y: h.S.y, rad: 14 }];
    h.S.headsAt = performance.now() - 4000;
    h.dbg.paint();
    const stale = { cls: document.querySelector('.sob-alert').className };
    return { near, far, stale };
  })()`);
  assert.equal(alertCalm.near.text, 'enemy 240 px \u00b7 near');
  assert.equal(alertCalm.near.cls, 'sob-alert on warn');
  assert.equal(alertCalm.far.cls, 'sob-alert', 'far enemy hides the alert');
  assert.equal(alertCalm.stale.cls, 'sob-alert', 'stale samples hide the alert');
  const alertRow = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /^danger alert$/i.test(r.textContent.trim()));
    if (!row) return null;
    const box = row.querySelector('input');
    const before = box.checked;
    box.click();
    const off = { saved: JSON.parse(localStorage.getItem('sl.ui')).warnAlert, checked: box.checked };
    box.click();
    return { before, off, on: JSON.parse(localStorage.getItem('sl.ui')).warnAlert };
  })()`);
  assert.ok(alertRow, 'the danger alert row exists');
  assert.equal(alertRow.before, true);
  assert.equal(alertRow.off.saved, false, 'turning danger alert off is saved');
  assert.equal(alertRow.off.checked, false);
  assert.equal(alertRow.on, true, 'turning danger alert back on is saved');

  // 7f. Health card: measured fps/ping samples show real values and grade;
  // reset health clears the samples back to waiting.
  const healthUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.S.pingAt = Date.now() + 100000;
    h.S.fpsLog = [60, 58, 50];
    h.S.pingLog = [10, 14, 18];
    h.S.pingTries = 3;
    h.S.pingMiss = 0;
    h.dbg.paint();
    const box = document.querySelector('.sob-health');
    const line = document.querySelector('.sob-hstatus');
    const good = {
      vals: [...box.querySelectorAll('b')].map((b) => b.textContent),
      grade: box.getAttribute('data-health'), line: line.textContent, cls: line.className,
    };
    h.S.fpsLog = [20, 18];
    h.S.pingLog = [300];
    h.S.pingTries = 4;
    h.S.pingMiss = 1;
    h.dbg.paint();
    const poor = { grade: box.getAttribute('data-health'), line: line.textContent, cls: line.className };
    [...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset health').click();
    const reset = {
      grade: box.getAttribute('data-health'),
      vals: [...box.querySelectorAll('b')].map((b) => b.textContent),
      fps: h.S.fpsLog.length, ping: h.S.pingLog.length,
    };
    return { good, poor, reset };
  })()`);
  assert.deepEqual(healthUi.good.vals, ['56', '50', '14 ms', '18 ms'], 'health card shows measured averages and minimum');
  assert.equal(healthUi.good.grade, 'good');
  assert.match(healthUi.good.line, /^health good \u00b7 jitter 4 ms \u00b7 ping 3 probes$/);
  assert.equal(healthUi.poor.grade, 'poor', 'low fps and high ping grade poor');
  assert.match(healthUi.poor.line, /4 probes \u00b7 1 missed/);
  assert.equal(healthUi.reset.grade, 'waiting');
  assert.deepEqual(healthUi.reset.vals, ['\u2014', '\u2014', '\u2014', '\u2014']);
  assert.equal(healthUi.reset.fps, 0);
  assert.equal(healthUi.reset.ping, 0);

  // 8. A saved RGB theme comes back after reload.
  await evaluate(`localStorage.setItem('sl.ui', JSON.stringify({ theme: 'rgb', radar: false, clusterFeed: false, spawnShield: false }))`);
  await evaluate(`location.reload()`);
  await sleep(900);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '' });
  await evaluate(SCRIPT);
  await sleep(500);
  const saved = await evaluate(`(() => ({
    theme: document.querySelector('.sob-panel').dataset.theme,
    radar: getComputedStyle(document.querySelector('.sob-radar')).display,
    hue: parseFloat(getComputedStyle(document.querySelector('.sob-hud')).getPropertyValue('--sl-hue')),
  }))()`);
  assert.equal(saved.theme, 'rgb', 'saved RGB skin comes back after reload');
  assert.equal(saved.radar, 'none', 'radar off is remembered');
  const savedRows = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const box = (re) => { const r = [...document.querySelectorAll('.sob-row')].find((x) => re.test(x.textContent)); return r ? r.querySelector('input').checked : null; };
    return { clusterFeed: h.CFG.clusterFeed, spawnShield: h.CFG.spawnShield, clusterBox: box(/Food cluster/i), shieldBox: box(/Spawn shield/i) };
  })()`);
  assert.equal(savedRows.clusterFeed, false, 'saved Food cluster off comes back after reload');
  assert.equal(savedRows.spawnShield, false, 'saved Spawn shield off comes back after reload');
  assert.equal(savedRows.clusterBox, false, 'the Food cluster box reflects the saved value');
  assert.equal(savedRows.shieldBox, false, 'the Spawn shield box reflects the saved value');
  await sleep(900);
  const savedHue = await evaluate(`parseFloat(getComputedStyle(document.querySelector('.sob-hud')).getPropertyValue('--sl-hue'))`);
  assert.ok(Math.abs(savedHue - saved.hue) > 10, 'saved RGB still animates after reload');

  // 10. Kills, death recap and the saved panel position.
  const recapUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')]; const S = h.S;
    S.x = 4100; S.y = 4000; S.alive = true; S.runOpen = true;
    S.runStartAt = performance.now() - 3000; S.peak = 900; S.kills = 0; S.killSession = 0;
    h.dbg.recordKill(performance.now()); h.dbg.recordKill(performance.now());
    h.dbg.finishRun(performance.now(), 'enemy');
    h.dbg.paint();
    const r = document.querySelector('.sob-recap');
    const out = {
      cls: r.className, open: r.dataset.open, cause: r.dataset.cause,
      title: r.querySelector('.sob-recap-title').textContent,
      vals: [...r.querySelectorAll('.sob-recap-grid b')].map((b) => b.textContent),
      kills: S.kills, lifeKills: S.life.kills,
      lifeCells: [...document.querySelectorAll('.sob-life b')].map((b) => b.textContent),
      sessionCells: [...document.querySelectorAll('.sob-runs b')].map((b) => b.textContent),
      stored: JSON.parse(localStorage.getItem('sl.life') || 'null').kills,
    };
    r.click();
    out.afterClick = r.className;
    return out;
  })()`);
  assert.equal(recapUi.open, 'true', 'the death recap opens when a life ends');
  assert.equal(recapUi.cause, 'enemy');
  assert.equal(recapUi.title, 'died · enemy');
  assert.equal(recapUi.vals.length, 4, 'the recap shows length, peak, kills and time');
  assert.equal(recapUi.vals[2], '2', 'the recap names the kills of that life');
  assert.equal(recapUi.kills, 2);
  assert.equal(recapUi.lifeKills, 2);
  assert.equal(recapUi.lifeCells[3], '2', 'the lifetime card shows kills');
  assert.equal(recapUi.sessionCells[3], '2', 'the session card shows kills');
  assert.equal(recapUi.stored, 2, 'lifetime kills are persisted across reloads');
  assert.equal(recapUi.afterClick, 'sob sob-recap', 'clicking the recap dismisses it');

  // 10b. Panel drag is saved and restored after a reload.
  const dragged = await evaluate(`(() => {
    const panel = document.querySelector('.sob-panel');
    const head = document.querySelector('.sob-head');
    const before = panel.getBoundingClientRect();
    const fire = (type, x, y) => head.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 7 }));
    fire('pointerdown', before.left + 20, before.top + 10);
    fire('pointermove', before.left + 20 - 120, before.top + 10 + 60);
    fire('pointerup', before.left + 20 - 120, before.top + 10 + 60);
    const saved = JSON.parse(localStorage.getItem('sl.panel') || 'null');
    return { saved, expectedLeft: Math.round(before.left - 120), expectedTop: Math.round(before.top + 60) };
  })()`);
  assert.ok(dragged.saved, 'a panel drag writes sl.panel');
  assert.ok(Math.abs(dragged.saved.left - dragged.expectedLeft) <= 2, 'saved left follows the drag: ' + JSON.stringify(dragged));
  assert.ok(Math.abs(dragged.saved.top - dragged.expectedTop) <= 2, 'saved top follows the drag: ' + JSON.stringify(dragged));
  await evaluate(`location.reload()`);
  await sleep(900);
  await evaluate(SCRIPT);
  await sleep(500);
  const restoredPos = await evaluate(`(() => { const p = document.querySelector('.sob-panel'); return { left: p.style.left, top: p.style.top, right: p.style.right }; })()`);
  assert.equal(restoredPos.left, dragged.saved.left + 'px', 'the saved left comes back after reload');
  assert.equal(restoredPos.top, dragged.saved.top + 'px', 'the saved top comes back after reload');
  assert.equal(restoredPos.right, 'auto');

  // 10c. Session goal: length progress, one-shot dismissible alert, reset, and
  // time mode through the real buttons and number input.
  const goalUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    h.CFG.sessionGoal = true;
    h.CFG.goalMode = 'length';
    h.CFG.goalLen = 2000;
    S.size = 0; S.peak = 0;
    h.dbg.resetGoalState();
    S.size = 1000; S.peak = 1000; h.dbg.paint();
    const box = document.querySelector('.sob-sgoal');
    const toast = document.querySelector('.sob-goal-alert');
    const before = { cur: box.dataset.current, pct: box.dataset.progress, reached: box.dataset.reached, toast: toast.dataset.open };
    S.size = 2100; S.peak = 2100; h.dbg.paint();
    const after = {
      cur: box.dataset.current, pct: box.dataset.progress, reached: box.dataset.reached, cls: box.className,
      toast: toast.dataset.open, tcls: toast.className, text: toast.textContent,
      pill: [...document.querySelectorAll('.sob-diag span')].find((s) => /goal done/.test(s.textContent)) ? 'goal done' : '',
    };
    toast.click(); h.dbg.paint();
    after.dismissed = toast.dataset.open;
    after.stillReached = box.dataset.reached;
    [...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset goal').click();
    const resetState = { cur: box.dataset.current, reached: box.dataset.reached, toast: toast.dataset.open, hit: S.goalHit };
    document.querySelector('.sob-sgoal-mode[data-mode="time"]').click();
    const inp = document.querySelector('.sob-sgoal-input');
    inp.value = '1';
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    S.goalStartAt = Date.now() - 61000; S.size = 0; S.peak = 0; h.dbg.paint();
    const time = {
      mode: box.dataset.mode, target: box.dataset.target, reached: box.dataset.reached, toast: toast.dataset.open,
      text: toast.textContent, unit: document.querySelector('.sob-sgoal-unit').textContent,
      stored: JSON.parse(localStorage.getItem('sl.ui') || 'null'),
    };
    h.CFG.sessionGoal = true; h.CFG.goalMode = 'length'; h.CFG.goalLen = 5000; h.CFG.goalTimeMin = 15;
    h.dbg.resetGoalState(); h.save(); h.dbg.paint();
    return { before, after, resetState, time };
  })()`);
  assert.equal(goalUi.before.cur, '1000', 'length goal tracks current session length');
  assert.equal(goalUi.before.pct, '50');
  assert.equal(goalUi.before.reached, 'false');
  assert.equal(goalUi.before.toast, 'false');
  assert.equal(goalUi.after.cur, '2100');
  assert.equal(goalUi.after.pct, '100');
  assert.equal(goalUi.after.reached, 'true');
  assert.match(goalUi.after.cls, /\bdone\b/);
  assert.equal(goalUi.after.toast, 'true', 'the goal alert opens when the target is reached');
  assert.match(goalUi.after.tcls, /\bon\b/);
  assert.match(goalUi.after.text, /length goal/);
  assert.match(goalUi.after.text, /2,000 reached/);
  assert.equal(goalUi.after.pill, 'goal done', 'the diagnostics pill names the reached goal');
  assert.equal(goalUi.after.dismissed, 'false', 'clicking dismisses the goal alert');
  assert.equal(goalUi.after.stillReached, 'true', 'the card still shows the reached state');
  assert.equal(goalUi.resetState.cur, '0', 'reset goal clears progress');
  assert.equal(goalUi.resetState.reached, 'false');
  assert.equal(goalUi.resetState.toast, 'false');
  assert.equal(goalUi.resetState.hit, false, 'reset re-arms the one-shot alert');
  assert.equal(goalUi.time.mode, 'time');
  assert.equal(goalUi.time.target, '60000', 'the time target uses minutes');
  assert.equal(goalUi.time.reached, 'true');
  assert.equal(goalUi.time.toast, 'true');
  assert.match(goalUi.time.text, /time goal/);
  assert.match(goalUi.time.text, /1 min reached/);
  assert.equal(goalUi.time.unit, 'min');
  assert.equal(goalUi.time.stored.goalMode, 'time');
  assert.equal(goalUi.time.stored.goalTimeMin, 1);

  // 10d. Sound cues and goal eta: the row saves, the test button fires a cue
  // through the real AudioContext, and the session goal card carries an eta.
  const soundUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /^sound cues$/.test(r.textContent.trim()));
    const before = h.CFG.sound;
    row.querySelector('input').click();
    const after = h.CFG.sound;
    const stored = JSON.parse(localStorage.getItem('sl.ui') || 'null').sound;
    [...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'test sound').click();
    const played = h.dbg.playCue('goal', true);
    const eta = document.querySelector('.sob-sgoal-eta');
    const etaText = eta ? eta.textContent : '';
    const vol = [...document.querySelectorAll('.sob-slider')].find((s) => s.textContent.includes('cue volume'));
    const saved = document.querySelector('.sob-saved').textContent;
    row.querySelector('input').click();
    const reverted = h.CFG.sound;
    h.save();
    return { before, after, stored, played, etaText, hasVol: !!vol, saved, reverted };
  })()`);
  assert.equal(soundUi.before, false, 'sound cues start off');
  assert.equal(soundUi.after, true, 'the sound cues row turns it on');
  assert.equal(soundUi.stored, true, 'the sound cues choice is saved');
  assert.equal(soundUi.played, true, 'playCue schedules through the real AudioContext');
  assert.equal(soundUi.saved, 'cue played', 'the test button confirms in the footer');
  assert.match(soundUi.etaText, /^eta /, 'the session goal card has an eta line');
  assert.equal(soundUi.hasVol, true, 'the cue volume slider exists');
  assert.equal(soundUi.reverted, false, 'the row toggles back off');

  // 10e. Run timeline strip and persistent goal completion history.
  const timelineUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const bars = document.querySelector('.sob-runbars');
    const line = document.querySelector('.sob-runline');
    const hist = document.querySelector('.sob-sgoal-hist');
    const box = document.querySelector('.sob-sgoal');
    const stored = JSON.parse(localStorage.getItem('sl.goalhist') || 'null');
    return {
      count: bars ? bars.querySelectorAll('.sob-rbar').length : -1,
      line: line ? line.textContent : '',
      hist: hist ? hist.textContent : '',
      done: box ? box.dataset.goalDone : '',
      storedCount: stored ? stored.count : 0,
      firstLen: bars && bars.querySelector('.sob-rbar') ? bars.querySelector('.sob-rbar').dataset.len : '',
      firstTitle: bars && bars.querySelector('.sob-rbar') ? bars.querySelector('.sob-rbar').title : ''
    };
  })()`);
  assert.ok(timelineUi.count >= 1, 'the run timeline paints one bar per saved run');
  assert.match(timelineUi.line, /^last \d+ \u00b7 longest [\d,]+ \u00b7 median [\d,]+$/, 'timeline names count, longest and median');
  assert.match(timelineUi.firstTitle, /\d/, 'each bar carries a range tooltip');
  assert.match(timelineUi.hist, /^done [1-9]\d* \u00b7 last (length|time) /, 'the goal card names completed goals');
  assert.equal(timelineUi.storedCount >= 2, true, 'goal completions persist across resets');
  assert.equal(timelineUi.done, String(timelineUi.storedCount), 'the card exposes the persisted count');

  // 10f. Steer trace card: the planner decision is painted and reset clears it.
  const traceUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    S.alive = true; S.wakeAt = 0; S.x = 300; S.y = 0; S.speed = 0.32; S.cursor = 0; S.heading = 0; S.want = 0;
    S.heads = []; S.prey = null; S.escDir = null; S.escAt = 0; S.roam = null; S.bait = false; S.cluster = null;
    S.huntTip = null; S.shieldUntil = 0; S.stuck = true; S.stuckDir = 1; S.stuckUntil = performance.now() + 5000;
    h.dbg.grid.clear(); h.dbg.foodGrid.clear();
    h.dbg.plan();
    h.dbg.paint();
    const box = document.querySelector('.sob-trace');
    const why = document.querySelector('.sob-trace-why');
    const mix = document.querySelector('.sob-trace-mix');
    const before = { reason: box ? box.dataset.reason : '', deg: box ? box.dataset.deg : '', why: why ? why.textContent : '', mix: mix ? mix.textContent : '', cells: box ? [...box.querySelectorAll('span b')].map((b) => b.textContent) : [] };
    const reset = [...document.querySelectorAll('.sob-mini')].find((b) => b.textContent === 'reset trace');
    if (reset) reset.click();
    const after = { reason: box ? box.dataset.reason : '', why: why ? why.textContent : '', mix: mix ? mix.textContent : '' };
    h.dbg.paint();
    S.stuck = false; S.stuckUntil = 0;
    return { before, after, hasReset: !!reset };
  })()`);
  assert.equal(traceUi.hasReset, true, 'reset trace button exists');
  assert.equal(traceUi.before.reason, 'anti-stuck', 'the trace card names the planner reason');
  assert.equal(traceUi.before.deg, '57', 'the trace card exposes the chosen turn in degrees');
  assert.match(traceUi.before.why, /^why anti-stuck \u00b7 \+57\u00b0 \u00b7 \d+ rejected$/, 'the trace headline explains the decision');
  assert.equal(traceUi.before.cells.length, 4, 'four trace cells are painted');
  assert.ok(traceUi.before.mix.startsWith('recent '), 'the recent mix line paints');
  assert.equal(traceUi.after.reason, '', 'reset trace clears the current reason');
  assert.equal(traceUi.after.why, 'why \u2014');
  assert.equal(traceUi.after.mix, 'recent \u2014');

  // 10g. Records card (6.31.0): runs that beat every saved run before them,
  // last best, runs since and longest gap, plus the record bars.
  const recordsUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = { runs: S.runsLog.slice() };
    const now = Date.now();
    S.runsLog = [
      { len: 900, peak: 900, ms: 30000, cause: 'enemy', at: now - 500 },
      { len: 2000, peak: 2000, ms: 40000, cause: 'wall', at: now - 1000 },
      { len: 1200, peak: 1200, ms: 20000, cause: 'enemy', at: now - 1500 },
      { len: 1000, peak: 1000, ms: 20000, cause: 'wall', at: now - 2000 },
    ];
    h.dbg.paint();
    const box = document.querySelector('.sob-records');
    const cells = box ? [...box.querySelectorAll('b')].map((b) => b.textContent) : [];
    const line = document.querySelector('.sob-records-line');
    const bars = document.querySelector('.sob-recbars');
    const recCount = bars ? bars.querySelectorAll('.sob-rb.rec').length : 0;
    const sec = [...document.querySelectorAll('.sob-sec')].find((s) => /^records/.test(s.textContent));
    const result = {
      cells, line: line ? line.textContent : '',
      count: box ? box.dataset.count : '', total: box ? box.dataset.total : '',
      last: box ? box.dataset.last : '', since: box ? box.dataset.since : '',
      gap: box ? box.dataset.gap : '',
      bars: bars ? bars.children.length : 0, recCount,
      adv: box ? box.getAttribute('data-adv') : null,
      hasSection: !!sec,
    };
    S.runsLog = prev.runs;
    h.dbg.paint();
    return result;
  })()`);
  assert.equal(recordsUi.hasSection, true, 'the records section exists');
  assert.equal(recordsUi.adv, '1', 'the records card lives in advanced mode');
  assert.deepEqual(recordsUi.cells, ['2', '2,000', '1', '1'], 'records paints count, last best, since and gap');
  assert.equal(recordsUi.count, '2');
  assert.equal(recordsUi.total, '4');
  assert.equal(recordsUi.last, '2000');
  assert.equal(recordsUi.since, '1');
  assert.equal(recordsUi.gap, '1');
  assert.equal(recordsUi.bars, 4, 'one bar per saved run');
  assert.equal(recordsUi.recCount, 2, 'two bars carry the record class');
  assert.match(recordsUi.line, /^records 2 \u00b7 last best 2,000 \(\+82% vs avg\) \u00b7 1 run since$/, 'the record line sums the history');

  // 10h. Last 14 days strip (6.32.0): one bar per day, height from the best
  // run, the line sums played days, best day and average of last runs.
  const last14Ui = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = S.daily;
    const key = (offset) => {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - offset);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const k1 = key(1);
    const k3 = key(3);
    S.daily = { days: { [k1]: { runs: 3, best: 1200, last: 900 }, [k3]: { runs: 1, best: 400, last: 400 } } };
    h.dbg.paint();
    const strip = document.querySelector('.sob-lastbars');
    const line = document.querySelector('.sob-last14-line');
    const cells = strip ? [...strip.querySelectorAll('.sob-lbar')] : [];
    const result = {
      days: strip ? strip.getAttribute('data-days') : '',
      played: strip ? strip.getAttribute('data-played') : '',
      cells: cells.length,
      filled: cells.filter((c) => Number(c.getAttribute('data-runs')) > 0).length,
      win: strip ? strip.querySelectorAll('.sob-lbar.win').length : 0,
      today: cells.length ? cells[cells.length - 1].getAttribute('data-key') : '',
      best: cells.length ? cells[cells.length - 2].getAttribute('data-best') : '',
      line: line ? line.textContent : '',
      title: cells.length ? cells[cells.length - 2].title : '',
    };
    S.daily = prev;
    h.dbg.paint();
    return result;
  })()`);
  assert.equal(last14Ui.days, '14', 'the strip paints fourteen days');
  assert.equal(last14Ui.cells, 14, 'one bar per day');
  assert.equal(last14Ui.played, '2', 'two days played');
  assert.equal(last14Ui.filled, 2, 'only played days carry runs');
  assert.equal(last14Ui.win, 1, 'one day is marked as a win');
  assert.equal(last14Ui.best, '1200', 'the best day bar carries its run length');
  assert.match(last14Ui.line, /^last 14 days \u00b7 2\/14 played \u00b7 best 1,200 \(\d{2}-\d{2}\) \u00b7 avg last 650$/, 'the last-days line sums played days, best day and average');
  assert.match(last14Ui.title, /^\d{4}-\d{2}-\d{2} \u00b7 3 runs \u00b7 best 1,200 \u00b7 last 900$/, 'the bar title names the day, runs, best and last');

  // 10i. Boost budget line (6.33.0): the session card shows the time spent
  // boosting in the rolling window against the duty cap, and flags a full cap.
  const boostUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = S.boostLog;
    const prevDuty = h.CFG ? h.CFG.boostDuty : null;
    const now = performance.now();
    S.boostLog = [{ on: now - 5000, off: now - 1500 }, { on: now - 45000, off: now - 40000 }];
    h.dbg.paint();
    const el = document.querySelector('.sob-boost');
    const first = {
      text: el ? el.textContent : '',
      used: el ? el.getAttribute('data-used') : '',
      cap: el ? el.getAttribute('data-cap') : '',
      full: el ? el.className.includes('full') : null,
    };
    S.boostLog = [{ on: now - 19000, off: now - 1000 }];
    h.dbg.paint();
    const second = { text: el ? el.textContent : '', full: el ? el.className.includes('full') : null };
    S.boostLog = prev;
    h.dbg.paint();
    return { first: first, second: second, duty: h.CFG ? h.CFG.boostDuty : prevDuty };
  })()`);
  assert.equal(boostUi.first.used, '3500', 'only the burst inside the window counts');
  assert.equal(boostUi.first.full, false, 'a short burst leaves budget');
  assert.match(boostUi.first.text, /^boost 3\.5s \/ 20s \u00b7 \d+% cap \u00b7 \d+\.\ds left$/, 'the boost line names spent, window, cap and what is left');
  assert.equal(boostUi.second.full, true, 'a burst over the cap flags the line');
  assert.match(boostUi.second.text, /^boost 18\.0s \/ 20s \u00b7 \d+% cap \u00b7 held$/, 'a full cap reads held');

  // 10j. Endless loop line (6.34.0): rejoin count, live/menu/rejoin countdown
  // and the stop reason, painted in the session card from the loop state.
  const loopUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = { loops: S.loops, halted: S.halted, state: S.state, joinAt: S.joinAt, restartAt: S.restartAt, enabled: h.CFG.enabled, full: h.CFG.fullAuto };
    const el = document.querySelector('.sob-loop');
    const read = () => ({
      text: el ? el.textContent : '',
      code: el ? el.getAttribute('data-code') : '',
      loops: el ? el.getAttribute('data-loops') : '',
      cls: el ? el.className : '',
    });
    S.loops = 3; S.halted = false; S.state = 'RUN'; S.joinAt = 0; S.restartAt = 0; h.CFG.enabled = true; h.CFG.fullAuto = false;
    window.playing = true;
    h.dbg.paint();
    const live = read();
    window.playing = false;
    S.joinAt = performance.now() + 1200;
    h.dbg.paint();
    const join = read();
    S.joinAt = 0; S.halted = true; S.state = 'DONE';
    h.dbg.paint();
    const stopped = read();
    S.loops = prev.loops; S.halted = prev.halted; S.state = prev.state; S.joinAt = prev.joinAt; S.restartAt = prev.restartAt; h.CFG.enabled = prev.enabled; h.CFG.fullAuto = prev.full;
    window.playing = false;
    h.dbg.paint();
    return { live: live, join: join, stopped: stopped, exists: Boolean(el) };
  })()`);
  assert.equal(loopUi.exists, true, 'the loop line lives in the session card');
  assert.equal(loopUi.live.code, 'live', 'a live race reads live');
  assert.equal(loopUi.live.text, 'loop 3 \u00b7 live', 'the loop line carries the rejoin count and the live state');
  assert.equal(loopUi.live.loops, '3', 'the rejoin count is exposed');
  assert.ok(loopUi.live.cls.includes('ok'), 'live uses the ok tone');
  assert.equal(loopUi.join.code, 'join', 'a scheduled rejoin reads join');
  assert.match(loopUi.join.text, /^loop 3 \u00b7 menu \u00b7 rejoin in \d\.\d s$/, 'the countdown is shown in seconds');
  assert.equal(loopUi.stopped.code, 'halted', 'a halt reads halted');
  assert.equal(loopUi.stopped.text, 'loop 3 \u00b7 stopped: daily budget', 'the stop reason is named');
  assert.ok(loopUi.stopped.cls.includes('bad'), 'a halt uses the bad tone');

  // 10k. Full auto + FPS pill (6.37.0): the loop line leads with fullauto when
  // full auto is on, and the fps line shows the live rate, a short low stretch
  // and the sustained-low backoff.
  const fullUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const prev = { loops: S.loops, halted: S.halted, state: S.state, joinAt: S.joinAt, restartAt: S.restartAt, enabled: CFG.enabled, fullAuto: CFG.fullAuto, fps: S.fps, lowSince: S.lowFpsSince, lowMs: S.lowFpsMs, backoff: S.lagBackoff, lagHold: CFG.lagHoldMs };
    const loopEl = document.querySelector('.sob-loop');
    const fpsEl = document.querySelector('.sob-fpsrow');
    const readLoop = () => ({ text: loopEl ? loopEl.textContent : '', code: loopEl ? loopEl.getAttribute('data-code') : '', full: loopEl ? loopEl.getAttribute('data-full') : '', backoff: loopEl ? loopEl.getAttribute('data-backoff') : '', cls: loopEl ? loopEl.className : '' });
    const readFps = () => ({ text: fpsEl ? fpsEl.textContent : '', code: fpsEl ? fpsEl.getAttribute('data-code') : '', fps: fpsEl ? fpsEl.getAttribute('data-fps') : '', backoff: fpsEl ? fpsEl.getAttribute('data-backoff') : '', cls: fpsEl ? fpsEl.className : '' });
    window.playing = true;
    CFG.fullAuto = true; CFG.enabled = true; S.loops = 2; S.halted = false; S.joinAt = 0; S.restartAt = 0; S.state = 'FEED';
    h.dbg.paint();
    const playing = readLoop();
    window.playing = false;
    S.joinAt = performance.now() + 1200;
    h.dbg.paint();
    const rejoin = readLoop();
    S.joinAt = 0; S.halted = true; S.state = 'DONE';
    h.dbg.paint();
    const stopped = readLoop();
    S.loops = prev.loops; S.halted = prev.halted; S.state = prev.state; S.joinAt = prev.joinAt; S.restartAt = prev.restartAt;
    window.playing = true;
    S.fps = 60; S.lowFpsSince = 0; S.lowFpsMs = 0; S.lagBackoff = false;
    h.dbg.paint();
    const ok = readFps();
    S.fps = 12; S.lowFpsSince = performance.now() - 1200; S.lowFpsMs = 1200;
    h.dbg.paint();
    const low = readFps();
    // the page is young, so a sustained stretch uses a short hold window
    CFG.lagHoldMs = 500; S.lowFpsSince = performance.now() - 1200; S.lowFpsMs = 1200; S.lagBackoff = true;
    h.dbg.paint();
    const lag = readFps();
    S.fps = prev.fps; S.lowFpsSince = prev.lowSince; S.lowFpsMs = prev.lowMs; S.lagBackoff = prev.backoff; CFG.lagHoldMs = prev.lagHold;
    CFG.fullAuto = prev.fullAuto; CFG.enabled = prev.enabled;
    window.playing = false;
    h.dbg.paint();
    return { exists: Boolean(loopEl && fpsEl), playing: playing, rejoin: rejoin, stopped: stopped, ok: ok, low: low, lag: lag };
  })()`);
  assert.equal(fullUi.exists, true, 'the loop line and the fps pill live in the session card');
  assert.equal(fullUi.playing.full, '1', 'the loop line flags full auto');
  assert.equal(fullUi.playing.text, 'fullauto: playing \u00b7 loop 2', 'full auto reads playing with the loop count');
  assert.equal(fullUi.playing.code, 'live');
  assert.equal(fullUi.rejoin.code, 'join');
  assert.match(fullUi.rejoin.text, /^fullauto: rejoin in \d\.\d s \u00b7 loop 2$/, 'full auto shows the rejoin countdown');
  assert.equal(fullUi.stopped.code, 'halted');
  assert.equal(fullUi.stopped.text, 'fullauto: stopped: daily budget \u00b7 loop 2', 'full auto names the stop reason');
  assert.equal(fullUi.ok.code, 'ok');
  assert.equal(fullUi.ok.text, 'fps 60 \u00b7 ok', 'the fps pill shows the live rate');
  assert.equal(fullUi.ok.fps, '60');
  assert.equal(fullUi.low.code, 'low');
  assert.match(fullUi.low.text, /^fps 12 \u00b7 low \d\.\d s$/, 'a short low stretch only warns');
  assert.equal(fullUi.low.backoff, '0');
  assert.equal(fullUi.lag.code, 'lag');
  assert.match(fullUi.lag.text, /^fps 12 \u00b7 lag \d\.\d s \u00b7 backoff x2$/, 'a sustained low stretch arms the backoff');
  assert.equal(fullUi.lag.backoff, '1');
  assert.ok(fullUi.lag.cls.includes('bad'), 'the sustained lag uses the bad tone');

  // 10m. Loop cap slider (6.37.0): the slider sits under the full auto row and
  // stays visible in simple mode; moving it writes CFG.fullAutoMaxLoops and the
  // readout says 'no cap' at 0, '1 loop' at 1.
  const capUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const panel = document.querySelector('.sob-panel');
    const prev = { cap: CFG.fullAutoMaxLoops, loops: S.loops, halted: S.halted, state: S.state, fullAuto: CFG.fullAuto, mode: panel.dataset.mode };
    const el = [...document.querySelectorAll('.sob-slider')].find((r) => /^loop cap/.test(r.textContent.trim()));
    if (!el) return { exists: false };
    const inp = el.querySelector('input[type=range]');
    const val = el.querySelector('.val');
    panel.dataset.mode = 'simple';
    const before = { adv: el.hasAttribute('data-adv'), display: getComputedStyle(el).display, val: val ? val.textContent : '', cap: CFG.fullAutoMaxLoops, min: inp.min, max: inp.max, step: inp.step };
    inp.value = '3'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const three = { val: val ? val.textContent : '', cap: CFG.fullAutoMaxLoops, hit: h.dbg.loopCapReached(3, CFG.fullAutoMaxLoops), miss: h.dbg.loopCapReached(2, CFG.fullAutoMaxLoops) };
    inp.value = '1'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const one = { val: val ? val.textContent : '', cap: CFG.fullAutoMaxLoops };
    inp.value = '0'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const zero = { val: val ? val.textContent : '', cap: CFG.fullAutoMaxLoops, hit: h.dbg.loopCapReached(99, CFG.fullAutoMaxLoops) };
    CFG.fullAutoMaxLoops = prev.cap; CFG.fullAuto = prev.fullAuto; S.loops = prev.loops; S.halted = prev.halted; S.state = prev.state; panel.dataset.mode = prev.mode;
    if (val) val.textContent = h.dbg.loopCapLabel(prev.cap);
    inp.value = String(prev.cap);
    h.dbg.paint();
    return { exists: true, before: before, three: three, one: one, zero: zero };
  })()`);
  assert.equal(capUi.exists, true, 'the loop cap slider lives in the play section');
  assert.equal(capUi.before.adv, false, 'the loop cap slider stays visible in simple mode');
  assert.equal(capUi.before.display, 'block', 'the loop cap slider shows in simple mode');
  assert.equal(capUi.before.max, '50', 'the loop cap slider tops out at 50 runs');
  assert.equal(capUi.three.cap, 3, 'moving the loop cap slider writes CFG.fullAutoMaxLoops');
  assert.equal(capUi.three.val, '3 loops', 'the loop cap readout names the run cap');
  assert.equal(capUi.three.hit, true, 'the cap is reached at the chosen count');
  assert.equal(capUi.three.miss, false, 'the cap is not reached below it');
  assert.equal(capUi.one.val, '1 loop', 'a single run reads 1 loop');
  assert.equal(capUi.zero.val, 'no cap', 'zero reads no cap');
  assert.equal(capUi.zero.hit, false, 'zero never stops the loop');

  // 10l. Full auto starts the first game by itself: sitting on the menu with
  // no live race yet, the real frame loop presses Play Again once.
  const autoStart = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S; const CFG = h.CFG;
    CFG.enabled = true; CFG.fullAuto = true; CFG.autoJoin = true;
    S.halted = false; S.loops = 0; S.wasLive = false; S.joinAt = 0; S.joinTries = 0; S.backoffMs = 0;
    window.slither = null; window.playing = false; window.__plays = 0;
    document.getElementById('playh').style.display = 'block';
    return { fullAuto: CFG.fullAuto, wasLive: S.wasLive };
  })()`);
  assert.equal(autoStart.wasLive, false, 'no live race yet before the full auto start');
  let autoPlays = 0;
  for (let i = 0; i < 40; i += 1) {
    await sleep(200);
    autoPlays = await evaluate(`window.__plays`);
    if (autoPlays > 0) break;
  }
  assert.equal(autoPlays, 1, 'full auto presses Play Again from the menu with no live race first');
  await sleep(250);
  const autoLoop = await evaluate(`(() => { const el = document.querySelector('.sob-loop'); return { text: el ? el.textContent : '', code: el ? el.getAttribute('data-code') : '', loops: el ? el.getAttribute('data-loops') : '', full: el ? el.getAttribute('data-full') : '' }; })()`);
  assert.equal(autoLoop.full, '1');
  assert.equal(autoLoop.loops, '1', 'the auto start counts as one loop');
  assert.match(autoLoop.text, /^fullauto: (playing|menu|rejoin in \d\.\d s) \u00b7 loop 1$/, 'the loop line reads fullauto after the automatic start');
  assert.equal(await evaluate(`window.playing`), true, 'the fixture is live again after the automatic start');

  // 10n. Pace vs best (6.46.0): the session line compares the open run with
  // the best timeline at the same elapsed time, and the two new rows live in
  // simple mode.
  const paceUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S; const CFG = h.CFG;
    const prev = { pace: S.pace, runOpen: S.runOpen, runStartAt: S.runStartAt, size: S.size };
    const line = document.querySelector('.sob-pace');
    const rows = [...document.querySelectorAll('.sob-row')].map((r) => ({
      label: r.textContent.trim(),
      display: getComputedStyle(r).display,
      checked: r.querySelector('input') ? r.querySelector('input').checked : null,
    }));
    const bgRow = rows.find((r) => r.label === 'background play');
    const netRow = rows.find((r) => r.label === 'net guard');
    S.pace = { len: 2000, ms: 20000, pts: [[0, 100], [10000, 1100], [20000, 2000]] };
    S.runOpen = true; S.runStartAt = performance.now() - 10000; S.size = 1500;
    h.dbg.paint();
    const up = { text: line ? line.textContent : '', cls: line ? line.className : '', delta: line ? line.getAttribute('data-delta') : '', best: line ? line.getAttribute('data-best') : '' };
    S.size = 500;
    h.dbg.paint();
    const down = { text: line ? line.textContent : '', cls: line ? line.className : '' };
    S.size = 1100;
    h.dbg.paint();
    const even = { text: line ? line.textContent : '' };
    S.runOpen = false;
    h.dbg.paint();
    const idle = { text: line ? line.textContent : '' };
    S.pace = prev.pace; S.runOpen = prev.runOpen; S.runStartAt = prev.runStartAt; S.size = prev.size;
    h.dbg.paint();
    return { hasLine: Boolean(line), rows: rows.filter((r) => /background play|net guard/.test(r.label)), up: up, down: down, even: even, idle: idle, defaults: { bgPlay: CFG.bgPlay, netGuard: CFG.netGuard } };
  })()`);
  assert.equal(paceUi.hasLine, true, 'the pace line lives in the session card');
  assert.equal(paceUi.rows.length, 2, 'background play and net guard rows exist');
  assert.equal(paceUi.rows[0].label, 'background play');
  assert.equal(paceUi.rows[0].display, 'none', 'background play row is hidden in simple mode');
  assert.equal(paceUi.rows[0].checked, true, 'background play is on by default');
  assert.equal(paceUi.rows[1].label, 'net guard');
  assert.equal(paceUi.rows[1].display, 'none', 'net guard row is hidden in simple mode');
  assert.equal(paceUi.rows[1].checked, true, 'net guard is on by default');
  assert.equal(paceUi.up.text, 'pace +400 vs best');
  assert.match(paceUi.up.cls, /\bup\b/);
  assert.equal(paceUi.up.delta, '400');
  assert.equal(paceUi.up.best, '2000');
  assert.equal(paceUi.down.text, 'pace -600 vs best');
  assert.match(paceUi.down.cls, /\bdown\b/);
  assert.equal(paceUi.even.text, 'pace even');
  assert.equal(paceUi.idle.text, 'pace \u2014');

  // 10o. Background play (6.46.0): a hidden tab pumps the game loop from the
  // worker and ticks the bot; showing the tab stops the pump.
  const bgPure = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const before = window.__oef;
    const ok = h.dbg.bgPump(window);
    return { supported: h.dbg.bgSupported(window), ok: ok, pumped: window.__oef - before, noRaf: window.no_raf };
  })()`);
  assert.equal(bgPure.supported, true, 'the replica exposes the oef loop');
  assert.equal(bgPure.ok, true);
  assert.equal(bgPure.pumped, 1, 'bgPump calls the game loop once');
  assert.equal(bgPure.noRaf, false, 'no_raf is restored after the pump');
  await evaluate(`(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  })()`);
  await sleep(350);
  const hiddenUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    return { oef: window.__oef, frames: h.S.bgFrames, at: h.S.bgAt };
  })()`);
  assert.ok(hiddenUi.oef >= 2, 'the hidden tab pumps the game loop: ' + hiddenUi.oef);
  assert.ok(hiddenUi.frames > 0, 'the hidden tab counts pumped frames: ' + hiddenUi.frames);
  assert.ok(hiddenUi.at > 0, 'the last pump time is recorded');
  await evaluate(`(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  })()`);
  await sleep(200);
  const afterShow = await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; return h.S.bgFrames; })()`);
  await sleep(200);
  const afterShow2 = await evaluate(`(() => { const h = document[Symbol.for('f7a2')]; return h.S.bgFrames; })()`);
  assert.equal(afterShow2, afterShow, 'showing the tab stops the background pump');
  const bgPill = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    h.dbg.paint();
    const el = [...document.querySelectorAll('.sob-diag span')].find((s) => /^bg play/.test(s.textContent));
    return el ? { display: el.style.display, text: el.textContent, cls: el.className } : null;
  })()`);
  assert.ok(bgPill, 'the bg play pill exists');
  assert.notEqual(bgPill.display, 'none', 'the bg play pill shows right after a hidden stretch');
  assert.match(bgPill.text, /^bg play \u00b7 \d+$/);

  // 10p. Net guard (6.46.0): a quiet game socket grows the pad and shows the
  // net guard pill; a fresh message clears it after the hold.
  const netUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const selfPts = [];
    for (let i = 0; i < 20; i += 1) selfPts.push({ xx: 4000 - i * 8, yy: 4000, r: 14 });
    window.slither = { xx: 4000, yy: 4000, sc: 1, sct: 20, wang: 0, pts: selfPts };
    window.slithers = [window.slither];
    window.playing = true;
    window.foods_c = window.foods ? window.foods.length : 0;
    const listeners = {};
    window.ws = {
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
      emit(type) { (listeners[type] || []).slice().forEach((fn) => fn({ type: type })); },
    };
    h.dbg.tick();
    const hooked = S.wsRef === window.ws && S.wsAt > 0;
    S.wsAt = performance.now() - 1000;
    S.alive = true; S.lastMove = performance.now(); S.runStartAt = performance.now();
    S.lagging = false;
    h.dbg.tick();
    const lag = { on: S.netLag, until: S.netUntil };
    const padLag = h.dbg.ownPad();
    h.dbg.paint();
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'net guard');
    const pillOn = pill ? { display: pill.style.display, cls: pill.className } : null;
    S.netLag = false;
    const padBase = h.dbg.ownPad();
    S.netLag = true;
    S.netUntil = performance.now() - 1;
    window.ws.emit('message');
    S.lastMove = performance.now();
    h.dbg.tick();
    const cleared = { on: S.netLag };
    h.dbg.paint();
    const pillOff = pill ? pill.style.display : 'missing';
    window.ws = null;
    S.wsRef = null; S.wsAt = 0; S.netLag = false; S.netUntil = 0;
    return { hooked: hooked, lag: lag, padLag: padLag, padBase: padBase, pillOn: pillOn, cleared: cleared, pillOff: pillOff };
  })()`);
  assert.equal(netUi.hooked, true, 'the game socket is hooked for net guard');
  assert.equal(netUi.lag.on, true, 'one second of socket silence arms the net guard');
  assert.ok(netUi.lag.until > 0, 'the hold window is set');
  assert.ok(netUi.padLag > netUi.padBase * 1.2 && netUi.padLag < netUi.padBase * 1.3, 'the net guard grows the pad about a quarter');
  assert.ok(netUi.pillOn, 'the net guard pill exists');
  assert.notEqual(netUi.pillOn.display, 'none');
  assert.equal(netUi.pillOn.cls, 'warn');
  assert.equal(netUi.cleared.on, false, 'a fresh socket message clears the guard after the hold');
  assert.equal(netUi.pillOff, 'none');

  // 10q. Auto reconnect (6.48.0): a socket close while live schedules the
  // game connect() again, the pill shows the wait and the try, and a live
  // game clears the state.
  const recUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S; const CFG = h.CFG;
    const prev = {
      ws: window.ws, connect: window.connect, playing: window.playing, connected: window.connected,
      connecting: window.connecting, dead_mtm: window.dead_mtm, wsRef: S.wsRef, wsLive: S.wsLive,
      wsClosed: S.wsClosed, reconnectAt: S.reconnectAt, reconnectTries: S.reconnectTries,
      reconnectWindowAt: S.reconnectWindowAt, reconnectDoneAt: S.reconnectDoneAt,
      reconnectGaveUp: S.reconnectGaveUp, reconnectBack: S.reconnectBack, autoReconnect: CFG.autoReconnect,
      enabled: CFG.enabled, halted: S.halted, wasLive: S.wasLive,
    };
    const listeners = {};
    const ws = {
      readyState: 1,
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
      emit(type) { (listeners[type] || []).slice().forEach((fn) => fn({ type: type })); },
    };
    const playBtn = document.getElementById('btn-play');
    const prevDisabled = playBtn ? playBtn.disabled : null;
    if (playBtn) playBtn.disabled = true;
    window.ws = ws;
    window.playing = true; window.connected = true; window.connecting = false; window.dead_mtm = -1;
    window.__connects = 0;
    window.connect = function () { window.__connects += 1; window.connecting = true; };
    S.wasLive = true; S.wsRef = null; S.wsLive = false; S.wsClosed = false;
    S.reconnectAt = 0; S.reconnectTries = 0; S.reconnectWindowAt = 0; S.reconnectDoneAt = 0;
    S.reconnectGaveUp = false; S.reconnectBack = false;
    CFG.enabled = true; CFG.autoReconnect = true; CFG.fullAuto = true; S.halted = false;
    h.dbg.tick();
    const hooked = S.wsRef === ws && S.wsLive === true;
    window.playing = false; window.connected = false; window.connecting = false; window.dead_mtm = -1; ws.readyState = 3;
    ws.emit('close');
    h.dbg.tick();
    const scheduled = { at: S.reconnectAt, closed: S.wsClosed, tries: S.reconnectTries, connects: window.__connects };
    h.dbg.paint();
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => /^reconnect/.test(s.textContent));
    const pillWait = pill ? { display: pill.style.display, text: pill.textContent, cls: pill.className } : null;
    S.reconnectAt = performance.now() - 1;
    h.dbg.tick();
    const called = { connects: window.__connects, tries: S.reconnectTries, doneAt: S.reconnectDoneAt, closed: S.wsClosed };
    h.dbg.paint();
    const pillTry = pill ? { display: pill.style.display, text: pill.textContent, cls: pill.className } : null;
    const ws2 = { readyState: 1, addEventListener() {}, removeEventListener() {} };
    window.ws = ws2; window.playing = true; window.connected = true; window.connecting = false;
    h.dbg.tick();
    const back = { tries: S.reconnectTries, gaveUp: S.reconnectGaveUp, closed: S.wsClosed, live: S.wsLive };
    h.dbg.paint();
    const pillOff = pill ? pill.style.display : 'missing';
    window.ws = prev.ws; window.connect = prev.connect; window.playing = prev.playing;
    window.connected = prev.connected; window.connecting = prev.connecting; window.dead_mtm = prev.dead_mtm;
    S.wsRef = prev.wsRef; S.wsLive = prev.wsLive; S.wsClosed = prev.wsClosed;
    S.reconnectAt = prev.reconnectAt; S.reconnectTries = prev.reconnectTries;
    S.reconnectWindowAt = prev.reconnectWindowAt; S.reconnectDoneAt = prev.reconnectDoneAt;
    S.reconnectGaveUp = prev.reconnectGaveUp; S.reconnectBack = prev.reconnectBack;
    CFG.autoReconnect = prev.autoReconnect; CFG.enabled = prev.enabled; S.halted = prev.halted; S.wasLive = prev.wasLive;
    if (playBtn) playBtn.disabled = prevDisabled;
    return { hooked, scheduled, pillWait, called, pillTry, back, pillOff };
  })()`);
  assert.equal(recUi.hooked, true, 'the live socket is hooked');
  assert.equal(recUi.scheduled.closed, true, 'the close event marks the socket closed');
  assert.ok(recUi.scheduled.at > 0, 'a reconnect wait is armed');
  assert.equal(recUi.scheduled.connects, 0, 'connect is not called at once');
  assert.ok(recUi.pillWait, 'the reconnect pill exists');
  assert.notEqual(recUi.pillWait.display, 'none');
  assert.match(recUi.pillWait.text, /^reconnect in \d\.\d s$/);
  assert.equal(recUi.pillWait.cls, 'warn');
  assert.equal(recUi.called.connects, 1, 'connect() is called when the wait ends');
  assert.equal(recUi.called.tries, 1);
  assert.equal(recUi.pillTry.text, 'reconnect try 1');
  assert.equal(recUi.back.tries, 0, 'a live game resets the try count');
  assert.equal(recUi.back.gaveUp, false);
  assert.equal(recUi.back.live, true);
  assert.equal(recUi.pillOff, 'none', 'the pill hides once the game is live');

  // 10r. Keep awake (6.48.0): the row requests a screen wake lock while the
  // bot runs, shows the awake pill and releases it when turned off.
  const wakeUi = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const prev = { keepAwake: CFG.keepAwake, enabled: CFG.enabled, halted: S.halted };
    let requests = 0; let releases = 0; let lastType = '';
    const sentinel = {
      released: false,
      release() { this.released = true; releases += 1; },
      addEventListener() {},
    };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: function (type) { requests += 1; lastType = type; return Promise.resolve(sentinel); } },
    });
    CFG.enabled = true; S.halted = false; CFG.keepAwake = true;
    h.dbg.paint();
    await Promise.resolve(); await Promise.resolve();
    h.dbg.paint();
    const pill = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'awake');
    const on = {
      requests, type: lastType, held: h.dbg.wakeHeld(), state: h.dbg.wakeState().code,
      pill: pill ? { display: pill.style.display, cls: pill.className } : null,
    };
    CFG.keepAwake = false;
    h.dbg.paint();
    const off = {
      releases, held: h.dbg.wakeHeld(), state: h.dbg.wakeState().code,
      pill: pill ? pill.style.display : 'missing',
    };
    delete navigator.wakeLock;
    CFG.keepAwake = prev.keepAwake; CFG.enabled = prev.enabled; S.halted = prev.halted;
    h.dbg.paint();
    return { on, off };
  })()`);
  assert.equal(wakeUi.on.requests, 1, 'one screen wake lock request');
  assert.equal(wakeUi.on.type, 'screen');
  assert.equal(wakeUi.on.held, true, 'the wake lock is held');
  assert.equal(wakeUi.on.state, 'on');
  assert.ok(wakeUi.on.pill, 'the awake pill exists');
  assert.notEqual(wakeUi.on.pill.display, 'none');
  assert.equal(wakeUi.on.pill.cls, 'ok');
  assert.equal(wakeUi.off.releases, 1, 'turning keep awake off releases the lock');
  assert.equal(wakeUi.off.held, false);
  assert.equal(wakeUi.off.state, 'off');
  assert.equal(wakeUi.off.pill, 'none');

  // 10s. Review fixes and zoom (6.49.0): the stats strip toggle keeps the HUD
  // and radar visible, the zoom slider sets the game scale and restores it,
  // and a script error is caught and shown in the diagnostics row.
  const fixUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const prev = { stats: CFG.stats, radar: CFG.radar, zoom: CFG.zoom, gsc: window.gsc, desired: window.desired_gsc };
    const hud = document.querySelector('.sob-hud');
    const radar = document.querySelector('.sob-radar');
    const stats = document.querySelector('.sob-stats');
    CFG.stats = true; CFG.radar = true;
    h.dbg.paint();
    const hide = stats.querySelector('.sob-stats-x');
    hide.click();
    const stripOff = {
      stats: stats.style.display,
      hud: hud.style.display,
      radar: radar.style.display,
      cfgStats: CFG.stats,
    };
    CFG.stats = true;
    h.dbg.paint();
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /^stats strip$/i.test(r.textContent.trim()));
    const box = row.querySelector('input');
    box.checked = true;
    box.click();
    const rowOff = { stats: stats.style.display, hud: hud.style.display, radar: radar.style.display, cfgStats: CFG.stats };
    box.click();
    const rowOn = { stats: stats.style.display, hud: hud.style.display, radar: radar.style.display, cfgStats: CFG.stats };
    const zoomBase = h.dbg.gameZoom(window);
    CFG.zoom = 0.8;
    h.dbg.applyZoom();
    const zoomOut = { gsc: window.gsc, desired: window.desired_gsc, base: zoomBase };
    CFG.zoom = 1;
    h.dbg.applyZoom();
    const zoomBack = { gsc: window.gsc, desired: window.desired_gsc, base: zoomBase };
    const desc = Object.getOwnPropertyDescriptor(window, 'slither');
    Object.defineProperty(window, 'slither', { configurable: true, get() { throw new Error('e2e boom'); } });
    let threw = false;
    try { h.dbg.safeTick(); } catch (e) { threw = true; }
    if (desc) Object.defineProperty(window, 'slither', desc); else delete window.slither;
    h.dbg.paint();
    const errPill = [...document.querySelectorAll('.sob-diag span')].find((s) => /^script error/.test(s.textContent));
    const err = {
      threw,
      count: S.errCount,
      last: S.lastErr,
      pill: errPill ? { display: errPill.style.display, text: errPill.textContent, cls: errPill.className } : null,
    };
    S.errCount = 0; S.lastErr = ''; S.errAt = 0;
    CFG.stats = prev.stats; CFG.zoom = prev.zoom; S.zoomApplied = false;
    if (prev.gsc === undefined) delete window.gsc; else window.gsc = prev.gsc;
    if (prev.desired === undefined) delete window.desired_gsc; else window.desired_gsc = prev.desired;
    const radarRow = [...document.querySelectorAll('.sob-row')].find((r) => /^radar$/i.test(r.textContent.trim()));
    const radarBox = radarRow.querySelector('input');
    radarBox.checked = !!prev.radar;
    radarBox.dispatchEvent(new Event('change', { bubbles: true }));
    h.dbg.paint();
    return { stripOff, rowOff, rowOn, zoomOut, zoomBack, err };
  })()`);
  assert.equal(fixUi.stripOff.cfgStats, false);
  assert.equal(fixUi.stripOff.stats, 'none', 'the stats strip hides');
  assert.equal(fixUi.stripOff.hud, 'block', 'the HUD stays visible');
  assert.equal(fixUi.stripOff.radar, 'block', 'the radar stays visible');
  assert.equal(fixUi.rowOff.cfgStats, false);
  assert.equal(fixUi.rowOff.stats, 'none');
  assert.equal(fixUi.rowOff.hud, 'block');
  assert.equal(fixUi.rowOff.radar, 'block');
  assert.equal(fixUi.rowOn.cfgStats, true);
  assert.equal(fixUi.rowOn.stats, 'flex');
  assert.ok(Math.abs(fixUi.zoomOut.gsc - 0.8 * fixUi.zoomOut.base) < 1e-4, 'zoom sets the game scale relative to the game zoom');
  assert.ok(Math.abs(fixUi.zoomOut.desired - 0.8 * fixUi.zoomOut.base) < 1e-4);
  assert.ok(Math.abs(fixUi.zoomBack.gsc - fixUi.zoomBack.base) < 1e-9, 'zoom 1 snaps back to the game zoom');
  assert.ok(Math.abs(fixUi.zoomBack.desired - fixUi.zoomBack.base) < 1e-9);
  assert.equal(fixUi.err.threw, false, 'a tick error is caught');
  assert.equal(fixUi.err.count, 1);
  assert.match(fixUi.err.last, /^tick: e2e boom/);
  assert.ok(fixUi.err.pill, 'the script error pill exists');
  assert.notEqual(fixUi.err.pill.display, 'none');
  assert.equal(fixUi.err.pill.text, 'script error \u00b7 1');
  assert.equal(fixUi.err.pill.cls, 'bad');

  // 9. Radar row click: saved off comes back off, first click turns it on,
  // second click turns it off again.
  const clickRadar = `(() => {
    const row = [...document.querySelectorAll('.sob-row')].find((r) => /^radar$/i.test(r.textContent.trim()));
    row.querySelector('input').click();
  })()`;
  await evaluate(clickRadar);
  await sleep(150);
  const on = await evaluate(`getComputedStyle(document.querySelector('.sob-radar')).display`);
  assert.equal(on, 'block', 'the Radar row brings the canvas back');
  await evaluate(clickRadar);
  await sleep(150);
  const off = await evaluate(`getComputedStyle(document.querySelector('.sob-radar')).display`);
  assert.equal(off, 'none', 'the Radar row hides the canvas');

  // 10t. Zoom controls, screenshot, server pill, HUD toggle, join countdown and
  // break timer (6.50.0). The screenshot uses a stub canvas and anchor so no
  // file is written to the disk.
  const toolsUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const prev = {
      zoom: CFG.zoom, wheelZoom: CFG.wheelZoom, smooth: CFG.smoothZoom, hud: CFG.hud, breaks: CFG.breaks, preset: CFG.preset,
      playing: window.playing, bso: window.bso, joinAt: S.joinAt, restartAt: S.restartAt,
      wasLive: S.wasLive, fullAuto: CFG.fullAuto, autoJoin: CFG.autoJoin, autoRestart: CFG.autoRestart,
      enabled: CFG.enabled, halted: S.halted, sessionEnd: S.sessionEnd, sessionStart: S.sessionStart,
      breakUntil: S.breakUntil, state: S.state, kind: S.kind, playedMs: S.playedMs,
      gsc: window.gsc, desired: window.desired_gsc, sess: localStorage.getItem('sl.sess'),
    };
    const diag = document.querySelector('.sob-diag');
    const hud = document.querySelector('.sob-hud');
    const stats = document.querySelector('.sob-stats');
    const panel = document.querySelector('.sob-panel');
    const pill = (re) => [...diag.querySelectorAll('span')].find((s) => re.test(s.textContent));
    const wheelBase = h.dbg.gameZoom(window);
    CFG.zoom = 1; CFG.wheelZoom = true; CFG.smoothZoom = false; S.zoomApplied = false;
    document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    h.dbg.applyZoom();
    const wheelIn = { zoom: CFG.zoom, gsc: window.gsc, desired: window.desired_gsc, base: wheelBase };
    document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    h.dbg.applyZoom();
    const wheelOut = { zoom: CFG.zoom, gsc: window.gsc, base: wheelBase };
    panel.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    const wheelPanel = CFG.zoom;
    const key = (k, target) => (target || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key('z');
    const keyIn = CFG.zoom;
    key('x');
    const keyOut = CFG.zoom;
    key('z'); key('z');
    key('c');
    const keyReset = CFG.zoom;
    const box = document.querySelector('.sob-io');
    const boostBefore = CFG.boost;
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true, cancelable: true }));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'F9', bubbles: true, cancelable: true }));
    const typing = { zoom: CFG.zoom, boost: CFG.boost, boostBefore };
    CFG.zoom = 0.8; h.dbg.applyZoom(); h.dbg.paint();
    const zPill = pill(/^zoom /);
    const zoomPill = zPill ? { text: zPill.textContent, display: zPill.style.display } : null;
    CFG.zoom = 1; h.dbg.applyZoom(); h.dbg.paint();
    const zPillOff = pill(/^zoom /);
    const origMc = window.mc;
    const origCreate = document.createElement.bind(document);
    let shotAnchor = null;
    window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (String(tag).toLowerCase() === 'a') el.click = function () { shotAnchor = el; };
      return el;
    };
    const shotOk = h.dbg.takeScreenshot();
    const shot = { ok: shotOk, name: shotAnchor ? shotAnchor.download : '', href: shotAnchor ? shotAnchor.href : '' };
    window.mc = { toDataURL: () => { throw new Error('tainted'); } };
    const shotFail = h.dbg.takeScreenshot();
    window.mc = origMc;
    document.createElement = origCreate;
    window.bso = { ip: '1.2.3.4', po: '443' };
    h.dbg.paint();
    const sPill = pill(/^server /);
    const serverOn = sPill ? { text: sPill.textContent, display: sPill.style.display } : null;
    delete window.bso;
    h.dbg.paint();
    const sPillOff = pill(/^server /);
    const hudRow = [...document.querySelectorAll('.sob-row')].find((r) => /^hud$/i.test(r.textContent.trim()));
    const hudBox = hudRow.querySelector('input');
    hudBox.click();
    const hudOff = { hud: hud.style.display, stats: stats.style.display, cfg: CFG.hud };
    hudBox.click();
    const hudOn = { hud: hud.style.display, stats: stats.style.display, cfg: CFG.hud };
    window.playing = false; window.connecting = false;
    CFG.enabled = true; CFG.fullAuto = true; CFG.autoJoin = true; CFG.autoRestart = true; S.halted = false; S.wasLive = false;
    S.joinAt = performance.now() + 2000; S.restartAt = 0;
    h.dbg.paint();
    const joinPill = pill(/^game /);
    const joinText = joinPill ? joinPill.textContent : '';
    S.joinAt = 0; S.restartAt = performance.now() + 1500;
    h.dbg.paint();
    const restartText = joinPill ? joinPill.textContent : '';
    S.joinAt = 0; S.restartAt = 0;
    localStorage.removeItem('sl.sess');
    S.playedMs = 0;
    CFG.breaks = false;
    S.sessionStart = Date.now(); S.sessionEnd = Date.now() - 1000; S.breakUntil = 0; S.state = 'FEED'; S.kind = 'on';
    const breakOff = h.dbg.humanTick(performance.now(), 0.016);
    const breakOffState = S.state;
    CFG.breaks = true;
    S.sessionStart = Date.now(); S.sessionEnd = Date.now() - 1000; S.breakUntil = 0;
    const breakOn = h.dbg.humanTick(performance.now(), 0.016);
    const breakOnState = S.state;
    CFG.breaks = false;
    const breakResume = h.dbg.humanTick(performance.now(), 0.016);
    const breakResumeUntil = S.breakUntil;
    CFG.zoom = prev.zoom; CFG.wheelZoom = prev.wheelZoom; CFG.smoothZoom = prev.smooth; CFG.hud = prev.hud; CFG.breaks = prev.breaks; CFG.preset = prev.preset;
    CFG.fullAuto = prev.fullAuto; CFG.autoJoin = prev.autoJoin; CFG.autoRestart = prev.autoRestart; CFG.enabled = prev.enabled;
    S.halted = prev.halted; S.joinAt = prev.joinAt; S.restartAt = prev.restartAt; S.wasLive = prev.wasLive;
    S.sessionEnd = prev.sessionEnd; S.sessionStart = prev.sessionStart; S.breakUntil = prev.breakUntil;
    S.state = prev.state; S.kind = prev.kind; S.playedMs = prev.playedMs;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.sess === null) localStorage.removeItem('sl.sess'); else localStorage.setItem('sl.sess', prev.sess);
    S.zoomApplied = false;
    if (prev.gsc === undefined) delete window.gsc; else window.gsc = prev.gsc;
    if (prev.desired === undefined) delete window.desired_gsc; else window.desired_gsc = prev.desired;
    h.save();
    h.dbg.paint();
    return { wheelIn, wheelOut, wheelPanel, keyIn, keyOut, keyReset, typing, zoomPill, zPillOff: zPillOff ? zPillOff.style.display : '', shot, shotFail, serverOn, sPillOff: sPillOff ? sPillOff.style.display : '', hudOff, hudOn, joinText, restartText, breakOff, breakOffState, breakOn, breakOnState, breakResume, breakResumeUntil };
  })()`);
  assert.equal(toolsUi.wheelIn.zoom, 1.05, 'wheel up zooms in');
  assert.ok(Math.abs(toolsUi.wheelIn.gsc - 1.05 * toolsUi.wheelIn.base) < 1e-4);
  assert.ok(Math.abs(toolsUi.wheelIn.desired - 1.05 * toolsUi.wheelIn.base) < 1e-4);
  assert.equal(toolsUi.wheelOut.zoom, 1, 'wheel down zooms out');
  assert.ok(Math.abs(toolsUi.wheelOut.gsc - toolsUi.wheelOut.base) < 1e-9);
  assert.equal(toolsUi.wheelPanel, 1, 'the wheel over the panel is ignored');
  assert.equal(toolsUi.keyIn, 1.05, 'z zooms in');
  assert.equal(toolsUi.keyOut, 1, 'x zooms out');
  assert.equal(toolsUi.keyReset, 1, 'c resets the zoom');
  assert.equal(toolsUi.typing.zoom, 1, 'typing in the config box ignores zoom keys');
  assert.equal(toolsUi.typing.boost, toolsUi.typing.boostBefore, 'typing in the config box ignores F9');
  assert.equal(toolsUi.zoomPill.text, 'zoom 0.80x');
  assert.notEqual(toolsUi.zoomPill.display, 'none');
  assert.equal(toolsUi.zPillOff, 'none');
  assert.equal(toolsUi.shot.ok, true, 'the screenshot captures the canvas');
  assert.match(toolsUi.shot.name, /^slither-\d+\.png$/);
  assert.equal(toolsUi.shot.href, 'data:image/png;base64,AA==');
  assert.equal(toolsUi.shotFail, false, 'a tainted canvas fails closed');
  assert.equal(toolsUi.serverOn.text, 'server 1.2.3.4:443');
  assert.notEqual(toolsUi.serverOn.display, 'none');
  assert.equal(toolsUi.sPillOff, 'none');
  assert.equal(toolsUi.hudOff.cfg, false);
  assert.equal(toolsUi.hudOff.hud, 'none', 'the HUD row hides the HUD');
  assert.equal(toolsUi.hudOff.stats, 'flex', 'the stats strip stays');
  assert.equal(toolsUi.hudOn.cfg, true);
  assert.equal(toolsUi.hudOn.hud, 'block');
  assert.equal(toolsUi.hudOn.stats, 'flex');
  assert.match(toolsUi.joinText, /^game menu \u00b7 join \d\.\ds$/, 'full auto first join shows the countdown');
  assert.match(toolsUi.restartText, /^game menu \u00b7 join \d\.\ds$/, 'auto restart shows the countdown');
  assert.equal(toolsUi.breakOff, true, 'breaks off keeps the bot running');
  assert.notEqual(toolsUi.breakOffState, 'BREAK');
  assert.equal(toolsUi.breakOn, false, 'breaks on takes a break');
  assert.equal(toolsUi.breakOnState, 'BREAK');
  assert.equal(toolsUi.breakResume, true, 'turning breaks off ends a live break');
  assert.equal(toolsUi.breakResumeUntil, 0);

  // 10u. Server picker, skin controls, shot on death, zoom preset and key
  // repeat (6.51.0). The screenshot uses a stub canvas and anchor so no file
  // is written to the disk.
  const pickUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const prev = {
      sos: window.sos, bso: window.bso, playing: window.playing, connecting: window.connecting,
      forceOnce: window.forceOnce, forceServer: window.forceServer, connect: window.connect,
      setSkin: window.setSkin, maxSkin: window.max_skin_cv, gw: window.gw2k16, slither: window.slither,
      rcv: window.slither ? window.slither.rcv : undefined,
      forcing: window.forcing, fobso: window.fobso,
      preset: CFG.preset, zoom: CFG.zoom, autoShot: CFG.autoShot, skinRandom: CFG.skinRandom,
      enabled: CFG.enabled, boost: CFG.boost, forcedServer: S.forcedServer, skinRolled: S.skinRolled,
      runOpen: S.runOpen, runStartAt: S.runStartAt, peak: S.peak, runs: S.runs, lastRun: S.lastRun,
      lastRunMs: S.lastRunMs, bestRun: S.bestRun, runsLog: S.runsLog.slice(), life: JSON.parse(JSON.stringify(S.life)),
      daily: JSON.parse(JSON.stringify(S.daily)), pace: JSON.parse(JSON.stringify(S.pace)), pacePts: S.pacePts.slice(),
      tiltStreak: S.tiltStreak, halted: S.halted, state: S.state, kind: S.kind, deathSpot: S.deathSpot,
      mc: window.mc, runsStore: localStorage.getItem('sl.runs'), lifeStore: localStorage.getItem('sl.life'),
      dailyStore: localStorage.getItem('sl.daily'), paceStore: localStorage.getItem('sl.pace'),
      snakercv: localStorage.getItem('snakercv'), wantCustom: localStorage.getItem('want_custom_skin'),
    };
    const once = [];
    window.forceOnce = (ip, po, aa) => { once.push([ip, po, aa]); window.forcing = true; window.fobso = { ip: ip, po: po }; };
    window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
    ];
    window.bso = { ip: '1.2.3.4', po: '443' };
    window.playing = true;
    h.dbg.refreshServerList(true);
    h.dbg.paint();
    const box = document.querySelector('.sob-srv-box');
    const srvBtns = box ? [...box.querySelectorAll('.sob-srv')] : [];
    const list = srvBtns.map((b) => b.textContent);
    const nowLine = document.querySelector('.sob-server-now');
    const skinLine = document.querySelector('.sob-skin-now');
    const serverOn = nowLine ? nowLine.textContent : '';
    srvBtns[1].click();
    const liveJoin = { once: once.slice(), forced: S.forcedServer };
    window.playing = false;
    delete window.bso;
    h.dbg.paint();
    const forcedLine = nowLine ? nowLine.textContent : '';
    const autoBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'auto');
    autoBtn.click();
    const autoLine = nowLine ? nowLine.textContent : '';
    const autoState = { forcing: window.forcing, fobso: window.fobso, forced: S.forcedServer };
    const input = document.querySelector('.sob-srv-input');
    const joinBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'join');
    input.value = '9.9.9.9:443';
    window.playing = true;
    joinBtn.click();
    const customJoin = { once: once.slice(), forced: S.forcedServer };
    input.value = 'bad';
    joinBtn.click();
    const badSaved = document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '';
    const badCount = once.length;
    autoBtn.click();
    window.playing = prev.playing;
    const skinCalls = [];
    window.max_skin_cv = 64;
    window.gw2k16 = false;
    window.setSkin = (self, cv, ca) => { skinCalls.push([cv, ca]); self.rcv = cv; };
    window.slither = window.slither || {};
    window.slither.rcv = 41;
    const nextBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'next skin');
    nextBtn.click();
    const skinNext = { rcv: window.slither.rcv, saved: localStorage.getItem('snakercv'), line: skinLine ? skinLine.textContent : '', calls: skinCalls.slice() };
    window.slither.rcv = 64;
    nextBtn.click();
    const skinWrap = window.slither.rcv;
    const skinRow = [...document.querySelectorAll('.sob-row')].find((r) => /^random skin$/i.test(r.textContent.trim()));
    const skinBox = skinRow.querySelector('input');
    skinBox.click();
    const skinOn = CFG.skinRandom;
    skinBox.click();
    const skinOff = CFG.skinRandom;
    const shotRow = [...document.querySelectorAll('.sob-row')].find((r) => /^shot on death$/i.test(r.textContent.trim()));
    const shotBox = shotRow.querySelector('input');
    shotBox.click();
    const shotOn = CFG.autoShot;
    const origMc = window.mc;
    const origCreate = document.createElement.bind(document);
    let shotAnchor = null;
    window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (String(tag).toLowerCase() === 'a') el.click = function () { shotAnchor = el; };
      return el;
    };
    S.runOpen = true; S.runStartAt = 0; S.peak = 500;
    h.dbg.finishRun(performance.now(), 'enemy');
    const autoShot = { name: shotAnchor ? shotAnchor.download : '', href: shotAnchor ? shotAnchor.href : '' };
    shotBox.click();
    const shotOff = CFG.autoShot;
    window.mc = origMc;
    document.createElement = origCreate;
    CFG.preset = 'normal'; CFG.zoom = 1;
    h.dbg.setZoom(0.85);
    const zoomPreset = CFG.preset;
    h.dbg.resetZoom();
    const zoomResetPreset = CFG.preset;
    CFG.enabled = true; CFG.boost = true;
    const key = (k, repeat) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, repeat: !!repeat, bubbles: true, cancelable: true }));
    key('F8', true);
    const heldF8 = CFG.enabled;
    key('F9', true);
    const heldF9 = CFG.boost;
    key('F8', false);
    const freshF8 = CFG.enabled;
    key('F9', false);
    const freshF9 = CFG.boost;
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.connecting === undefined) delete window.connecting; else window.connecting = prev.connecting;
    if (prev.forceOnce === undefined) delete window.forceOnce; else window.forceOnce = prev.forceOnce;
    if (prev.forceServer === undefined) delete window.forceServer; else window.forceServer = prev.forceServer;
    if (prev.connect === undefined) delete window.connect; else window.connect = prev.connect;
    if (prev.setSkin === undefined) delete window.setSkin; else window.setSkin = prev.setSkin;
    if (prev.maxSkin === undefined) delete window.max_skin_cv; else window.max_skin_cv = prev.maxSkin;
    if (prev.gw === undefined) delete window.gw2k16; else window.gw2k16 = prev.gw;
    if (prev.slither === undefined) delete window.slither; else { window.slither = prev.slither; if (prev.rcv !== undefined) window.slither.rcv = prev.rcv; }
    if (prev.mc === undefined) delete window.mc; else window.mc = prev.mc;
    window.forcing = prev.forcing; window.fobso = prev.fobso;
    CFG.preset = prev.preset; CFG.zoom = prev.zoom; CFG.autoShot = prev.autoShot; CFG.skinRandom = prev.skinRandom;
    CFG.enabled = prev.enabled; CFG.boost = prev.boost;
    S.forcedServer = prev.forcedServer; S.skinRolled = prev.skinRolled;
    S.runOpen = prev.runOpen; S.runStartAt = prev.runStartAt; S.peak = prev.peak; S.runs = prev.runs;
    S.lastRun = prev.lastRun; S.lastRunMs = prev.lastRunMs; S.bestRun = prev.bestRun; S.runsLog = prev.runsLog;
    S.life = prev.life; S.daily = prev.daily; S.pace = prev.pace; S.pacePts = prev.pacePts;
    S.tiltStreak = prev.tiltStreak; S.halted = prev.halted; S.state = prev.state; S.kind = prev.kind; S.deathSpot = prev.deathSpot;
    if (prev.runsStore === null) localStorage.removeItem('sl.runs'); else localStorage.setItem('sl.runs', prev.runsStore);
    if (prev.lifeStore === null) localStorage.removeItem('sl.life'); else localStorage.setItem('sl.life', prev.lifeStore);
    if (prev.dailyStore === null) localStorage.removeItem('sl.daily'); else localStorage.setItem('sl.daily', prev.dailyStore);
    if (prev.paceStore === null) localStorage.removeItem('sl.pace'); else localStorage.setItem('sl.pace', prev.paceStore);
    if (prev.snakercv === null) localStorage.removeItem('snakercv'); else localStorage.setItem('snakercv', prev.snakercv);
    if (prev.wantCustom === null) localStorage.removeItem('want_custom_skin'); else localStorage.setItem('want_custom_skin', prev.wantCustom);
    h.save();
    h.dbg.paint();
    return { list, serverOn, liveJoin, forcedLine, autoLine, autoState, customJoin, badSaved, badCount, skinNext, skinWrap, skinOn, skinOff, shotOn, shotOff, autoShot, zoomPreset, zoomResetPreset, heldF8, heldF9, freshF8, freshF9 };
  })()`);
  assert.equal(pickUi.list.length, 2, 'two servers are listed');
  assert.match(pickUi.list[0], /1\.2\.3\.4:443.*42ms.*120/, 'the best server shows ping and players');
  assert.equal(pickUi.serverOn, 'server 1.2.3.4:443');
  assert.deepEqual(pickUi.liveJoin.once, [['5.6.7.8', 444, null]], 'a live join forces the server');
  assert.equal(pickUi.liveJoin.forced, '5.6.7.8:444');
  assert.equal(pickUi.forcedLine, 'server set 5.6.7.8:444 \u00b7 next join');
  assert.equal(pickUi.autoLine, 'server auto');
  assert.equal(pickUi.autoState.forcing, false);
  assert.equal(pickUi.autoState.fobso, null);
  assert.equal(pickUi.autoState.forced, '');
  assert.deepEqual(pickUi.customJoin.once[1], ['9.9.9.9', 443, null], 'the custom box joins ip:port');
  assert.equal(pickUi.customJoin.forced, '9.9.9.9:443');
  assert.equal(pickUi.badSaved, 'bad server', 'junk input says bad server');
  assert.equal(pickUi.badCount, 2, 'junk input does not call forceOnce');
  assert.equal(pickUi.skinNext.rcv, 43, 'next skin skips 42');
  assert.equal(pickUi.skinNext.saved, '43');
  assert.equal(pickUi.skinNext.line, 'skin 43');
  assert.deepEqual(pickUi.skinNext.calls, [[43, null]]);
  assert.equal(pickUi.skinWrap, 0, 'the last skin wraps to 0');
  assert.equal(pickUi.skinOn, true, 'random skin turns on');
  assert.equal(pickUi.skinOff, false, 'random skin turns off');
  assert.equal(pickUi.shotOn, true, 'shot on death turns on');
  assert.equal(pickUi.shotOff, false, 'shot on death turns off');
  assert.match(pickUi.autoShot.name, /^slither-\d+\.png$/, 'a death saves a PNG');
  assert.equal(pickUi.autoShot.href, 'data:image/png;base64,AA==');
  assert.equal(pickUi.zoomPreset, 'normal', 'zoom keeps the play preset');
  assert.equal(pickUi.zoomResetPreset, 'normal', 'reset zoom keeps the play preset');
  assert.equal(pickUi.heldF8, true, 'held F8 does not toggle the bot');
  assert.equal(pickUi.heldF9, true, 'held F9 does not toggle boost');
  assert.equal(pickUi.freshF8, false, 'a fresh F8 toggles the bot');
  assert.equal(pickUi.freshF9, false, 'a fresh F9 toggles boost');

  // 10v. Keybind remap, low graphics, best server and shot on kill (6.52.0).
  // The screenshot uses a stub canvas and anchor so no file is written.
  const keysUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG; const S = h.S;
    const prev = {
      keys: JSON.parse(JSON.stringify(CFG.keys || {})),
      lowGraphics: CFG.lowGraphics, autoShotKill: CFG.autoShotKill, preset: CFG.preset,
      rebind: S.rebind, lowApplied: S.lowApplied,
      qual: localStorage.getItem('qual'), wantQuality: window.want_quality, highQuality: window.high_quality,
      sos: window.sos, bso: window.bso, playing: window.playing, forceOnce: window.forceOnce, connect: window.connect,
      kills: S.kills, killSession: S.killSession, life: JSON.parse(JSON.stringify(S.life)), lifeStore: localStorage.getItem('sl.life'),
      mc: window.mc, panelDisplay: document.querySelector('.sob-panel').style.display,
    };
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent === 'simple') modeBtn.click();
    const cfgTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'config');
    if (cfgTab) cfgTab.click();
    const keysSec = [...document.querySelectorAll('.sob-sec')].find((s) => s.textContent.trim() === 'keys');
    const keyBtns = [...document.querySelectorAll('.sob-key-btn')];
    const panelBtn = keyBtns.find((b) => b.textContent === 'f7');
    panelBtn.click();
    const waiting = { rebind: S.rebind, text: panelBtn.textContent, wait: panelBtn.className.includes('wait') };
    const key = (k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key('q');
    const keysLine = document.querySelector('.sob-keys');
    const keyHelp = document.getElementById('sob-keyhelp');
    const rebound = { panel: CFG.keys.panel, rebind: S.rebind, text: panelBtn.textContent, line: keysLine ? keysLine.textContent : '', help: keyHelp ? keyHelp.innerHTML : '' };
    const before = document.querySelector('.sob-panel').style.display;
    key('q');
    const toggled = document.querySelector('.sob-panel').style.display;
    key('F7');
    const oldKey = document.querySelector('.sob-panel').style.display;
    key('q');
    const back = document.querySelector('.sob-panel').style.display;
    const botBtn = keyBtns.find((b) => b.textContent === 'f8');
    botBtn.click();
    key('Escape');
    const cancel = { rebind: S.rebind, bot: CFG.keys.bot, text: botBtn.textContent };
    const resetBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'reset keys');
    resetBtn.click();
    const reset = { panel: CFG.keys.panel, line: keysLine ? keysLine.textContent : '', help: keyHelp ? keyHelp.innerHTML : '' };

    const lowRow = [...document.querySelectorAll('.sob-row')].find((r) => /^low graphics$/i.test(r.textContent.trim()));
    const lowBox = lowRow.querySelector('input');
    CFG.preset = 'normal';
    lowBox.click();
    h.dbg.paint();
    const lowOn = { cfg: CFG.lowGraphics, qual: localStorage.getItem('qual'), want: window.want_quality, high: window.high_quality, preset: CFG.preset };
    const lowPill = [...document.querySelectorAll('.sob-diag span')].find((s) => s.textContent === 'low graphics');
    const lowPillOn = lowPill ? getComputedStyle(lowPill).display : null;
    lowBox.click();
    h.dbg.paint();
    const lowOff = { cfg: CFG.lowGraphics, qual: localStorage.getItem('qual'), want: window.want_quality, high: window.high_quality, preset: CFG.preset };
    const lowPillOff = lowPill ? getComputedStyle(lowPill).display : null;

    const once = [];
    let connects = 0;
    window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
      { ip: '9.9.9.9', po: 443, ptm: 1, ac: 999, active: false },
    ];
    window.playing = false;
    delete window.bso;
    window.forceOnce = (ip, po, aa) => once.push([ip, po, aa]);
    window.connect = () => { connects += 1; };
    const bestBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'best');
    bestBtn.click();
    const best = { once: once.slice(), connects: connects, forced: S.forcedServer, line: document.querySelector('.sob-server-now') ? document.querySelector('.sob-server-now').textContent : '', saved: document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '' };

    const shotKillRow = [...document.querySelectorAll('.sob-row')].find((r) => /^shot on kill$/i.test(r.textContent.trim()));
    const shotKillBox = shotKillRow.querySelector('input');
    shotKillBox.click();
    const origCreate = document.createElement.bind(document);
    let anchor = null;
    window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (String(tag).toLowerCase() === 'a') el.click = function () { anchor = el; };
      return el;
    };
    h.dbg.recordKill(performance.now());
    const shotKill = { on: CFG.autoShotKill, name: anchor ? anchor.download : '', href: anchor ? anchor.href : '' };
    shotKillBox.click();
    document.createElement = origCreate;
    window.mc = prev.mc;

    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.forceOnce === undefined) delete window.forceOnce; else window.forceOnce = prev.forceOnce;
    if (prev.connect === undefined) delete window.connect; else window.connect = prev.connect;
    if (prev.mc === undefined) delete window.mc; else window.mc = prev.mc;
    if (prev.qual === null) localStorage.removeItem('qual'); else localStorage.setItem('qual', prev.qual);
    if (prev.wantQuality === undefined) delete window.want_quality; else window.want_quality = prev.wantQuality;
    if (prev.highQuality === undefined) delete window.high_quality; else window.high_quality = prev.highQuality;
    CFG.keys = prev.keys; CFG.lowGraphics = prev.lowGraphics; CFG.autoShotKill = prev.autoShotKill; CFG.preset = prev.preset;
    S.rebind = prev.rebind; S.lowApplied = prev.lowApplied; S.forcedServer = '';
    S.kills = prev.kills; S.killSession = prev.killSession; S.life = prev.life;
    if (prev.lifeStore === null) localStorage.removeItem('sl.life'); else localStorage.setItem('sl.life', prev.lifeStore);
    document.querySelector('.sob-panel').style.display = prev.panelDisplay;
    h.save();
    h.dbg.syncPanel();
    h.dbg.paint();
    return { waiting, rebound, before, toggled, oldKey, back, cancel, reset, lowOn, lowOff, lowPillOn, lowPillOff, best, shotKill, keysSec: !!keysSec, keyCount: keyBtns.length };
  })()`);
  assert.equal(keysUi.keysSec, true, 'the keys card exists');
  assert.equal(keysUi.keyCount, 9, 'nine keys can be changed');
  assert.deepEqual(keysUi.waiting, { rebind: 'panel', text: 'press a key', wait: true });
  assert.equal(keysUi.rebound.panel, 'q', 'the new key is saved');
  assert.equal(keysUi.rebound.rebind, '');
  assert.equal(keysUi.rebound.text, 'q');
  assert.match(keysUi.rebound.line, /q panel/, 'the keys line follows the new key');
  assert.match(keysUi.rebound.help, /<b>q<\/b> panel/, 'the footer follows the new key');
  assert.notEqual(keysUi.toggled, keysUi.before, 'the new key toggles the panel');
  assert.equal(keysUi.oldKey, keysUi.toggled, 'the old key no longer toggles the panel');
  assert.equal(keysUi.back, keysUi.before, 'the new key toggles it back');
  assert.equal(keysUi.cancel.rebind, '');
  assert.equal(keysUi.cancel.bot, 'F8', 'Escape cancels a rebind');
  assert.equal(keysUi.cancel.text, 'f8');
  assert.equal(keysUi.reset.panel, 'F7', 'reset keys restores the defaults');
  assert.match(keysUi.reset.line, /f7 panel/);
  assert.match(keysUi.reset.help, /<b>f7<\/b> panel/);
  assert.equal(keysUi.lowOn.cfg, true, 'low graphics turns on');
  assert.equal(keysUi.lowOn.qual, '0');
  assert.equal(keysUi.lowOn.want, 0);
  assert.equal(keysUi.lowOn.high, false);
  assert.equal(keysUi.lowOn.preset, 'normal', 'low graphics keeps the preset');
  assert.notEqual(keysUi.lowPillOn, 'none', 'the low graphics pill shows');
  assert.equal(keysUi.lowOff.cfg, false, 'low graphics turns off');
  assert.equal(keysUi.lowOff.qual, '1');
  assert.equal(keysUi.lowOff.want, 1);
  assert.equal(keysUi.lowOff.high, true);
  assert.equal(keysUi.lowOff.preset, 'normal');
  assert.equal(keysUi.lowPillOff, 'none', 'the low graphics pill hides');
  assert.deepEqual(keysUi.best.once, [['1.2.3.4', 443, null]], 'best joins the lowest ping active server');
  assert.equal(keysUi.best.forced, '1.2.3.4:443');
  assert.equal(keysUi.best.line, 'server set 1.2.3.4:443 \u00b7 next join');
  assert.match(keysUi.best.saved, /connecting|server set/);
  assert.equal(keysUi.shotKill.on, true, 'shot on kill turns on');
  assert.match(keysUi.shotKill.name, /^slither-\d+\.png$/, 'a kill saves a PNG');
  assert.equal(keysUi.shotKill.href, 'data:image/png;base64,AA==');

  // 10w. Saved servers and the skin picker (6.53.0).
  const savedUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = {
      srv: localStorage.getItem('sl.srv'), sos: window.sos, bso: window.bso, playing: window.playing,
      forceOnce: window.forceOnce, connect: window.connect, slither: window.slither,
      rcv: window.slither ? window.slither.rcv : undefined, setSkin: window.setSkin,
      maxSkin: window.max_skin_cv, gw: window.gw2k16, snakercv: localStorage.getItem('snakercv'),
      wantCustom: localStorage.getItem('want_custom_skin'), forcedServer: S.forcedServer,
    };
    const playTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'play');
    if (playTab) playTab.click();
    const calls = [];
    let connects = 0;
    window.playing = false;
    window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
    ];
    window.bso = { ip: '1.2.3.4', po: '443' };
    window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
    window.connect = () => { connects += 1; };
    const saveBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'save');
    const clearBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'clear saved');
    const savedBox = document.querySelector('.sob-srv-saved');
    const savedRows = () => savedBox ? [...savedBox.querySelectorAll('.sob-srv-row')] : [];
    const savedText = () => document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '';
    saveBtn.click();
    const savedOne = { store: localStorage.getItem('sl.srv'), rows: savedRows().length, text: savedText(), display: savedBox ? getComputedStyle(savedBox).display : null };
    delete window.bso;
    const joinBtn = savedBox ? savedBox.querySelector('.sob-srv') : null;
    joinBtn.click();
    const joined = { calls: calls.slice(), connects: connects, forced: S.forcedServer, text: savedText() };
    const autoBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'auto');
    autoBtn.click();
    const input = document.querySelector('.sob-srv-input');
    input.value = '5.6.7.8:444';
    saveBtn.click();
    const savedTwo = { store: localStorage.getItem('sl.srv'), rows: savedRows().length };
    const removeBtn = savedBox ? savedBox.querySelector('.sob-srv-row .sob-mini') : null;
    removeBtn.click();
    const removed = { store: localStorage.getItem('sl.srv'), rows: savedRows().length, text: savedText() };
    clearBtn.click();
    const cleared = { store: localStorage.getItem('sl.srv'), rows: savedRows().length, text: savedText(), display: savedBox ? getComputedStyle(savedBox).display : null };

    window.max_skin_cv = 64;
    window.gw2k16 = false;
    window.slither = window.slither || {};
    window.slither.rcv = 43;
    window.setSkin = (self, cv, ca) => { self.rcv = cv; };
    const prevBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'prev skin');
    const nextBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'next skin');
    const setBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'set');
    const skinInput = [...document.querySelectorAll('.sob-srv-input')].find((el) => el.placeholder === 'skin');
    const skinLine = document.querySelector('.sob-skin-now');
    prevBtn.click();
    const skinPrev = { rcv: window.slither.rcv, text: savedText(), line: skinLine ? skinLine.textContent : '' };
    nextBtn.click();
    const skinNext = { rcv: window.slither.rcv, text: savedText(), line: skinLine ? skinLine.textContent : '' };
    skinInput.value = '30';
    setBtn.click();
    const skinSet = { rcv: window.slither.rcv, text: savedText(), line: skinLine ? skinLine.textContent : '', store: localStorage.getItem('snakercv') };
    skinInput.value = 'bad';
    setBtn.click();
    const skinBad = { rcv: window.slither.rcv, text: savedText(), line: skinLine ? skinLine.textContent : '' };

    if (prev.srv === null) localStorage.removeItem('sl.srv'); else localStorage.setItem('sl.srv', prev.srv);
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.forceOnce === undefined) delete window.forceOnce; else window.forceOnce = prev.forceOnce;
    if (prev.connect === undefined) delete window.connect; else window.connect = prev.connect;
    if (prev.setSkin === undefined) delete window.setSkin; else window.setSkin = prev.setSkin;
    if (prev.maxSkin === undefined) delete window.max_skin_cv; else window.max_skin_cv = prev.maxSkin;
    if (prev.gw === undefined) delete window.gw2k16; else window.gw2k16 = prev.gw;
    if (prev.slither === undefined) delete window.slither; else { window.slither = prev.slither; if (prev.rcv !== undefined) window.slither.rcv = prev.rcv; }
    if (prev.snakercv === null) localStorage.removeItem('snakercv'); else localStorage.setItem('snakercv', prev.snakercv);
    if (prev.wantCustom === null) localStorage.removeItem('want_custom_skin'); else localStorage.setItem('want_custom_skin', prev.wantCustom);
    S.forcedServer = prev.forcedServer;
    h.save();
    h.dbg.refreshSavedServers();
    h.dbg.syncPanel();
    h.dbg.paint();
    return { savedOne, joined, savedTwo, removed, cleared, skinPrev, skinNext, skinSet, skinBad };
  })()`);
  assert.deepEqual(JSON.parse(savedUi.savedOne.store), ['1.2.3.4:443'], 'save stores the current server');
  assert.equal(savedUi.savedOne.rows, 1, 'the saved row shows');
  assert.equal(savedUi.savedOne.text, 'server saved');
  assert.notEqual(savedUi.savedOne.display, 'none');
  assert.deepEqual(savedUi.joined.calls, [['1.2.3.4', 443, null]], 'a saved row joins its server');
  assert.equal(savedUi.joined.forced, '1.2.3.4:443');
  assert.match(savedUi.joined.text, /connecting|server set/);
  assert.deepEqual(JSON.parse(savedUi.savedTwo.store), ['1.2.3.4:443', '5.6.7.8:444'], 'the typed server saves too');
  assert.equal(savedUi.savedTwo.rows, 2);
  assert.deepEqual(JSON.parse(savedUi.removed.store), ['5.6.7.8:444'], 'the x button removes one saved server');
  assert.equal(savedUi.removed.rows, 1);
  assert.equal(savedUi.removed.text, 'saved removed');
  assert.equal(savedUi.cleared.store, null, 'clear saved removes the list');
  assert.equal(savedUi.cleared.rows, 0);
  assert.equal(savedUi.cleared.text, 'saved cleared');
  assert.equal(savedUi.cleared.display, 'none', 'the saved box hides when empty');
  assert.equal(savedUi.skinPrev.rcv, 41, 'prev skin skips 42');
  assert.equal(savedUi.skinPrev.text, 'skin 41');
  assert.equal(savedUi.skinPrev.line, 'skin 41');
  assert.equal(savedUi.skinNext.rcv, 43, 'next skin skips 42');
  assert.equal(savedUi.skinNext.text, 'skin 43');
  assert.equal(savedUi.skinSet.rcv, 30, 'the skin input sets a skin');
  assert.equal(savedUi.skinSet.text, 'skin 30');
  assert.equal(savedUi.skinSet.line, 'skin 30');
  assert.equal(savedUi.skinSet.store, '30');
  assert.equal(savedUi.skinBad.rcv, 30, 'a bad skin leaves the skin alone');
  assert.equal(savedUi.skinBad.text, 'bad skin');
  assert.equal(savedUi.skinBad.line, 'skin 30');

  // 10x. Best on join, server refresh and the leaderboard card (6.54.0).
  const bestUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const prev = {
      sos: window.sos, bso: window.bso, playing: window.playing, forceOnce: window.forceOnce,
      connect: window.connect, autoBest: h.CFG.autoBestServer, forcedServer: S.forcedServer,
      lbn: window.lbn, lbp: window.lbp, lbs: window.lbs, setLb: window.__setLb,
    };
    const playTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'play');
    if (playTab) playTab.click();
    const calls = [];
    window.playing = false;
    window.sos = [
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '5.6.7.8', po: 444, ptm: 88, ac: 64, active: true },
    ];
    delete window.bso;
    window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
    S.forcedServer = '';
    const savedText = () => document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '';
    const refreshBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'refresh');
    refreshBtn.click();
    const refreshed = { text: savedText(), rows: document.querySelectorAll('.sob-srv-box .sob-srv').length };
    const bestRow = [...document.querySelectorAll('.sob-row')].find((r) => r.textContent.includes('best on join'));
    const bestCheck = bestRow ? bestRow.querySelector('input') : null;
    if (bestCheck) bestCheck.click();
    const bestOn = { cfg: h.CFG.autoBestServer, line: document.querySelector('.sob-srv-now') ? document.querySelector('.sob-srv-now').textContent : '' };
    const best = h.dbg.applyBestServer();
    h.dbg.paint();
    const bestPick = { label: best ? best.label : '', calls: calls.slice(), forced: S.forcedServer, line: document.querySelector('.sob-srv-now') ? document.querySelector('.sob-srv-now').textContent : '' };
    if (bestCheck) bestCheck.click();
    const bestOff = { cfg: h.CFG.autoBestServer };
    window.__setLb([
      ['#1', 'alpha', '12,000', false],
      ['#2', 'bravo', '9,500', false],
      ['#3', 'you', '8,100', true],
      ['#4', 'delta', '7,200', false],
      ['#5', 'echo', '6,300', false],
    ]);
    const statsTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'stats');
    if (statsTab) statsTab.click();
    h.dbg.paint();
    const lbBox = document.querySelector('.sob-lb');
    const lbLine = document.querySelector('.sob-lb-line');
    const lbRows = lbBox ? [...lbBox.querySelectorAll('.sob-lb-row')] : [];
    const lb = { rows: lbRows.length, first: lbRows[0] ? lbRows[0].textContent : '', self: lbRows[2] ? lbRows[2].className : '', line: lbLine ? lbLine.textContent : '' };
    window.__setLb([['#1', 'zulu', '20,000', false]]);
    h.dbg.paint();
    const lb2 = { rows: lbBox ? lbBox.querySelectorAll('.sob-lb-row').length : 0, first: lbBox && lbBox.querySelector('.sob-lb-row') ? lbBox.querySelector('.sob-lb-row').textContent : '', line: lbLine ? lbLine.textContent : '' };
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (prev.forceOnce === undefined) delete window.forceOnce; else window.forceOnce = prev.forceOnce;
    if (prev.connect === undefined) delete window.connect; else window.connect = prev.connect;
    h.CFG.autoBestServer = prev.autoBest === true;
    S.forcedServer = prev.forcedServer;
    if (prev.setLb === undefined) delete window.__setLb; else window.__setLb = prev.setLb;
    if (prev.lbn === undefined) delete window.lbn; else window.lbn = prev.lbn;
    if (prev.lbp === undefined) delete window.lbp; else window.lbp = prev.lbp;
    if (prev.lbs === undefined) delete window.lbs; else window.lbs = prev.lbs;
    h.save();
    h.dbg.syncPanel();
    h.dbg.paint();
    return { refreshed, bestOn, bestPick, bestOff, lb, lb2 };
  })()`);
  assert.equal(bestUi.refreshed.text, 'servers 2', 'refresh flashes the server count');
  assert.equal(bestUi.refreshed.rows, 2, 'refresh rebuilds the server list');
  assert.equal(bestUi.bestOn.cfg, true, 'best on join turns on');
  assert.equal(bestUi.bestOn.line, 'server auto \u00b7 best on join');
  assert.equal(bestUi.bestPick.label, '1.2.3.4:443', 'best on join picks the lowest ping server');
  assert.deepEqual(bestUi.bestPick.calls, [['1.2.3.4', 443, null]]);
  assert.equal(bestUi.bestPick.forced, '1.2.3.4:443');
  assert.equal(bestUi.bestPick.line, 'server set 1.2.3.4:443 \u00b7 next join');
  assert.equal(bestUi.bestOff.cfg, false, 'best on join turns off');
  assert.equal(bestUi.lb.rows, 5, 'the leaderboard card shows five rows');
  assert.match(bestUi.lb.first, /#1alpha12,000/);
  assert.equal(bestUi.lb.self, 'sob-lb-row self', 'the self row is marked');
  assert.equal(bestUi.lb.line, 'top 5 \u00b7 you #3');
  assert.equal(bestUi.lb2.rows, 1, 'the leaderboard card updates');
  assert.match(bestUi.lb2.first, /#1zulu20,000/);
  assert.equal(bestUi.lb2.line, 'top 1');

  // 10y. IPv6 labels, player name and cosmetic picker (6.56.0).
  const extraUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const nick = document.getElementById('nick');
    const prev = {
      bso: window.bso, sos: window.sos, forceOnce: window.forceOnce, playing: window.playing,
      nick: nick ? nick.value : undefined, name: localStorage.getItem('sl.name'),
      cosmetic: localStorage.getItem('cosmetic'), accessories: window.accessories,
      actco: window.actco, slither: window.slither,
      accessory: window.slither ? window.slither.accessory : undefined, forcedServer: S.forcedServer,
    };
    const savedText = () => document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '';
    const calls = [];
    window.playing = true;
    window.bso = { ip: '2001:db8::1', po: '443' };
    window.sos = [
      { ip: '2001:db8::1', po: 443, ptm: 42, ac: 120, active: true },
      { ip: '1.2.3.4', po: 443, ptm: 88, ac: 64, active: true },
    ];
    window.forceOnce = (ip, po, aa) => calls.push([ip, po, aa]);
    const ipv6 = {
      label: h.dbg.serverLabel(window),
      list: h.dbg.serverList(window, 4).map((s) => s.label),
      addr: h.dbg.serverAddr('2001:db8::1', 443),
    };
    delete window.bso;
    const join = h.dbg.joinServer('2001:db8::1', 443);
    const forced = { ok: join.ok, forced: S.forcedServer, line: h.dbg.serverNowText(), calls: calls.slice() };
    const nameInput = document.querySelector('.sob-name-input');
    const nameRow = document.querySelector('.sob-name-row');
    const nameSet = [...nameRow.querySelectorAll('button')].find((b) => b.textContent === 'set');
    const nameClear = [...nameRow.querySelectorAll('button')].find((b) => b.textContent === 'clear');
    const cfgTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'config');
    if (cfgTab) cfgTab.click();
    nameInput.value = '  ezurinho  ';
    nameSet.click();
    const nameSaved = { store: localStorage.getItem('sl.name'), nick: nick ? nick.value : null, input: nameInput.value, text: savedText() };
    nameClear.click();
    const nameCleared = { store: localStorage.getItem('sl.name'), nick: nick ? nick.value : null, input: nameInput.value, text: savedText() };
    const playTab = [...document.querySelectorAll('.sob-tab')].find((b) => b.textContent === 'play');
    if (playTab) playTab.click();
    window.accessories = ['oakley', 'graduation', 'funkystar', 'headphones'];
    window.actco = [1, 0, 1, 0];
    window.slither = window.slither || {};
    window.slither.accessory = -1;
    const cosLine = [...document.querySelectorAll('.sob-skin-now')].find((el) => el.textContent.startsWith('cosmetic'));
    const nextBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'next cosmetic');
    const prevBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'prev cosmetic');
    const noneBtn = [...document.querySelectorAll('.sob-panel button')].find((b) => b.textContent === 'none');
    nextBtn.click();
    const cos1 = { acc: window.slither.accessory, store: localStorage.getItem('cosmetic'), line: cosLine ? cosLine.textContent : '', text: savedText() };
    nextBtn.click();
    const cos2 = { acc: window.slither.accessory, line: cosLine ? cosLine.textContent : '' };
    prevBtn.click();
    const cos3 = { acc: window.slither.accessory, line: cosLine ? cosLine.textContent : '' };
    noneBtn.click();
    const cos4 = { acc: window.slither.accessory, store: localStorage.getItem('cosmetic'), line: cosLine ? cosLine.textContent : '', text: savedText() };
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    if (prev.forceOnce === undefined) delete window.forceOnce; else window.forceOnce = prev.forceOnce;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    if (nick) nick.value = prev.nick === undefined ? '' : prev.nick;
    if (prev.name === null) localStorage.removeItem('sl.name'); else localStorage.setItem('sl.name', prev.name);
    if (prev.cosmetic === null) localStorage.removeItem('cosmetic'); else localStorage.setItem('cosmetic', prev.cosmetic);
    if (prev.accessories === undefined) delete window.accessories; else window.accessories = prev.accessories;
    if (prev.actco === undefined) delete window.actco; else window.actco = prev.actco;
    if (prev.slither === undefined) delete window.slither; else { window.slither = prev.slither; if (prev.accessory !== undefined) window.slither.accessory = prev.accessory; }
    S.forcedServer = prev.forcedServer;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { ipv6, forced, nameSaved, nameCleared, cos1, cos2, cos3, cos4 };
  })()`);
  assert.equal(extraUi.ipv6.label, '[2001:db8::1]:443', 'the server pill brackets IPv6');
  assert.deepEqual(extraUi.ipv6.list, ['[2001:db8::1]:443', '1.2.3.4:443'], 'the server list brackets IPv6');
  assert.equal(extraUi.ipv6.addr, '[2001:db8::1]:443');
  assert.equal(extraUi.forced.ok, true);
  assert.equal(extraUi.forced.forced, '[2001:db8::1]:443', 'the forced label brackets IPv6');
  assert.equal(extraUi.forced.line, 'server set [2001:db8::1]:443 \u00b7 next join');
  assert.deepEqual(extraUi.forced.calls, [['2001:db8::1', 443, null]]);
  assert.equal(extraUi.nameSaved.store, 'ezurinho', 'the name card saves the trimmed name');
  assert.equal(extraUi.nameSaved.nick, 'ezurinho', 'the name card fills the game name box');
  assert.equal(extraUi.nameSaved.input, 'ezurinho');
  assert.equal(extraUi.nameSaved.text, 'name saved');
  assert.equal(extraUi.nameCleared.store, null, 'the clear button removes the saved name');
  assert.equal(extraUi.nameCleared.nick, '');
  assert.equal(extraUi.nameCleared.text, 'name cleared');
  assert.equal(extraUi.cos1.acc, 0, 'next cosmetic picks the first unlocked item');
  assert.equal(extraUi.cos1.store, '0');
  assert.equal(extraUi.cos1.line, 'cosmetic oakley');
  assert.equal(extraUi.cos1.text, 'cosmetic oakley');
  assert.equal(extraUi.cos2.acc, 2, 'next cosmetic skips locked items');
  assert.equal(extraUi.cos2.line, 'cosmetic funkystar');
  assert.equal(extraUi.cos3.acc, 0, 'prev cosmetic goes back');
  assert.equal(extraUi.cos4.acc, -1, 'none removes the cosmetic');
  assert.equal(extraUi.cos4.store, '-1');
  assert.equal(extraUi.cos4.line, 'cosmetic none');
  assert.equal(extraUi.cos4.text, 'cosmetic none');

  // 10z. Real arena wall, game rank, border pill, shot on best and background (6.56.0).
  const arenaUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const prev = {
      grd: window.grd, flux: window.flux_grd, real: window.real_flux_grd, rank: window.rank,
      count: window.slither_count, playing: window.playing, bgp2: window.bgp2,
      bg: CFG.bg, autoShotBest: CFG.autoShotBest, autoShot: CFG.autoShot,
      x: window.slither.xx, y: window.slither.yy, lifeBest: S.life.best,
      runOpen: S.runOpen, runStartAt: S.runStartAt, peak: S.peak, mc: window.mc,
    };
    window.grd = 16384;
    window.flux_grd = 16056;
    window.real_flux_grd = 16056;
    window.playing = true;
    window.slither.xx = 16384;
    window.slither.yy = 16384;
    const view = () => ({ self: window.slither, snakes: window.slithers, foods: window.foods, foodCount: window.foods.length });
    h.dbg.perceive(view());
    const center = { wall: S.wallDist, cx: S.arenaCx, cy: S.arenaCy, r: S.arenaR };
    window.slither.xx = 16384 + 16056;
    h.dbg.perceive(view());
    const edge = { wall: S.wallDist, atEdge: h.dbg.atEdge() };
    window.flux_grd = 15000;
    window.real_flux_grd = 14000;
    window.slither.xx = 16384;
    window.slither.yy = 16384;
    h.dbg.perceive(view());
    const shrink = { wall: S.wallDist, pill: h.dbg.borderState(window) };
    h.dbg.paint();
    const borderPill = [...document.querySelectorAll('.sob-diag span')].find((el) => el.textContent.startsWith('border'));
    const borderText = borderPill ? borderPill.textContent : '';
    const borderShown = borderPill ? borderPill.style.display : 'missing';
    window.rank = 3;
    window.slither_count = 412;
    h.dbg.paint();
    const rankCell = [...document.querySelectorAll('.sob-stat')].find((el) => el.children[0] && el.children[0].textContent === 'rank');
    const rankText = rankCell ? rankCell.children[1].textContent : '';
    const rankTitle = rankCell ? rankCell.title : '';
    const shots = [];
    const origCreate = document.createElement.bind(document);
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (tag === 'a') el.click = function () { shots.push(el.download); };
      return el;
    };
    window.mc = { toDataURL: () => 'data:image/png;base64,AA==' };
    S.life.best = 1000;
    S.runOpen = true;
    S.runStartAt = 0;
    S.peak = 2000;
    CFG.autoShotBest = true;
    CFG.autoShot = false;
    h.dbg.finishRun(1000, 'enemy');
    const shotBest = shots.slice();
    S.runOpen = true;
    S.runStartAt = 0;
    S.peak = 500;
    h.dbg.finishRun(2000, 'enemy');
    const shotUnder = shots.length;
    document.createElement = origCreate;
    const bgLine = [...document.querySelectorAll('.sob-skin-now')].find((el) => el.textContent.startsWith('background'));
    const bgRow = [...document.querySelectorAll('.sob-srv-row')].find((el) => [...el.children].some((c) => c.textContent === 'slate'));
    const blackBtn = bgRow ? [...bgRow.children].find((b) => b.textContent === 'black') : null;
    const gameBtn = bgRow ? [...bgRow.children].find((b) => b.textContent === 'game') : null;
    blackBtn.click();
    const bgOn = { bgp2: window.bgp2, line: bgLine ? bgLine.textContent : '', text: document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '' };
    gameBtn.click();
    const bgOff = { bgp2: window.bgp2, line: bgLine ? bgLine.textContent : '' };
    if (prev.grd === undefined) delete window.grd; else window.grd = prev.grd;
    if (prev.flux === undefined) delete window.flux_grd; else window.flux_grd = prev.flux;
    if (prev.real === undefined) delete window.real_flux_grd; else window.real_flux_grd = prev.real;
    if (prev.rank === undefined) delete window.rank; else window.rank = prev.rank;
    if (prev.count === undefined) delete window.slither_count; else window.slither_count = prev.count;
    if (prev.playing === undefined) delete window.playing; else window.playing = prev.playing;
    window.bgp2 = prev.bgp2;
    window.mc = prev.mc;
    CFG.bg = prev.bg;
    CFG.autoShotBest = prev.autoShotBest;
    CFG.autoShot = prev.autoShot;
    window.slither.xx = prev.x;
    window.slither.yy = prev.y;
    S.life.best = prev.lifeBest;
    S.runOpen = prev.runOpen;
    S.runStartAt = prev.runStartAt;
    S.peak = prev.peak;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { center, edge, shrink, borderText, borderShown, rankText, rankTitle, shotBest, shotUnder, bgOn, bgOff };
  })()`);
  assert.ok(Math.abs(arenaUi.center.wall - 16056) < 1e-6, 'the real arena center is open water, got ' + arenaUi.center.wall);
  assert.equal(arenaUi.center.cx, 16384);
  assert.equal(arenaUi.center.cy, 16384);
  assert.equal(arenaUi.center.r, 16056);
  assert.ok(Math.abs(arenaUi.edge.wall) < 1e-6, 'the real border is at distance zero, got ' + arenaUi.edge.wall);
  assert.equal(arenaUi.edge.atEdge, true, 'edge guard arms at the real border');
  assert.ok(Math.abs(arenaUi.shrink.wall - 15000) < 1e-6, 'the shrinking border moves the wall closer');
  assert.equal(arenaUi.shrink.pill.text, 'border 15.0k \u00b7 shrink');
  assert.equal(arenaUi.borderText, 'border 15.0k \u00b7 shrink');
  assert.equal(arenaUi.borderShown, '');
  assert.equal(arenaUi.rankText, '#3 / 412', 'the stats strip shows the game rank and total');
  assert.equal(arenaUi.rankTitle, 'Rank 3 of 412 players');
  assert.equal(arenaUi.shotBest.length, 1, 'shot on best saves one PNG on a new best');
  assert.match(arenaUi.shotBest[0], /^slither-\d+\.png$/);
  assert.equal(arenaUi.shotUnder, 1, 'a run under the best saves nothing');
  assert.equal(arenaUi.bgOn.bgp2, '#000000', 'the background button paints the game view');
  assert.equal(arenaUi.bgOn.line, 'background black');
  assert.equal(arenaUi.bgOn.text, 'background black');
  assert.deepEqual(arenaUi.bgOff.bgp2, { pattern: true }, 'game restores the game background pattern');
  assert.equal(arenaUi.bgOff.line, 'background game');

  // 10aa. Real length, real kills, tainted servers, game ping, best rank, moving food and custom background (6.57.0).
  const realUi = await evaluate(`(() => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const prev = {
      fpsls: window.fpsls, fmlts: window.fmlts, preys: window.preys,
      bestRank: window.best_rank, biggest: window.biggest_slither_count,
      rank: window.rank, count: window.slither_count,
      bso: window.bso, sos: window.sos, bgp2: window.bgp2, bg: CFG.bg,
      movingFood: CFG.movingFood, fam: window.slither.fam, rsc: window.slither.rsc,
      killCount: window.slither.kill_count, sct: window.slither.sct,
      kills: S.kills, killSession: S.killSession, killSeen: S.killSeen,
      lifeKills: S.life.kills, lifeStore: localStorage.getItem('sl.life'),
      peak: S.peak, peakLen: S.peakLen, size: S.size,
      preyFood: S.preyFood, radarFoods: S.radarFoods, ping: S.ping,
    };
    const tables = (mscps) => {
      const fmlts = [], fpsls = [];
      for (let i = 0; i <= mscps; i++) {
        if (i >= mscps) fmlts.push(fmlts[i - 1]);
        else fmlts.push(Math.pow(1 - i / mscps, 2.25));
        if (i === 0) fpsls.push(0);
        else fpsls.push(fpsls[i - 1] + 1 / fmlts[i - 1]);
      }
      const tf = fmlts[fmlts.length - 1], tp = fpsls[fpsls.length - 1];
      for (let i = 0; i < 2048; i++) { fmlts.push(tf); fpsls.push(tp); }
      return { fmlts: fmlts, fpsls: fpsls };
    };
    const t = tables(300);
    window.fpsls = t.fpsls;
    window.fmlts = t.fmlts;
    window.slither.sct = 100;
    window.slither.fam = 0.5;
    window.slither.rsc = 2;
    S.kills = 0;
    S.killSession = 0;
    S.killSeen = 0;
    S.life.kills = 0;
    window.slither.kill_count = 0;
    window.preys = [{ xx: 4000, yy: 4050, sz: 2 }];
    window.playing = true;
    const view = () => ({ self: window.slither, snakes: window.slithers, foods: window.foods, foodCount: window.foods.length, preys: window.preys });
    h.dbg.perceive(view());
    const wantLen = Math.floor((t.fpsls[102] + 0.5 / t.fmlts[102] - 1) * 15 - 5);
    const size = S.size;
    const preyFood = S.preyFood;
    const preyDot = S.radarFoods.some((f) => f.prey === true);
    const preyValue = h.dbg.foodAt(4000, 4050, 70);
    window.slither.kill_count = 1;
    h.dbg.perceive(view());
    const kills = { kills: S.kills, session: S.killSession, life: S.life.kills };
    window.best_rank = 2;
    window.biggest_slither_count = 430;
    window.rank = 3;
    window.slither_count = 412;
    window.bso = { ip: '1.2.3.4', po: '443', ptm: 42 };
    window.sos = [
      { ip: '1.1.1.1', po: 443, ptm: 5, ac: 100, active: true, tainted: true },
      { ip: '1.2.3.4', po: 443, ptm: 42, ac: 80, active: true },
    ];
    h.dbg.paint();
    const cells = [...document.querySelectorAll('.sob-stat')];
    const cell = (label) => cells.find((el) => el.children[0] && el.children[0].textContent === label);
    const lenCell = cell('len');
    const pingCell = cell('ping');
    const rankCell = cell('rank');
    const preyPill = [...document.querySelectorAll('.sob-diag span')].find((el) => el.textContent.startsWith('prey'));
    const seen = {
      lenText: lenCell ? lenCell.children[1].textContent : '',
      pingText: pingCell ? pingCell.children[1].textContent : '',
      pingTitle: pingCell ? pingCell.title : '',
      rankText: rankCell ? rankCell.children[1].textContent : '',
      rankTitle: rankCell ? rankCell.title : '',
      preyPill: preyPill ? preyPill.textContent : '',
      preyShown: preyPill ? preyPill.style.display : 'missing',
    };
    const servers = h.dbg.serverList(window, 4).map((s) => s.label);
    const bgLine = [...document.querySelectorAll('.sob-skin-now')].find((el) => el.textContent.startsWith('background'));
    const pick = document.querySelector('.sob-bg-color');
    pick.value = '#123456';
    pick.dispatchEvent(new Event('input', { bubbles: true }));
    const custom = { bgp2: window.bgp2, line: bgLine ? bgLine.textContent : '', saved: document.querySelector('.sob-saved') ? document.querySelector('.sob-saved').textContent : '' };
    const gameBtn = [...document.querySelectorAll('.sob-srv-row .sob-mini')].find((b) => b.textContent === 'game');
    gameBtn.click();
    const back = { bgp2: window.bgp2, line: bgLine ? bgLine.textContent : '' };
    if (prev.fpsls === undefined) delete window.fpsls; else window.fpsls = prev.fpsls;
    if (prev.fmlts === undefined) delete window.fmlts; else window.fmlts = prev.fmlts;
    if (prev.preys === undefined) delete window.preys; else window.preys = prev.preys;
    if (prev.bestRank === undefined) delete window.best_rank; else window.best_rank = prev.bestRank;
    if (prev.biggest === undefined) delete window.biggest_slither_count; else window.biggest_slither_count = prev.biggest;
    if (prev.rank === undefined) delete window.rank; else window.rank = prev.rank;
    if (prev.count === undefined) delete window.slither_count; else window.slither_count = prev.count;
    if (prev.bso === undefined) delete window.bso; else window.bso = prev.bso;
    if (prev.sos === undefined) delete window.sos; else window.sos = prev.sos;
    window.bgp2 = prev.bgp2;
    CFG.bg = prev.bg;
    CFG.movingFood = prev.movingFood;
    if (prev.fam === undefined) delete window.slither.fam; else window.slither.fam = prev.fam;
    if (prev.rsc === undefined) delete window.slither.rsc; else window.slither.rsc = prev.rsc;
    if (prev.killCount === undefined) delete window.slither.kill_count; else window.slither.kill_count = prev.killCount;
    window.slither.sct = prev.sct;
    S.kills = prev.kills;
    S.killSession = prev.killSession;
    S.killSeen = prev.killSeen;
    S.life.kills = prev.lifeKills;
    if (prev.lifeStore == null) localStorage.removeItem('sl.life'); else localStorage.setItem('sl.life', prev.lifeStore);
    S.peak = prev.peak;
    S.peakLen = prev.peakLen;
    S.size = prev.size;
    S.preyFood = prev.preyFood;
    S.radarFoods = prev.radarFoods;
    S.ping = prev.ping;
    h.dbg.syncPanel();
    h.dbg.paint();
    return { wantLen, size, preyFood, preyDot, preyValue, kills, lenText: seen.lenText, pingText: seen.pingText, pingTitle: seen.pingTitle, rankText: seen.rankText, rankTitle: seen.rankTitle, preyPill: seen.preyPill, preyShown: seen.preyShown, servers, custom, back };
  })()`);
  assert.equal(realUi.size, realUi.wantLen, 'perceive uses the real game length');
  assert.ok(realUi.size > 1000, 'the real length is above sct * 10');
  assert.equal(realUi.preyFood, 1, 'moving food is in range');
  assert.equal(realUi.preyDot, true, 'the radar list marks moving food');
  assert.ok(realUi.preyValue > 0, 'moving food is in the food grid');
  assert.equal(realUi.kills.kills, 1, 'kill_count records one kill');
  assert.equal(realUi.kills.session, 1);
  assert.equal(realUi.kills.life, 1);
  assert.equal(realUi.lenText, String(realUi.wantLen).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  assert.equal(realUi.pingText, '42 ms', 'the stats strip shows the game server ping');
  assert.equal(realUi.pingTitle, 'Game server ping from the server list');
  assert.equal(realUi.rankText, '#3 / 412');
  assert.equal(realUi.rankTitle, 'Rank 3 of 412 players \u00b7 best #2 \u00b7 biggest 430');
  assert.equal(realUi.preyPill, 'prey 1');
  assert.equal(realUi.preyShown, '');
  assert.deepEqual(realUi.servers, ['1.2.3.4:443'], 'tainted servers are skipped');
  assert.equal(realUi.custom.bgp2, '#123456', 'the custom color paints the game view');
  assert.equal(realUi.custom.line, 'background #123456');
  assert.equal(realUi.custom.saved, 'background #123456');
  assert.deepEqual(realUi.back.bgp2, { pattern: true }, 'game restores the game background pattern');
  assert.equal(realUi.back.line, 'background game');

  // 10am. Server filter, load file, remember tab, tab keys, smooth zoom and Escape picker (6.69.0).
  const nextUi12 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const panel = document.querySelector('.sob-panel');
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevTab = CFG.tab;
    const prevSos = window.sos;
    const prevFilter = S.srvFilter;
    const prevZoom = CFG.zoom;
    const prevSmooth = CFG.smoothZoom;
    const prevZoomApplied = S.zoomApplied;
    const prevZoomShown = S.zoomShown;
    const prevZoomAt = S.zoomAt;
    const prevGsc = window.gsc;
    const prevDesired = window.desired_gsc;
    const prevSct = window.slither ? window.slither.sct : undefined;
    const prevUi = localStorage.getItem('sl.ui');
    const prevDisplay = panel.style.display;
    if (panel.style.display === 'none') panel.style.display = 'block';
    out.prev = { zoom: prevZoom, tab: prevTab, mode: prevMode };
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    const tabs = document.querySelector('.sob-tabs');
    const tabBtn = (name) => tabs && [...tabs.querySelectorAll('button')].find((b) => b.textContent === name);
    const vis = (el) => (el ? getComputedStyle(el).display : null);
    const saved = () => document.querySelector('.sob-saved').textContent;

    // Server filter.
    window.sos = [
      { ip: '1.1.1.1', po: 443, ptm: 10, ac: 100, sid: 1, active: true },
      { ip: '2.2.2.2', po: 444, ptm: 20, ac: 90, sid: 12, active: true },
      { ip: '3.3.3.3', po: 445, ptm: 30, ac: 80, sid: 3, active: true },
      { ip: '4.4.4.4', po: 446, ptm: 40, ac: 70, sid: 4, active: true },
      { ip: '5.5.5.5', po: 447, ptm: 50, ac: 60, sid: 5, active: true },
      { ip: '6.6.6.6', po: 448, ptm: 60, ac: 50, sid: 6, active: true },
    ];
    S.srvFilter = '';
    const filterRow = document.querySelector('.sob-srv-filter-row');
    const filterInput = document.querySelector('.sob-srv-filter');
    const filterCount = document.querySelector('.sob-srv-count');
    const srvBox = document.querySelector('.sob-srv-box');
    const typeFilter = (v) => {
      filterInput.value = v;
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
    };
    h.dbg.refreshServerList(true);
    out.filter = {
      hasRow: !!filterRow,
      tab: filterRow ? filterRow.getAttribute('data-tab') : 'x',
      adv: filterRow ? filterRow.getAttribute('data-adv') : 'x',
      placeholder: filterInput ? filterInput.placeholder : '',
      aria: filterInput ? filterInput.getAttribute('aria-label') : '',
      rows: srvBox ? srvBox.children.length : -1,
      count: filterCount ? filterCount.textContent : '',
    };
    typeFilter('444');
    out.filter.one = { rows: srvBox.children.length, first: srvBox.children[0] ? srvBox.children[0].children[0].textContent : '', count: filterCount.textContent };
    typeFilter('#12');
    out.filter.id = { rows: srvBox.children.length, first: srvBox.children[0] ? srvBox.children[0].children[0].textContent : '', count: filterCount.textContent };
    typeFilter('zzz');
    out.filter.none = { rows: srvBox.children.length, text: srvBox.children[0] ? srvBox.children[0].textContent : '', count: filterCount.textContent };
    typeFilter('');
    out.filter.cleared = { rows: srvBox.children.length, count: filterCount.textContent };

    // Load file.
    const cfgSec = [...document.querySelectorAll('.sob-sec')].find((s) => /^config/.test(s.textContent));
    const cfgRow = cfgSec ? cfgSec.querySelector('.sob-cfg-row') : null;
    const loadBtn = cfgRow ? [...cfgRow.querySelectorAll('button')].find((b) => b.textContent === 'load file') : null;
    const restoreBtn = cfgRow ? [...cfgRow.querySelectorAll('button')].find((b) => b.textContent === 'restore') : null;
    const cfgIo = document.querySelector('.sob-io');
    const fileInput = document.querySelector('.sob-file');
    const pickFile = async (name, text, want) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], name, { type: 'application/json' }));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      const until = performance.now() + 3000;
      while (performance.now() < until) {
        if (saved() === want) return saved();
        await new Promise((r) => setTimeout(r, 10));
      }
      return saved();
    };
    const backupText = h.dbg.backupText();
    const cfgText = h.dbg.exportCfg();
    out.file = {
      hasBtn: !!loadBtn,
      hasInput: !!fileInput,
      display: fileInput ? getComputedStyle(fileInput).display : '',
      accept: fileInput ? fileInput.accept : '',
      row: cfgRow ? [...cfgRow.querySelectorAll('button')].map((b) => b.textContent) : [],
      cfgTab: [...body.children].filter((el) => el.getAttribute && el.getAttribute('data-tab') === 'config').length,
    };
    const backupSaved = await pickFile('slither-backup.json', backupText, 'file loaded \u00b7 press restore');
    out.file.backup = { boxApp: (() => { try { return JSON.parse(cfgIo.value).app; } catch (e) { return null; } })(), saved: backupSaved, restore: restoreBtn ? restoreBtn.textContent : '', cls: restoreBtn ? restoreBtn.className : '' };
    const configSaved = await pickFile('slither-config.json', cfgText, 'file loaded \u00b7 press import');
    out.file.config = { boxZoom: (() => { try { return JSON.parse(cfgIo.value).zoom; } catch (e) { return null; } })(), saved: configSaved, restore: restoreBtn ? restoreBtn.textContent : '' };
    const badSaved = await pickFile('junk.json', 'not json', 'bad file');
    out.file.bad = { saved: badSaved, boxZoom: (() => { try { return JSON.parse(cfgIo.value).zoom; } catch (e) { return null; } })() };

    // Remember tab and tab keys.
    const tuneTab = tabBtn('tune');
    if (tuneTab) tuneTab.click();
    out.tab = { active: body.dataset.tab, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').tab, title: tuneTab ? tuneTab.title : '' };
    const press = (key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('2');
    out.tab.key2 = { active: body.dataset.tab, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').tab };
    press('4');
    out.tab.key4 = { active: body.dataset.tab };
    press('1');
    out.tab.key1 = { active: body.dataset.tab };
    const nameInput = document.querySelector('.sob-name-input');
    if (nameInput) {
      nameInput.focus();
      nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true }));
      nameInput.blur();
    }
    out.tab.typing = { active: body.dataset.tab };

    // Smooth zoom.
    if (window.slither) window.slither.sct = 100;
    const base = 0.64285 + 0.514285714 / Math.max(1, (100 + 16) / 36);
    CFG.smoothZoom = true;
    CFG.zoom = 1;
    S.zoomShown = 1;
    S.zoomAt = performance.now() - 16;
    S.zoomApplied = false;
    h.dbg.applyZoom();
    const first = { shown: S.zoomShown };
    S.zoomAt = performance.now() - 16;
    CFG.zoom = 1.05;
    h.dbg.applyZoom();
    const mid = { gsc: window.gsc, shown: S.zoomShown };
    S.zoomShown = 1.049;
    S.zoomAt = performance.now() - 100;
    h.dbg.applyZoom();
    const landed = { gsc: window.gsc, applied: S.zoomApplied };
    S.zoomShown = 1.05;
    S.zoomAt = performance.now() - 16;
    CFG.zoom = 1;
    h.dbg.applyZoom();
    const backMid = { gsc: window.gsc, shown: S.zoomShown };
    S.zoomShown = 1.001;
    S.zoomAt = performance.now() - 100;
    h.dbg.applyZoom();
    const back = { gsc: window.gsc, applied: S.zoomApplied };
    CFG.smoothZoom = false;
    CFG.zoom = 1.05;
    h.dbg.applyZoom();
    const snap = { gsc: window.gsc, shown: S.zoomShown };
    CFG.zoom = 1;
    h.dbg.applyZoom();
    const snapBack = { gsc: window.gsc, applied: S.zoomApplied };
    out.zoom = { base, first, mid, landed, backMid, back, snap, snapBack };

    // Escape closes the picker first.
    const themeBtn = [...panel.children[0].children].find((el) => String(el.className).includes('sob-theme'));
    const pick = document.querySelector('.sob-pick');
    if (themeBtn) themeBtn.click();
    const pickOpen = vis(pick);
    press('Escape');
    out.esc = { open: pickOpen, pickAfter: vis(pick), panelAfter: panel.style.display };
    press('Escape');
    out.esc.panelClosed = panel.style.display;
    press('F7');
    out.esc.panelBack = panel.style.display;

    // Restore everything.
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    CFG.tab = prevTab;
    CFG.zoom = prevZoom;
    CFG.smoothZoom = prevSmooth;
    S.srvFilter = prevFilter;
    S.zoomApplied = prevZoomApplied;
    S.zoomShown = prevZoomShown;
    S.zoomAt = prevZoomAt;
    if (prevSos === undefined) delete window.sos; else window.sos = prevSos;
    if (prevGsc === undefined) { try { delete window.gsc; } catch (e) {} } else window.gsc = prevGsc;
    if (prevDesired === undefined) { try { delete window.desired_gsc; } catch (e) {} } else window.desired_gsc = prevDesired;
    if (window.slither && prevSct !== undefined) window.slither.sct = prevSct;
    const prevTabBtn = tabBtn(prevTab);
    if (prevTabBtn) prevTabBtn.click();
    if (prevUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prevUi);
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    h.dbg.clearSearch();
    h.dbg.syncPanel();
    h.dbg.applyTheme();
    h.dbg.refreshServerList(true);
    h.dbg.paint();
    panel.style.display = prevDisplay;
    h.dbg.applyVisibility();
    return out;
  })()`);
  assert.equal(nextUi12.filter.hasRow, true, 'the server filter row exists');
  assert.equal(nextUi12.filter.tab, 'play');
  assert.equal(nextUi12.filter.adv, '1');
  assert.equal(nextUi12.filter.placeholder, 'filter servers');
  assert.equal(nextUi12.filter.aria, 'Filter servers');
  assert.equal(nextUi12.filter.rows, 4, 'the card shows the top four servers');
  assert.equal(nextUi12.filter.count, '6 servers');
  assert.equal(nextUi12.filter.one.rows, 1, 'the filter searches the full list');
  assert.equal(nextUi12.filter.one.first, '2.2.2.2:444');
  assert.equal(nextUi12.filter.one.count, '1 of 6 servers');
  assert.equal(nextUi12.filter.id.rows, 1);
  assert.equal(nextUi12.filter.id.first, '2.2.2.2:444', 'a #id finds the server by its id');
  assert.equal(nextUi12.filter.none.rows, 1);
  assert.equal(nextUi12.filter.none.text, 'no server matches');
  assert.equal(nextUi12.filter.none.count, '0 of 6 servers');
  assert.equal(nextUi12.filter.cleared.rows, 4);
  assert.equal(nextUi12.filter.cleared.count, '6 servers');
  assert.equal(nextUi12.file.hasBtn, true, 'the load file button exists');
  assert.equal(nextUi12.file.hasInput, true, 'the hidden file input exists');
  assert.equal(nextUi12.file.display, 'none');
  assert.equal(nextUi12.file.accept, '.json,application/json');
  assert.deepEqual(nextUi12.file.row, ['backup', 'restore', 'load file']);
  assert.equal(nextUi12.file.cfgTab, 10, 'the load file button adds no body child');
  assert.equal(nextUi12.file.backup.boxApp, 'slither-wraith');
  assert.equal(nextUi12.file.backup.saved, 'file loaded \u00b7 press restore');
  assert.equal(nextUi12.file.backup.restore, 'press again', 'a backup file arms the restore');
  assert.equal(nextUi12.file.backup.cls, 'sob-mini on');
  assert.equal(nextUi12.file.config.boxZoom, nextUi12.prev.zoom, 'a config file fills the box with the settings');
  assert.equal(nextUi12.file.config.saved, 'file loaded \u00b7 press import');
  assert.equal(nextUi12.file.config.restore, 'restore', 'a config file disarms the restore');
  assert.equal(nextUi12.file.bad.saved, 'bad file');
  assert.equal(nextUi12.file.bad.boxZoom, nextUi12.prev.zoom, 'a bad file leaves the box alone');
  assert.equal(nextUi12.tab.active, 'tune', 'a tab click opens the tab');
  assert.equal(nextUi12.tab.saved, 'tune', 'a tab click saves the tab');
  assert.match(nextUi12.tab.title, /\(key 3\)$/);
  assert.equal(nextUi12.tab.key2.active, 'stats', '2 opens the stats tab');
  assert.equal(nextUi12.tab.key2.saved, 'stats');
  assert.equal(nextUi12.tab.key4.active, 'config', '4 opens the config tab');
  assert.equal(nextUi12.tab.key1.active, 'play', '1 opens the play tab');
  assert.equal(nextUi12.tab.typing.active, 'play', 'typing in a box never switches tabs');
  assert.equal(nextUi12.zoom.first.shown, 1, 'zoom 1 keeps the shown zoom at 1');
  assert.ok(nextUi12.zoom.mid.gsc > nextUi12.zoom.base && nextUi12.zoom.mid.gsc < 1.05 * nextUi12.zoom.base, 'smooth zoom glides toward the new level');
  assert.ok(nextUi12.zoom.mid.shown > 1 && nextUi12.zoom.mid.shown < 1.05);
  assert.ok(Math.abs(nextUi12.zoom.landed.gsc - 1.05 * nextUi12.zoom.base) < 1e-4, 'the glide lands on the new zoom');
  assert.equal(nextUi12.zoom.landed.applied, true);
  assert.ok(nextUi12.zoom.backMid.gsc > nextUi12.zoom.base && nextUi12.zoom.backMid.gsc < 1.05 * nextUi12.zoom.base, 'the way back to 1.00x glides too');
  assert.ok(nextUi12.zoom.backMid.shown > 1 && nextUi12.zoom.backMid.shown < 1.05);
  assert.ok(Math.abs(nextUi12.zoom.back.gsc - nextUi12.zoom.base) < 1e-9, 'the glide lands on the game zoom');
  assert.equal(nextUi12.zoom.back.applied, false);
  assert.ok(Math.abs(nextUi12.zoom.snap.gsc - 1.05 * nextUi12.zoom.base) < 1e-4, 'smooth zoom off snaps at once');
  assert.equal(nextUi12.zoom.snap.shown, 1.05);
  assert.ok(Math.abs(nextUi12.zoom.snapBack.gsc - nextUi12.zoom.base) < 1e-9);
  assert.equal(nextUi12.zoom.snapBack.applied, false);
  assert.equal(nextUi12.esc.open, 'flex', 'the theme picker opens');
  assert.equal(nextUi12.esc.pickAfter, 'none', 'Escape closes the picker first');
  assert.notEqual(nextUi12.esc.panelAfter, 'none', 'the panel stays open');
  assert.equal(nextUi12.esc.panelClosed, 'none', 'a second Escape closes the panel');
  assert.equal(nextUi12.esc.panelBack, 'block', 'F7 opens the panel again');

  // 10an. Stop at champion, daily kills, minimap death zones and game filter (6.70.0).
  const nextUi13 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const S = h.S;
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const panel = document.querySelector('.sob-panel');
    const prevCfg = JSON.parse(JSON.stringify(CFG));
    const prevMode = CFG.mode;
    const prevTab = CFG.tab;
    const prevUi = localStorage.getItem('sl.ui');
    const prevDaily = localStorage.getItem('sl.daily');
    const prevChamp = localStorage.getItem('sl.champ');
    const prevDisplay = panel.style.display;
    const restoreKey = (obj, key, val) => {
      if (val === undefined) delete obj[key];
      else obj[key] = val;
    };
    const prev = {
      halted: S.halted, state: S.state, kind: S.kind, joinAt: S.joinAt, restartAt: S.restartAt,
      backoffMs: S.backoffMs, champSeen: S.champSeen, champAt: S.champAt, champShot: S.champShot,
      champ: JSON.parse(JSON.stringify(S.champ || null)), daily: JSON.parse(JSON.stringify(S.daily || null)),
      kills: S.kills, runOpen: S.runOpen, deadZones: JSON.parse(JSON.stringify(S.deadZones || [])),
      deathSpot: S.deathSpot ? JSON.parse(JSON.stringify(S.deathSpot)) : null,
      victory: window.victory, wantVictory: window.want_victory_message, victoryScore: window.victory_score,
      saveBtn: window.save_btn, logLen: Array.isArray(S.log) ? S.log.length : 0,
      mcFilter: window.mc && window.mc.style ? window.mc.style.filter : undefined,
    };
    if (panel.style.display === 'none') panel.style.display = 'block';
    const modeBtn = document.querySelector('.sob-mode');
    if (modeBtn && modeBtn.textContent !== 'advanced') modeBtn.click();
    const tabs = document.querySelector('.sob-tabs');
    const tabBtn = (name) => tabs && [...tabs.querySelectorAll('button')].find((b) => b.textContent === name);
    const saved = () => document.querySelector('.sob-saved').textContent;
    const vis = (el) => (el ? getComputedStyle(el).display : null);
    const playTab = tabBtn('play');
    if (playTab) playTab.click();

    // Stop at champion.
    const box = document.createElement('input');
    window.victory = box;
    window.want_victory_message = true;
    window.victory_score = 640;
    const clicks = [];
    window.save_btn = { elem: { click() { clicks.push(box.value); } }, disabled: false };
    CFG.championMsg = 'gg wp';
    CFG.autoChampion = true;
    CFG.stopChampion = true;
    CFG.enabled = true;
    CFG.sound = false;
    CFG.autoShotChampion = false;
    S.halted = false;
    S.champSeen = false;
    S.champAt = 0;
    S.champShot = false;
    box.value = 'old';
    h.dbg.championTick(performance.now());
    out.champ = {
      halted: S.halted, state: S.state, kind: S.kind, joinAt: S.joinAt, restartAt: S.restartAt, backoffMs: S.backoffMs,
      seen: S.champSeen, value: box.value, clicks: clicks.length,
      log: S.log.slice(prev.logLen).some((e) => /champion: stop at champion, autopilot stopped/.test(String(e && e.msg))),
      loop: h.dbg.loopState({ halted: true, code: 'CHAMP', loops: 2, full: true }, 0).text,
      title: (() => { CFG.tabTitle = true; const t = h.dbg.tabTitleText(); CFG.tabTitle = prevCfg.tabTitle; return t; })(),
    };
    h.dbg.championTick(S.champAt + 5000);
    out.champ.clicksAfter = clicks.length;
    const stopRow = [...body.children].find((el) => el.querySelector && el.querySelector('.sob-check') && /stop at champion/.test(el.textContent));
    out.champ.row = {
      exists: !!stopRow,
      tab: stopRow ? stopRow.getAttribute('data-tab') : 'x',
      adv: stopRow ? stopRow.getAttribute('data-adv') : 'x',
      visible: vis(stopRow),
    };
    if (stopRow) {
      const cb = stopRow.querySelector('.sob-check');
      CFG.stopChampion = false;
      h.dbg.syncPanel();
      cb.click();
      out.champ.rowOn = { cfg: CFG.stopChampion, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').stopChampion };
      cb.click();
      out.champ.rowOff = { cfg: CFG.stopChampion, saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').stopChampion };
    }

    // Daily kills.
    const todayKey = h.dbg.dayStamp(Date.now());
    localStorage.removeItem('sl.daily');
    S.kills = 3;
    h.dbg.recordDaily(900, 60000, 'enemy', Date.now());
    S.kills = 2;
    h.dbg.recordDaily(500, 30000, 'wall', Date.now());
    const storedDay = JSON.parse(localStorage.getItem('sl.daily') || '{}').days[todayKey];
    S.kills = 0;
    S.runOpen = false;
    S.daily = { days: { [todayKey]: { runs: 2, best: 900, ms: 60000, last: 500, kills: 5 } } };
    h.dbg.paint();
    const dayKills = document.querySelector('.sob-daykills');
    out.kills = {
      stored: storedDay ? storedDay.kills : null,
      runs: storedDay ? storedDay.runs : null,
      text: dayKills ? dayKills.textContent : '',
      attr: dayKills ? dayKills.getAttribute('data-kills') : '',
      tab: dayKills ? dayKills.getAttribute('data-tab') : 'x',
      adv: dayKills ? dayKills.getAttribute('data-adv') : 'x',
    };
    S.daily = { days: { [todayKey]: { runs: 1, best: 900, ms: 60000, last: 500 } } };
    h.dbg.paint();
    out.kills.zero = dayKills ? dayKills.textContent : '';

    // Minimap death zones.
    const mm = document.querySelector('.sob-minimap');
    const ctx = mm ? mm.getContext('2d') : null;
    const origMove = ctx ? ctx.moveTo : null;
    let moves = 0;
    if (ctx) ctx.moveTo = function () { moves += 1; return origMove.apply(this, arguments); };
    S.x = 100;
    S.y = 200;
    S.heads = [];
    S.radarFoods = [];
    S.deadZones = [];
    S.deathSpot = null;
    CFG.minimap = true;
    CFG.hud = true;
    h.dbg.paint();
    const baseMoves = moves;
    S.deadZones = [
      { x: 800, y: 200, until: Date.now() + 60000 },
      { x: 200, y: 200, until: Date.now() - 1000 },
      { x: 300, y: 300 },
    ];
    moves = 0;
    h.dbg.paint();
    const zoneMoves = moves;
    S.deathSpot = { x: 500, y: 500 };
    moves = 0;
    h.dbg.paint();
    const spotMoves = moves;
    if (ctx) ctx.moveTo = origMove;
    out.zones = { base: baseMoves, zones: zoneMoves, spot: spotMoves };

    // Game view filter.
    const filterNow = [...document.querySelectorAll('.sob-skin-now')].find((el) => /^filter /.test(el.textContent));
    const filterBtns = filterNow ? filterNow.nextElementSibling : null;
    const fbtns = filterBtns ? [...filterBtns.querySelectorAll('button')] : [];
    const canvas = window.mc || document.querySelector('canvas');
    const fbtn = (name) => fbtns.find((b) => b.textContent === name);
    const readFilter = () => ({
      cfg: CFG.filter,
      saved: JSON.parse(localStorage.getItem('sl.ui') || '{}').filter,
      line: filterNow ? filterNow.textContent : '',
      css: canvas && canvas.style ? canvas.style.filter : '',
      on: fbtns.filter((b) => b.className.includes('on')).map((b) => b.textContent),
      pressed: fbtns.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent),
      flash: saved(),
    });
    out.filter = {
      line: filterNow ? filterNow.textContent : '',
      title: filterNow ? filterNow.title : '',
      tab: filterNow ? filterNow.getAttribute('data-tab') : 'x',
      adv: filterNow ? filterNow.getAttribute('data-adv') : 'x',
      btns: fbtns.map((b) => b.textContent),
      rowTab: filterBtns ? filterBtns.getAttribute('data-tab') : 'x',
      rowAdv: filterBtns ? filterBtns.getAttribute('data-adv') : 'x',
    };
    if (fbtn('warm')) fbtn('warm').click();
    out.filter.warm = readFilter();
    if (fbtn('night')) fbtn('night').click();
    out.filter.night = readFilter();
    if (fbtn('none')) fbtn('none').click();
    out.filter.none = readFilter();
    out.filter.norm = [h.dbg.normFilter(' BRIGHT '), h.dbg.normFilter('zzz'), h.dbg.normFilter(null)];
    out.filter.cssMap = [h.dbg.filterCss('bright'), h.dbg.filterCss('night'), h.dbg.filterCss('warm'), h.dbg.filterCss('none')];

    // Restore everything.
    Object.assign(CFG, prevCfg);
    CFG.human = JSON.parse(JSON.stringify(prevCfg.human));
    CFG.keys = Object.assign({}, prevCfg.keys);
    CFG.tab = prevTab;
    S.halted = prev.halted;
    S.state = prev.state;
    S.kind = prev.kind;
    S.joinAt = prev.joinAt;
    S.restartAt = prev.restartAt;
    S.backoffMs = prev.backoffMs;
    S.champSeen = prev.champSeen;
    S.champAt = prev.champAt;
    S.champShot = prev.champShot;
    S.champ = prev.champ;
    S.daily = prev.daily;
    S.kills = prev.kills;
    S.runOpen = prev.runOpen;
    S.deadZones = prev.deadZones;
    S.deathSpot = prev.deathSpot;
    restoreKey(window, 'victory', prev.victory);
    restoreKey(window, 'want_victory_message', prev.wantVictory);
    restoreKey(window, 'victory_score', prev.victoryScore);
    restoreKey(window, 'save_btn', prev.saveBtn);
    if (window.mc && window.mc.style && prev.mcFilter !== undefined) window.mc.style.filter = prev.mcFilter;
    if (prevDaily === null) localStorage.removeItem('sl.daily'); else localStorage.setItem('sl.daily', prevDaily);
    if (prevChamp === null) localStorage.removeItem('sl.champ'); else localStorage.setItem('sl.champ', prevChamp);
    if (prevUi === null) localStorage.removeItem('sl.ui'); else localStorage.setItem('sl.ui', prevUi);
    const prevTabBtn = tabBtn(prevTab);
    if (prevTabBtn) prevTabBtn.click();
    if (modeBtn && modeBtn.textContent !== prevMode) modeBtn.click();
    h.dbg.syncPanel();
    h.dbg.applyTheme();
    h.dbg.paint();
    panel.style.display = prevDisplay;
    h.dbg.applyVisibility();
    return out;
  })()`);
  assert.equal(nextUi13.champ.halted, true, 'stop at champion halts the autopilot');
  assert.equal(nextUi13.champ.state, 'CHAMP');
  assert.equal(nextUi13.champ.kind, 'off');
  assert.equal(nextUi13.champ.joinAt, 0);
  assert.equal(nextUi13.champ.restartAt, 0);
  assert.equal(nextUi13.champ.backoffMs, 0);
  assert.equal(nextUi13.champ.seen, true, 'the win is still counted');
  assert.equal(nextUi13.champ.value, 'gg wp', 'the saved message still fills the box');
  assert.equal(nextUi13.champ.clicks, 0, 'save message is never pressed');
  assert.equal(nextUi13.champ.clicksAfter, 0, 'save message stays unpressed');
  assert.equal(nextUi13.champ.log, true, 'the log says why it stopped');
  assert.equal(nextUi13.champ.loop, 'fullauto: stopped: champion \u00b7 loop 2');
  assert.ok(nextUi13.champ.title.startsWith('champion'), 'the tab title says champion');
  assert.equal(nextUi13.champ.row.exists, true, 'the stop at champion row exists');
  assert.equal(nextUi13.champ.row.tab, 'play');
  assert.equal(nextUi13.champ.row.adv, null, 'the row stays visible in simple mode');
  assert.notEqual(nextUi13.champ.row.visible, 'none', 'the row shows on the play tab');
  assert.equal(nextUi13.champ.rowOn.cfg, true, 'the row turns stop at champion on');
  assert.equal(nextUi13.champ.rowOn.saved, true, 'the row saves the choice');
  assert.equal(nextUi13.champ.rowOff.cfg, false, 'the row turns stop at champion off');
  assert.equal(nextUi13.champ.rowOff.saved, false);
  assert.equal(nextUi13.kills.stored, 5, 'daily kills add up across runs');
  assert.equal(nextUi13.kills.runs, 2);
  assert.equal(nextUi13.kills.text, 'today kills 5 \u00b7 5.0/min');
  assert.equal(nextUi13.kills.attr, '5');
  assert.equal(nextUi13.kills.tab, 'stats');
  assert.equal(nextUi13.kills.adv, null, 'the today kills line stays visible in simple mode');
  assert.equal(nextUi13.kills.zero, 'today kills 0', 'old days without kills read as zero');
  assert.equal(nextUi13.zones.base, 1, 'only the self arrow moves with no zones');
  assert.equal(nextUi13.zones.zones, 5, 'two live zones draw two crosses');
  assert.equal(nextUi13.zones.spot, 7, 'the last death spot adds its own cross');
  assert.equal(nextUi13.filter.line, 'filter none');
  assert.equal(nextUi13.filter.title, 'Game view filter: none, bright, night or warm');
  assert.equal(nextUi13.filter.tab, 'play');
  assert.equal(nextUi13.filter.adv, '1');
  assert.deepEqual(nextUi13.filter.btns, ['none', 'bright', 'night', 'warm']);
  assert.equal(nextUi13.filter.rowTab, 'play');
  assert.equal(nextUi13.filter.rowAdv, '1');
  assert.equal(nextUi13.filter.warm.cfg, 'warm');
  assert.equal(nextUi13.filter.warm.saved, 'warm', 'the filter choice is saved');
  assert.equal(nextUi13.filter.warm.line, 'filter warm');
  assert.equal(nextUi13.filter.warm.css, 'sepia(0.25) saturate(1.15)', 'the game canvas gets the filter');
  assert.deepEqual(nextUi13.filter.warm.on, ['warm']);
  assert.deepEqual(nextUi13.filter.warm.pressed, ['warm']);
  assert.equal(nextUi13.filter.warm.flash, 'filter warm');
  assert.equal(nextUi13.filter.night.cfg, 'night');
  assert.equal(nextUi13.filter.night.line, 'filter night');
  assert.equal(nextUi13.filter.night.css, 'brightness(0.85) contrast(1.1)');
  assert.deepEqual(nextUi13.filter.night.on, ['night']);
  assert.equal(nextUi13.filter.none.cfg, 'none');
  assert.equal(nextUi13.filter.none.line, 'filter none');
  assert.equal(nextUi13.filter.none.css, '', 'none clears the canvas filter');
  assert.deepEqual(nextUi13.filter.none.on, ['none']);
  assert.equal(nextUi13.filter.none.flash, 'filter none');
  assert.deepEqual(nextUi13.filter.norm, ['bright', 'none', 'none']);
  assert.deepEqual(nextUi13.filter.cssMap, ['brightness(1.15)', 'brightness(0.85) contrast(1.1)', 'sepia(0.25) saturate(1.15)', '']);

  // 10ao. UI pass: simple mode rows, checkbox and slider styles, footer sticky,
  // panel width, theme dot and advanced mode button (6.71.0).
  const nextUi14 = await evaluate(`(async () => {
    const h = document[Symbol.for('f7a2')];
    const CFG = h.CFG;
    const out = {};
    const body = document.querySelector('.sob-body');
    const panel = document.querySelector('.sob-panel');
    const prevMode = CFG.mode;
    const prevTab = CFG.tab;
    const prevDisplay = panel.style.display;
    const prevScroll = body.scrollTop;
    if (panel.style.display === 'none') panel.style.display = 'block';
    const modeBtn = document.querySelector('.sob-mode');
    const tabs = document.querySelector('.sob-tabs');
    const tabBtn = (name) => tabs && [...tabs.querySelectorAll('button')].find((b) => b.textContent === name);
    const cs = (el, pseudo) => (el ? getComputedStyle(el, pseudo || null) : null);
    const vis = (el) => (el ? cs(el).display : null);
    const rowBy = (label) => [...body.children].find((el) => el.querySelector && el.querySelector('.sob-check') && [...el.children].some((c) => c.textContent === label));
    const lineBy = (cls) => [...body.children].find((el) => el.classList && el.classList.contains(cls));
    const setMode = (name) => {
      if (modeBtn && modeBtn.textContent !== name) modeBtn.click();
    };

    // Simple mode: the moved rows and lines are hidden, the essentials show.
    setMode('simple');
    const simpleRows = {};
    for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
      const row = rowBy(label);
      simpleRows[label] = { exists: !!row, adv: row ? row.getAttribute('data-adv') : 'x', display: vis(row) };
    }
    const simpleLines = {};
    for (const cls of ['sob-rate', 'sob-survive', 'sob-kpm', 'sob-boost', 'sob-loop', 'sob-fpsrow', 'sob-tilt', 'sob-pace', 'sob-budget']) {
      const line = lineBy(cls);
      simpleLines[cls] = { exists: !!line, adv: line ? line.getAttribute('data-adv') : 'x', display: vis(line) };
    }
    const keepRows = {};
    for (const label of ['full auto', 'tilt guard', 'stop at champion']) {
      const row = rowBy(label);
      keepRows[label] = { exists: !!row, adv: row ? row.getAttribute('data-adv') : 'x', display: vis(row) };
    }
    const keepCards = {};
    for (const cls of ['sob-runs', 'sob-sesscard', 'sob-goals', 'sob-daykills', 'sob-bars', 'sob-week', 'sob-diag', 'sob-foot']) {
      const el = lineBy(cls);
      keepCards[cls] = { exists: !!el, adv: el ? el.getAttribute('data-adv') : 'x', display: vis(el) };
    }
    const pick = document.querySelector('.sob-pick');
    out.simple = {
      mode: panel.dataset.mode,
      rows: simpleRows,
      lines: simpleLines,
      keepRows,
      keepCards,
      pickAdv: pick ? pick.getAttribute('data-adv') : 'x',
      tabsDisplay: vis(tabs),
      searchDisplay: vis(document.querySelector('.sob-search-row')),
    };

    // Styles that do not depend on the mode.
    const check = [...document.querySelectorAll('.sob-check')].find((b) => b.checked) || document.querySelector('.sob-check');
    const btn = document.querySelector('.sob-btn');
    const foot = document.querySelector('.sob-foot');
    const theme = document.querySelector('.sob-theme');
    const title = document.querySelector('.sob-title');
    const close = document.querySelector('.sob-x');
    const tab = document.querySelector('.sob-tab');
    const mini = document.querySelector('.sob-mini');
    const tempSrv = document.createElement('button');
    tempSrv.className = 'sob-srv';
    tempSrv.textContent = 'x';
    body.appendChild(tempSrv);
    const srvMinH = cs(tempSrv).minHeight;
    body.removeChild(tempSrv);
    const row = document.querySelector('.sob-row');
    const search = document.querySelector('.sob-search');
    const range = document.querySelector('.sob-slider input[type=range]');
    const sub = document.querySelector('.sob-sub');
    const modeSimpleBg = cs(modeBtn).backgroundColor;
    const themeDot = cs(theme, '::before');
    const temp = document.createElement('div');
    temp.className = 'sob-rbar-empty';
    temp.textContent = 'no runs yet';
    body.appendChild(temp);
    const emptyAlign = cs(temp).textAlign;
    const emptyLine = cs(temp).lineHeight;
    body.removeChild(temp);
    body.scrollTop = body.scrollHeight;
    const footRect = foot.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    out.style = {
      checkW: cs(check).width,
      checkH: cs(check).height,
      checkAppearance: cs(check).appearance || cs(check).webkitAppearance,
      checkBg: cs(check).backgroundImage,
      checkBorder: cs(check).borderTopWidth,
      btnMinH: cs(btn).minHeight,
      btnRadius: cs(btn).borderRadius,
      footPos: cs(foot).position,
      footBottom: cs(foot).bottom,
      footInside: footRect.bottom <= bodyRect.bottom + 1,
      footGap: Math.round(bodyRect.bottom - footRect.bottom),
      panelW: cs(panel).width,
      hudW: cs(document.querySelector('.sob-hud')).width,
      themeDotContent: themeDot.content,
      themeDotW: themeDot.width,
      themeDotBg: themeDot.backgroundColor,
      titleSize: cs(title).fontSize,
      closeW: cs(close).width,
      closeH: cs(close).height,
      tabMinH: cs(tab).minHeight,
      miniMinH: cs(mini).minHeight,
      srvMinH: srvMinH,
      rowMinH: cs(row).minHeight,
      searchMinH: cs(search).minHeight,
      rangeH: cs(range).height,
      subBorder: cs(sub).borderLeftWidth,
      emptyAlign,
      emptyLine,
      modeSimpleBg,
    };

    // Advanced mode: the moved rows show on the play tab and the budget line on stats.
    setMode('advanced');
    const playTab = tabBtn('play');
    if (playTab) playTab.click();
    const advRows = {};
    for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
      const r = rowBy(label);
      advRows[label] = { display: vis(r), tab: r ? r.getAttribute('data-tab') : 'x' };
    }
    const statsTab = tabBtn('stats');
    if (statsTab) statsTab.click();
    const budget = lineBy('sob-budget');
    out.adv = {
      mode: panel.dataset.mode,
      rows: advRows,
      budgetDisplay: vis(budget),
      budgetTab: budget ? budget.getAttribute('data-tab') : 'x',
      modeAdvBg: cs(modeBtn).backgroundColor,
    };

    // Restore.
    setMode(prevMode);
    const prevTabBtn = tabBtn(prevTab);
    if (prevTabBtn) prevTabBtn.click();
    body.scrollTop = prevScroll;
    panel.style.display = prevDisplay;
    h.dbg.applyVisibility();
    return out;
  })()`);
  assert.equal(nextUi14.simple.mode, 'simple');
  for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
    assert.equal(nextUi14.simple.rows[label].exists, true, label + ' row exists');
    assert.equal(nextUi14.simple.rows[label].adv, '1', label + ' is advanced only');
    assert.equal(nextUi14.simple.rows[label].display, 'none', label + ' is hidden in simple mode');
  }
  for (const cls of ['sob-rate', 'sob-survive', 'sob-kpm', 'sob-boost', 'sob-loop', 'sob-fpsrow', 'sob-tilt', 'sob-pace', 'sob-budget']) {
    assert.equal(nextUi14.simple.lines[cls].exists, true, cls + ' line exists');
    assert.equal(nextUi14.simple.lines[cls].adv, '1', cls + ' is advanced only');
    assert.equal(nextUi14.simple.lines[cls].display, 'none', cls + ' is hidden in simple mode');
  }
  for (const label of ['full auto', 'tilt guard', 'stop at champion']) {
    assert.equal(nextUi14.simple.keepRows[label].exists, true, label + ' row exists');
    assert.equal(nextUi14.simple.keepRows[label].adv, null, label + ' stays in simple mode');
    assert.notEqual(nextUi14.simple.keepRows[label].display, 'none', label + ' shows in simple mode');
  }
  for (const cls of ['sob-runs', 'sob-sesscard', 'sob-goals', 'sob-daykills', 'sob-bars', 'sob-week', 'sob-diag', 'sob-foot']) {
    assert.equal(nextUi14.simple.keepCards[cls].exists, true, cls + ' exists');
    assert.equal(nextUi14.simple.keepCards[cls].adv, null, cls + ' stays in simple mode');
    assert.notEqual(nextUi14.simple.keepCards[cls].display, 'none', cls + ' shows in simple mode');
  }
  assert.equal(nextUi14.simple.pickAdv, null, 'the theme picker stays reachable');
  assert.equal(nextUi14.simple.tabsDisplay, 'none', 'the tab bar is hidden in simple mode');
  assert.equal(nextUi14.simple.searchDisplay, 'none', 'the search box is hidden in simple mode');
  assert.equal(nextUi14.style.checkW, '18px', 'the checkbox is 18 px wide');
  assert.equal(nextUi14.style.checkH, '18px', 'the checkbox is 18 px tall');
  assert.equal(nextUi14.style.checkAppearance, 'none', 'the checkbox uses the custom look');
  assert.match(nextUi14.style.checkBg, /svg/, 'the checked box draws a check mark');
  assert.ok(parseFloat(nextUi14.style.checkBorder) >= 1, 'the checkbox has a visible border: ' + nextUi14.style.checkBorder);
  assert.equal(nextUi14.style.btnMinH, '42px', 'the main button is 42 px tall');
  assert.equal(nextUi14.style.btnRadius, '10px');
  assert.equal(nextUi14.style.footPos, 'sticky', 'the footer sticks');
  assert.equal(nextUi14.style.footBottom, '0px', 'the footer sticks at the bottom');
  assert.equal(nextUi14.style.footInside, true, 'the footer is not clipped at the bottom');
  assert.ok(nextUi14.style.footGap >= 0 && nextUi14.style.footGap <= 2, 'the footer sits on the bottom edge: ' + nextUi14.style.footGap);
  assert.equal(nextUi14.style.panelW, '320px', 'the desktop panel is 320 px wide');
  assert.equal(nextUi14.style.hudW, '248px', 'the desktop HUD is 248 px wide');
  assert.notEqual(nextUi14.style.themeDotContent, 'none', 'the theme button shows an accent dot');
  assert.equal(nextUi14.style.themeDotW, '8px');
  assert.notEqual(nextUi14.style.themeDotBg, 'rgba(0, 0, 0, 0)', 'the accent dot has a color');
  assert.equal(nextUi14.style.titleSize, '13px');
  assert.equal(nextUi14.style.closeW, '28px');
  assert.equal(nextUi14.style.closeH, '28px');
  assert.equal(nextUi14.style.tabMinH, '34px');
  assert.equal(nextUi14.style.miniMinH, '24px');
  assert.equal(nextUi14.style.srvMinH, '32px');
  assert.equal(nextUi14.style.rowMinH, '36px');
  assert.equal(nextUi14.style.searchMinH, '30px');
  assert.equal(nextUi14.style.rangeH, '26px');
  assert.equal(nextUi14.style.subBorder, '2px');
  assert.equal(nextUi14.style.emptyAlign, 'center', 'empty states are centered');
  assert.equal(nextUi14.style.emptyLine, '28px');
  assert.equal(nextUi14.adv.mode, 'advanced');
  for (const label of ['auto reconnect', 'champion continue', 'background play', 'keep awake', 'net guard']) {
    assert.notEqual(nextUi14.adv.rows[label].display, 'none', label + ' shows on the play tab');
    assert.equal(nextUi14.adv.rows[label].tab, 'play');
  }
  assert.notEqual(nextUi14.adv.budgetDisplay, 'none', 'the budget line shows on the stats tab');
  assert.equal(nextUi14.adv.budgetTab, 'stats');
  assert.notEqual(nextUi14.adv.modeAdvBg, nextUi14.style.modeSimpleBg, 'the mode button shows the advanced state');

  assert.equal(exceptions.length, 0, `page threw: ${exceptions.join(' | ')}`);
  console.log('browser-e2e: all checks passed (loop line, full auto + fps pill, carbon default, 6-skin picker, update pill + note, radar pixels, wall pill + arc, edge guard, lag guard, anti-stuck, food cluster, spawn shield, hunt assist, value food, config export/import, clearance slider, run csv export, insights card + json export, history cause filters, lowercase labels, RGB hue move + reload, reduce motion, auto join, session/lifetime/history stats, death causes, radar row, today goals, danger alert, health card, steer trace card, records card, last 14 days strip, kill counter, death recap, saved panel position, session goal alert + reset, sound cues + eta, run timeline + goal done history, background play, net guard, pace vs best, auto reconnect, keep awake, review fixes, zoom, error guard, zoom wheel + keys, screenshot, server pill, hud toggle, join countdown, break timer, server picker, skin controls, shot on death, keybinds, low graphics, best server, shot on kill, saved servers, skin picker, best on join, server refresh, leaderboard, ipv6 labels, player name, cosmetic picker, real arena wall, game rank, border pill, shot on best, background picker, real length, real kills, tainted servers, game ping, best rank, moving food, custom background, real game fps, game lag pill, relative zoom, server id, live nick, ui scale, biggest lobby, real turn rate, real heading, minimap size, custom accent color, menu guard, champion screen, team mode, reset panel, real Play button, joining state, code entry guard, champion message, champion wins, champion cue, reset row, stop at goal, copy server, kill cue, server refresh, stale champion message, full low graphics, typed champion message, random cosmetic, reconnect best server, auto low graphics, server sort by players, shot on goal, Enter to apply, reconnect cue, food cluster sync, panel scroll memory, tab title, HUD goal line, budget line, server details, kills goal, close warning, HUD kills line, name chips, server id refresh, join wait, wake wait, radar range, daily budget, config download, minimap death mark, skin picker zoom fix, name line fix, settings search, backup and restore, trackpad wheel step, Escape close, reset defaults run switch, 1440/390 fit, server filter, load file, saved tab, tab keys, smooth zoom, Escape picker, stop at champion, daily kills, minimap death zones, game filter)');

  cdp.close();
  await chrome.close();
  server.close();
}

main().catch(async (err) => {
  console.error('browser-e2e failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});
