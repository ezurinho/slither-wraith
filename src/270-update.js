  /* ---------------- update ---------------- */

  function newerVersion(latest, current) {
    const a = String(latest).replace(/^v/, "").split(".").map(Number);
    const b = String(current).replace(/^v/, "").split(".").map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x !== y) return x > y;
    }
    return false;
  }

  // Up to two plain lines of the release notes, short enough for the footer.
  function shortNotes(body, max) {
    const lines = String(body || "").split(/\r?\n/);
    const out = [];
    const limit = max || 2;
    for (let i = 0; i < lines.length && out.length < limit; i += 1) {
      const line = lines[i]
        .replace(/^\s*[-*+]\s+/, "")
        .replace(/^#+\s*/, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`>]/g, "")
        .trim();
      if (!line) continue;
      out.push(line.length > 96 ? line.slice(0, 93).trimEnd() + "..." : line);
    }
    return out;
  }
  function shortNote(body) {
    return shortNotes(body, 1)[0] || "";
  }

  // One release read per six hours. A failed read leaves the footer plain and
  // does not burn the window: the next load tries again.
  function paintUpdate(state, tag, note, url, mode) {
    const link = document.getElementById("sob-upd");
    if (!link) return;
    const label = document.getElementById("sob-upd-label");
    const get = document.getElementById("sob-upd-get");
    const box = document.getElementById("sob-upd-note");
    const ready = state === "new" && mode === "ready";
    link.className = "sob-upd-pill " + state;
    link.dataset.state = state;
    link.dataset.tag = state === "new" && tag ? String(tag) : "";
    link.dataset.ready = ready ? "1" : "";
    // The update control shows only when a newer release truly exists: hidden
    // when the check says up to date or failed.
    link.style.display = (state === "new") ? "" : "none";
    if (label) {
      // label text carries the state; the pill className carries the visual state too
      label.textContent = state === "new" && tag ? (ready ? "update v" + tag + " ready" : "update v" + tag) : (state === "ok" ? "up to date" : (state === "err" ? "retry update" : "check update"));
      link.setAttribute("data-label", label.textContent);
    }
    if (get) {
      if (state === "new" && url) {
        get.href = url;
        get.textContent = ready ? "reload" : "download v" + tag;
        get.hidden = false;
      } else {
        get.hidden = true;
        if (typeof get.removeAttribute === "function") get.removeAttribute("href");
        else get.href = "";
        get.textContent = "";
      }
    }
    if (box) {
      box.textContent = note || "";
      box.className = note ? "sob-note on" : "sob-note";
    }
  }
  const UPDATE_API_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
  const UPDATE_RAW_META_URL = "https://raw.githubusercontent.com/" + REPO + "/main/slither-wraith.meta.js";
  const UPDATE_LATEST_META_URL = "https://github.com/" + REPO + "/releases/latest/download/slither-wraith.meta.js";
  const UPDATE_ASSET_BASE = "https://github.com/" + REPO + "/releases/download/v";
  const UPDATE_RAW_BASE = "https://raw.githubusercontent.com/" + REPO + "/v";
  let staging = false;

  function parseMetaVersion(text) {
    const m = String(text || "").match(/@version\s+([\d.]+)/);
    return m ? m[1] : "";
  }
  // One SHA256SUMS line for a file name: "<64 hex>  name" or "<64 hex> *name".
  function parseSumHash(text, name) {
    const lines = String(text || "").split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const m = lines[i].match(/^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/);
      if (m && m[2] === name) return m[1].toLowerCase();
    }
    return "";
  }
  // SHA-256 of a byte array as lowercase hex. Pure so it also runs on plain
  // http pages (slither.com/io), where crypto.subtle is not available.
  function sha256Hex(bytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const bitLen = data.length * 8;
    const padLen = ((data.length + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(padLen);
    buf.set(data);
    buf[data.length] = 0x80;
    buf[padLen - 5] = Math.floor(bitLen / 0x100000000) & 0xff;
    buf[padLen - 4] = (bitLen >>> 24) & 0xff;
    buf[padLen - 3] = (bitLen >>> 16) & 0xff;
    buf[padLen - 2] = (bitLen >>> 8) & 0xff;
    buf[padLen - 1] = bitLen & 0xff;
    const w = new Uint32Array(64);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i += 1) {
        w[i] = ((buf[off + i * 4] << 24) | (buf[off + i * 4 + 1] << 16) | (buf[off + i * 4 + 2] << 8) | buf[off + i * 4 + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i += 1) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    let out = "";
    for (let i = 0; i < 8; i += 1) out += ("00000000" + H[i].toString(16)).slice(-8);
    return out;
  }

  async function fetchWithRetries(url, tries, asText) {
    const max = Math.max(1, Number(tries) || 2);
    let lastErr = null;
    for (let i = 0; i < max; i += 1) {
      try {
        const r = await fetch(url, { cache: "no-store", credentials: "omit" });
        if (r && r.ok) return asText ? await r.text() : await r.arrayBuffer();
        lastErr = new Error("HTTP " + (r ? r.status : 0));
      } catch (e) { lastErr = e; }
      if (i + 1 < max) await new Promise(function (res) { setTimeout(res, 600 * (i + 1)); });
    }
    throw lastErr || new Error("fetch failed");
  }

  // Download a release asset with up to three tries. A retry after a partial
  // body asks for the rest with a Range header; when the server answers 200
  // again, the buffer starts over from byte zero.
  async function downloadBytes(url, tries, fetchImpl) {
    const doFetch = typeof fetchImpl === "function" ? fetchImpl : fetch;
    const max = Math.max(1, Number(tries) || 3);
    let buf = new Uint8Array(0);
    let lastErr = null;
    for (let i = 0; i < max; i += 1) {
      try {
        const headers = {};
        if (buf.length > 0) headers.Range = "bytes=" + buf.length + "-";
        const r = await doFetch(url, { cache: "no-store", credentials: "omit", headers: headers });
        if (!r || !r.ok) throw new Error("HTTP " + (r ? r.status : 0));
        const part = new Uint8Array(await r.arrayBuffer());
        if (r.status === 206 && buf.length > 0) {
          const merged = new Uint8Array(buf.length + part.length);
          merged.set(buf);
          merged.set(part, buf.length);
          buf = merged;
        } else {
          buf = part;
        }
        return buf;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("download failed");
  }

  // GitHub release asset digest: "sha256:<64 hex>". Empty when absent.
  function parseDigest(digest) {
    const m = /^sha256:([0-9a-f]{64})$/i.exec(String(digest || "").trim());
    return m ? m[1].toLowerCase() : "";
  }

  // UTF-8 bytes and text without needing TextEncoder or TextDecoder.
  function utf8Bytes(text) {
    const s = String(text == null ? "" : text);
    if (typeof TextEncoder === "function") return new TextEncoder().encode(s);
    const out = [];
    for (let i = 0; i < s.length; i += 1) {
      let c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          i += 1;
        }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function utf8Text(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (typeof TextDecoder === "function") return new TextDecoder("utf-8").decode(data);
    let out = "";
    let i = 0;
    while (i < data.length) {
      const b = data[i];
      let cp = 0xfffd;
      if (b < 0x80) { cp = b; i += 1; }
      else if (b >= 0xc0 && b < 0xe0 && i + 1 < data.length) { cp = ((b & 31) << 6) | (data[i + 1] & 63); i += 2; }
      else if (b >= 0xe0 && b < 0xf0 && i + 2 < data.length) { cp = ((b & 15) << 12) | ((data[i + 1] & 63) << 6) | (data[i + 2] & 63); i += 3; }
      else if (b >= 0xf0 && b < 0xf8 && i + 3 < data.length) { cp = ((b & 7) << 18) | ((data[i + 1] & 63) << 12) | ((data[i + 2] & 63) << 6) | (data[i + 3] & 63); i += 4; }
      else i += 1;
      if (cp > 0xffff) {
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      } else {
        out += String.fromCharCode(cp);
      }
    }
    return out;
  }

  // Every SHA-256 known for a release: the GitHub asset digest and the
  // SHA256SUMS.txt line. An empty list means the file cannot be verified.
  async function expectedHashes(tag, digest, sumsUrl) {
    const t = String(tag || "").replace(/^v/, "");
    const out = [];
    const d = parseDigest(digest);
    if (d) out.push(d);
    const urls = [UPDATE_RAW_BASE + t + "/SHA256SUMS.txt"];
    if (sumsUrl) urls.push(String(sumsUrl));
    urls.push(UPDATE_ASSET_BASE + t + "/SHA256SUMS.txt");
    for (let i = 0; i < urls.length && out.length < 2; i += 1) {
      const u = urls[i];
      if (u.indexOf("https://github.com/" + REPO + "/releases/download/") !== 0 && u.indexOf("https://raw.githubusercontent.com/" + REPO + "/") !== 0) continue;
      try {
        const txt = await fetchWithRetries(u, 1, true);
        const got = parseSumHash(txt, "slither-wraith.user.js");
        if (got) out.push(got);
      } catch (_) { /* try the next checksum source */ }
    }
    return out;
  }

  // Check one download against every known hash and the tag version.
  // Returns "" when the file is good, or the reason it is refused.
  function verifyBytes(bytes, tag, expected) {
    if (!expected || !expected.length) return "checksum missing";
    const hex = sha256Hex(bytes);
    for (let i = 0; i < expected.length; i += 1) {
      if (expected[i] !== hex) return "checksum mismatch";
    }
    const want = String(tag || "").replace(/^v/, "");
    const got = parseMetaVersion(bytesHead(bytes, 512));
    if (!want || got !== want) return "version mismatch";
    return "";
  }

  // Saved verified update: version, hash, time and source. The hash and the
  // header version are checked again on every boot before the code runs.
  function readStagedUpdate() {
    try {
      const raw = localStorage.getItem(UPDATE_STAGE_KEY);
      if (!raw) return null;
      if (raw.length > MAX_STAGE_BYTES * 2) return null;
      const stage = JSON.parse(raw);
      if (!stage || typeof stage.code !== "string" || !stage.v) return null;
      if (stage.code.length > MAX_STAGE_BYTES) return null;
      if (!/^[0-9a-f]{64}$/.test(String(stage.sha256 || ""))) return null;
      const tag = String(stage.v).replace(/^v/, "");
      if (!newerVersion(tag, VERSION)) return null;
      if (parseMetaVersion(stage.code.slice(0, 512)) !== tag) return null;
      if (sha256Hex(utf8Bytes(stage.code)) !== stage.sha256) return null;
      return stage;
    } catch (_) {
      return null;
    }
  }
  function saveStagedUpdate(tag, sha256, code) {
    try {
      localStorage.setItem(UPDATE_STAGE_KEY, JSON.stringify({ v: String(tag).replace(/^v/, ""), sha256: sha256, at: Date.now(), from: VERSION, code: code }));
      return true;
    } catch (_) {
      return false;
    }
  }
  function dropStagedUpdate() {
    try { localStorage.removeItem(UPDATE_STAGE_KEY); } catch (_) {}
  }
  function readFailedUpdate() {
    try {
      const failed = JSON.parse(localStorage.getItem(UPDATE_FAIL_KEY) || "null");
      if (failed && failed.v && typeof failed.sha256 === "string") return failed;
    } catch (_) {}
    return null;
  }
  function markFailedUpdate(tag, sha256, reason) {
    try {
      localStorage.setItem(UPDATE_FAIL_KEY, JSON.stringify({ v: String(tag).replace(/^v/, ""), sha256: sha256 || "", reason: reason || "", at: Date.now() }));
    } catch (_) {}
  }
  function clearFailedUpdate() {
    try { localStorage.removeItem(UPDATE_FAIL_KEY); } catch (_) {}
  }
  function markLastUpdate(ok, tag, reason) {
    try {
      localStorage.setItem(UPDATE_LAST_KEY, JSON.stringify({ v: String(tag || "").replace(/^v/, ""), from: VERSION, at: Date.now(), ok: !!ok, reason: reason || "" }));
    } catch (_) {}
  }

  // Run a verified staged update before the installed copy. The staged code
  // must set BOOT_OK while it boots. If it throws or leaves no marker, drop
  // it, remember the failed hash and let the installed copy run (rollback).
  function runStagedUpdate() {
    if (document[UPDATE_BOOTSTRAP]) return false;
    let raw = null;
    try { raw = localStorage.getItem(UPDATE_STAGE_KEY); } catch (_) { return false; }
    if (!raw) return false;
    const stage = readStagedUpdate();
    if (!stage) {
      dropStagedUpdate();
      return false;
    }
    const failed = readFailedUpdate();
    if (failed && failed.v === stage.v && failed.sha256 === stage.sha256) {
      dropStagedUpdate();
      return false;
    }
    document[UPDATE_BOOTSTRAP] = 1;
    let booted = false;
    try {
      const run = new Function(stage.code);
      run();
      booted = !!document[BOOT_OK];
    } catch (_) {
      booted = false;
    }
    if (!booted) {
      markFailedUpdate(stage.v, stage.sha256, "boot");
      markLastUpdate(false, stage.v, "boot");
      dropStagedUpdate();
      try {
        document[GUARD] = 0;
        document[Symbol.for("f7a2")] = undefined;
      } catch (_) {}
      try {
        if (typeof document.querySelectorAll === "function") {
          const nodes = document.querySelectorAll(".sob");
          for (let i = 0; i < nodes.length; i += 1) {
            const n = nodes[i];
            if (n && n.parentNode && typeof n.parentNode.removeChild === "function") n.parentNode.removeChild(n);
          }
        }
      } catch (_) {}
      return false;
    }
    markLastUpdate(true, stage.v, "");
    clearFailedUpdate();
    return true;
  }

  // Download, verify and save one update for the next load. Fail closed:
  // missing checksum, mismatch, wrong version or storage error saves nothing.
  async function stageVerifiedUpdate(info) {
    const tag = String((info && info.tag) || "").replace(/^v/, "");
    if (!tag || !newerVersion(tag, VERSION)) return { ok: false, reason: "not newer" };
    const list = Array.isArray(info && info.urls) ? info.urls : [];
    const urls = [];
    for (let i = 0; i < list.length; i += 1) {
      const u = String(list[i] || "");
      if (u.indexOf("https://github.com/" + REPO + "/releases/download/") === 0 || u.indexOf("https://raw.githubusercontent.com/" + REPO + "/") === 0) urls.push(u);
    }
    if (!urls.length) return { ok: false, reason: "bad url" };
    let bytes = null;
    for (let i = 0; i < urls.length && !bytes; i += 1) {
      try { bytes = await downloadBytes(urls[i], 2); } catch (_) { bytes = null; }
    }
    if (!bytes) return { ok: false, reason: "download failed" };
    if (bytes.length > MAX_STAGE_BYTES * 3) return { ok: false, reason: "too large" };
    const expected = await expectedHashes(tag, (info && info.digest) || "", (info && info.sumsUrl) || "");
    const bad = verifyBytes(bytes, tag, expected);
    if (bad) return { ok: false, reason: bad };
    const code = utf8Text(bytes);
    if (code.length > MAX_STAGE_BYTES) return { ok: false, reason: "too large" };
    const codeSha = sha256Hex(utf8Bytes(code));
    const failed = readFailedUpdate();
    if (failed && failed.v === tag && failed.sha256 === codeSha) return { ok: false, reason: "boot failed before" };
    if (!saveStagedUpdate(tag, codeSha, code)) return { ok: false, reason: "storage full" };
    return { ok: true, v: tag, sha256: codeSha };
  }

  // Last finished check, kept in localStorage next to this release: the tag,
  // the short note and the asset URL. Only a record written by this release
  // counts, so an older version never hides the pill for the next six hours.
  function readUpdateCache() {
    try {
      const saved = JSON.parse(localStorage.getItem(UPDATE_KEY) || "null");
      if (saved && saved.v === VERSION && Number(saved.at)) return saved;
    } catch (_) {}
    return null;
  }
  function saveUpdateCache(latest, note, asset) {
    try {
      localStorage.setItem(UPDATE_KEY, JSON.stringify({ v: VERSION, at: Date.now(), latest: latest || "", note: note || "", asset: asset || "" }));
    } catch (_) {}
  }
  // Repaint the footer from a cached check without any network call: a newer
  // release keeps its pill, note and download link across reloads; an up to
  // date result keeps the footer silent.
  function paintUpdateFromCache(saved) {
    const tag = String((saved && saved.latest) || "");
    if (tag && newerVersion(tag, VERSION)) {
      const url = saved.asset || (UPDATE_ASSET_BASE + tag + "/slither-wraith.user.js");
      const staged = readStagedUpdate();
      if (staged && staged.v === tag) {
        paintUpdate("new", tag, "reload to use v" + tag, url, "ready");
      } else {
        paintUpdate("new", tag, saved.note || "", url);
      }
    } else {
      paintUpdate("ok", tag, "", "");
    }
  }

  function checkUpdate(force) {
    const link = document.getElementById("sob-upd");
    if (!link || typeof fetch !== "function") return;
    const saved = readUpdateCache();
    if (!force && saved && Date.now() - Number(saved.at) < UPDATE_MS) {
      paintUpdateFromCache(saved);
      return;
    }
    if (link.dataset.state === "checking") return;
    paintUpdate("checking", "", "", "");
    // Source order: GitHub API (CORS *; tag, body, asset digest), raw main
    // meta (CORS *; version only), then the release meta URL. The asset URL
    // has no CORS header in browsers, so it is only a last resort.
    (async function () {
      let tag = "";
      let body = "";
      let assetUrl = "";
      let digest = "";
      let sumsUrl = "";
      try {
        const r = await fetch(UPDATE_API_URL, { cache: "no-store", credentials: "omit" });
        if (r && r.ok) {
          const rel = await r.json();
          tag = String((rel && rel.tag_name) || "").replace(/^v/, "");
          body = String((rel && rel.body) || "");
          const list = rel && Array.isArray(rel.assets) ? rel.assets : [];
          for (let i = 0; i < list.length; i += 1) {
            const a = list[i];
            const u = String((a && a.browser_download_url) || "");
            if (!a || u.indexOf("https://github.com/" + REPO + "/releases/download/") !== 0) continue;
            if (a.name === "slither-wraith.user.js") {
              assetUrl = u;
              digest = String(a.digest || "");
            } else if (a.name === "SHA256SUMS.txt") {
              sumsUrl = u;
            }
          }
        }
      } catch (_) { /* try the next source */ }
      if (!tag) {
        try { tag = parseMetaVersion(await fetchWithRetries(UPDATE_RAW_META_URL, 1, true)); } catch (_) { tag = ""; }
      }
      if (!tag) {
        try { tag = parseMetaVersion(await fetchWithRetries(UPDATE_LATEST_META_URL, 1, true)); } catch (_) { tag = ""; }
      }
      if (!tag) {
        paintUpdate("err", "", "", "");
        return;
      }
      if (!newerVersion(tag, VERSION)) {
        saveUpdateCache(tag, "", "");
        paintUpdate("ok", tag, "", "");
        return;
      }
      let note = shortNotes(body, 1).join("");
      if (!note) {
        try {
          const log = await fetchWithRetries(UPDATE_RAW_BASE + tag + "/CHANGELOG.md", 1, true);
          const sec = String(log || "").split(/^##\s+/m)[1] || "";
          note = shortNotes(sec, 1).join("");
        } catch (_) { note = ""; }
      }
      const asset = assetUrl || (UPDATE_ASSET_BASE + tag + "/slither-wraith.user.js");
      saveUpdateCache(tag, note, asset);
      const staged = readStagedUpdate();
      if (staged && staged.v === tag) {
        paintUpdate("new", tag, "reload to use v" + tag, asset, "ready");
        return;
      }
      paintUpdate("new", tag, note, asset);
      // Auto update: only when the API gave the asset and its SHA-256 digest.
      // No clicks: download from raw at the tag (CORS *), check every hash,
      // then save it for the next load.
      if (!assetUrl || !parseDigest(digest) || staging) return;
      staging = true;
      try {
        const box = document.getElementById("sob-upd-note");
        if (box) { box.textContent = "downloading v" + tag + " ..."; box.className = "sob-note on"; }
        const res = await stageVerifiedUpdate({ tag: tag, urls: [UPDATE_RAW_BASE + tag + "/slither-wraith.user.js", assetUrl], digest: digest, sumsUrl: sumsUrl });
        if (res && res.ok) {
          paintUpdate("new", tag, "reload to use v" + tag, asset, "ready");
        } else if (res && res.reason) {
          try { localStorage.removeItem(UPDATE_KEY); } catch (_) {}
          const why = res.reason === "boot failed before" ? "update failed before" : res.reason;
          paintUpdate("new", tag, why + " - not updated", asset);
        }
      } catch (_) {
        try { localStorage.removeItem(UPDATE_KEY); } catch (_) {}
        paintUpdate("new", tag, "update failed - not updated", asset);
      } finally {
        staging = false;
      }
    })().catch(function () {
      paintUpdate("err", "", "", "");
    });
  }

  // First bytes of a download as text, enough for the @version header.
  function bytesHead(bytes, max) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const n = Math.min(data.length, max || 512);
    if (typeof TextDecoder === "function") return new TextDecoder("utf-8").decode(data.slice(0, n));
    let s = "";
    for (let i = 0; i < n; i += 1) s += String.fromCharCode(data[i]);
    return s;
  }

  // Verify and save the update by hand: download with retries, compare the
  // SHA-256 with the release digest and SHA256SUMS.txt, check the @version in
  // the file matches the tag, then save through a Blob link. Any failure
  // returns false so the caller can open the release asset URL instead. The
  // checksum is required: a download without a matching sum is never saved.
  async function saveVerifiedUpdate(url, tag, box) {
    if (box) { box.textContent = "downloading v" + tag + " ..."; box.className = "sob-note on"; }
    const t = String(tag || "").replace(/^v/, "");
    const urls = [];
    if (t) urls.push(UPDATE_RAW_BASE + t + "/slither-wraith.user.js");
    if (url) urls.push(String(url));
    let bytes = null;
    let lastErr = null;
    for (let i = 0; i < urls.length && !bytes; i += 1) {
      try { bytes = await downloadBytes(urls[i], 3); } catch (e) { lastErr = e; bytes = null; }
    }
    if (!bytes) throw lastErr || new Error("download failed");
    let expected = [];
    try { expected = await expectedHashes(tag, "", ""); } catch (_) { expected = []; }
    const bad = verifyBytes(bytes, tag, expected);
    if (bad) {
      if (box) {
        box.textContent = bad === "checksum missing" ? "checksum missing - opening GitHub" : (bad === "version mismatch" ? "version mismatch - opening GitHub" : "checksum mismatch - opening GitHub");
        box.className = "sob-note on";
      }
      return false;
    }
    const U = window.URL || window.webkitURL;
    if (!U || typeof U.createObjectURL !== "function") return false;
    const href = U.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = "slither-wraith-" + tag + ".user.js";
    a.style.display = "none";
    (document.body || document.documentElement).appendChild(a);
    if (typeof a.click === "function") a.click();
    setTimeout(function () {
      try { U.revokeObjectURL(href); } catch (_) {}
      try { if (a.parentNode) a.parentNode.removeChild(a); } catch (_) {}
    }, 4000);
    if (box) {
      box.textContent = "saved slither-wraith-" + tag + ".user.js (sha256 ok)";
      box.className = "sob-note on";
    }
    return true;
  }
