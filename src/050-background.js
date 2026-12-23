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
    if (ws === S.wsRef) {
      if (window.playing === true) {
        S.wsLive = true;
        S.wsClosed = false;
        S.everLive = true;
      }
      if (S.wsLive && ws.readyState === 3) {
        S.wsLive = false;
        S.wsClosed = true;
      }
      return;
    }
    if (S.wsRef && S.wsHandlers && typeof S.wsRef.removeEventListener === "function") {
      try {
        S.wsRef.removeEventListener("message", S.wsHandlers.msg);
        S.wsRef.removeEventListener("close", S.wsHandlers.close);
      } catch (e) {}
    }
    S.wsRef = ws;
    S.wsAt = t;
    S.wsLive = window.playing === true;
    if (S.wsLive) S.everLive = true;
    S.wsClosed = false;
    const msg = function () {
      S.wsAt = now();
      if (window.playing === true) {
        S.wsLive = true;
        S.wasLive = true;
        S.everLive = true;
      }
    };
    const close = function () {
      if (S.wsLive || S.wasLive || S.everLive) {
        S.wsLive = false;
        S.wsClosed = true;
      }
    };
    S.wsHandlers = { msg: msg, close: close };
    try {
      ws.addEventListener("message", msg);
      ws.addEventListener("close", close);
    } catch (e) {}
  }

  // Auto reconnect: the game closes its socket on a network drop or a server
  // kick and leaves playing/connected false with the menu hidden and the Play
  // button disabled. Auto join cannot click a disabled button, so the page
  // sits frozen. When the bot was live on that socket, call the game's own
  // connect() again after a short wait, at most three tries in a minute.
  const RECONNECT_MIN_MS = 1500;
  const RECONNECT_MAX_MS = 3000;
  const RECONNECT_MAX_TRIES = 3;
  const RECONNECT_WINDOW_MS = 60000;
  const RECONNECT_PILL_MS = 10000;

  function reconnectNeeded(win, st) {
    if (!win || typeof win.connect !== "function") return false;
    if (win.playing !== false) return false;
    if (win.connected === true) return false;
    if (win.connecting === true) return false;
    if (win.dead_mtm !== -1) return false;
    if (!st || !(st.wasLive || st.everLive) || !st.wsClosed) return false;
    return true;
  }

  function reconnectState(st, t) {
    if (!st || st.enabled === false || st.live === true) return { code: "idle", text: "", tone: "off" };
    if (st.gaveUp) return { code: "failed", text: "reconnect failed", tone: "bad" };
    const at = Number(st.at) || 0;
    if (at > t) {
      const left = Math.max(0, at - t) / 1000;
      return { code: "wait", text: "reconnect in " + left.toFixed(1) + " s", tone: "warn" };
    }
    const doneAt = Number(st.doneAt) || 0;
    const tries = Math.max(0, Math.round(Number(st.tries) || 0));
    if (doneAt > 0 && t - doneAt < RECONNECT_PILL_MS && tries > 0) {
      return { code: "try", text: "reconnect try " + tries, tone: "warn" };
    }
    return { code: "idle", text: "", tone: "off" };
  }

  function reconnectTick(t) {
    const win = window;
    if (!CFG.enabled || S.halted || CFG.autoReconnect === false) {
      S.reconnectAt = 0;
      return false;
    }
    if (win.playing === true) {
      S.everLive = true;
      if (S.reconnectDoneAt && t - S.reconnectDoneAt < RECONNECT_PILL_MS && !S.reconnectBack) {
        S.reconnectBack = true;
        playCue("reconnect");
        log("auto reconnect: back in game");
      }
      S.reconnectAt = 0;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
      S.reconnectGaveUp = false;
      S.wsClosed = false;
      return false;
    }
    if (win.connecting === true) {
      S.reconnectAt = 0;
      return false;
    }
    if (!reconnectNeeded(win, S) || playButton()) {
      S.reconnectAt = 0;
      return false;
    }
    if (S.reconnectGaveUp) {
      if (!S.reconnectWindowAt || t - S.reconnectWindowAt <= RECONNECT_WINDOW_MS) return false;
      S.reconnectGaveUp = false;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
    }
    if (!S.reconnectAt) {
      if (!S.reconnectWindowAt || t - S.reconnectWindowAt > RECONNECT_WINDOW_MS) {
        S.reconnectWindowAt = t;
        S.reconnectTries = 0;
      }
      if (S.reconnectTries >= RECONNECT_MAX_TRIES) {
        S.reconnectGaveUp = true;
        S.reconnectAt = 0;
        log("auto reconnect: giving up after " + S.reconnectTries + " tries");
        return false;
      }
      S.reconnectAt = t + rand(RECONNECT_MIN_MS, RECONNECT_MAX_MS);
      S.joinAt = 0;
      S.restartAt = 0;
      S.backoffMs = 0;
      log("auto reconnect: socket closed, reconnect in " + ((S.reconnectAt - t) / 1000).toFixed(1) + " s");
      return true;
    }
    if (t < S.reconnectAt) return true;
    if (S.reconnectTries >= RECONNECT_MAX_TRIES) {
      S.reconnectGaveUp = true;
      S.reconnectAt = 0;
      log("auto reconnect: giving up after " + S.reconnectTries + " tries");
      return false;
    }
    S.reconnectAt = 0;
    S.reconnectTries += 1;
    S.reconnectCount = (S.reconnectCount || 0) + 1;
    S.reconnectDoneAt = t;
    S.reconnectBack = false;
    if (CFG.autoBestServer === true && !S.forcedServer) {
      const best = applyBestServer();
      if (best && typeof log === "function") log("auto best server: " + best.label);
    }
    try {
      win.connect();
      log("auto reconnect: called connect (try " + S.reconnectTries + ")");
    } catch (e) {
      log("auto reconnect: connect failed");
      S.wsClosed = true;
      S.reconnectAt = t + 5000;
    }
    return true;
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
    safeTick();
    return true;
  }
