  /* ---------------- background play ---------------- */

  // Chrome pauses requestAnimationFrame and clamps timers in hidden tabs. The
  // game moves, steers and sends input only inside its own loop (oef), so a
  // hidden tab needs two things: a tick source that is not throttled (a Web
  // Worker timer, with WebSocket messages as a fallback) and a manual call to
  // the game loop with no_raf set so it does not schedule a second rAF chain.
  function bgSupported(win) {
    return !!(win && typeof win.oef === "function" && typeof win.no_raf === "boolean");
  }
  function bgPump(win) {
    if (!bgSupported(win)) return false;
    const prev = win.no_raf;
    win.no_raf = true;
    try {
      win.oef();
      return true;
    } catch (e) {
      return false;
    } finally {
      win.no_raf = prev;
    }
  }
  function bgReady() {
    return CFG.bgPlay !== false && bgSupported(window);
  }
  // Net guard: the game socket sends updates many times a second. A silence
  // over the limit means the data on screen is stale, so the planner keeps
  // more distance and skips hunts for the hold window.
  function netOutage(nowMs, lastMsgAt, limitMs) {
    const t = Number(nowMs);
    const last = Number(lastMsgAt);
    const lim = Math.max(50, Number(limitMs) || NET_LIMIT_MS);
    if (!Number.isFinite(t) || !Number.isFinite(last) || last <= 0) return false;
    return t - last > lim;
  }
  function netGuardStep(nowMs, lastMsgAt, until, limitMs, holdMs) {
    const t = Number(nowMs) || 0;
    const cur = Number(until) || 0;
    const hold = Math.max(1000, Number(holdMs) || NET_HOLD_MS);
    const outage = netOutage(t, lastMsgAt, limitMs);
    const next = outage ? Math.max(cur, t + hold) : cur;
    return { outage: outage, until: next, active: next > t };
  }
  function hookSocket(t) {
    const ws = window.ws;
    if (!ws || typeof ws.addEventListener !== "function") return;
    if (ws === S.wsRef) return;
    S.wsRef = ws;
    S.wsAt = t;
    try {
      ws.addEventListener("message", function () {
        S.wsAt = now();
      });
    } catch (e) {}
  }
  let bgWorker = null;
  let bgTimer = 0;
  let bgWs = null;
  let bgNoWorker = false;
  function hookBgSocket() {
    const ws = window.ws;
    if (!ws || typeof ws.addEventListener !== "function" || ws === bgWs) return;
    bgWs = ws;
    try {
      ws.addEventListener("message", bgKick);
    } catch (e) {}
  }
  function startBg() {
    if (!bgReady()) return;
    hookBgSocket();
    if (bgWorker || bgTimer) return;
    try {
      if (!bgNoWorker && typeof Worker === "function" && typeof Blob === "function" && typeof URL !== "undefined" && URL && typeof URL.createObjectURL === "function") {
        const url = URL.createObjectURL(new Blob(["setInterval(function(){postMessage(0)}," + BG_MS + ")"], { type: "text/javascript" }));
        bgWorker = new Worker(url);
        try { if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url); } catch (e2) {}
        bgWorker.onmessage = bgKick;
        bgWorker.onerror = function () {
          bgNoWorker = true;
          stopBg();
          if (document.hidden) startBg();
        };
        return;
      }
    } catch (e) {
      bgWorker = null;
    }
    try {
      bgTimer = setInterval(bgKick, BG_MS);
    } catch (e) {
      bgTimer = 0;
    }
  }
  function stopBg() {
    if (bgWorker) {
      try { bgWorker.terminate(); } catch (e) {}
      bgWorker = null;
    }
    if (bgTimer) {
      clearInterval(bgTimer);
      bgTimer = 0;
    }
    if (bgWs) {
      try { bgWs.removeEventListener("message", bgKick); } catch (e) {}
      bgWs = null;
    }
  }
  function bgKick() {
    if (!document.hidden) return false;
    if (!CFG.enabled || S.halted || !bgReady()) return false;
    const t = now();
    if (t - S.bgLast < BG_MIN_MS) return false;
    S.bgLast = t;
    hookBgSocket();
    if (!bgPump(window)) return false;
    S.bgFrames += 1;
    S.bgAt = t;
    tick();
    return true;
  }
