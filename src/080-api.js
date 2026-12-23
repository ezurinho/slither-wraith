  /* ---------------- api ---------------- */

  function api() {
    const self = window.slither;
    if (!self || self.dead) return null;
    if (window.playing === false) return null;

    const snakes = window.slithers || window.snakes || [];
    const foods = window.foods || [];
    const foodCount =
      typeof window.foods_c === "number" ? Math.min(window.foods_c, foods.length) : foods.length;

    return { self: self, snakes: snakes, foods: foods, foodCount: foodCount };
  }

  function radiusOf(s) {
    const sc = typeof s.sc === "number" ? s.sc : 1;
    return Math.max(6, sc * 14.5);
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

  // Server picker: the game keeps its server list in window.sos (ip, po, ptm,
  // ac, active). ptm is the ping time in ms; 9999999 means no ping yet.
  function serverList(win, limit) {
    const w = win || window;
    const arr = w && Array.isArray(w.sos) ? w.sos : [];
    const out = [];
    const seen = {};
    for (let i = 0; i < arr.length; i += 1) {
      const s = arr[i];
      if (!s || typeof s !== "object") continue;
      if (s.active === false) continue;
      const ip = typeof s.ip === "string" ? s.ip.trim() : "";
      const po = s.po != null ? String(s.po).trim() : "";
      if (!ip || !po) continue;
      const label = serverAddr(ip, po);
      if (seen[label]) continue;
      seen[label] = true;
      const rawPtm = Number(s.ptm);
      const rawAc = Number(s.ac);
      const ptm = Number.isFinite(rawPtm) && rawPtm < 9999999 ? Math.round(rawPtm) : -1;
      out.push({
        ip: ip,
        po: po,
        label: label,
        ptm: ptm,
        ac: Number.isFinite(rawAc) ? Math.max(0, Math.round(rawAc)) : 0,
        active: s.active !== false,
      });
    }
    out.sort(function (a, b) {
      if (a.active !== b.active) return a.active ? -1 : 1;
      const ap = a.ptm >= 0 ? a.ptm : 9999999;
      const bp = b.ptm >= 0 ? b.ptm : 9999999;
      if (ap !== bp) return ap - bp;
      return b.ac - a.ac;
    });
    const n = Math.max(1, Math.round(Number(limit) || 4));
    return out.slice(0, n);
  }

  function bestServer(win) {
    const list = serverList(win, 64);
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
    if (cur) return "server " + cur;
    if (S.forcedServer) return "server set " + S.forcedServer + " \u00b7 next join";
    if (CFG.autoBestServer === true) return "server auto \u00b7 best on join";
    return "server auto";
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
    return s;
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

  function cosmeticLabel() {
    const v = cosmeticCurrent();
    if (v < 0) return "cosmetic none";
    const arr = window.accessories;
    const name = Array.isArray(arr) && arr[v] ? String(arr[v]) : "";
    return "cosmetic " + (name || v);
  }
