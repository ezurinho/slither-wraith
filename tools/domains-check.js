'use strict';

// Domain check in headless Chrome against the real start-page snapshots:
// tests/fixtures/slither-io.html and slither-com-io.html were fetched from
// http://slither.io/ and http://slither.com/io on 2026-12-16 (both 200, same
// 14449-byte HTML, sha256 86a86bbada89f63b57d567ce78558c35a448e294bcbd677169b4ca8c9e465643,
// that loads https://slither.io/s/game1107249518.js). Chrome maps both hostnames
// to 127.0.0.1 so the page runs under the real host and the panel can be driven.
// Run: npm run test:domains
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { connect } = require('./cdp');
const { findBrowser, launch } = require('./chrome');

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = fs.readFileSync(path.join(ROOT, 'slither-wraith.user.js'), 'utf8');
const META = fs.readFileSync(path.join(ROOT, 'slither-wraith.meta.js'), 'utf8');
const SNAP_IO = fs.readFileSync(path.join(ROOT, 'tests/fixtures/slither-io.html'));
const SNAP_COM = fs.readFileSync(path.join(ROOT, 'tests/fixtures/slither-com-io.html'));
const CASES = [
  { urlPath: 'slither.io', path: '/', host: 'slither.io', html: SNAP_IO },
  { urlPath: 'www.slither.io', path: '/', host: 'slither.io', html: SNAP_IO },
  { urlPath: 'slither.com', path: '/io', host: 'slither.com', html: SNAP_COM },
  { urlPath: 'www.slither.com', path: '/io', host: 'slither.com', html: SNAP_COM },
];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0];
      const host = String(req.headers.host || '').replace(/:\d+$/, '');
      const hit = CASES.find((c) => c.path === clean && c.urlPath === host);
      if (!hit) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(hit.html);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function main() {
  for (const host of ['slither.io', 'www.slither.io', 'slither.com', 'www.slither.com']) {
    assert.ok(META.includes(`// @match        *://${host}/*`), `meta matches ${host}`);
    assert.ok(SCRIPT.includes(`// @match        *://${host}/*`), `script matches ${host}`);
  }
  const browser = findBrowser();
  assert.ok(browser, 'Chrome not found; set CHROME_PATH');
  const { server, port } = await serve();
  const chrome = await launch({
    extraArgs: ['--host-resolver-rules=MAP slither.io 127.0.0.1, MAP www.slither.io 127.0.0.1, MAP slither.com 127.0.0.1, MAP www.slither.com 127.0.0.1'],
  });
  const cdp = await connect(chrome.wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    const evaluate = (expression) => cdp.evaluate(expression, sessionId);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await send('Network.setBlockedURLs', { urls: ['*://slither.io/s/*', '*://www.googletagmanager.com/*'] });
    for (const c of CASES) {
      const url = `http://${c.urlPath}:${port}${c.path}`;
      await send('Page.navigate', { url });
      await sleep(500);
      const before = await evaluate(`({ href: location.href, title: document.title, playh: !!document.getElementById('playh'), canvas: !!document.getElementById('csk') })`);
      assert.equal(before.href, url, `page loaded on ${c.urlPath}`);
      // Stub fetch so the update check sees a newer release: the API is the
      // first source (CORS *), and the pill must show on the real page.
      await evaluate(`(() => {
        window.fetch = function (u) {
          const url = String(u);
          if (url.indexOf('api.github.com') >= 0) {
            return Promise.resolve({ ok: true, status: 200, json: function () {
              return Promise.resolve({ tag_name: 'v9.9.9', body: '- Update pill on slither.com', assets: [] });
            } });
          }
          return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(''); }, arrayBuffer: function () { return Promise.resolve(new ArrayBuffer(0)); } });
        };
      })()`);
      await evaluate(SCRIPT);
      await sleep(500);
      const info = await evaluate(`(() => {
        const p = document.querySelector('.sob-panel');
        const pick = document.querySelector('.sob-pick');
        return {
          panel: !!p,
          hud: !!document.querySelector('.sob-hud'),
          stats: !!document.querySelector('.sob-stats'),
          theme: p && p.dataset.theme,
          host: p && p.dataset.host,
          rows: p ? p.querySelectorAll('.sob-row').length : 0,
          upd: document.getElementById('sob-upd') && document.getElementById('sob-upd').textContent,
          stuckRow: p ? [...p.querySelectorAll('.sob-row')].some((r) => /anti-stuck/i.test(r.textContent)) : false,
          pick: pick ? [...pick.querySelectorAll('button')].map((b) => b.textContent) : [],
          title: document.title,
        };
      })()`);
      assert.equal(info.panel, true, `panel mounts on ${url}`);
      assert.equal(info.hud, true, `hud mounts on ${url}`);
      assert.equal(info.stats, true, `stats strip mounts on ${url}`);
      assert.equal(info.theme, 'carbon', `dark default on ${url}`);
      assert.equal(info.host, c.host, `host label on ${url}`);
      assert.ok(info.rows >= 13, `rows present on ${url}`);
      assert.equal(info.stuckRow, true, `anti-stuck row on ${url}`);
      assert.ok(info.pick.includes('rgb'), `rgb skin on ${url}`);
      assert.equal(info.upd, 'update v9.9.9', `update button on ${url}`);
      const updView = await evaluate(`(() => { const a = document.getElementById('sob-upd'); return { state: a.dataset.state, display: a.style.display, tag: a.dataset.tag }; })()`);
      assert.equal(updView.state, 'new', `update state new on ${url}`);
      assert.equal(updView.display, '', `update pill visible on ${url}`);
      assert.equal(updView.tag, '9.9.9');
      console.log(`${url} -> ${info.title} | panel=${info.panel} hud=${info.hud} stats=${info.stats} theme=${info.theme} host=${info.host} rows=${info.rows} stuck=${info.stuckRow} upd=${info.upd} pick=${info.pick.join('/')}`);
    }
  } finally {
    cdp.close();
    await chrome.close();
    server.close();
  }
  console.log('domains-check: slither.io and slither.com/io snapshots pass in headless Chrome');
}

main().catch((err) => {
  console.error('domains-check failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});
