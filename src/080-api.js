  /* ---------------- api ---------------- */

  function api() {
    const self = window.slither;
    if (!self || self.dead) return null;
    if (window.playing === false) return null;

    const snakes = window.slithers || window.snakes || [];
    const foods = window.foods || [];
    const foodCount =
      typeof window.foods_c === "number" ? Math.min(window.foods_c, foods.length) : foods.length;
    const preys = Array.isArray(window.preys) ? window.preys : [];

    return { self: self, snakes: snakes, foods: foods, foodCount: foodCount, preys: preys };
  }

  function radiusOf(s) {
    const sc = typeof s.sc === "number" ? s.sc : 1;
    return Math.max(6, sc * 14.5);
  }

  // Real length: the game shows the score from the fpsls and fmlts tables,
  // not the raw body part count. The tables are built on connect from the
  // server mscps value. Pages without them fall back to sct * 10.
  function lengthOf(self, win) {
    if (!self) return 0;
    const sct = Number(self.sct);
    if (!Number.isFinite(sct)) return 0;
    const w = win || window;
    const rsc = Number(self.rsc);
    const fam = Number(self.fam);
    const idx = Math.max(0, Math.round(sct + (Number.isFinite(rsc) ? rsc : 0)));
    const fl = w && w.fpsls;
    const fm = w && w.fmlts;
    if (
      fl && fm &&
      typeof fl.length === "number" && typeof fm.length === "number" &&
      idx < fl.length && idx < fm.length
    ) {
      const a = Number(fl[idx]);
      const b = Number(fm[idx]);
      if (Number.isFinite(a) && Number.isFinite(b) && b > 0) {
        const v = Math.floor((a + (Number.isFinite(fam) ? fam : 0) / b - 1) * 15 - 5);
        if (Number.isFinite(v) && v > 0) return v;
      }
    }
    return sct * 10;
  }

  // Game server ping: the server list keeps the measured ping in ptm. The
  // chosen server is window.bso; 9999999 means no ping yet.
  function gamePing(win) {
    const w = win || window;
    const ok = function (v) {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n < 9999999 ? Math.round(n) : null;
    };
    const b = w && w.bso;
    if (b && typeof b === "object") {
      const p = ok(b.ptm);
      if (p != null) return p;
    }
    const arr = w && Array.isArray(w.sos) ? w.sos : [];
    const ip = b && typeof b.ip === "string" ? b.ip.trim() : "";
    const po = b && b.po != null ? String(b.po).trim() : "";
    if (!ip) return null;
    for (let i = 0; i < arr.length; i += 1) {
      const s = arr[i];
      if (!s || typeof s !== "object" || s.active === false) continue;
      if (String(s.ip == null ? "" : s.ip).trim() !== ip) continue;
      if (po && String(s.po == null ? "" : s.po).trim() !== po) continue;
      const p = ok(s.ptm);
      if (p != null) return p;
    }
    return null;
  }

  // Real game fps: the game counts redraw calls in window.fps and resets the
  // count every second at window.lrd_mtm (performance.now() ms). The rate
  // since the last reset is the game's own frame rate. Pages without these
  // values fall back to the script frame count.
  function gameFps(win, nowMs) {
    const w = win || window;
    const f = Number(w && w.fps);
    const t = Number(w && w.lrd_mtm);
    if (!Number.isFinite(f) || f <= 0) return null;
    const at = Number.isFinite(nowMs) ? nowMs : now();
    if (!Number.isFinite(t) || t <= 0 || at <= t) return null;
    const ms = at - t;
    if (ms < 200 || ms > 3000) return null;
    const v = Math.round(f / (ms / 1000));
    return Number.isFinite(v) && v > 0 && v < 1000 ? v : null;
  }

  // Game lag: the game sets window.lagging when the server does not answer its
  // ping for 750 ms and slows the simulation with window.lag_mult (0.2-1).
  function gameLag(win) {
    const w = win || window;
    if (!w || w.lagging !== true) return null;
    const m = Number(w.lag_mult);
    const mult = Number.isFinite(m) && m > 0 && m < 1 ? Math.round(m * 100) / 100 : 1;
    return { lagging: true, mult: mult };
  }

  // Game zoom: the game moves gsc toward its own target zoom, which depends
  // on the snake length: 0.64285 + 0.514285714 / max(1, (sct + 16) / 36).
  // The zoom slider is relative to that target, so 1.00x is the game default
  // at any length. Pages without a snake use sgsc or 1.
  function gameZoom(win) {
    const w = win || window;
    const self = w && w.slither;
    const sct = self && Number(self.sct);
    if (Number.isFinite(sct) && sct >= 0) {
      return 0.64285 + 0.514285714 / Math.max(1, (sct + 16) / 36);
    }
    const sg = Number(w && w.sgsc);
    if (Number.isFinite(sg) && sg > 0) return sg;
    return 1;
  }

  // Game turn rate: the game turns the body by mamu * 125 * scang * spang
  // radians per second. mamu is 0.033, spang is 0.4167 and scang drops as the
  // snake grows. Pages without these values return null so the planner keeps
  // the human turn rate.
  function gameTurnRate(win) {
    const w = win || window;
    const self = w && w.slither;
    if (!self) return null;
    const scang = Number(self.scang);
    const spang = Number(self.spang);
    if (!Number.isFinite(scang) || scang <= 0 || scang > 6) return null;
    if (!Number.isFinite(spang) || spang <= 0 || spang > 2) return null;
    const m = Number(w.mamu);
    const mamu = Number.isFinite(m) && m > 0 && m < 1 ? m : 0.033;
    const v = mamu * 125 * scang * spang;
    return Number.isFinite(v) && v > 0.1 && v < 20 ? v : null;
  }

  // Menu guard: the game keeps these flags while the player is in the skin
  // picker, server picker, cosmetic picker or the champion screen. The bot
  // must not press Play while one is open, or it closes the player's menu.
  function menuOpen(win) {
    const w = win || window;
    if (!w) return null;
    if (w.want_victory_message === true) return "champion";
    if (w.choosing_skin === true || w.building_skin === true) return "skin";
    if (w.choosing_server === true) return "server";
    if (w.selecting_cosmetic === true) return "cosmetic";
    if (w.entering_code === true) return "code";
    return null;
  }

  // Joining: the game sets want_play when Play was pressed and connecting
  // while the socket is opening. Both mean the next game is on its way.
  function gameJoining(win) {
    const w = win || window;
    return !!w && (w.want_play === true || w.connecting === true);
  }

  // Champion screen: the game shows it when you are the new champion. The
  // score and nick come from the game victory packet.
  function championInfo(win) {
    const w = win || window;
    if (!w || w.want_victory_message !== true) return null;
    const score = Number(w.victory_score);
    const nick = typeof w.victory_nick === "string" ? w.victory_nick.trim() : "";
    return {
      nick: nick,
      score: Number.isFinite(score) && score > 0 ? Math.round(score) : 0,
    };
  }

  // The game Save Message text box on the champion screen. The global
  // window.victory points at #victory; the DOM query is the fallback.
  function championInput(win) {
    const w = win || window;
    try {
      if (w && w.victory && typeof w.victory === "object" && "value" in w.victory) return w.victory;
    } catch (e) {}
    try {
      return document.getElementById ? document.getElementById("victory") : null;
    } catch (e) {
      return null;
    }
  }

  // Fill the champion message into the Save Message box. Returns the text
  // written, or an empty string when the setting or the box is missing.
  function applyChampionMsg(win) {
    const msg = normChampionMsg(CFG.championMsg);
    const el = championInput(win);
    if (!el) return "";
    try {
      if (el.value !== msg) el.value = msg;
      return msg;
    } catch (e) {
      return "";
    }
  }

  // Team mode: the game sets team_mode and the two team scores while a team
  // round is on.
  function teamInfo(win) {
    const w = win || window;
    if (!w || w.team_mode !== true) return null;
    const a = Number(w.team1_score);
    const b = Number(w.team2_score);
    return {
      a: Number.isFinite(a) && a > 0 ? Math.round(a) : 0,
      b: Number.isFinite(b) && b > 0 ? Math.round(b) : 0,
    };
  }

  // Server address shown in diagnostics: the game keeps the chosen server in
  // window.bso (ip and po). A plain server_ip string is a fallback.
  function serverLabel(win) {
    const w = win || window;
    const b = w && w.bso;
    if (b && typeof b === "object") {
      const ip = typeof b.ip === "string" ? b.ip.trim() : "";
      const po = b.po != null ? String(b.po).trim() : "";
      if (ip) return serverAddr(ip, po);
    }
    if (w && typeof w.server_ip === "string" && w.server_ip.trim()) return w.server_ip.trim();
    return "";
  }

  // Server id: the game shows "server N" from window.real_sid.
  function serverId(win) {
    const w = win || window;
    const v = Number(w && w.real_sid);
    return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  }

  // Server picker: the game keeps its server list in window.sos (ip, po, ptm,
  // ac, active). ptm is the ping time in ms; 9999999 means no ping yet.
  function serverList(win, limit, byPlayers) {
    const w = win || window;
    const arr = w && Array.isArray(w.sos) ? w.sos : [];
    const out = [];
    const seen = {};
    for (let i = 0; i < arr.length; i += 1) {
      const s = arr[i];
      if (!s || typeof s !== "object") continue;
      if (s.active === false) continue;
      // The game marks a server tainted when a connect to it stalls and
      // skips it when it picks a server. The picker does the same.
      if (s.tainted === true) continue;
      const ip = typeof s.ip === "string" ? s.ip.trim() : "";
      const po = s.po != null ? String(s.po).trim() : "";
      if (!ip || !po) continue;
      const label = serverAddr(ip, po);
      if (seen[label]) continue;
      seen[label] = true;
      const rawPtm = Number(s.ptm);
      const rawAc = Number(s.ac);
      const ptm = Number.isFinite(rawPtm) && rawPtm < 9999999 ? Math.round(rawPtm) : -1;
      const rawSid = Number(s.sid);
      out.push({
        ip: ip,
        po: po,
        label: label,
        ptm: ptm,
        ac: Number.isFinite(rawAc) ? Math.max(0, Math.round(rawAc)) : 0,
        sid: Number.isFinite(rawSid) && rawSid > 0 ? Math.round(rawSid) : 0,
        active: s.active !== false,
      });
    }
    if (byPlayers === true) {
      out.sort(function (a, b) {
        if (a.active !== b.active) return a.active ? -1 : 1;
        if (a.ac !== b.ac) return b.ac - a.ac;
        const ap = a.ptm >= 0 ? a.ptm : 9999999;
        const bp = b.ptm >= 0 ? b.ptm : 9999999;
        return ap - bp;
      });
    } else {
      out.sort(function (a, b) {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const ap = a.ptm >= 0 ? a.ptm : 9999999;
        const bp = b.ptm >= 0 ? b.ptm : 9999999;
        if (ap !== bp) return ap - bp;
        return b.ac - a.ac;
      });
    }
    const n = Math.max(1, Math.round(Number(limit) || 4));
    return out.slice(0, n);
  }

  function bestServer(win) {
    const list = serverList(win, 1000);
    let best = null;
    for (let i = 0; i < list.length; i += 1) {
      const s = list[i];
      if (s.ptm < 0) continue;
      if (!best || s.ptm < best.ptm || (s.ptm === best.ptm && s.ac > best.ac)) best = s;
    }
    return best || list[0] || null;
  }

  function cleanHost(h) {
    let s = String(h == null ? "" : h).trim();
    if (s.charAt(0) === "[" && s.charAt(s.length - 1) === "]") s = s.slice(1, -1);
    return s;
  }

  function serverAddr(ip, po) {
    const host = cleanHost(ip);
    if (!host) return "";
    const port = po != null ? String(po).trim() : "";
    const h = host.indexOf(":") >= 0 ? "[" + host + "]" : host;
    return port ? h + ":" + port : h;
  }

  function parseServer(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!s) return null;
    let host = "";
    let port = "";
    if (s.charAt(0) === "[") {
      const end = s.indexOf("]");
      if (end < 0 || s.charAt(end + 1) !== ":") return null;
      host = s.slice(1, end);
      port = s.slice(end + 2);
    } else {
      const i = s.lastIndexOf(":");
      if (i <= 0) return null;
      host = s.slice(0, i);
      port = s.slice(i + 1);
    }
    host = host.trim();
    port = port.trim();
    if (!host || !/^[A-Za-z0-9._:-]+$/.test(host)) return null;
    if (!/^\d{1,5}$/.test(port)) return null;
    const p = Number(port);
    if (!(p >= 1 && p <= 65535)) return null;
    const label = host.indexOf(":") >= 0 ? "[" + host + "]:" + p : host + ":" + p;
    return { ip: host, po: String(p), label: label };
  }

  function setServer(ip, port) {
    const host = cleanHost(ip);
    const p = Number(port);
    if (!host || !Number.isFinite(p) || p < 1 || p > 65535) return false;
    try {
      if (typeof window.forceOnce === "function") {
        window.forceOnce(host, Math.round(p), null);
        return true;
      }
      if (typeof window.forceServer === "function") {
        window.forceServer(host, Math.round(p));
        return true;
      }
    } catch (e) {}
    return false;
  }

  function joinServer(ip, port) {
    const host = cleanHost(ip);
    const p = Number(port);
    if (!host || !Number.isFinite(p) || p < 1 || p > 65535) {
      return { ok: false, reason: "bad server" };
    }
    if (!setServer(host, p)) return { ok: false, reason: "no server hook" };
    S.forcedServer = serverAddr(host, Math.round(p));
    if (window.playing === true) return { ok: true, live: true, connected: false };
    const btn = typeof playButton === "function" ? playButton() : null;
    if (btn) {
      try {
        btn.click();
        return { ok: true, live: false, connected: true };
      } catch (e) {}
    }
    if (typeof window.connect === "function") {
      try {
        window.connect();
        return { ok: true, live: false, connected: true };
      } catch (e) {}
    }
    return { ok: true, live: false, connected: false };
  }

  function clearServer() {
    let ok = !!S.forcedServer;
    try {
      if (window.forcing === true) ok = true;
      if (window.fobso) ok = true;
      window.forcing = false;
      window.fobso = null;
    } catch (e) {}
    S.forcedServer = "";
    return ok;
  }

  function applyBestServer() {
    if (S.forcedServer) return null;
    const s = bestServer(window);
    if (!s) return null;
    if (!setServer(s.ip, s.po)) return null;
    S.forcedServer = s.label;
    return s;
  }

  function serverNowText() {
    const cur = serverLabel(window);
    if (cur) {
      const sid = serverId(window);
      return "server " + cur + (sid ? " \u00b7 #" + sid : "");
    }
    if (S.forcedServer) return "server set " + S.forcedServer + " \u00b7 next join";
    if (CFG.autoBestServer === true) return "server auto \u00b7 best on join";
    return "server auto";
  }

  // Copy target for the server card: the forced server while on the menu,
  // else the server the game is on now. Empty when there is no address.
  function serverCopyText(win, forced) {
    const w = win || window;
    const f = forced != null ? String(forced) : (S.forcedServer || "");
    if (w && w.playing !== true && f) return f;
    const cur = serverLabel(w);
    if (cur) return cur;
    return f;
  }

  // Real server list refresh: the page has its own getData() and the game its
  // own loadSos(), the same pair it uses at boot for https://slither.io/i80124.txt.
  // Returns "fetch" when the request started, or "" when the page lacks them.
  const SOS_URL = "https://slither.io/i80124.txt";
  function requestServerList(win, done) {
    const w = win || window;
    const finish = function (ok) {
      if (typeof done !== "function") return;
      try { done(ok, serverList(w, 1000).length); } catch (e) {}
    };
    try {
      if (typeof w.getData === "function" && typeof w.loadSos === "function") {
        w.getData(SOS_URL, {
          f: function (data, state) {
            if (state !== "success") {
              finish(false);
              return;
            }
            const hadForcing = Object.prototype.hasOwnProperty.call(w, "forcing");
            const wasForcing = w.forcing;
            let ok = true;
            try {
              w.forcing = false;
              w.loadSos(data);
            } catch (e) {
              ok = false;
            } finally {
              try {
                if (hadForcing) w.forcing = wasForcing;
                else delete w.forcing;
              } catch (e) {}
            }
            finish(ok);
          },
        });
        return "fetch";
      }
    } catch (e) {}
    return "";
  }

  function readSavedServers() {
    const out = [];
    const seen = {};
    try {
      const raw = localStorage.getItem(SRV_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return out;
      for (let i = 0; i < arr.length && out.length < SRV_MAX; i += 1) {
        const item = arr[i];
        const text = typeof item === "string" ? item : item && typeof item === "object" ? (item.label || (item.ip != null && item.po != null ? item.ip + ":" + item.po : "")) : "";
        const p = parseServer(text);
        if (!p || seen[p.label]) continue;
        seen[p.label] = true;
        out.push(p);
      }
    } catch (e) {}
    return out;
  }

  function writeSavedServers(list) {
    const labels = [];
    const seen = {};
    const arr = Array.isArray(list) ? list : [];
    for (let i = 0; i < arr.length && labels.length < SRV_MAX; i += 1) {
      const item = arr[i];
      const text = typeof item === "string" ? item : item && typeof item === "object" ? (item.label || (item.ip != null && item.po != null ? item.ip + ":" + item.po : "")) : "";
      const p = parseServer(text);
      if (!p || seen[p.label]) continue;
      seen[p.label] = true;
      labels.push(p.label);
    }
    try {
      if (labels.length) localStorage.setItem(SRV_KEY, JSON.stringify(labels));
      else localStorage.removeItem(SRV_KEY);
    } catch (e) {}
    return labels;
  }

  function saveServer(ip, port) {
    const p = parseServer(serverAddr(ip, port));
    if (!p) return false;
    const list = readSavedServers();
    if (!list.some(function (s) { return s.label === p.label; })) {
      list.push(p);
      if (list.length > SRV_MAX) list.shift();
      writeSavedServers(list);
    }
    return true;
  }

  function removeSavedServer(label) {
    const p = parseServer(label);
    if (!p) return false;
    const list = readSavedServers();
    const next = list.filter(function (s) { return s.label !== p.label; });
    if (next.length === list.length) return false;
    writeSavedServers(next);
    return true;
  }

  function clearSavedServers() {
    try {
      localStorage.removeItem(SRV_KEY);
    } catch (e) {}
    return true;
  }

  // Skin controls: the game reads localStorage.snakercv on connect and calls
  // setSkin(slither, cv, null) while live. Skin 42 is skipped unless the 2016
  // flag is on, matching the game's own next / prev buttons.
  function skinMax() {
    const m = Number(window.max_skin_cv);
    return Number.isFinite(m) && m > 0 ? Math.floor(m) : 64;
  }
  function skinCurrent() {
    const self = window.slither;
    if (self && Number.isFinite(Number(self.rcv))) return Math.round(Number(self.rcv));
    try {
      const raw = localStorage.getItem("snakercv");
      if (raw != null && raw !== "") {
        const v = Number(raw);
        if (Number.isFinite(v)) return Math.round(v);
      }
    } catch (e) {}
    return -1;
  }
  function skinApply(cv) {
    const max = skinMax();
    let n = Math.round(Number(cv));
    if (!Number.isFinite(n)) n = 0;
    n = ((n % (max + 1)) + (max + 1)) % (max + 1);
    if (!window.gw2k16 && n === 42) n = n + 1 > max ? 0 : n + 1;
    try {
      localStorage.setItem("snakercv", String(n));
      localStorage.setItem("want_custom_skin", "0");
    } catch (e) {}
    const self = window.slither;
    if (self && typeof window.setSkin === "function") {
      try {
        window.setSkin(self, n, null);
        self.rcv = n;
      } catch (e) {
        return -1;
      }
    }
    return n;
  }
  function skinNext() {
    return skinApply(skinCurrent() + 1);
  }
  function skinPrev() {
    const cur = skinCurrent();
    const max = skinMax();
    let n = cur < 0 ? max : cur - 1;
    if (!window.gw2k16 && n === 42) n = n - 1 < 0 ? max : n - 1;
    return skinApply(n);
  }
  function skinSet(n) {
    if (n == null || String(n).trim() === "") return -1;
    const v = Math.round(Number(n));
    const max = skinMax();
    if (!Number.isFinite(v) || v < 0 || v > max) return -1;
    return skinApply(v);
  }
  function skinRandom() {
    const max = skinMax();
    let n = Math.floor(Math.random() * (max + 1));
    if (!window.gw2k16 && n === 42) n = n + 1 > max ? 0 : n + 1;
    return skinApply(n);
  }
  function skinLabel() {
    const cv = skinCurrent();
    return cv >= 0 ? "skin " + cv : "skin \u2014";
  }

  // Live leaderboard: the game writes three divs (lbs ranks, lbn names, lbp
  // scores) with one span per row. The self row is bold in lbn.
  function leaderboardRows(win, limit) {
    const w = win || window;
    const n = Math.max(1, Math.round(Number(limit) || 5));
    const spans = function (el) {
      if (!el || typeof el.querySelectorAll !== "function") return [];
      try {
        return Array.prototype.slice.call(el.querySelectorAll("span"));
      } catch (e) {
        return [];
      }
    };
    const names = spans(w.lbn);
    const scores = spans(w.lbp);
    const ranks = spans(w.lbs);
    const out = [];
    for (let i = 0; i < names.length && out.length < n; i += 1) {
      const name = String(names[i].textContent == null ? "" : names[i].textContent).trim();
      if (!name) continue;
      const score = scores[i] ? String(scores[i].textContent == null ? "" : scores[i].textContent).trim() : "";
      const rank = ranks[i] ? String(ranks[i].textContent == null ? "" : ranks[i].textContent).trim() : "#" + (i + 1);
      const st = names[i].style || {};
      const attr = names[i].getAttribute ? String(names[i].getAttribute("style") || "") : "";
      const self = String(st.fontWeight || "").toLowerCase() === "bold" || /font-weight\s*:\s*bold/i.test(attr);
      out.push({ rank: rank, name: name, score: score, self: self });
    }
    return out;
  }

  function leaderboardLine(rows) {
    const arr = Array.isArray(rows) ? rows : [];
    if (!arr.length) return "leaderboard \u2014 no data";
    let self = "";
    for (let i = 0; i < arr.length; i += 1) {
      if (arr[i] && arr[i].self) self = arr[i].rank;
    }
    return "top " + arr.length + (self ? " \u00b7 you " + self : "");
  }

  // Player name: the game reads #nick on connect and does not save it. The
  // script keeps the last name in sl.name and fills the box on boot.
  function readName() {
    try {
      const raw = localStorage.getItem(NAME_KEY);
      return raw ? String(raw).trim().slice(0, 24) : "";
    } catch (e) {
      return "";
    }
  }

  function writeName(name) {
    const s = String(name == null ? "" : name).trim().slice(0, 24);
    try {
      if (s) localStorage.setItem(NAME_KEY, s);
      else localStorage.removeItem(NAME_KEY);
    } catch (e) {}
    if (s) pushName(s);
    return s;
  }

  // Recent player names: the last few names saved, newest first, so a player
  // who switches names can pick an old one with one click.
  function readNames() {
    try {
      const raw = JSON.parse(localStorage.getItem(NAMES_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      const out = [];
      for (let i = 0; i < raw.length && out.length < NAMES_MAX; i += 1) {
        const s = String(raw[i] == null ? "" : raw[i]).trim().slice(0, 24);
        if (s && out.indexOf(s) < 0) out.push(s);
      }
      return out;
    } catch (e) {
      return [];
    }
  }
  function writeNames(list) {
    const out = [];
    const src = Array.isArray(list) ? list : [];
    for (let i = 0; i < src.length && out.length < NAMES_MAX; i += 1) {
      const s = String(src[i] == null ? "" : src[i]).trim().slice(0, 24);
      if (s && out.indexOf(s) < 0) out.push(s);
    }
    try {
      if (out.length) localStorage.setItem(NAMES_KEY, JSON.stringify(out));
      else localStorage.removeItem(NAMES_KEY);
    } catch (e) {}
    return out;
  }
  function pushName(name) {
    const s = String(name == null ? "" : name).trim().slice(0, 24);
    if (!s) return readNames();
    const list = readNames().filter(function (n) { return n !== s; });
    list.unshift(s);
    return writeNames(list);
  }

  function applyName() {
    const name = readName();
    if (!name) return "";
    const el = document.getElementById ? document.getElementById("nick") : null;
    if (!el) return "";
    try {
      if (el.value !== name) {
        el.value = name;
        if (typeof Event === "function") el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } catch (e) {}
    return name;
  }

  function clearName() {
    writeName("");
    const el = document.getElementById ? document.getElementById("nick") : null;
    if (el) {
      try {
        el.value = "";
        if (typeof Event === "function") el.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (e) {}
    }
    return true;
  }

  // Live nick: the game keeps the name it sent on connect in window.my_nick.
  function liveNick(win) {
    const w = win || window;
    return w && typeof w.my_nick === "string" ? w.my_nick.trim() : "";
  }

  function nameNowText() {
    const saved = readName();
    const live = liveNick(window);
    if (!saved && !live) return "name \u2014";
    if (saved && live && saved !== live) return "name " + saved + " \u00b7 live " + live;
    return "name " + (saved || live);
  }

  // Cosmetic accessory: the game keeps the index in localStorage.cosmetic
  // (-1 means none) and reads it on spawn. actco marks the unlocked ones.
  function cosmeticMax() {
    const arr = window.accessories;
    return Array.isArray(arr) && arr.length ? arr.length : 32;
  }

  function cosmeticUnlocked() {
    const max = cosmeticMax();
    const flags = window.actco;
    const out = [];
    if (Array.isArray(flags)) {
      for (let i = 0; i < max; i += 1) if (flags[i] === 1) out.push(i);
    } else {
      for (let i = 0; i < max; i += 1) out.push(i);
    }
    return out;
  }

  function cosmeticCurrent() {
    const self = window.slither;
    if (self && Number.isFinite(Number(self.accessory))) return Math.round(Number(self.accessory));
    try {
      const raw = localStorage.getItem("cosmetic");
      if (raw != null && raw !== "") {
        const v = Number(raw);
        if (Number.isFinite(v)) return Math.round(v);
      }
    } catch (e) {}
    return -1;
  }

  function cosmeticApply(n) {
    const max = cosmeticMax();
    let v = Math.round(Number(n));
    if (!Number.isFinite(v) || v < 0 || v >= max) v = -1;
    try {
      localStorage.setItem("cosmetic", String(v));
    } catch (e) {}
    const self = window.slither;
    if (self) self.accessory = v;
    return v;
  }

  function cosmeticNext() {
    const list = cosmeticUnlocked();
    if (!list.length) return cosmeticApply(-1);
    const cur = cosmeticCurrent();
    const idx = list.indexOf(cur);
    return cosmeticApply(idx < 0 ? list[0] : list[(idx + 1) % list.length]);
  }

  function cosmeticPrev() {
    const list = cosmeticUnlocked();
    if (!list.length) return cosmeticApply(-1);
    const cur = cosmeticCurrent();
    const idx = list.indexOf(cur);
    return cosmeticApply(idx < 0 ? list[list.length - 1] : list[(idx - 1 + list.length) % list.length]);
  }

  function cosmeticClear() {
    return cosmeticApply(-1);
  }

  function cosmeticRandom() {
    const list = cosmeticUnlocked();
    if (!list.length) return cosmeticApply(-1);
    const idx = Math.min(list.length - 1, Math.max(0, Math.floor(Math.random() * list.length)));
    return cosmeticApply(list[idx]);
  }

  function cosmeticLabel() {
    const v = cosmeticCurrent();
    if (v < 0) return "cosmetic none";
    const arr = window.accessories;
    const name = Array.isArray(arr) && arr[v] ? String(arr[v]) : "";
    return "cosmetic " + (name || v);
  }

  // Arena geometry: the game keeps the arena center at (grd, grd) and the
  // current border radius in flux_grd. flux_grd starts at grd * 0.98 and
  // shrinks when the server sends a new border. Pages without these values
  // fall back to a circle of wallRadius around the origin.
  function arenaInfo(win) {
    const w = win || window;
    const g = Number(w && w.grd);
    const hasGrid = Number.isFinite(g) && g > 0 && g < 2147483647;
    if (hasGrid) {
      const f = Number(w && w.flux_grd);
      const r = Number(w && w.real_flux_grd);
      const radius = Number.isFinite(f) && f > 0 ? f : g * 0.98;
      const real = Number.isFinite(r) && r > 0 ? r : radius;
      return { cx: g, cy: g, r: radius, grd: g, real: real, shrinking: real < radius - 1, source: "game" };
    }
    const fallback = Math.max(1, Number(CFG.wallRadius) || 21600);
    return { cx: 0, cy: 0, r: fallback, grd: 0, real: fallback, shrinking: false, source: "fallback" };
  }

  // Border pill: shows while the dynamic border is smaller than its start
  // radius (grd * 0.98) or while it is still shrinking toward the target.
  function borderState(win) {
    const a = arenaInfo(win);
    if (a.source !== "game") return { code: "off", text: "", tone: "off" };
    const start = a.grd * 0.98;
    if (a.r >= start - 50 && !a.shrinking) return { code: "off", text: "", tone: "off" };
    const text = "border " + distText(Math.max(0, a.r)) + (a.shrinking ? " \u00b7 shrink" : "");
    const tone = a.r < a.grd * 0.7 ? "bad" : "warn";
    return { code: "on", text: text, tone: tone };
  }

  // Rank: the game's leaderboard packet keeps the real rank and the total
  // player count in window.rank and window.slither_count. The local snake
  // list only holds nearby snakes, so it is only a fallback.
  function rankInfo(win, self, list) {
    const w = win || window;
    const r = Number(w && w.rank);
    const n = Number(w && w.slither_count);
    const hasRank = w && w.playing === true && Number.isFinite(r) && r > 0;
    const total = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    if (hasRank) {
      const rank = Math.round(r);
      const br = Number(w && w.best_rank);
      const best = Number.isFinite(br) && br > 0 && br < 999999999 && br <= rank ? Math.round(br) : null;
      const bc = Number(w && w.biggest_slither_count);
      const biggest = Number.isFinite(bc) && bc > 0 ? Math.round(bc) : 0;
      return { rank: rank, total: total, best: best, biggest: biggest, source: "game" };
    }
    if (self && Array.isArray(list) && typeof self.sct === "number") {
      const mine = self.sct;
      let ahead = 0;
      for (let i = 0; i < list.length; i += 1) {
        const s = list[i];
        if (s && s !== self && !s.dead && typeof s.sct === "number" && s.sct > mine) ahead += 1;
      }
      return { rank: ahead + 1, total: 0, best: null, biggest: 0, source: "local" };
    }
    return { rank: null, total: 0, best: null, biggest: 0, source: "none" };
  }

  function rankText(info) {
    if (!info || info.rank == null) return "\u2014";
    return "#" + info.rank + (info.total > 0 ? " / " + info.total : "");
  }

  // Background: a flat color replaces the game background pattern while the
  // option is on. The game rebuilds bgp2 on every connect, so the saved
  // pattern is restored when the option goes back to "game".
  function applyBackground() {
    const want = bgColorValue(CFG.bg);
    try {
      const cur = window.bgp2;
      if (want) {
        if (cur != null && typeof cur !== "string") S.bgOrig = cur;
        if (cur !== want) window.bgp2 = want;
      } else if (typeof cur === "string") {
        window.bgp2 = S.bgOrig || null;
        S.bgOrig = null;
      }
    } catch (e) {}
    return want;
  }
