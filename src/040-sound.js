  /* ---------------- sound cues ---------------- */

  // Short synthesized cues, no audio files: death is a falling two-tone, goal
  // a rising two-tone and danger a single soft tick. Off by default; the
  // AudioContext is created lazily on the first cue and resumed if suspended.
  const SOUND_CUES = {
    death: [[440, 0, 0.16], [300, 0.15, 0.22]],
    goal: [[520, 0, 0.1], [780, 0.1, 0.18]],
    danger: [[680, 0, 0.06]],
    champion: [[660, 0, 0.1], [880, 0.1, 0.1], [1100, 0.2, 0.24]],
    kill: [[880, 0, 0.07], [1175, 0.07, 0.12]],
    reconnect: [[640, 0, 0.08], [860, 0.08, 0.14]],
  };
  function cueTones(name) {
    const c = SOUND_CUES[name];
    if (!c) return null;
    return c.map(function (t) { return t.slice(); });
  }
  let audioCtx = null;
  function audioContext() {
    if (audioCtx) return audioCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (typeof AC !== "function") return null;
    try {
      audioCtx = new AC();
    } catch (e) {
      audioCtx = null;
    }
    return audioCtx;
  }
  // force plays a cue even while the toggle is off (the test button in the
  // panel). Returns true only when an oscillator was actually scheduled.
  function playCue(name, force) {
    if (!force && !CFG.sound) return false;
    const tones = cueTones(name);
    if (!tones) return false;
    const ctx = audioContext();
    if (!ctx || typeof ctx.createOscillator !== "function" || typeof ctx.createGain !== "function") {
      return false;
    }
    try {
      if (ctx.state === "suspended" && typeof ctx.resume === "function") ctx.resume();
      const vol = Math.max(0.001, clamp(Number(CFG.soundVol) || 0, 0, 1)) * 0.18;
      const t0 = (Number(ctx.currentTime) || 0) + 0.01;
      tones.forEach(function (tone) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = t0 + tone[1];
        const end = start + tone[2];
        osc.type = "sine";
        osc.frequency.setValueAtTime(tone[0], start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone[0] * 0.72), end);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(end + 0.02);
      });
      S.cueAt[name] = Date.now();
    } catch (e) {
      return false;
    }
    return true;
  }
  function emptyLife() {
    return { runs: 0, best: 0, ms: 0, kills: 0, causes: { wall: 0, enemy: 0, menu: 0 } };
  }
  function readLife() {
    try {
      const o = JSON.parse(localStorage.getItem(LIFE_KEY) || "null");
      if (!o || typeof o !== "object") return emptyLife();
      const raw = o.causes && typeof o.causes === "object" ? o.causes : {};
      const causes = {};
      CAUSES.forEach(function (c) {
        causes[c] = Math.max(0, Math.round(Number(raw[c]) || 0));
      });
      return {
        runs: Math.max(0, Math.round(Number(o.runs) || 0)),
        best: Math.max(0, Math.round(Number(o.best) || 0)),
        ms: Math.max(0, Math.round(Number(o.ms) || 0)),
        kills: Math.max(0, Math.round(Number(o.kills) || 0)),
        causes: causes,
      };
    } catch (e) {
      return emptyLife();
    }
  }
  function writeLife() {
    try {
      localStorage.setItem(LIFE_KEY, JSON.stringify(S.life));
    } catch (e) {}
  }
  // Champion wins: how many champion screens you saw and the best score.
  function emptyChamp() {
    return { wins: 0, best: 0 };
  }
  function readChamp() {
    try {
      const o = JSON.parse(localStorage.getItem(CHAMP_KEY) || "null");
      if (!o || typeof o !== "object") return emptyChamp();
      return {
        wins: Math.max(0, Math.round(Number(o.wins) || 0)),
        best: Math.max(0, Math.round(Number(o.best) || 0)),
      };
    } catch (e) {
      return emptyChamp();
    }
  }
  function writeChamp() {
    try {
      localStorage.setItem(CHAMP_KEY, JSON.stringify(S.champ));
    } catch (e) {}
  }

  // Panel position survives reloads. Junk or a missing pair falls back to the
  // default right/top dock; the clamp keeps the header reachable on resize.
  function readPanelPos() {
    try {
      const o = JSON.parse(localStorage.getItem(PANEL_KEY) || "null");
      if (!o || typeof o !== "object") return null;
      const left = Number(o.left);
      const top = Number(o.top);
      if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
      return { left: left, top: top };
    } catch (e) {
      return null;
    }
  }
  function writePanelPos(left, top) {
    try {
      localStorage.setItem(PANEL_KEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) }));
    } catch (e) {}
  }

  // Daily totals kept by local date for the today card, the seven-day bars and
  // the best streak. Sixty days survive reloads; junk dates or entries are
  // dropped, never fatal.
  function dayStamp(ts) {
    let d = new Date(ts === undefined ? Date.now() : ts);
    if (!Number.isFinite(d.getTime())) d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function emptyDaily() {
    return { days: {} };
  }
  function readDaily() {
    try {
      const o = JSON.parse(localStorage.getItem(DAILY_KEY) || "null");
      const out = emptyDaily();
      if (!o || typeof o !== "object" || !o.days || typeof o.days !== "object") return out;
      const keys = Object.keys(o.days);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
        const r = o.days[k];
        if (!r || typeof r !== "object") continue;
        const day = {
          runs: Math.max(0, Math.round(Number(r.runs) || 0)),
          best: Math.max(0, Math.round(Number(r.best) || 0)),
          ms: Math.max(0, Math.round(Number(r.ms) || 0)),
        };
        if (r.last != null && Number.isFinite(Number(r.last))) {
          day.last = Math.max(0, Math.round(Number(r.last)));
        }
        if (r.kills != null && Number.isFinite(Number(r.kills))) {
          day.kills = Math.max(0, Math.round(Number(r.kills)));
        }
        out.days[k] = day;
      }
      return out;
    } catch (e) {
      return emptyDaily();
    }
  }
  function writeDaily() {
    try {
      const keys = Object.keys(S.daily.days).sort().slice(-60);
      const days = {};
      keys.forEach(function (k) { days[k] = S.daily.days[k]; });
      S.daily = { days: days };
      localStorage.setItem(DAILY_KEY, JSON.stringify(S.daily));
    } catch (e) {}
  }
  function recordDaily(len, ms, cause, when) {
    const d = readDaily();
    const k = dayStamp(when);
    const r = d.days[k] || { runs: 0, best: 0, ms: 0 };
    const lastLen = Math.max(0, Math.round(Number(len) || 0));
    r.runs += 1;
    r.best = Math.max(r.best, lastLen);
    r.last = lastLen;
    r.ms += Math.max(0, Math.round(Number(ms) || 0));
    const runKills = Math.max(0, Math.round(Number(S.kills) || 0));
    if (runKills > 0) r.kills = Math.max(0, Math.round(Number(r.kills) || 0)) + runKills;
    d.days[k] = r;
    S.daily = d;
    writeDaily();
    return r;
  }
  // Pace vs best: the best saved run keeps a short length timeline (one
  // sample every 2 s). A live run compares its length with that timeline at
  // the same elapsed time, like a ghost delta in a racing game.
  function readPace() {
    try {
      const o = JSON.parse(localStorage.getItem(PACE_KEY) || "null");
      if (!o || typeof o !== "object") return null;
      const len = Math.max(0, Math.round(Number(o.len) || 0));
      const ms = Math.max(0, Math.round(Number(o.ms) || 0));
      const pts = [];
      if (Array.isArray(o.pts)) {
        for (let i = 0; i < o.pts.length && pts.length < PACE_MAX_PTS; i += 1) {
          const p = o.pts[i];
          if (!Array.isArray(p) || p.length < 2) continue;
          const t = Number(p[0]);
          const v = Number(p[1]);
          if (!Number.isFinite(t) || !Number.isFinite(v) || t < 0 || v < 0) continue;
          pts.push([Math.round(t), Math.round(v)]);
        }
      }
      if (!(len > 0) || pts.length < 2) return null;
      pts.sort(function (a, b) { return a[0] - b[0]; });
      const clean = [];
      for (let i = 0; i < pts.length; i += 1) {
        if (clean.length && clean[clean.length - 1][0] === pts[i][0]) clean[clean.length - 1] = pts[i];
        else clean.push(pts[i]);
      }
      if (clean.length < 2) return null;
      return { len: len, ms: ms, pts: clean };
    } catch (e) {
      return null;
    }
  }
  function writePace(rec) {
    try {
      if (!rec) localStorage.removeItem(PACE_KEY);
      else localStorage.setItem(PACE_KEY, JSON.stringify(rec));
    } catch (e) {}
  }
  function paceAt(pts, ms) {
    const arr = Array.isArray(pts) ? pts : [];
    if (!arr.length) return null;
    const t = Math.max(0, Number(ms) || 0);
    let prev = null;
    for (let i = 0; i < arr.length; i += 1) {
      const p = arr[i];
      if (!p || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) continue;
      const pt = Number(p[0]);
      const pv = Number(p[1]);
      if (!prev) {
        if (t <= pt) return pv;
        prev = [pt, pv];
        continue;
      }
      if (t <= pt) {
        if (pt <= prev[0]) return pv;
        return Math.round(prev[1] + ((pv - prev[1]) * (t - prev[0])) / (pt - prev[0]));
      }
      prev = [pt, pv];
    }
    return prev ? prev[1] : null;
  }
  function paceDelta(curLen, elapsedMs, best) {
    if (!best || !Array.isArray(best.pts) || best.pts.length < 2) return null;
    const at = paceAt(best.pts, elapsedMs);
    if (at == null) return null;
    return Math.round((Number(curLen) || 0) - at);
  }
  function paceLine(delta) {
    if (delta == null || !Number.isFinite(Number(delta))) return "pace \u2014";
    const d = Math.round(Number(delta));
    if (d === 0) return "pace even";
    return "pace " + (d > 0 ? "+" : "-") + commas(Math.abs(d)) + " vs best";
  }
  function recentDays(n) {
    const out = [];
    const base = new Date();
    for (let i = n - 1; i >= 0; i -= 1) {
      out.push(dayStamp(new Date(base.getFullYear(), base.getMonth(), base.getDate() - i).getTime()));
    }
    return out;
  }

  // Reached session goals kept across reloads: a small bounded object, with
  // bad JSON or junk fields reading as zero instead of crashing the panel.
  function readGoalHist() {
    try {
      const o = JSON.parse(localStorage.getItem(GOAL_KEY) || "null");
      if (!o || typeof o !== "object") return { count: 0, lastAt: 0, lastMode: "", lastTarget: 0 };
      const mode = o.lastMode === "time" ? "time" : o.lastMode === "kills" ? "kills" : o.lastMode === "length" ? "length" : "";
      return {
        count: Math.max(0, Math.round(Number(o.count) || 0)),
        lastAt: Math.max(0, Math.round(Number(o.lastAt) || 0)),
        lastMode: mode,
        lastTarget: Math.max(0, Math.round(Number(o.lastTarget) || 0)),
      };
    } catch (e) {
      return { count: 0, lastAt: 0, lastMode: "", lastTarget: 0 };
    }
  }
  function writeGoalHist(h) {
    try {
      localStorage.setItem(GOAL_KEY, JSON.stringify(h));
    } catch (e) {}
  }
  function recordGoalDone(mode, target, when) {
    const h = readGoalHist();
    h.count += 1;
    h.lastAt = Math.max(0, Math.round(Number(when) || Date.now()));
    h.lastMode = mode === "time" ? "time" : mode === "kills" ? "kills" : "length";
    h.lastTarget = Math.max(0, Math.round(Number(target) || 0));
    writeGoalHist(h);
    return h;
  }
  function goalHistLine(h, when) {
    const g = h && typeof h === "object" ? h : readGoalHist();
    const n = Math.max(0, Math.round(Number(g.count) || 0));
    if (!n) return "done 0";
    const at = Math.max(0, Math.round(Number(g.lastAt) || 0));
    const d = new Date(at);
    const hh = (d.getHours() < 10 ? "0" : "") + d.getHours();
    const mm = (d.getMinutes() < 10 ? "0" : "") + d.getMinutes();
    const stamp = dayStamp(at) === dayStamp(when) ? hh + ":" + mm : dayStamp(at) + " " + hh + ":" + mm;
    const mode = g.lastMode === "time" ? "time" : g.lastMode === "kills" ? "kills" : "length";
    const tgt = g.lastMode === "time" ? Math.max(1, Math.round(Number(g.lastTarget) / 60000)) + " min" : g.lastMode === "kills" ? String(Math.max(1, Math.round(Number(g.lastTarget) || 1))) : commas(g.lastTarget);
    return "done " + n + " \u00b7 last " + mode + " " + tgt + " \u00b7 " + stamp;
  }

  // Session goal: one length or time target for this page load. The mode and
  // target live in CFG/sl.ui; progress and the one-shot alert live in S. A
  // reset clears progress, re-arms the alert and never touches run history.
  let goalToast = null;
  let goalToastText = null;
  function goalTarget() {
    if (CFG.goalMode === "time") return Math.max(1, Math.round(Number(CFG.goalTimeMin) || 1)) * 60000;
    if (CFG.goalMode === "kills") return Math.max(1, Math.round(Number(CFG.goalKills) || 3));
    return Math.max(500, Math.round((Number(CFG.goalLen) || 5000) / 100) * 100);
  }
  function goalLabelText() {
    if (CFG.goalMode === "time") return "time goal \u00b7 " + Math.round(goalTarget() / 60000) + " min";
    if (CFG.goalMode === "kills") return "kill goal \u00b7 " + goalTarget() + (goalTarget() === 1 ? " kill" : " kills");
    return "length goal \u00b7 " + commas(goalTarget());
  }
  function goalCurrent(wall) {
    if (CFG.goalMode === "time") return Math.max(0, wall - S.goalStartAt);
    if (CFG.goalMode === "kills") return Math.max(0, Math.round((Number(S.killSession) || 0) - (Number(S.goalKillBase) || 0)));
    return Math.max(0, Math.round((Number(S.goalMax) || 0) - (Number(S.goalBase) || 0)));
  }
  // Measured time left on the active goal. Time mode is simply what remains.
  // Length mode reads the growth rate from the 2 s length history (S.hist) and
  // stays honest with `eta \u2014` until eight samples show a positive rate.
  function goalEta(hist, target, current, mode) {
    const rem = Math.max(0, Math.round((Number(target) || 0) - (Number(current) || 0)));
    if (!rem) return "eta 0:00";
    if (mode === "time") return "eta " + clock(rem);
    if (mode === "kills") return "eta \u2014";
    const h = Array.isArray(hist) ? hist : [];
    const n = h.length;
    if (n < 8) return "eta \u2014";
    const first = Number(h[0]);
    const last = Number(h[n - 1]);
    const gain = last - first;
    if (!Number.isFinite(gain) || gain <= 0) return "eta \u2014";
    const span = (n - 1) * 2000;
    const rate = gain / span;
    if (!(rate > 0)) return "eta \u2014";
    const perSec = Math.round(rate * 10000) / 10;
    const ms = Math.min(rem / rate, 99 * 60 * 60 * 1000);
    return "eta " + clock(ms) + " \u00b7 " + perSec + "/s";
  }
  function resetGoalState() {
    S.goalMax = 0;
    // A length reset starts from the size already on screen, so it cannot
    // immediately fire again while the snake is still above the target.
    S.goalBase = Math.max(Math.round(Number(S.size) || 0), Math.round(Number(S.peak) || 0));
    S.goalKillBase = Math.max(0, Math.round(Number(S.killSession) || 0));
    S.goalStartAt = Date.now();
    S.goalHit = false;
    S.goalAlert = false;
    hideGoalAlert();
  }
  function showGoalAlert() {
    playCue("goal");
    if (CFG.stopAtGoal === true && CFG.enabled && !S.halted) haltForGoal();
    if (CFG.autoShotGoal === true) {
      if (takeScreenshot()) flashSaved("screenshot");
      else flashSaved("no screenshot");
    }
    if (!goalToast) return;
    if (goalToastText) goalToastText.textContent = goalLabelText() + " reached";
    goalToast.dataset.open = "true";
    goalToast.dataset.mode = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    goalToast.dataset.target = String(goalTarget());
    goalToast.className = "sob sob-goal-alert on";
  }
  function hideGoalAlert() {
    S.goalAlert = false;
    if (!goalToast) return;
    goalToast.className = "sob sob-goal-alert";
    goalToast.dataset.open = "false";
  }

  function sanitizeCfg(c) {
    const num = (k, lo, hi) => {
      const v = Number(c[k]);
      c[k] = Number.isFinite(v) ? clamp(v, lo, hi) : Number(DEFAULTS[k]);
    };
    num("caution", 0.5, 2.0);
    num("perceiveHz", 5, 60);
    num("thinkHz", 5, 60);
    num("steerHz", 10, 60);
    num("jitter", 0, 0.05);
    num("horizonMs", 200, 2000);
    num("steps", 0, 24);
    num("samplePx", 8, 80);
    num("turnStep", 0.02, 0.6);
    num("maxTurn", 0.05, 0.6);
    num("rewardW", 0, 30);
    num("dangerW", 0, 300);
    num("turnW", 0, 10);
    num("wallW", 0, 600);
    num("hysteresis", 0, 10);
    num("escW", 0, 120);
    num("escHoldMs", 0, 4000);
    num("panicDanger", 0, 1.5);
    num("dangerReject", 0, 1.5);
    num("lagMinFps", 5, 60);
    num("lagHoldMs", 500, 30000);
    num("lagBackoffFactor", 1, 4);
    num("fullAutoMaxLoops", 0, 100000);
    c.fullAutoMaxLoops = Math.round(c.fullAutoMaxLoops);
    num("tiltMax", 2, 12);
    c.tiltMax = Math.round(c.tiltMax);
    num("tiltMinLen", 500, 5000);
    c.tiltMinLen = Math.round(c.tiltMinLen);
    num("joinBackoffMs", 100, 5000);
    num("joinBackoffMaxMs", 1000, 60000);
    if (c.joinBackoffMaxMs < c.joinBackoffMs) c.joinBackoffMaxMs = c.joinBackoffMs;
    num("stuckMs", 500, 4000);
    num("stuckHoldMs", 600, 5000);
    num("clusterW", 0, 60);
    num("wallRadius", 1000, 40000);
    num("wallSoft", 0.5, 0.99);
    num("padExtra", 0, 240);
    num("warnDist", 100, 800);
    num("goalRuns", 1, 50);
    num("goalBest", 1000, 100000);
    num("goalMin", 5, 240);
    num("goalDayKills", 1, 50);
    c.goalRuns = Math.round(c.goalRuns);
    c.goalBest = Math.round(c.goalBest / 100) * 100;
    c.goalMin = Math.round(c.goalMin);
    c.goalDayKills = Math.round(c.goalDayKills);
    num("goalLen", 500, 100000);
    num("goalTimeMin", 1, 240);
    num("goalKills", 1, 50);
    c.goalLen = Math.round(c.goalLen / 100) * 100;
    c.goalTimeMin = Math.round(c.goalTimeMin);
    c.goalKills = Math.round(c.goalKills);
    c.sessionGoal = c.sessionGoal !== false;
    c.stopAtGoal = c.stopAtGoal === true;
    c.goalMode = c.goalMode === "time" ? "time" : c.goalMode === "kills" ? "kills" : "length";
    num("headReach", 20, 300);
    num("senseRadius", 200, 2000);
    num("boostMinSize", 0, 5000);
    num("boostDuty", 0, 1);
    num("boostSafe", 100, 600);
    num("boostWindowMs", 2000, 120000);
    num("takeOverMs", 0, 10000);
    num("huntBonus", 0, 200);
    num("huntAssistW", 0, 200);
    num("roamW", 0, 60);
    num("loopW", 0, 60);
    num("hotW", 0, 60);
    num("killW", 0, 80);
    num("baitW", 0, 60);
    num("cutW", 0, 90);

    if (!Array.isArray(c.reactionMs) || c.reactionMs.length !== 2) c.reactionMs = DEFAULTS.reactionMs.slice();
    if (!Array.isArray(c.idleMs) || c.idleMs.length !== 2) c.idleMs = DEFAULTS.idleMs.slice();
    c.reactionMs = c.reactionMs.map((v) => clamp(Number(v) || 0, 0, 1000));
    c.idleMs = c.idleMs.map((v) => clamp(Number(v) || 0, 0, 5000));

    c.enabled = !!c.enabled;
    c.boost = !!c.boost;
    c.boostGuard = c.boostGuard !== false;
    c.farmBoost = c.farmBoost === true;
    c.hunt = !!c.hunt;
    c.huntAssist = c.huntAssist === true;
    c.valueFood = c.valueFood !== false;
    c.movingFood = c.movingFood !== false;
    c.breaks = !!c.breaks;
    c.encircle = c.encircle !== false;
    c.theme = normTheme(c.theme);
    c.mode = normMode(c.mode);
    c.tab = normTab(c.tab);
    c.accent = normAccent(c.accent);
    c.stats = c.stats !== false;
    c.hud = c.hud !== false;
    c.radar = c.radar !== false;
    c.sound = c.sound === true;
    num("soundVol", 0, 1);
    num("zoom", 0.5, 1.5);
    num("uiScale", 0.8, 1.4);
    num("minimapSize", 100, 220);
    c.minimapSize = Math.round(c.minimapSize);
    c.wheelZoom = c.wheelZoom !== false;
    c.smoothZoom = c.smoothZoom !== false;
    c.autoShot = c.autoShot === true;
    c.autoShotKill = c.autoShotKill === true;
    c.autoShotBest = c.autoShotBest === true;
    c.autoShotChampion = c.autoShotChampion === true;
    c.autoShotGoal = c.autoShotGoal === true;
    c.tabTitle = c.tabTitle === true;
    c.closeWarn = c.closeWarn === true;
    c.bg = normBg(c.bg);
    c.filter = normFilter(c.filter);
    c.deathZones = c.deathZones !== false;
    c.skinRandom = c.skinRandom === true;
    c.cosmeticRandom = c.cosmeticRandom === true;
    c.lowGraphics = c.lowGraphics === true;
    c.autoLowGraphics = c.autoLowGraphics === true;
    c.warnAlert = c.warnAlert !== false;
    c.edgeGuard = c.edgeGuard !== false;
    c.lagGuard = c.lagGuard !== false;
    c.netGuard = c.netGuard !== false;
    c.fullAuto = c.fullAuto !== false;
    c.autoJoin = c.autoJoin !== false;
    c.autoRestart = c.autoRestart !== false;
    c.autoReconnect = c.autoReconnect !== false;
    c.autoBestServer = c.autoBestServer === true;
    c.serverSortPlayers = c.serverSortPlayers === true;
    c.autoChampion = c.autoChampion !== false;
    c.stopChampion = c.stopChampion === true;
    c.championMsg = normChampionMsg(c.championMsg);
    c.minimap = c.minimap !== false;
    c.bgPlay = c.bgPlay !== false;
    c.keepAwake = c.keepAwake === true;
    num("joinMinMs", 100, 10000);
    num("joinMaxMs", 100, 20000);
    if (c.joinMaxMs < c.joinMinMs) c.joinMaxMs = c.joinMinMs;
    num("idleChance", 0, 0.05);
    c.tiltGuard = c.tiltGuard !== false;
    c.antiStuck = c.antiStuck !== false;
    c.clusterFeed = c.clusterFeed !== false;
    c.spawnShield = c.spawnShield !== false;
    c.assist = c.assist === true;
    if (!PRESETS[c.preset] && c.preset !== "custom") c.preset = "normal";

    const h = c.human && typeof c.human === "object" ? c.human : {};
    const hn = (k, lo, hi) => {
      const v = Number(h[k]);
      h[k] = Number.isFinite(v) ? clamp(v, lo, hi) : HUMAN_DEFAULTS[k];
    };
    hn("turnRate", 1, 14);
    hn("overshoot", 0, 0.35);
    hn("settle", 0.05, 0.6);
    hn("burstMin", 150, 4000);
    hn("burstMax", 200, 6000);
    hn("burstPauseMin", 200, 10000);
    hn("burstPauseMax", 300, 20000);
    hn("respawnMin", 100, 3000);
    hn("respawnMax", 200, 6000);
    hn("sessionMin", 2, 90);
    hn("sessionMax", 3, 180);
    hn("breakMin", 10, 900);
    hn("breakMax", 20, 3600);
    hn("dailyMin", 10, 400);
    hn("dailyMax", 20, 600);
    hn("scoreCap", 1000, 500000);
    hn("deathPerMin", 0, 0.5);

    if (h.burstMax < h.burstMin) h.burstMax = h.burstMin;
    if (h.burstPauseMax < h.burstPauseMin) h.burstPauseMax = h.burstPauseMin;
    if (h.respawnMax < h.respawnMin) h.respawnMax = h.respawnMin;
    if (h.sessionMax < h.sessionMin) h.sessionMax = h.sessionMin;
    if (h.breakMax < h.breakMin) h.breakMax = h.breakMin;
    if (h.dailyMax < h.dailyMin) h.dailyMax = h.dailyMin;

    h.reactMs =
      Array.isArray(h.reactMs) && h.reactMs.length === 2
        ? h.reactMs.map((v) => clamp(Number(v) || 110, 40, 900))
        : HUMAN_DEFAULTS.reactMs.slice();
    if (h.reactMs[1] < h.reactMs[0]) h.reactMs.reverse();

    h.stealth = !!h.stealth;
    h.fatigue = !!h.fatigue;
    c.human = h;

    const rawKeys = c.keys && typeof c.keys === "object" ? c.keys : {};
    const keys = {};
    const used = {};
    const keyNames = Object.keys(KEY_DEFAULTS);
    for (let i = 0; i < keyNames.length; i += 1) {
      const a = keyNames[i];
      let k = normKey(rawKeys[a]) || KEY_DEFAULTS[a];
      if (used[k]) {
        const alt = KEY_DEFAULTS[a];
        if (!used[alt]) k = alt;
        else {
          let free = "";
          for (let j = 0; j < keyNames.length; j += 1) {
            const d = KEY_DEFAULTS[keyNames[j]];
            if (!used[d]) {
              free = d;
              break;
            }
          }
          k = free || alt;
        }
      }
      keys[a] = k;
      used[k] = true;
    }
    c.keys = keys;
  }

  sanitizeCfg(CFG);
