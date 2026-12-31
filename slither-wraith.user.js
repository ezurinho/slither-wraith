// ==UserScript==
// @name         Slither Wraith
// @namespace    https://github.com/ezurinho/slither-wraith
// @version      6.87.0
// @description  Slither.io autopilot: predictive bodies, cut engine, human input model, session budget and telemetry.
// @author       ezurinho
// @homepageURL  https://github.com/ezurinho/slither-wraith
// @supportURL   https://github.com/ezurinho/slither-wraith/issues
// @updateURL    https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.meta.js
// @downloadURL  https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js
// @license      MIT
// @match        *://slither.io/*
// @match        *://www.slither.io/*
// @match        *://slither.com/*
// @match        *://www.slither.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  const GUARD = Symbol.for("f7a1");
  if (document[GUARD]) return;

  /* ---------------- update keys ---------------- */

  const VERSION = "6.87.0";
  const REPO = "ezurinho/slither-wraith";
  const UPDATE_MS = 6 * 60 * 60 * 1000;
  const UPDATE_KEY = "sl.upd.at";
  const UPDATE_STAGE_KEY = "sl.upd.stage";
  const UPDATE_FAIL_KEY = "sl.upd.failed";
  const UPDATE_LAST_KEY = "sl.upd.last";
  const UPDATE_BOOTSTRAP = Symbol.for("f7a3");
  const BOOT_OK = Symbol.for("f7a4");
  const MAX_STAGE_BYTES = 2000000;

  // Any boot failure must be visible: a silent throw looked like "the script
  // does nothing". The catch paints a small chip with the message.
  try {

  // A verified update saved on an earlier load runs first. If it does not
  // boot, drop it and run this copy. An older staged copy never runs.
  let stagedBoot = false;
  try { stagedBoot = runStagedUpdate(); } catch (_) { stagedBoot = false; }
  if (stagedBoot) return;

  document[GUARD] = 1;

  /* ---------------- config ---------------- */

  const KEY = "sl.ui";
  const BUDGET_KEY = "sl.sess";
  const RUNS_KEY = "sl.runs";
  const LIFE_KEY = "sl.life";
  const DAILY_KEY = "sl.daily";
  const GOAL_KEY = "sl.goalhist";
  const HOST = (typeof location !== "undefined" && location.hostname ? location.hostname : "").replace(/^www\./, "");
  const PANEL_KEY = "sl.panel";
  const PACE_KEY = "sl.pace";
  const SRV_KEY = "sl.srv";
  const SRV_MAX = 8;
  const NAME_KEY = "sl.name";
  const NAMES_KEY = "sl.names";
  const NAMES_MAX = 5;
  const CHAMP_KEY = "sl.champ";

  const PRESETS = {
    safe: { caution: 1.35, hunt: false, horizonMs: 560, turnW: 3.2, boostDuty: 0.2 },
    normal: { caution: 1.0, hunt: false, horizonMs: 520, turnW: 2.2, boostDuty: 0.34 },
    aggro: { caution: 0.82, hunt: true, horizonMs: 470, turnW: 1.5, boostDuty: 0.45 },
  };

  const HUMAN_DEFAULTS = {
    // Off by default: a hidden panel looked like "the script does nothing".
    // The option stays for streamers; the chip then shows a label, not a dot.
    stealth: false,
    fatigue: true,
    turnRate: 6.2,
    reactMs: [110, 260],
    overshoot: 0.09,
    settle: 0.22,
    burstMin: 350,
    burstMax: 1800,
    burstPauseMin: 600,
    burstPauseMax: 3200,
    respawnMin: 400,
    respawnMax: 1800,
    sessionMin: 6,
    sessionMax: 26,
    breakMin: 45,
    breakMax: 260,
    dailyMin: 55,
    dailyMax: 140,
    scoreCap: 60000,
    deathPerMin: 0.03,
  };

  const KEY_DEFAULTS = {
    log: "F6",
    panel: "F7",
    bot: "F8",
    boost: "F9",
    stop: "F10",
    shot: "p",
    zoomIn: "z",
    zoomOut: "x",
    zoomReset: "c",
  };

  const NAMED_KEYS = {
    space: "Space",
    enter: "Enter",
    tab: "Tab",
    backspace: "Backspace",
    delete: "Delete",
    insert: "Insert",
    home: "Home",
    end: "End",
    pageup: "PageUp",
    pagedown: "PageDown",
    arrowup: "ArrowUp",
    arrowdown: "ArrowDown",
    arrowleft: "ArrowLeft",
    arrowright: "ArrowRight",
  };

  function normKey(raw) {
    if (raw == null) return "";
    const rawStr = String(raw);
    if (rawStr === " ") return "Space";
    const s = rawStr.trim();
    if (!s) return "";
    if (s.length === 1) return s.toLowerCase();
    if (/^f([1-9]|10)$/i.test(s)) return s.toUpperCase();
    const low = s.toLowerCase();
    return NAMED_KEYS[low] || "";
  }

  function keyLabel(k) {
    const low = String(k == null ? "" : k).toLowerCase();
    if (low === "arrowup") return "up";
    if (low === "arrowdown") return "down";
    if (low === "arrowleft") return "left";
    if (low === "arrowright") return "right";
    if (low === "pageup") return "pgup";
    if (low === "pagedown") return "pgdn";
    if (low === "backspace") return "bksp";
    if (low === "delete") return "del";
    if (low === "insert") return "ins";
    return low;
  }

  function keyFor(action) {
    const keys = CFG && CFG.keys && typeof CFG.keys === "object" ? CFG.keys : null;
    const k = keys && keys[action] ? keys[action] : KEY_DEFAULTS[action];
    return normKey(k) || KEY_DEFAULTS[action] || "";
  }

  function keyAction(key) {
    const k = normKey(key);
    if (!k) return "";
    const names = Object.keys(KEY_DEFAULTS);
    for (let i = 0; i < names.length; i += 1) {
      if (keyFor(names[i]) === k) return names[i];
    }
    return "";
  }

  function setKey(action, key) {
    if (!KEY_DEFAULTS[action]) return false;
    const k = normKey(key);
    if (!k) return false;
    const keys = Object.assign({}, KEY_DEFAULTS, CFG.keys && typeof CFG.keys === "object" ? CFG.keys : {});
    const old = keys[action] || KEY_DEFAULTS[action];
    const names = Object.keys(KEY_DEFAULTS);
    let other = "";
    for (let i = 0; i < names.length; i += 1) {
      if (names[i] !== action && keys[names[i]] === k) {
        other = names[i];
        break;
      }
    }
    keys[action] = k;
    if (other) keys[other] = old;
    CFG.keys = keys;
    saveCfg();
    return true;
  }

  function resetKeys() {
    CFG.keys = Object.assign({}, KEY_DEFAULTS);
    saveCfg();
  }

  function keysLineText() {
    const g = function (a) {
      return keyLabel(keyFor(a));
    };
    return (
      "keys \u00b7 " + g("log") + " log \u00b7 " + g("panel") + " panel \u00b7 " + g("bot") + " start/stop \u00b7 " +
      g("boost") + " boost \u00b7 " + g("stop") + " stop now \u00b7 " + g("shot") + " screenshot \u00b7 " +
      g("zoomIn") + "/" + g("zoomOut") + "/" + g("zoomReset") + " zoom \u00b7 wheel zoom"
    );
  }

  function keyHelpHtml() {
    const g = function (a) {
      return keyLabel(keyFor(a));
    };
    return (
      "<b>" + g("log") + "</b> log &nbsp; <b>" + g("panel") + "</b> panel &nbsp; <b>" + g("bot") + "</b> start/stop<br>" +
      "<b>" + g("boost") + "</b> boost &nbsp; <b>" + g("stop") + "</b> stop now &nbsp; <b>" + g("shot") + "</b> shot &nbsp; <b>" +
      g("zoomIn") + "/" + g("zoomOut") + "/" + g("zoomReset") + "</b> zoom"
    );
  }

  const DEFAULTS = {
    preset: "normal",
    enabled: true,
    theme: "carbon",
    mode: "simple",
    tab: "play",
    stats: true,
    hud: true,
    assist: false,
    boost: true,
    boostGuard: true,
    boostSafe: 260,
    farmBoost: false,
    hunt: false,
    huntAssist: false,
    huntAssistW: 26,
    valueFood: true,
    movingFood: true,
    breaks: true,
    autoJoin: true,
    autoRestart: true,
    autoReconnect: true,
    autoBestServer: false,
    serverSortPlayers: false,
    autoChampion: true,
    stopChampion: false,
    championMsg: "",
    fullAuto: true,
    fullAutoMaxLoops: 0,
    bgPlay: true,
    keepAwake: false,
    zoom: 1,
    uiScale: 1,
    minimapSize: 140,
    accent: "",
    wheelZoom: true,
    smoothZoom: true,
    autoShot: false,
    autoShotKill: false,
    autoShotBest: false,
    autoShotChampion: false,
    autoShotGoal: false,
    tabTitle: false,
    closeWarn: false,
    bg: "game",
    filter: "none",
    deathZones: true,
    skinRandom: false,
    cosmeticRandom: false,
    lowGraphics: false,
    autoLowGraphics: false,
    tiltGuard: true,
    tiltMax: 4,
    tiltMinLen: 1000,
    joinBackoffMs: 500,
    joinBackoffMaxMs: 15000,
    radar: true,
    minimap: true,
    sound: false,
    soundVol: 0.5,
    warnAlert: true,
    warnDist: 300,
    goalRuns: 10,
    goalBest: 8000,
    goalMin: 20,
    goalDayKills: 5,
    sessionGoal: true,
    stopAtGoal: false,
    goalMode: "length",
    goalLen: 5000,
    goalTimeMin: 15,
    goalKills: 3,
    edgeGuard: true,
    lagGuard: true,
    netGuard: true,
    lagMinFps: 24,
    lagHoldMs: 3000,
    lagBackoffFactor: 2,
    antiStuck: true,
    stuckMs: 1200,
    stuckHoldMs: 1800,
    clusterFeed: true,
    clusterW: 10,
    spawnShield: true,
    joinMinMs: 1400,
    joinMaxMs: 3800,
    caution: 1.0,

    perceiveHz: 15,
    thinkHz: 20,
    steerHz: 60,
    jitter: 0.008,

    horizonMs: 1100,
    steps: 0,
    samplePx: 20,
    turnStep: 0.26,
    maxTurn: 0.25,

    rewardW: 6,
    dangerW: 58,
    turnW: 2.2,
    wallW: 120,
    hysteresis: 1.6,

    escW: 30,
    escHoldMs: 900,
    panicDanger: 0.5,
    dangerReject: 0.85,

    wallRadius: 21600,
    wallSoft: 0.85,

    padExtra: 26,
    headReach: 420,
    senseRadius: 1000,

    boostMinSize: 320,
    boostDuty: 0.34,
    boostWindowMs: 20000,

    reactionMs: [50, 160],
    idleChance: 0.0005,
    idleMs: [180, 480],
    takeOverMs: 2000,

    huntBonus: 48,
    huntAssistW: 26,
    roamW: 8,
    loopW: 12,
    hotW: 20,
    killW: 16,
    baitW: 10,
    cutW: 22,
    encircle: true,

    human: Object.assign({}, HUMAN_DEFAULTS),
  };

  Object.defineProperty(DEFAULTS, "keys", {
    enumerable: true,
    get: function () {
      return Object.assign({}, KEY_DEFAULTS);
    },
  });

  function loadCfg() {
    try {
      const raw = localStorage.getItem(KEY);
      const o = Object.assign({}, DEFAULTS, raw ? JSON.parse(raw) : {});
      o.mode = normMode(o.mode);
      o.human = Object.assign(
        {},
        HUMAN_DEFAULTS,
        o.human && typeof o.human === "object" ? o.human : {}
      );
      o.keys = Object.assign({}, KEY_DEFAULTS, o.keys && typeof o.keys === "object" ? o.keys : {});
      return o;
    } catch (e) {
      return Object.assign({}, DEFAULTS, {
        human: Object.assign({}, HUMAN_DEFAULTS),
        keys: Object.assign({}, KEY_DEFAULTS),
      });
    }
  }

  const CFG = loadCfg();

  function saveCfg() {
    try {
      localStorage.setItem(KEY, JSON.stringify(CFG));
    } catch (e) {}
  }

  // Config export/import: the settings object as text, so a tuned setup moves
  // between browsers or survives a profile wipe. Import merges over the
  // defaults and runs the same sanitizer as a reload, so a hand-edited or
  // partial file can never put a NaN or an unknown theme into the planner.
  function exportCfg() {
    return JSON.stringify(CFG, null, 2);
  }
  function importCfg(text) {
    let o;
    try {
      o = JSON.parse(String(text == null ? "" : text));
    } catch (e) {
      return false;
    }
    if (!o || typeof o !== "object" || Array.isArray(o)) return false;
    if (isBackup(o)) return false;
    const next = Object.assign({}, DEFAULTS, o);
    next.human = Object.assign(
      {},
      HUMAN_DEFAULTS,
      o.human && typeof o.human === "object" ? o.human : {}
    );
    next.keys = Object.assign({}, KEY_DEFAULTS, o.keys && typeof o.keys === "object" ? o.keys : {});
    sanitizeCfg(next);
    Object.assign(CFG, next);
    saveCfg();
    return true;
  }

  // Full backup: every sl.* key as one JSON file, so runs, daily totals,
  // lifetime stats, names, saved servers and the panel position move to
  // another browser or survive a profile wipe. Restore writes the keys back
  // only when the file has the backup shape and every value is valid JSON.
  const BACKUP_KEYS = [
    KEY, BUDGET_KEY, RUNS_KEY, LIFE_KEY, DAILY_KEY, GOAL_KEY,
    NAME_KEY, NAMES_KEY, SRV_KEY, PACE_KEY, CHAMP_KEY, PANEL_KEY,
  ];
  function isBackup(o) {
    return !!o && typeof o === "object" && !Array.isArray(o) &&
      o.app === "slither-wraith" && !!o.data && typeof o.data === "object" && !Array.isArray(o.data);
  }
  function backupData() {
    const data = {};
    BACKUP_KEYS.forEach(function (k) {
      try {
        const v = localStorage.getItem(k);
        if (typeof v === "string" && v) data[k] = v;
      } catch (e) {}
    });
    return { app: "slither-wraith", version: VERSION, at: Date.now(), data: data };
  }
  function backupText() {
    return JSON.stringify(backupData(), null, 2);
  }
  function restoreData(text) {
    let o;
    try {
      o = JSON.parse(String(text == null ? "" : text));
    } catch (e) {
      return false;
    }
    if (!isBackup(o)) return false;
    let wrote = 0;
    BACKUP_KEYS.forEach(function (k) {
      const raw = o.data[k];
      if (typeof raw !== "string" || !raw) return;
      if (k !== NAME_KEY) {
        try {
          const parsed = JSON.parse(raw);
          if (k === KEY && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) return;
        } catch (e) {
          return;
        }
      }
      try {
        localStorage.setItem(k, raw);
        wrote += 1;
      } catch (e) {}
    });
    return wrote > 0;
  }

  /* ---------------- utils ---------------- */

  const TAU = Math.PI * 2;
  // Seconds after a respawn where the snake keeps open water from enemy heads.
  const SHIELD_MS = 1800;
  const SHIELD_W = 34;
  // Background play: worker tick rate while the tab is hidden, the dedupe
  // window between worker and socket ticks, and how long the diagnostics pill
  // stays after the last pumped frame.
  const BG_MS = 30;
  const BG_MIN_MS = 8;
  const BG_PILL_MS = 30000;
  // Net guard: game data silence that counts as a stall and how long the
  // extra margin and the skipped hunts stay on after it.
  const NET_LIMIT_MS = 250;
  const NET_HOLD_MS = 15000;
  // Pace vs best: one length sample every 2 s, capped so storage stays small.
  const PACE_STEP_MS = 2000;
  const PACE_MAX_PTS = 600;
  const now = () => performance.now();
  const wrap = (a) => ((a % TAU) + TAU) % TAU;
  const angDiff = (a, b) => {
    let d = wrap(a - b);
    return d > Math.PI ? d - TAU : d;
  };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const hyp = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  // Debug log: the F6 download carries these lines next to the telemetry
  // samples, so auto join, lag guard and reconnect events are visible.
  function log(msg) {
    try {
      S.log.push({ t: Math.round(now()), msg: String(msg) });
      if (S.log.length > 480) S.log.shift();
    } catch (e) {}
  }

  // Script error guard: one bad frame must not stop the loop. The error goes
  // into the F6 log and the diagnostics row shows a short pill for a minute.
  function noteError(where, err) {
    const msg = err && err.message ? err.message : String(err);
    S.errCount = (S.errCount || 0) + 1;
    S.lastErr = String(where || "script") + ": " + msg;
    S.errAt = now();
    log("script error: " + S.lastErr);
  }

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Hotkeys and the wheel zoom must not fire while the user types in the
  // config box, the session goal input or any other form control.
  function typingTarget(e) {
    const t = e && e.target;
    if (!t) return false;
    const tag = String(t.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    return t.isContentEditable === true;
  }

  const commas = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const clock = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  const distText = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + "k" : String(Math.round(d)));

  // Six flat skins in one picker: four darks (carbon is the default), light,
  // and rgb whose single hue moves. `dark` is kept as an alias for carbon.
  const THEMES = ["carbon", "ember", "moss", "tide", "light", "rgb"];
  function normTheme(v) {
    if (v === "dark") return "carbon";
    return THEMES.indexOf(v) >= 0 ? v : "carbon";
  }

  // Two panel modes: simple (default) shows the essentials, advanced shows
  // every card, slider and the config box. Unknown values fall back to simple.
  function normMode(v) {
    return v === "advanced" ? "advanced" : "simple";
  }

  // Panel tabs: the last tab used is saved in sl.ui and restored on reload.
  function normTab(v) {
    return v === "stats" || v === "tune" || v === "config" ? v : "play";
  }

  // Background: "game" keeps the game's own background image. The other
  // choices paint one flat color over the game view through window.bgp2.
  const BG_COLORS = { black: "#000000", slate: "#101820", navy: "#0b1a33", moss: "#0f1f16" };
  function normBg(v) {
    const k = String(v == null ? "" : v).trim().toLowerCase();
    if (BG_COLORS[k]) return k;
    if (/^#[0-9a-f]{6}$/.test(k)) return k;
    return "game";
  }
  function bgColorValue(v) {
    const k = normBg(v);
    if (k === "game") return "";
    return BG_COLORS[k] || k;
  }
  function bgLabel(v) {
    return "background " + normBg(v);
  }

  // Game view filters: a CSS filter on the game canvas only. none leaves the
  // view alone; the rest help on very bright or very dark screens.
  const FILTERS = {
    none: "",
    bright: "brightness(1.15)",
    night: "brightness(0.85) contrast(1.1)",
    warm: "sepia(0.25) saturate(1.15)",
  };
  function normFilter(v) {
    const k = String(v == null ? "" : v).trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(FILTERS, k) ? k : "none";
  }
  function filterCss(v) {
    return FILTERS[normFilter(v)] || "";
  }
  function filterLabel(v) {
    return "filter " + normFilter(v);
  }

  // Custom accent color: an empty string keeps the theme accent. Any #rrggbb
  // color overrides the accent variables on every root.
  function normAccent(v) {
    const k = String(v == null ? "" : v).trim().toLowerCase();
    return /^#[0-9a-f]{6}$/.test(k) ? k : "";
  }
  // Champion message: one short clean line the game saves with Save Message.
  function normChampionMsg(v) {
    return String(v == null ? "" : v)
      .replace(/[\u0000-\u001f\u007f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
  }
  const THEME_ACCENTS = {
    carbon: "#3ddc8f",
    ember: "#ff8a4c",
    moss: "#a8d95b",
    tide: "#49c6e5",
    light: "#0b7a4c",
    rgb: "#3ddc8f",
  };
  function themeAccent(theme) {
    return THEME_ACCENTS[normTheme(theme)] || THEME_ACCENTS.carbon;
  }
  function accentVars(hex) {
    const c = normAccent(hex);
    if (!c) return null;
    return {
      "--acc": c,
      "--acc-2": "color-mix(in srgb, " + c + " 70%, white)",
      "--acc-bg": "color-mix(in srgb, " + c + " 18%, var(--bg))",
      "--acc-line": "color-mix(in srgb, " + c + " 40%, var(--line))",
      "--acc-hover": "color-mix(in srgb, " + c + " 25%, var(--bg))",
    };
  }

  // Run history and lifetime totals live in localStorage and survive reloads.
  // Bad JSON or a missing store falls back to empty, never to a crash.
  const CAUSES = ["wall", "enemy", "menu"];
  // Stored or imported timestamps can be junk (huge, negative, NaN). Clamp to
  // a real Date range so exports never throw on an invalid time value.
  const MAX_DATE_MS = 8640000000000000;
  function safeWhenMs(when) {
    const n = Number(when) || Date.now();
    return Number.isFinite(n) && Math.abs(n) <= MAX_DATE_MS ? n : Date.now();
  }
  function safeIso(ms) {
    const n = Math.round(Number(ms) || 0);
    if (!Number.isFinite(n) || n <= 0 || n > MAX_DATE_MS) return "";
    return new Date(n).toISOString();
  }
  function readRuns() {
    try {
      const a = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]");
      if (!Array.isArray(a)) return [];
      const maxAt = Date.now() + 86400000;
      return a
        .filter((r) => r && typeof r === "object" && Number.isFinite(Number(r.len)))
        .slice(0, 10)
        .map((r) => ({
          len: Math.max(0, Math.round(Number(r.len) || 0)),
          peak: Math.max(0, Math.round(Number(r.peak || r.len) || 0)),
          ms: Math.max(0, Math.round(Number(r.ms) || 0)),
          cause: CAUSES.indexOf(r.cause) >= 0 ? r.cause : "enemy",
          at: Math.min(maxAt, Math.max(0, Math.round(Number(r.at) || 0))),
          kills: Math.max(0, Math.round(Number(r.kills) || 0)),
        }));
    } catch (e) {
      return [];
    }
  }
  function writeRuns() {
    try {
      localStorage.setItem(RUNS_KEY, JSON.stringify(S.runsLog.slice(0, 10)));
    } catch (e) {}
  }
  // Saved runs as CSV: one header row plus one row per run, matching the
  // localStorage keys so a spreadsheet opens the export without renaming.
  // Every field is numeric or ISO-8601, so nothing needs quoting.
  function runsCsv(list) {
    const rows = ["cause,at,len,peak,ms"];
    const src = Array.isArray(list) ? list : [];
    for (let i = 0; i < src.length; i += 1) {
      const r = src[i] || {};
      const cause = CAUSES.indexOf(r.cause) >= 0 ? r.cause : "enemy";
      const iso = safeIso(r.at);
      const len = Math.max(0, Math.round(Number(r.len) || 0));
      const peak = Math.max(0, Math.round(Number(r.peak || r.len) || 0));
      const ms = Math.max(0, Math.round(Number(r.ms) || 0));
      rows.push([cause, iso, len, peak, ms].join(","));
    }
    return rows.join("\n") + "\n";
  }
  // Saved daily totals as CSV: one header row plus one row per saved day,
  // oldest first, so a spreadsheet can chart the daily totals. Every field
  // is numeric or a date, so nothing needs quoting.
  function daysCsv(daily) {
    const rows = ["date,runs,best,ms,kills,last"];
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    const keys = Object.keys(days).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k); }).sort();
    for (let i = 0; i < keys.length; i += 1) {
      const d = days[keys[i]];
      if (!d || typeof d !== "object") continue;
      const runs = Math.max(0, Math.round(Number(d.runs) || 0));
      const best = Math.max(0, Math.round(Number(d.best) || 0));
      const ms = Math.max(0, Math.round(Number(d.ms) || 0));
      const kills = Math.max(0, Math.round(Number(d.kills) || 0));
      const lastOk = d.last != null && d.last !== "" && isFinite(Number(d.last));
      const last = lastOk ? String(Math.max(0, Math.round(Number(d.last)))) : "";
      rows.push([keys[i], runs, best, ms, kills, last].join(","));
    }
    return rows.join("\n") + "\n";
  }
  const FOCUS_TIPS = {
    wall: "raise clearance",
    enemy: "keep the boost gap",
    menu: "turn on auto join",
  };
  // Weekly recap for the saved daily totals: how many of the last seven local
  // days were played, the best day, the current and best streak of played
  // days, and the daily average of runs and length. Pure over its inputs so
  // the unit test can pin the numbers without a page.
  function prevDayKey(key) {
    const parts = String(key || "").split("-");
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !m || !d) return "";
    const t = new Date(y, m - 1, d - 1, 12, 0, 0);
    return dayStamp(t.getTime());
  }
  function weekRecap(daily, todayKey) {
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    const today = typeof todayKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : dayStamp(Date.now());
    const keys = [];
    let cur = today;
    for (let i = 0; i < 7; i += 1) {
      keys.push(cur);
      cur = prevDayKey(cur);
    }
    let played = 0;
    let runs = 0;
    let ms = 0;
    let bestLen = 0;
    let bestDay = "";
    let kills = 0;
    for (let i = 0; i < keys.length; i += 1) {
      const r = days[keys[i]];
      const dayRuns = r && Number.isFinite(Number(r.runs)) ? Math.max(0, Math.round(Number(r.runs))) : 0;
      const dayBest = r && Number.isFinite(Number(r.best)) ? Math.max(0, Math.round(Number(r.best))) : 0;
      const dayMs = r && Number.isFinite(Number(r.ms)) ? Math.max(0, Math.round(Number(r.ms))) : 0;
      const dayKills = r && Number.isFinite(Number(r.kills)) ? Math.max(0, Math.round(Number(r.kills))) : 0;
      if (dayRuns > 0) played += 1;
      runs += dayRuns;
      ms += dayMs;
      kills += dayKills;
      if (dayBest > bestLen) {
        bestLen = dayBest;
        bestDay = keys[i];
      }
    }
    // Current streak: consecutive played days ending today (or yesterday when
    // today has not had a run yet).
    let streak = 0;
    for (let i = 0; i < keys.length; i += 1) {
      const r = days[keys[i]];
      const n = r && Number.isFinite(Number(r.runs)) ? Math.round(Number(r.runs)) : 0;
      if (n > 0) streak += 1;
      else if (i === 0) continue;
      else break;
    }
    // Best streak across the saved daily history (oldest to newest).
    const all = Object.keys(days).sort();
    let bestStreak = 0;
    let run = 0;
    let prev = "";
    for (let i = 0; i < all.length; i += 1) {
      const k = all[i];
      const r = days[k];
      const n = r && Number.isFinite(Number(r.runs)) ? Math.round(Number(r.runs)) : 0;
      if (n <= 0) { run = 0; prev = ""; continue; }
      run = prev && prevDayKey(k) === prev ? run + 1 : 1;
      if (run > bestStreak) bestStreak = run;
      prev = k;
    }
    return {
      played: played,
      runs: runs,
      ms: ms,
      kills: kills,
      bestLen: bestLen,
      bestDay: bestDay,
      streak: streak,
      bestStreak: bestStreak,
      avgRuns: played ? runs / played : 0,
      days: keys,
    };
  }
  function weekRecapLine(recap) {
    const r = recap || {};
    const played = Math.max(0, Number(r.played) || 0);
    if (!played) return "week \u2014 no plays yet";
    const avg = Math.round(Number(r.avgRuns) || 0);
    return "week " + played + "/7 days \u00b7 " + (Number(r.runs) || 0) + " runs \u00b7 avg " + avg + "/day"
      + " \u00b7 best " + commas(Number(r.bestLen) || 0) + (r.bestDay ? " (" + String(r.bestDay).slice(5) + ")" : "")
      + " \u00b7 streak " + (Number(r.streak) || 0) + " (best " + (Number(r.bestStreak) || 0) + ")";
  }
  // This week against last week: the seven local days before the current
  // seven are the "last" half. Pure over the saved daily totals; a half with
  // no runs is a real zero, and nothing is shown until last week has data.
  function weekDelta(daily, todayKey) {
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    const today = typeof todayKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : dayStamp(Date.now());
    function half(startKey) {
      const keys = [];
      let cur = startKey;
      for (let i = 0; i < 7; i += 1) {
        keys.push(cur);
        cur = prevDayKey(cur);
      }
      let runs = 0;
      let ms = 0;
      let best = 0;
      for (let i = 0; i < keys.length; i += 1) {
        const r = days[keys[i]];
        if (!r || typeof r !== "object") continue;
        const n = Number(r.runs);
        const t = Number(r.ms);
        const b = Number(r.best);
        if (Number.isFinite(n) && n > 0) runs += Math.round(n);
        if (Number.isFinite(t) && t > 0) ms += Math.round(t);
        if (Number.isFinite(b) && b > best) best = Math.round(b);
      }
      return { runs: runs, ms: ms, best: best };
    }
    const start7 = today;
    let back = start7;
    for (let i = 0; i < 7; i += 1) back = prevDayKey(back);
    const start14 = back;
    const now = half(start7);
    const before = half(start14);
    const hasBefore = before.runs > 0 || before.ms > 0;
    const hasNow = now.runs > 0 || now.ms > 0;
    const diffRuns = now.runs - before.runs;
    const diffMs = now.ms - before.ms;
    let pct = null;
    if (hasBefore && before.runs > 0) pct = Math.round(((now.runs - before.runs) / before.runs) * 100);
    return {
      now: now,
      before: before,
      hasBefore: hasBefore,
      hasNow: hasNow,
      diffRuns: diffRuns,
      diffMs: diffMs,
      pct: pct,
    };
  }
  // Compact duration for the chip: 45s, 4m 10s, 2m, 1h 5m. Zero stays 0s.
  function deltaSpan(ms) {
    const abs = Math.abs(Math.round(Number(ms) || 0));
    if (abs < 1000) return "0s";
    const s = Math.round(abs / 1000);
    if (s < 60) return s + "s";
    const m = Math.floor(s / 60);
    if (m < 60) return m + "m" + (s % 60 ? " " + (s % 60) + "s" : "");
    const h = Math.floor(m / 60);
    return h + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
  }
  function weekDeltaTime(ms) {
    const n = Number(ms) || 0;
    const sign = n > 0 ? "+" : n < 0 ? "-" : "";
    return sign + deltaSpan(n);
  }
  function weekDeltaBest(delta) {
    const d = delta || {};
    const now = Math.round(Number(d.now && d.now.best) || 0);
    const before = Math.round(Number(d.before && d.before.best) || 0);
    return now === before ? "best " + commas(now) : "best " + commas(before) + " \u2192 " + commas(now);
  }
  // Score rate from a run or a day: length in pixels over time in ms, shown
  // as K/min below 40K/min and as K/hh (K per half hour, the NTL pace unit)
  // at or above it. Runs under a minute only show K/min; no time, no rate.
  function rateKMin(len, ms) {
    const l = Number(len) || 0;
    const t = Number(ms) || 0;
    if (!(l > 0) || !(t >= 1000)) return 0;
    return l / 1000 / (t / 60000);
  }
  function rateHalfHour(len, ms) {
    return rateKMin(len, ms) * 30;
  }
  function fmtRate(v) {
    return (Math.round(v * 10) / 10).toFixed(1);
  }
  function rateLine(len, ms) {
    const kmin = rateKMin(len, ms);
    const t = Number(ms) || 0;
    if (!(kmin > 0)) return "rate \u2014";
    if (t < 60000) return fmtRate(kmin) + " K/min";
    if (kmin >= 40) return fmtRate(rateHalfHour(len, ms)) + " K/hh";
    return fmtRate(kmin) + " K/min \u00b7 " + fmtRate(rateHalfHour(len, ms)) + " K/hh";
  }
  // Survival record from the last saved runs (S.runsLog): the longest run
  // duration and the mean run length. No runs, no numbers; never invent a 0.
  function bestTimeLine(ms) {
    const n = Math.round(Number(ms) || 0);
    if (!(n > 0)) return "best \u2014";
    return "best " + deltaSpan(n);
  }
  function surviveStats(log) {
    const rows = Array.isArray(log) ? log.filter(function (r) { return r && (Number(r.ms) > 0 || Number(r.len) > 0); }) : [];
    if (!rows.length) return { runs: 0, bestMs: 0, avgLen: 0 };
    let bestMs = 0;
    let sum = 0;
    rows.forEach(function (r) {
      const ms = Math.max(0, Number(r.ms) || 0);
      const len = Math.max(0, Number(r.len) || 0);
      if (ms > bestMs) bestMs = ms;
      sum += len;
    });
    return { runs: rows.length, bestMs: bestMs, avgLen: Math.round(sum / rows.length) };
  }
  function surviveLine(log) {
    const st = surviveStats(log);
    if (!st.runs) return "best time \u2014 \u00b7 avg length \u2014";
    const avg = st.avgLen > 0 ? commas(st.avgLen) : "\u2014";
    const best = st.bestMs > 0 ? deltaSpan(st.bestMs) : "\u2014";
    return "best time " + best + " \u00b7 avg length " + avg;
  }
  // Kills per minute this session: kills over elapsed session time. Zero
  // kills or no time reads as a dash, never a made-up rate.
  function kpm(kills, ms) {
    const k = Number(kills) || 0;
    const t = Number(ms) || 0;
    if (!(k > 0) || !(t >= 1000)) return 0;
    return k / (t / 60000);
  }
  function fmtKpm(v) {
    return (Math.round(v * 10) / 10).toFixed(1);
  }
  function kpmLine(kills, ms) {
    const v = kpm(kills, ms);
    if (!(v > 0)) return "kills \u2014";
    return fmtKpm(v) + " kills/min \u00b7 " + fmtKpm(v * 30) + " kills/hh";
  }
  function weekDeltaLine(delta) {
    const d = delta || {};
    if (!d.hasBefore) return "vs last week \u2014 no earlier week yet";
    const pct = d.pct == null ? "" : " (" + (d.pct > 0 ? "+" : "") + d.pct + "%)";
    const runs = (d.diffRuns > 0 ? "+" : "") + (Number(d.diffRuns) || 0);
    return "vs last week \u00b7 runs " + runs + pct + " \u00b7 time " + weekDeltaTime(d.diffMs) + " \u00b7 " + weekDeltaBest(d);
  }
  function weekDeltaClass(delta) {
    const d = delta || {};
    if (!d.hasBefore) return "flat";
    if (d.diffRuns > 0) return "up";
    if (d.diffRuns < 0) return "down";
    return "flat";
  }
  // Saved-run aggregate for the insights card: average length, average
  // duration, trend of the newest half against the older half (needs four
  // runs) and the cause that ends most runs. Pure over its inputs so the test
  // harness can check it without a page.
  function insightsOf(list, life) {
    const src = Array.isArray(list) ? list : [];
    const n = src.length;
    let sumLen = 0;
    let sumMs = 0;
    const tally = { wall: 0, enemy: 0, menu: 0 };
    for (let i = 0; i < n; i += 1) {
      const r = src[i] || {};
      sumLen += Math.max(0, Number(r.len) || 0);
      sumMs += Math.max(0, Number(r.ms) || 0);
      const c = CAUSES.indexOf(r.cause) >= 0 ? r.cause : "enemy";
      tally[c] += 1;
    }
    let trend = null;
    if (n >= 4) {
      const k = Math.min(5, Math.floor(n / 2));
      let recent = 0;
      let older = 0;
      for (let i = 0; i < k; i += 1) recent += Math.max(0, Number(src[i].len) || 0);
      for (let i = k; i < 2 * k; i += 1) older += Math.max(0, Number(src[i].len) || 0);
      older /= k;
      recent /= k;
      trend = older > 0 ? Math.round(((recent - older) / older) * 100) : 0;
    }
    const counts = { wall: 0, enemy: 0, menu: 0 };
    let total = 0;
    if (life && life.causes && typeof life.causes === "object") {
      CAUSES.forEach(function (c) {
        counts[c] = Math.max(0, Number(life.causes[c]) || 0);
        total += counts[c];
      });
    }
    if (!total && n) {
      CAUSES.forEach(function (c) {
        counts[c] = tally[c];
        total += tally[c];
      });
    }
    let focus = null;
    if (total > 0) {
      let best = -1;
      CAUSES.forEach(function (c) {
        if (counts[c] > best) {
          best = counts[c];
          focus = c;
        }
      });
    }
    return {
      count: n,
      avgLen: n ? sumLen / n : 0,
      avgMs: n ? sumMs / n : 0,
      trend: trend,
      focus: focus,
      tip: focus ? FOCUS_TIPS[focus] : "",
    };
  }
  // Flat timeline for the history card: the last ten saved runs, oldest to
  // newest, each bar scaled to the longest run and coloured by its cause. Pure
  // over its input so the test harness can pin the rows without a page.
  // 6.31.0: records over the saved runs (oldest is the last array entry, the
  // array is newest first). A record run is one that beats every run saved
  // before it: its length and the average length are compared with the runs
  // older than it. The card also counts how many runs since the last record
  // and the longest gap between two records. Pure over its inputs.
  function recordsOf(list) {
    const src = Array.isArray(list) ? list.slice().reverse() : [];
    const out = [];
    let bestLen = -1;
    let sum = 0;
    let seen = 0;
    for (let i = 0; i < src.length; i += 1) {
      const r = src[i] || {};
      const len = Math.max(0, Math.round(Number(r.len) || 0));
      if (seen > 0 && len > bestLen) {
        out.push({ index: i, len: len, at: Math.max(0, Math.round(Number(r.at) || 0)), prev: bestLen, avgBefore: seen ? sum / seen : 0 });
      }
      if (len > bestLen) bestLen = len;
      sum += len;
      seen += 1;
    }
    const total = seen;
    const last = out.length ? out[out.length - 1] : null;
    let since = 0;
    if (last) since = total - 1 - last.index;
    let gap = 0;
    for (let i = 1; i < out.length; i += 1) gap = Math.max(gap, out[i].index - out[i - 1].index);
    return { total: total, count: out.length, runs: out, last: last, since: since, gap: gap };
  }
  function recordsLine(rec) {
    const r = rec || {};
    const n = Math.max(0, Number(r.count) || 0);
    if (!n) return "records \u2014 no new best yet";
    const last = r.last || {};
    return "records " + n + " \u00b7 last best " + commas(Number(last.len) || 0)
      + (last.avgBefore ? " (+" + Math.round(((Number(last.len) || 0) - last.avgBefore) / Math.max(1, last.avgBefore) * 100) + "% vs avg)" : "")
      + " \u00b7 " + (r.since ? r.since + (r.since === 1 ? " run" : " runs") + " since" : "just set");
  }

  function runTimeline(list) {
    const src = (Array.isArray(list) ? list : [])
      .filter((r) => r && typeof r === "object" && Number.isFinite(Number(r.len)))
      .slice(0, 10)
      .map((r) => ({
        len: Math.max(0, Math.round(Number(r.len) || 0)),
        peak: Math.max(0, Math.round(Number(r.peak || r.len) || 0)),
        ms: Math.max(0, Math.round(Number(r.ms) || 0)),
        cause: CAUSES.indexOf(r.cause) >= 0 ? r.cause : "enemy",
        at: Math.max(0, Math.round(Number(r.at) || 0)),
        kills: Math.max(0, Math.round(Number(r.kills) || 0)),
      }))
      .reverse();
    const sorted = src.map((r) => r.len).sort((a, b) => a - b);
    const max = sorted.length ? sorted[sorted.length - 1] : 0;
    const median = sorted.length
      ? (sorted.length % 2
        ? sorted[(sorted.length - 1) / 2]
        : Math.round((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2))
      : 0;
    return {
      rows: src.map((r) => Object.assign({}, r, {
        best: max > 0 && r.len === max,
        pct: max > 0 ? Math.max(8, Math.round((r.len / max) * 100)) : 0,
      })),
      count: src.length,
      longest: max,
      median: median,
    };
  }
  // Steering trace: a compact, honest view of the last planner decision.
  // Reasons stay lowercase and bounded; junk reads as an empty trace instead
  // of inventing a heading or a score.
  const TRACE_REASONS = ["escape", "hunt", "food", "roam", "hold", "bait", "shield", "cluster", "cruise", "fallback", "anti-stuck"];
  function traceInfo(raw) {
    if (!raw || typeof raw !== "object" || raw.valid === false) {
      return { valid: false, reason: "", deg: 0, scored: 0, rejected: 0, margin: null, danger: 0, reward: 0, wall: 0, switch: false, locked: false };
    }
    const reason = TRACE_REASONS.indexOf(raw.reason) >= 0 ? raw.reason : "cruise";
    const num = function (v, fallback) { return Number.isFinite(Number(v)) ? Number(v) : fallback; };
    const deg = Math.max(-180, Math.min(180, Math.round(num(raw.deg, 0))));
    const scored = Math.max(0, Math.round(num(raw.scored, 0)));
    const rejected = Math.max(0, Math.round(num(raw.rejected, 0)));
    const margin = raw.margin == null || !Number.isFinite(Number(raw.margin)) ? null : Math.round(Number(raw.margin) * 10) / 10;
    return {
      valid: true,
      reason: reason,
      deg: deg,
      scored: scored,
      rejected: rejected,
      margin: margin,
      danger: Math.round(Math.max(0, num(raw.danger, 0)) * 100) / 100,
      reward: Math.round(Math.max(0, num(raw.reward, 0)) * 10) / 10,
      wall: Math.round(Math.max(0, num(raw.wall, 0)) * 100) / 100,
      switch: raw.switch === true,
      locked: raw.locked === true,
    };
  }
  function traceHeadline(raw) {
    const tr = traceInfo(raw);
    if (!tr.valid) return "why \u2014";
    const dir = tr.deg === 0 ? "hold" : (tr.deg > 0 ? "+" : "") + tr.deg + "\u00b0";
    return "why " + tr.reason + " \u00b7 " + dir + " \u00b7 " + tr.rejected + " rejected";
  }
  function traceMix(log) {
    const src = Array.isArray(log) ? log.slice(-24) : [];
    const counts = {};
    let total = 0;
    for (let i = 0; i < src.length; i += 1) {
      const r = TRACE_REASONS.indexOf(src[i]) >= 0 ? src[i] : "cruise";
      counts[r] = (counts[r] || 0) + 1;
      total += 1;
    }
    if (!total) return "recent \u2014";
    const order = TRACE_REASONS.slice().sort(function (a, b) { return (counts[b] || 0) - (counts[a] || 0); });
    const parts = order.filter(function (r) { return counts[r]; }).map(function (r) { return r + " " + counts[r]; });
    return "recent " + total + " \u00b7 " + parts.join(" \u00b7 ");
  }
  function recordTrace(raw) {
    const tr = traceInfo(raw);
    S.trace = tr;
    if (tr.valid) {
      const log = Array.isArray(S.traceLog) ? S.traceLog : [];
      if (!log.length || log[log.length - 1] !== tr.reason) {
        log.push(tr.reason);
        if (log.length > 24) log.shift();
      }
      S.traceLog = log;
    }
    return tr;
  }
  function resetTrace() {
    S.trace = null;
    S.traceLog = [];
  }
  function formatTrend(v) {
    if (v == null) return "\u2014";
    return (v > 0 ? "+" : "") + v + "%";
  }
  // Stats export shared by the insights card: the same saved shapes the
  // panel reads, plus version and ISO time, so a report can be reproduced.
  function statsJson(list, life, daily, when) {
    const src = Array.isArray(list) ? list : [];
    const lf = life && typeof life === "object" ? life : emptyLife();
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    return JSON.stringify({
      version: VERSION,
      exportedAt: new Date(safeWhenMs(when)).toISOString(),
      lifetime: {
        runs: Math.max(0, Number(lf.runs) || 0),
        best: Math.max(0, Number(lf.best) || 0),
        ms: Math.max(0, Number(lf.ms) || 0),
        kills: Math.max(0, Number(lf.kills) || 0),
        causes: {
          wall: Math.max(0, Number(lf.causes && lf.causes.wall) || 0),
          enemy: Math.max(0, Number(lf.causes && lf.causes.enemy) || 0),
          menu: Math.max(0, Number(lf.causes && lf.causes.menu) || 0),
        },
      },
      daily: days,
      runs: src,
    }, null, 2) + "\n";
  }
  // One-line summary for the clipboard: same saved shapes as the insights
  // card, no invented fields, plain ASCII so it pastes clean anywhere.
  function statsLine(list, life, daily, when) {
    const src = Array.isArray(list) ? list : [];
    const lf = life && typeof life === "object" ? life : emptyLife();
    const x = insightsOf(src, lf);
    const whenMs = safeWhenMs(when);
    const d = new Date(whenMs);
    const pad = function (n) { return (n < 10 ? "0" : "") + n; };
    const key = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    const today = days[key] && typeof days[key] === "object" ? days[key] : {};
    const runs = Math.max(0, Number(lf.runs) || 0);
    const best = Math.max(0, Number(lf.best) || 0);
    const ms = Math.max(0, Number(lf.ms) || 0);
    const kills = Math.max(0, Number(lf.kills) || 0);
    const tRuns = Math.max(0, Number(today.runs) || 0);
    const tMs = Math.max(0, Number(today.ms) || 0);
    const focus = x.focus ? x.focus + " (" + x.tip + ")" : "none";
    return "slither " + VERSION + " · lifetime " + runs + " runs · best " + commas(best)
      + " · avg " + commas(Math.round(x.avgLen)) + " · time " + clock(ms)
      + " · kills " + kills + " · focus " + focus
      + " · today " + tRuns + " runs · " + clock(tMs);
  }
  // Copy shared by the summary button: clipboard API when present, hidden
  // textarea fallback otherwise. Returns true only when a copy was attempted.
  function copySummary(text) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          flashSaved("copied");
        }).catch(function () {
          flashSaved("no copy");
        });
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      if (typeof ta.select === "function") ta.select();
      const ok = typeof document.execCommand === "function" && document.execCommand("copy");
      document.body.removeChild(ta);
      flashSaved(ok ? "copied" : "no copy");
      return !!ok;
    } catch (e) {
      flashSaved("no copy");
      return false;
    }
  }
  // Blob download shared by F6 and the run CSV button; false when the browser
  // refuses, so the caller can say so instead of claiming an export.
  function downloadText(name, text, type) {
    try {
      const blob = new Blob([text], { type: type || "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      return true;
    } catch (e) {
      return false;
    }
  }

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

  /* ---------------- keep awake ---------------- */

  // Keep awake: ask the browser for a screen wake lock while the bot runs, so
  // the screen does not dim or lock during an AFK session. Only a visible
  // HTTPS page can hold it. A hidden tab releases it and the lock is requested
  // again when the tab comes back.
  let wakeSentinel = null;
  let wakePending = false;
  let wakeDenied = false;
  let wakeToken = 0;

  function wakeSupported() {
    return typeof navigator !== "undefined" && !!navigator && !!navigator.wakeLock && typeof navigator.wakeLock.request === "function";
  }
  function wakeWanted() {
    return CFG.keepAwake === true && CFG.enabled && !S.halted && !document.hidden;
  }
  function wakeHeld() {
    return !!wakeSentinel;
  }
  function wakeState() {
    if (!CFG.keepAwake) return { code: "off", text: "", tone: "off" };
    if (!wakeSupported()) return { code: "unsupported", text: "awake unsupported", tone: "warn" };
    if (wakeHeld()) return { code: "on", text: "awake", tone: "ok" };
    if (wakeDenied && wakeWanted()) return { code: "denied", text: "awake denied", tone: "warn" };
    return { code: "off", text: "", tone: "off" };
  }
  function releaseWake() {
    const s = wakeSentinel;
    wakeSentinel = null;
    if (s && typeof s.release === "function") {
      try { s.release(); } catch (e) {}
    }
  }
  function syncWake() {
    if (!wakeSupported()) return false;
    if (!wakeWanted()) {
      wakeToken += 1;
      wakePending = false;
      releaseWake();
      return false;
    }
    if (wakeSentinel || wakePending) return true;
    wakePending = true;
    const token = ++wakeToken;
    let p;
    try {
      p = navigator.wakeLock.request("screen");
    } catch (e) {
      wakePending = false;
      wakeDenied = true;
      return false;
    }
    Promise.resolve(p).then(function (sentinel) {
      if (token !== wakeToken) {
        if (sentinel && typeof sentinel.release === "function") {
          try { sentinel.release(); } catch (e) {}
        }
        return;
      }
      wakePending = false;
      if (!wakeWanted()) {
        if (sentinel && typeof sentinel.release === "function") {
          try { sentinel.release(); } catch (e) {}
        }
        return;
      }
      wakeSentinel = sentinel;
      wakeDenied = false;
      if (sentinel && typeof sentinel.addEventListener === "function") {
        sentinel.addEventListener("release", function () {
          if (wakeSentinel === sentinel) wakeSentinel = null;
        });
      }
    }).catch(function () {
      if (token !== wakeToken) return;
      wakePending = false;
      wakeDenied = true;
    });
    return true;
  }

  /* ---------------- grid ---------------- */

  class Grid {
    constructor(cell, stride) {
      this.cell = cell;
      this.stride = stride || 3;
      this.cells = new Map();
    }
    clear() {
      this.cells.clear();
    }
    add(x, y, r, vx, vy) {
      const k = Math.floor(x / this.cell) + "|" + Math.floor(y / this.cell);
      let a = this.cells.get(k);
      if (!a) {
        a = [];
        this.cells.set(k, a);
      }
      if (this.stride === 5) a.push(x, y, r, vx || 0, vy || 0);
      else a.push(x, y, r);
    }
    near(x, y, r, cb) {
      const c = this.cell;
      const s = this.stride;
      const x0 = Math.floor((x - r) / c);
      const x1 = Math.floor((x + r) / c);
      const y0 = Math.floor((y - r) / c);
      const y1 = Math.floor((y + r) / c);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          const a = this.cells.get(ix + "|" + iy);
          if (!a) continue;
          for (let i = 0; i < a.length; i += s) cb(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]);
        }
      }
    }
  }

  const bodyGrid = new Grid(80, 5);
  const foodGrid = new Grid(96);

  /* ---------------- state ---------------- */

  const BASE_TITLE = typeof document !== "undefined" && typeof document.title === "string" ? document.title : "";

  const S = {
    wasLive: false,
    everLive: false,
    joinAt: 0,
    joinTries: 0,
    // How many times the endless loop pressed Play Again this page load.
    loops: 0,
    // Short runs in a row: the tilt guard stops full auto at CFG.tiltMax.
    tiltStreak: 0,
    // Runs are one life each: counted when the race ends, not when it starts.
    runs: 0,
    lastRun: 0,
    bestRun: 0,
    lastRunMs: 0,
    runStartAt: 0,
    runOpen: false,
    kills: 0,
    killSession: 0,
    killSeen: 0,
    deathSpot: null,
    wallDist: Infinity,
    arenaCx: 0,
    arenaCy: 0,
    arenaR: 0,
    arenaGrd: 0,
    arenaReal: 0,
    arenaShrink: false,
    bgOrig: null,
    rankTotal: 0,
    edge: false,
    trackX: 0,
    trackY: 0,
    trackAt: 0,
    stuck: false,
    stuckUntil: 0,
    stuckDir: 0,
    stuckTries: 0,
    lagging: false,
    lagBackoff: false,
    netLag: false,
    netUntil: 0,
    netOut: false,
    wsRef: null,
    wsAt: 0,
    wsLive: false,
    wsClosed: false,
    reconnectAt: 0,
    reconnectTries: 0,
    reconnectWindowAt: 0,
    reconnectDoneAt: 0,
    reconnectCount: 0,
    reconnectGaveUp: false,
    reconnectBack: false,
    zoomApplied: false,
    zoomShown: null,
    zoomAt: 0,
    wheelAcc: 0,
    srvFilter: "",
    lowApplied: false,
    tabTitleSet: false,
    rebind: "",
    forcedServer: "",
    skinRolled: false,
    cosmeticRolled: false,
    errCount: 0,
    lastErr: "",
    errAt: 0,
    agentLine: "",
    agentSummary: null,
    agentReport: null,
    bgFrames: 0,
    bgAt: 0,
    bgLast: 0,
    lowFpsSince: 0,
    lowFpsMs: 0,
    backoffMs: 0,
    joinMiss: 0,
    shield: false,
    shieldUntil: 0,
    cluster: null,
    huntTip: null,
    runsLog: readRuns(),
    life: readLife(),
    champ: readChamp(),
    daily: readDaily(),
    pace: readPace(),
    pacePts: [],
    headsAt: 0,
    cueAt: {},
    nearCue: false,
    nearPrev: null,
    nearD: null,
    nearRate: 0,
    fpsLog: [],
    pingLog: [],
    pingMiss: 0,
    pingTries: 0,
    lifeSaveAt: 0,
    alive: false,
    x: 0,
    y: 0,
    size: 0,
    peak: 0,
    rad: 14.5,
    ptsLen: 0,

    lastX: 0,
    lastY: 0,
    lastMove: 0,

    speed: 0.32,
    speedBase: 0.32,
    spX: 0,
    spY: 0,
    spAt: 0,

    cursor: 0,
    heading: null,
    champSeen: false,
    champContinue: false,
    champAt: 0,
    champShot: false,
    target: 0,
    want: 0,
    cmdWant: null,
    pendingWant: null,
    latencyUntil: 0,
    suppressUntil: 0,

    nextSteer: 0,
    nextThink: 0,
    nextPerceive: 0,
    percAt: 0,

    heads: [],
    radarFoods: [],
    preyFood: 0,
    hunt: [],
    threat: 0,
    esc: false,
    gain: 0,
    trace: null,
    traceLog: [],

    prey: null,
    preyAt: 0,
    preyPath: [],
    ghost: null,
    bait: false,

    boosting: false,
    boostLog: [],
    burstEnd: 0,
    burstReady: 0,
    boostHeld: false,

    state: "STARTING",
    kind: "off",
    fps: 0,
    fpsSrc: "script",
    frames: 0,
    fpsAt: 0,
    ping: null,
    pingAt: 0,
    rank: null,
    // Longest body of the current session. Resets when a new spawn starts the
    // session clock, so it matches the `session 0:00` in the footer.
    peakLen: 0,
    nextAssist: 0,

    startedAt: Date.now(),
    goalMax: 0,
    goalBase: 0,
    goalKillBase: 0,
    goalStartAt: Date.now(),
    goalHit: false,
    goalAlert: false,
    breakUntil: 0,
    sessionStart: 0,
    sessionEnd: 0,
    playedMs: 0,
    flushAt: 0,
    budgetLeft: 0,
    halted: false,

    hist: [],
    histAt: 0,

    zones: new Map(),
    trail: [],
    trailAt: 0,
    zoneAt: 0,
    roam: null,
    hotspots: [],
    prevSeen: [],
    deadZones: [],

    frameT: 0,
    fatigue: 0,
    aimBias: 0,
    mistakeUntil: 0,
    wakeAt: 0,

    uBest: 0,
    escDir: null,
    escAt: 0,
    log: [],
    logAt: 0,

    noiseA: Math.random() * 100,
    noiseB: Math.random() * 100,
  };

  const tracks = new WeakMap();
  // Enemies already credited with a kill, so a dead body that lingers in the
  // snake list cannot be counted twice.
  const killed = new WeakSet();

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

  /* ---------------- perception ---------------- */

  function updateSpeed(x, y) {
    const t = now();
    const dt = t - S.spAt;
    if (dt < 5) return;
    const d = hyp(x, y, S.spX, S.spY);
    if (d > 0.5) S.speed = clamp(lerp(S.speed, d / dt, 0.25), 0.05, 0.7);
    if (!S.boosting) S.speedBase = S.speed;
    S.spX = x;
    S.spY = y;
    S.spAt = t;
  }

  // Kill credit: an enemy head that vanishes while its last sample sits on our
  // body counts as a kill. Body points come from the live self snake.
  function ownHitAt(x, y, extra) {
    const own = window.slither;
    if (!own) return false;
    const rad = S.rad + Math.max(6, Number(extra) || 14) + 12;
    const r2 = rad * rad;
    const pts = own.pts || [];
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (!p || typeof p.xx !== "number") continue;
      const dx = p.xx - x;
      const dy = p.yy - y;
      if (dx * dx + dy * dy <= r2) return true;
    }
    const hx = (own.xx || 0) - x;
    const hy = (own.yy || 0) - y;
    return hx * hx + hy * hy <= r2;
  }

  function recordKill(t) {
    S.kills += 1;
    S.killSession += 1;
    S.life.kills = Math.max(0, Number(S.life.kills) || 0) + 1;
    S.killAt = t;
    writeLife();
    playCue("kill");
    if (CFG.autoShotKill === true) {
      if (takeScreenshot()) flashSaved("screenshot");
      else flashSaved("no screenshot");
    }
    return true;
  }

  function perceive(w) {
    bodyGrid.clear();
    foodGrid.clear();

    const self = w.self;
    S.x = self.xx;
    S.y = self.yy;
    // The game turns the body toward the mouse: ang is the real body heading,
    // wang is the wanted angle. Old pages without ang fall back to the cursor.
    S.heading = typeof self.ang === "number" && Number.isFinite(self.ang) ? wrap(self.ang) : S.cursor;
    // The game keeps the arena center at (grd, grd) and the current border
    // radius in flux_grd. Old pages without these values fall back to a
    // circle of wallRadius around the origin.
    const arena = arenaInfo(window);
    S.arenaCx = arena.cx;
    S.arenaCy = arena.cy;
    S.arenaR = arena.r;
    S.arenaGrd = arena.grd;
    S.arenaReal = arena.real;
    S.arenaShrink = arena.shrinking;
    S.wallDist = S.arenaR - Math.hypot(S.x - S.arenaCx, S.y - S.arenaCy);

    const pts = self.pts || [];
    S.size = lengthOf(self, window);
    S.ptsLen = pts.length;
    S.rad = radiusOf(self);
    if (S.size > S.peak) S.peak = S.size;

    updateSpeed(self.xx, self.yy);

    const t = now();
    S.percAt = t;
    // Real kills: the game counts them in slither.kill_count. Local body
    // contact detection is only a fallback for pages without it.
    const hasKills = typeof self.kill_count === "number";
    if (hasKills) {
      const kc = Math.max(0, Math.round(self.kill_count));
      if (kc > S.killSeen) {
        const n = Math.min(5, kc - S.killSeen);
        for (let i = 0; i < n; i += 1) recordKill(t);
        S.killSeen = kc;
      } else if (kc < S.killSeen) {
        S.killSeen = kc;
      }
    }
    const heads = [];
    const senseR2 = CFG.senseRadius * CFG.senseRadius;

    for (let i = 0; i < w.snakes.length; i++) {
      const s = w.snakes[i];
      if (!s || s === self || typeof s.xx !== "number") continue;
      if (s.dead) continue;
      if (typeof s.alive_amt === "number" && s.alive_amt < 0.99) continue;

      const rad = radiusOf(s);
      const body = s.pts || [];

      let tr = tracks.get(s);
      if (!tr) {
        tr = { x: s.xx, y: s.yy, vx: 0, vy: 0, last: t };
        tracks.set(s, tr);
      }
      const dtS = Math.max(4, t - tr.last);
      const dxS = s.xx - tr.x;
      const dyS = s.yy - tr.y;
      const jump = Math.hypot(dxS, dyS);
      if (jump > 400) {
        tr.vx = 0;
        tr.vy = 0;
      } else if (jump > 1) {
        tr.vx = clamp(lerp(tr.vx, dxS / dtS, 0.45), -0.35, 0.35);
        tr.vy = clamp(lerp(tr.vy, dyS / dtS, 0.45), -0.35, 0.35);
      }
      tr.x = s.xx;
      tr.y = s.yy;
      tr.last = t;

      for (let p = 0; p < body.length; p++) {
        const bp = body[p];
        if (!bp || bp.dying) continue;
        const dx = bp.xx - S.x;
        const dy = bp.yy - S.y;
        if (dx * dx + dy * dy > senseR2) continue;
        bodyGrid.add(bp.xx, bp.yy, rad, tr.vx, tr.vy);
      }

      const d = hyp(s.xx, s.yy, S.x, S.y);
      if (d < 2200) heads.push({ s: s, x: s.xx, y: s.yy, vx: tr.vx, vy: tr.vy, rad: rad, len: body.length, d: d });
    }

    for (let i = 0; i < S.prevSeen.length; i++) {
      const e = S.prevSeen[i];
      const gone = w.snakes.indexOf(e.s) === -1 || e.s.dead === true;
      if (!gone) continue;
      // Kill credit: the enemy is gone and its last head sample sat on our body.
      if (!hasKills && S.alive && S.runOpen && !killed.has(e.s) && ownHitAt(e.x, e.y, e.rad)) {
        killed.add(e.s);
        recordKill(t);
      }
      if (t - e.t > 3000) continue;
      if (hyp(e.x, e.y, S.x, S.y) > 1500) continue;
      S.hotspots.push({ x: e.x, y: e.y, until: t + 75000 });
      if (S.hotspots.length > 12) S.hotspots.shift();
    }

    S.prevSeen = [];
    for (let i = 0; i < w.snakes.length; i++) {
      const s = w.snakes[i];
      if (!s || typeof s.xx !== "number" || s === w.self) continue;
      if (s.dead) continue;
      if (hyp(s.xx, s.yy, S.x, S.y) > 1600) continue;
      S.prevSeen.push({ s: s, x: s.xx, y: s.yy, rad: radiusOf(s), t: t });
    }

    heads.sort((a, b) => a.d - b.d);
    S.heads = heads.slice(0, 32);
    S.headsAt = t;
    const near = S.heads[0] || null;
    if (near) {
      const prev = S.nearPrev;
      if (prev && t - prev.at > 8 && t - prev.at < 1500) {
        const rate = (prev.d - near.d) / ((t - prev.at) / 1000);
        S.nearRate = lerp(S.nearRate, rate, 0.35);
      } else if (!prev || t - prev.at >= 1500) {
        S.nearRate = 0;
      }
      S.nearPrev = { d: near.d, at: t };
      S.nearD = near.d;
    } else {
      S.nearPrev = null;
      S.nearD = null;
      S.nearRate = 0;
    }

    const radarFoods = [];
    let preyFood = 0;
    if (CFG.movingFood !== false && Array.isArray(w.preys)) {
      for (let i = 0; i < w.preys.length; i += 1) {
        const pr = w.preys[i];
        if (!pr || pr.eaten || typeof pr.xx !== "number" || typeof pr.yy !== "number") continue;
        const dx = pr.xx - S.x;
        const dy = pr.yy - S.y;
        if (dx * dx + dy * dy > senseR2) continue;
        const sz = Number(pr.sz) || 1;
        foodGrid.add(pr.xx, pr.yy, 4 + sz);
        preyFood += 1;
        if (radarFoods.length < 72) radarFoods.push({ x: pr.xx, y: pr.yy, prey: true });
      }
    }
    for (let i = 0; i < w.foodCount; i++) {
      const f = w.foods[i];
      if (!f || typeof f.xx !== "number") continue;
      const dx = f.xx - S.x;
      const dy = f.yy - S.y;
      if (dx * dx + dy * dy > senseR2) continue;
      foodGrid.add(f.xx, f.yy, f.sz || 1);
      if (radarFoods.length < 72) radarFoods.push({ x: f.xx, y: f.yy });
    }
    S.preyFood = preyFood;
    S.radarFoods = radarFoods;
  }

  function ownPad() {
    // The ramp has to start before the arc the turn rate can actually fly.
    // Turn radius is speed / angular rate; a 90-degree swerve spends about one
    // radius of forward travel, so a body closer than that is unavoidable.
    const omega = Math.max(0.6, CFG.human.turnRate * (1 - 0.25 * S.fatigue));
    const turnR = (Math.max(0.05, S.speed) * 1000) / omega;
    // Human reaction lag: the cursor keeps the old heading for reactMs before a
    // new steering decision is committed, so the snake keeps flying forward for
    // that distance before the turn even begins.
    const react = Math.max(0.05, S.speed) * ((CFG.human.reactMs[0] + CFG.human.reactMs[1]) / 2);
    const base = Math.max(S.rad * 2 + CFG.padExtra, S.rad + turnR * 1.5 + react);
    // Lag guard and net guard: a low frame rate or a quiet socket delays every
    // sample and every reaction, so the margin grows by a quarter instead of
    // letting the snake fly on stale data.
    return S.lagging || S.netLag ? base * 1.25 : base;
  }

  function wallR() {
    return S.arenaR > 0 ? S.arenaR : CFG.wallRadius;
  }

  // Edge guard: inside the last 6% of the arena radius the wall is close enough
  // that food and prey no longer matter. The plan turns straight inward and the
  // boost stops until the head is back in open water.
  function atEdge() {
    return CFG.edgeGuard && isFinite(S.wallDist) && S.wallDist < wallR() * 0.06;
  }

  function edgeSteer(t, dir) {
    if (!atEdge()) {
      S.edge = false;
      return dir;
    }
    S.edge = true;
    const inward = Math.atan2((S.arenaCy || 0) - S.y, (S.arenaCx || 0) - S.x);
    S.escDir = inward;
    S.escAt = t;
    return inward;
  }

  function riskOf(d, r) {
    // d is clearance to the surface. 0 at the edge of the pad, 1 on contact,
    // >1 once actually overlapping, so the planner always has a gradient.
    if (d >= r) return 0;
    if (d <= 0) return 1 + Math.min(4, -d / r) * 2;
    return 1 - d / r;
  }

  function dangerAt(x, y, pad, tMs, lag) {
    let worst = 0;
    // body points are sampled at perceiveHz; between samples they slide along
    // the owner's trail at ~its head speed. shift them by the sample age too.
    const shift = tMs + (lag || 0);
    bodyGrid.near(x, y, pad, (bx, by, br, vx, vy) => {
      const px = bx + vx * shift;
      const py = by + vy * shift;
      const d = hyp(px, py, x, y) - br;
      if (d < pad) {
        const w = riskOf(d, pad);
        if (w > worst) worst = w;
      }
    });
    return worst;
  }

  function headDangerAt(x, y, tMs, reach) {
    let worst = 0;
    const r = reach || CFG.headReach;
    for (let i = 0; i < S.heads.length; i++) {
      const h = S.heads[i];
      const hx = h.x + h.vx * tMs;
      const hy = h.y + h.vy * tMs;
      const d = hyp(hx, hy, x, y) - h.rad;
      if (d < r) {
        const w = riskOf(d, r);
        if (w > worst) worst = w;
      }
    }
    return worst;
  }

  // Value food: a fat orb is worth more than a pellet, so with the row on the
  // orb's size is squared in foodAt, topFoods and clusterDir.
  function foodWeight(fs) {
    const s = (fs || 1) + 0.6;
    return CFG.valueFood ? s * s : s;
  }

  function foodAt(x, y, r) {
    let v = 0;
    let n = 0;
    foodGrid.near(x, y, r, (fx, fy, fs) => {
      const d = hyp(fx, fy, x, y);
      if (d < r) {
        n++;
        v += foodWeight(fs) / (1 + d / 45);
      }
    });
    return n ? v * (1 + 0.22 * Math.log2(n)) : 0;
  }

  function topFoods(n) {
    const out = [];
    foodGrid.near(S.x, S.y, 620, (fx, fy, fs) => {
      const d = hyp(fx, fy, S.x, S.y) + 1;
      const score = foodWeight(fs) / d;
      if (out.length < n) {
        out.push({ x: fx, y: fy, score: score });
        out.sort((a, b) => a.score - b.score);
      } else if (score > out[0].score) {
        out[0] = { x: fx, y: fy, score: score };
        out.sort((a, b) => a.score - b.score);
      }
    });
    return out;
  }

  /* ---------------- map memory ---------------- */

  const ZONE = 1200;

  function zoneKey(x, y) {
    return Math.floor(x / ZONE) + "|" + Math.floor(y / ZONE);
  }

  function foodCluster(x, y, r) {
    let n = 0;
    let w = 0;
    foodGrid.near(x, y, r, (fx, fy, fs) => {
      const d = hyp(fx, fy, x, y);
      if (d > r) return;
      n++;
      w += (fs + 0.6) / (1 + d / 60);
    });
    return n ? (w * Math.sqrt(n)) / 6 : 0;
  }

  function visitZone(t) {
    const k = zoneKey(S.x, S.y);
    const z = S.zones.get(k) || { at: 0, food: 0, seen: 0 };
    z.at = t;
    const f = foodCluster(S.x, S.y, 650);
    z.food = z.seen ? lerp(z.food, f, 0.25) : f;
    z.seen++;
    S.zones.set(k, z);

    if (S.zones.size > 1200) {
      let oldKey = null;
      let oldAt = Infinity;
      S.zones.forEach((v, key) => {
        if (v.at < oldAt) {
          oldAt = v.at;
          oldKey = key;
        }
      });
      if (oldKey) S.zones.delete(oldKey);
    }
  }

  function pickRoam(t) {
    S.deadZones = S.deadZones.filter((d) => d.until > t);

    const cx = S.arenaCx || 0;
    const cy = S.arenaCy || 0;
    const lim = wallR() * CFG.wallSoft * 0.92;
    let best = null;

    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU);
      const d = rand(1100, 4200);
      let x = S.x + Math.cos(a) * d;
      let y = S.y + Math.sin(a) * d;
      const ox = x - cx;
      const oy = y - cy;
      const od = Math.hypot(ox, oy);
      if (od > lim) {
        x = cx + (ox / od) * lim;
        y = cy + (oy / od) * lim;
      }

      const z = S.zones.get(zoneKey(x, y));
      const fresh = z ? clamp((t - z.at) / 60000, 0, 1) : 1;
      const known = z ? clamp(z.food / 3, 0, 1) : 0;
      const back = Math.cos(angDiff(Math.atan2(y - S.y, x - S.x), S.heading != null ? S.heading : S.cursor));

      let risk = 0;
      for (let q = 0; q < S.deadZones.length; q++) {
        const dz = S.deadZones[q];
        if (dz.until < t) continue;
        if (hyp(dz.x, dz.y, x, y) < 1400) risk += 1;
      }

      const score = fresh * 2.2 + known * 1.4 + back * 0.5 - d / 6000 - risk * 1.8;
      if (!best || score > best.score) best = { x: x, y: y, at: t, score: score };
    }
    return best;
  }

  function routeTo(tx, ty, t) {
    const cx = S.arenaCx || 0;
    const cy = S.arenaCy || 0;
    const lim = wallR() * CFG.wallSoft * 0.95;
    let x = S.x;
    let y = S.y;
    let hop = null;

    for (let step = 0; step < 5; step++) {
      let best = null;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        const nx = x + Math.cos(a) * 1000;
        const ny = y + Math.sin(a) * 1000;
        if (Math.hypot(nx - cx, ny - cy) > lim) continue;

        const z = S.zones.get(zoneKey(nx, ny));
        const fresh = z ? clamp((t - z.at) / 60000, 0, 1) : 1;
        const cost = hyp(nx, ny, tx, ty) - fresh * 240;

        if (!best || cost < best.cost) best = { cost: cost, x: nx, y: ny };
      }
      if (!best) break;
      if (!hop) hop = best;
      x = best.x;
      y = best.y;
    }

    const goal = hop || { x: tx, y: ty };
    return Math.atan2(goal.y - S.y, goal.x - S.x);
  }

  /* ---------------- scoring ---------------- */

  function escapeDir() {
    let vx = 0;
    let vy = 0;
    const lag = clamp(now() - S.percAt, 0, 140);
    for (let i = 0; i < S.heads.length; i++) {
      const h = S.heads[i];
      const dx = S.x - h.x;
      const dy = S.y - h.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 440) {
        const w = (440 - d) / 440;
        vx += (dx / d) * w;
        vy += (dy / d) * w;
      }
    }
    // bodies are walls: repel from the nearest surface, shifted for sample age
    bodyGrid.near(S.x, S.y, 340, (bx, by, br, bvx, bvy) => {
      const px = bx + bvx * lag;
      const py = by + bvy * lag;
      const dx = S.x - px;
      const dy = S.y - py;
      const d = Math.hypot(dx, dy) || 1;
      const clear = d - br;
      if (clear < 300) {
        const w = ((300 - clear) / 300) * 0.8;
        vx += (dx / d) * w;
        vy += (dy / d) * w;
      }
    });
    if (Math.hypot(vx, vy) < 1e-3) return null;
    return Math.atan2(vy, vx);
  }

  function huntTargets() {
    const out = [];
    if (!CFG.hunt || S.ptsLen < 26) return out;
    for (let i = 0; i < S.heads.length && out.length < 6; i++) {
      const h = S.heads[i];
      if (h.len > S.ptsLen * 0.8 || h.d > 520) continue;
      out.push({ x: h.x + h.vx * 420, y: h.y + h.vy * 420, d: h.d });
    }
    return out;
  }

  function huntScore(dir) {
    if (!S.hunt.length) return 0;
    let best = 0;
    for (let i = 0; i < S.hunt.length; i++) {
      const q = S.hunt[i];
      const a = Math.atan2(q.y - S.y, q.x - S.x);
      const align = Math.cos(angDiff(a, dir));
      if (align <= 0.25) continue;
      const v = align * clamp(1 - q.d / 620, 0, 1);
      if (v > best) best = v;
    }
    return best * CFG.huntBonus;
  }

  function adaptive() {
    const s = clamp((S.size - 1200) / 6800, 0, 1);
    return { hot: lerp(1.35, 0.6, s), hunt: lerp(0.25, 1.25, s) };
  }

  function coilScore(h) {
    const own = window.slither;
    const pts = own && own.pts;
    if (!pts) return 0;
    for (let j = 0; j < pts.length; j += 8) {
      const b = pts[j];
      if (b && hyp(b.xx, b.yy, h.x, h.y) < 260) return 0.55;
    }
    return 0;
  }

  function pickPrey() {
    let best = null;
    for (let i = 0; i < S.heads.length && i < 10; i++) {
      const h = S.heads[i];
      if (!h.s || h.d > 760) continue;
      if (h.len > S.ptsLen * 0.72) continue;
      const score = (1 - h.d / 760) * (1 - h.len / Math.max(4, S.ptsLen)) + coilScore(h);
      if (!best || score > best.score) best = h;
    }
    return best;
  }

  function orbitDirs(p) {
    const a = Math.atan2(p.y - S.y, p.x - S.x);
    const d = hyp(p.x, p.y, S.x, S.y);
    const out = [];
    if (d < 150) out.push(wrap(a + Math.PI));
    out.push(wrap(a + Math.PI / 2));
    out.push(wrap(a - Math.PI / 2));
    out.push(wrap(a + Math.PI / 2.4));
    out.push(wrap(a - Math.PI / 2.4));
    return out;
  }

  function killScore(dir) {
    const p = S.prey;
    if (!p) return 0;
    const a = Math.atan2(p.y - S.y, p.x - S.x);
    const d = hyp(p.x, p.y, S.x, S.y);
    const flank = 1 - clamp(Math.abs(Math.abs(angDiff(dir, a)) - Math.PI / 2) / (Math.PI / 2), 0, 1);
    return flank * clamp(1 - d / 760, 0, 1) * CFG.killW;
  }

  function baitCheck() {
    const own = window.slither;
    if (!own) return 0;
    const pts = own.pts || [];
    if (pts.length < 24) return 0;

    // Graded, not boolean: the fraction of a rival's projected head path that
    // our current body already covers. Holding the line is worth more than
    // grazing one sample, and the planner needs a slope to climb.
    let best = 0;
    const n = Math.min(3, S.heads.length);
    for (let i = 0; i < n; i++) {
      const h = S.heads[i];
      if (h.d > 800) continue;

      // if its path crosses our head, it is a head-on crash, not bait
      const rx = S.x - h.x;
      const ry = S.y - h.y;
      const vv = h.vx * h.vx + h.vy * h.vy;
      let missD;
      if (vv < 1e-9) {
        missD = Math.hypot(rx, ry);
      } else {
        const tt = clamp((rx * h.vx + ry * h.vy) / vv, 0, 900);
        missD = Math.hypot(rx - h.vx * tt, ry - h.vy * tt);
      }
      if (missD < h.rad + S.rad * 1.7) continue;

      let hits = 0;
      let total = 0;
      for (let k = 3; k <= 6; k++) {
        const hx = h.x + h.vx * k * 110;
        const hy = h.y + h.vy * k * 110;
        total++;
        for (let j = 8; j < pts.length; j += 4) {
          const b = pts[j];
          if (!b || b.dying) continue;
          if (hyp(b.xx, b.yy, hx, hy) < h.rad + S.rad) {
            hits++;
            break;
          }
        }
      }
      if (total) {
        const v = hits / total;
        if (v > best) best = v;
      }
    }
    return best;
  }

  function roamScore(dir) {
    if (!S.roam) return 0;
    const a =
      typeof S.roam.way === "number"
        ? S.roam.way
        : Math.atan2(S.roam.y - S.y, S.roam.x - S.x);
    const align = Math.cos(angDiff(a, dir));
    return align > 0.15 ? align * CFG.roamW : 0;
  }

  function hotspotScore(dir) {
    if (!S.hotspots.length) return 0;
    let best = 0;
    for (let i = 0; i < S.hotspots.length; i++) {
      const h = S.hotspots[i];
      const d = hyp(h.x, h.y, S.x, S.y);
      if (d > 2600) continue;
      const a = Math.atan2(h.y - S.y, h.x - S.x);
      const align = Math.cos(angDiff(a, dir));
      if (align <= 0.2) continue;
      const v = align * clamp(1 - d / 2600, 0, 1);
      if (v > best) best = v;
    }
    return best * CFG.hotW;
  }

  // Food cluster: one weighted direction toward the densest side of the food
  // around the head, with a coherence strength so a scattered field adds nothing.
  function clusterDir() {
    let vx = 0;
    let vy = 0;
    let total = 0;
    foodGrid.near(S.x, S.y, 620, (fx, fy, fs) => {
      const dx = fx - S.x;
      const dy = fy - S.y;
      const d = Math.hypot(dx, dy);
      if (d > 620) return;
      const w = foodWeight(fs) * (1 - d / 640);
      if (w <= 0) return;
      vx += (dx / (d || 1)) * w;
      vy += (dy / (d || 1)) * w;
      total += w;
    });
    if (total <= 0.2) return null;
    const mag = Math.hypot(vx, vy);
    const strength = clamp(mag / total, 0, 1) * clamp(total / 3, 0, 1);
    if (strength < 0.15) return null;
    return { dir: Math.atan2(vy, vx), strength: strength };
  }

  function clusterScore(dir) {
    if (!S.cluster) return 0;
    const align = Math.cos(angDiff(dir, S.cluster.dir));
    return align > 0.2 ? align * S.cluster.strength : 0;
  }

  // Spawn shield: the first moments after a respawn are the riskiest; steer
  // away from the nearest enemy head while the shield is up.
  // Hunt assist: an opt-in intercept heading toward a smaller enemy head. It
  // leads the target by its own velocity and stays silent near the wall or
  // while the lag guard is up, so it never pulls the snake into trouble.
  function huntAssistDir() {
    if (!CFG.huntAssist) return null;
    if (atEdge()) return null;
    if (CFG.lagGuard && S.lagging) return null;
    if (Math.hypot(S.x - (S.arenaCx || 0), S.y - (S.arenaCy || 0)) > wallR() * CFG.wallSoft * 0.88) return null;
    if (S.ptsLen < 12) return null;
    let best = null;
    for (let i = 0; i < S.heads.length && i < 8; i++) {
      const h = S.heads[i];
      if (!(h.len < S.ptsLen * 0.8) || h.d > 520) continue;
      const lead = clamp(h.d / Math.max(0.2, S.speed), 120, 520);
      const tx = h.x + h.vx * lead;
      const ty = h.y + h.vy * lead;
      const score = (1 - h.d / 620) * (1 - h.len / Math.max(4, S.ptsLen));
      if (!best || score > best.score) {
        best = { dir: Math.atan2(ty - S.y, tx - S.x), d: h.d, x: tx, y: ty, score: score };
      }
    }
    return best;
  }

  function huntAssistScore(dir) {
    if (!S.huntTip) return 0;
    const align = Math.cos(angDiff(dir, S.huntTip.dir));
    return align > 0.2 ? align * clamp(1 - S.huntTip.d / 620, 0, 1) * CFG.huntAssistW : 0;
  }

  function shieldDir(t) {
    if (!CFG.spawnShield || !(t < S.shieldUntil)) return null;
    let near = null;
    let nd = Infinity;
    for (let i = 0; i < S.heads.length; i++) {
      const h = S.heads[i];
      const d = hyp(h.x, h.y, S.x, S.y);
      if (d < nd) {
        nd = d;
        near = h;
      }
    }
    if (!near || nd > 1400) return null;
    return { dir: Math.atan2(S.y - near.y, S.x - near.x), d: nd };
  }

  function loopPenalty(dir, speed) {
    if (!S.trail.length) return 0;
    const px = S.x + Math.cos(dir) * speed * CFG.horizonMs;
    const py = S.y + Math.sin(dir) * speed * CFG.horizonMs;
    const t = now();
    let worst = 0;

    for (let i = 0; i < S.trail.length; i++) {
      const p = S.trail[i];
      if (t - p.t < 7000) continue;
      const d = hyp(px, py, p.x, p.y);
      if (d < 520) {
        const w = 1 - d / 520;
        if (w > worst) worst = w;
      }
    }
    return worst * CFG.loopW;
  }

  /* ---------------- planning ---------------- */

  function simSteps(speed) {
    if (CFG.steps >= 4) return Math.round(CFG.steps);
    const reach = Math.max(80, speed * CFG.horizonMs);
    const n = Math.ceil(reach / Math.max(8, CFG.samplePx));
    return clamp(n, 6, 24);
  }

  // Turn cap for one simulation step. The game turn rate is rad/s and stepMs
  // is ms, so the snake gets stepMs / 1000 seconds to turn. Pages without the
  // game values fall back to the human turn rate.
  function simTurnCap(stepMs) {
    const rate = gameTurnRate(window) || CFG.human.turnRate;
    return Math.min(CFG.turnStep, rate * (stepMs / 1000));
  }

  function simulate(targetDir, speed) {
    let x = S.x;
    let y = S.y;
    let h = S.heading != null ? S.heading : S.cursor;
    let reward = 0;
    let danger = 0;
    let wall = 0;
    let cut = 0;

    const lag = clamp(now() - S.percAt, 0, 140);
    const pad = ownPad() + S.speed * lag;
    const cx = S.arenaCx || 0;
    const cy = S.arenaCy || 0;
    const lim = wallR() * CFG.wallSoft;
    const steps = simSteps(speed);
    const stepMs = CFG.horizonMs / steps;
    const maxTurn = simTurnCap(stepMs);
    const headReach = Math.max(CFG.headReach, speed * CFG.horizonMs * 0.95);

    for (let i = 1; i <= steps; i++) {
      const d = angDiff(targetDir, h);
      h = wrap(h + clamp(d, -maxTurn, maxTurn));
      x += Math.cos(h) * speed * stepMs;
      y += Math.sin(h) * speed * stepMs;

      const tMs = i * stepMs;
      // the far end of the horizon still has to count; tapering it to zero hid real walls
      const near = 1 - 0.55 * ((i - 1) / steps);

      reward += foodAt(x, y, 70) * (1 - i / (steps + 2));

      const db = dangerAt(x, y, pad, tMs, lag) * near;
      if (db > danger) danger = db;

      const dh = headDangerAt(x, y, tMs, headReach) * near;
      if (dh > danger) danger = dh;

      const rr = Math.hypot(x - cx, y - cy);
      if (rr > lim) {
        const w = (rr - lim) / (wallR() - lim);
        if (w > wall) wall = w;
      }

      if (S.preyPath.length) {
        // our simulated path IS our future body. A kill is their head reaching
        // a point we already occupy, later in the horizon. j === i is head-on
        // head, which kills both: never rewarded.
        for (let j = i + 1; j <= steps; j++) {
          const pp = S.preyPath[j - 1];
          if (!pp) continue;
          if (hyp(pp.x, pp.y, x, y) < pp.r + S.rad) {
            const cw = (1 - (j - 1) / steps) * (1 - (j - i - 1) / steps);
            if (cw > cut) cut = cw;
          }
        }
      }
    }

    return { reward: reward, danger: danger, wall: wall, cut: cut };
  }

  function plan() {
    const base = S.heading != null ? S.heading : S.cursor;
    const speed = S.speed;
    const steps = simSteps(speed);

    const t = now();
    const spd = S.boosting ? clamp(S.speedBase * 1.8, 0.05, 0.95) : speed;
    const ad = adaptive();
    // while "waking" the snake is already moving: keep avoiding, stop hunting
    const aggro = t < S.wakeAt ? 0 : 1;

    S.hotspots = S.hotspots.filter((h) => h.until > t);
    if (!S.roam || t - S.roam.at > 14000 || hyp(S.roam.x, S.roam.y, S.x, S.y) < 420) {
      S.roam = pickRoam(t);
    }
    if (S.roam && t - (S.roam.wayAt || 0) > 2000) {
      S.roam.wayAt = t;
      S.roam.way = routeTo(S.roam.x, S.roam.y, t);
    }

    S.bait = baitCheck();
    S.cluster = CFG.clusterFeed && !S.netLag ? clusterDir() : null;
    S.huntTip = S.netLag ? null : huntAssistDir();
    const shield = shieldDir(t);
    S.shield = !!shield;

    let cand = S.netLag ? null : pickPrey();
    if (S.prey && t - S.preyAt < 6000) {
      const keep = S.heads.find((h) => h.s === S.prey.s);
      if (keep && (!cand || keep.d < cand.d * 1.35)) cand = keep;
    }
    S.prey = cand;
    if (cand) S.preyAt = t;

    if (S.prey) {
      S.ghost = {
        x: S.prey.x,
        y: S.prey.y,
        vx: S.prey.vx,
        vy: S.prey.vy,
        rad: S.prey.rad,
        until: t + 1600,
      };
    } else if (S.ghost && (t > S.ghost.until || hyp(S.ghost.x, S.ghost.y, S.x, S.y) > 2600)) {
      S.ghost = null;
    }

    const pp = S.netLag ? null : S.prey || S.ghost;
    S.preyPath = [];
    if (pp) {
      const pStep = CFG.horizonMs / steps;
      for (let i = 1; i <= steps; i++) {
        S.preyPath.push({
          x: pp.x + pp.vx * pStep * i,
          y: pp.y + pp.vy * pStep * i,
          r: pp.rad,
        });
      }
    }

    const offs = [-1.57, -1.05, -0.7, -0.44, -0.2, 0, 0.2, 0.44, 0.7, 1.05, 1.57];
    const cands = offs.map((o) => wrap(base + o));

    const foods = topFoods(4);
    for (let i = 0; i < foods.length; i++) {
      cands.push(Math.atan2(foods[i].y - S.y, foods[i].x - S.x));
    }
    if (S.cluster) {
      cands.push(S.cluster.dir);
      cands.push(wrap(S.cluster.dir + 0.4));
      cands.push(wrap(S.cluster.dir - 0.4));
    }
    if (shield) {
      cands.push(shield.dir);
      cands.push(wrap(shield.dir + 0.35));
      cands.push(wrap(shield.dir - 0.35));
    }
    if (S.huntTip) {
      cands.push(S.huntTip.dir);
      cands.push(wrap(S.huntTip.dir + 0.35));
      cands.push(wrap(S.huntTip.dir - 0.35));
    }

    const esc = escapeDir();
    if (esc !== null) cands.push(esc);

    // a committed exit stays in the candidate set so the planner can keep
    // scoring it instead of rediscovering it every frame
    if (S.escDir !== null && t - S.escAt < CFG.escHoldMs) cands.push(S.escDir);

    S.hunt = S.netLag ? [] : huntTargets();
    for (let i = 0; i < S.hunt.length; i++) {
      cands.push(Math.atan2(S.hunt[i].y - S.y, S.hunt[i].x - S.x));
    }

    if (CFG.encircle && S.prey) {
      const od = orbitDirs(S.prey);
      for (let i = 0; i < od.length; i++) cands.push(od[i]);
    }

    const rr = Math.hypot(S.x - (S.arenaCx || 0), S.y - (S.arenaCy || 0));
    if (rr > wallR() * CFG.wallSoft * 0.8) {
      const inward = Math.atan2((S.arenaCy || 0) - S.y, (S.arenaCx || 0) - S.x);
      cands.push(wrap(inward + 0.55));
      cands.push(wrap(inward - 0.55));
    }

    // Commitment: with symmetric hazards the candidate scores tie to a few
    // decimals and the argmax flips ~PI between frames, which steers straight
    // through the wall. Once panicked, lock a side and re-anchor it slowly.
    const escActive = S.escDir !== null && t - S.escAt < CFG.escHoldMs;

    let best = null;
    let rejected = 0;
    let fallback = null; // least-dangerous candidate when everything is rejected
    for (let i = 0; i < cands.length; i++) {
      const dir = cands[i];
      const r = simulate(dir, spd);
      // A path that ends in near-certain contact cannot be bought with food:
      // body contact is a hard constraint, not a soft trade-off.
      if (r.danger > CFG.dangerReject) {
        rejected++;
        if (!fallback || r.danger < fallback.danger) {
          fallback = { dir, u: -Infinity, danger: r.danger, reward: r.reward, wall: r.wall };
        }
        continue;
      }
      const u =
        r.reward * CFG.rewardW -
        r.danger * CFG.dangerW * CFG.caution -
        r.wall * CFG.wallW -
        Math.abs(angDiff(dir, base)) * CFG.turnW +
        huntScore(dir) * ad.hunt * aggro +
        roamScore(dir) * aggro +
        hotspotScore(dir) * ad.hot * aggro * (S.netLag ? 0 : 1) -
        loopPenalty(dir, spd) +
        killScore(dir) * ad.hunt * aggro +
        r.cut * CFG.cutW * ad.hunt * aggro +
        clusterScore(dir) * CFG.clusterW * aggro +
        huntAssistScore(dir) * aggro +
        (shield ? Math.cos(angDiff(dir, shield.dir)) * SHIELD_W : 0) +
        S.bait * CFG.baitW * (1 - clamp(Math.abs(angDiff(dir, base)) / 0.8, 0, 1)) +
        (escActive ? Math.cos(angDiff(dir, S.escDir)) * CFG.escW : 0);

      if (!best || u > best.u) {
        best = { dir: dir, u: u, danger: r.danger, reward: r.reward, wall: r.wall };
      }
    }

    if (!best) {
      // Every candidate walks into contact: take the least-dangerous one and
      // drop the escape lock so the next frame can re-evaluate.
      best = fallback || { dir: base, u: -Infinity, danger: 0, reward: 0, wall: 0 };
      S.want = edgeSteer(t, best.dir);
      S.threat = best.danger;
      S.escDir = null;
      S.escAt = 0;
      recordTrace({
        reason: "fallback",
        deg: 0,
        scored: cands.length - rejected,
        rejected: rejected,
        margin: null,
        danger: best.danger,
        reward: best.reward,
        wall: best.wall,
        switch: false,
        locked: false,
      });
      return;
    }

    const here = simulate(base, spd);
    const hereU =
      here.reward * CFG.rewardW -
      here.danger * CFG.dangerW * CFG.caution -
      here.wall * CFG.wallW;

    if (here.danger > 0.5 && here.danger < best.danger && here.danger < 0.85) {
      best = { dir: base, u: hereU, danger: here.danger, reward: here.reward, wall: here.wall };
    }

    // Panic commitment: pick a side once, hold it until the hazard clears.
    const peak = Math.max(here.danger, best.danger);
    let locked = false;
    if (peak > CFG.panicDanger) {
      if (S.escDir === null) {
        // Commit to a side that points away from the nearest body, not to the
        // grazing best direction that got us into the panic.
        S.escDir = escapeDir() !== null ? escapeDir() : wrap(best.dir);
      } else {
        // re-anchor toward the current best at a bounded rate; the cosine
        // bonus above already keeps that best near the lock
        S.escDir = wrap(S.escDir + clamp(angDiff(best.dir, S.escDir), -0.5, 0.5) * 0.25);
      }
      S.escAt = t;
      locked = true;
      best = { dir: S.escDir, u: best.u, danger: best.danger, reward: best.reward, wall: best.wall };
    } else if (here.danger < 0.12 && best.danger < 0.25) {
      S.escDir = null;
    }

    S.uBest = best.u;

    const blind = t < S.mistakeUntil;
    const switchNow = !blind && (locked || here.danger > 0.45 || best.u > hereU + CFG.hysteresis);
    S.want = edgeSteer(t, switchNow ? best.dir : base);
    S.threat = Math.max(here.danger, best.danger);
    S.esc = !blind && !S.bait && (here.danger > 0.7 || best.danger > 0.7);
    S.gain = best.reward;

    let reason = "cruise";
    if (blind) reason = "hold";
    else if (locked || S.esc) reason = "escape";
    else if (!switchNow) reason = "hold";
    else if (S.bait) reason = "bait";
    else if (shield) reason = "shield";
    else if (S.prey) reason = "hunt";
    else if (S.cluster) reason = "cluster";
    else if (best.reward > 0.0001) reason = "food";
    else if (S.roam) reason = "roam";
    const chosenDir = switchNow ? best.dir : base;
    const margin = Number.isFinite(best.u) && Number.isFinite(hereU) ? best.u - hereU : null;
    recordTrace({
      reason: reason,
      deg: Math.round(angDiff(chosenDir, base) * 180 / Math.PI),
      scored: cands.length - rejected,
      rejected: rejected,
      margin: margin,
      danger: Math.max(here.danger, best.danger),
      reward: best.reward,
      wall: best.wall,
      switch: switchNow,
      locked: locked,
    });

    // Anti-stuck: when the head makes no net progress for stuckMs, hold one
    // escape heading until stuckUntil, stop boosting, and let the planner
    // breathe again after the hold. The user can turn it off in the panel.
    if (CFG.antiStuck && S.stuck && t < S.stuckUntil) {
      S.want = edgeSteer(t, S.stuckDir);
      S.escDir = S.stuckDir;
      S.escAt = t;
      S.esc = true;
      S.gain = 0;
      recordTrace({
        reason: "anti-stuck",
        deg: Math.round(angDiff(S.stuckDir, base) * 180 / Math.PI),
        scored: cands.length - rejected,
        rejected: rejected,
        margin: null,
        danger: S.threat,
        reward: 0,
        wall: best.wall,
        switch: true,
        locked: true,
      });
      return;
    }
  }

  // Anti-stuck detector: a live snake with a moving frame loop normally covers
  // >42 px in 1.2 s even at base speed. No net displacement means it is pinned
  // or circling against a body/wall; hold an escape heading briefly.
  function stuckTick(t, x, y) {
    if (!CFG.antiStuck || !S.alive) {
      S.trackAt = 0;
      return false;
    }
    if (t < S.wakeAt) {
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
      return false;
    }
    if (!S.trackAt || S.trackAt > t) {
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
      return false;
    }
    if (t < S.stuckUntil) return true;
    if (S.stuck) {
      S.stuck = false;
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
    }
    if (t - S.trackAt >= CFG.stuckMs) {
      if (hyp(x, y, S.trackX, S.trackY) < 42) {
        const esc = escapeDir();
        let dir = esc;
        if (dir === null) {
          const cx = S.arenaCx || 0;
          const cy = S.arenaCy || 0;
          const d = Math.hypot(x - cx, y - cy);
          dir = d > 40 ? wrap(Math.atan2(cy - y, cx - x)) : wrap((S.heading != null ? S.heading : S.cursor) + Math.PI * 0.5);
        }
        S.stuck = true;
        S.stuckUntil = t + CFG.stuckHoldMs;
        S.stuckDir = dir;
        S.stuckTries += 1;
        S.escDir = dir;
        S.escAt = t;
        S.trackAt = t;
        S.trackX = x;
        S.trackY = y;
        if (S.boosting) setBoost(false);
        return true;
      }
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
    }
    return false;
  }

  /* ---------------- boost ---------------- */

  function boostUsedMs() {
    const t = now();
    const from = t - CFG.boostWindowMs;
    let used = 0;
    S.boostLog = S.boostLog.filter((b) => (b.off || t) > from);
    for (let i = 0; i < S.boostLog.length; i++) {
      const b = S.boostLog[i];
      const s = Math.max(b.on, from);
      const e = Math.min(b.off || t, t);
      if (e > s) used += e - s;
    }
    return used;
  }

  // 6.33.0: boost budget from the logged bursts. Boost is a duty cycle, so the
  // session card shows how much of the current window is spent against the cap.
  function boostBudget(log, windowMs, duty, t) {
    const rawWin = Number(windowMs);
    const win = Math.max(1, Number.isFinite(rawWin) ? rawWin : 20000);
    const d = clamp(Number(duty) || 0, 0, 1);
    const cap = Math.round(d * win);
    const from = t - win;
    const arr = Array.isArray(log) ? log : [];
    let used = 0;
    for (let i = 0; i < arr.length; i += 1) {
      const b = arr[i] || {};
      const s = Math.max(Number(b.on) || 0, from);
      const e = Math.min(b.off == null ? t : Number(b.off) || 0, t);
      if (e > s) used += e - s;
    }
    used = Math.max(0, Math.min(win, Math.round(used)));
    return { windowMs: win, duty: d, capMs: cap, usedMs: used, leftMs: Math.max(0, cap - used), pct: used / win, full: used >= cap };
  }

  function boostBudgetLine(b) {
    const used = (b.usedMs / 1000).toFixed(1) + "s";
    const win = (b.windowMs / 1000).toFixed(0) + "s";
    const duty = Math.round(b.duty * 100) + "%";
    return "boost " + used + " / " + win + " \u00b7 " + duty + " cap " + (b.full ? "\u00b7 held" : "\u00b7 " + (b.leftMs / 1000).toFixed(1) + "s left");
  }

  // Nearest enemy head distance from a fresh sample, or null when the reading
  // is stale so a dead menu frame cannot hold a boost back.
  function nearHeadDist() {
    const near = S.heads && S.heads.length ? S.heads[0] : null;
    if (!near || !S.headsAt || now() - S.headsAt > 1500) return null;
    return near.d;
  }

  function updateBoost(t) {
    const self = window.slither;
    if (!self) return;
    S.boostHeld = false;
    if (CFG.antiStuck && S.stuck && t < S.stuckUntil) {
      if (S.boosting) setBoost(false);
      return;
    }
    if (CFG.lagGuard && S.lagging) {
      if (S.boosting) setBoost(false);
      return;
    }
    if (CFG.netGuard && S.netLag) {
      if (S.boosting) setBoost(false);
      return;
    }

    const H = CFG.human;
    const budgetOk = boostUsedMs() / CFG.boostWindowMs < CFG.boostDuty;
    const bigEnough = S.size > CFG.boostMinSize;
    const walled = Math.hypot(S.x - (S.arenaCx || 0), S.y - (S.arenaCy || 0)) > wallR() * (CFG.wallSoft + 0.03) || atEdge();
    // Boost guard: an enemy head inside the gap means tight water. A live
    // boost is dropped when the head closes inside 60% of the gap; an escape
    // boost is always allowed because it is the way out.
    const near = nearHeadDist();
    const gapClose = CFG.boostGuard && near != null && near < CFG.boostSafe;
    const activeGap = CFG.boostGuard && near != null && near < CFG.boostSafe * 0.6;

    if (S.boosting) {
      if (!CFG.boost || !budgetOk || walled || t >= S.burstEnd) {
        setBoost(false);
        return;
      }
      if (activeGap && !S.esc) {
        S.boostHeld = true;
        setBoost(false);
      }
      return;
    }
    if (!CFG.boost || !budgetOk || !bigEnough || walled) return;
    if (t < S.burstReady || t < S.mistakeUntil) return;

    const farm = CFG.farmBoost && S.cluster && S.cluster.strength >= 0.55 && S.threat < 0.25;
    const urgent =
      S.esc ||
      (CFG.encircle && S.prey && hyp(S.prey.x, S.prey.y, S.x, S.y) < 460) ||
      (CFG.hunt && S.size > 400 && S.threat < 0.25 && S.gain > 2.5) ||
      farm;
    if (!urgent) return;
    if (gapClose && !S.esc) {
      S.boostHeld = true;
      return;
    }

    S.burstEnd = t + rand(H.burstMin, H.burstMax);
    S.burstReady = S.burstEnd + rand(H.burstPauseMin, H.burstPauseMax);
    setBoost(true);
  }

  /* ---------------- output ---------------- */

  let steerCv = null;
  let steerRect = null;
  let steerRectAt = 0;

  function canvasRect() {
    if (!steerCv || !steerCv.isConnected) {
      steerCv = window.mc || document.querySelector("canvas");
      steerRect = null;
    }
    if (!steerCv) return null;
    const t = now();
    if (!steerRect || t - steerRectAt > 500 || !steerRect.width || !steerRect.height) {
      steerRect = steerCv.getBoundingClientRect();
      steerRectAt = t;
    }
    return steerRect;
  }

  function steer(ang) {
    if (typeof window.xm === "number" && typeof window.ym === "number") {
      window.xm = Math.round(Math.cos(ang) * 240);
      window.ym = Math.round(Math.sin(ang) * 240);
      return;
    }
    const r = canvasRect();
    if (!r) return;
    const R = Math.min(r.width, r.height) * 0.4;
    steerCv.dispatchEvent(
      new MouseEvent("mousemove", {
        clientX: r.left + r.width / 2 + Math.cos(ang) * R,
        clientY: r.top + r.height / 2 + Math.sin(ang) * R,
        bubbles: true,
        cancelable: true,
        view: window,
      })
    );
  }

  function setBoost(on) {
    if (on === S.boosting) return;

    if (typeof window.setAcceleration === "function") {
      window.setAcceleration(on ? 1 : 0);
    } else if (window.slither && typeof window.slither === "object") {
      try { window.slither.wmd = !!on; } catch (e) {}
    } else {
      const cv = window.mc || document.querySelector("canvas") || document;
      cv.dispatchEvent(
        new MouseEvent(on ? "mousedown" : "mouseup", {
          button: 0,
          buttons: on ? 1 : 0,
          bubbles: true,
          cancelable: true,
          view: window,
        })
      );
    }

    S.boosting = on;
    if (on) S.boostLog.push({ on: now(), off: 0 });
    else {
      const last = S.boostLog[S.boostLog.length - 1];
      if (last && !last.off) last.off = now();
    }
  }

  // View zoom: the game reads gsc (and desired_gsc) as its scale and moves it
  // toward its own target zoom for the current length. The slider is relative
  // to that target, so 1.00x is the game default at any length. 1.00 leaves
  // the game alone; any other value is written every frame so the game cannot
  // reset it. Back at 1.00 the scale snaps to the game target once.
  const ZOOM_MIN = 0.5;
  const ZOOM_MAX = 1.5;
  const ZOOM_STEP = 0.05;
  const ZOOM_GLIDE = 0.1;
  function zoomValue(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(clamp(n, ZOOM_MIN, ZOOM_MAX) * 100) / 100 : 1;
  }
  function applyZoom() {
    const z = zoomValue(CFG.zoom);
    if (z === 1 && !S.zoomApplied) {
      S.zoomShown = 1;
      S.zoomAt = now();
      return;
    }
    // The skin picker and builder set their own preview zoom (1.3). Leave it alone.
    if (window.choosing_skin === true) return;
    const base = gameZoom(window);
    let shown = z;
    if (CFG.smoothZoom !== false) {
      const t = now();
      if (S.zoomShown == null) S.zoomShown = z;
      const dt = Math.min(0.1, Math.max(0, (t - (Number(S.zoomAt) || t)) / 1000));
      S.zoomAt = t;
      const d = z - S.zoomShown;
      if (dt <= 0 || Math.abs(d) > ZOOM_GLIDE || Math.abs(d) < 0.004) S.zoomShown = z;
      else S.zoomShown = clamp(S.zoomShown + d * Math.min(1, dt * 14), ZOOM_MIN, ZOOM_MAX);
      shown = S.zoomShown;
    } else {
      S.zoomShown = z;
    }
    if (z === 1 && shown === 1) {
      window.gsc = base;
      window.desired_gsc = base;
      S.zoomApplied = false;
      return;
    }
    const v = Math.round(shown * base * 10000) / 10000;
    window.gsc = v;
    window.desired_gsc = v;
    S.zoomApplied = true;
  }

  // Low graphics: use the game's own quality flag. Off leaves the game alone
  // unless this script turned it on before.
  function applyLowGraphics(on, force) {
    const low = on === true;
    if (!low && force !== true) return false;
    try {
      const want = low ? "0" : "1";
      if (localStorage.getItem("qual") !== want) localStorage.setItem("qual", want);
      if (window.want_quality !== (low ? 0 : 1)) window.want_quality = low ? 0 : 1;
      if (window.high_quality !== !low) window.high_quality = !low;
      if (window.gla !== (low ? 0 : 1)) window.gla = low ? 0 : 1;
      if (window.qsm !== (low ? 1.7 : 1)) window.qsm = low ? 1.7 : 1;
      if (window.wdfg !== 0) window.wdfg = 0;
    } catch (e) {}
    S.lowApplied = low;
    return low;
  }
  // Game view filter: a CSS filter on the game canvas only. none leaves the
  // view alone; the rest help on very bright or very dark screens.
  function applyFilter() {
    const cv = window.mc || (document.querySelector ? document.querySelector("canvas") : null);
    if (!cv || !cv.style) return "";
    const css = filterCss(CFG.filter);
    if (cv.style.filter !== css) cv.style.filter = css;
    return css;
  }
  function setZoom(v, quiet) {
    const z = zoomValue(v);
    if (zoomValue(CFG.zoom) === z) return z;
    CFG.zoom = z;
    saveCfg();
    syncPanel();
    if (!quiet) flashSaved("zoom " + z.toFixed(2) + "x");
    return z;
  }
  function zoomStep(delta) {
    return setZoom(zoomValue(CFG.zoom) + Number(delta || 0));
  }
  function resetZoom() {
    return setZoom(1);
  }

  // Screenshot: save the game canvas as a PNG. Another script can taint the
  // canvas, so a failed capture returns false and the panel says so.
  function takeScreenshot() {
    try {
      const cv = window.mc || (document.querySelector ? document.querySelector("canvas") : null);
      if (!cv || typeof cv.toDataURL !== "function") return false;
      const url = cv.toDataURL("image/png");
      if (!url || String(url).indexOf("data:image") !== 0) return false;
      const a = document.createElement("a");
      a.href = url;
      a.download = "slither-" + Date.now() + ".png";
      a.click();
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- human model ---------------- */

  function reactDelay() {
    const a = CFG.human.reactMs[0];
    const b = CFG.human.reactMs[1];
    const u = Math.max(1e-9, Math.random());
    const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * Math.random());
    return clamp(a + (b - a) * (0.5 + g * 0.24) + S.fatigue * 90, a * 0.6, b * 1.8);
  }

  function driveCursor(dt) {
    const t = now();
    const H = CFG.human;

    if (S.cmdWant === null) S.cmdWant = S.want;

    // A stale queued decision is dropped when the plan comes back near the committed heading.
    if (S.pendingWant !== null && Math.abs(angDiff(S.want, S.cmdWant)) <= 0.45) S.pendingWant = null;

    if (t >= S.latencyUntil) {
      if (S.pendingWant !== null) {
        // reaction delay has elapsed: commit the decision the bot saw when it started reacting
        const delta = angDiff(S.pendingWant, S.cmdWant);
        S.cmdWant = wrap(S.pendingWant);
        S.aimBias = Math.sign(delta || 1) * rand(0.5, 1) * H.overshoot;
        S.pendingWant = null;
      } else {
        const d = angDiff(S.want, S.cmdWant);
        if (Math.abs(d) > 0.45) {
          // a real change of plan: notice it now, apply it after the human reaction delay
          S.pendingWant = wrap(S.want);
          S.latencyUntil = t + reactDelay();
        } else {
          // small corrections track immediately; the cursor filter below is the human lag
          S.cmdWant = wrap(S.want);
        }
      }
    }

    const maxStep = H.turnRate * dt * (1 - 0.25 * S.fatigue);
    S.target = wrap(S.cmdWant + S.aimBias);
    S.aimBias *= Math.pow(0.35, dt * 8);
    if (Math.abs(S.aimBias) < 0.002) S.aimBias = 0;

    const e = angDiff(S.target, S.cursor);
    S.cursor = wrap(S.cursor + clamp(e * H.settle, -maxStep, maxStep));
  }

  function dayKey() {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function readBudget() {
    try {
      const o = JSON.parse(localStorage.getItem(BUDGET_KEY) || "null");
      if (!o || o.d !== dayKey()) return { d: dayKey(), ms: 0, cap: 0 };
      const ms = Number(o.ms);
      const cap = Number(o.cap);
      return {
        d: dayKey(),
        ms: Number.isFinite(ms) ? Math.max(0, ms) : 0,
        cap: Number.isFinite(cap) ? Math.max(0, cap) : 0,
      };
    } catch (e) {
      return { d: dayKey(), ms: 0, cap: 0 };
    }
  }

  function flushBudget() {
    if (S.playedMs < 500) return;
    const b = readBudget();
    b.ms += S.playedMs;
    S.playedMs = 0;
    try {
      localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
    } catch (e) {}
  }

  // Daily budget control: the slider reads and writes today's cap in minutes.
  // Zero means auto: the human model picks a random cap from dailyMin to dailyMax.
  function dailyBudgetMin() {
    const b = readBudget();
    return b.cap > 0 ? Math.round(b.cap / 60000) : 0;
  }
  function setDailyBudget(min) {
    const b = readBudget();
    const m = Math.max(0, Math.round(Number(min) || 0));
    b.cap = m > 0 ? m * 60000 : 0;
    try {
      localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
    } catch (e) {}
    S.budgetLeft = b.cap > 0 ? Math.max(0, b.cap - b.ms - (Number(S.playedMs) || 0)) : 0;
    return b.cap;
  }

  // True while the human model is on a break. The break pauses auto join,
  // auto restart and auto reconnect, so the bot really rests between runs.
  function onBreak() {
    return CFG.breaks === true && Number(S.breakUntil) > Date.now();
  }

  function humanTick(t, dt) {
    const H = CFG.human;
    const wall = Date.now();

    if (!S.sessionStart) {
      S.sessionStart = wall;
      S.sessionEnd = wall + rand(H.sessionMin, H.sessionMax) * 60000;
    }

    S.fatigue = H.fatigue ? clamp((wall - S.sessionStart) / (1000 * 60 * 45), 0, 1) : 0;

    if (!CFG.breaks) {
      S.breakUntil = 0;
      if (wall >= S.sessionEnd) {
        S.sessionStart = wall;
        S.sessionEnd = wall + rand(H.sessionMin, H.sessionMax) * 60000;
      }
    } else if (S.breakUntil) {
      if (wall < S.breakUntil) {
        S.state = "BREAK";
        S.kind = "warn";
        return false;
      }
      S.breakUntil = 0;
      S.sessionStart = wall;
      S.sessionEnd = wall + rand(H.sessionMin, H.sessionMax) * 60000;
    } else if (wall >= S.sessionEnd) {
      S.breakUntil = wall + rand(H.breakMin, H.breakMax) * 1000;
      S.joinAt = 0;
      S.restartAt = 0;
      S.backoffMs = 0;
      S.reconnectAt = 0;
      S.state = "BREAK";
      S.kind = "warn";
      return false;
    }

    const b = readBudget();
    if (!b.cap) {
      b.cap = rand(H.dailyMin, H.dailyMax) * 60000;
      try {
        localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
      } catch (e) {}
    }
    S.budgetLeft = Math.max(0, b.cap - b.ms - S.playedMs);

    if (b.ms + S.playedMs >= b.cap) {
      S.halted = true;
      S.state = "DONE";
      S.kind = "off";
      return false;
    }

    if (S.size >= H.scoreCap && S.size > 0) {
      S.halted = true;
      S.state = "CAP";
      S.kind = "off";
      return false;
    }

    if (t < S.mistakeUntil && S.boosting) setBoost(false);
    if (Math.random() < (H.deathPerMin * dt) / 60) S.mistakeUntil = t + rand(600, 1500);

    return true;
  }

  /* ---------------- css ---------------- */

  // The RGB skin animates a registered number: hsl() reads it, the browser
  // interpolates it every frame. An engine without @property shows a solid hue.
  try {
    // window.CSS, not CSS: the stylesheet const below shadows that name here.
    if (window.CSS && typeof window.CSS.registerProperty === "function") {
      window.CSS.registerProperty({ name: "--sl-hue", syntax: "<number>", inherits: true, initialValue: "0" });
    }
  } catch (_) { /* already registered, or an engine without @property */ }

  const CSS = `
  .sob{--bg:#0c120f;--raise:#131b16;--head:#101712;--line:#213129;--line-2:#30463b;
    --ink:#e8f3ec;--ink-2:#b9d8c8;--mut:#93b6a4;--dim:#75937f;
    --acc:#3ddc8f;--acc-2:#9be9c2;--acc-bg:#123522;--acc-line:#245038;--acc-hover:#18452c;
    --stop-bg:#3a1a14;--stop-ink:#f0b4a4;--stop-line:#5a2a20;--stop-hover:#471f18;
    --hover:#18231d;--on:#3ddc8f;--warn:#e8b84a;--bad:#f06a4d;--shadow:0 12px 32px rgba(0,0,0,.45);
    position:fixed;z-index:2147483000;box-sizing:border-box;
    font:12px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:12px;
    box-shadow:var(--shadow);font-variant-numeric:tabular-nums;user-select:none;text-transform:lowercase}
  .sob-diag{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px;font:600 10px/1.4 inherit;letter-spacing:.02em}
  .sob-diag span{padding:3px 7px;border:1px solid var(--line);border-radius:999px;color:var(--mut);background:var(--raise);transition:transform 150ms ease,opacity 150ms ease}
  .sob-diag .ok{color:var(--acc-2);border-color:var(--acc-line)}
  .sob-diag .warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line))}
  .sob-diag .bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
  .sob[data-theme="light"]{--bg:#f7f8f4;--raise:#ffffff;--head:#eff2eb;--line:#d6dcd1;--line-2:#bfc9bd;
    --ink:#18231c;--ink-2:#2f4438;--mut:#4c6355;--dim:#5d7165;
    --acc:#0b7a4c;--acc-2:#0a5c3a;--acc-bg:#e2f2e8;--acc-line:#a6d8be;--acc-hover:#d3ecdc;
    --stop-bg:#fbe9e4;--stop-ink:#9a2f1c;--stop-line:#e3b3a8;--stop-hover:#f6dcd5;
    --hover:#e8ece4;--on:#0b7a4c;--warn:#8a5f0c;--bad:#c2412a;--shadow:0 12px 32px rgba(20,30,24,.14)}
  .sob[data-theme="ember"]{--bg:#17110e;--raise:#1f1612;--head:#1b1410;--line:#38271f;--line-2:#4d382d;
    --ink:#f2e6dd;--ink-2:#e0bfa9;--mut:#b28f7a;--dim:#9a7d6c;
    --acc:#ff8a4c;--acc-2:#ffb78a;--acc-bg:#3a2015;--acc-line:#5c3320;--acc-hover:#47261a;
    --hover:#241812;--on:#ff8a4c;--warn:#e2b13c;--bad:#e2573c}
  .sob[data-theme="moss"]{--bg:#10130d;--raise:#161b12;--head:#131810;--line:#283021;--line-2:#3a4630;
    --ink:#e8efdc;--ink-2:#c4d3aa;--mut:#93a87c;--dim:#82966f;
    --acc:#a8d95b;--acc-2:#cbe894;--acc-bg:#253218;--acc-line:#3c5126;--acc-hover:#2e3f1d;
    --hover:#1a2014;--on:#a8d95b;--warn:#e2b13c;--bad:#e2573c}
  .sob[data-theme="tide"]{--bg:#0c1317;--raise:#111b21;--head:#0e171d;--line:#1f313a;--line-2:#2e4753;
    --ink:#dfeef2;--ink-2:#a9ced8;--mut:#7ea5b0;--dim:#6f919d;
    --acc:#49c6e5;--acc-2:#8fe2f5;--acc-bg:#103442;--acc-line:#1d4c5f;--acc-hover:#164453;
    --hover:#132128;--on:#49c6e5;--warn:#e2b13c;--bad:#e2573c}
  @keyframes sl-rgb-hue{to{--sl-hue:360}}
  .sob[data-theme="rgb"]{--sl-hue:0;--bg:#0c0e12;--raise:#12151b;--head:#10131a;
    --line:hsl(var(--sl-hue) 45% 32%);--line-2:hsl(var(--sl-hue) 55% 44%);
    --ink:#e9eef5;--ink-2:hsl(calc(var(--sl-hue) + 30) 75% 84%);--mut:hsl(var(--sl-hue) 35% 72%);--dim:hsl(var(--sl-hue) 28% 60%);
    --acc:hsl(var(--sl-hue) 88% 62%);--acc-2:hsl(calc(var(--sl-hue) + 35) 90% 74%);--acc-bg:hsl(var(--sl-hue) 60% 16%);--acc-line:hsl(var(--sl-hue) 55% 36%);--acc-hover:hsl(var(--sl-hue) 60% 22%);
    --stop-bg:#3a1a14;--stop-ink:#f0b4a4;--stop-line:#5a2a20;--stop-hover:#471f18;
    --hover:hsl(var(--sl-hue) 40% 14%);--on:hsl(var(--sl-hue) 88% 62%);--warn:#e2b13c;--bad:#e2573c;--shadow:0 12px 32px rgba(0,0,0,.45);
    animation:sob-in 180ms ease-out,sl-rgb-hue 9s linear infinite}
  .sob *{box-sizing:border-box}
  @keyframes sob-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
  .sob-panel,.sob-hud,.sob-stats{animation:sob-in 180ms ease-out}
  .sob-dot{width:7px;height:7px;border-radius:50%;background:var(--on);flex:0 0 auto}
  .sob-dot.off{background:var(--dim)}
  .sob-dot.warn{background:var(--warn)}
  .sob-dot.bad{background:var(--bad)}

  .sob-hud{left:14px;bottom:14px;width:222px;padding:10px 12px 11px;pointer-events:none;background:var(--raise)}
  .sob-hrow{display:flex;align-items:center;gap:7px;margin-bottom:6px}
  .sob-state{font-size:10px;letter-spacing:.06em;color:var(--acc-2);font-weight:600}
  .sob-fps{margin-left:auto;font-size:10px;color:var(--dim)}
  .sob-big{font-size:22px;font-weight:600;color:var(--ink);line-height:1.1;display:flex;align-items:baseline;gap:6px}
  .sob-big em{font-style:normal;font-size:10px;font-weight:400;color:var(--dim);letter-spacing:.04em}
  .sob-delta{font-size:10px;color:var(--acc);margin-left:auto}
  .sob-delta.neg{color:var(--bad)}
  .sob-spark{display:block;width:100%;height:30px;margin:6px 0 7px}
  .sob-radar{display:block;width:100%;height:104px;margin:2px 0 7px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
  .sob-minimap{display:block;width:140px;height:140px;margin:0 auto 7px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}
  .sob-hline{display:flex;align-items:center;gap:8px;font-size:10px;color:var(--dim);margin-top:3px}
  .sob-hline b{font-weight:400;color:var(--ink-2);min-width:34px}
  .sob-alert{display:none;align-items:center;gap:6px;margin:2px 0 4px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;font-size:10.5px;font-weight:600;color:var(--mut);background:var(--bg);transition:transform 140ms ease,opacity 140ms ease}
  .sob-alert.on{display:flex;animation:sob-in 150ms ease-out}
  .sob-alert.warn{color:var(--warn);border-color:var(--warn)}
  .sob-alert.bad{color:var(--bad);border-color:var(--bad)}
  .sob-gauge{margin-left:auto;letter-spacing:.1em;color:var(--acc);font-size:11px}

  .sob-stats{left:14px;top:14px;display:flex;align-items:center;gap:12px;padding:6px 10px;
    background:var(--raise);border-radius:10px;font-size:10px}
  .sob-stat{display:flex;align-items:baseline;gap:4px;padding:1px 5px;border-radius:6px;
    transition:transform 160ms ease,opacity 160ms ease}
  .sob-stat:hover{background:var(--hover);transform:translateY(-1px)}
  .sob-stat:active{transform:translateY(0) scale(.98)}
  .sob-stat i{font-style:normal;color:var(--dim)}
  .sob-stat b{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-stat.len b,.sob-stat.peak b{color:var(--acc)}
  .sob-stats-x{cursor:pointer;color:var(--dim);padding:0 4px;font:inherit;font-size:13px;line-height:1;
    background:none;border:0;border-radius:4px}
  .sob-stats-x:hover{color:var(--ink)}
  .sob-stats-x:focus-visible{outline:1px solid var(--acc);outline-offset:1px}

  .sob-panel{right:14px;top:14px;width:252px;overflow:hidden}
  .sob-head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--head);
    border-bottom:1px solid var(--line);cursor:move}
  .sob-title{font-size:10px;font-weight:700;letter-spacing:.06em;color:var(--acc-2)}
  .sob-theme{margin-left:auto;padding:2px 7px;font:inherit;font-size:9px;letter-spacing:.04em;cursor:pointer;
    color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px}
  .sob-mode{padding:2px 7px;font:inherit;font-size:9px;letter-spacing:.04em;cursor:pointer;
    color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px}
  .sob-mode:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-mode:active{transform:translateY(0) scale(.98)}
  .sob-mode:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-panel[data-mode="simple"] [data-adv]{display:none}
  .sob-panel[data-mode="advanced"] .sob-body{animation:sob-mode-in 180ms ease-out}
  @keyframes sob-mode-in{from{opacity:.6;transform:translateY(4px)}to{opacity:1;transform:none}}
  .sob-x{cursor:pointer;color:var(--mut);font-size:14px;line-height:1;padding:0 2px}
  .sob-x:hover{color:var(--ink)}
  .sob-body{padding:11px 12px 12px;max-height:calc(100vh - 90px);overflow:auto}
  .sob-chip{right:14px;bottom:14px;width:34px;height:34px;display:none;align-items:center;
    justify-content:center;cursor:pointer;font-weight:700;font-size:12px;letter-spacing:.05em;
    color:var(--acc-2);background:var(--head)}
  .sob-chip:hover{background:var(--hover);transform:translateY(-1px)}
  .sob-recap{left:50%;margin-left:-136px;bottom:16px;width:272px;padding:10px 12px;background:var(--raise);display:none}
  .sob-recap.on{display:block;animation:sob-in 160ms ease-out}
  .sob-recap-head{display:flex;align-items:center;gap:7px;margin-bottom:6px;font-size:11px;font-weight:700;letter-spacing:.04em;color:var(--bad)}
  .sob-recap-best{margin-left:auto;padding:1px 7px;border:1px solid var(--acc-line);border-radius:999px;background:var(--acc-bg);color:var(--acc-2);font-size:9px;font-weight:600}
  .sob-recap-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
  .sob-recap-grid span{display:flex;flex-direction:column;gap:1px;padding:5px 6px;border:1px solid var(--line);border-radius:7px;background:var(--bg)}
  .sob-recap-grid i{font-style:normal;font-size:8.5px;letter-spacing:.04em;color:var(--dim)}
  .sob-recap-grid b{font-weight:600;font-size:11.5px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-recap-hint{margin-top:6px;font-size:9px;color:var(--dim)}

  .sob-btn{width:100%;padding:8px 10px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;
    background:var(--acc-bg);color:var(--acc-2);border:1px solid var(--acc-line);border-radius:8px;letter-spacing:.02em}
  .sob-btn:hover{background:var(--acc-hover);border-color:var(--acc-line);transform:translateY(-1px)}
  .sob-btn:active{transform:translateY(0) scale(.98)}
  .sob-btn.stop{background:var(--stop-bg);color:var(--stop-ink);border-color:var(--stop-line)}
  .sob-btn.stop:hover{background:var(--stop-hover)}
  .sob-btn.ghost{background:transparent;color:var(--mut);border-color:var(--line);font-weight:400}
  .sob-btn.ghost:hover{background:var(--hover);color:var(--ink);border-color:var(--line-2)}
  .sob-btn.armed{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line);font-weight:600}
  .sob-btn.armed:hover{background:var(--acc-hover)}

  .sob-seg{display:flex;gap:6px;margin:10px 0 2px}
  .sob-seg button{flex:1;padding:6px 0;font:inherit;font-size:10px;letter-spacing:.04em;cursor:pointer;
    background:var(--raise);color:var(--mut);border:1px solid var(--line);border-radius:7px}
  .sob-seg button:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-seg button:active{transform:translateY(0) scale(.98)}
  .sob-seg button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line)}
  .sob-btn,.sob-seg button,.sob-theme,.sob-mode,.sob-chip,.sob-stats-x{transition:transform 140ms ease,opacity 140ms ease}

  .sob-sec{margin:14px 0 6px;font-size:9px;letter-spacing:.05em;color:var(--dim);font-weight:600}
  .sob-row{display:flex;align-items:center;gap:8px;margin:5px 0;cursor:pointer}
  .sob-lab{font-size:12px;color:var(--ink-2)}
  .sob-check{width:14px;height:14px;accent-color:var(--acc);cursor:pointer;flex:0 0 auto;margin:0}
  .sob-slider{margin:8px 0 2px}
  .sob-slider .top{display:flex;align-items:baseline;margin-bottom:4px}
  .sob-slider .name{font-size:11px;color:var(--mut)}
  .sob-slider .val{margin-left:auto;font-size:11px;color:var(--ink)}
  .sob input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:18px;background:transparent;cursor:pointer}
  .sob input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:var(--line)}
  .sob input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4.5px;
    border-radius:50%;background:var(--acc);border:none;box-shadow:0 0 0 3px var(--acc-bg)}
  .sob input[type=range]::-moz-range-track{height:3px;border-radius:2px;background:var(--line)}
  .sob input[type=range]::-moz-range-thumb{width:12px;height:12px;border:none;border-radius:50%;background:var(--acc)}
  .sob-foot{margin-top:12px;padding-top:9px;border-top:1px solid var(--line);font-size:10px;color:var(--dim);line-height:1.8;
    position:sticky;bottom:-12px;background:var(--bg);z-index:1}
  .sob-foot b{color:var(--mut);font-weight:600;font-family:ui-monospace,Consolas,monospace}
  .sob-foot a{display:inline-block;padding:2px 9px;margin-left:2px;border:1px solid var(--line);border-radius:999px;background:var(--raise);color:var(--mut);text-decoration:none;font-weight:600;transition:transform 160ms ease,opacity 160ms ease,color 160ms ease}
  .sob-foot a:hover{color:var(--acc-2);border-color:var(--acc-line);transform:translateY(-1px);text-decoration:none}
  .sob-foot a.new{display:inline-block;padding:1px 8px;border:1px solid var(--acc-line);border-radius:999px;background:var(--acc-bg);color:var(--acc-2);font-weight:700;transition:transform 160ms ease,opacity 160ms ease}
  .sob-foot a.new:hover{text-decoration:none;transform:translateY(-1px)}
  .sob-note{margin-top:4px;font-size:10px;line-height:1.45;color:var(--mut);display:none}
  .sob-upd-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);text-decoration:none;color:var(--tx)}
  .sob-upd-dot{width:6px;height:6px;border-radius:50%;background:var(--mut);display:inline-block}
  .sob-upd-pill.new{border-color:var(--acc);color:var(--acc);font-weight:700}
  .sob-upd-pill.new .sob-upd-dot{background:var(--acc)}
  .sob-upd-pill.ok .sob-upd-dot{background:#3fb27f}
  .sob-upd-pill.err .sob-upd-dot{background:#d9534f}
  .sob-upd-get{margin-left:6px;color:var(--acc);font-weight:700;text-decoration:underline}
  .sob-upd-get[hidden]{display:none}
  .sob-note.on{display:block}
  .sob-saved{font-size:10px;color:var(--dim);margin-top:8px;min-height:12px}
  .sob-agent{display:flex;align-items:center;gap:7px;margin:10px 0 0;padding:6px 9px;border:1px solid var(--line);border-left:3px solid var(--acc);border-radius:8px;background:var(--raise);font:600 10px/1.45 ui-monospace,Consolas,monospace;color:var(--mut);letter-spacing:.01em;font-variant-numeric:tabular-nums;animation:sob-in 160ms ease-out}
  .sob-agent-dot{width:6px;height:6px;border-radius:50%;background:var(--acc);flex:0 0 auto}
  .sob-agent[data-blocked]:not([data-blocked="0"]){border-left-color:var(--warn)}
  .sob-agent[data-blocked]:not([data-blocked="0"]) .sob-agent-dot{background:var(--warn)}
  .sob-agent-text{overflow-wrap:anywhere}
  @media (max-width:560px){
    .sob-stats{left:10px;right:10px;justify-content:space-between}
    .sob-panel{top:56px;right:10px;left:10px;width:auto}
    .sob-body{max-height:calc(100vh - 290px)}
    .sob-hud{left:10px;bottom:10px;width:calc(100vw - 20px)}
    .sob-health{grid-template-columns:repeat(2,1fr)}
    .sob-trace{grid-template-columns:repeat(2,1fr)}
  }
  /* Layout pass: the panel was cramped at 252 px with 9-12 px text. Wider
     sheet, one clear step between sections, taller controls and a 160 ms
     hover/press on transform and opacity only. */
  .sob-panel{width:300px}
  .sob-head{padding:12px 14px;gap:9px}
  .sob-title{font-size:12px;letter-spacing:.02em}
  .sob-body{padding:14px 16px 16px;max-height:calc(100vh - 96px)}
  .sob-btn{padding:10px 12px;font-size:12.5px;border-radius:9px}
  .sob-seg button{padding:7px 10px;font-size:11.5px}
  .sob-sec{margin:18px 0 8px;font-size:10px;letter-spacing:.08em;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .sob-mini{cursor:pointer;font:inherit;font-size:9px;color:var(--dim);background:transparent;border:1px solid var(--line);border-radius:6px;padding:1px 7px;letter-spacing:.04em}
  .sob-mini:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-mini:active{transform:translateY(0) scale(.98)}
  .sob-mini:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-mini.on{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-pick{display:none;flex-wrap:wrap;gap:6px;margin:2px 0 10px;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-pick button{cursor:pointer;font:inherit;font-size:10px;letter-spacing:.03em;padding:4px 9px;border-radius:6px;border:1px solid var(--line);background:transparent;color:var(--mut)}
  .sob-pick button:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-pick button:active{transform:translateY(0) scale(.98)}
  .sob-pick button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line);font-weight:600}
  .sob-pick-accent{flex:1 1 100%;display:flex;align-items:center;gap:6px;margin-top:2px}
  .sob-pick-accent .sob-pick-label{font-size:10px;color:var(--mut);flex:0 0 auto}
  .sob-pick-accent input[type=color]{width:30px;height:22px;padding:0;border:1px solid var(--line);border-radius:6px;background:transparent;cursor:pointer}
  .sob-pick-accent button{flex:0 0 auto;padding:3px 8px;font-size:10px}
  .sob-runs,.sob-life{display:flex;gap:6px;margin:2px 0 4px}
  .sob-runs span,.sob-life span{flex:1;display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-runs i,.sob-life i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-runs b,.sob-life b{font-weight:600;font-size:12.5px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-rate{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-rate b{color:var(--acc-2);font-weight:600}
  .sob-rate.fast b{color:var(--acc)}
  .sob-survive{margin:0 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-survive b{color:var(--acc-2);font-weight:600}
  .sob-kpm{margin:0 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-kpm b{color:var(--acc-2);font-weight:600}
.sob-loop.ok b{color:var(--on,var(--acc-2))}
.sob-loop.warn b{color:var(--warn,#e0a54a)}
.sob-loop.bad b{color:var(--bad,#e06a5a)}
.sob-fpsrow.ok b{color:var(--on,var(--acc-2))}
.sob-fpsrow.warn b{color:var(--warn,#e0a54a)}
.sob-fpsrow.bad b{color:var(--bad,#e06a5a)}
  .sob-tilt.bad b{color:var(--bad,#e06a5a)}
  .sob-pace.up b{color:var(--on,var(--acc-2))}
  .sob-pace.down b{color:var(--bad,#e06a5a)}
  .sob-boost.full b{color:var(--bad)}
  .sob-sesscard{margin:8px 0 2px;padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--raise);font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums;animation:sob-in 160ms ease-out}
  .sob-sesscard b{color:var(--acc-2);font-weight:600}
  .sob-sesscopy{margin-left:8px;vertical-align:baseline}
  .sob-sesscard{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 0}
  .sob-hist{margin:2px 0 4px;border:1px solid var(--line);border-radius:8px;background:var(--raise);overflow:hidden}
  .sob-hist .row{display:flex;align-items:baseline;gap:8px;padding:5px 8px;border-top:1px solid var(--line);font-size:11px;color:var(--mut)}
  .sob-hist .row:first-child{border-top:0}
  .sob-hist .row b{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;min-width:42px}
  .sob-hist .row em{font-style:normal;margin-left:auto;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-hist .row.wall b{color:var(--bad)}
  .sob-hist .empty{padding:6px 8px;font-size:10px;color:var(--dim)}
  .sob-causes{margin:2px 0 4px;font-size:10px;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-goals{display:flex;flex-direction:column;gap:5px;margin:2px 0 7px}
  .sob-daykills{margin:0 0 6px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-goal{display:grid;grid-template-columns:44px 1fr 62px;align-items:center;gap:7px;font-size:10px;color:var(--mut)}
  .sob-goal i{font-style:normal;color:var(--dim);letter-spacing:.04em}
  .sob-goal b{font-weight:600;font-size:10.5px;color:var(--ink);text-align:right;font-variant-numeric:tabular-nums}
  .sob-goal.done b{color:var(--acc-2)}
  .sob-track{display:block;height:6px;border:1px solid var(--line);border-radius:999px;background:var(--bg);overflow:hidden}
  .sob-track em{display:block;height:100%;width:0;background:var(--acc);border-radius:999px;transition:width 180ms ease,opacity 180ms ease}
  .sob-goal.done .sob-track em{background:var(--acc-2)}
  .sob-sgoal{display:flex;flex-direction:column;gap:6px;margin:2px 0 6px}
  .sob-sgoal-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .sob-sgoal-modes{display:flex;gap:4px}
  .sob-sgoal-mode{cursor:pointer;font:inherit;font-size:10px;color:var(--dim);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:3px 8px;transition:transform 160ms ease,opacity 160ms ease}
  .sob-sgoal-mode:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-sgoal-mode:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-sgoal-mode.on{color:var(--ink);border-color:var(--acc);background:var(--acc-bg)}
  .sob-sgoal-edit{display:flex;align-items:center;gap:4px;font-size:10px;color:var(--dim)}
  .sob-sgoal-input{width:62px;box-sizing:border-box;font:inherit;font-size:10.5px;color:var(--ink);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:3px 6px;font-variant-numeric:tabular-nums}
  .sob-sgoal-input:focus{outline:1px solid var(--acc);outline-offset:1px}
  .sob-sgoal-row{display:flex;align-items:center;gap:7px}
  .sob-sgoal-row .sob-track{flex:1}
  .sob-sgoal.done .sob-track em{background:var(--acc-2)}
  .sob-sgoal.done .sob-sgoal-val{color:var(--acc-2)}
  .sob-sgoal-val{font-weight:600;font-size:10.5px;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
  .sob-sgoal-note{font-size:9px;color:var(--dim)}
  .sob-sgoal-eta{font-size:9.5px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-sgoal-hist{font-size:9.5px;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-runbars{display:flex;align-items:flex-end;gap:4px;height:34px;margin:2px 0 3px;padding:6px 8px 0;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-rbar{flex:1;height:100%;display:flex;align-items:flex-end;min-width:4px;max-width:22px}
  .sob-rbar em{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:2px 2px 0 0;opacity:.72;transition:height 180ms ease,opacity 180ms ease,transform 180ms ease}
  .sob-rbar.wall em{background:var(--bad)}
  .sob-rbar.menu em{background:var(--dim)}
  .sob-rbar.best em{opacity:1;box-shadow:inset 0 0 0 1px var(--acc-2)}
  .sob-rbar:hover em{transform:translateY(-2px);opacity:1}
  .sob-runline{font-size:9px;color:var(--dim);font-variant-numeric:tabular-nums;margin:0 0 4px}
  .sob-rbar-empty{font-size:10px;color:var(--dim);line-height:20px}
  .sob-goal-alert{left:50%;margin-left:-146px;top:16px;width:292px;padding:10px 12px;background:var(--raise);border-color:var(--acc-line);display:none;cursor:pointer}
  .sob-goal-alert.on{display:block;animation:sob-in 160ms ease-out}
  .sob-goal-alert b{display:block;font-size:11px;letter-spacing:.04em;color:var(--acc-2);margin-bottom:3px}
  .sob-goal-alert span{display:block;font-size:11px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-goal-alert i{display:block;margin-top:5px;font-style:normal;font-size:9px;color:var(--dim)}
  .sob-bars{display:flex;align-items:flex-end;gap:5px;height:40px;margin:4px 0 4px}
  .sob-bday{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px;font-size:8.5px;color:var(--dim)}
  .sob-bday em{display:block;width:100%;height:0;min-height:2px;background:var(--acc-bg);border-top:2px solid var(--acc);border-radius:2px 2px 0 0;transition:height 180ms ease,opacity 180ms ease}
  .sob-bday.on em{background:var(--acc);border-top-color:var(--acc-2)}
  .sob-bday u{text-decoration:none;letter-spacing:.02em}
  .sob-bday.on u{color:var(--ink-2)}
  .sob-health{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-health span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-health i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-health b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-insight{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:2px 0 4px}
  .sob-insight span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-insight i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-insight b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-insight b.up{color:var(--acc-2)}
  .sob-insight b.down{color:var(--warn)}
  .sob-focus{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-week{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-week span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-week i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-week b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-week-line{color:var(--mut)}
  .sob-week-delta{display:inline-flex;align-items:center;gap:6px;margin:2px 0 4px;padding:3px 8px;border:1px solid var(--line);border-radius:999px;background:var(--raise);font-size:10px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums;transition:transform 180ms ease,opacity 180ms ease,border-color 180ms ease}
  .sob-week-delta.up{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-week-delta.down{color:var(--warn)}
  .sob-week-delta.flat{color:var(--mut)}
  .sob-week-delta .sob-delta-arrow{display:inline-block;transition:transform 180ms ease}
  .sob-week-delta.up .sob-delta-arrow{transform:translateY(-1px)}
  .sob-week-delta.down .sob-delta-arrow{transform:translateY(1px)}
  .sob-week-delta.pop{animation:sob-delta-in 180ms ease-out}
  .sob-records{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-records span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-records i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-records b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-records-line{color:var(--mut)}
  .sob-recbars .sob-rb{flex:1;height:100%;display:flex;align-items:flex-end;min-width:4px;max-width:22px}
  .sob-recbars .sob-rb-fill{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:2px 2px 0 0;opacity:.55;transition:height 180ms ease,opacity 180ms ease,transform 180ms ease}
  .sob-recbars .sob-rb.rec .sob-rb-fill{opacity:1;box-shadow:inset 0 0 0 1px var(--acc-2)}
.sob-lastbars{display:flex;align-items:flex-end;gap:3px;height:34px;margin:4px 0 2px}
.sob-lastbars .sob-lbar{flex:1;display:flex;align-items:flex-end;height:100%;min-width:6px;max-width:26px;border-radius:3px 3px 0 0;background:var(--line);overflow:hidden}
.sob-lastbars .sob-lbar i{display:block;width:100%;min-height:2px;border-radius:3px 3px 0 0;transition:height 180ms ease}
.sob-lastbars .sob-lbar.win i{background:var(--acc)}
.sob-lastbars .sob-lbar.loss i{background:var(--bad)}
.sob-lastbars .sob-lbar.rec{box-shadow:inset 0 0 0 1px var(--acc-2)}
.sob-lastbars .sob-lbar-label{font-size:9px;letter-spacing:.05em;color:var(--dim);margin-left:6px}
.sob-lastbars .sob-lbar-label b{color:var(--acc-2);font-weight:600;font-variant-numeric:tabular-nums}
  .sob-recbars .sob-rb:hover .sob-rb-fill{transform:translateY(-2px);opacity:1}
  @keyframes sob-delta-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .sob-focus.wall{color:var(--bad)}
  .sob-focus.enemy{color:var(--warn)}
  .sob-focus.menu{color:var(--acc-2)}
  .sob-filters{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:2px 0 5px}
  .sob-filter{cursor:pointer;font:inherit;font-size:10px;color:var(--dim);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:4px 0;transition:transform 160ms ease,opacity 160ms ease}
  .sob-filter:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-filter:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-filter.on{color:var(--ink);border-color:var(--acc);background:var(--acc-bg)}
  .sob-trace{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-trace span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-trace i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-trace b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-trace-why{margin:2px 0 4px;font-size:10px;color:var(--mut);line-height:1.4;font-variant-numeric:tabular-nums}
  .sob-trace-mix{margin:2px 0 4px;font-size:9.5px;color:var(--dim);font-variant-numeric:tabular-nums;line-height:1.4}
  .sob-hstatus{margin:2px 0 4px;font-size:10px;color:var(--mut)}
  .sob-hstatus.good{color:var(--acc-2)}
  .sob-hstatus.fair{color:var(--warn)}
  .sob-hstatus.poor{color:var(--bad)}
  .sob-io{width:100%;box-sizing:border-box;margin:2px 0 4px;padding:6px 8px;resize:vertical;min-height:44px;
    font:9.5px/1.5 ui-monospace,Consolas,monospace;color:var(--mut);background:var(--raise);border:1px solid var(--line);border-radius:8px}
  .sob-io:focus{outline:1px solid var(--acc);outline-offset:1px;color:var(--ink)}
  .sob-cfg-row{display:flex;flex:1 1 100%;gap:6px;justify-content:flex-end;margin-top:4px}
  .sob-pick button,.sob-hist,.sob-life span{transition:transform 160ms ease,opacity 160ms ease}
  .sob-pick button{transition:transform 140ms ease,opacity 140ms ease}
  .sob-check{padding:5px 0;font-size:12px;gap:9px}
  .sob-check input{width:15px;height:15px}
  .sob-slider{margin:12px 0 4px}
  .sob-slider .name{font-size:11.5px}
  .sob-slider .val{font-size:11.5px}
  .sob-slider input{height:18px}
  .sob-row{margin:7px 0}
  .sob-hud{width:240px;padding:12px 14px 13px}
  .sob-big{font-size:30px}
  .sob-stats{padding:8px 12px;gap:14px;font-size:11px}
  .sob-stat{padding:2px 6px}
  .sob-foot{margin-top:14px;line-height:1.7;font-size:10.5px}
  .sob-btn,.sob-seg button,.sob-theme,.sob-mode,.sob-chip,.sob-stats-x,.sob-stat,.sob-mini{transition:transform 160ms ease,opacity 160ms ease}
  /* Narrow screens: keep the sheet inside the viewport after the wider
     layout pass above (the earlier 560px query was overridden by it). */
  @media (max-width:560px){
    .sob-panel{top:56px;left:10px;right:10px;width:auto}
    .sob-body{max-height:calc(100vh - 290px)}
    .sob-health,.sob-trace{grid-template-columns:repeat(2,1fr)}
  }
  /* 6.44 panel pass: state tag, four tabs in advanced mode, bigger text,
     stronger contrast and a compact HUD. Flat surfaces, one accent per skin,
     motion on transform and opacity only. */
  .sob{font:12.5px/1.45 "Bahnschrift","DIN Alternate","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;
    border-radius:14px;letter-spacing:.005em}
  .sob-body{scrollbar-width:thin;scrollbar-color:var(--line-2) transparent}
  .sob-body::-webkit-scrollbar{width:8px}
  .sob-body::-webkit-scrollbar-thumb{background:var(--line-2);border-radius:8px;border:2px solid var(--bg)}
  .sob-body::-webkit-scrollbar-track{background:transparent}
  .sob button,.sob a,.sob input,.sob textarea{font-family:inherit}
  .sob button:focus-visible,.sob a:focus-visible,.sob input:focus-visible,.sob textarea:focus-visible{outline:2px solid var(--acc);outline-offset:2px}

  .sob-head{padding:11px 14px;gap:8px;min-height:46px}
  .sob-head .sob-dot{order:0;width:8px;height:8px}
  .sob-dot{position:relative}
  .sob-dot.on::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:1px solid var(--on);opacity:0;animation:sob-ping 2.4s ease-out infinite}
  @keyframes sob-ping{0%{transform:scale(.6);opacity:.7}70%{transform:scale(1.7);opacity:0}100%{transform:scale(1.7);opacity:0}}
  .sob-title{order:1;font-size:12.5px;font-weight:700;letter-spacing:.01em;color:var(--acc-2)}
  .sob-state-tag{order:2;padding:1px 7px;border:1px solid var(--line);border-radius:999px;font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--mut);background:var(--raise)}
  .sob-state-tag.ok{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-state-tag.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line))}
  .sob-state-tag.bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
  .sob-theme{order:3;margin-left:auto;font-size:10.5px;padding:3px 9px;border-radius:7px;color:var(--mut);background:var(--raise)}
  .sob-mode{order:4;font-size:10.5px;padding:3px 9px;border-radius:7px;color:var(--mut);background:var(--raise)}
  .sob-theme:hover,.sob-mode:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover)}
  .sob-x{order:5;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--mut);font:inherit;font-size:16px;line-height:1;cursor:pointer}
  .sob-x:hover{color:var(--ink);background:var(--hover)}

  .sob-body{padding:14px 16px 16px;max-height:calc(100vh - 76px)}
  .sob-btn{padding:10px 14px;font-size:13px;font-weight:700;border-radius:10px;letter-spacing:.01em}
  .sob-btn:not(.stop):not(.ghost):not(.armed){background:var(--acc);color:#06140d;border-color:var(--acc)}
  .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc-2);border-color:var(--acc-2)}
  .sob[data-theme="light"] .sob-btn:not(.stop):not(.ghost):not(.armed){color:#fff}
  .sob[data-theme="light"] .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc-2);border-color:var(--acc-2);color:#fff}
  .sob-btn.stop{background:var(--stop-bg);color:var(--stop-ink);border-color:var(--stop-line)}
  .sob-btn.stop:hover{background:var(--stop-hover);border-color:var(--bad)}
  .sob-btn.ghost,.sob-btn.armed{padding:7px 12px;font-size:11.5px;border-radius:9px}
  .sob-btn.ghost{font-weight:600;color:var(--mut)}
  .sob-btn.armed{font-weight:700}
  .sob-seg{gap:4px;margin:10px 0 2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--raise)}
  .sob-seg button{padding:6px 8px;font-size:11.5px;font-weight:600;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--mut)}
  .sob-seg button:hover{color:var(--ink);background:var(--hover);border-color:transparent;transform:none}
  .sob-seg button:active{transform:scale(.98)}
  .sob-seg button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line)}

  .sob-diag{gap:5px;margin:10px 0 2px;font-size:10.5px;font-weight:600;letter-spacing:.01em}
  .sob-diag span{display:inline-flex;align-items:center;gap:5px;padding:3px 8px 3px 7px;border-radius:999px;background:var(--raise);color:var(--mut);border:1px solid var(--line)}
  .sob-diag span::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dim);flex:0 0 auto}
  .sob-diag .ok{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-diag .ok::before{background:var(--acc)}
  .sob-diag .warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line));background:color-mix(in srgb,var(--warn) 10%,var(--bg))}
  .sob-diag .warn::before{background:var(--warn)}
  .sob-diag .bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line));background:color-mix(in srgb,var(--bad) 12%,var(--bg))}
  .sob-diag .bad::before{background:var(--bad)}

  .sob-tabs{display:flex;gap:4px;margin:12px -16px 0;padding:8px 16px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--head);position:sticky;top:0;z-index:3}
  .sob-tab{flex:1;padding:6px 4px;font:inherit;font-size:11px;font-weight:600;letter-spacing:.02em;color:var(--mut);background:transparent;border:1px solid transparent;border-radius:7px;cursor:pointer;transition:transform 140ms ease,opacity 140ms ease}
  .sob-tab:hover{color:var(--ink);background:var(--hover)}
  .sob-tab:active{transform:scale(.97)}
  .sob-tab.on{color:var(--acc-2);background:var(--acc-bg);border-color:var(--acc-line)}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="play"] > [data-tab]:not([data-tab="play"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="stats"] > [data-tab]:not([data-tab="stats"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="tune"] > [data-tab]:not([data-tab="tune"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="config"] > [data-tab]:not([data-tab="config"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body > [data-tab]{animation:sob-tab-in 160ms ease-out}
  @keyframes sob-tab-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .sob-search-row{display:flex;align-items:center;gap:6px;margin:10px 0 2px}
  .sob-search{flex:1;min-width:0;font:inherit;font-size:11px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:5px 8px}
  .sob-search::placeholder{color:var(--dim)}
  .sob-search:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-search-n{font-size:10px;color:var(--dim);min-width:44px;text-align:right;font-variant-numeric:tabular-nums}
  .sob-search-x{cursor:pointer;font:inherit;font-size:12px;line-height:1;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px;padding:3px 7px}
  .sob-search-x:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-search-x:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-panel[data-mode="simple"] .sob-search-row{display:none}

  .sob-sec{margin:16px 0 8px;padding-top:12px;border-top:1px solid var(--line);font-size:10.5px;letter-spacing:.06em;color:var(--mut);font-weight:700;gap:6px}
  .sob-tabs + .sob-sec,.sob-search-row + .sob-sec{border-top:0;padding-top:0;margin-top:12px}
  .sob-sub{margin:10px 0 2px;font-size:10px;font-weight:600;letter-spacing:.05em;color:var(--dim)}
  .sob-mini{font-size:10.5px;padding:2px 8px;border-radius:6px;color:var(--mut);letter-spacing:.02em}
  .sob-mini:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover);transform:none}
  .sob-srv-now,.sob-skin-now{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-srv{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin:3px 0;padding:4px 8px;font:inherit;font-size:10px;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px;cursor:pointer;text-align:left}
  .sob-srv:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover)}
  .sob-srv:active{transform:scale(.99)}
  .sob-srv:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-srv b{color:var(--ink);font-weight:600}
  .sob-srv span{color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-srv-row,.sob-name-row,.sob-champ-row{display:flex;gap:4px;margin:4px 0}
  .sob-srv-row input,.sob-name-row input,.sob-champ-row input{flex:1;min-width:0;font:inherit;font-size:10px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 6px}
  .sob-srv-row input::placeholder,.sob-name-row input::placeholder,.sob-champ-row input::placeholder{color:var(--dim)}
  .sob-srv-row input:focus-visible,.sob-name-row input:focus-visible,.sob-champ-row input:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-srv-row .sob-mini,.sob-name-row .sob-mini,.sob-champ-row .sob-mini{flex:0 0 auto}
  .sob-name-now{font-size:10px;color:var(--dim);margin:2px 0 6px}
  .sob-name-row{flex-wrap:wrap}
  .sob-name-hist{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
  .sob-name-chip{cursor:pointer;font:inherit;font-size:9.5px;color:var(--mut);background:var(--raise);border:1px solid var(--line);border-radius:999px;padding:2px 8px;transition:transform 160ms ease,color 160ms ease}
  .sob-name-chip:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-name-chip:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-champ-msg{margin:6px 0 2px}
  .sob-champ-lab{font-size:10px;color:var(--dim);margin-bottom:2px}
  .sob-champ-line{font-size:10px;color:var(--dim);margin-top:4px}
  .sob-srv-row .sob-srv{flex:1;width:auto}
  .sob-srv-row .sob-bg-color{flex:0 0 34px;width:34px;height:22px;padding:1px;cursor:pointer}
  .sob-srv-saved{margin:2px 0 4px}
  .sob-srv-filter-row{margin:2px 0 4px}
  .sob-srv-count{flex:0 0 auto;font-size:10px;color:var(--dim);font-variant-numeric:tabular-nums;white-space:nowrap}
  .sob-lb{margin:2px 0 4px}
  .sob-lb-row{display:flex;align-items:center;gap:6px;padding:2px 0;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-lb-row.self{color:var(--ink)}
  .sob-lb-rank{flex:0 0 22px;color:var(--dim)}
  .sob-lb-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);font-weight:600}
  .sob-lb-score{flex:0 0 auto;color:var(--dim)}
  .sob-lb-row.self .sob-lb-name{color:var(--acc)}
  .sob-lb-line{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-keybox{margin:2px 0 6px}
  .sob-key-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:3px 0;font-size:10px;color:var(--mut)}
  .sob-key-row span{color:var(--mut)}
  .sob-key-btn{min-width:64px;text-align:center;font-variant-numeric:tabular-nums}
  .sob-key-btn.wait{color:var(--acc);border-color:var(--acc)}
  .sob-row{margin:1px -8px;padding:5px 8px;border-radius:8px;gap:10px;min-height:30px}
  .sob-row:hover{background:var(--hover)}
  .sob-lab{font-size:12px;color:var(--ink-2);flex:1}
  .sob-row:has(.sob-check:checked) .sob-lab{color:var(--ink)}
  .sob-check{width:16px;height:16px;accent-color:var(--acc)}
  .sob-slider{margin:10px 0 6px}
  .sob-slider .top{margin-bottom:2px}
  .sob-slider .name{font-size:11.5px;color:var(--mut)}
  .sob-slider .val{font-size:11.5px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob input[type=range]{height:22px}
  .sob input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:var(--line)}
  .sob input[type=range]::-webkit-slider-thumb{width:14px;height:14px;margin-top:-5px;box-shadow:0 0 0 3px var(--acc-bg)}
  .sob input[type=range]::-moz-range-track{height:4px;border-radius:999px;background:var(--line)}
  .sob input[type=range]::-moz-range-thumb{width:14px;height:14px}

  .sob-runs span,.sob-life span,.sob-health span,.sob-insight span,.sob-week span,.sob-records span,.sob-trace span{padding:7px 9px;border-radius:9px;background:var(--raise);border-color:var(--line)}
  .sob-runs i,.sob-life i,.sob-health i,.sob-insight i,.sob-week i,.sob-records i,.sob-trace i{font-size:10px;letter-spacing:.04em;color:var(--dim)}
  .sob-runs b,.sob-life b,.sob-health b,.sob-insight b,.sob-week b,.sob-records b,.sob-trace b{font-size:13.5px;font-weight:700;color:var(--ink)}
  .sob-rate,.sob-survive,.sob-kpm{margin:0 0 3px;font-size:11px;line-height:1.45;color:var(--mut)}
  .sob-rate b,.sob-survive b,.sob-kpm b{color:var(--ink-2);font-weight:600}
  .sob-rate.fast b{color:var(--acc)}
  .sob-loop.ok b,.sob-fpsrow.ok b{color:var(--acc-2)}
  .sob-loop.warn b,.sob-fpsrow.warn b{color:var(--warn)}
  .sob-loop.bad b,.sob-fpsrow.bad b,.sob-tilt.bad b,.sob-pace.down b,.sob-boost.full b{color:var(--bad)}
  .sob-pace.up b{color:var(--acc-2)}
  .sob-sesscard{margin:8px 0 2px;padding:8px 10px;border-radius:9px;font-size:10.5px;line-height:1.5;gap:4px 0}
  .sob-hist{border-radius:9px}
  .sob-hist .row{padding:6px 9px;font-size:11.5px;gap:8px}
  .sob-hist .row b{min-width:46px;font-weight:700}
  .sob-hist .empty{padding:8px 9px;font-size:10.5px}
  .sob-goal{grid-template-columns:42px 1fr 78px;gap:8px;font-size:11px}
  .sob-goal i{font-size:10px;color:var(--mut)}
  .sob-goal b{font-size:11px}
  .sob-track{height:7px}
  .sob-sgoal{gap:7px}
  .sob-sgoal-mode{font-size:10.5px;padding:4px 10px;border-radius:7px}
  .sob-sgoal-input{font-size:11px;padding:4px 7px;width:68px;border-radius:7px}
  .sob-sgoal-val{font-size:11.5px}
  .sob-sgoal-note,.sob-sgoal-eta,.sob-sgoal-hist{font-size:10.5px}
  .sob-runbars{height:40px;padding:7px 9px 0;border-radius:9px;gap:4px}
  .sob-runline{font-size:10px;margin:0 0 5px}
  .sob-bars{height:46px;gap:6px}
  .sob-bday{font-size:9.5px}
  .sob-lastbars{height:38px;gap:3px}
  .sob-filters{gap:4px}
  .sob-filter{font-size:10.5px;padding:5px 0;border-radius:7px}
  .sob-trace-why,.sob-trace-mix,.sob-hstatus,.sob-focus,.sob-causes{font-size:10.5px;line-height:1.5}
  .sob-io{font:10.5px/1.5 ui-monospace,Consolas,monospace;padding:8px 9px;border-radius:9px;min-height:56px}

  .sob-foot{margin:14px -16px -16px;padding:9px 16px 10px;background:var(--head);border-top:1px solid var(--line);font-size:10.5px;line-height:1.75;bottom:-16px}
  .sob-foot b{display:inline-block;padding:0 4px;border:1px solid var(--line);border-radius:4px;background:var(--raise);font-size:9.5px;line-height:1.5;color:var(--ink-2);font-weight:600}
  .sob-foot a{font-size:10px;padding:2px 9px}
  .sob-note{font-size:10px}
  .sob-saved{margin:8px 0 0;font-size:10.5px;color:var(--acc-2);min-height:14px}
  .sob-pick{gap:5px;padding:8px;border-radius:10px}
  .sob-pick button{flex:1 1 28%;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:5px 6px;font-size:10.5px;border-radius:7px}
  .sob-pick button::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--dim);flex:0 0 auto}
  .sob-pick button[data-theme-option="carbon"]::before{background:#3ddc8f}
  .sob-pick button[data-theme-option="ember"]::before{background:#ff8a4c}
  .sob-pick button[data-theme-option="moss"]::before{background:#a8d95b}
  .sob-pick button[data-theme-option="tide"]::before{background:#49c6e5}
  .sob-pick button[data-theme-option="light"]::before{background:#f7f8f4;box-shadow:inset 0 0 0 1px #bfc9bd}
  .sob-pick button[data-theme-option="rgb"]::before{background:#3ddc8f;box-shadow:3px 0 0 #49c6e5,-3px 0 0 #ff8a4c}

  .sob-hud{width:244px;padding:12px 14px 13px;border-radius:14px}
  .sob-hrow{margin-bottom:4px;gap:8px}
  .sob-state{font-size:11px;letter-spacing:.05em;font-weight:700}
  .sob-fps{font-size:10.5px}
  .sob-big{font-size:32px;font-weight:700;letter-spacing:-.01em}
  .sob-big em{font-size:10.5px}
  .sob-delta{font-size:11px;font-weight:600}
  .sob-spark{height:28px;margin:4px 0 6px}
  .sob-radar{height:104px;margin:2px 0 6px;border-radius:10px}
  .sob-minimap{margin:0 auto 6px;border-radius:12px}
  .sob-alert{padding:6px 9px;border-radius:9px;font-size:11px;margin:2px 0 5px}
  .sob-alert.warn{background:color-mix(in srgb,var(--warn) 12%,var(--bg))}
  .sob-alert.bad{background:color-mix(in srgb,var(--bad) 14%,var(--bg))}
  .sob-hline{font-size:10.5px;margin-top:4px;gap:8px}
  .sob-hline b{min-width:38px;color:var(--mut)}
  .sob-gauge{font-size:11px;letter-spacing:.14em}

  .sob-stats{padding:8px 12px;gap:12px;font-size:11.5px;border-radius:12px}
  .sob-stat{padding:2px 6px;gap:5px}
  .sob-stat i{font-size:10.5px;color:var(--dim)}
  .sob-stat b{font-size:12px;font-weight:700}
  .sob-stats-x{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px}
  .sob-stats-x:hover{background:var(--hover)}

  .sob-recap{width:300px;margin-left:-150px;padding:12px 14px;border-radius:14px}
  .sob-recap-head{font-size:11.5px;margin-bottom:8px;letter-spacing:.03em}
  .sob-recap-best{font-size:10px;padding:2px 8px}
  .sob-recap-grid{gap:6px}
  .sob-recap-grid span{padding:7px 8px;border-radius:9px}
  .sob-recap-grid i{font-size:10px}
  .sob-recap-grid b{font-size:13px;font-weight:700}
  .sob-recap-hint{font-size:10px;margin-top:8px}
  .sob-goal-alert{width:320px;margin-left:-160px;padding:12px 14px;border-radius:14px}
  .sob-goal-alert b{font-size:12px}
  .sob-goal-alert span{font-size:12px}
  .sob-goal-alert i{font-size:10px}
  .sob-chip{width:auto;min-width:34px;height:32px;padding:0 12px;border-radius:999px;font-size:11px;letter-spacing:.03em}

  @media (max-width:560px){
    .sob-stats{left:10px;right:10px;gap:8px;padding:6px 8px;font-size:10.5px;overflow:hidden}
    .sob-stat{padding:1px 2px;gap:3px;white-space:nowrap}
    .sob-stat i{font-size:9.5px}
    .sob-stat b{font-size:10.5px}
    .sob-panel{top:52px;left:10px;right:10px;width:auto}
    .sob-body{max-height:calc(100vh - 108px);padding:12px 14px 14px}
    .sob-tabs{margin:10px -14px 0;padding:7px 14px}
    .sob-foot{margin:12px -14px -14px;padding:8px 14px 9px}
    .sob-hud{left:10px;bottom:10px;width:calc(100vw - 20px)}
    .sob-recap{left:10px;right:10px;width:auto;margin-left:0}
    .sob-goal-alert{left:10px;right:10px;width:auto;margin-left:0}
  }
  @media (max-width:380px){
    .sob-stats{gap:5px;padding:5px 6px}
    .sob-stat i{font-size:9px}
    .sob-stat b{font-size:10px}
  }
  @media (prefers-reduced-motion:reduce){.sob,.sob *{transition:none!important;animation:none!important}.sob[data-theme="rgb"]{--sl-hue:190}}
  @media (prefers-reduced-motion:reduce){.sob *::before,.sob *::after{animation:none!important;transition:none!important}}
  `;

  const styleEl = document.createElement("style");
  styleEl.textContent = CSS;
  (document.head || document.documentElement).appendChild(styleEl);

  /* ---------------- hud ---------------- */

  const hud = node("div", "sob sob-hud");
  const hRow = node("div", "sob-hrow");
  const hDot = node("span", "sob-dot");
  const hState = node("span", "sob-state", "STARTING");
  const hFps = node("span", "sob-fps", "fps 0");
  hRow.appendChild(hDot);
  hRow.appendChild(hState);
  hRow.appendChild(hFps);

  const hBig = node("div", "sob-big");
  const hSize = node("span", "", "0");
  const hDelta = node("span", "sob-delta", "");
  hBig.appendChild(hSize);
  hBig.appendChild(node("em", "", "length"));
  hBig.appendChild(hDelta);

  const spark = document.createElement("canvas");
  spark.className = "sob-spark";
  const radar = document.createElement("canvas");
  radar.className = "sob-radar";
  radar.title = "Threat radar: you in the centre, enemies amber, close ones red, food dim";
  const minimap = document.createElement("canvas");
  minimap.className = "sob-minimap";
  minimap.title = "Minimap: arena wall, you at the centre, enemies and food";

  const hAlert = node("div", "sob-alert", "");
  hAlert.setAttribute("role", "status");

  const lineThreat = node("div", "sob-hline");
  lineThreat.appendChild(node("b", "", "threat"));
  const gThreat = node("span", "sob-gauge", "");
  lineThreat.appendChild(gThreat);

  const lineBoost = node("div", "sob-hline");
  lineBoost.appendChild(node("b", "", "boost"));
  const gBoost = node("span", "sob-gauge", "");
  lineBoost.appendChild(gBoost);

  const lineSess = node("div", "sob-hline");
  lineSess.appendChild(node("b", "", "sess"));
  const gSess = node("span", "sob-gauge", "");
  lineSess.appendChild(gSess);

  const lineGoal = node("div", "sob-hline");
  lineGoal.title = "Session goal progress: current / target";
  lineGoal.appendChild(node("b", "", "goal"));
  const gGoal = node("span", "sob-gauge", "");
  lineGoal.appendChild(gGoal);

  const lineKills = node("div", "sob-hline");
  lineKills.title = "Kills this session and kills per minute";
  lineKills.appendChild(node("b", "", "kills"));
  const gKills = node("span", "sob-gauge", "");
  lineKills.appendChild(gKills);

  hud.appendChild(hRow);
  hud.appendChild(hBig);
  hud.appendChild(spark);
  hud.appendChild(radar);
  hud.appendChild(minimap);
  hud.appendChild(hAlert);
  hud.appendChild(lineThreat);
  hud.appendChild(lineBoost);
  hud.appendChild(lineSess);
  hud.appendChild(lineGoal);
  hud.appendChild(lineKills);
  (document.body || document.documentElement).appendChild(hud);

  /* ---------------- panel ---------------- */

  const panel = node("div", "sob sob-panel");
  const head = node("div", "sob-head");
  const pDot = node("span", "sob-dot");
  const pTitle = node("span", "sob-title", "autopilot");
  const pTheme = node("button", "sob-theme", "carbon");
  pTheme.type = "button";
  pTheme.title = "Pick a theme";
  pTheme.setAttribute("aria-haspopup", "true");
  pTheme.setAttribute("aria-expanded", "false");
  const pMode = node("button", "sob-mode", "simple");
  pMode.type = "button";
  pMode.title = "Panel mode: simple (click for advanced)";
  pMode.setAttribute("aria-pressed", "false");
  const pClose = node("button", "sob-x", "\u00d7");
  pClose.type = "button";
  pClose.setAttribute("aria-label", "Close the panel");
  pClose.title = "Close the panel (F7 opens it)";
  const pState = node("span", "sob-state-tag", "starting");
  head.appendChild(pDot);
  head.appendChild(pTitle);
  head.appendChild(pTheme);
  head.appendChild(pMode);
  head.appendChild(pClose);
  head.appendChild(pState);

  const body = node("div", "sob-body");
  const mainBtn = node("button", "sob-btn", "stop");
  mainBtn.type = "button";

  // Flat theme picker: one chip per skin, opened from the header button.
  const pick = node("div", "sob-pick");
  pick.setAttribute("role", "group");
  pick.setAttribute("aria-label", "Theme picker");
  const pickBtns = {};
  THEMES.forEach(function (name) {
    const b = node("button", "", name);
    b.type = "button";
    b.setAttribute("data-theme-option", name);
    b.addEventListener("click", function () {
      CFG.theme = normTheme(name);
      saveCfg();
      pickOpen = false;
      applyTheme();
      paint();
      flashSaved();
    });
    pickBtns[name] = b;
    pick.appendChild(b);
  });
  const pickAccentRow = node("div", "sob-pick-accent");
  const pickAccentLabel = node("span", "sob-pick-label", "accent");
  const pickAccent = document.createElement("input");
  pickAccent.type = "color";
  pickAccent.className = "sob-accent-color";
  pickAccent.value = normAccent(CFG.accent) || themeAccent(CFG.theme);
  pickAccent.title = "Custom accent color for the panel, HUD and stats strip";
  pickAccent.setAttribute("aria-label", "Custom accent color");
  pickAccent.addEventListener("input", function () {
    CFG.accent = normAccent(pickAccent.value);
    saveCfg();
    applyTheme();
    paint();
    flashSaved("accent " + CFG.accent);
  });
  const pickAccentReset = node("button", "", "theme accent");
  pickAccentReset.type = "button";
  pickAccentReset.title = "Use the accent color of the current theme";
  pickAccentReset.addEventListener("click", function () {
    CFG.accent = "";
    saveCfg();
    applyTheme();
    syncPanel();
    paint();
    flashSaved("theme accent");
  });
  pickAccentRow.appendChild(pickAccentLabel);
  pickAccentRow.appendChild(pickAccent);
  pickAccentRow.appendChild(pickAccentReset);
  pick.appendChild(pickAccentRow);
  let pickOpen = false;

  const seg = node("div", "sob-seg");
  const segBtns = {};
  ["safe", "normal", "aggro"].forEach(function (name) {
    const b = node("button", "", name);
    b.type = "button";
    b.addEventListener("click", function () {
      applyPreset(name);
    });
    segBtns[name] = b;
    seg.appendChild(b);
  });

  const assistBtn = node("button", "sob-btn ghost", "assist off");
  assistBtn.type = "button";
  assistBtn.title = "Moves the cursor toward the escape heading only while armed and the autopilot is off. No boost, no start.";
  assistBtn.addEventListener("click", function () {
    CFG.assist = !CFG.assist;
    saveCfg();
    syncPanel();
    paint();
    flashSaved();
  });

  // Advanced tabs: four short tabs split the long settings list. Every
  // control stays a direct child of the body. CSS hides nodes whose data-tab
  // is not the active tab.
  const TABS = [
    { id: "play", label: "play", title: "What the bot does: boost, hunting, loop and safety" },
    { id: "stats", label: "stats", title: "Session, today, week, history and records" },
    { id: "tune", label: "tune", title: "Steering, boost, health and trace" },
    { id: "config", label: "config", title: "Export, import and reset settings" },
  ];
  let panelTab = normTab(CFG.tab);
  const tabs = node("div", "sob-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Panel tabs");
  const tabBtns = {};
  TABS.forEach(function (t, i) {
    const b = node("button", "sob-tab", t.label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("data-tab-option", t.id);
    b.title = t.title + " (key " + (i + 1) + ")";
    b.addEventListener("click", function () {
      clearSearch();
      setTab(t.id);
    });
    tabBtns[t.id] = b;
    tabs.appendChild(b);
  });

  // Settings search: one box under the tabs filters every tab by text. While
  // a query is active the body shows only the matching rows and their section
  // headers; clearing it puts the current tab back.
  const searchRow = node("div", "sob-search-row");
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.className = "sob-search";
  searchInput.placeholder = "find a setting";
  searchInput.title = "Type to find a setting on every tab";
  searchInput.setAttribute("aria-label", "Find a setting");
  searchInput.spellcheck = false;
  const searchCount = node("span", "sob-search-n", "");
  const searchClear = node("button", "sob-search-x", "\u00d7");
  searchClear.type = "button";
  searchClear.title = "Clear the search";
  searchClear.setAttribute("aria-label", "Clear the search");
  searchRow.appendChild(searchInput);
  searchRow.appendChild(searchCount);
  searchRow.appendChild(searchClear);
  let searchText = "";
  let searchOrig = null;
  function rememberTab(el) {
    if (!searchOrig) searchOrig = new Map();
    if (!searchOrig.has(el)) searchOrig.set(el, el.getAttribute("data-tab"));
  }
  function restoreSearchTabs() {
    if (searchOrig) {
      searchOrig.forEach(function (tab, el) {
        if (el && typeof el.setAttribute === "function") el.setAttribute("data-tab", tab);
      });
    }
    searchOrig = null;
  }
  function clearSearch() {
    restoreSearchTabs();
    searchText = "";
    if (searchInput.value) searchInput.value = "";
    searchCount.textContent = "";
    if (panel.dataset) delete panel.dataset.search;
    return 0;
  }
  function elText(el) {
    if (!el) return "";
    let s = typeof el.textContent === "string" ? el.textContent : "";
    const kids = el.children || [];
    for (let i = 0; i < kids.length; i += 1) {
      const c = kids[i];
      if (!c) continue;
      s += " " + elText(c);
      if (c.title) s += " " + c.title;
      if (c.placeholder) s += " " + c.placeholder;
    }
    return s;
  }
  function searchLabel(el) {
    let s = elText(el);
    if (el.title) s += " " + el.title;
    if (el.placeholder) s += " " + el.placeholder;
    if (typeof el.getAttribute === "function") {
      const aria = el.getAttribute("aria-label");
      if (aria) s += " " + aria;
    }
    return s.toLowerCase();
  }
  function applySearch(raw) {
    const q = String(raw == null ? "" : raw).trim().toLowerCase();
    restoreSearchTabs();
    if (!q) {
      searchText = "";
      searchCount.textContent = "";
      if (panel.dataset) delete panel.dataset.search;
      return 0;
    }
    searchText = q;
    panel.dataset.search = "1";
    const kids = body.children || [];
    let lastSec = null;
    let hits = 0;
    for (let i = 0; i < kids.length; i += 1) {
      const el = kids[i];
      if (!el || typeof el.getAttribute !== "function") continue;
      const cls = String(el.className || "");
      if (cls.indexOf("sob-sec") >= 0 || cls.indexOf("sob-sub") >= 0) lastSec = el;
      const tab = el.getAttribute("data-tab");
      if (!tab) continue;
      if (searchLabel(el).indexOf(q) >= 0) {
        rememberTab(el);
        el.setAttribute("data-tab", panelTab);
        hits += 1;
        if (lastSec && lastSec !== el && lastSec.getAttribute("data-tab") !== panelTab) {
          rememberTab(lastSec);
          lastSec.setAttribute("data-tab", panelTab);
        }
      } else {
        rememberTab(el);
        el.setAttribute("data-tab", "__none");
      }
    }
    searchCount.textContent = hits ? hits + (hits === 1 ? " hit" : " hits") : "no hits";
    return hits;
  }
  function focusSearch() {
    if (!searchRow || panel.style.display === "none") return false;
    if (normMode(CFG.mode) !== "advanced") return false;
    try {
      if (searchInput.focus) searchInput.focus();
    } catch (e) {}
    return true;
  }
  searchInput.addEventListener("input", function () {
    applySearch(searchInput.value);
  });
  searchInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      ev.preventDefault();
      clearSearch();
      flashSaved("search cleared");
    } else if (ev.key === "Enter") {
      ev.preventDefault();
    }
  });
  searchClear.addEventListener("click", function () {
    clearSearch();
    try {
      if (searchInput.focus) searchInput.focus();
    } catch (e) {}
  });
  let lastTab = panelTab;
  const tabScroll = {};
  function setTab(id) {
    panelTab = tabBtns[id] ? id : "play";
    body.dataset.tab = panelTab;
    TABS.forEach(function (t) {
      const on = t.id === panelTab;
      tabBtns[t.id].className = "sob-tab" + (on ? " on" : "");
      tabBtns[t.id].setAttribute("aria-selected", String(on));
    });
    if (lastTab !== panelTab) {
      tabScroll[lastTab] = body.scrollTop || 0;
      lastTab = panelTab;
      body.scrollTop = tabScroll[panelTab] || 0;
      if (CFG.tab !== panelTab) {
        CFG.tab = panelTab;
        saveCfg();
      }
    }
  }
  function subHead(text) {
    const el = node("div", "sob-sub", text);
    el.setAttribute("data-adv", "1");
    el.setAttribute("data-tab", "play");
    return el;
  }
  const subBoost = subHead("boost");
  const subHunt = subHead("hunting");
  const subLoop = subHead("loop");
  const subSafe = subHead("safety");
  const subHud = subHead("hud and sound");
  const subServer = subHead("server");
  const subSkin = subHead("skin");

  // Diagnostics: the first thing to look at when the bot "does nothing".
  // game says whether the page is in the menu or in a race, inject says the
  // script booted, run says whether the budget or the size cap halted it.
  const diag = node("div", "sob-diag");
  const dGame = node("span", "", "game —");
  const dInj = node("span", "ok", "inject ok");
  const dRun = node("span", "ok", "run ok");
  const dServer = node("span", "", "server");
  dServer.style.display = "none";
  dServer.title = "Game server address from the game's server list";
  const dWall = node("span", "", "wall \u2014");
  dWall.style.display = "none";
  dWall.title = "Distance to the arena wall; it kills on contact";
  const dBorder = node("span", "", "border");
  dBorder.style.display = "none";
  dBorder.title = "The dynamic arena border has shrunk; the wall is closer than the start radius";
  const dPreyFood = node("span", "", "prey");
  dPreyFood.style.display = "none";
  dPreyFood.title = "Moving food in range: worth more than pellets";
  const dZoom = node("span", "", "zoom");
  dZoom.style.display = "none";
  dZoom.title = "View zoom is not 1.00x; z / x / c or the mouse wheel changes it";
  const dLow = node("span", "", "low graphics");
  dLow.style.display = "none";
  dLow.title = "The game low quality mode is on";
  diag.appendChild(dGame);
  diag.appendChild(dInj);
  diag.appendChild(dRun);
  diag.appendChild(dServer);
  diag.appendChild(dWall);
  diag.appendChild(dBorder);
  diag.appendChild(dPreyFood);
  diag.appendChild(dZoom);
  diag.appendChild(dLow);
  const dEdge = node("span", "", "edge guard");
  dEdge.style.display = "none";
  dEdge.title = "Within 6% of the arena radius: steering is forced inward and boost stops";
  diag.appendChild(dEdge);
  const dStuck = node("span", "", "anti-stuck");
  dStuck.style.display = "none";
  dStuck.title = "No net progress detected: holding an escape heading with boost off";
  diag.appendChild(dStuck);
  const dLag = node("span", "", "lag guard");
  dLag.style.display = "none";
  dLag.title = "Frame rate below the limit: boost stops and the safety margin grows";
  diag.appendChild(dLag);
  const dNet = node("span", "", "net guard");
  dNet.style.display = "none";
  dNet.title = "Game data went quiet: keeping more distance, stopping boost and skipping hunts for 15 s";
  diag.appendChild(dNet);
  const dGameLag = node("span", "", "game lag");
  dGameLag.style.display = "none";
  dGameLag.title = "The game itself is lagging: no ping answer from the server for 750 ms";
  diag.appendChild(dGameLag);
  const dReconnect = node("span", "", "reconnect");
  dReconnect.style.display = "none";
  dReconnect.title = "The game socket closed while live: calling the game connect() again";
  diag.appendChild(dReconnect);
  const dAwake = node("span", "", "awake");
  dAwake.style.display = "none";
  dAwake.title = "Keep awake: the browser holds a screen wake lock while the bot runs";
  diag.appendChild(dAwake);
  const dShield = node("span", "", "spawn shield");
  dShield.style.display = "none";
  dShield.title = "First 1.8 s after a respawn: steer away from the nearest enemy head";
  diag.appendChild(dShield);
  const dHunt = node("span", "", "hunt assist");
  dHunt.style.display = "none";
  dHunt.title = "Hunt assist has a smaller enemy head in range and is leading it";
  diag.appendChild(dHunt);
  const dLast = node("span", "", "last run");
  dLast.style.display = "none";
  dLast.title = "Most recent finished run: length, duration and what ended it";
  diag.appendChild(dLast);
  const dWarn = node("span", "", "danger");
  dWarn.style.display = "none";
  dWarn.title = "Nearest enemy head is inside the danger distance";
  diag.appendChild(dWarn);
  const dGoal = node("span", "", "goal done");
  dGoal.style.display = "none";
  dGoal.title = "Session goal reached; reset goal to arm it again";
  diag.appendChild(dGoal);
  const dBoostHold = node("span", "", "boost guard");
  dBoostHold.style.display = "none";
  dBoostHold.title = "Boost held back while the nearest enemy head is inside the boost gap";
  diag.appendChild(dBoostHold);
  const dBg = node("span", "", "bg play");
  dBg.style.display = "none";
  dBg.title = "Background play: game frames pumped while the tab was hidden";
  diag.appendChild(dBg);
  const dErr = node("span", "", "script error");
  dErr.style.display = "none";
  dErr.title = "Last script error";
  diag.appendChild(dErr);
  const dChampion = node("span", "", "champion");
  dChampion.style.display = "none";
  dChampion.title = "You are the new champion! The game shows the victory screen";
  diag.appendChild(dChampion);
  const dMenu = node("span", "", "menu open");
  dMenu.style.display = "none";
  dMenu.title = "The game menu is open (skin, server or cosmetic): auto join waits";
  diag.appendChild(dMenu);
  const dTeam = node("span", "", "team");
  dTeam.style.display = "none";
  dTeam.title = "Team mode is on; scores from the game";
  diag.appendChild(dTeam);

  const playSec = node("div", "sob-sec", "play");
  const soundTest = node("button", "sob-mini", "test sound");
  soundTest.type = "button";
  soundTest.title = "Play the goal cue once at the current volume";
  soundTest.addEventListener("click", function () {
    flashSaved(playCue("goal", true) ? "cue played" : "no audio");
  });
  soundTest.style.marginLeft = "auto";
  playSec.appendChild(soundTest);
  const shotBtn = node("button", "sob-mini", "screenshot");
  shotBtn.type = "button";
  shotBtn.title = "Save the game canvas as a PNG file";
  shotBtn.addEventListener("click", function () {
    flashSaved(takeScreenshot() ? "screenshot" : "no screenshot");
  });
  playSec.appendChild(shotBtn);
  const rBoost = checkRow("boost", () => CFG.boost, (v) => (CFG.boost = v), false);
  const rBoostGuard = checkRow("boost guard", () => CFG.boostGuard, (v) => (CFG.boostGuard = v), false);
  rBoostGuard.title = "Hold boost back while the nearest enemy head is inside the boost gap; an escape boost still runs";
  const rFarmBoost = checkRow("farm boost", () => CFG.farmBoost, (v) => (CFG.farmBoost = v), false);
  rFarmBoost.title = "Use boost bursts on a dense food cluster while the water is clear";
  const rHunt = checkRow("hunt small snakes", () => CFG.hunt, (v) => (CFG.hunt = v), false);
  const rHuntAssist = checkRow("hunt assist", () => CFG.huntAssist, (v) => (CFG.huntAssist = v));
  rHuntAssist.title = "Opt-in intercept heading toward a smaller enemy head; silent near the wall or under the lag guard";
  const rValue = checkRow("value food", () => CFG.valueFood, (v) => (CFG.valueFood = v));
  rValue.title = "Weight larger food orbs above single pellets in food, cluster and top-food scores";
  const rMoving = checkRow("moving food", () => CFG.movingFood !== false, (v) => (CFG.movingFood = v));
  rMoving.title = "Chase moving food orbs from the game prey list; they are worth more than pellets";
  const rSound = checkRow("sound cues", () => CFG.sound, (v) => (CFG.sound = v));
  rSound.title = "Short synthesized tones when a run ends, a kill lands, the session goal is reached, a champion screen opens, an enemy closes in, or auto reconnect is back in game";
  const rBreaks = checkRow("break timer", () => CFG.breaks, (v) => (CFG.breaks = v));
  const rShot = checkRow("shot on death", () => CFG.autoShot === true, (v) => (CFG.autoShot = v));
  rShot.title = "Save a PNG of the game canvas when a run ends (not on the menu or an empty run)";
  const rShotKill = checkRow("shot on kill", () => CFG.autoShotKill === true, (v) => (CFG.autoShotKill = v));
  rShotKill.title = "Save a PNG of the game canvas when a kill is recorded";
  const rShotBest = checkRow("shot on best", () => CFG.autoShotBest === true, (v) => (CFG.autoShotBest = v));
  rShotBest.title = "Save a PNG of the game canvas when a run beats your saved best";
  const rShotChampion = checkRow("shot on champion", () => CFG.autoShotChampion === true, (v) => (CFG.autoShotChampion = v));
  rShotChampion.title = "Save a PNG of the game canvas when you are the new champion";
  const rShotGoal = checkRow("shot on goal", () => CFG.autoShotGoal === true, (v) => (CFG.autoShotGoal = v));
  rShotGoal.title = "Save a PNG of the game canvas when the session goal is reached";
  const rTabTitle = checkRow("tab title", () => CFG.tabTitle === true, (v) => (CFG.tabTitle = v));
  rTabTitle.title = "Show length and goal progress in the browser tab title";
  const rCloseWarn = checkRow("close warning", () => CFG.closeWarn === true, (v) => (CFG.closeWarn = v));
  rCloseWarn.title = "Ask before closing or reloading the tab while a race is live";
  const serverNow = node("div", "sob-srv-now sob-server-now", "server auto");
  serverNow.title = "Current server, a forced server for the next join, or auto";
  const serverBox = node("div", "sob-srv-box");
  const serverInput = document.createElement("input");
  serverInput.type = "text";
  serverInput.className = "sob-srv-input";
  serverInput.placeholder = "ip:port";
  serverInput.title = "Server address to join: ip:port or host:port";
  const serverJoin = node("button", "sob-mini", "join");
  serverJoin.type = "button";
  serverJoin.title = "Join this server now, or use it on the next join while live";
  const serverAuto = node("button", "sob-mini", "auto");
  serverAuto.type = "button";
  serverAuto.title = "Clear the forced server and let the game pick again";
  const serverBest = node("button", "sob-mini", "best");
  serverBest.type = "button";
  serverBest.title = "Join the active server with the lowest ping";
  const serverSave = node("button", "sob-mini", "save");
  serverSave.type = "button";
  serverSave.title = "Save the current server or the ip:port in the box";
  const serverClearSaved = node("button", "sob-mini", "clear saved");
  serverClearSaved.type = "button";
  serverClearSaved.title = "Remove every saved server";
  const serverRefresh = node("button", "sob-mini", "refresh");
  serverRefresh.type = "button";
  serverRefresh.title = "Read the game server list again";
  const serverCopy = node("button", "sob-mini", "copy");
  serverCopy.type = "button";
  serverCopy.title = "Copy the current or forced server address to share with friends";
  const serverRow = node("div", "sob-srv-row");
  serverRow.appendChild(serverInput);
  serverRow.appendChild(serverJoin);
  serverRow.appendChild(serverAuto);
  serverRow.appendChild(serverBest);
  const serverSavedRow = node("div", "sob-srv-row");
  serverSavedRow.appendChild(serverSave);
  serverSavedRow.appendChild(serverClearSaved);
  serverSavedRow.appendChild(serverRefresh);
  serverSavedRow.appendChild(serverCopy);
  const serverSavedBox = node("div", "sob-srv-saved");
  const serverFilterRow = node("div", "sob-srv-row sob-srv-filter-row");
  const serverFilter = document.createElement("input");
  serverFilter.type = "text";
  serverFilter.className = "sob-srv-filter";
  serverFilter.placeholder = "filter servers";
  serverFilter.title = "Type an ip, a port or #id to find a server in the full list";
  serverFilter.setAttribute("aria-label", "Filter servers");
  serverFilter.spellcheck = false;
  const serverCount = node("span", "sob-srv-count", "");
  serverFilterRow.appendChild(serverFilter);
  serverFilterRow.appendChild(serverCount);
  const rBestJoin = checkRow("best on join", () => CFG.autoBestServer === true, (v) => (CFG.autoBestServer = v));
  rBestJoin.title = "Before each auto join, auto restart or auto reconnect, pick the active server with the lowest ping";
  const rSortPlayers = checkRow("sort by players", () => CFG.serverSortPlayers === true, (v) => {
    CFG.serverSortPlayers = v;
    refreshServerList(true);
  });
  rSortPlayers.title = "Sort the server list by players instead of ping";
  function refreshSavedServers() {
    const list = readSavedServers();
    const live = {};
    serverList(window, 1000).forEach(function (s) { live[s.label] = s; });
    if (typeof serverSavedBox.replaceChildren === "function") serverSavedBox.replaceChildren();
    else {
      serverSavedBox.children = [];
      serverSavedBox.innerHTML = "";
    }
    serverSavedBox.style.display = list.length ? "" : "none";
    list.forEach(function (s) {
      const row = node("div", "sob-srv-row");
      const b = node("button", "sob-srv");
      b.type = "button";
      const l = live[s.label];
      b.title = "Join saved server " + s.label + (l && l.sid > 0 ? " \u00b7 server #" + l.sid : "");
      b.appendChild(node("b", "", s.label));
      b.appendChild(node("span", "", l ? (l.ptm >= 0 ? l.ptm + "ms" : "\u2014") + (l.ac > 0 ? " \u00b7 " + l.ac : "") : "saved"));
      b.addEventListener("click", function () {
        const res = joinServer(s.ip, s.po);
        flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
        syncPanel();
        paint();
      });
      const x = node("button", "sob-mini", "x");
      x.type = "button";
      x.title = "Remove saved server " + s.label;
      x.addEventListener("click", function () {
        removeSavedServer(s.label);
        refreshSavedServers();
        flashSaved("saved removed");
      });
      row.appendChild(b);
      row.appendChild(x);
      serverSavedBox.appendChild(row);
    });
  }
  serverSave.addEventListener("click", function () {
    let parsed = null;
    const typed = String(serverInput.value == null ? "" : serverInput.value).trim();
    if (typed) parsed = parseServer(typed);
    if (!parsed) {
      const cur = serverLabel(window);
      if (cur) parsed = parseServer(cur);
      if (!parsed && S.forcedServer) parsed = parseServer(S.forcedServer);
    }
    if (!parsed) {
      flashSaved("no server");
      return;
    }
    if (saveServer(parsed.ip, parsed.po)) {
      serverInput.value = "";
      refreshSavedServers();
      flashSaved("server saved");
    } else {
      flashSaved("bad server");
    }
  });
  serverClearSaved.addEventListener("click", function () {
    clearSavedServers();
    refreshSavedServers();
    flashSaved("saved cleared");
  });
  serverRefresh.addEventListener("click", function () {
    flashSaved("refreshing servers");
    const asked = requestServerList(window, function (ok, n) {
      refreshServerList(true);
      flashSaved(ok ? (n ? "servers " + n : "no servers") : "refresh failed");
      syncPanel();
      paint();
    });
    if (!asked) {
      refreshServerList(true);
      const n = serverList(window, 1000).length;
      flashSaved(n ? "servers " + n : "no servers");
    }
    syncPanel();
    paint();
  });
  serverCopy.addEventListener("click", function () {
    const addr = serverCopyText(window, S.forcedServer);
    if (!addr) {
      flashSaved("no server");
      return;
    }
    copySummary(addr);
  });
  serverJoin.addEventListener("click", function () {
    const parsed = parseServer(serverInput.value);
    if (!parsed) {
      flashSaved("bad server");
      return;
    }
    const res = joinServer(parsed.ip, parsed.po);
    flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
    syncPanel();
    paint();
  });
  serverInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      serverJoin.click();
    }
  });
  serverAuto.addEventListener("click", function () {
    clearServer();
    flashSaved("server auto");
    syncPanel();
    paint();
  });
  serverBest.addEventListener("click", function () {
    const s = bestServer(window);
    if (!s) {
      flashSaved("no servers");
      return;
    }
    const res = joinServer(s.ip, s.po);
    flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
    syncPanel();
    paint();
  });
  const skinNow = node("div", "sob-skin-now", "skin \u2014");
  skinNow.title = "Current skin number";
  const skinPrevBtn = node("button", "sob-mini", "prev skin");
  skinPrevBtn.type = "button";
  skinPrevBtn.title = "Change to the previous skin; saved for the next run too";
  skinPrevBtn.addEventListener("click", function () {
    const n = skinPrev();
    flashSaved(n >= 0 ? "skin " + n : "no skin");
    syncPanel();
    paint();
  });
  const skinNextBtn = node("button", "sob-mini", "next skin");
  skinNextBtn.type = "button";
  skinNextBtn.title = "Change to the next skin; saved for the next run too";
  skinNextBtn.addEventListener("click", function () {
    const n = skinNext();
    flashSaved(n >= 0 ? "skin " + n : "no skin");
    syncPanel();
    paint();
  });
  const skinBtns = node("div", "sob-srv-row");
  skinBtns.appendChild(skinPrevBtn);
  skinBtns.appendChild(skinNextBtn);
  const skinInput = document.createElement("input");
  skinInput.type = "text";
  skinInput.className = "sob-srv-input";
  skinInput.placeholder = "skin";
  skinInput.title = "Skin number from 0 to the game max";
  const skinSetBtn = node("button", "sob-mini", "set");
  skinSetBtn.type = "button";
  skinSetBtn.title = "Set this skin number";
  skinSetBtn.addEventListener("click", function () {
    const n = skinSet(skinInput.value);
    flashSaved(n >= 0 ? "skin " + n : "bad skin");
    syncPanel();
    paint();
  });
  skinInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      skinSetBtn.click();
    }
  });
  const skinSetRow = node("div", "sob-srv-row");
  skinSetRow.appendChild(skinInput);
  skinSetRow.appendChild(skinSetBtn);
  const rSkin = checkRow("random skin", () => CFG.skinRandom === true, (v) => (CFG.skinRandom = v));
  rSkin.title = "Pick a random skin before each run";
  const subCosmetic = node("div", "sob-sub", "cosmetic");
  const cosmeticNow = node("div", "sob-skin-now", "cosmetic none");
  cosmeticNow.title = "Current cosmetic accessory";
  const cosmeticPrevBtn = node("button", "sob-mini", "prev cosmetic");
  cosmeticPrevBtn.type = "button";
  cosmeticPrevBtn.title = "Change to the previous unlocked cosmetic";
  cosmeticPrevBtn.addEventListener("click", function () {
    cosmeticPrev();
    flashSaved(cosmeticLabel());
    syncPanel();
    paint();
  });
  const cosmeticNextBtn = node("button", "sob-mini", "next cosmetic");
  cosmeticNextBtn.type = "button";
  cosmeticNextBtn.title = "Change to the next unlocked cosmetic";
  cosmeticNextBtn.addEventListener("click", function () {
    cosmeticNext();
    flashSaved(cosmeticLabel());
    syncPanel();
    paint();
  });
  const cosmeticNoneBtn = node("button", "sob-mini", "none");
  cosmeticNoneBtn.type = "button";
  cosmeticNoneBtn.title = "Remove the cosmetic accessory";
  cosmeticNoneBtn.addEventListener("click", function () {
    cosmeticClear();
    flashSaved("cosmetic none");
    syncPanel();
    paint();
  });
  const cosmeticBtns = node("div", "sob-srv-row");
  cosmeticBtns.appendChild(cosmeticPrevBtn);
  cosmeticBtns.appendChild(cosmeticNextBtn);
  cosmeticBtns.appendChild(cosmeticNoneBtn);
  const rCosmetic = checkRow("random cosmetic", () => CFG.cosmeticRandom === true, (v) => (CFG.cosmeticRandom = v));
  rCosmetic.title = "Pick a random unlocked cosmetic before each run";
  const subBg = node("div", "sob-sub", "background");
  const bgNow = node("div", "sob-skin-now", "background game");
  bgNow.title = "Current game background";
  const bgBtns = node("div", "sob-srv-row");
  const bgChoices = ["game", "black", "slate", "navy", "moss"];
  const bgBtnMap = {};
  bgChoices.forEach(function (name) {
    const b = node("button", "sob-mini", name);
    b.type = "button";
    b.title = name === "game" ? "Use the game background image" : "Paint the game background " + name;
    b.addEventListener("click", function () {
      CFG.bg = name;
      saveCfg();
      applyBackground();
      syncPanel();
      flashSaved(bgLabel(CFG.bg));
      paint();
    });
    bgBtnMap[name] = b;
    bgBtns.appendChild(b);
  });
  const bgPickRow = node("div", "sob-srv-row");
  const bgPickLabel = node("span", "sob-lab", "custom");
  bgPickLabel.title = "Pick any flat background color";
  const bgPick = document.createElement("input");
  bgPick.type = "color";
  bgPick.className = "sob-bg-color";
  bgPick.value = bgColorValue(CFG.bg) || "#000000";
  bgPick.title = "Pick any flat background color";
  bgPick.setAttribute("aria-label", "Custom background color");
  bgPick.addEventListener("input", function () {
    CFG.bg = normBg(bgPick.value);
    saveCfg();
    applyBackground();
    syncPanel();
    flashSaved(bgLabel(CFG.bg));
    paint();
  });
  bgPickRow.appendChild(bgPickLabel);
  bgPickRow.appendChild(bgPick);
  const filterNow = node("div", "sob-skin-now", "filter none");
  filterNow.title = "Game view filter: none, bright, night or warm";
  const filterBtns = node("div", "sob-srv-row");
  const filterChoices = ["none", "bright", "night", "warm"];
  const filterBtnMap = {};
  filterChoices.forEach(function (name) {
    const b = node("button", "sob-mini", name);
    b.type = "button";
    b.title = "Game view filter: " + name;
    b.addEventListener("click", function () {
      CFG.filter = normFilter(name);
      saveCfg();
      applyFilter();
      syncPanel();
      flashSaved(filterLabel(CFG.filter));
      paint();
    });
    filterBtnMap[name] = b;
    filterBtns.appendChild(b);
  });
  const rDeathZones = checkRow("death zones", () => CFG.deathZones !== false, (v) => (CFG.deathZones = v));
  rDeathZones.title = "Draw the recent death zones as dim crosses on the minimap";
  let srvAt = 0;
  let srvSig = "";
  function serverMatch(s, q) {
    const hay = (s.label + " #" + (s.sid > 0 ? s.sid : "")).toLowerCase();
    return hay.indexOf(q) >= 0;
  }
  function refreshServerList(force) {
    const t = now();
    if (!force && t - srvAt < 2000) return;
    srvAt = t;
    const all = serverList(window, 1000, CFG.serverSortPlayers === true);
    const q = String(S.srvFilter || "").trim().toLowerCase();
    const matches = q ? all.filter(function (s) { return serverMatch(s, q); }) : all;
    const list = q ? matches.slice(0, 12) : all.slice(0, 4);
    const sig = q + "|" + all.length + "|" + matches.length + "|" + list.map(function (s) { return s.label + ":" + s.ptm + ":" + s.ac + ":" + s.sid; }).join("|");
    if (!force && sig === srvSig) return;
    srvSig = sig;
    if (typeof serverBox.replaceChildren === "function") serverBox.replaceChildren();
    else {
      serverBox.children = [];
      serverBox.innerHTML = "";
    }
    if (!all.length) {
      const has = window.sos && window.sos.length;
      serverBox.appendChild(node("div", "sob-srv-now", has ? "no servers" : "server list loading"));
      serverCount.textContent = "";
      serverCount.title = "";
      refreshSavedServers();
      return;
    }
    if (!list.length) {
      serverBox.appendChild(node("div", "sob-srv-now", "no server matches"));
      serverCount.textContent = "0 of " + all.length + " servers";
      serverCount.title = "";
      refreshSavedServers();
      return;
    }
    serverCount.textContent = q
      ? matches.length + " of " + all.length + " servers"
      : all.length + (all.length === 1 ? " server" : " servers");
    serverCount.title = q && matches.length > list.length
      ? "Showing the top " + list.length + " of " + matches.length + " matches"
      : "";
    list.forEach(function (s) {
      const b = node("button", "sob-srv");
      b.type = "button";
      b.title = "Join " + s.label + (s.sid > 0 ? " \u00b7 server #" + s.sid : "") + (s.ptm >= 0 ? " \u00b7 ping " + s.ptm + " ms" : "") + (s.ac > 0 ? " \u00b7 " + s.ac + " on" : "");
      b.appendChild(node("b", "", s.label));
      b.appendChild(node("span", "", (s.ptm >= 0 ? s.ptm + "ms" : "\u2014") + (s.ac > 0 ? " \u00b7 " + s.ac : "")));
      b.addEventListener("click", function () {
        const res = joinServer(s.ip, s.po);
        flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
        syncPanel();
        paint();
      });
      serverBox.appendChild(b);
    });
    refreshSavedServers();
  }
  serverFilter.addEventListener("input", function () {
    S.srvFilter = String(serverFilter.value == null ? "" : serverFilter.value);
    refreshServerList(true);
  });
  const rStats = checkRow("stats strip", () => CFG.stats, (v) => (CFG.stats = v));
  const rFull = checkRow("full auto", () => CFG.fullAuto, (v) => (CFG.fullAuto = v));
  rFull.title = "Play nonstop: start from the menu by itself, rejoin after every death with backoff, stop on the daily budget or loop cap";
  const sLoopCap = slider("loop cap", 0, 50, 1, () => CFG.fullAutoMaxLoops, (v) => (CFG.fullAutoMaxLoops = Math.round(v)), (v) => loopCapLabel(v));
  sLoopCap.title = "Stop full auto after this many runs in one page load; 0 means no cap";
  const rTilt = checkRow("tilt guard", () => CFG.tiltGuard !== false, (v) => (CFG.tiltGuard = v));
  rTilt.title = "Stop full auto after a streak of short runs (wall or enemy deaths under the short-run length); start clears it";
  const sTiltMax = slider("tilt limit", 2, 12, 1, () => CFG.tiltMax, (v) => (CFG.tiltMax = Math.round(v)), (v) => tiltLabel(v));
  sTiltMax.title = "How many short runs in a row stop full auto; a run at or above the short-run length resets the streak";
  const rJoin = checkRow("auto join", () => CFG.autoJoin, (v) => (CFG.autoJoin = v));
  rJoin.title = "After a death, press Play Again once after a short random wait";
  const sJoinWait = slider("join wait", 1.5, 10, 0.1, () => CFG.joinMaxMs / 1000, (v) => { CFG.joinMaxMs = Math.round(v * 1000); CFG.joinMinMs = Math.round(v * 1000 * 0.37); }, (v) => v.toFixed(1) + " s");
  sJoinWait.title = "Longest wait before auto join presses play on the menu; the short wait is about a third of it";
  const rHud = checkRow("hud", () => CFG.hud !== false, (v) => (CFG.hud = v));
  rHud.title = "Show the HUD: state, size, sparkline, radar, minimap and gauges";
  const rRadar = checkRow("radar", () => CFG.radar, (v) => (CFG.radar = v));
  rRadar.title = "Threat radar in the HUD: you in the centre, enemies and food around you";
  const rMinimap = checkRow("minimap", () => CFG.minimap !== false, (v) => (CFG.minimap = v));
  rMinimap.title = "Arena minimap in the HUD: wall circle, you, enemies and food";
  const rRestart = checkRow("auto restart", () => CFG.autoRestart !== false, (v) => (CFG.autoRestart = v));
  rRestart.title = "After a run ends, press Play Again after a random 0.8-2.2 s wait";
  const rReconnect = checkRow("auto reconnect", () => CFG.autoReconnect !== false, (v) => {
    CFG.autoReconnect = v;
    if (v) {
      S.reconnectGaveUp = false;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
    }
  });
  rReconnect.title = "When the game socket drops while live, call the game connect() again after a short wait";
  const rChampion = checkRow("champion continue", () => CFG.autoChampion !== false, (v) => (CFG.autoChampion = v));
  rChampion.title = "When you are the new champion, press Save Message after a short wait so the loop keeps going";
  const rStopChamp = checkRow("stop at champion", () => CFG.stopChampion === true, (v) => (CFG.stopChampion = v));
  rStopChamp.title = "Stop the autopilot when you are the new champion instead of pressing Save Message";
  const rChampionMsg = node("div", "sob-champ-msg");
  const champMsgLab = node("div", "sob-champ-lab", "champion message");
  const champMsgRow = node("div", "sob-champ-row");
  const champMsgInput = document.createElement("input");
  champMsgInput.type = "text";
  champMsgInput.className = "sob-champ-input";
  champMsgInput.placeholder = "save message";
  champMsgInput.maxLength = 140;
  champMsgInput.title = "Short message sent with Save Message when you win (140 chars)";
  champMsgInput.setAttribute("aria-label", "Champion message");
  champMsgInput.value = CFG.championMsg || "";
  const champMsgSet = node("button", "sob-mini", "save message");
  champMsgSet.type = "button";
  champMsgSet.title = "Save this champion message";
  const champMsgClear = node("button", "sob-mini", "clear message");
  champMsgClear.type = "button";
  champMsgClear.title = "Clear the champion message";
  champMsgRow.appendChild(champMsgInput);
  champMsgRow.appendChild(champMsgSet);
  champMsgRow.appendChild(champMsgClear);
  rChampionMsg.appendChild(champMsgLab);
  rChampionMsg.appendChild(champMsgRow);
  champMsgSet.addEventListener("click", function () {
    CFG.championMsg = normChampionMsg(champMsgInput.value);
    champMsgInput.value = CFG.championMsg;
    saveCfg();
    flashSaved(CFG.championMsg ? "champion message saved" : "champion message cleared");
  });
  champMsgClear.addEventListener("click", function () {
    CFG.championMsg = "";
    champMsgInput.value = "";
    saveCfg();
    flashSaved("champion message cleared");
  });
  champMsgInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      champMsgSet.click();
    }
  });
  const rBg = checkRow("background play", () => CFG.bgPlay !== false, (v) => {
    CFG.bgPlay = v;
    if (!v) stopBg();
    else if (document.hidden) startBg();
  });
  rBg.title = "Keep the game and the bot running when the tab is hidden: a worker pumps the game loop";
  const rAwake = checkRow("keep awake", () => CFG.keepAwake === true, (v) => {
    CFG.keepAwake = v;
    wakeDenied = false;
    syncWake();
  });
  rAwake.title = "Ask the browser to keep the screen on while the bot runs (needs HTTPS)";
  const rWarn = checkRow("danger alert", () => CFG.warnAlert, (v) => (CFG.warnAlert = v));
  rWarn.title = "Show a HUD badge and radar ring when the nearest enemy head is inside the danger distance";
  const rSessGoal = checkRow("session goal", () => CFG.sessionGoal, (v) => { CFG.sessionGoal = v; resetGoalState(); });
  rSessGoal.title = "Alert once when this session reaches the length or time goal";
  const rStopGoal = checkRow("stop at goal", () => CFG.stopAtGoal === true, (v) => (CFG.stopAtGoal = v));
  rStopGoal.title = "Stop the autopilot when the session goal is reached; start or reset goal to go again";
  const rEdge = checkRow("edge guard", () => CFG.edgeGuard, (v) => (CFG.edgeGuard = v));
  rEdge.title = "Near the arena wall the autopilot turns straight inward and stops boosting";
  const rLag = checkRow("lag guard", () => CFG.lagGuard, (v) => (CFG.lagGuard = v));
  rLag.title = "When the frame rate drops below " + CFG.lagMinFps + " fps, boost stops and the safety margin grows; after " + (CFG.lagHoldMs / 1000).toFixed(1) + " s the input rate backs off x" + CFG.lagBackoffFactor;
  const rLow = checkRow("low graphics", () => CFG.lowGraphics === true, (v) => {
    CFG.lowGraphics = v;
    applyLowGraphics(v, true);
  });
  rLow.title = "Use the game's own low quality mode to raise fps";
  const rAutoLow = checkRow("auto low graphics", () => CFG.autoLowGraphics === true, (v) => (CFG.autoLowGraphics = v));
  rAutoLow.title = "Turn low graphics on when the frame rate stays below " + CFG.lagMinFps + " fps for " + (CFG.lagHoldMs / 1000).toFixed(1) + " s";
  const rNet = checkRow("net guard", () => CFG.netGuard !== false, (v) => (CFG.netGuard = v));
  rNet.title = "When game data stops arriving for 0.25 s, keep more distance, stop boost and skip hunts for 15 s";
  const rStuck = checkRow("anti-stuck", () => CFG.antiStuck, (v) => (CFG.antiStuck = v));
  rStuck.title = "No net progress for " + (CFG.stuckMs / 1000).toFixed(1) + " s: hold an escape heading for " + (CFG.stuckHoldMs / 1000).toFixed(1) + " s and stop boosting";
  const rCluster = checkRow("food cluster", () => CFG.clusterFeed, (v) => (CFG.clusterFeed = v));
  rCluster.title = "Steer toward the side with the densest food instead of single dots";
  const rShield = checkRow("spawn shield", () => CFG.spawnShield, (v) => (CFG.spawnShield = v));
  rShield.title = "For the first 1.8 s after a respawn, keep open water from the nearest enemy head";

  const runSec = node("div", "sob-sec", "session");
  const runClear = node("button", "sob-mini", "reset runs");
  runClear.type = "button";
  runClear.title = "Clear the run count, the last run and the best run";
  runSec.appendChild(runClear);
  const runBox = node("div", "sob-runs");
  function runCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    runBox.appendChild(cell);
    return b;
  }
  const runCount = runCell("runs");
  const runLast = runCell("last");
  const runBest = runCell("best");
  const runKills = runCell("kills");
  runKills.parentNode.title = "Enemies that crashed into your body this page load";
  const runRate = node("div", "sob-rate");
  runRate.title = "Score rate of the last run: length over time. K/hh is K per half hour";
  const runRateVal = node("b", "sob-rate-val", "rate \u2014");
  runRate.appendChild(runRateVal);
  const runSurvive = node("div", "sob-survive");
  runSurvive.title = "Longest run time and mean run length from the last saved runs";
  const runSurviveVal = node("b", "sob-survive-val", "best time \u2014 \u00b7 avg length \u2014");
  runSurvive.appendChild(runSurviveVal);
  const runKpm = node("div", "sob-kpm");
  runKpm.title = "Kills per minute this session: kills over the elapsed session time";
  const runKpmVal = node("b", "sob-kpm-val", "kills \u2014");
  runKpm.appendChild(runKpmVal);
  const runBoost = node("div", "sob-kpm sob-boost");
  runBoost.title = "Boost budget: time spent boosting in the rolling window against the duty cap";
  const runBoostVal = node("b", "sob-boost-val", "boost \u2014");
  runBoost.appendChild(runBoostVal);
  const runLoop = node("div", "sob-kpm sob-loop");
  runLoop.title = "Endless loop: rejoin count and what the bot is doing now";
  const runLoopVal = node("b", "sob-loop-val", "loop 0 \u00b7 off");
  runLoop.appendChild(runLoopVal);
  const runFps = node("div", "sob-kpm sob-fpsrow");
  runFps.title = "Live frame rate from requestAnimationFrame and the sustained-low lag guard";
  const runFpsVal = node("b", "sob-fpsrow-val", "fps \u2014 \u00b7 waiting");
  runFps.appendChild(runFpsVal);
  const runTilt = node("div", "sob-kpm sob-tilt");
  runTilt.title = "Tilt guard: short runs in a row against the limit; at the limit full auto stops";
  const runTiltVal = node("b", "sob-tilt-val", "tilt \u2014");
  runTilt.appendChild(runTiltVal);
  const runPace = node("div", "sob-kpm sob-pace");
  runPace.title = "Current run length against the best saved run at the same time";
  const runPaceVal = node("b", "sob-pace-val", "pace \u2014");
  runPace.appendChild(runPaceVal);
  const runBudget = node("div", "sob-kpm sob-budget");
  runBudget.title = "Daily play budget left today; the autopilot stops when it runs out";
  const runBudgetVal = node("b", "sob-budget-val", "budget \u2014");
  runBudget.appendChild(runBudgetVal);
  const sessCard = node("div", "sob-sesscard");
  sessCard.title = "Session summary: runs, best run, time on this page, kills, mean length, session peak length, loop count, average time per run and the change against the previous run";
  const sessCardVal = node("b", "sob-sesscard-val", "session \u2014");
  sessCard.appendChild(sessCardVal);
  const sessCopy = node("button", "sob-mini sob-sesscopy", "copy");
  sessCopy.type = "button";
  sessCopy.title = "Copy this session summary as one line for the clipboard";
  sessCard.appendChild(sessCopy);
  sessCopy.addEventListener("click", function () {
    const line = sessionClipText(sessionSummary(S.runsLog, S, Date.now()));
    if (!line) {
      flashSaved("no session to copy");
      return;
    }
    copySummary(line);
  });
  runClear.addEventListener("click", function () {
    S.runs = 0;
    S.lastRun = 0;
    S.bestRun = 0;
    S.lastRunMs = 0;
    S.killSession = 0;
    S.goalKillBase = 0;
    paint();
    flashSaved();
  });

  const lbSec = node("div", "sob-sec", "leaderboard");
  const lbBox = node("div", "sob-lb");
  const lbLine = node("div", "sob-lb-line", "leaderboard \u2014 no data");
  lbLine.title = "Live top players from the game leaderboard";
  let lbSig = "";

  // Lifetime totals and the last ten runs survive reloads; the session cells
  // above stay per page load, these two cards are the long memory.
  const lifeSec = node("div", "sob-sec", "lifetime");
  const lifeClear = node("button", "sob-mini", "reset lifetime");
  lifeClear.type = "button";
  lifeClear.title = "Clear the lifetime best, total runs and total play time";
  lifeSec.appendChild(lifeClear);
  const lifeBox = node("div", "sob-life");
  function lifeCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    lifeBox.appendChild(cell);
    return b;
  }
  const lifeBest = lifeCell("best ever");
  const lifeRuns = lifeCell("total runs");
  const lifeTime = lifeCell("played");
  const lifeKills = lifeCell("kills");
  lifeKills.parentNode.title = "Enemies that crashed into your body across page loads";
  const lifeChamp = node("div", "sob-champ-line", "champion wins \u2014");
  lifeChamp.title = "Champion screens seen across page loads";
  lifeSec.appendChild(lifeChamp);
  lifeClear.addEventListener("click", function () {
    S.life = emptyLife();
    writeLife();
    S.pace = null;
    writePace(null);
    S.champ = emptyChamp();
    writeChamp();
    paint();
    flashSaved();
  });

  const histSec = node("div", "sob-sec", "run history");
  const histClear = node("button", "sob-mini", "clear history");
  histClear.type = "button";
  histClear.title = "Clear the last runs kept across reloads";
  histSec.appendChild(histClear);
  const histCsv = node("button", "sob-mini", "export csv");
  histCsv.type = "button";
  histCsv.title = "Download the saved runs as CSV: cause, time, length, peak, duration";
  histSec.appendChild(histCsv);
  histCsv.addEventListener("click", function () {
    const ok = downloadText("slither-runs-" + dayKey() + ".csv", runsCsv(S.runsLog), "text/csv");
    flashSaved(ok ? "exported" : "no export");
  });
  const histBars = node("div", "sob-runbars");
  const histLine = node("div", "sob-runline", "last \u2014");
  const histBox = node("div", "sob-hist");
  const histFilters = node("div", "sob-filters");
  const histFilterDefs = ["all", "wall", "enemy", "menu"];
  let histFilter = "all";
  const histFilterBtns = [];
  histFilterDefs.forEach(function (name) {
    const b = node("button", "sob-filter" + (name === "all" ? " on" : ""), name);
    b.type = "button";
    b.setAttribute("data-filter", name);
    b.setAttribute("aria-pressed", name === "all" ? "true" : "false");
    b.title = name === "all" ? "Show every saved run" : "Show only runs ended by " + name;
    b.addEventListener("click", function () {
      histFilter = name;
      paintHist();
    });
    histFilters.appendChild(b);
    histFilterBtns.push({ name: name, btn: b });
  });

  // Insights card: aggregate of the saved runs and an export of the same data.
  const insSec = node("div", "sob-sec", "insights");
  const insJson = node("button", "sob-mini", "export json");
  insJson.type = "button";
  insJson.title = "Download the saved lifetime, daily totals and runs as JSON";
  insSec.appendChild(insJson);
  const insCopy = node("button", "sob-mini", "copy summary");
  insCopy.type = "button";
  insCopy.title = "Copy a one-line summary of your saved stats";
  insSec.appendChild(insCopy);
  const insDays = node("button", "sob-mini", "export days");
  insDays.type = "button";
  insDays.title = "Download the saved daily totals as CSV: date, runs, best, time, kills and last run";
  insSec.appendChild(insDays);
  insCopy.addEventListener("click", function () {
    copySummary(statsLine(S.runsLog, S.life, S.daily, Date.now()));
  });
  const insBox = node("div", "sob-insight");
  function insCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "—");
    cell.appendChild(b);
    insBox.appendChild(cell);
    return b;
  }
  const insAvgLen = insCell("avg length");
  const insAvgTime = insCell("avg time");
  const insTrend = insCell("trend");
  const insFocus = node("div", "sob-focus", "focus —");
  insFocus.title = "What ends most of your saved runs, with the setting to adjust";
  // Weekly recap card: the saved daily totals of the last seven local days.
  const weekSec = node("div", "sob-sec", "weekly recap");
  const weekCopy = node("button", "sob-mini", "copy recap");
  weekCopy.type = "button";
  weekCopy.title = "Copy a one-line recap of the last seven days";
  weekSec.appendChild(weekCopy);
  const weekBox = node("div", "sob-week");
  function weekCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    weekBox.appendChild(cell);
    return b;
  }
  const weekPlayed = weekCell("days");
  const weekRuns = weekCell("runs");
  const weekBest = weekCell("best day");
  const weekStreak = weekCell("streak");
  const weekLine = node("div", "sob-focus sob-week-line", "week \u2014");
  weekLine.title = "Last seven local days from the saved daily totals";
  const weekKills = node("div", "sob-focus sob-week-kills", "week kills 0");
  weekKills.title = "Kills in the last seven local days from the saved daily totals";
  const weekDeltaChip = node("span", "sob-week-delta flat");
  weekDeltaChip.title = "Runs, time and best length this week against the seven local days before";
  const weekDeltaArrow = node("span", "sob-delta-arrow", "\u2192");
  weekDeltaChip.appendChild(weekDeltaArrow);
  const weekDeltaText = node("span", "sob-delta-text", "vs last week \u2014 no earlier week yet");
  weekDeltaChip.appendChild(weekDeltaText);
  weekCopy.addEventListener("click", function () {
    copySummary(weekRecapLine(weekRecap(S.daily, dayStamp(Date.now()))));
  });
  insJson.addEventListener("click", function () {
    const ok = downloadText("slither-stats-" + dayKey() + ".json", statsJson(S.runsLog, S.life, S.daily, Date.now()), "application/json");
    flashSaved(ok ? "exported" : "no export");
  });
  insDays.addEventListener("click", function () {
    const ok = downloadText("slither-days-" + dayKey() + ".csv", daysCsv(S.daily), "text/csv");
    flashSaved(ok ? "exported" : "no export");
  });

  // 6.31.0: records card over the saved runs: how many times a run beat every
  // run saved before it, the last record's length and jump over the average,
  // how many runs came since and the longest gap between two records.
  const recSec = node("div", "sob-sec", "records");
  const recBox = node("div", "sob-records");
  function recCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    recBox.appendChild(cell);
    return b;
  }
  const recCount = recCell("records");
  const recLast = recCell("last best");
  const recSince = recCell("since");
  const recGap = recCell("longest gap");
  const recLine = node("div", "sob-focus sob-records-line", "records \u2014 no new best yet");
  recLine.title = "Runs that beat every saved run before them (last ten saved runs)";
  const recBars = node("div", "sob-runbars sob-recbars");
  const last14Strip = node("div", "sob-lastbars");
  const last14Line = node("div", "sob-focus sob-last14-line", "last 14 days \u2014 no runs");
  last14Line.title = "Best run per day over the last fourteen days (bars: best, hover for day and runs)";

  // Health card: measured frame rate and local probe latency, no invented numbers.
  const healthSec = node("div", "sob-sec", "health");
  const healthReset = node("button", "sob-mini", "reset health");
  healthReset.type = "button";
  healthReset.title = "Clear the rolling frame-rate and ping samples";
  healthSec.appendChild(healthReset);
  const healthBox = node("div", "sob-health");
  function healthCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    healthBox.appendChild(cell);
    return b;
  }
  // Steer trace card: why the last plan picked its heading, how many candidates
  // were scored or rejected, and the recent reason mix. All local and honest.
  const traceSec = node("div", "sob-sec", "steer trace");
  const traceReset = node("button", "sob-mini", "reset trace");
  traceReset.type = "button";
  traceReset.title = "Clear the recent steering decision mix";
  traceSec.appendChild(traceReset);
  const traceBox = node("div", "sob-trace");
  const traceWhy = node("div", "sob-trace-why", "why \u2014");
  const traceMixLine = node("div", "sob-trace-mix", "recent \u2014");
  function traceCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    traceBox.appendChild(cell);
    return b;
  }
  const trMargin = traceCell("margin");
  const trDanger = traceCell("danger");
  const trScored = traceCell("scored");
  const trReward = traceCell("reward");
  traceReset.addEventListener("click", function () {
    resetTrace();
    paintTrace();
    flashSaved();
  });
  const hFpsAvg = healthCell("fps avg");
  const hFpsMin = healthCell("fps min");
  const hPingAvg = healthCell("ping avg");
  const hPingMax = healthCell("ping max");
  const healthLine = node("div", "sob-hstatus", "health waiting");
  healthReset.addEventListener("click", function () {
    S.fpsLog = [];
    S.pingLog = [];
    S.pingMiss = 0;
    S.pingTries = 0;
    paintHealth();
    flashSaved();
  });
  histClear.addEventListener("click", function () {
    S.runsLog = [];
    histFilter = "all";
    writeRuns();
    paint();
    flashSaved();
  });
  // Death causes across every saved run: which wall, enemy or menu ends the
  // most lives. Lifetime totals keep the numbers; this line explains them.
  const lifeCauses = node("div", "sob-causes", "causes \u2014");
  lifeCauses.title = "Lifetime runs by what ended them: wall, enemy or menu";

  // Today card: three saved goals with flat bars and seven real daily columns.
  const daySec = node("div", "sob-sec", "today");
  const dayReset = node("button", "sob-mini", "reset today");
  dayReset.type = "button";
  dayReset.title = "Clear today's runs, best and play time from the daily card";
  daySec.appendChild(dayReset);
  const goalsBox = node("div", "sob-goals");
  function goalRow(name, parent) {
    const el = node("div", "sob-goal");
    el.setAttribute("data-goal", name);
    const label = node("i", "", name);
    const value = node("b", "", "0");
    const track = node("span", "sob-track");
    const fill = node("em", "");
    track.appendChild(fill);
    el.appendChild(label);
    el.appendChild(track);
    el.appendChild(value);
    (parent || goalsBox).appendChild(el);
    return { el: el, value: value, fill: fill };
  }
  const goalRunsRow = goalRow("runs");
  const goalBestRow = goalRow("best");
  const goalMinRow = goalRow("play");
  // Daily kills goal: its own small box under the three goal rows, so the
  // pinned three-row goals box keeps its shape.
  const goalKillsBox = node("div", "sob-goals sob-goals-kills");
  goalKillsBox.title = "Daily kills goal: kills today against the daily kills slider";
  const goalKillsRow = goalRow("kills", goalKillsBox);
  const dayKills = node("div", "sob-daykills", "today kills 0");
  dayKills.title = "Kills today and kills per minute of play today";
  const dayBars = node("div", "sob-bars");
  dayBars.title = "Last seven days by local date: bar height is runs against the daily runs goal";
  const dayCols = [];
  for (let i = 0; i < 7; i += 1) {
    const col = node("span", "sob-bday");
    const bar = node("em", "");
    const lab = node("u", "", "");
    col.appendChild(bar);
    col.appendChild(lab);
    dayBars.appendChild(col);
    dayCols.push({ col: col, bar: bar, lab: lab });
  }
  dayReset.addEventListener("click", function () {
    const d = readDaily();
    delete d.days[dayStamp(Date.now())];
    S.daily = d;
    writeDaily();
    paintDaily();
    paint();
    flashSaved();
  });

  // Session goal card: time or length target with editable number input.
  const sessGoalSec = node("div", "sob-sec", "session goal");
  const sessGoalReset = node("button", "sob-mini", "reset goal");
  sessGoalReset.type = "button";
  sessGoalReset.title = "Clear progress and arm the session goal again";
  sessGoalSec.appendChild(sessGoalReset);
  const sessGoalBox = node("div", "sob-sgoal");
  sessGoalBox.setAttribute("data-mode", CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length");
  sessGoalBox.setAttribute("data-current", "0");
  sessGoalBox.setAttribute("data-target", "5000");
  sessGoalBox.setAttribute("data-progress", "0");
  sessGoalBox.setAttribute("data-reached", "false");
  const sessGoalTop = node("div", "sob-sgoal-top");
  const sessGoalModes = node("div", "sob-sgoal-modes");
  const sessGoalModeBtns = {};
  ["length", "time", "kills"].forEach(function (mode) {
    const b = node("button", "sob-sgoal-mode", mode);
    b.type = "button";
    b.setAttribute("data-mode", mode);
    b.setAttribute("aria-pressed", "false");
    b.title = mode === "time" ? "Session goal measured in minutes" : mode === "kills" ? "Session goal measured in kills this session" : "Session goal measured in peak length";
    b.addEventListener("click", function () {
      if (CFG.goalMode === mode) return;
      CFG.goalMode = mode;
      CFG.preset = "custom";
      saveCfg();
      resetGoalState();
      syncPanel();
      flashSaved();
      paint();
    });
    sessGoalModes.appendChild(b);
    sessGoalModeBtns[mode] = b;
  });
  sessGoalTop.appendChild(sessGoalModes);
  const sessGoalEdit = node("label", "sob-sgoal-edit");
  const sessGoalInput = document.createElement("input");
  sessGoalInput.type = "number";
  sessGoalInput.className = "sob-sgoal-input";
  sessGoalInput.setAttribute("aria-label", "Session goal target");
  sessGoalInput.value = String(CFG.goalMode === "time" ? CFG.goalTimeMin : CFG.goalMode === "kills" ? CFG.goalKills : CFG.goalLen);
  function applyGoalInput() {
    const raw = parseFloat(sessGoalInput.value);
    if (CFG.goalMode === "time") {
      CFG.goalTimeMin = clamp(Number.isFinite(raw) ? Math.round(raw) : DEFAULTS.goalTimeMin, 1, 240);
    } else if (CFG.goalMode === "kills") {
      CFG.goalKills = clamp(Number.isFinite(raw) ? Math.round(raw) : DEFAULTS.goalKills, 1, 50);
    } else {
      CFG.goalLen = Math.round(clamp(Number.isFinite(raw) ? raw : DEFAULTS.goalLen, 500, 100000) / 100) * 100;
    }
    CFG.preset = "custom";
    saveCfg();
    resetGoalState();
    syncPanel();
    flashSaved();
    paint();
  }
  sessGoalInput.addEventListener("change", applyGoalInput);
  sessGoalInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      applyGoalInput();
    }
  });
  const sessGoalUnit = node("span", "sob-sgoal-unit", "length");
  sessGoalEdit.appendChild(sessGoalInput);
  sessGoalEdit.appendChild(sessGoalUnit);
  sessGoalTop.appendChild(sessGoalEdit);
  const sessGoalRowEl = node("div", "sob-sgoal-row");
  const sessGoalTrack = node("span", "sob-track");
  const sessGoalFill = node("em", "");
  sessGoalTrack.appendChild(sessGoalFill);
  const sessGoalVal = node("b", "sob-sgoal-val", "0 / 5,000");
  sessGoalRowEl.appendChild(sessGoalTrack);
  sessGoalRowEl.appendChild(sessGoalVal);
  const sessGoalNote = node("div", "sob-sgoal-note", "one alert per goal \u00b7 resets on reload");
  const sessGoalEta = node("div", "sob-sgoal-eta", "eta \u2014");
  const sessGoalHist = node("div", "sob-sgoal-hist", "done 0");
  sessGoalBox.appendChild(sessGoalTop);
  sessGoalBox.appendChild(sessGoalRowEl);
  sessGoalBox.appendChild(sessGoalEta);
  sessGoalBox.appendChild(sessGoalHist);
  sessGoalBox.appendChild(sessGoalNote);
  sessGoalReset.addEventListener("click", function () {
    resetGoalState();
    syncPanel();
    flashSaved();
    paint();
  });

  const tuneSec = node("div", "sob-sec", "tuning");
  const sCaution = slider("careful", 0.6, 1.7, 0.05, () => CFG.caution, (v) => (CFG.caution = v), (v) => v.toFixed(2));
  const sLook = slider("look ahead", 300, 800, 20, () => CFG.horizonMs, (v) => (CFG.horizonMs = v), (v) => v + " ms");
  const sWakeWait = slider("wake wait", 0.4, 1.8, 0.1, () => CFG.human.respawnMax / 1000, (v) => { CFG.human.respawnMax = Math.round(v * 1000); CFG.human.respawnMin = Math.max(100, Math.round(v * 1000 * 0.22)); }, (v) => v.toFixed(1) + " s");
  sWakeWait.title = "Longest wait after spawn before the bot starts to move; the short wait is about a fifth of it";
  const sTurn = slider("turn cost", 0.5, 6, 0.1, () => CFG.turnW, (v) => (CFG.turnW = v), (v) => v.toFixed(1));
  const sClear = slider("clearance", 0, 240, 1, () => CFG.padExtra, (v) => (CFG.padExtra = v), (v) => "+" + Math.round(v) + " px");
  sClear.title = "Extra pad around the head in the body and wall model; the turn radius still wins when it is larger";
  const sZoom = slider("zoom", 0.5, 1.5, 0.05, () => CFG.zoom, (v) => (CFG.zoom = v), (v) => v.toFixed(2) + "x", true);
  sZoom.title = "Game view zoom: 1.00x is the game default; lower sees more, higher sees closer";
  const sUiScale = slider("ui scale", 0.8, 1.4, 0.05, () => CFG.uiScale, (v) => (CFG.uiScale = v), (v) => v.toFixed(2) + "x", true);
  sUiScale.title = "Scale the panel, HUD and stats strip: 1.00x is normal; lower fits small screens";
  const sMinimapSize = slider("minimap size", 100, 220, 10, () => CFG.minimapSize, (v) => (CFG.minimapSize = Math.round(v)), (v) => Math.round(v) + " px", true);
  sMinimapSize.title = "Minimap size in pixels: 140 is the default; bigger shows more detail";
  const sRadarRange = slider("radar range", 400, 1800, 100, () => CFG.senseRadius, (v) => (CFG.senseRadius = Math.round(v)), (v) => Math.round(v) + " px");
  sRadarRange.title = "Radar span and food sense range in pixels: bigger sees more, smaller sees closer";
  const rWheel = checkRow("wheel zoom", () => CFG.wheelZoom !== false, (v) => (CFG.wheelZoom = v));
  rWheel.title = "Use the mouse wheel over the game to change the view zoom; z / x / c also work";
  const rSmooth = checkRow("smooth zoom", () => CFG.smoothZoom !== false, (v) => (CFG.smoothZoom = v));
  rSmooth.title = "Glide the zoom to the new level instead of jumping";
  const zoomReset = node("button", "sob-mini", "reset zoom");
  zoomReset.type = "button";
  zoomReset.title = "Set the view zoom back to 1.00x";
  zoomReset.addEventListener("click", function () {
    resetZoom();
  });
  tuneSec.appendChild(zoomReset);
  const sBoostGap = slider("boost gap", 100, 600, 10, () => CFG.boostSafe, (v) => (CFG.boostSafe = v), (v) => Math.round(v) + " px");
  sBoostGap.title = "Nearest enemy head distance below which boost guard holds a boost back";
  const sBoostDuty = slider("boost duty", 5, 100, 1, () => CFG.boostDuty * 100, (v) => (CFG.boostDuty = v / 100), (v) => Math.round(v) + "%");
  sBoostDuty.title = "Share of the boost window the boost may run";
  const sBoostMin = slider("boost min size", 0, 2000, 10, () => CFG.boostMinSize, (v) => (CFG.boostMinSize = v), (v) => commas(Math.round(v)));
  sBoostMin.title = "Smallest length that may boost";
  const sSoundVol = slider("cue volume", 0, 100, 5, () => CFG.soundVol * 100, (v) => (CFG.soundVol = v / 100), (v) => Math.round(v) + "%");
  sSoundVol.title = "Volume of the sound cues";
  const sWarn = slider("danger distance", 100, 600, 10, () => CFG.warnDist, (v) => (CFG.warnDist = v), (v) => Math.round(v) + " px");
  sWarn.title = "Nearest enemy head distance that turns on the danger badge, radar ring and diagnostics pill";
  const sGoalRuns = slider("daily runs", 1, 50, 1, () => CFG.goalRuns, (v) => (CFG.goalRuns = v), (v) => String(Math.round(v)));
  const sGoalBest = slider("daily best", 1000, 100000, 1000, () => CFG.goalBest, (v) => (CFG.goalBest = v), (v) => commas(v));
  const sGoalMin = slider("daily minutes", 5, 240, 5, () => CFG.goalMin, (v) => (CFG.goalMin = v), (v) => Math.round(v) + "m");
  const sGoalDayKills = slider("daily kills", 1, 50, 1, () => CFG.goalDayKills, (v) => (CFG.goalDayKills = Math.round(v)), (v) => String(Math.round(v)));
  sGoalDayKills.title = "Kills today that fill the daily kills goal bar";
  const sDayBudget = slider("daily budget", 0, 240, 1, () => dailyBudgetMin(), (v) => setDailyBudget(v), (v) => (v > 0 ? Math.round(v) + "m" : "auto"));
  sDayBudget.title = "Play time limit for today in minutes; the bot stops when it runs out. Auto picks a random limit between 55 and 140 minutes";

  const rCircle = checkRow("circle prey", () => CFG.encircle, (v) => (CFG.encircle = v));
  const sKill = slider("kill weight", 0, 40, 1, () => CFG.killW, (v) => (CFG.killW = v), (v) => String(Math.round(v)));
  const sHot = slider("hotspot", 0, 50, 1, () => CFG.hotW, (v) => (CFG.hotW = v), (v) => String(Math.round(v)));

  const resetBtn = node("button", "sob-btn ghost", "reset defaults");
  resetBtn.type = "button";
  resetBtn.style.marginTop = "10px";
  resetBtn.style.width = "calc(50% - 5px)";
  const resetPanel = node("button", "sob-btn ghost", "reset panel");
  resetPanel.type = "button";
  resetPanel.title = "Dock the panel back to the top right corner";
  resetPanel.style.marginTop = "10px";
  resetPanel.style.width = "calc(50% - 5px)";
  resetPanel.style.marginLeft = "10px";

  // Config card: export writes the settings JSON into the box (and tries the
  // clipboard), import applies whatever JSON sits in the box.
  const cfgSec = node("div", "sob-sec", "config");
  const cfgExport = node("button", "sob-mini", "export");
  cfgExport.type = "button";
  cfgExport.title = "Show the current settings as JSON and try to copy them";
  const cfgImport = node("button", "sob-mini", "import");
  cfgImport.type = "button";
  cfgImport.title = "Load the settings or backup JSON in the box";
  const cfgDownload = node("button", "sob-mini", "download");
  cfgDownload.type = "button";
  cfgDownload.title = "Save the settings as a slither-config.json file";
  const cfgBackup = node("button", "sob-mini", "backup");
  cfgBackup.type = "button";
  cfgBackup.title = "Save all data as a slither-backup.json file: settings, runs, daily totals, names and servers";
  const cfgRestore = node("button", "sob-mini", "restore");
  cfgRestore.type = "button";
  cfgRestore.title = "Load the backup JSON in the box and put all data back";
  const cfgLoad = node("button", "sob-mini", "load file");
  cfgLoad.type = "button";
  cfgLoad.title = "Read a config or backup JSON file into the box";
  const cfgFile = document.createElement("input");
  cfgFile.type = "file";
  cfgFile.className = "sob-file";
  cfgFile.accept = ".json,application/json";
  cfgFile.style.display = "none";
  cfgFile.setAttribute("aria-label", "Load config or backup file");
  const cfgRow = node("div", "sob-cfg-row");
  cfgRow.appendChild(cfgBackup);
  cfgRow.appendChild(cfgRestore);
  cfgRow.appendChild(cfgLoad);
  cfgSec.appendChild(cfgExport);
  cfgSec.appendChild(cfgImport);
  cfgSec.appendChild(cfgDownload);
  cfgSec.appendChild(cfgRow);
  cfgSec.appendChild(cfgFile);
  const cfgIo = document.createElement("textarea");
  cfgIo.className = "sob-io";
  cfgIo.rows = 3;
  cfgIo.spellcheck = false;
  cfgIo.placeholder = "config or backup json";
  cfgIo.setAttribute("aria-label", "Config JSON");
  let restoreArmed = false;
  let restoreTimer = 0;
  function disarmRestore() {
    restoreArmed = false;
    cfgRestore.textContent = "restore";
    cfgRestore.className = "sob-mini";
    clearTimeout(restoreTimer);
  }
  function armRestore() {
    restoreArmed = true;
    cfgRestore.textContent = "press again";
    cfgRestore.className = "sob-mini on";
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(disarmRestore, 4000);
  }
  function loadFileText(text) {
    const raw = String(text == null ? "" : text).trim();
    if (!raw) return "bad file";
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return "bad file";
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "bad file";
    cfgIo.value = raw;
    if (isBackup(parsed)) {
      armRestore();
      return "file loaded \u00b7 press restore";
    }
    disarmRestore();
    return "file loaded \u00b7 press import";
  }
  cfgIo.addEventListener("input", function () {
    if (restoreArmed) disarmRestore();
  });
  cfgExport.addEventListener("click", function () {
    cfgIo.value = exportCfg();
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cfgIo.value).catch(function () {});
      }
    } catch (e) {}
    flashSaved("copied");
  });
  cfgImport.addEventListener("click", function () {
    let parsed = null;
    try {
      parsed = JSON.parse(cfgIo.value);
    } catch (e) {}
    if (isBackup(parsed)) {
      flashSaved("use restore");
      return;
    }
    if (importCfg(cfgIo.value)) {
      pickOpen = false;
      syncPanel();
      panelTab = normTab(CFG.tab);
      applyTheme();
      applyVisibility();
      clearSearch();
      paint();
      flashSaved("saved");
    } else {
      flashSaved("bad config");
    }
  });
  cfgDownload.addEventListener("click", function () {
    const ok = downloadText("slither-config.json", exportCfg(), "application/json");
    flashSaved(ok ? "config saved" : "no download");
  });
  cfgBackup.addEventListener("click", function () {
    disarmRestore();
    cfgIo.value = backupText();
    const ok = downloadText("slither-backup.json", cfgIo.value, "application/json");
    flashSaved(ok ? "backup saved" : "no download");
  });
  cfgLoad.addEventListener("click", function () {
    try { cfgFile.value = ""; } catch (e) {}
    if (typeof cfgFile.click === "function") cfgFile.click();
  });
  cfgFile.addEventListener("change", function () {
    const f = cfgFile.files && cfgFile.files[0];
    if (!f) return;
    const done = function (text) {
      flashSaved(loadFileText(text));
      try { cfgFile.value = ""; } catch (e) {}
    };
    if (typeof f.text === "function") {
      f.text().then(done).catch(function () { flashSaved("bad file"); });
    } else if (typeof FileReader === "function") {
      const fr = new FileReader();
      fr.onload = function () { done(fr.result); };
      fr.onerror = function () { flashSaved("bad file"); };
      fr.readAsText(f);
    } else {
      flashSaved("bad file");
    }
  });
  cfgRestore.addEventListener("click", function () {
    if (!restoreArmed) {
      armRestore();
      flashSaved("press again to restore");
      return;
    }
    disarmRestore();
    if (restoreData(cfgIo.value)) {
      reloadAfterRestore();
      flashSaved("restored");
    } else {
      flashSaved("bad backup");
    }
  });

  const nameSec = node("div", "sob-sec", "name");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "sob-name-input";
  nameInput.placeholder = "player name";
  nameInput.title = "Player name saved for the next load";
  nameInput.value = readName();
  const nameSet = node("button", "sob-mini", "set");
  nameSet.type = "button";
  nameSet.title = "Save this player name and fill the game name box";
  const nameClear = node("button", "sob-mini", "clear");
  nameClear.type = "button";
  nameClear.title = "Forget the saved player name and clear the game name box";
  const nameRow = node("div", "sob-name-row");
  nameRow.appendChild(nameInput);
  nameRow.appendChild(nameSet);
  nameRow.appendChild(nameClear);
  const nameHist = node("div", "sob-name-hist");
  nameRow.appendChild(nameHist);
  function refreshNameHist() {
    const list = readNames();
    if (typeof nameHist.replaceChildren === "function") nameHist.replaceChildren();
    else {
      nameHist.children = [];
      nameHist.innerHTML = "";
    }
    nameHist.style.display = list.length ? "" : "none";
    list.forEach(function (n) {
      const b = node("button", "sob-name-chip", n);
      b.type = "button";
      b.title = "Use saved name " + n;
      b.addEventListener("click", function () {
        nameInput.value = n;
        const s = writeName(n);
        nameInput.value = s;
        applyName();
        syncPanel();
        paint();
        flashSaved("name " + s);
      });
      nameHist.appendChild(b);
    });
  }
  const nameNow = node("div", "sob-name-now", "name \u2014");
  nameNow.title = "Saved player name and the name the game sent on connect";
  nameSet.addEventListener("click", function () {
    const s = writeName(nameInput.value);
    nameInput.value = s;
    applyName();
    syncPanel();
    paint();
    flashSaved(s ? "name saved" : "name cleared");
  });
  nameClear.addEventListener("click", function () {
    clearName();
    nameInput.value = "";
    syncPanel();
    paint();
    flashSaved("name cleared");
  });
  nameInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      nameSet.click();
    }
  });

  const keysSec = node("div", "sob-sec", "keys");
  const keysBox = node("div", "sob-keybox");
  const keyBtns = {};
  const KEY_ROWS = [
    ["log", "log"],
    ["panel", "panel"],
    ["bot", "start/stop"],
    ["boost", "boost"],
    ["stop", "stop now"],
    ["shot", "screenshot"],
    ["zoomIn", "zoom in"],
    ["zoomOut", "zoom out"],
    ["zoomReset", "zoom reset"],
  ];
  let rebindBtn = null;
  function startRebind(action, btn) {
    if (!KEY_DEFAULTS[action]) return;
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    S.rebind = action;
    rebindBtn = btn;
    btn.textContent = "press a key";
    btn.className = "sob-mini sob-key-btn wait";
    flashSaved("press a key");
  }
  function cancelRebind() {
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    S.rebind = "";
    rebindBtn = null;
    syncPanel();
  }
  function finishRebind(key) {
    const action = S.rebind;
    if (!action) return false;
    const k = normKey(key);
    if (!k) {
      cancelRebind();
      flashSaved("bad key");
      return false;
    }
    setKey(action, k);
    S.rebind = "";
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    rebindBtn = null;
    syncPanel();
    paint();
    flashSaved("key " + keyLabel(k));
    return true;
  }
  KEY_ROWS.forEach(function (pair) {
    const action = pair[0];
    const label = pair[1];
    const row = node("div", "sob-key-row");
    row.appendChild(node("span", "", label));
    const b = node("button", "sob-mini sob-key-btn", keyLabel(keyFor(action)));
    b.type = "button";
    b.title = "Click, then press a key to change " + label;
    b.addEventListener("click", function () {
      startRebind(action, b);
    });
    keyBtns[action] = b;
    row.appendChild(b);
    keysBox.appendChild(row);
  });
  const keysReset = node("button", "sob-mini", "reset keys");
  keysReset.type = "button";
  keysReset.title = "Put every key back to its default";
  keysReset.addEventListener("click", function () {
    if (S.rebind) cancelRebind();
    resetKeys();
    syncPanel();
    paint();
    flashSaved("keys reset");
  });
  keysBox.appendChild(keysReset);

  const keysLine = node("div", "sob-focus sob-keys", keysLineText());
  keysLine.title = "Keyboard shortcuts and the mouse wheel zoom";

  const agentLine = node("div", "sob-agent", "");
  const agentDot = node("span", "sob-agent-dot");
  agentDot.setAttribute("aria-hidden", "true");
  const agentText = node("span", "sob-agent-text", "agent: waiting");
  agentLine.appendChild(agentDot);
  agentLine.appendChild(agentText);
  agentLine.title = "Repo agent: last decision, hit rate and blocked actions";
  agentLine.setAttribute("data-agent", "idle");

  const saved = node("div", "sob-saved", "");
  saved.setAttribute("role", "status");
  saved.setAttribute("aria-live", "polite");
  const foot = node("div", "sob-foot");
  foot.innerHTML =
    '<span id="sob-keyhelp"><b>f6</b> log &nbsp; <b>f7</b> panel &nbsp; <b>f8</b> start/stop<br>' +
    '<b>f9</b> boost &nbsp; <b>f10</b> stop now &nbsp; <b>p</b> shot &nbsp; <b>z/x/c</b> zoom</span><br>' +
    '<span id="sob-session">session 0:00</span> &nbsp; ' +
    '<a id="sob-upd" class="sob-upd-pill" data-state="idle" style="display:none" href="https://github.com/' + REPO + '/releases/latest" target="_blank" rel="noopener noreferrer" aria-label="Check for updates on GitHub" title="Check GitHub for a newer version"><span class="sob-upd-dot" aria-hidden="true"></span><span id="sob-upd-label">check update</span></a> ' +
    '<a id="sob-upd-get" class="sob-upd-get" target="_blank" rel="noopener noreferrer" hidden></a>' +
    '<div class="sob-note" id="sob-upd-note"></div>';
  const keyHelp = foot.querySelector ? foot.querySelector("#sob-keyhelp") : null;

  const killSec = node("div", "sob-sec", "kill");
  body.appendChild(mainBtn);
  body.appendChild(pick);
  body.appendChild(seg);
  body.appendChild(assistBtn);
  body.appendChild(diag);
  body.appendChild(tabs);
  body.appendChild(searchRow);
  body.appendChild(playSec);
  body.appendChild(subBoost);
  body.appendChild(rBoost);
  body.appendChild(rBoostGuard);
  body.appendChild(rFarmBoost);
  body.appendChild(subHunt);
  body.appendChild(rHunt);
  body.appendChild(rHuntAssist);
  body.appendChild(rValue);
  body.appendChild(rMoving);
  body.appendChild(subLoop);
  body.appendChild(rFull);
  body.appendChild(sLoopCap);
  body.appendChild(rJoin);
  body.appendChild(sJoinWait);
  body.appendChild(rTilt);
  body.appendChild(sTiltMax);
  body.appendChild(rRestart);
  body.appendChild(rReconnect);
  body.appendChild(rChampion);
  body.appendChild(rChampionMsg);
  body.appendChild(rStopChamp);
  body.appendChild(rBg);
  body.appendChild(rAwake);
  body.appendChild(subSafe);
  body.appendChild(rEdge);
  body.appendChild(rLag);
  body.appendChild(rLow);
  body.appendChild(rAutoLow);
  body.appendChild(rNet);
  body.appendChild(rStuck);
  body.appendChild(rCluster);
  body.appendChild(rShield);
  body.appendChild(rWarn);
  body.appendChild(rSessGoal);
  body.appendChild(rStopGoal);
  body.appendChild(subHud);
  body.appendChild(rHud);
  body.appendChild(rRadar);
  body.appendChild(rMinimap);
  body.appendChild(rStats);
  body.appendChild(rSound);
  body.appendChild(rBreaks);
  body.appendChild(rShot);
  body.appendChild(rShotKill);
  body.appendChild(rShotBest);
  body.appendChild(rShotChampion);
  body.appendChild(rShotGoal);
  body.appendChild(rTabTitle);
  body.appendChild(rCloseWarn);
  body.appendChild(subServer);
  body.appendChild(serverNow);
  body.appendChild(serverFilterRow);
  body.appendChild(serverBox);
  body.appendChild(serverRow);
  body.appendChild(serverSavedRow);
  body.appendChild(serverSavedBox);
  body.appendChild(rBestJoin);
  body.appendChild(rSortPlayers);
  body.appendChild(subSkin);
  body.appendChild(skinNow);
  body.appendChild(skinBtns);
  body.appendChild(skinSetRow);
  body.appendChild(rSkin);
  body.appendChild(subCosmetic);
  body.appendChild(cosmeticNow);
  body.appendChild(cosmeticBtns);
  body.appendChild(rCosmetic);
  body.appendChild(subBg);
  body.appendChild(bgNow);
  body.appendChild(bgBtns);
  body.appendChild(bgPickRow);
  body.appendChild(filterNow);
  body.appendChild(filterBtns);
  body.appendChild(rDeathZones);
  refreshSavedServers();
  body.appendChild(runSec);
  body.appendChild(runBox);
  body.appendChild(runRate);
  body.appendChild(runSurvive);
  body.appendChild(runKpm);
  body.appendChild(runBoost);
  body.appendChild(runLoop);
  body.appendChild(runFps);
  body.appendChild(runTilt);
  body.appendChild(runPace);
  body.appendChild(runBudget);
  body.appendChild(sessCard);
  body.appendChild(lbSec);
  body.appendChild(lbBox);
  body.appendChild(lbLine);
  body.appendChild(daySec);
  body.appendChild(goalsBox);
  body.appendChild(goalKillsBox);
  body.appendChild(dayKills);
  body.appendChild(dayBars);
  body.appendChild(histSec);
  body.appendChild(histBars);
  body.appendChild(histLine);
  body.appendChild(histFilters);
  body.appendChild(histBox);
  body.appendChild(insSec);
  body.appendChild(insBox);
  body.appendChild(insFocus);
  body.appendChild(weekSec);
  body.appendChild(weekBox);
  body.appendChild(weekLine);
  body.appendChild(weekKills);
  body.appendChild(weekDeltaChip);
  body.appendChild(recSec);
  body.appendChild(recBox);
  body.appendChild(recLine);
  body.appendChild(recBars);
  body.appendChild(last14Strip);
  body.appendChild(last14Line);
  body.appendChild(lifeSec);
  body.appendChild(lifeBox);
  body.appendChild(lifeCauses);
  body.appendChild(sessGoalSec);
  body.appendChild(sessGoalBox);
  body.appendChild(tuneSec);
  body.appendChild(sCaution);
  body.appendChild(sLook);
  body.appendChild(sWakeWait);
  body.appendChild(sTurn);
  body.appendChild(sClear);
  body.appendChild(sZoom);
  body.appendChild(sUiScale);
  body.appendChild(sMinimapSize);
  body.appendChild(sRadarRange);
  body.appendChild(rWheel);
  body.appendChild(rSmooth);
  body.appendChild(sBoostGap);
  body.appendChild(sBoostDuty);
  body.appendChild(sBoostMin);
  body.appendChild(sSoundVol);
  body.appendChild(sWarn);
  body.appendChild(sGoalRuns);
  body.appendChild(sGoalBest);
  body.appendChild(sGoalMin);
  body.appendChild(sGoalDayKills);
  body.appendChild(sDayBudget);
  body.appendChild(killSec);
  body.appendChild(rCircle);
  body.appendChild(sKill);
  body.appendChild(sHot);
  body.appendChild(healthSec);
  body.appendChild(healthReset);
  body.appendChild(healthBox);
  body.appendChild(healthLine);
  body.appendChild(traceSec);
  body.appendChild(traceBox);
  body.appendChild(traceWhy);
  body.appendChild(traceMixLine);
  body.appendChild(cfgSec);
  body.appendChild(cfgIo);
  body.appendChild(nameSec);
  body.appendChild(nameRow);
  body.appendChild(nameNow);
  body.appendChild(keysSec);
  body.appendChild(keysBox);
  body.appendChild(keysLine);
  body.appendChild(resetBtn);
  body.appendChild(resetPanel);
  body.appendChild(agentLine);
  body.appendChild(saved);
  body.appendChild(foot);

  // Tab tags: CSS hides nodes from other tabs. The command bar and footer
  // have no tag, so they stay on every tab.
  const TAB_OF = {
    play: [playSec, subBoost, rBoost, rBoostGuard, rFarmBoost, subHunt, rHunt, rHuntAssist, rValue, rMoving, subLoop, rFull, sLoopCap, rJoin, sJoinWait, rTilt, sTiltMax, rRestart, rReconnect, rChampion, rChampionMsg, rStopChamp, rBg, rAwake, subSafe, rEdge, rLag, rLow, rAutoLow, rNet, rStuck, rCluster, rShield, rWarn, rSessGoal, rStopGoal, subHud, rHud, rRadar, rMinimap, rStats, rSound, rBreaks, rShot, rShotKill, rShotBest, rShotChampion, rShotGoal, rTabTitle, rCloseWarn, subServer, serverNow, serverFilterRow, serverBox, serverRow, serverSavedRow, serverSavedBox, rBestJoin, rSortPlayers, subSkin, skinNow, skinBtns, skinSetRow, rSkin, subCosmetic, cosmeticNow, cosmeticBtns, rCosmetic, subBg, bgNow, bgBtns, bgPickRow, filterNow, filterBtns, rDeathZones],
    stats: [runSec, runBox, runRate, runSurvive, runKpm, runBoost, runLoop, runFps, runTilt, runPace, runBudget, sessCard, lbSec, lbBox, lbLine, daySec, goalsBox, goalKillsBox, dayKills, dayBars, histSec, histBars, histLine, histFilters, histBox, insSec, insBox, insFocus, weekSec, weekBox, weekLine, weekKills, weekDeltaChip, recSec, recBox, recLine, recBars, last14Strip, last14Line, lifeSec, lifeBox, lifeCauses, sessGoalSec, sessGoalBox],
    tune: [tuneSec, sCaution, sLook, sWakeWait, sTurn, sClear, sZoom, sUiScale, sMinimapSize, sRadarRange, rWheel, rSmooth, sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills, sDayBudget, killSec, rCircle, sKill, sHot, healthSec, healthReset, healthBox, healthLine, traceSec, traceBox, traceWhy, traceMixLine],
    config: [cfgSec, cfgIo, nameSec, nameRow, nameNow, keysSec, keysBox, keysLine, resetBtn, resetPanel],
  };
  Object.keys(TAB_OF).forEach(function (id) {
    TAB_OF[id].forEach(function (el) {
      if (el && typeof el.setAttribute === "function") el.setAttribute("data-tab", id);
    });
  });

  // Simple mode keeps the essentials (start/stop, presets, diagnostics, session,
  // today goals, weekly recap and the footer). Everything else is marked
  // data-adv and hidden by CSS while the panel is in simple mode.
  [tabs, assistBtn, playSec, subBoost, subHunt, subLoop, subSafe, subHud, subServer, subSkin, subCosmetic, subBg, rBoost, rBoostGuard, rFarmBoost, rHunt, rHuntAssist, rValue, rMoving, rSound, rBreaks, rShot, rShotKill, rShotBest, rShotChampion, rShotGoal, rTabTitle, rCloseWarn, rStats, rHud, rJoin, sJoinWait, rRestart, rChampionMsg, rRadar, rMinimap, rWarn, rSessGoal, rStopGoal, rEdge, rLag, rLow, rAutoLow, rStuck, rCluster, rShield, serverNow, serverFilterRow, serverFilter, serverCount, serverBox, serverRow, serverInput, serverJoin, serverAuto, serverBest, serverSave, serverClearSaved, serverRefresh, serverCopy, serverSavedRow, serverSavedBox, rBestJoin, rSortPlayers, skinNow, skinPrevBtn, skinNextBtn, skinBtns, skinInput, skinSetBtn, skinSetRow, rSkin, cosmeticNow, cosmeticPrevBtn, cosmeticNextBtn, cosmeticNoneBtn, cosmeticBtns, rCosmetic, bgNow, bgBtns, bgBtnMap.game, bgBtnMap.black, bgBtnMap.slate, bgBtnMap.navy, bgBtnMap.moss, bgPickRow, bgPick, filterNow, filterBtns, lbSec, lbBox, lbLine, lifeSec, lifeBox, lifeCauses, sessGoalSec, sessGoalBox, histSec, histBars, histLine, histFilters, histBox, insSec, insBox, insFocus, recSec, recBox, recLine, recBars, healthSec, healthReset, healthBox, healthLine, traceSec, traceBox, traceWhy, traceMixLine, tuneSec, sCaution, sLook, sWakeWait, sTurn, sClear, sZoom, sUiScale, sMinimapSize, sRadarRange, rWheel, rSmooth, sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills, sDayBudget, killSec, rCircle, sKill, sHot, cfgSec, cfgIo, nameSec, nameRow, nameNow, nameInput, nameSet, nameClear, keysSec, keysBox, keysLine, resetBtn, resetPanel].forEach(function (el) {
    if (el && typeof el.setAttribute === "function") el.setAttribute("data-adv", "1");
  });

  panel.appendChild(head);
  panel.appendChild(body);
  (document.body || document.documentElement).appendChild(panel);

  const chip = node("button", "sob sob-chip", "A");
  chip.type = "button";
  chip.setAttribute("aria-label", "Open the panel");
  chip.title = "Open the panel (F7)";
  (document.body || document.documentElement).appendChild(chip);

  /* ---------------- death recap ---------------- */

  // Slide-in summary shown for a few seconds when a life ends. It repeats what
  // the run history keeps, but right in front of the eyes at the moment of death.
  const recap = node("div", "sob sob-recap");
  recap.setAttribute("role", "status");
  recap.setAttribute("aria-live", "polite");
  recap.dataset.open = "false";
  const recapHead = node("div", "sob-recap-head");
  const recapDot = node("span", "sob-dot bad");
  const recapTitle = node("span", "sob-recap-title", "run ended");
  const recapBest = node("span", "sob-recap-best", "new best");
  recapBest.style.display = "none";
  recapHead.appendChild(recapDot);
  recapHead.appendChild(recapTitle);
  recapHead.appendChild(recapBest);
  const recapBox = node("div", "sob-recap-grid");
  function recapCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "—");
    cell.appendChild(b);
    recapBox.appendChild(cell);
    return b;
  }
  const recLen = recapCell("length");
  const recPeak = recapCell("peak");
  const recKills = recapCell("kills");
  const recTime = recapCell("time");
  const recapHint = node("div", "sob-recap-hint", "click to dismiss");
  recap.appendChild(recapHead);
  recap.appendChild(recapBox);
  recap.appendChild(recapHint);
  (document.body || document.documentElement).appendChild(recap);
  let recapTimer = 0;
  function hideRecap() {
    clearTimeout(recapTimer);
    recapTimer = 0;
    recap.className = "sob sob-recap";
    recap.dataset.open = "false";
  }
  function showRecap(rec) {
    const why = CAUSES.indexOf(rec.cause) >= 0 ? rec.cause : "enemy";
    recapTitle.textContent = (why === "menu" ? "ended" : "died") + " · " + why;
    recapBest.style.display = rec.best ? "" : "none";
    recLen.textContent = commas(rec.len);
    recPeak.textContent = commas(rec.peak);
    recKills.textContent = String(rec.kills);
    recTime.textContent = clock(rec.ms);
    recap.dataset.cause = why;
    recap.dataset.open = "true";
    recap.className = "sob sob-recap on";
    clearTimeout(recapTimer);
    recapTimer = setTimeout(hideRecap, 6000);
  }
  recap.addEventListener("click", hideRecap);

  /* ---------------- session goal alert ---------------- */

  goalToast = node("div", "sob sob-goal-alert");
  goalToast.setAttribute("role", "status");
  goalToast.setAttribute("aria-live", "polite");
  goalToast.dataset.open = "false";
  goalToast.appendChild(node("b", "sob-goal-alert-title", "session goal reached"));
  goalToastText = node("span", "sob-goal-alert-text", "");
  goalToast.appendChild(goalToastText);
  goalToast.appendChild(node("i", "sob-goal-alert-hint", "click to dismiss"));
  (document.body || document.documentElement).appendChild(goalToast);
  goalToast.addEventListener("click", hideGoalAlert);

  /* ---------------- stats strip ---------------- */

  const stats = node("div", "sob sob-stats");
  function statCell(label, cls) {
    const cell = node("span", "sob-stat" + (cls ? " " + cls : ""));
    cell.appendChild(node("i", "", label));
    const value = node("b", "", "\u2014");
    cell.appendChild(value);
    stats.appendChild(cell);
    return value;
  }
  const stFps = statCell("fps");
  const stPing = statCell("ping");
  const stLen = statCell("len", "len");
  stLen.parentNode.title = "Current length";
  const stPeak = statCell("peak", "peak");
  stPeak.parentNode.title = "Longest length of this session";
  const stRank = statCell("rank");
  const stHide = node("button", "sob-stats-x", "\u00d7");
  stHide.type = "button";
  stHide.setAttribute("aria-label", "Hide the stats strip");
  stHide.title = "Hide the stats strip";
  stHide.addEventListener("click", function () {
    CFG.stats = false;
    saveCfg();
    syncPanel();
    applyVisibility();
  });
  stats.appendChild(stHide);
  (document.body || document.documentElement).appendChild(stats);

  // Dark first: a fresh install and any saved value that is not known
  // starts in carbon. The header button opens the flat picker.
  function applyTheme() {
    const theme = normTheme(CFG.theme);
    pickAccent.value = normAccent(CFG.accent) || themeAccent(theme);
    [hud, panel, chip, stats].forEach(function (el) {
      el.dataset.theme = theme;
      el.dataset.host = HOST;
    });
    recap.dataset.theme = theme;
    recap.dataset.host = HOST;
    if (goalToast) {
      goalToast.dataset.theme = theme;
      goalToast.dataset.host = HOST;
    }
    const av = accentVars(CFG.accent);
    [hud, panel, chip, stats, recap, goalToast].forEach(function (el) {
      if (!el || !el.style || typeof el.style.setProperty !== "function") return;
      if (av) {
        Object.keys(av).forEach(function (k) {
          el.style.setProperty(k, av[k]);
        });
      } else {
        ["--acc", "--acc-2", "--acc-bg", "--acc-line", "--acc-hover"].forEach(function (k) {
          el.style.removeProperty(k);
        });
      }
    });
    pTheme.textContent = theme;
    pTheme.title = "Pick a theme (current: " + theme + ")";
    pTheme.setAttribute("aria-expanded", String(!!pickOpen));
    THEMES.forEach(function (name) {
      pickBtns[name].className = name === theme ? "on" : "";
      pickBtns[name].setAttribute("aria-pressed", String(name === theme));
    });
    pick.style.display = pickOpen ? "flex" : "none";
    applyMode();
  }

  function applyMode() {
    const mode = normMode(CFG.mode);
    panel.dataset.mode = mode;
    pMode.textContent = mode;
    pMode.title = "Panel mode: " + mode + " (click for " + (mode === "simple" ? "advanced" : "simple") + ")";
    pMode.setAttribute("aria-pressed", String(mode === "advanced"));
    if (mode === "simple") clearSearch();
    setTab(panelTab);
  }

  function checkRow(label, get, set, keepPreset) {
    const row = node("label", "sob-row");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "sob-check";
    box.checked = !!get();
    box.addEventListener("change", function () {
      set(box.checked);
      if (keepPreset === false) CFG.preset = "custom";
      saveCfg();
      syncPanel();
      applyVisibility();
      flashSaved();
    });
    row.appendChild(box);
    row.appendChild(node("span", "sob-lab", label));
    row._box = box;
    return row;
  }

  function slider(label, min, max, step, get, set, fmt, keepPreset) {
    const wrap = node("div", "sob-slider");
    const top = node("div", "top");
    const val = node("span", "val", fmt(get()));
    top.appendChild(node("span", "name", label));
    top.appendChild(val);
    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(get());
    inp.addEventListener("input", function () {
      set(parseFloat(inp.value));
      val.textContent = fmt(get());
      if (!keepPreset) CFG.preset = "custom";
      saveCfg();
      syncPanel();
      flashSaved();
    });
    wrap.appendChild(top);
    wrap.appendChild(inp);
    wrap._input = inp;
    wrap._val = val;
    wrap._fmt = fmt;
    wrap._get = get;
    return wrap;
  }

  let savedTimer = 0;
  function flashSaved(msg) {
    saved.textContent = msg || "saved";
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () {
      saved.textContent = "";
    }, 900);
  }

  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    Object.assign(CFG, p);
    CFG.preset = name;
    saveCfg();
    syncPanel();
    flashSaved();
  }

  function syncPanel() {
    rBoost._box.checked = !!CFG.boost;
    rFull._box.checked = CFG.fullAuto !== false;
    rJoin._box.checked = !!CFG.autoJoin;
    rRestart._box.checked = CFG.autoRestart !== false;
    rReconnect._box.checked = CFG.autoReconnect !== false;
    rChampion._box.checked = CFG.autoChampion !== false;
    rStopChamp._box.checked = CFG.stopChampion === true;
    rBestJoin._box.checked = CFG.autoBestServer === true;
    rSortPlayers._box.checked = CFG.serverSortPlayers === true;
    champMsgInput.value = CFG.championMsg || "";
    rMinimap._box.checked = CFG.minimap !== false;
    rShield._box.checked = CFG.spawnShield !== false;
    rTilt._box.checked = CFG.tiltGuard !== false;
    rBg._box.checked = CFG.bgPlay !== false;
    rAwake._box.checked = CFG.keepAwake === true;
    rNet._box.checked = CFG.netGuard !== false;
    rBoostGuard._box.checked = !!CFG.boostGuard;
    rFarmBoost._box.checked = !!CFG.farmBoost;
    rHunt._box.checked = !!CFG.hunt;
    rHuntAssist._box.checked = !!CFG.huntAssist;
    rValue._box.checked = !!CFG.valueFood;
    rMoving._box.checked = CFG.movingFood !== false;
    rSound._box.checked = !!CFG.sound;
    rBreaks._box.checked = !!CFG.breaks;
    rShot._box.checked = CFG.autoShot === true;
    rShotKill._box.checked = CFG.autoShotKill === true;
    rShotBest._box.checked = CFG.autoShotBest === true;
    rShotChampion._box.checked = CFG.autoShotChampion === true;
    rShotGoal._box.checked = CFG.autoShotGoal === true;
    rTabTitle._box.checked = CFG.tabTitle === true;
    rCloseWarn._box.checked = CFG.closeWarn === true;
    bgNow.textContent = bgLabel(CFG.bg);
    bgPick.value = bgColorValue(CFG.bg) || "#000000";
    bgChoices.forEach(function (name) {
      const on = normBg(CFG.bg) === name;
      bgBtnMap[name].className = "sob-mini" + (on ? " on" : "");
      bgBtnMap[name].setAttribute("aria-pressed", String(on));
    });
    filterNow.textContent = filterLabel(CFG.filter);
    filterChoices.forEach(function (name) {
      const on = normFilter(CFG.filter) === name;
      filterBtnMap[name].className = "sob-mini" + (on ? " on" : "");
      filterBtnMap[name].setAttribute("aria-pressed", String(on));
    });
    rDeathZones._box.checked = CFG.deathZones !== false;
    rSkin._box.checked = CFG.skinRandom === true;
    rCosmetic._box.checked = CFG.cosmeticRandom === true;
    rStats._box.checked = !!CFG.stats;
    rHud._box.checked = CFG.hud !== false;
    rWheel._box.checked = CFG.wheelZoom !== false;
    rSmooth._box.checked = CFG.smoothZoom !== false;
    rRadar._box.checked = !!CFG.radar;
    rWarn._box.checked = !!CFG.warnAlert;
    rSessGoal._box.checked = CFG.sessionGoal !== false;
    rStopGoal._box.checked = CFG.stopAtGoal === true;
    const goalModeNow = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    ["length", "time", "kills"].forEach(function (mode) {
      sessGoalModeBtns[mode].className = "sob-sgoal-mode" + (mode === goalModeNow ? " on" : "");
      sessGoalModeBtns[mode].setAttribute("aria-pressed", String(mode === goalModeNow));
    });
    sessGoalInput.min = goalModeNow === "time" || goalModeNow === "kills" ? "1" : "500";
    sessGoalInput.max = goalModeNow === "time" ? "240" : goalModeNow === "kills" ? "50" : "100000";
    sessGoalInput.step = goalModeNow === "time" || goalModeNow === "kills" ? "1" : "100";
    sessGoalInput.value = String(goalModeNow === "time" ? CFG.goalTimeMin : goalModeNow === "kills" ? CFG.goalKills : CFG.goalLen);
    sessGoalUnit.textContent = goalModeNow === "time" ? "min" : goalModeNow === "kills" ? "kills" : "length";
    rEdge._box.checked = !!CFG.edgeGuard;
    rLag._box.checked = !!CFG.lagGuard;
    rLow._box.checked = CFG.lowGraphics === true;
    rAutoLow._box.checked = CFG.autoLowGraphics === true;
    applyLowGraphics(CFG.lowGraphics, S.lowApplied === true);
    rStuck._box.checked = !!CFG.antiStuck;
    rCluster._box.checked = CFG.clusterFeed !== false;
    rCircle._box.checked = !!CFG.encircle;
    [sCaution, sLook, sTurn, sClear, sKill, sHot].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    [sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    [sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sLoopCap, sZoom].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    sTiltMax._input.value = String(sTiltMax._get());
    sTiltMax._val.textContent = sTiltMax._fmt(sTiltMax._get());
    sUiScale._input.value = String(sUiScale._get());
    sUiScale._val.textContent = sUiScale._fmt(sUiScale._get());
    sMinimapSize._input.value = String(sMinimapSize._get());
    sMinimapSize._val.textContent = sMinimapSize._fmt(sMinimapSize._get());
    [sJoinWait, sWakeWait, sRadarRange, sDayBudget].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    pickAccent.value = normAccent(CFG.accent) || themeAccent(CFG.theme);
    applyUiScale();
    ["safe", "normal", "aggro"].forEach(function (n) {
      segBtns[n].className = CFG.preset === n ? "on" : "";
    });
    assistBtn.textContent = CFG.assist ? "assist on" : "assist off";
    assistBtn.className = "sob-btn " + (CFG.assist ? "armed" : "ghost");
    assistBtn.setAttribute("aria-pressed", String(!!CFG.assist));
    serverNow.textContent = serverNowText();
    refreshNameHist();
    skinNow.textContent = skinLabel();
    keysLine.textContent = keysLineText();
    Object.keys(keyBtns).forEach(function (a) {
      if (S.rebind !== a) keyBtns[a].textContent = keyLabel(keyFor(a));
    });
    if (keyHelp) keyHelp.innerHTML = keyHelpHtml();
  }

  // UI scale: the panel, HUD, stats strip, chip, recap and goal toast share
  // one zoom factor. 1.00 leaves the styles alone; lower fits small screens.
  function applyUiScale() {
    const n = Number(CFG.uiScale);
    const s = Number.isFinite(n) ? Math.round(clamp(n, 0.8, 1.4) * 100) / 100 : 1;
    const v = s === 1 ? "" : String(s);
    [hud, panel, chip, stats, recap, goalToast].forEach(function (el) {
      if (el && el.style) el.style.zoom = v;
    });
    return s;
  }

  function applyVisibility() {
    const show = panel.style.display !== "none";
    panel.style.display = show ? "block" : "none";
    // The HUD has its own switches (hud, radar, minimap, gauges). The stats
    // strip toggle only hides the strip; closing the panel must not hide the
    // live numbers, and the chip is the way back in.
    hud.style.display = CFG.hud !== false ? "block" : "none";
    radar.style.display = CFG.radar ? "block" : "none";
    stats.style.display = CFG.stats ? "flex" : "none";
    chip.style.display = show ? "none" : "flex";
    chip.textContent = CFG.human && CFG.human.stealth ? "\u00b7" : "wraith";
  }

  function togglePanel(force) {
    const show = force !== undefined ? force : panel.style.display === "none";
    panel.style.display = show ? "block" : "none";
    applyVisibility();
  }

  pTheme.addEventListener("click", function () {
    pickOpen = !pickOpen;
    applyTheme();
  });
  pMode.addEventListener("click", function () {
    CFG.mode = normMode(CFG.mode) === "advanced" ? "simple" : "advanced";
    saveCfg();
    applyMode();
    flashSaved();
  });
  pClose.addEventListener("click", function () {
    togglePanel(false);
  });
  chip.addEventListener("click", function () {
    togglePanel(true);
  });

  // Saved panel position: restored at boot, clamped so the header never leaves
  // the viewport, written back when a drag drops the panel.
  let panelPos = readPanelPos();
  function applyPanelPos() {
    if (!panelPos) return;
    const vw = typeof window.innerWidth === "number" ? window.innerWidth : 1280;
    const vh = typeof window.innerHeight === "number" ? window.innerHeight : 800;
    const w = Math.min(panel.offsetWidth || 302, vw);
    const left = clamp(panelPos.left, 0, Math.max(0, vw - w));
    const top = clamp(panelPos.top, 0, Math.max(0, vh - 48));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
    panel.style.right = "auto";
  }
  function resetPanelPos() {
    panelPos = null;
    try { localStorage.removeItem(PANEL_KEY); } catch (e) {}
    if (panel.style) {
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
    }
    return true;
  }

  // After a backup restore: read the settings and stats back from storage and
  // refresh every card, the name box, the saved servers and the panel dock.
  // The run switch stays as it was, so a restore never starts or stops the bot.
  function reloadAfterRestore() {
    const wasEnabled = CFG.enabled;
    Object.assign(CFG, loadCfg());
    sanitizeCfg(CFG);
    CFG.enabled = wasEnabled;
    saveCfg();
    panelTab = normTab(CFG.tab);
    S.runsLog = readRuns();
    S.life = readLife();
    S.champ = readChamp();
    S.daily = readDaily();
    S.pace = readPace();
    const b = readBudget();
    S.budgetLeft = b.cap > 0 ? Math.max(0, b.cap - b.ms - (Number(S.playedMs) || 0)) : 0;
    panelPos = readPanelPos();
    applyPanelPos();
    pickOpen = false;
    clearSearch();
    nameInput.value = readName();
    applyName();
    refreshSavedServers();
    syncPanel();
    applyTheme();
    applyVisibility();
    paint();
    return true;
  }

  let drag = null;
  head.addEventListener("pointerdown", function (e) {
    if (e.target === pClose || e.target === pTheme || e.target === pMode) return;
    const r = panel.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
    try { if (head.setPointerCapture) head.setPointerCapture(e.pointerId); } catch (e2) {}
  });
  head.addEventListener("pointermove", function (e) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (dx || dy) drag.moved = true;
    panel.style.left = drag.left + dx + "px";
    panel.style.top = drag.top + dy + "px";
    panel.style.right = "auto";
  });
  head.addEventListener("pointerup", function () {
    if (drag && drag.moved) {
      const left = parseFloat(panel.style.left);
      const top = parseFloat(panel.style.top);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        panelPos = { left: left, top: top };
        writePanelPos(left, top);
      }
    }
    drag = null;
  });
  head.addEventListener("pointercancel", function () {
    drag = null;
  });
  window.addEventListener("resize", applyPanelPos);

  /* ---------------- paint ---------------- */

  let histSig = "";
  function syncHistFilters() {
    for (let i = 0; i < histFilterBtns.length; i += 1) {
      const f = histFilterBtns[i];
      const on = f.name === histFilter;
      f.btn.className = "sob-filter" + (on ? " on" : "");
      f.btn.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
  function paintHist() {
    const sig = histFilter + "|" + JSON.stringify(S.runsLog);
    if (sig === histSig) return;
    histSig = sig;
    if (typeof histBox.replaceChildren === "function") histBox.replaceChildren();
    else {
      histBox.children = [];
      histBox.innerHTML = "";
    }
    syncHistFilters();
    const tl = runTimeline(S.runsLog);
    if (typeof histBars.replaceChildren === "function") histBars.replaceChildren();
    else {
      histBars.children = [];
      histBars.innerHTML = "";
    }
    histBars.setAttribute("data-count", String(tl.count));
    if (!tl.count) {
      histBars.appendChild(node("div", "sob-rbar-empty", "no runs yet"));
      histLine.textContent = "last 0 runs";
    } else {
      for (let i = 0; i < tl.rows.length; i += 1) {
        const r = tl.rows[i];
        const bar = node("div", "sob-rbar " + r.cause + (r.best ? " best" : ""));
        bar.setAttribute("data-cause", r.cause);
        bar.setAttribute("data-len", String(r.len));
        bar.setAttribute("data-best", String(r.best));
        const when = r.at ? new Date(r.at).toTimeString().slice(0, 5) : "--:--";
        const runKills = Math.max(0, Math.round(Number(r.kills) || 0));
        bar.title = commas(r.len) + " \u00b7 " + r.cause + " \u00b7 " + clock(r.ms) + " \u00b7 " + when + (runKills > 0 ? " \u00b7 " + runKills + " kills" : "");
        bar.setAttribute("data-kills", String(runKills));
        bar.setAttribute("aria-label", "run " + commas(r.len) + " by " + r.cause);
        const fill = node("em", "");
        fill.style.height = r.pct + "%";
        bar.appendChild(fill);
        histBars.appendChild(bar);
      }
      histLine.textContent = "last " + tl.count + " \u00b7 longest " + commas(tl.longest) + " \u00b7 median " + commas(tl.median);
    }
    if (!S.runsLog.length) {
      histBox.appendChild(node("div", "empty", "no runs yet"));
      return;
    }
    const src = S.runsLog.filter(function (r) { return histFilter === "all" || r.cause === histFilter; });
    if (!src.length) {
      histBox.appendChild(node("div", "empty", "no " + histFilter + " runs yet"));
      return;
    }
    for (let i = 0; i < src.length; i += 1) {
      const r = src[i];
      const row = node("div", "row" + (r.cause === "wall" ? " wall" : ""));
      row.appendChild(node("b", "", commas(r.len)));
      row.appendChild(node("span", "", r.cause));
      const when = r.at ? new Date(r.at).toTimeString().slice(0, 5) : "--:--";
      const rowKills = Math.max(0, Math.round(Number(r.kills) || 0));
      row.appendChild(node("em", "", clock(r.ms) + " \u00b7 " + when + (rowKills > 0 ? " \u00b7 " + rowKills + " kills" : "")));
      histBox.appendChild(row);
    }
  }
  function paintInsights() {
    const x = insightsOf(S.runsLog, S.life);
    insAvgLen.textContent = x.count ? commas(Math.round(x.avgLen)) : "\u2014";
    insAvgTime.textContent = x.count ? clock(Math.round(x.avgMs)) : "\u2014";
    insTrend.textContent = formatTrend(x.trend);
    insTrend.className = x.trend == null || x.trend === 0 ? "" : x.trend > 0 ? "up" : "down";
    insBox.setAttribute("data-runs", String(x.count));
    insBox.setAttribute("data-trend", x.trend == null ? "" : String(x.trend));
    insFocus.textContent = x.focus ? "focus " + x.focus + " \u00b7 " + x.tip : "focus \u2014";
    insFocus.setAttribute("data-focus", x.focus || "");
    insFocus.className = "sob-focus" + (x.focus ? " " + x.focus : "");
  }

  function paintRecords() {
    const rec = recordsOf(S.runsLog);
    recCount.textContent = String(rec.count);
    recLast.textContent = rec.last ? commas(rec.last.len) : "\u2014";
    recSince.textContent = rec.last ? (rec.since ? String(rec.since) : "0") : "\u2014";
    recGap.textContent = rec.gap ? String(rec.gap) : "\u2014";
    recBox.setAttribute("data-count", String(rec.count));
    recBox.setAttribute("data-total", String(rec.total));
    recBox.setAttribute("data-last", rec.last ? String(rec.last.len) : "");
    recBox.setAttribute("data-since", String(rec.since));
    recBox.setAttribute("data-gap", String(rec.gap));
    recLine.textContent = recordsLine(rec);
    const runs = Array.isArray(S.runsLog) ? S.runsLog : [];
    if (typeof recBars.replaceChildren === "function") recBars.replaceChildren();
    else recBars.innerHTML = "";
    let painted = 0;
    for (let i = Math.min(runs.length, 10) - 1; i >= 0 && painted < 10; i -= 1) {
      const r = runs[i] || {};
      const len = Math.max(0, Math.round(Number(r.len) || 0));
      const col = node("div", "sob-rb");
      const bar = node("div", "sob-rb-fill");
      bar.style.height = Math.max(4, Math.round(clamp(len / Math.max(1, rec.last ? rec.last.len : len), 0, 1) * 100)) + "%";
      col.appendChild(bar);
      const recIdx = runs.length - 1 - i;
      const isRec = rec.runs.some((x) => x.index === recIdx);
      const recKills = Math.max(0, Math.round(Number(r.kills) || 0));
      col.title = "run " + (runs.length - i) + " \u00b7 " + commas(len) + (recKills > 0 ? " \u00b7 " + recKills + " kills" : "") + (isRec ? " \u00b7 record" : "");
      if (isRec) col.className += " rec";
      recBars.appendChild(col);
      painted += 1;
    }
    paintLast14();
  }

  function paintLast14() {
    if (!last14Strip) return;
    const todayKey = dayStamp(Date.now());
    const openKills = S.runOpen ? Math.max(0, Math.round(Number(S.kills) || 0)) : 0;
    const rows = lastDays(S.daily, todayKey, 14);
    const line = lastDaysLine(rows);
    if (last14Line && last14Line.textContent !== line) last14Line.textContent = line;
    const top = rows.reduce(function (m, r) { return Math.max(m, r && r.best ? r.best : 0); }, 0);
    if (typeof last14Strip.replaceChildren === "function") last14Strip.replaceChildren();
    else last14Strip.innerHTML = "";
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const cell = node("div", "sob-lbar " + (r.last != null ? (r.last >= r.best && r.runs > 0 ? "win" : "loss") : "") + (i === rows.length - 1 ? " rec" : ""));
      const bar = node("i");
      const h = top > 0 && r.best > 0 ? Math.max(8, Math.round(clamp(r.best / top, 0, 1) * 100)) : 0;
      bar.style.height = h + "%";
      cell.appendChild(bar);
      const kills = Math.max(0, Math.round(Number(r.kills) || 0)) + (r.key === todayKey ? openKills : 0);
      cell.title = r.key + " \u00b7 " + (r.runs ? r.runs + " run" + (r.runs === 1 ? "" : "s") + " \u00b7 best " + commas(r.best) + (r.last != null ? " \u00b7 last " + commas(r.last) : "") : "no runs") + (kills > 0 ? " \u00b7 " + kills + " kills" : "");
      cell.setAttribute("data-key", r.key);
      cell.setAttribute("data-runs", String(r.runs));
      cell.setAttribute("data-best", String(r.best));
      cell.setAttribute("data-kills", String(kills));
      last14Strip.appendChild(cell);
    }
    if (last14Strip.setAttribute) {
      last14Strip.setAttribute("data-days", String(rows.length));
      last14Strip.setAttribute("data-played", String(rows.filter(function (r) { return r.runs > 0; }).length));
    }
  }

  function paintWeek() {
    const recap = weekRecap(S.daily, dayStamp(Date.now()));
    weekPlayed.textContent = recap.played + "/7";
    weekRuns.textContent = String(recap.runs);
    weekBest.textContent = recap.bestLen > 0 ? commas(recap.bestLen) : "\u2014";
    weekStreak.textContent = String(recap.streak) + (recap.bestStreak > recap.streak ? " (best " + recap.bestStreak + ")" : "");
    weekLine.textContent = weekRecapLine(recap);
    const openKills = S.runOpen ? Math.max(0, Math.round(Number(S.kills) || 0)) : 0;
    const openMs = S.runOpen ? Math.max(0, now() - S.runStartAt) : 0;
    const weekKillsN = Math.max(0, Math.round(Number(recap.kills) || 0)) + openKills;
    const weekKpm = kpm(weekKillsN, recap.ms + openMs);
    weekKills.textContent = weekKillsN > 0 ? "week kills " + weekKillsN + (weekKpm > 0 ? " \u00b7 " + fmtKpm(weekKpm) + "/min" : "") : "week kills 0";
    weekKills.setAttribute("data-kills", String(weekKillsN));
    weekBox.setAttribute("data-kills", String(weekKillsN));
    weekBox.setAttribute("data-played", String(recap.played));
    weekBox.setAttribute("data-runs", String(recap.runs));
    weekBox.setAttribute("data-best", String(recap.bestLen));
    weekBox.setAttribute("data-streak", String(recap.streak));
    weekBox.setAttribute("data-best-streak", String(recap.bestStreak));
    weekBox.setAttribute("data-best-day", recap.bestDay || "");
    const delta = weekDelta(S.daily, dayStamp(Date.now()));
    const dcls = weekDeltaClass(delta);
    const dkey = dcls + ":" + weekDeltaLine(delta);
    if (weekDeltaChip.getAttribute("data-key") !== dkey) {
      weekDeltaChip.className = "sob-week-delta " + dcls + " pop";
      weekDeltaChip.setAttribute("data-key", dkey);
      weekDeltaChip.setAttribute("data-pop", "1");
    }
    weekDeltaArrow.textContent = dcls === "up" ? "\u2191" : dcls === "down" ? "\u2193" : "\u2192";
    weekDeltaText.textContent = weekDeltaLine(delta);
    weekDeltaChip.setAttribute("data-class", dcls);
    weekDeltaChip.setAttribute("data-diff", String(delta.diffRuns));
    weekDeltaChip.setAttribute("data-pct", delta.pct == null ? "" : String(delta.pct));
    weekDeltaChip.setAttribute("data-now", String(delta.now.runs));
    weekDeltaChip.setAttribute("data-before", String(delta.before.runs));
    weekDeltaChip.setAttribute("data-diff-ms", String(delta.diffMs));
    weekDeltaChip.setAttribute("data-best-now", String((delta.now && delta.now.best) || 0));
    weekDeltaChip.setAttribute("data-best-before", String((delta.before && delta.before.best) || 0));
  }

  function gauge(v) {
    const n = Math.round(clamp(v, 0, 1) * 5);
    return "\u25B0".repeat(n) + "\u25B1".repeat(5 - n);
  }

  // Closest enemy head with a fresh sample: alert only when the reading is
  // recent, so a dead menu frame cannot leave a stale danger badge on screen.
  function nearInfo() {
    const near = S.heads && S.heads.length ? S.heads[0] : null;
    const fresh = !!(near && S.headsAt && now() - S.headsAt < 1500);
    const d = fresh ? near.d : null;
    const on = !!(CFG.warnAlert && d != null && d < CFG.warnDist);
    const closing = on && S.nearRate > 20;
    const level = !on ? "clear" : closing || d < CFG.warnDist * 0.55 ? "bad" : "warn";
    return { on: on, d: d, closing: closing, level: level, rate: S.nearRate || 0 };
  }

  // Accent color from the HUD CSS variables, with a plain fallback for
  // headless runs and pages without computed styles.
  function hudAccent(fallback) {
    try {
      if (typeof window.getComputedStyle === "function") {
        const v = window.getComputedStyle(hud).getPropertyValue("--acc");
        if (v && v.trim()) return v.trim();
      }
    } catch (_) { /* keep the fallback accent */ }
    return fallback || "#3ddc8f";
  }

  function drawSpark() {
    const dpr = window.devicePixelRatio || 1;
    const w = 198;
    const h = 30;
    if (spark.width !== Math.round(w * dpr)) {
      spark.width = Math.round(w * dpr);
      spark.height = Math.round(h * dpr);
    }
    const ctx = spark.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const hist = S.hist;
    if (hist.length < 2) return;

    let min = hist[0];
    let max = hist[0];
    for (let i = 1; i < hist.length; i++) {
      if (hist[i] < min) min = hist[i];
      if (hist[i] > max) max = hist[i];
    }
    const span = Math.max(1, max - min);

    ctx.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const x = (i / (hist.length - 1)) * w;
      const y = h - 3 - ((hist[i] - min) / span) * (h - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const acc = hudAccent("#3ddc8f");
    ctx.strokeStyle = acc;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = acc;
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Threat radar: a small local map around the head. Self is the arrow in the
  // Minimap geometry: the arena wall (a circle of wallRadius around world
  // origin) is fitted into the canvas, you sit at the centre and every enemy
  // or food dot is placed with the same scale. Pure so the placement can be
  // checked without a canvas.
  function minimapView(wallRadius, size) {
    const n = Math.max(40, Number(size) || 140);
    const r = Math.max(8, n / 2 - 6);
    const radius = Math.max(1, Number(wallRadius) || 1);
    return { cx: n / 2, cy: n / 2, r: r, scale: r / radius };
  }
  function minimapPoint(px, py, sx, sy, view) {
    return { x: view.cx + (px - sx) * view.scale, y: view.cy + (py - sy) * view.scale };
  }

  // Session summary: runs, best run, time on this page, kills, the mean
  // length of the saved runs, the highest length reached this session (the
  // open run plus every saved run), the number of rejoins in this page
  // load, plus the average time per run (page time divided by the runs).
  // Empty state reads "session \u2014", never zeros.
  function sessionSummary(log, s, nowMs) {
    const list = Array.isArray(log) ? log : [];
    const src = s || {};
    const runs = Number(src.runs) || 0;
    const best = Number(src.bestRun) || 0;
    const ms = src.sessionStart ? Math.max(0, Number(nowMs) - Number(src.sessionStart)) : 0;
    const kills = Number(src.killSession) || 0;
    const loops = Math.max(0, Math.round(Number(src.loops) || 0));
    let sum = 0;
    let n = 0;
    let peak = Math.max(0, Number(src.peakLen) || 0);
    // 6.42.0 fix: the saved log is newest first (finishRun unshifts), so the
    // two newest runs are the first two valid entries, not the last two. The
    // old loop overwrote last/prev on every entry and reported the two OLDEST
    // runs in the "vs prev" delta.
    let last = 0;
    let prev = 0;
    let gotLast = false;
    let gotPrev = false;
    for (let i = 0; i < list.length; i += 1) {
      const r = list[i];
      if (r && isFinite(r.len)) {
        sum += Number(r.len);
        n += 1;
        peak = Math.max(peak, Number(r.peak) || Number(r.len) || 0);
        if (!gotLast) { last = Math.round(Number(r.len)); gotLast = true; }
        else if (!gotPrev) { prev = Math.round(Number(r.len)); gotPrev = true; }
      }
    }
    const perMs = runs > 0 && ms > 0 ? Math.round(ms / runs) : 0;
    return {
      runs: runs, best: best, ms: isFinite(ms) ? ms : 0, kills: kills,
      avgLen: n ? Math.round(sum / n) : 0, saved: n,
      peak: Math.round(isFinite(peak) ? peak : 0), loops: loops, perMs: perMs,
      last: last, prev: prev,
    };
  }
  // 6.41.0: how the newest saved run compares with the one before it:
  // " \u00b7 +120 vs prev", " \u00b7 -80 vs prev", nothing when one is equal
  // or there are fewer than two runs. Junk never prints a delta.
  function runDeltaText(last, prev) {
    const a = Math.round(Number(last) || 0);
    const b = Math.round(Number(prev) || 0);
    if (!(a > 0) || !(b > 0) || a === b) return "";
    return " \u00b7 " + (a > b ? "+" : "-") + commas(Math.abs(a - b)) + " vs prev";
  }
  function sessionSummaryLine(v) {
    if (!v || (!v.runs && !v.ms && !v.kills)) return "session \u2014";
    return "runs " + v.runs
      + " \u00b7 best " + (v.best ? commas(v.best) : "\u2014")
      + " \u00b7 time " + clock(v.ms)
      + " \u00b7 kills " + v.kills
      + " \u00b7 avg " + (v.avgLen ? commas(v.avgLen) : "\u2014")
      + (v.peak > 0 ? " \u00b7 peak " + commas(v.peak) : "")
      + (v.loops > 0 ? " \u00b7 loops " + v.loops : "")
      + (v.perMs > 0 ? " \u00b7 per run " + clock(v.perMs) : "")
      + runDeltaText(v.last, v.prev);
  }
  // 6.41.0: one plain ASCII line for the clipboard, same fields as the
  // session card. Empty sessions return "" so the button never copies junk.
  function sessionClipText(v) {
    if (!v || !(Number(v.runs) > 0 || Number(v.ms) > 0 || Number(v.kills) > 0)) return "";
    return "slither " + VERSION + " session | runs " + v.runs
      + " | best " + (v.best ? commas(v.best) : "-")
      + " | time " + clock(v.ms)
      + " | kills " + v.kills
      + " | avg " + (v.avgLen ? commas(v.avgLen) : "-")
      + (v.peak > 0 ? " | peak " + commas(v.peak) : "")
      + (v.loops > 0 ? " | loops " + v.loops : "")
      + (v.perMs > 0 ? " | per run " + clock(v.perMs) : "");
  }
  // 6.32.0: per-day best and last run for the last fourteen days. A day with
  // no saved run reads null, so the strip never invents a zero bar.
  function lastDays(daily, todayKey, n) {
    const days = daily && daily.days && typeof daily.days === "object" ? daily.days : {};
    const today = typeof todayKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : dayStamp(Date.now());
    const count = Math.max(1, Math.round(Number(n) || 14));
    const keys = [];
    let cur = today;
    for (let i = 0; i < count; i += 1) {
      keys.push(cur);
      cur = prevDayKey(cur);
    }
    keys.reverse();
    const out = [];
    for (let i = 0; i < keys.length; i += 1) {
      const r = days[keys[i]];
      const best = r && Number.isFinite(Number(r.best)) ? Math.max(0, Math.round(Number(r.best))) : 0;
      const last = r && Number.isFinite(Number(r.last)) ? Math.max(0, Math.round(Number(r.last))) : null;
      const runs = r && Number.isFinite(Number(r.runs)) ? Math.max(0, Math.round(Number(r.runs))) : 0;
      const kills = r && Number.isFinite(Number(r.kills)) ? Math.max(0, Math.round(Number(r.kills))) : 0;
      out.push({ key: keys[i], runs: runs, best: best, last: last, kills: kills });
    }
    return out;
  }
  function lastDaysLine(rows) {
    const list = Array.isArray(rows) ? rows : [];
    let played = 0;
    let best = 0;
    let bestKey = "";
    let sum = 0;
    let n = 0;
    for (let i = 0; i < list.length; i += 1) {
      const r = list[i];
      if (!r || !r.runs) continue;
      played += 1;
      if (r.best > best) {
        best = r.best;
        bestKey = r.key;
      }
      if (r.last != null) {
        sum += r.last;
        n += 1;
      }
    }
    if (!played) return "last 14 days \u2014 no runs";
    return "last 14 days \u00b7 " + played + "/" + list.length + " played \u00b7 best " + commas(best)
      + (bestKey ? " (" + String(bestKey).slice(5) + ")" : "")
      + " \u00b7 avg last " + (n ? commas(Math.round(sum / n)) : "\u2014");
  }

  function drawMinimap() {
    if (CFG.hud === false) return;
    const dpr = window.devicePixelRatio || 1;
    const size = clamp(Math.round(Number(CFG.minimapSize) || 140), 100, 220);
    if (minimap.style) {
      minimap.style.width = size + "px";
      minimap.style.height = size + "px";
    }
    if (minimap.width !== Math.round(size * dpr)) {
      minimap.width = Math.round(size * dpr);
      minimap.height = Math.round(size * dpr);
    }
    const ctx = minimap.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const view = minimapView(wallR(), size);
    const acc = hudAccent("#3ddc8f");
    ctx.save();
    ctx.beginPath();
    ctx.arc(view.cx, view.cy, view.r, 0, Math.PI * 2);
    if (typeof ctx.clip === "function") ctx.clip();
    ctx.strokeStyle = acc;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    const wall = minimapPoint(S.arenaCx || 0, S.arenaCy || 0, S.x, S.y, view);
    ctx.beginPath();
    ctx.arc(wall.x, wall.y, Math.max(2, wallR() * view.scale), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const foods = S.radarFoods || [];
    ctx.fillStyle = acc;
    for (let i = 0; i < foods.length && i < 120; i += 1) {
      const f = foods[i];
      const p = minimapPoint(f.x, f.y, S.x, S.y, view);
      if (f.prey) {
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#e2b13c";
        ctx.fillRect(p.x - 1.4, p.y - 1.4, 2.8, 2.8);
        ctx.fillStyle = acc;
      } else {
        ctx.globalAlpha = 0.35;
        ctx.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6);
      }
    }
    ctx.globalAlpha = 1;
    const heads = S.heads || [];
    for (let i = 0; i < heads.length; i += 1) {
      const e = heads[i];
      const p = minimapPoint(e.x, e.y, S.x, S.y, view);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = e.d < 320 ? "#e2573c" : "#e2b13c";
      ctx.fill();
    }
    // Recent death spots: dim crosses from the dead zone list, so the minimap
    // shows where the last few runs ended. The death zones row turns them off.
    if (CFG.deathZones !== false) {
      const zones = S.deadZones || [];
      const zoneNow = Date.now();
      ctx.save();
      ctx.strokeStyle = "#e2573c";
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < zones.length; i += 1) {
        const z = zones[i];
        if (!z || !isFinite(z.x) || !isFinite(z.y) || (z.until && z.until < zoneNow)) continue;
        const zp = minimapPoint(z.x, z.y, S.x, S.y, view);
        ctx.beginPath();
        ctx.moveTo(zp.x - 2.5, zp.y - 2.5);
        ctx.lineTo(zp.x + 2.5, zp.y + 2.5);
        ctx.moveTo(zp.x + 2.5, zp.y - 2.5);
        ctx.lineTo(zp.x - 2.5, zp.y + 2.5);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Last death spot: a small red cross, the same mark the radar shows.
    if (S.deathSpot && isFinite(S.deathSpot.x) && isFinite(S.deathSpot.y)) {
      const dp = minimapPoint(S.deathSpot.x, S.deathSpot.y, S.x, S.y, view);
      ctx.save();
      ctx.strokeStyle = "#e2573c";
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dp.x - 3.5, dp.y - 3.5);
      ctx.lineTo(dp.x + 3.5, dp.y + 3.5);
      ctx.moveTo(dp.x + 3.5, dp.y - 3.5);
      ctx.lineTo(dp.x - 3.5, dp.y + 3.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(view.cx, view.cy);
    ctx.rotate((S.heading != null ? S.heading : S.cursor) || 0);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-3, 3.4);
    ctx.lineTo(-3, -3.4);
    ctx.closePath();
    ctx.fillStyle = acc;
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // centre turned to the cursor heading, enemies are amber dots that turn red
  // inside 320 px, food is a dim field of pixels. Scale follows senseRadius.
  function drawRadar() {
    if (CFG.hud === false) return;
    const dpr = window.devicePixelRatio || 1;
    const w = radar.clientWidth || 198;
    const h = 104;
    if (radar.width !== Math.round(w * dpr)) {
      radar.width = Math.round(w * dpr);
      radar.height = Math.round(h * dpr);
    }
    const ctx = radar.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const span = Math.max(400, Math.min(1800, CFG.senseRadius || 1100));
    const edge = Math.min(w, h) / 2 - 5;
    const scale = edge / span;
    const acc = hudAccent("#3ddc8f");
    ctx.strokeStyle = acc;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(cx, cy, edge, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Arena wall: a circle around the arena center. It is drawn only when the
    // wall is inside or close to the radar window, in red when close.
    if (isFinite(S.wallDist) && Math.abs(S.wallDist) < span * 1.6) {
      const wx = ((S.arenaCx || 0) - S.x) * scale;
      const wy = ((S.arenaCy || 0) - S.y) * scale;
      const wr = wallR() * scale;
      if (wr > 0 && wr < 6000) {
        ctx.save();
        ctx.strokeStyle = S.wallDist < wallR() * 0.2 ? "#e2573c" : "#e2b13c";
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(cx + wx, cy + wy, wr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Last death spot: a small red cross so the next lap does not repeat it.
    if (S.deathSpot && isFinite(S.deathSpot.x) && isFinite(S.deathSpot.y)) {
      const dx = S.deathSpot.x - S.x;
      const dy = S.deathSpot.y - S.y;
      if (Math.hypot(dx, dy) < span) {
        const px = cx + dx * scale;
        const py = cy + dy * scale;
        ctx.save();
        ctx.strokeStyle = "#e2573c";
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px - 4, py - 4);
        ctx.lineTo(px + 4, py + 4);
        ctx.moveTo(px + 4, py - 4);
        ctx.lineTo(px - 4, py + 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    const foods = S.radarFoods || [];
    for (let i = 0; i < foods.length; i += 1) {
      const f = foods[i];
      const px = cx + (f.x - S.x) * scale;
      const py = cy + (f.y - S.y) * scale;
      if (px < 2 || py < 2 || px > w - 2 || py > h - 2) continue;
      if (f.prey) {
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#e2b13c";
        ctx.fillRect(px - 2, py - 2, 4, 4);
      } else {
        ctx.globalAlpha = 0.38;
        ctx.fillStyle = acc;
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
    ctx.globalAlpha = 1;

    if (CFG.warnAlert && isFinite(CFG.warnDist)) {
      const wr = CFG.warnDist * scale;
      if (wr > 6 && wr <= edge) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = "#e2b13c";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, wr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    const heads = S.heads || [];
    for (let i = 0; i < heads.length; i += 1) {
      const e = heads[i];
      const px = cx + (e.x - S.x) * scale;
      const py = cy + (e.y - S.y) * scale;
      if (px < 3 || py < 3 || px > w - 3 || py > h - 3) continue;
      const r = Math.max(2, Math.min(6, (e.rad || 14) * scale * 2.4));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = e.d < 320 ? "#e2573c" : "#e2b13c";
      ctx.fill();
      if (i === 0 && CFG.warnAlert && e.d < CFG.warnDist) {
        ctx.strokeStyle = e.d < CFG.warnDist * 0.55 || S.nearRate > 20 ? "#e2573c" : "#e2b13c";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((S.heading != null ? S.heading : S.cursor) || 0);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-4, 4.5);
    ctx.lineTo(-4, -4.5);
    ctx.closePath();
    ctx.fillStyle = acc;
    ctx.fill();
    ctx.restore();
  }

  function updateStats() {
    stFps.textContent = String(S.fps);
    stFps.parentNode.title = S.fpsSrc === "game" ? "Game fps from the game loop" : "Script frame rate";
    const list = window.slithers || window.snakes;
    const self = window.slither;
    const length = self && typeof self.sct === "number" ? lengthOf(self, window) : S.size;
    stLen.textContent = commas(length);
    if (length > S.peakLen) S.peakLen = length;
    stPeak.textContent = S.peakLen > 0 ? commas(S.peakLen) : "\u2014";
    const gp = gamePing(window);
    stPing.textContent = gp != null ? gp + " ms" : S.ping == null ? "\u2014" : S.ping + " ms";
    stPing.parentNode.title = gp != null ? "Game server ping from the server list" : "Page probe round trip";
    const info = rankInfo(window, self, list);
    S.rank = info.rank;
    S.rankTotal = info.total;
    stRank.textContent = rankText(info);
    stRank.parentNode.title = info.rank == null
      ? "Rank"
      : info.source === "game"
        ? "Rank " + info.rank + (info.total > 0 ? " of " + info.total + " players" : "") + (info.best && info.best < info.rank ? " \u00b7 best #" + info.best : "") + (info.biggest > 0 && info.biggest > info.total ? " \u00b7 biggest " + info.biggest : "")
        : "Rank " + info.rank + " (nearby snakes only)";
  }

  // Round trip to the page origin, once every 15 s. It is a probe, not the
  // game socket: the label says ping and the title says what was measured.
  function pingTick() {
    if (typeof fetch !== "function") return;
    const at = Date.now();
    if (at - S.pingAt < 15000) return;
    S.pingAt = at;
    S.pingTries = (S.pingTries || 0) + 1;
    const started = now();
    fetch(location.origin + "/favicon.ico?sw=" + at, { cache: "no-store", mode: "no-cors" })
      .then(function () {
        const ms = Math.max(1, Math.round(now() - started));
        S.ping = ms;
        S.pingLog.push(ms);
        if (S.pingLog.length > 16) S.pingLog.shift();
      })
      .catch(function () {
        S.ping = null;
        S.pingMiss = (S.pingMiss || 0) + 1;
      });
  }

  function paintDaily() {
    const todayKey = dayStamp(Date.now());
    const rec = (S.daily && S.daily.days && S.daily.days[todayKey]) || { runs: 0, best: 0, ms: 0, kills: 0 };
    const liveBest = Math.max(rec.best, S.runOpen ? Math.round(S.peak || 0) : 0);
    const liveMs = rec.ms + (S.runOpen ? Math.max(0, now() - S.runStartAt) : 0);
    const runs = rec.runs;
    const best = liveBest;
    const mins = liveMs / 60000;
    function setGoal(row, actual, goal, text) {
      const frac = clamp(goal > 0 ? actual / goal : 0, 0, 1);
      row.value.textContent = text;
      row.fill.style.width = Math.round(frac * 100) + "%";
      row.el.className = "sob-goal" + (actual >= goal ? " done" : "");
    }
    setGoal(goalRunsRow, runs, Math.round(CFG.goalRuns), runs + " / " + Math.round(CFG.goalRuns));
    setGoal(goalBestRow, best, Math.round(CFG.goalBest), commas(best) + " / " + commas(Math.round(CFG.goalBest)));
    const minNow = Math.floor(mins);
    setGoal(goalMinRow, mins, CFG.goalMin, minNow + " / " + Math.round(CFG.goalMin) + "m");
    goalsBox.setAttribute("data-runs", String(runs));
    goalsBox.setAttribute("data-best", String(best));
    goalsBox.setAttribute("data-ms", String(Math.round(liveMs)));
    goalsBox.setAttribute("data-goal-runs", String(Math.round(CFG.goalRuns)));
    goalsBox.setAttribute("data-goal-best", String(Math.round(CFG.goalBest)));
    goalsBox.setAttribute("data-goal-min", String(Math.round(CFG.goalMin)));
    const dayKillsN = Math.max(0, Math.round(Number(rec.kills) || 0)) + (S.runOpen ? Math.max(0, Math.round(Number(S.kills) || 0)) : 0);
    const dayKpm = kpm(dayKillsN, liveMs);
    dayKills.textContent = dayKillsN > 0 ? "today kills " + dayKillsN + (dayKpm > 0 ? " \u00b7 " + fmtKpm(dayKpm) + "/min" : "") : "today kills 0";
    dayKills.setAttribute("data-kills", String(dayKillsN));
    const goalKillsN = Math.max(1, Math.round(Number(CFG.goalDayKills) || 5));
    setGoal(goalKillsRow, dayKillsN, goalKillsN, dayKillsN + " / " + goalKillsN);
    goalsBox.setAttribute("data-kills", String(dayKillsN));
    goalsBox.setAttribute("data-goal-kills", String(goalKillsN));
    goalKillsBox.setAttribute("data-kills", String(dayKillsN));
    goalKillsBox.setAttribute("data-goal-kills", String(goalKillsN));
    const days = recentDays(7);
    const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    for (let i = 0; i < dayCols.length; i += 1) {
      const key = days[i];
      const r = S.daily && S.daily.days && S.daily.days[key];
      const runsDay = r ? r.runs : 0;
      const pct = clamp(runsDay / Math.max(1, CFG.goalRuns), 0, 1) * 100;
      const col = dayCols[i];
      col.bar.style.height = Math.round(pct) + "%";
      col.lab.textContent = names[new Date(key + "T12:00:00").getDay()];
      col.col.className = "sob-bday" + (key === todayKey ? " on" : "") + (runsDay > 0 ? " has" : "");
      const killsDay = key === todayKey ? dayKillsN : (r && Number.isFinite(Number(r.kills)) ? Math.max(0, Math.round(Number(r.kills))) : 0);
      col.col.title = key + " \u00b7 " + runsDay + " runs \u00b7 best " + commas(r ? r.best : 0) + " \u00b7 " + clock(r ? r.ms : 0) + (killsDay > 0 ? " \u00b7 " + killsDay + " kills" : "");
    }
  }

  function paintHealth() {
    const fp = S.fpsLog || [];
    let fAvg = 0;
    let fMin = 0;
    if (fp.length) {
      let sum = 0;
      fMin = fp[0];
      for (let i = 0; i < fp.length; i += 1) {
        sum += fp[i];
        if (fp[i] < fMin) fMin = fp[i];
      }
      fAvg = sum / fp.length;
    }
    const pp = (S.pingLog || []).filter((v) => Number.isFinite(Number(v))).map(Number);
    let pAvg = null;
    let pMax = null;
    let jit = null;
    if (pp.length) {
      let sum = 0;
      pMax = pp[0];
      for (let i = 0; i < pp.length; i += 1) {
        sum += pp[i];
        if (pp[i] > pMax) pMax = pp[i];
      }
      pAvg = sum / pp.length;
      if (pp.length > 1) {
        let dsum = 0;
        for (let i = 1; i < pp.length; i += 1) dsum += Math.abs(pp[i] - pp[i - 1]);
        jit = dsum / (pp.length - 1);
      }
    }
    hFpsAvg.textContent = fp.length ? String(Math.round(fAvg)) : "\u2014";
    hFpsMin.textContent = fp.length ? String(Math.round(fMin)) : "\u2014";
    hPingAvg.textContent = pAvg == null ? "\u2014" : Math.round(pAvg) + " ms";
    hPingMax.textContent = pMax == null ? "\u2014" : Math.round(pMax) + " ms";
    let grade = "waiting";
    if (fp.length) {
      grade = fAvg >= 45 && (pAvg == null || pAvg <= 120) ? "good" : fAvg >= 25 ? "fair" : "poor";
      if (pAvg != null && pAvg > 250) grade = "poor";
    }
    healthBox.setAttribute("data-health", grade);
    healthBox.setAttribute("data-fps-avg", fp.length ? String(Math.round(fAvg)) : "");
    healthBox.setAttribute("data-fps-min", fp.length ? String(Math.round(fMin)) : "");
    healthBox.setAttribute("data-ping-avg", pAvg == null ? "" : String(Math.round(pAvg)));
    healthBox.setAttribute("data-ping-max", pMax == null ? "" : String(Math.round(pMax)));
    const tries = S.pingTries || 0;
    const miss = S.pingMiss || 0;
    healthLine.className = "sob-hstatus " + grade;
    healthLine.textContent = grade === "waiting"
      ? "health waiting \u00b7 fps and ping samples"
      : "health " + grade + (jit != null ? " \u00b7 jitter " + Math.round(jit) + " ms" : "") + " \u00b7 ping " + tries + " probe" + (tries === 1 ? "" : "s") + (miss ? " \u00b7 " + miss + " missed" : "");
  }

  function paintGoal() {
    const wall = Date.now();
    const mode = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    const on = CFG.sessionGoal !== false;
    if (on && mode === "length") {
      S.goalMax = Math.max(Number(S.goalMax) || 0, Math.round(Number(S.size) || 0), Math.round(Number(S.peak) || 0));
    }
    const target = goalTarget();
    const current = !on ? 0 : mode === "time"
      ? Math.max(0, wall - S.goalStartAt)
      : mode === "kills"
        ? Math.max(0, Math.round((Number(S.killSession) || 0) - (Number(S.goalKillBase) || 0)))
        : Math.max(0, Math.round((Number(S.goalMax) || 0) - (Number(S.goalBase) || 0)));
    const reached = on && current >= target;
    if (reached && !S.goalHit) {
      S.goalHit = true;
      S.goalAlert = true;
      const hist = recordGoalDone(mode, target, wall);
      sessGoalBox.setAttribute("data-goal-done", String(hist.count));
      showGoalAlert();
    }
    const frac = clamp(target > 0 ? current / target : 0, 0, 1);
    const pct = Math.round(frac * 100);
    sessGoalBox.className = "sob-sgoal" + (reached ? " done" : "");
    sessGoalBox.setAttribute("data-mode", mode);
    sessGoalBox.setAttribute("data-target", String(target));
    sessGoalBox.setAttribute("data-current", String(Math.round(current)));
    sessGoalBox.setAttribute("data-progress", String(pct));
    sessGoalBox.setAttribute("data-reached", String(reached));
    sessGoalBox.setAttribute("data-on", String(on));
    sessGoalFill.style.width = pct + "%";
    sessGoalVal.textContent = !on
      ? "goal off"
      : mode === "time"
        ? clock(current) + " / " + clock(target)
        : mode === "kills"
          ? Math.round(current) + " / " + target
          : commas(Math.round(current)) + " / " + commas(target);
    sessGoalEta.textContent = !on ? "eta \u2014" : goalEta(S.hist, target, current, mode);
    const ghist = readGoalHist();
    sessGoalBox.setAttribute("data-goal-done", String(ghist.count));
    sessGoalHist.textContent = goalHistLine(ghist, wall);
  }

  function paintTrace() {
    const tr = traceInfo(S.trace);
    traceBox.setAttribute("data-reason", tr.valid ? tr.reason : "");
    traceBox.setAttribute("data-deg", String(tr.deg));
    traceBox.setAttribute("data-scored", String(tr.scored));
    traceBox.setAttribute("data-rejected", String(tr.rejected));
    traceWhy.textContent = traceHeadline(tr);
    trMargin.textContent = tr.margin == null ? "\u2014" : (tr.margin > 0 ? "+" : "") + tr.margin.toFixed(1);
    trDanger.textContent = tr.valid ? tr.danger.toFixed(2) : "\u2014";
    trScored.textContent = tr.valid ? tr.scored + "/" + (tr.scored + tr.rejected) : "\u2014";
    trReward.textContent = tr.valid ? tr.reward.toFixed(1) : "\u2014";
    traceMixLine.textContent = traceMix(S.traceLog);
  }

  function paintLeaderboard() {
    const rows = leaderboardRows(window, 5);
    const sig = rows.map(function (r) { return r.rank + ":" + r.name + ":" + r.score + ":" + (r.self ? "1" : "0"); }).join("|");
    if (sig === lbSig) return;
    lbSig = sig;
    if (typeof lbBox.replaceChildren === "function") lbBox.replaceChildren();
    else {
      lbBox.children = [];
      lbBox.innerHTML = "";
    }
    rows.forEach(function (r) {
      const row = node("div", "sob-lb-row" + (r.self ? " self" : ""));
      row.appendChild(node("span", "sob-lb-rank", r.rank));
      row.appendChild(node("b", "sob-lb-name", r.name));
      row.appendChild(node("span", "sob-lb-score", r.score));
      lbBox.appendChild(row);
    });
    lbLine.textContent = leaderboardLine(rows);
  }

  function tabTitleText() {
    const base = BASE_TITLE ? " \u00b7 " + BASE_TITLE : "";
    if (!CFG.tabTitle) return BASE_TITLE;
    if (!CFG.enabled) return "off" + base;
    if (S.state === "BREAK") return "break" + base;
    if (S.halted) return (S.state === "GOAL" ? "goal done" : S.state === "CHAMP" ? "champion" : "stopped") + base;
    if (window.playing === false) return "menu" + base;
    const goalOn = CFG.sessionGoal !== false;
    const mode = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    const target = goalTarget();
    const cur = goalOn ? goalCurrent(Date.now()) : 0;
    if (!goalOn) return commas(S.size) + base;
    if (mode === "time") return clock(cur) + " / " + clock(target) + base;
    if (mode === "kills") return cur + " / " + target + (cur >= target ? " done" : "") + base;
    return commas(cur) + " / " + commas(target) + (cur >= target ? " done" : "") + base;
  }
  function paintTabTitle() {
    if (typeof document === "undefined") return;
    if (CFG.tabTitle) {
      const text = tabTitleText();
      if (document.title !== text) document.title = text;
      S.tabTitleSet = true;
    } else if (S.tabTitleSet) {
      if (document.title !== BASE_TITLE) document.title = BASE_TITLE;
      S.tabTitleSet = false;
    }
  }
  function paintAgent() {
    const text = S.agentLine || "agent: waiting";
    if (agentText.textContent !== text) agentText.textContent = text;
    const sum = S.agentSummary || {};
    const blocked = Array.isArray(sum.blocked) ? sum.blocked.length : 0;
    const pct = sum.tries ? Math.round((sum.wins / sum.tries) * 100) : 0;
    agentLine.setAttribute("data-agent", S.agentReport && S.agentReport.chosen ? S.agentReport.chosen.kind : "idle");
    agentLine.setAttribute("data-blocked", String(blocked));
    agentLine.setAttribute("data-hit", String(pct));
  }
  function paint() {
    const t = now();
    applyFilter();
    if (S.forcedServer && window.playing === true && serverLabel(window) === S.forcedServer) S.forcedServer = "";
    serverNow.textContent = serverNowText();
    nameNow.textContent = nameNowText();
    skinNow.textContent = skinLabel();
    cosmeticNow.textContent = cosmeticLabel();
    refreshServerList();
    const boostCap = CFG.boostWindowMs * CFG.boostDuty;
    const budget = boostCap > 0 ? 1 - clamp(boostUsedMs() / boostCap, 0, 1) : 0;

    let label = S.state;
    let kind = S.kind;
    if (!CFG.enabled) {
      label = "OFF";
      kind = "off";
    }

    hState.textContent = label;
    hFps.textContent = "fps " + S.fps;
    hDot.className = "sob-dot " + kind;
    pDot.className = "sob-dot " + kind;
    const liveNow = window.playing !== false;
    const joining = gameJoining(window);
    const stateTag = !CFG.enabled ? "off" : S.halted ? "halted" : liveNow ? "live" : joining ? "joining" : "menu";
    pState.textContent = stateTag;
    pState.className = "sob-state-tag" + (stateTag === "live" ? " ok" : stateTag === "halted" ? " bad" : stateTag === "menu" || stateTag === "joining" ? " warn" : "");
    updateStats();
    pingTick();
    paintDaily();
    paintHealth();
    paintTrace();
    paintLeaderboard();
    paintGoal();
    paintTabTitle();
    paintAgent();
    const nearUi = nearInfo();
    if (nearUi.on) {
      hAlert.textContent = "enemy " + distText(nearUi.d) + " px \u00b7 " + (nearUi.closing ? "closing" : "near");
      hAlert.title = "Nearest enemy head " + Math.round(nearUi.d) + " px away" + (nearUi.closing ? ", closing at " + Math.round(nearUi.rate) + " px/s" : "");
      hAlert.className = "sob-alert on " + nearUi.level;
    } else {
      hAlert.textContent = "";
      hAlert.title = "";
      hAlert.className = "sob-alert";
    }
    hud.setAttribute("data-near", nearUi.d == null ? "" : String(Math.round(nearUi.d)));
    hud.setAttribute("data-near-state", nearUi.on ? (nearUi.closing ? "closing" : "near") : "clear");
    const dangerCue = nearUi.on && nearUi.closing;
    if (dangerCue && !S.nearCue && CFG.sound && Date.now() - (S.cueAt.danger || 0) > 3000) {
      playCue("danger");
    }
    S.nearCue = dangerCue;
    if (nearUi.on) {
      dWarn.textContent = "danger " + distText(nearUi.d);
      dWarn.className = nearUi.level;
      dWarn.style.display = "";
    } else {
      dWarn.style.display = "none";
    }

    hSize.textContent = commas(S.size);
    gThreat.textContent = gauge(S.threat);
    gBoost.textContent = gauge(budget);
    gSess.textContent =
      clock(Math.max(0, S.sessionEnd - Date.now())) + " / " + Math.round(S.budgetLeft / 60000) + "m";
    const goalOn = CFG.sessionGoal !== false;
    const goalMode = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    const goalT = goalTarget();
    const goalC = goalOn ? goalCurrent(Date.now()) : 0;
    gGoal.textContent = !goalOn
      ? "goal off"
      : goalMode === "time"
        ? clock(goalC) + " / " + clock(goalT)
        : goalMode === "kills"
          ? goalC + " / " + goalT + (goalC >= goalT ? " done" : "")
          : commas(goalC) + " / " + commas(goalT) + (goalC >= goalT ? " done" : "");
    lineGoal.className = "sob-hline" + (goalOn && goalC >= goalT ? " done" : "");
    const kElapsedHud = S.sessionStart ? Math.max(0, Date.now() - S.sessionStart) : 0;
    const kRateHud = kpm(S.killSession, kElapsedHud);
    gKills.textContent = (Number(S.killSession) || 0) > 0 ? S.killSession + (kRateHud > 0 ? " \u00b7 " + fmtKpm(kRateHud) + "/min" : "") : "0";

    if (S.hist.length >= 4) {
      const old = S.hist[0];
      const delta = Math.round(S.size - old);
      hDelta.textContent = (delta >= 0 ? "+" : "") + commas(delta);
      hDelta.className = "sob-delta" + (delta < 0 ? " neg" : "");
    } else if (hDelta.textContent) {
      hDelta.textContent = "";
      hDelta.className = "sob-delta";
    }

    runCount.textContent = String(S.runs);
    runLast.textContent = S.runs ? commas(S.lastRun) : "\u2014";
    runBest.textContent = S.runs ? commas(S.bestRun) : "\u2014";
    runKills.textContent = String(S.killSession);
    const kmin = rateKMin(S.runs ? S.lastRun : 0, S.lastRunMs);
    runRateVal.textContent = S.runs ? rateLine(S.lastRun, S.lastRunMs) : "rate \u2014";
    runRate.setAttribute("data-kmin", kmin > 0 ? (Math.round(kmin * 10) / 10).toString() : "");
    runRate.setAttribute("data-khh", kmin > 0 ? (Math.round(kmin * 300) / 10).toString() : "");
    runRate.className = "sob-rate" + (kmin >= 40 ? " fast" : "");
    const surv = surviveStats(S.runsLog);
    runSurviveVal.textContent = surviveLine(S.runsLog);
    runSurvive.setAttribute("data-best-ms", surv.runs ? String(surv.bestMs) : "");
    runSurvive.setAttribute("data-avg-len", surv.runs ? String(surv.avgLen) : "");
    runSurvive.setAttribute("data-runs", surv.runs ? String(surv.runs) : "");
    const kElapsed = S.sessionStart ? Math.max(0, Date.now() - S.sessionStart) : 0;
    const kv = kpm(S.killSession, kElapsed);
    runKpmVal.textContent = kv > 0 ? kpmLine(S.killSession, kElapsed) : "kills \u2014";
    runKpm.setAttribute("data-kpm", kv > 0 ? fmtKpm(kv) : "");
    runKpm.setAttribute("data-khh", kv > 0 ? fmtKpm(kv * 30) : "");
    runKpm.setAttribute("data-kills", kv > 0 ? String(S.killSession) : "");
    const bb = boostBudget(S.boostLog, CFG.boostWindowMs, CFG.boostDuty, now());
    runBoostVal.textContent = boostBudgetLine(bb);
    runBoost.setAttribute("data-used", String(bb.usedMs));
    runBoost.setAttribute("data-cap", String(bb.capMs));
    runBoost.setAttribute("data-left", String(bb.leftMs));
    runBoost.className = "sob-kpm sob-boost" + (bb.full ? " full" : "");
    const lp = loopState({ loops: S.loops, enabled: CFG.enabled, live: window.playing !== false, halted: S.halted, code: S.state, joinAt: S.joinAt, restartAt: S.restartAt, full: CFG.fullAuto, maxLoops: CFG.fullAutoMaxLoops, backoffMs: S.backoffMs }, now());
    runLoopVal.textContent = lp.text;
    runLoop.className = "sob-kpm sob-loop " + lp.tone;
    runLoop.setAttribute("data-code", lp.code);
    runLoop.setAttribute("data-loops", String(lp.count));
    runLoop.setAttribute("data-full", CFG.fullAuto ? "1" : "0");
    runLoop.setAttribute("data-backoff", String(Math.round(Number(S.backoffMs) || 0)));
    const fpsUi = fpsState({ fps: S.fps, guarding: CFG.lagGuard, lagMinFps: CFG.lagMinFps, lowSince: S.lowFpsSince, holdMs: CFG.lagHoldMs, factor: CFG.lagBackoffFactor }, now());
    runFpsVal.textContent = fpsUi.text;
    runFps.className = "sob-kpm sob-fpsrow " + fpsUi.tone;
    runFps.setAttribute("data-code", fpsUi.code);
    runFps.setAttribute("data-fps", String(fpsUi.fps));
    runFps.setAttribute("data-backoff", fpsUi.backoff ? "1" : "0");
    const tiltOn = CFG.tiltGuard !== false;
    runTiltVal.textContent = tiltOn ? tiltLine(S.tiltStreak, CFG.tiltMax) : "tilt off";
    runTilt.className = "sob-kpm sob-tilt" + (tiltOn && Number(S.tiltStreak) >= Number(CFG.tiltMax) ? " bad" : "");
    runTilt.setAttribute("data-streak", String(Math.max(0, Math.round(Number(S.tiltStreak) || 0))));
    runTilt.setAttribute("data-max", String(Math.max(0, Math.round(Number(CFG.tiltMax) || 0))));
    runTilt.setAttribute("data-on", tiltOn ? "1" : "0");
    const paceBest = S.pace && Array.isArray(S.pace.pts) && S.pace.pts.length >= 2 ? S.pace : null;
    const paceD = S.runOpen && paceBest ? paceDelta(S.size, Math.max(0, now() - S.runStartAt), paceBest) : null;
    runPaceVal.textContent = paceD == null ? "pace \u2014" : paceLine(paceD);
    runPace.className = "sob-kpm sob-pace" + (paceD != null && paceD > 0 ? " up" : paceD != null && paceD < 0 ? " down" : "");
    runPace.setAttribute("data-delta", paceD == null ? "" : String(paceD));
    runPace.setAttribute("data-best", paceBest ? String(paceBest.len) : "");
    const dayBudget = readBudget();
    const dayLeft = Math.max(0, dayBudget.cap - dayBudget.ms - (Number(S.playedMs) || 0));
    runBudgetVal.textContent = dayBudget.cap > 0 ? "budget " + Math.round(dayLeft / 60000) + "m left" : "budget \u2014";
    runBudget.setAttribute("data-left", dayBudget.cap > 0 ? String(Math.round(dayLeft)) : "");
    runBudget.setAttribute("data-cap", dayBudget.cap > 0 ? String(Math.round(dayBudget.cap)) : "");
    const sv = sessionSummary(S.runsLog, S, Date.now());
    sessCardVal.textContent = sessionSummaryLine(sv);
    sessCard.setAttribute("data-runs", String(sv.runs));
    sessCard.setAttribute("data-best", String(sv.best));
    sessCard.setAttribute("data-ms", String(Math.round(sv.ms)));
    sessCard.setAttribute("data-kills", String(sv.kills));
    sessCard.setAttribute("data-avg-len", String(sv.avgLen));
    sessCard.setAttribute("data-peak", String(sv.peak));
    sessCard.setAttribute("data-loops", String(sv.loops));
    sessCard.setAttribute("data-per-run", String(sv.perMs));
    sessCard.setAttribute("data-delta", runDeltaText(sv.last, sv.prev));
    lifeBest.textContent = S.life.best > 0 ? commas(S.life.best) : "\u2014";
    lifeRuns.textContent = String(S.life.runs);
    lifeTime.textContent = clock(S.life.ms);
    lifeKills.textContent = String(S.life.kills || 0);
    const champWins = S.champ && typeof S.champ === "object" ? Math.max(0, Math.round(Number(S.champ.wins) || 0)) : 0;
    const champBest = S.champ && typeof S.champ === "object" ? Math.max(0, Math.round(Number(S.champ.best) || 0)) : 0;
    lifeChamp.textContent = champWins > 0 ? "champion wins " + champWins + (champBest > 0 ? " \u00b7 best " + commas(champBest) : "") : "champion wins \u2014";
    const cz = S.life.causes || {};
    lifeCauses.textContent = S.life.runs > 0
      ? "causes " + CAUSES.map(function (c) { return c + " " + (cz[c] || 0); }).join(" \u00b7 ")
      : "causes \u2014";
    paintHist();
    paintInsights();
    paintWeek();
    paintRecords();
    const lastRec = S.runsLog[0];
    if (lastRec) {
      const lastKills = Math.max(0, Math.round(Number(lastRec.kills) || 0));
      dLast.textContent = "last " + commas(lastRec.len) + " \u00b7 " + clock(lastRec.ms) + " \u00b7 " + lastRec.cause + (lastKills > 0 ? " \u00b7 " + lastKills + " kills" : "");
      dLast.className = lastRec.cause === "wall" ? "bad" : "ok";
      dLast.style.display = "";
    } else {
      dLast.style.display = "none";
    }
    if (CFG.huntAssist && S.huntTip) {
      dHunt.style.display = "";
      dHunt.className = "warn";
    } else {
      dHunt.style.display = "none";
    }
    if (isFinite(S.wallDist) && S.wallDist < wallR() * 0.5) {
      dWall.textContent = "wall " + distText(Math.max(0, S.wallDist));
      dWall.className = S.wallDist < wallR() * 0.2 ? "bad" : "warn";
      dWall.style.display = "";
    } else {
      dWall.style.display = "none";
    }
    const bs = borderState(window);
    if (bs.code !== "off") {
      dBorder.textContent = bs.text;
      dBorder.className = bs.tone;
      dBorder.style.display = "";
    } else {
      dBorder.style.display = "none";
    }
    if (CFG.movingFood !== false && S.preyFood > 0) {
      dPreyFood.textContent = "prey " + S.preyFood;
      dPreyFood.className = "ok";
      dPreyFood.style.display = "";
    } else {
      dPreyFood.style.display = "none";
    }
    if (atEdge()) {
      dEdge.style.display = "";
      dEdge.className = "bad";
    } else {
      dEdge.style.display = "none";
    }
    if (CFG.lagGuard && S.lagging) {
      dLag.textContent = "lag guard \u00b7 " + S.fps + " fps";
      dLag.style.display = "";
      dLag.className = "warn";
    } else {
      dLag.style.display = "none";
    }
    if (CFG.netGuard && S.netLag) {
      dNet.style.display = "";
      dNet.className = "warn";
    } else {
      dNet.style.display = "none";
    }
    const gl = gameLag(window);
    if (gl) {
      dGameLag.textContent = "game lag" + (gl.mult < 1 ? " \u00b7 x" + gl.mult.toFixed(1) : "");
      dGameLag.style.display = "";
      dGameLag.className = "bad";
    } else {
      dGameLag.style.display = "none";
    }
    const ch = championInfo(window);
    if (ch) {
      dChampion.textContent = "champion" + (ch.score > 0 ? " \u00b7 " + commas(ch.score) : "");
      dChampion.style.display = "";
      dChampion.className = "ok";
    } else {
      dChampion.style.display = "none";
    }
    const mo = menuOpen(window);
    if (mo && mo !== "champion") {
      dMenu.textContent = "menu open \u00b7 " + mo;
      dMenu.style.display = "";
      dMenu.className = "warn";
    } else {
      dMenu.style.display = "none";
    }
    const tm = teamInfo(window);
    if (tm) {
      dTeam.textContent = tm.a || tm.b ? "team " + tm.a + " \u00b7 " + tm.b : "team mode";
      dTeam.style.display = "";
      dTeam.className = "";
    } else {
      dTeam.style.display = "none";
    }
    const rc = reconnectState({ enabled: CFG.enabled, live: window.playing !== false, at: S.reconnectAt, tries: S.reconnectTries, doneAt: S.reconnectDoneAt, gaveUp: S.reconnectGaveUp }, now());
    if (rc.code !== "idle") {
      dReconnect.textContent = rc.text;
      dReconnect.style.display = "";
      dReconnect.className = rc.tone;
    } else {
      dReconnect.style.display = "none";
    }
    const wk = wakeState();
    if (wk.code !== "off") {
      dAwake.textContent = wk.text;
      dAwake.style.display = "";
      dAwake.className = wk.tone;
    } else {
      dAwake.style.display = "none";
    }
    if (CFG.antiStuck && S.stuck && now() < S.stuckUntil) {
      dStuck.style.display = "";
      dStuck.className = "warn";
    } else {
      dStuck.style.display = "none";
    }
    if (CFG.spawnShield && now() < S.shieldUntil) {
      dShield.style.display = "";
      dShield.className = "warn";
    } else {
      dShield.style.display = "none";
    }
    if (CFG.boostGuard && S.boostHeld) {
      dBoostHold.style.display = "";
      dBoostHold.className = "warn";
    } else {
      dBoostHold.style.display = "none";
    }
    if (S.bgFrames > 0 && now() - S.bgAt < BG_PILL_MS) {
      dBg.textContent = "bg play \u00b7 " + S.bgFrames;
      dBg.style.display = "";
      dBg.className = "ok";
    } else {
      dBg.style.display = "none";
    }

    if (CFG.sessionGoal !== false && S.goalHit) {
      dGoal.style.display = "";
      dGoal.className = "ok";
    } else {
      dGoal.style.display = "none";
    }
    if (S.errCount > 0 && now() - S.errAt < 60000) {
      dErr.textContent = "script error \u00b7 " + S.errCount;
      dErr.title = S.lastErr || "script error";
      dErr.style.display = "";
      dErr.className = "bad";
    } else {
      dErr.style.display = "none";
    }

    const inMenu = window.playing === false;
    const waiting = !inMenu && !window.slither;
    dGame.textContent = "game " + (joining ? "joining" : inMenu ? "menu" : window.slither ? "live" : "waiting");
    const waitAt = S.joinAt || S.restartAt;
    if (!joining && inMenu && CFG.enabled && !S.halted && waitAt) {
      dGame.textContent = "game menu · join " + Math.max(0, (waitAt - now()) / 1000).toFixed(1) + "s";
    } else if (!joining && inMenu && CFG.enabled && !S.halted && onBreak()) {
      dGame.textContent = "game menu · break " + Math.max(0, Math.ceil((S.breakUntil - Date.now()) / 1000)) + "s";
    }
    dGame.className = joining || inMenu || waiting ? "warn" : "ok";
    const srv = serverLabel(window);
    if (srv && window.playing !== false) {
      const sid = serverId(window);
      dServer.textContent = "server " + srv + (sid ? " \u00b7 #" + sid : "");
      dServer.style.display = "";
      dServer.className = "";
    } else {
      dServer.style.display = "none";
    }
    const zNow = zoomValue(CFG.zoom);
    if (Math.abs(zNow - 1) > 0.001) {
      dZoom.textContent = "zoom " + zNow.toFixed(2) + "x";
      dZoom.style.display = "";
      dZoom.className = "";
    } else {
      dZoom.style.display = "none";
    }
    if (CFG.lowGraphics === true) {
      dLow.style.display = "";
      dLow.className = "";
    } else {
      dLow.style.display = "none";
    }
    dRun.textContent = S.halted ? "halted" : "run ok";
    dRun.className = S.halted ? "bad" : "ok";
    if (CFG.radar) drawRadar();
    if (CFG.minimap !== false) {
      if (minimap.style.display !== "block") minimap.style.display = "block";
      drawMinimap();
    } else if (minimap.style.display !== "none") {
      minimap.style.display = "none";
    }

    const running = CFG.enabled && !S.halted;
    mainBtn.textContent = running ? "stop" : "start";
    mainBtn.className = "sob-btn" + (running ? " stop" : "");

    const sess = document.getElementById("sob-session");
    if (sess) sess.textContent = "session " + clock(Date.now() - S.startedAt);

    if (t - S.histAt > 2000) {
      S.histAt = t;
      S.hist.push(S.size);
      if (S.hist.length > 120) S.hist.shift();
      drawSpark();
    }
    syncWake();
  }

  // Endless loop line: how many times the bot rejoined and what it is doing now.
  // With full auto on the line leads with "fullauto:" so one glance tells the
  // mode apart: playing, rejoin countdown, menu or the stop reason.
  function loopState(st, t) {
    const loops = Math.max(0, Number(st && st.loops) || 0);
    const full = !!(st && st.full);
    const tail = " \u00b7 loop " + loops;
    if (st && st.halted) {
      const why = st.code === "DONE" ? "daily budget" : st.code === "CAP" ? "size cap" : st.code === "LOOPS" ? "loop cap" : st.code === "TILT" ? "tilt guard" : st.code === "GOAL" ? "goal" : st.code === "CHAMP" ? "champion" : "halted";
      const txt = full ? "fullauto: stopped: " + why + tail : "loop " + loops + " \u00b7 stopped: " + why;
      return { code: "halted", count: loops, text: txt, tone: "bad" };
    }
    if (!st || !st.enabled) {
      return { code: "off", count: loops, text: full ? "fullauto: off" + tail : "loop " + loops + " \u00b7 off", tone: "off" };
    }
    if (st && st.code === "BREAK") {
      // The paint pass passes the live state only; breakLeft lets a pure call
      // pin the countdown without a page clock.
      const ms = st.breakLeft != null ? Number(st.breakLeft) : (Number(S.breakUntil) || 0) - Date.now();
      const left = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
      const txt = full ? "fullauto: break" + (left > 0 ? " " + left + " s" : "") + tail : "loop " + loops + " \u00b7 break";
      return { code: "break", count: loops, text: txt, tone: "warn" };
    }
    if (st.live) {
      return { code: "live", count: loops, text: full ? "fullauto: playing" + tail : "loop " + loops + " \u00b7 live", tone: "ok" };
    }
    const at = Math.max(Number(st.joinAt) || 0, Number(st.restartAt) || 0);
    if (at > 0) {
      const left = Math.max(0, at - t) / 1000;
      const txt = full ? "fullauto: rejoin in " + left.toFixed(1) + " s" + tail : "loop " + loops + " \u00b7 menu \u00b7 rejoin in " + left.toFixed(1) + " s";
      return { code: "join", count: loops, text: txt, tone: "warn" };
    }
    return { code: "menu", count: loops, text: full ? "fullauto: menu" + tail : "loop " + loops + " \u00b7 menu", tone: "warn" };
  }
  function loopLine(st, t) {
    return loopState(st, t).text;
  }

  // FPS pill: one slow second only warns; a slow stretch of lagHoldMs arms the
  // backoff and the think/steer intervals grow by lagBackoffFactor.
  function fpsState(st, t) {
    const fps = Math.max(0, Math.round(Number(st && st.fps) || 0));
    if (!st || !st.guarding) {
      return { code: "off", fps: fps, text: "fps " + (fps > 0 ? fps : "\u2014") + " \u00b7 guard off", tone: "off", backoff: false };
    }
    if (fps <= 0) return { code: "wait", fps: 0, text: "fps \u2014 \u00b7 waiting", tone: "off", backoff: false };
    const min = Math.max(1, Number(st.lagMinFps) || 24);
    if (fps >= min) return { code: "ok", fps: fps, text: "fps " + fps + " \u00b7 ok", tone: "ok", backoff: false };
    const since = Number(st.lowSince) || 0;
    const lowMs = since > 0 ? Math.max(0, t - since) : 0;
    const hold = Math.max(1, Number(st.holdMs) || 3000);
    const sec = (lowMs / 1000).toFixed(1);
    if (lowMs >= hold) {
      const f = Math.max(1, Number(st.factor) || 2);
      return { code: "lag", fps: fps, text: "fps " + fps + " \u00b7 lag " + sec + " s \u00b7 backoff x" + f, tone: "bad", backoff: true };
    }
    return { code: "low", fps: fps, text: "fps " + fps + " \u00b7 low " + sec + " s", tone: "warn", backoff: false };
  }
  function fpsLine(st, t) {
    return fpsState(st, t).text;
  }
  function nextBackoff(cur, base, max) {
    const b = Math.max(1, Number(base) || 500);
    const m = Math.max(b, Number(max) || 15000);
    const c = Number(cur) || 0;
    return c > 0 ? Math.min(m, Math.round(c * 2)) : b;
  }
  function inputInterval(hz, backoff, factor) {
    const base = 1000 / Math.max(1, Number(hz) || 1);
    return backoff ? base * Math.max(1, Number(factor) || 2) : base;
  }

  /* ---------------- auto join ---------------- */

  // Auto next game: after a death the page returns to its start screen with a
  // Play Again button. While the bot is on and Auto join is on, one click is
  // made after a short random wait. The first game of a session still starts
  // by hand: the wait only runs after the page was seen live once.
  function playButton() {
    try {
      const pb = window.play_btn;
      if (pb && pb.elem) {
        if (pb.disabled) return null;
        return pb.elem;
      }
      const wrap = document.getElementById ? document.getElementById("playh") : null;
      if (wrap && wrap.querySelector) {
        const b = wrap.querySelector(".btnt") || wrap.querySelector("[id*=play]") || wrap.querySelector("button");
        if (b && !b.disabled) return b;
      }
      if (document.querySelector) {
        const b = document.querySelector("#playh .btnt, #playh button, #startbutton, #playagain, #play-again, .btnt.sadg1");
        if (b && !b.disabled) return b;
      }
    } catch (e) { /* the start screen changes without notice */ }
    return null;
  }

  // Auto restart: while the page sits on a menu and the option is on, press
  // Play Again after a random 0.8-2.2 s wait. Unlike auto join it does not
  // wait for a live race first. When it handles the menu, auto join stands
  // down so the button is never clicked twice.
  // Full auto limits: an optional loop cap per page load and a backoff that
  // doubles on every miss of the Play Again button up to joinBackoffMaxMs.
  function loopCapReached(loops, cap) {
    const n = Math.max(0, Math.round(Number(loops) || 0));
    const c = Math.max(0, Math.round(Number(cap) || 0));
    return c > 0 && n >= c;
  }
  function loopCapLabel(cap) {
    const c = Math.max(0, Math.round(Number(cap) || 0));
    if (c <= 0) return "no cap";
    return c === 1 ? "1 loop" : c + " loops";
  }
  // Tilt guard (6.42.0): stop the loop after a streak of short runs. A short
  // run is a wall or enemy death under the length floor; a run the player ended
  // by leaving to the menu is not a loss and resets the streak, and so does any
  // run that reaches the floor. Pure over its inputs so the unit test can pin
  // the counting without a page.
  function tiltShort(len, cause, minLen) {
    const floor = Math.max(1, Math.round(Number(minLen) || 1000));
    if (cause !== "wall" && cause !== "enemy") return false;
    return Math.max(0, Math.round(Number(len) || 0)) < floor;
  }
  function tiltStep(streak, len, cause, guard, max, minLen) {
    const cur = Math.max(0, Math.round(Number(streak) || 0));
    if (guard === false) return { streak: 0, halted: false };
    if (!tiltShort(len, cause, minLen)) return { streak: 0, halted: false };
    const cap = Math.max(0, Math.round(Number(max) || 0));
    const next = cur + 1;
    return { streak: next, halted: cap > 0 && next >= cap };
  }
  function tiltLabel(max) {
    const c = Math.max(0, Math.round(Number(max) || 0));
    return c === 1 ? "1 short run" : c + " short runs";
  }
  function tiltLine(streak, max) {
    const s = Math.max(0, Math.round(Number(streak) || 0));
    const c = Math.max(0, Math.round(Number(max) || 0));
    if (!(s > 0) || !(c > 0)) return "tilt \u2014";
    return "tilt " + s + "/" + c + " short runs";
  }
  function haltForTilt() {
    S.halted = true;
    S.state = "TILT";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("tilt guard: " + S.tiltStreak + " short runs in a row, autopilot stopped");
  }
  function loopCapHit() {
    return loopCapReached(S.loops, CFG.fullAutoMaxLoops);
  }
  function haltForLoops() {
    S.halted = true;
    S.state = "LOOPS";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("full auto: loop cap reached (" + S.loops + " loops)");
  }
  function haltForGoal() {
    S.halted = true;
    S.state = "GOAL";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("goal: session goal reached, autopilot stopped");
  }
  function haltForChampion() {
    S.halted = true;
    S.state = "CHAMP";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("champion: stop at champion, autopilot stopped");
  }
  function holdBackoff(t) {
    S.backoffMs = nextBackoff(S.backoffMs, CFG.joinBackoffMs, CFG.joinBackoffMaxMs);
    S.joinMiss = (S.joinMiss || 0) + 1;
    if (typeof log === "function") log("full auto: no play button, retry in " + (S.backoffMs / 1000).toFixed(1) + " s");
    return t + S.backoffMs;
  }

  function autoRestartTick(t) {
    if (window.playing !== false) {
      S.restartAt = 0;
      return false;
    }
    if (window.connecting === true || window.want_play === true) {
      S.restartAt = 0;
      return false;
    }
    // Menu guard: never press Play while the player is in the skin picker,
    // server picker, cosmetic picker or the champion screen.
    if (menuOpen(window)) {
      S.restartAt = 0;
      return false;
    }
    // Stop now / main stop turns the whole loop off: a stopped autopilot must
    // never press Play Again on its own (6.42.0).
    if (!CFG.enabled) {
      S.restartAt = 0;
      return false;
    }
    if ((CFG.autoRestart === false && !CFG.fullAuto) || S.halted) {
      S.restartAt = 0;
      return false;
    }
    if (CFG.fullAuto && loopCapHit()) {
      haltForLoops();
      return false;
    }
    if (!S.restartAt) {
      S.restartAt = t + rand(800, 2200);
      if (typeof log === "function") log("auto restart: play again in " + ((S.restartAt - t) / 1000).toFixed(1) + " s");
      return true;
    }
    if (t < S.restartAt) return true;
    const b = playButton();
    if (!b) {
      S.restartAt = holdBackoff(t);
      return true;
    }
    if (CFG.autoBestServer === true && !S.forcedServer) {
      const best = applyBestServer();
      if (best && typeof log === "function") log("auto best server: " + best.label);
    }
    S.restartAt = 0;
    S.loops = (S.loops || 0) + 1;
    try { b.click(); } catch (e) {
      try { b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (e2) { /* no button */ }
    }
    S.backoffMs = 0;
    S.joinMiss = 0;
    if (typeof log === "function") log("auto restart: pressed play again");
    return true;
  }

  function autoJoinTick(t) {
    if (window.playing !== false) {
      if (window.playing === true || window.slither) {
        S.wasLive = true;
        S.everLive = true;
      }
      S.joinAt = 0;
      S.backoffMs = 0;
      return false;
    }
    if (window.connecting === true || window.want_play === true) {
      S.joinAt = 0;
      return false;
    }
    // Menu guard: never press Play while the player is in the skin picker,
    // server picker, cosmetic picker or the champion screen.
    if (menuOpen(window)) {
      S.joinAt = 0;
      return false;
    }
    // Stop now / main stop turns the whole loop off: no auto join while off.
    if (!CFG.enabled) {
      S.joinAt = 0;
      return false;
    }
    if (!CFG.autoJoin || S.halted) {
      S.joinAt = 0;
      return false;
    }
    // Full auto starts the first game from the menu too: auto join no longer
    // waits for a live race first.
    if (!S.wasLive && !CFG.fullAuto) {
      S.joinAt = 0;
      return false;
    }
    if (CFG.fullAuto && loopCapHit()) {
      haltForLoops();
      return false;
    }
    if (!S.joinAt) {
      S.joinAt = t + rand(CFG.joinMinMs, CFG.joinMaxMs);
      S.restartAt = 0;
      S.joinTries = 0;
      if (typeof log === "function") log("auto join: play again in " + ((S.joinAt - t) / 1000).toFixed(1) + " s");
      return false;
    }
    if (t < S.joinAt) return false;
    const b = playButton();
    if (!b) {
      S.joinAt = holdBackoff(t);
      return false;
    }
    S.joinTries += 1;
    S.loops = (S.loops || 0) + 1;
    S.joinAt = 0;
    S.backoffMs = 0;
    S.joinMiss = 0;
    S.wasLive = false;
    if (CFG.autoBestServer === true && !S.forcedServer) {
      const best = applyBestServer();
      if (best && typeof log === "function") log("auto best server: " + best.label);
    }
    try { b.click(); } catch (e) {
      try { b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (e2) { /* no button */ }
    }
    if (typeof log === "function") log("auto join: pressed play (try " + S.joinTries + ")");
    return true;
  }

  // The game's Save Message button on the champion screen. The game keeps the
  // button object in window.save_btn; the DOM query is only a fallback.
  function saveButton() {
    try {
      const sb = window.save_btn;
      if (sb && sb.elem && !sb.disabled) return sb.elem;
      if (document.querySelector) {
        const b = document.querySelector("#saveh .btnt, #saveh button");
        if (b && !b.disabled) return b;
      }
    } catch (e) { /* the victory screen changes without notice */ }
    return null;
  }

  // Champion screen: when you are the new champion the game shows a victory
  // screen with a Save Message button. The bot logs it once, can save a PNG,
  // and (when champion continue is on) presses Save Message after a short
  // wait so full auto keeps going. The menu guard holds auto join meanwhile.
  function championTick(t) {
    const info = championInfo(window);
    if (!info) {
      S.champSeen = false;
      S.champContinue = false;
      S.champAt = 0;
      S.champShot = false;
      return false;
    }
    if (!S.champSeen) {
      S.champSeen = true;
      S.champContinue = false;
      S.champAt = t + rand(1200, 2400);
      S.champShot = false;
      playCue("champion");
      if (CFG.enabled) applyChampionMsg(window);
      S.champ = S.champ && typeof S.champ === "object" ? S.champ : emptyChamp();
      S.champ.wins = Math.max(0, Math.round(Number(S.champ.wins) || 0)) + 1;
      if (info.score > (Number(S.champ.best) || 0)) S.champ.best = info.score;
      writeChamp();
      if (typeof log === "function") log("champion: you are the new champion" + (info.score > 0 ? " with " + info.score : ""));
      if (CFG.autoShotChampion === true && !S.champShot) {
        S.champShot = true;
        if (takeScreenshot()) flashSaved("screenshot");
        else flashSaved("no screenshot");
      }
    }
    if (CFG.stopChampion === true && S.champContinue !== true) {
      if (CFG.enabled && !S.halted) haltForChampion();
      return true;
    }
    if (CFG.autoChampion === false || !CFG.enabled || S.halted) return true;
    if (!S.champAt) return true;
    if (t < S.champAt) return true;
    const b = saveButton();
    if (!b) {
      S.champAt = t + 800;
      return true;
    }
    if (normChampionMsg(CFG.championMsg)) applyChampionMsg(window);
    S.champAt = t + 3000;
    try { b.click(); } catch (e) {
      try { b.onclick(); } catch (e2) { /* no button */ }
    }
    if (typeof log === "function") log("champion: pressed save message");
    return true;
  }

  /* ---------------- actions ---------------- */

  function toggleBot() {
    const running = CFG.enabled && !S.halted;
    if (running) {
      CFG.enabled = false;
      setBoost(false);
    } else {
      // Start after a halt: only the daily budget halt clears today's budget.
      // A tilt guard halt clears the streak and a loop cap halt clears the
      // loop count; neither touches the play budget.
      if (S.halted) {
        if (S.state === "DONE") {
          const b = readBudget();
          b.cap = 0;
          b.ms = 0;
          try {
            localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
          } catch (e) {}
        }
        if (S.state === "LOOPS") S.loops = 0;
      }
      S.halted = false;
      S.tiltStreak = 0;
      S.joinAt = 0;
      S.restartAt = 0;
      S.backoffMs = 0;
      S.reconnectAt = 0;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
      S.reconnectGaveUp = false;
      S.champContinue = !!championInfo(window);
      CFG.enabled = true;
    }
    saveCfg();
    paint();
  }

  function panic() {
    CFG.enabled = false;
    S.reconnectAt = 0;
    setBoost(false);
    S.suppressUntil = now() + 5000;
    saveCfg();
    paint();
  }

  mainBtn.addEventListener("click", toggleBot);

  resetBtn.addEventListener("click", function () {
    const wasEnabled = CFG.enabled;
    if (S.rebind) cancelRebind();
    Object.assign(CFG, DEFAULTS, { human: Object.assign({}, HUMAN_DEFAULTS) });
    pickOpen = false;
    saveCfg();
    syncPanel();
    resetGoalState();
    S.srvFilter = "";
    if (serverFilter.value) serverFilter.value = "";
    refreshServerList(true);
    if (panelTab !== "play") setTab("play");
    if (CFG.enabled !== wasEnabled) {
      CFG.enabled = wasEnabled;
      saveCfg();
    }
    applyTheme();
    applyVisibility();
    paint();
    flashSaved();
  });

  resetPanel.addEventListener("click", function () {
    resetPanelPos();
    flashSaved("panel reset");
  });

  /* ---------------- loop ---------------- */

  // One life ends when the page leaves the race or the snake stops moving for
  // 2.5 s. The peak length and the duration go to the run counters once only.
  function finishRun(t, cause) {
    if (!S.runOpen) return false;
    S.runOpen = false;
    S.runs += 1;
    S.lastRun = S.peak;
    if (S.peak > S.bestRun) S.bestRun = S.peak;
    S.lastRunMs = Math.max(0, t - S.runStartAt);

    let why = cause || "enemy";
    if (CAUSES.indexOf(why) < 0) why = "enemy";
    const len = Math.round(S.lastRun);
    const ms = Math.round(S.lastRunMs);
    const newBest = len > 0 && len > S.life.best;
    if (newBest && S.pacePts.length >= 2) {
      const pts = S.pacePts.slice(0, PACE_MAX_PTS);
      const tail = pts[pts.length - 1];
      if (tail && ms >= tail[0]) {
        if (ms === tail[0]) tail[1] = len;
        else pts.push([ms, len]);
      }
      if (pts.length > PACE_MAX_PTS) pts.length = PACE_MAX_PTS;
      S.pace = { len: len, ms: ms, pts: pts };
      writePace(S.pace);
    }
    S.runsLog.unshift({ len: len, peak: len, ms: ms, cause: why, at: Date.now(), kills: Math.max(0, Math.round(Number(S.kills) || 0)) });
    if (S.runsLog.length > 10) S.runsLog.length = 10;
    writeRuns();
    recordDaily(len, ms, why, Date.now());
    const tilt = tiltStep(S.tiltStreak, len, why, CFG.tiltGuard, CFG.tiltMax, CFG.tiltMinLen);
    S.tiltStreak = tilt.streak;
    if (tilt.halted) haltForTilt();

    S.life.runs += 1;
    S.life.ms += ms;
    if (len > S.life.best) S.life.best = len;
    S.life.causes = S.life.causes && typeof S.life.causes === "object" ? S.life.causes : {};
    S.life.causes[why] = Math.max(0, Number(S.life.causes[why]) || 0) + 1;
    writeLife();
    if (isFinite(S.x) && isFinite(S.y)) S.deathSpot = { x: S.x, y: S.y };
    showRecap({ len: len, peak: Math.round(S.peak), kills: S.kills, ms: ms, cause: why, best: newBest });
    playCue("death");
    const shotDeath = CFG.autoShot && why !== "menu" && len > 0;
    const shotBest = CFG.autoShotBest && newBest && why !== "menu" && len > 0;
    if (shotDeath || shotBest) {
      if (!takeScreenshot()) flashSaved("no screenshot");
    }
    return true;
  }

  function pointCursor(ang) {
    const r = canvasRect();
    if (!r || !steerCv) return false;
    const R = Math.min(r.width, r.height) * 0.4;
    steerCv.dispatchEvent(
      new MouseEvent("mousemove", {
        clientX: r.left + r.width / 2 + Math.cos(ang) * R,
        clientY: r.top + r.height / 2 + Math.sin(ang) * R,
        bubbles: true,
        cancelable: true,
        view: window,
      })
    );
    return true;
  }

  // Safe steering assist: while armed and the autopilot is OFF it only moves
  // the pointer toward the escape heading when a body is close. It never
  // presses the mouse, never boosts and never starts a race; a real move of
  // the player's mouse over the game disarms it.
  function assistTick(t) {
    if (t < S.nextAssist) return;
    S.nextAssist = t + 100;
    const w = api();
    if (!w) return;
    if (typeof window.xm === "number" && typeof window.ym === "number") {
      S.cursor = wrap(Math.atan2(window.ym, window.xm));
    }
    perceive(w);
    plan();
    if (S.threat < 0.3) return;
    pointCursor(wrap(S.escDir !== null ? S.escDir : S.want));
  }

  function safeTick() {
    try {
      tick();
    } catch (err) {
      noteError("tick", err);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    safeTick();
  }

  function autoLowTick() {
    if (CFG.autoLowGraphics !== true || CFG.lowGraphics === true) return false;
    if (!(S.fps > 0) || S.fps >= CFG.lagMinFps) return false;
    if (S.lowFpsMs < CFG.lagHoldMs) return false;
    CFG.lowGraphics = true;
    applyLowGraphics(true, true);
    saveCfg();
    syncPanel();
    if (typeof log === "function") log("auto low graphics: " + S.fps + " fps for " + (S.lowFpsMs / 1000).toFixed(1) + " s");
    return true;
  }

  function tick() {
    S.frames++;
    const t = now();
    applyZoom();
    applyBackground();
    if (window.playing === true || S.alive) {
      S.skinRolled = false;
      S.cosmeticRolled = false;
    } else {
      if (CFG.skinRandom && !S.skinRolled) {
        S.skinRolled = true;
        skinRandom();
      }
      if (CFG.cosmeticRandom && !S.cosmeticRolled) {
        S.cosmeticRolled = true;
        cosmeticRandom();
      }
    }
    hookSocket(t);
    const resting = onBreak();
    const reconnecting = resting ? false : reconnectTick(t);
    if (t - S.fpsAt >= 1000) {
      const gf = gameFps(window, t);
      S.fps = gf != null ? gf : S.frames;
      S.fpsSrc = gf != null ? "game" : "script";
      S.frames = 0;
      if (S.fps > 0) {
        S.fpsLog.push(S.fps);
        if (S.fpsLog.length > 60) S.fpsLog.shift();
      }
      S.fpsAt = t;
      S.lagging = CFG.lagGuard && S.fps > 0 && S.fps < CFG.lagMinFps;
      // Sustained low frame rate: after lagHoldMs below lagMinFps the think,
      // perceive and steer intervals grow by lagBackoffFactor until fps recovers.
      if (S.fps > 0 && S.fps < CFG.lagMinFps) {
        if (!S.lowFpsSince) S.lowFpsSince = t;
        S.lowFpsMs = Math.max(0, t - S.lowFpsSince);
        if (CFG.lagGuard) {
          if (S.lowFpsMs >= CFG.lagHoldMs && !S.lagBackoff) {
            S.lagBackoff = true;
            if (typeof log === "function") log("lag guard: " + S.fps + " fps for " + (S.lowFpsMs / 1000).toFixed(1) + " s, input rate backed off x" + CFG.lagBackoffFactor);
          }
        }
        autoLowTick();
      } else {
        if (S.lagBackoff && typeof log === "function") log("lag guard: fps back to " + S.fps + ", input rate normal");
        S.lowFpsSince = 0;
        S.lowFpsMs = 0;
        S.lagBackoff = false;
      }
    }

    const dt = Math.min(0.05, (t - S.frameT) / 1000);
    S.frameT = t;

    // Auto join owns the menu while it has a join scheduled (it waits for a
    // live race first); auto restart takes over when auto join does not.
    // While a socket reconnect is pending or the human model is on a break,
    // neither one runs.
    championTick(t);
    const joinedNow = (reconnecting || resting) ? false : autoJoinTick(t);
    if (!reconnecting && !resting && !joinedNow && !S.joinAt) autoRestartTick(t);

    if (!CFG.enabled || (document.hidden && !bgReady())) {
      if (S.boosting) setBoost(false);
      if (CFG.assist && !document.hidden) assistTick(t);
      S.state = "OFF";
      S.kind = "off";
      return;
    }

    if (S.halted || !humanTick(t, dt)) {
      if (S.boosting) setBoost(false);
      return;
    }

    S.playedMs += dt * 1000;
    if (t - S.flushAt > 15000) {
      S.flushAt = t;
      flushBudget();
    }

    if (t - S.zoneAt > 1000) {
      S.zoneAt = t;
      visitZone(t);
    }
    if (t - S.trailAt > 400) {
      S.trailAt = t;
      S.trail.push({ x: S.x, y: S.y, t: t });
      if (S.trail.length > 130) S.trail.shift();
    }

    const w = api();
    if (!w) {
      if (S.boosting) setBoost(false);
      if (S.alive && S.x) {
        S.deadZones.push({ x: S.x, y: S.y, until: Date.now() + 300000 });
        if (S.deadZones.length > 8) S.deadZones.shift();
      }
      finishRun(t, window.playing === false ? "menu" : S.wallDist < wallR() * 0.08 ? "wall" : "enemy");
      S.heads = [];
      S.headsAt = 0;
      S.nearPrev = null;
      S.nearD = null;
      S.nearRate = 0;
      S.wallDist = Infinity;
      S.edge = false;
      S.shield = false;
      S.shieldUntil = 0;
      S.alive = false;
      S.state = "NO GAME";
      S.kind = "off";
      return;
    }

    if (!S.alive) {
      S.alive = true;
      S.wasLive = true;
      S.everLive = true;
      S.runOpen = true;
      S.runStartAt = t;
      S.peak = 0;
      S.kills = 0;
      S.killSeen = 0;
      S.preyFood = 0;
      S.hist = [];
      S.boostLog = [];
      S.pacePts = [];
      S.netUntil = 0;
      S.netLag = false;
      S.netOut = false;
      S.wsAt = t;
      S.shieldUntil = t + SHIELD_MS;
      S.speed = 0.32;
      S.speedBase = 0.32;
      if (S.boosting) setBoost(false);
      S.cursor = typeof w.self.wang === "number" ? w.self.wang : S.cursor;
      S.heading = typeof w.self.ang === "number" ? w.self.ang : S.cursor;
      S.target = S.cursor;
      S.want = S.cursor;
      S.cmdWant = S.cursor;
      S.pendingWant = null;
      S.latencyUntil = t;
      S.aimBias = 0;
      S.escDir = null;
      S.lastMove = t;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
      S.spX = w.self.xx;
      S.spY = w.self.yy;
      S.spAt = t;
      S.trackX = w.self.xx;
      S.trackY = w.self.yy;
      S.trackAt = 0;
      S.stuck = false;
      S.stuckUntil = 0;
      S.startedAt = Date.now();
      S.peakLen = 0;
      S.wakeAt = t + rand(CFG.human.respawnMin, CFG.human.respawnMax);
    }

    if (CFG.netGuard && S.wsRef && S.wsAt > 0) {
      const ng = netGuardStep(t, S.wsAt, S.netUntil, NET_LIMIT_MS, NET_HOLD_MS);
      S.netUntil = ng.until;
      S.netLag = ng.active;
      if (ng.outage && !S.netOut) {
        S.netOut = true;
        if (typeof log === "function") log("net guard: game data quiet for " + Math.round(t - S.wsAt) + " ms, keeping distance for " + Math.round(NET_HOLD_MS / 1000) + " s");
      } else if (!ng.active) {
        S.netOut = false;
      }
    } else {
      S.netLag = false;
    }

    // no blind window: the snake is already moving on spawn, so perception and
    // planning keep running. plan() zeroes hunt/roam until wakeAt.

    if (hyp(w.self.xx, w.self.yy, S.lastX, S.lastY) > 1.5) {
      S.lastMove = t;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
    }

    stuckTick(t, w.self.xx, w.self.yy);

    if (t - S.lastMove > 2500) {
      if (S.boosting) setBoost(false);
      finishRun(t, S.wallDist < wallR() * 0.08 ? "wall" : "enemy");
      S.alive = false;
      S.heads = [];
      S.headsAt = 0;
      S.nearPrev = null;
      S.nearD = null;
      S.nearRate = 0;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
      S.lastMove = t;
      S.state = "DEAD";
      S.kind = "bad";
      return;
    }

    if (t < S.suppressUntil) {
      if (S.boosting) setBoost(false);
      S.state = "MANUAL";
      S.kind = "warn";
      return;
    }

    if (t >= S.nextPerceive) {
      perceive(w);
      // tighten the sample loop only when danger is near: stale bodies are what
      // kills, but scanning every snake's trail at 30Hz all the time is wasted
      const phz = S.threat > 0.45 ? Math.max(CFG.perceiveHz, 30) : CFG.perceiveHz;
      S.nextPerceive = t + inputInterval(phz, S.lagBackoff, CFG.lagBackoffFactor);
    }
    if (S.runOpen && S.size > 0) {
      const el = Math.max(0, Math.round(t - S.runStartAt));
      const lastPt = S.pacePts.length ? S.pacePts[S.pacePts.length - 1] : null;
      if (!lastPt || el - lastPt[0] >= PACE_STEP_MS) {
        if (S.pacePts.length < PACE_MAX_PTS) S.pacePts.push([el, Math.round(S.size)]);
      }
    }

    if (t >= S.nextThink) {
      plan();
      S.nextThink = t + inputInterval(CFG.thinkHz, S.lagBackoff, CFG.lagBackoffFactor);
      if (Math.random() < CFG.idleChance) {
        S.suppressUntil = t + rand(CFG.idleMs[0], CFG.idleMs[1]);
      }
    }

    driveCursor(dt);
    updateBoost(t);

    if (CFG.antiStuck && S.stuck && t < S.stuckUntil) {
      S.state = "UNSTICK";
      S.kind = "warn";
    } else if (S.esc) {
      S.state = "ESCAPE";
      S.kind = "warn";
    } else if (t < S.wakeAt) {
      S.state = "SPAWN";
      S.kind = "warn";
    } else if (S.roam && hyp(S.roam.x, S.roam.y, S.x, S.y) > 800) {
      S.state = "ROAM";
      S.kind = "on";
    } else if (CFG.hunt) {
      S.state = "HUNT";
      S.kind = "on";
    } else {
      S.state = "FEED";
      S.kind = "on";
    }

    if (t - S.logAt > 250) {
      S.logAt = t;
      S.log.push({
        t: Math.round(t),
        x: Math.round(S.x),
        y: Math.round(S.y),
        z: Math.round(S.size),
        th: +S.threat.toFixed(2),
        es: S.esc ? 1 : 0,
        st: S.state,
        u: Math.round(S.uBest),
      });
      if (S.log.length > 480) S.log.shift();
    }

    if (t >= S.nextSteer) {
      steer(S.cursor + wobble());
      S.nextSteer = t + inputInterval(CFG.steerHz, S.lagBackoff, CFG.lagBackoffFactor);
    }
  }

  function wobble() {
    const t = now() / 1000;
    return (
      Math.sin(t * 0.7 + S.noiseA) * CFG.jitter +
      Math.sin(t * 2.3 + S.noiseB) * CFG.jitter * 0.5
    );
  }

  /* ---------------- keys ---------------- */

  function keyName(e) {
    const raw = String(e && e.key != null ? e.key : "");
    if (!raw) return "";
    if (raw === " ") return "Space";
    if (raw.length === 1) return raw.toLowerCase();
    if (/^f([1-9]|1[0-2])$/i.test(raw)) return raw.toUpperCase();
    return raw;
  }

  function onKeyDown(e) {
    if (!e) return;
    const key = keyName(e);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === "k") {
      if (focusSearch()) e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typingTarget(e)) return;
    if (S.rebind) {
      if (e.repeat) return;
      if (key === "Escape") {
        cancelRebind();
        e.preventDefault();
        return;
      }
      if (/^(Shift|Control|Alt|Meta|CapsLock)$/.test(key)) return;
      finishRebind(key);
      e.preventDefault();
      return;
    }
    if (key === "Escape" && pickOpen) {
      pickOpen = false;
      applyTheme();
      e.preventDefault();
      return;
    }
    if (key === "Escape" && panel.style.display !== "none") {
      togglePanel(false);
      e.preventDefault();
      return;
    }
    if (panel.style.display !== "none" && normMode(CFG.mode) === "advanced" && !keyAction(key) && /^[1-4]$/.test(key)) {
      clearSearch();
      setTab(TABS[Number(key) - 1].id);
      e.preventDefault();
      return;
    }
    if (key === "/" && !keyAction(key) && focusSearch()) {
      e.preventDefault();
      return;
    }
    const action = keyAction(key);
    if (!action) return;
    if (e.repeat && action !== "zoomIn" && action !== "zoomOut") return;

    if (action === "panel") {
      togglePanel();
      e.preventDefault();
    } else if (action === "bot") {
      toggleBot();
      e.preventDefault();
    } else if (action === "boost") {
      CFG.boost = !CFG.boost;
      saveCfg();
      syncPanel();
      paint();
      e.preventDefault();
    } else if (action === "stop") {
      panic();
      e.preventDefault();
    } else if (action === "log") {
      try {
        const blob = new Blob([JSON.stringify(S.log)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "slither-" + Date.now() + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (err) {}
      e.preventDefault();
    } else if (action === "zoomIn") {
      zoomStep(ZOOM_STEP);
      e.preventDefault();
    } else if (action === "zoomOut") {
      zoomStep(-ZOOM_STEP);
      e.preventDefault();
    } else if (action === "zoomReset") {
      resetZoom();
      e.preventDefault();
    } else if (action === "shot") {
      flashSaved(takeScreenshot() ? "screenshot" : "no screenshot");
      e.preventDefault();
    }
  }
  window.addEventListener("keydown", onKeyDown, true);

  const WHEEL_STEP = 60;
  function onWheel(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
    if (CFG.wheelZoom === false) return;
    if (typingTarget(e)) return;
    try {
      if (panel && e.target && typeof panel.contains === "function" && panel.contains(e.target)) return;
    } catch (err) {}
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1;
    const dy = (Number(e.deltaY) || 0) * unit;
    if (!dy) return;
    if (typeof e.preventDefault === "function") e.preventDefault();
    // A trackpad sends many small wheel events: collect them so one swipe is
    // one zoom step, while a mouse wheel (100 or 120 per notch) steps at once.
    if (S.wheelAcc && (S.wheelAcc > 0) !== (dy > 0)) S.wheelAcc = 0;
    S.wheelAcc = (Number(S.wheelAcc) || 0) + dy;
    if (Math.abs(S.wheelAcc) < WHEEL_STEP) return;
    const dir = S.wheelAcc < 0 ? 1 : -1;
    S.wheelAcc = 0;
    zoomStep(dir * ZOOM_STEP);
  }
  window.addEventListener("wheel", onWheel, { passive: false });

  document.addEventListener(
    "mousemove",
    function (e) {
      if (!e.isTrusted) return;
      if (CFG.enabled) S.suppressUntil = now() + CFG.takeOverMs;
      if (CFG.assist && steerCv && e.target === steerCv) {
        CFG.assist = false;
        saveCfg();
        syncPanel();
        flashSaved();
      }
    },
    true
  );

  document.addEventListener(
    "mousedown",
    function (e) {
      if (e.isTrusted && CFG.enabled) S.suppressUntil = now() + CFG.takeOverMs;
    },
    true
  );

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      flushBudget();
      if (S.boosting && !bgReady()) setBoost(false);
      startBg();
    } else {
      stopBg();
    }
    syncWake();
  });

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

  /* ---------------- repo agent core ---------------- */

  // One small autonomous agent for this repo. No LLM and no chatbot: it runs
  // OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks and saves every
  // outcome in memory. The same core runs in the userscript (window.SlitherWraithAgent)
  // and in the Node CLI (tools/agent-cli.mjs). Memory schema version 1:
  // { version, stats, contexts, blocked, history, last_observation, test_cache, ci_cache }
  // stats[kind] and contexts[kind::context] keep wins, losses, tries, streak, last.
  // Decisions pick the allowed candidate with the best UCB score; the
  // exploration bonus follows the action scope hit rate (kind and context,
  // then the kind, then the overall hit rate) so a failing scope explores
  // more and a winning scope exploits more; a one-strike action loses a small
  // part of its score (caution, which fades with age) and the tries fade with
  // wall-clock age so stale actions get tried again sooner. A scope on a win
  // streak of 2 or more gets a small momentum bonus that fades with age, a
  // scope whose block cooldown has ended gets a small retry bonus so the agent
  // tries it again, and every block and recovery is counted per kind and
  // context. Status adds a Wilson 95% lower bound, the win streak, the
  // momentum, the retry bonus, the block and recovery counts, the last ok and
  // last fail time for every kind and context, and the recent hit rate and
  // trend.
  var SlitherWraithAgentCore = (function () {
    "use strict";

    const MEMORY_VERSION = 1;
    const HISTORY_MAX = 200;
    const BLOCK_AFTER = 2;
    const COOLDOWN_MS = 6 * 60 * 60 * 1000;
    const MAX_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
    const COOLDOWN_BACKOFF_AFTER = 3;
    const RECENT_DECAY = 0.6;
    const RECENT_WINDOW = 12;
    const CONFIDENCE_PRIOR = 4;
    const UCB_C = 0.1;
    const EXPLORE_SPREAD = 0.5;
    const TIME_HALF_LIFE_MS = 3 * 24 * 60 * 60 * 1000;
    const CAUTION_PENALTY = 0.15;
    const MOMENTUM_STEP = 0.01;
    const MOMENTUM_CAP = 2;
    const MOMENTUM_MIN = 2;
    const RETRY_BONUS = 0.05;
    const WILSON_Z = 1.96;
    const BLOCK_DETAIL_MAX = 160;
    const HISTORY_WARN = 150;
    const HISTORY_TRIM_TO = 100;
    const CACHE_STALE_MS = 24 * 60 * 60 * 1000;
    const CTX_SEP = "::";

    function nowIso() {
      return new Date().toISOString();
    }
    function isObj(v) {
      return !!v && typeof v === "object" && !Array.isArray(v);
    }
    function count(v) {
      const n = Math.floor(Number(v));
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    function clamp01(v) {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) return 0;
      if (n > 1) return 1;
      return n;
    }
    function parseTime(v) {
      const t = Date.parse(String(v == null ? "" : v));
      return Number.isFinite(t) ? t : NaN;
    }
    function contextKey(kind, context) {
      return String(kind) + CTX_SEP + String(context);
    }

    function emptyMemory() {
      return {
        version: MEMORY_VERSION,
        stats: {},
        contexts: {},
        blocked: [],
        history: [],
        last_observation: null,
        test_cache: null,
        ci_cache: null,
      };
    }

    // Consecutive failures for one kind+context, read from the history tail.
    function failureStreak(history, kind, context) {
      let n = 0;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        const h = history[i];
        if (h.kind !== kind || h.context !== context) continue;
        if (h.ok) break;
        n += 1;
      }
      return n;
    }

    // Consecutive failures for one kind across every context.
    function kindFailureStreak(history, kind) {
      let n = 0;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        const h = history[i];
        if (h.kind !== kind) continue;
        if (h.ok) break;
        n += 1;
      }
      return n;
    }

    // Consecutive wins for one kind (and optional context), read from the
    // history tail, so status can show the momentum after a run of wins.
    function winStreak(history, kind, context) {
      const list = Array.isArray(history) ? history : [];
      const withContext = context != null;
      const want = String(context == null ? "repo" : context);
      let n = 0;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind) continue;
        if (withContext && h.context !== want) continue;
        if (!h.ok) break;
        n += 1;
      }
      return n;
    }

    // Newest ok and failed time for one kind (and optional context), so status
    // can show when an action last worked and when it last failed.
    function lastOutcomeTimes(history, kind, context) {
      const list = Array.isArray(history) ? history : [];
      const withContext = context != null;
      const want = String(context == null ? "repo" : context);
      let ok = "";
      let fail = "";
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind) continue;
        if (withContext && h.context !== want) continue;
        if (h.ok && !ok) ok = typeof h.ts === "string" ? h.ts : "";
        else if (!h.ok && !fail) fail = typeof h.ts === "string" ? h.ts : "";
        if (ok && fail) break;
      }
      return { ok: ok, fail: fail };
    }

    // Newest ok and failed detail for one kind (and optional context), so
    // status can show why an action last worked and why it last failed.
    function lastOutcomeDetails(history, kind, context) {
      const list = Array.isArray(history) ? history : [];
      const withContext = context != null;
      const want = String(context == null ? "repo" : context);
      let ok = "";
      let fail = "";
      let gotOk = false;
      let gotFail = false;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind) continue;
        if (withContext && h.context !== want) continue;
        const detail = typeof h.detail === "string" ? h.detail.slice(0, BLOCK_DETAIL_MAX) : "";
        if (h.ok && !gotOk) {
          ok = detail;
          gotOk = true;
        } else if (!h.ok && !gotFail) {
          fail = detail;
          gotFail = true;
        }
        if (gotOk && gotFail) break;
      }
      return { ok: ok, fail: fail };
    }

    // Wins and tries over the newest outcomes (any kind), so status can show
    // whether the agent is doing better or worse than its all-time hit rate.
    function recentOutcomes(history, windowSize) {
      const list = Array.isArray(history) ? history : [];
      const size = Number.isFinite(Number(windowSize)) ? Math.max(1, Math.floor(Number(windowSize))) : RECENT_WINDOW;
      let wins = 0;
      let tries = 0;
      for (let i = list.length - 1; i >= 0 && tries < size; i -= 1) {
        const h = list[i];
        if (!h) continue;
        tries += 1;
        if (h.ok) wins += 1;
      }
      return { wins: wins, tries: tries };
    }

    // Keep only valid fields so a hand-edited or older file can never crash a cycle.
    function sanitizeMemory(raw) {
      const out = emptyMemory();
      if (!isObj(raw)) return out;
      const needKindStreak = [];
      if (isObj(raw.stats)) {
        Object.keys(raw.stats).forEach(function (kind) {
          const s = raw.stats[kind];
          if (!kind || !isObj(s)) return;
          const wins = count(s.wins);
          const losses = count(s.losses);
          const tries = Math.max(count(s.tries), wins + losses);
          if (!wins && !losses && !tries) return;
          out.stats[kind] = {
            wins: wins,
            losses: losses,
            tries: tries,
            streak: count(s.streak),
            blocks: count(s.blocks),
            recoveries: count(s.recoveries),
            last: typeof s.last === "string" ? s.last : "",
          };
          if (!Object.prototype.hasOwnProperty.call(s, "streak")) needKindStreak.push(kind);
        });
      }
      const needCtxStreak = [];
      if (isObj(raw.contexts)) {
        Object.keys(raw.contexts).forEach(function (key) {
          const s = raw.contexts[key];
          if (!key || !isObj(s)) return;
          const wins = count(s.wins);
          const losses = count(s.losses);
          const tries = Math.max(count(s.tries), wins + losses);
          if (!wins && !losses && !tries) return;
          out.contexts[key] = {
            wins: wins,
            losses: losses,
            tries: tries,
            streak: count(s.streak),
            blocks: count(s.blocks),
            recoveries: count(s.recoveries),
            last: typeof s.last === "string" ? s.last : "",
          };
          if (!Object.prototype.hasOwnProperty.call(s, "streak")) needCtxStreak.push(key);
        });
      }
      if (Array.isArray(raw.blocked)) {
        const seen = {};
        raw.blocked.forEach(function (b) {
          if (!isObj(b) || !b.kind) return;
          const kind = String(b.kind);
          const context = String(b.context == null ? "repo" : b.context);
          const key = kind + "\u0000" + context;
          if (seen[key]) return;
          seen[key] = 1;
          out.blocked.push({
            kind: kind,
            context: context,
            failures: Math.max(BLOCK_AFTER, count(b.failures) || BLOCK_AFTER),
            since: typeof b.since === "string" ? b.since : "",
            until: typeof b.until === "string" ? b.until : "",
            detail: typeof b.detail === "string" ? b.detail.slice(0, BLOCK_DETAIL_MAX) : "",
          });
        });
      }
      if (Array.isArray(raw.history)) {
        const list = [];
        raw.history.forEach(function (h) {
          if (!isObj(h) || !h.kind || typeof h.ok !== "boolean") return;
          list.push({
            ts: typeof h.ts === "string" ? h.ts : "",
            kind: String(h.kind),
            context: String(h.context == null ? "repo" : h.context),
            score: Number.isFinite(Number(h.score)) ? Number(h.score) : 0,
            ok: h.ok === true,
            detail: typeof h.detail === "string" ? h.detail : "",
          });
        });
        out.history = list.slice(-HISTORY_MAX);
      }
      needKindStreak.forEach(function (kind) {
        out.stats[kind].streak = kindFailureStreak(out.history, kind);
      });
      needCtxStreak.forEach(function (key) {
        const at = key.indexOf(CTX_SEP);
        if (at < 0) return;
        out.contexts[key].streak = failureStreak(out.history, key.slice(0, at), key.slice(at + CTX_SEP.length));
      });
      // Older memory (or a partially filled map) has no context stats yet:
      // rebuild the missing scopes from the saved history.
      const derived = {};
      out.history.forEach(function (h) {
        const key = contextKey(h.kind, h.context);
        if (!derived[key]) derived[key] = { wins: 0, losses: 0, tries: 0, streak: 0, blocks: 0, recoveries: 0, last: "" };
        const s = derived[key];
        s.tries += 1;
        if (h.ok) s.wins += 1;
        else s.losses += 1;
        if (h.ts && (!s.last || h.ts > s.last)) s.last = h.ts;
      });
      Object.keys(derived).forEach(function (key) {
        if (out.contexts[key]) return;
        const at = key.indexOf(CTX_SEP);
        if (at < 0) return;
        const d = derived[key];
        d.streak = failureStreak(out.history, key.slice(0, at), key.slice(at + CTX_SEP.length));
        out.contexts[key] = d;
      });
      if (isObj(raw.last_observation)) {
        const o = raw.last_observation;
        out.last_observation = {
          ts: typeof o.ts === "string" ? o.ts : "",
          version: typeof o.version === "string" ? o.version : "",
          checks_ok: count(o.checks_ok),
          checks_failed: count(o.checks_failed),
          failing: Array.isArray(o.failing) ? o.failing.filter(function (x) { return typeof x === "string"; }).slice(0, 8) : [],
          tests_total: count(o.tests_total),
          tests_passed: count(o.tests_passed),
          tests_failed: count(o.tests_failed),
          errors: count(o.errors),
          chosen: typeof o.chosen === "string" ? o.chosen : "",
          ms: count(o.ms),
          tests_ms: count(o.tests_ms),
          checks_ms: count(o.checks_ms),
        };
      }
      if (isObj(raw.test_cache)) {
        const c = raw.test_cache;
        if (typeof c.fp === "string" && c.fp && typeof c.at === "string" && c.at && count(c.total) > 0) {
          out.test_cache = {
            fp: c.fp,
            total: count(c.total),
            passed: count(c.passed),
            failed: count(c.failed),
            skipped: count(c.skipped),
            at: c.at,
          };
        }
      }
      if (isObj(raw.ci_cache)) {
        const c = raw.ci_cache;
        if (
          typeof c.repo === "string" && c.repo &&
          typeof c.at === "string" && c.at &&
          isObj(c.last) &&
          typeof c.last.status === "string" &&
          typeof c.last.conclusion === "string"
        ) {
          out.ci_cache = {
            repo: c.repo,
            at: c.at,
            last: {
              status: c.last.status,
              conclusion: c.last.conclusion,
              headSha: typeof c.last.headSha === "string" ? c.last.headSha : "",
              workflow: typeof c.last.workflow === "string" ? c.last.workflow : "",
            },
          };
        }
      }
      return out;
    }

    // Strict check used by the memory_valid signal. Returns { ok, detail }.
    function validateMemory(raw) {
      if (!isObj(raw)) return { ok: false, detail: "memory is not an object" };
      if (raw.version !== MEMORY_VERSION) return { ok: false, detail: "memory version is not " + MEMORY_VERSION };
      if (!isObj(raw.stats)) return { ok: false, detail: "memory stats is not an object" };
      if (!Array.isArray(raw.blocked)) return { ok: false, detail: "memory blocked is not a list" };
      if (!Array.isArray(raw.history)) return { ok: false, detail: "memory history is not a list" };
      const kinds = Object.keys(raw.stats);
      for (let i = 0; i < kinds.length; i += 1) {
        const kind = kinds[i];
        const s = raw.stats[kind];
        if (!isObj(s)) return { ok: false, detail: "stat " + kind + " is not an object" };
        for (const field of ["wins", "losses", "tries"]) {
          if (!Number.isFinite(Number(s[field])) || Number(s[field]) < 0) {
            return { ok: false, detail: "stat " + kind + " has a bad " + field };
          }
        }
        if (s.streak !== undefined && (!Number.isFinite(Number(s.streak)) || Number(s.streak) < 0)) {
          return { ok: false, detail: "stat " + kind + " has a bad streak" };
        }
        for (const field of ["blocks", "recoveries"]) {
          if (s[field] !== undefined && (!Number.isFinite(Number(s[field])) || Number(s[field]) < 0)) {
            return { ok: false, detail: "stat " + kind + " has a bad " + field };
          }
        }
        if (typeof s.last !== "string") return { ok: false, detail: "stat " + kind + " has a bad last time" };
      }
      if (raw.contexts !== undefined) {
        if (!isObj(raw.contexts)) return { ok: false, detail: "memory contexts is not an object" };
        const keys = Object.keys(raw.contexts);
        for (let i = 0; i < keys.length; i += 1) {
          const key = keys[i];
          const c = raw.contexts[key];
          if (!isObj(c)) return { ok: false, detail: "context " + key + " is not an object" };
          for (const field of ["wins", "losses", "tries"]) {
            if (!Number.isFinite(Number(c[field])) || Number(c[field]) < 0) {
              return { ok: false, detail: "context " + key + " has a bad " + field };
            }
          }
          if (c.streak !== undefined && (!Number.isFinite(Number(c.streak)) || Number(c.streak) < 0)) {
            return { ok: false, detail: "context " + key + " has a bad streak" };
          }
          for (const field of ["blocks", "recoveries"]) {
            if (c[field] !== undefined && (!Number.isFinite(Number(c[field])) || Number(c[field]) < 0)) {
              return { ok: false, detail: "context " + key + " has a bad " + field };
            }
          }
          if (typeof c.last !== "string") return { ok: false, detail: "context " + key + " has a bad last time" };
        }
      }
      for (let i = 0; i < raw.blocked.length; i += 1) {
        const b = raw.blocked[i];
        if (!isObj(b) || typeof b.kind !== "string" || !b.kind) return { ok: false, detail: "blocked entry " + i + " has no kind" };
        if (typeof b.context !== "string") return { ok: false, detail: "blocked entry " + i + " has no context" };
        if (!Number.isFinite(Number(b.failures)) || Number(b.failures) < BLOCK_AFTER) {
          return { ok: false, detail: "blocked entry " + i + " has fewer than " + BLOCK_AFTER + " failures" };
        }
        if (typeof b.since !== "string") return { ok: false, detail: "blocked entry " + i + " has no since time" };
        if (b.until !== undefined && typeof b.until !== "string") {
          return { ok: false, detail: "blocked entry " + i + " has a bad until time" };
        }
        if (b.detail !== undefined && typeof b.detail !== "string") {
          return { ok: false, detail: "blocked entry " + i + " has a bad detail" };
        }
      }
      for (let i = 0; i < raw.history.length; i += 1) {
        const h = raw.history[i];
        if (!isObj(h) || typeof h.kind !== "string" || !h.kind) return { ok: false, detail: "history entry " + i + " has no kind" };
        if (typeof h.context !== "string") return { ok: false, detail: "history entry " + i + " has no context" };
        if (typeof h.ok !== "boolean") return { ok: false, detail: "history entry " + i + " has no ok flag" };
        if (typeof h.ts !== "string") return { ok: false, detail: "history entry " + i + " has no time" };
        if (!Number.isFinite(Number(h.score))) return { ok: false, detail: "history entry " + i + " has a bad score" };
        if (typeof h.detail !== "string") return { ok: false, detail: "history entry " + i + " has a bad detail" };
      }
      if (raw.last_observation !== undefined && raw.last_observation !== null) {
        const o = raw.last_observation;
        if (!isObj(o) || typeof o.ts !== "string" || typeof o.version !== "string") {
          return { ok: false, detail: "last observation has a bad shape" };
        }
        for (const field of ["checks_ok", "checks_failed", "tests_total", "tests_passed", "tests_failed", "errors"]) {
          if (!Number.isFinite(Number(o[field])) || Number(o[field]) < 0) {
            return { ok: false, detail: "last observation has a bad " + field };
          }
        }
        if (!Array.isArray(o.failing)) return { ok: false, detail: "last observation has no failing list" };
        if (typeof o.chosen !== "string") return { ok: false, detail: "last observation has a bad chosen" };
        if (o.ms !== undefined && (!Number.isFinite(Number(o.ms)) || Number(o.ms) < 0)) {
          return { ok: false, detail: "last observation has a bad ms" };
        }
        if (o.tests_ms !== undefined && (!Number.isFinite(Number(o.tests_ms)) || Number(o.tests_ms) < 0)) {
          return { ok: false, detail: "last observation has a bad tests_ms" };
        }
        if (o.checks_ms !== undefined && (!Number.isFinite(Number(o.checks_ms)) || Number(o.checks_ms) < 0)) {
          return { ok: false, detail: "last observation has a bad checks_ms" };
        }
      }
      if (raw.test_cache !== undefined && raw.test_cache !== null) {
        const c = raw.test_cache;
        if (!isObj(c) || typeof c.fp !== "string" || !c.fp || typeof c.at !== "string" || !c.at) {
          return { ok: false, detail: "test cache has a bad shape" };
        }
        for (const field of ["total", "passed", "failed", "skipped"]) {
          if (!Number.isFinite(Number(c[field])) || Number(c[field]) < 0) {
            return { ok: false, detail: "test cache has a bad " + field };
          }
        }
      }
      if (raw.ci_cache !== undefined && raw.ci_cache !== null) {
        const c = raw.ci_cache;
        if (!isObj(c) || typeof c.repo !== "string" || !c.repo || typeof c.at !== "string" || !c.at || !isObj(c.last)) {
          return { ok: false, detail: "ci cache has a bad shape" };
        }
        if (typeof c.last.status !== "string" || typeof c.last.conclusion !== "string") {
          return { ok: false, detail: "ci cache has a bad last run" };
        }
        for (const field of ["headSha", "workflow"]) {
          if (c.last[field] !== undefined && typeof c.last[field] !== "string") {
            return { ok: false, detail: "ci cache has a bad " + field };
          }
        }
      }
      return { ok: true, detail: "memory is valid" };
    }

    function statRate(s) {
      const wins = s ? count(s.wins) : 0;
      const losses = s ? count(s.losses) : 0;
      return (wins + 1) / (wins + losses + 2);
    }

    // Laplace prior: (wins + 1) / (wins + losses + 2). A new kind starts at 0.5.
    function rate(kind, memory) {
      const mem = memory || emptyMemory();
      return statRate(mem.stats && mem.stats[kind]);
    }

    // Context-aware rate: the same action can work in one scope and fail in another.
    function contextRate(kind, context, memory) {
      const mem = memory || emptyMemory();
      const s = mem.contexts && mem.contexts[contextKey(kind, context)];
      if (s && count(s.tries) > 0) return statRate(s);
      return rate(kind, mem);
    }

    // Recency-weighted rate: the newest outcomes count more, so it reacts faster.
    function recentRate(kind, memory) {
      const mem = memory || emptyMemory();
      const list = Array.isArray(mem.history) ? mem.history : [];
      let wins = 0;
      let losses = 0;
      let weight = 1;
      let seen = 0;
      for (let i = list.length - 1; i >= 0 && seen < RECENT_WINDOW; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind) continue;
        if (h.ok) wins += weight;
        else losses += weight;
        weight *= RECENT_DECAY;
        seen += 1;
      }
      if (!seen) return rate(kind, mem);
      return (wins + 1) / (wins + losses + 2);
    }

    // Recency-weighted rate for one scope: the newest outcomes in that scope
    // count more, and older ones fall off faster than the all-time rate.
    function contextRecentRate(kind, context, memory) {
      const mem = memory || emptyMemory();
      const list = Array.isArray(mem.history) ? mem.history : [];
      const want = String(context == null ? "repo" : context);
      let wins = 0;
      let losses = 0;
      let weight = 1;
      let seen = 0;
      for (let i = list.length - 1; i >= 0 && seen < RECENT_WINDOW; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind || h.context !== want) continue;
        if (h.ok) wins += weight;
        else losses += weight;
        weight *= RECENT_DECAY;
        seen += 1;
      }
      if (!seen) return contextRate(kind, context, mem);
      return (wins + 1) / (wins + losses + 2);
    }

    // Time-aware recency: outcomes fade by wall-clock age (3 day half-life)
    // instead of only by position, so old wins do not hide fresh losses.
    function timeWeightedRate(kind, context, memory, atIso) {
      const mem = memory || emptyMemory();
      const list = Array.isArray(mem.history) ? mem.history : [];
      const now = parseTime(atIso || nowIso());
      const withContext = context != null;
      const want = String(context == null ? "repo" : context);
      let wins = 0;
      let losses = 0;
      let weight = 1;
      let seen = 0;
      for (let i = list.length - 1; i >= 0 && seen < RECENT_WINDOW; i -= 1) {
        const h = list[i];
        if (!h || h.kind !== kind) continue;
        if (withContext && h.context !== want) continue;
        let w = weight;
        const ts = parseTime(h.ts);
        if (Number.isFinite(now) && Number.isFinite(ts)) {
          w = Math.pow(0.5, Math.max(0, now - ts) / TIME_HALF_LIFE_MS);
        }
        if (h.ok) wins += w;
        else losses += w;
        weight *= RECENT_DECAY;
        seen += 1;
      }
      if (!seen) return withContext ? contextRate(kind, context, mem) : rate(kind, mem);
      return (wins + 1) / (wins + losses + 2);
    }

    function timeRecentRate(kind, memory, atIso) {
      return timeWeightedRate(kind, null, memory, atIso);
    }

    function contextTimeRecentRate(kind, context, memory, atIso) {
      return timeWeightedRate(kind, context, memory, atIso);
    }

    // Blend: 55% context rate, 30% recent rate for the same scope (the kind
    // recent rate until that scope has outcomes), 15% kind rate.
    function effectiveRate(kind, context, memory) {
      const mem = memory || emptyMemory();
      const base = rate(kind, mem);
      const ctxStats = mem.contexts && mem.contexts[contextKey(kind, context)];
      const hasCtx = !!(ctxStats && count(ctxStats.tries) > 0);
      const ctx = hasCtx ? statRate(ctxStats) : base;
      const rec = hasCtx ? contextRecentRate(kind, context, mem) : recentRate(kind, mem);
      if (ctx === base && rec === base) return base;
      return 0.55 * ctx + 0.30 * rec + 0.15 * base;
    }

    // Confidence grows with the number of tries: tries / (tries + 4).
    function confidenceFromTries(tries) {
      const n = count(tries);
      return n / (n + CONFIDENCE_PRIOR);
    }

    // Wilson score lower bound (95% by default): how low the true success
    // rate can still be with the outcomes seen so far. No tries keeps the
    // 0.5 prior, and a long run of wins raises the bound toward the rate.
    function wilsonLower(wins, losses, z) {
      const w = count(wins);
      const l = count(losses);
      const n = w + l;
      if (n <= 0) return 0.5;
      const zz = Number.isFinite(Number(z)) && Number(z) > 0 ? Number(z) : WILSON_Z;
      const p = w / n;
      const denom = 1 + (zz * zz) / n;
      const center = p + (zz * zz) / (2 * n);
      const margin = zz * Math.sqrt((p * (1 - p)) / n + (zz * zz) / (4 * n * n));
      return clamp01((center - margin) / denom);
    }

    function labelFromTries(tries) {
      const n = count(tries);
      if (n >= 5) return "high";
      if (n >= 2) return "medium";
      return "low";
    }

    function confidence(kind, memory) {
      const mem = memory || emptyMemory();
      const s = mem.stats && mem.stats[kind];
      return confidenceFromTries(s ? s.tries : 0);
    }

    function confidenceLabel(kind, memory) {
      const mem = memory || emptyMemory();
      const s = mem.stats && mem.stats[kind];
      return labelFromTries(s ? s.tries : 0);
    }

    function contextConfidence(kind, context, memory) {
      const mem = memory || emptyMemory();
      const s = mem.contexts && mem.contexts[contextKey(kind, context)];
      return confidenceFromTries(s ? s.tries : 0);
    }

    function contextConfidenceLabel(kind, context, memory) {
      const mem = memory || emptyMemory();
      const s = mem.contexts && mem.contexts[contextKey(kind, context)];
      return labelFromTries(s ? s.tries : 0);
    }

    function scoreCandidate(base, rateValue) {
      return clamp01(base) * (0.25 + 0.75 * clamp01(rateValue));
    }

    function totalTries(memory) {
      const mem = memory || emptyMemory();
      const stats = mem.stats && isObj(mem.stats) ? mem.stats : {};
      let total = 0;
      Object.keys(stats).forEach(function (kind) {
        total += count(stats[kind] && stats[kind].tries);
      });
      return total;
    }

    function totalWins(memory) {
      const mem = memory || emptyMemory();
      const stats = mem.stats && isObj(mem.stats) ? mem.stats : {};
      let wins = 0;
      Object.keys(stats).forEach(function (kind) {
        wins += count(stats[kind] && stats[kind].wins);
      });
      return wins;
    }

    function scaleFromHit(hit) {
      const raw = 1 + (0.5 - hit) * EXPLORE_SPREAD;
      return Math.max(1 - EXPLORE_SPREAD / 2, Math.min(1 + EXPLORE_SPREAD / 2, raw));
    }

    // Adaptive exploration: after misses (low overall hit rate) the agent
    // explores more, and after wins it exploits more. The bonus is scaled by
    // 1.25 at a 0% hit rate, 1.0 at 50% and 0.75 at 100%, with no tries at 1.
    function exploreScale(memory) {
      const mem = memory || emptyMemory();
      const total = totalTries(mem);
      if (!total) return 1;
      return scaleFromHit(totalWins(mem) / total);
    }

    // Scope hit rate: the action scope (kind and context) first, then the kind
    // alone, then the whole memory. Returns null when nothing has been tried.
    function scopeHitRate(kind, context, memory) {
      const mem = memory || emptyMemory();
      if (context != null && context !== "") {
        const ctx = mem.contexts && mem.contexts[contextKey(kind, context)];
        if (ctx && count(ctx.tries) > 0) return { rate: count(ctx.wins) / count(ctx.tries), source: "context" };
      }
      const s = mem.stats && mem.stats[kind];
      if (s && count(s.tries) > 0) return { rate: count(s.wins) / count(s.tries), source: "kind" };
      const total = totalTries(mem);
      if (!total) return null;
      return { rate: totalWins(mem) / total, source: "overall" };
    }

    // Scope-aware exploration: a scope that keeps failing explores more, a
    // scope that keeps winning exploits more; an untried scope falls back to
    // its kind and then to the overall hit rate.
    function exploreScaleFor(kind, context, memory) {
      const sc = scopeHitRate(String(kind == null ? "" : kind), context, memory);
      if (!sc) return 1;
      return scaleFromHit(sc.rate);
    }

    function candidateTries(kind, context, memory) {
      const mem = memory || emptyMemory();
      const ctx = mem.contexts && mem.contexts[contextKey(kind, context)];
      if (ctx && count(ctx.tries) > 0) return count(ctx.tries);
      const s = mem.stats && mem.stats[kind];
      return s ? count(s.tries) : 0;
    }

    // Tries fade with wall-clock age, so a stale action counts as less tried
    // and gets a bigger exploration bonus again.
    function effectiveTries(kind, context, memory, atIso) {
      const mem = memory || emptyMemory();
      const ctx = mem.contexts && mem.contexts[contextKey(kind, context)];
      const s = mem.stats && mem.stats[kind];
      const src = ctx && count(ctx.tries) > 0 ? ctx : s;
      if (!src) return 0;
      const tries = count(src.tries);
      const last = parseTime(src.last);
      const now = parseTime(atIso || nowIso());
      if (Number.isFinite(last) && Number.isFinite(now) && now > last) {
        return tries * Math.pow(0.5, (now - last) / TIME_HALF_LIFE_MS);
      }
      return tries;
    }

    // One failure is a warning, not a block yet: the action stays allowed but
    // loses a small part of its score so a healthy action can go first. A
    // blocked action is handled by the cooldown instead, so only a streak of
    // exactly one gets the caution. With a time given, the caution fades with
    // wall-clock age (the same 3 day half-life as the rates): an old one-off
    // failure should not keep a fresh try down forever.
    function cautionPenalty(candidate, memory, atIso) {
      const mem = memory || emptyMemory();
      const c = isObj(candidate) ? candidate : {};
      const kind = String(c.kind == null ? "" : c.kind);
      const context = String(c.context == null ? "repo" : c.context);
      const history = Array.isArray(mem.history) ? mem.history : [];
      const streak = failureStreak(history, kind, context);
      if (streak !== 1) return 0;
      if (atIso == null) return CAUTION_PENALTY;
      let lastTs = NaN;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        const h = history[i];
        if (h && h.kind === kind && h.context === context) {
          lastTs = parseTime(h.ts);
          break;
        }
      }
      const now = parseTime(atIso);
      if (!Number.isFinite(lastTs) || !Number.isFinite(now)) return CAUTION_PENALTY;
      const age = Math.max(0, now - lastTs);
      return CAUTION_PENALTY * Math.pow(0.5, age / TIME_HALF_LIFE_MS);
    }

    // Momentum: a scope on a win streak of 2 or more gets a small score bonus
    // (1% per extra win, up to 2 steps) so a proven action keeps going first.
    // The bonus stays below the scope exploration gap, so a failing scope still
    // explores. It fades with wall-clock age (3 day half-life) like the
    // caution, and a fresh failure resets the streak and the bonus with it.
    function momentumBonus(candidate, memory, atIso) {
      const mem = memory || emptyMemory();
      const c = isObj(candidate) ? candidate : {};
      const kind = String(c.kind == null ? "" : c.kind);
      const withContext = c.context != null;
      const context = withContext ? String(c.context) : null;
      const history = Array.isArray(mem.history) ? mem.history : [];
      const streak = winStreak(history, kind, context);
      if (streak < MOMENTUM_MIN) return 0;
      const steps = Math.min(streak - (MOMENTUM_MIN - 1), MOMENTUM_CAP);
      const base = MOMENTUM_STEP * steps;
      if (atIso == null) return base;
      let lastTs = NaN;
      for (let i = history.length - 1; i >= 0; i -= 1) {
        const h = history[i];
        if (!h || h.kind !== kind) continue;
        if (withContext && h.context !== context) continue;
        lastTs = parseTime(h.ts);
        break;
      }
      const now = parseTime(atIso);
      if (!Number.isFinite(lastTs) || !Number.isFinite(now)) return base;
      return base * Math.pow(0.5, Math.max(0, now - lastTs) / TIME_HALF_LIFE_MS);
    }

    // Retry bonus: a scope that is still in the blocked list but has waited
    // out its cooldown gets a small score bonus, so the agent tries it again
    // instead of leaving it buried by its old losses. A fresh failure re-blocks
    // it and a win clears the entry, so the bonus goes away either way.
    function retryBonus(candidate, memory, atIso) {
      const mem = memory || emptyMemory();
      const c = isObj(candidate) ? candidate : {};
      const kind = String(c.kind == null ? "" : c.kind);
      if (!kind) return 0;
      const context = String(c.context == null ? "repo" : c.context);
      const entry = blockEntry(kind, context, mem);
      if (!entry) return 0;
      if (isBlocked(kind, context, mem, atIso || nowIso())) return 0;
      return RETRY_BONUS;
    }

    // UCB exploration: a candidate tried fewer times gets a bigger bonus, so
    // a close, uncertain action gets a fair chance next to a well-known one.
    function ucbBonus(candidate, memory, atIso) {
      const mem = memory || emptyMemory();
      const c = isObj(candidate) ? candidate : {};
      const kind = String(c.kind == null ? "" : c.kind);
      const context = String(c.context == null ? "repo" : c.context);
      const base = clamp01(c.base);
      const total = totalTries(mem);
      const n = effectiveTries(kind, context, mem, atIso);
      const explore = Math.sqrt(Math.log(total + 2) / (n + 1));
      return UCB_C * base * explore * exploreScaleFor(kind, context, mem);
    }

    function ucbScore(candidate, memory, atIso) {
      const score = candidate && Number.isFinite(Number(candidate.score)) ? Number(candidate.score) : 0;
      const penalty = cautionPenalty(candidate, memory, atIso);
      return score * (1 - penalty) + ucbBonus(candidate, memory, atIso) + momentumBonus(candidate, memory, atIso) + retryBonus(candidate, memory, atIso);
    }

    // Pick the allowed candidate with the highest UCB score. Ties keep the
    // decide() order, which already prefers the higher base and fewer tries.
    function pickAllowed(candidates, memory, atIso) {
      const list = Array.isArray(candidates) ? candidates : [];
      let best = null;
      let bestScore = -Infinity;
      for (let i = 0; i < list.length; i += 1) {
        const c = list[i];
        if (!c) continue;
        const s = ucbScore(c, memory, atIso);
        if (s > bestScore + 1e-12) {
          best = c;
          bestScore = s;
        }
      }
      if (!best) return null;
      const bonus = ucbBonus(best, memory, atIso);
      return {
        candidate: best,
        score: ucbScore(best, memory, atIso),
        bonus: Math.max(0, bonus),
        caution: cautionPenalty(best, memory, atIso),
        momentum: momentumBonus(best, memory, atIso),
        retry: retryBonus(best, memory, atIso),
        explore_scale: exploreScaleFor(best.kind, best.context, memory),
      };
    }

    function blockEntry(kind, context, memory) {
      const mem = memory || emptyMemory();
      const list = Array.isArray(mem.blocked) ? mem.blocked : [];
      for (let i = 0; i < list.length; i += 1) {
        if (list[i] && list[i].kind === kind && list[i].context === context) return list[i];
      }
      return null;
    }

    // Cooldown grows after repeated failures: 6 hours for the first blocks,
    // then 12, 24 and so on, up to 7 days.
    function cooldownFor(failures, baseMs) {
      const base = Number.isFinite(Number(baseMs)) ? Math.max(0, Number(baseMs)) : COOLDOWN_MS;
      const fails = Math.max(BLOCK_AFTER, count(failures) || BLOCK_AFTER);
      const extra = Math.max(0, fails - COOLDOWN_BACKOFF_AFTER);
      const ms = base * Math.pow(2, extra);
      const cap = Math.max(base, MAX_COOLDOWN_MS);
      return Math.min(ms, cap);
    }

    function blockUntilOf(entry, cooldownMs) {
      if (!entry) return NaN;
      const until = parseTime(entry.until);
      if (Number.isFinite(until)) return until;
      const since = parseTime(entry.since);
      if (!Number.isFinite(since)) return NaN;
      return since + cooldownFor(entry.failures, cooldownMs);
    }

    // Without a time this asks "is it in the blocked list at all?" (the old
    // contract). With a time it also respects the cooldown: an expired block
    // can be tried again.
    function isBlocked(kind, context, memory, nowIso, cooldownMs) {
      const entry = blockEntry(kind, context, memory);
      if (!entry) return false;
      if (!nowIso) return true;
      const until = blockUntilOf(entry, cooldownMs);
      const now = parseTime(nowIso);
      if (!Number.isFinite(until) || !Number.isFinite(now)) return true;
      return now < until;
    }

    function cooldownLeft(kind, context, memory, nowIso, cooldownMs) {
      const entry = blockEntry(kind, context, memory);
      if (!entry) return 0;
      const until = blockUntilOf(entry, cooldownMs);
      const now = parseTime(nowIso);
      if (!Number.isFinite(until) || !Number.isFinite(now)) return 0;
      return Math.max(0, until - now);
    }

    function applyOutcome(memory, candidate, result, ts, options) {
      const mem = sanitizeMemory(memory);
      const opts = options || {};
      const cooldownMs = Number.isFinite(Number(opts.cooldownMs)) ? Math.max(0, Number(opts.cooldownMs)) : COOLDOWN_MS;
      const at = ts || nowIso();
      const ok = !!(result && result.ok);
      const kind = String(candidate.kind);
      const context = String(candidate.context == null ? "repo" : candidate.context);
      const detail = result && result.detail != null ? String(result.detail) : "";
      const score = Number.isFinite(Number(candidate.score)) ? Number(candidate.score) : 0;
      const key = contextKey(kind, context);

      mem.history.push({ ts: at, kind: kind, context: context, score: score, ok: ok, detail: detail });
      if (mem.history.length > HISTORY_MAX) mem.history = mem.history.slice(-HISTORY_MAX);

      const atIndex = mem.blocked.findIndex(function (b) {
        return b.kind === kind && b.context === context;
      });
      const recovered = ok && atIndex >= 0 ? 1 : 0;
      const blockedNow = !ok && atIndex < 0 && failureStreak(mem.history, kind, context) >= BLOCK_AFTER ? 1 : 0;

      const prev = mem.stats[kind] || { wins: 0, losses: 0, tries: 0, streak: 0, blocks: 0, recoveries: 0, last: "" };
      mem.stats[kind] = {
        wins: count(prev.wins) + (ok ? 1 : 0),
        losses: count(prev.losses) + (ok ? 0 : 1),
        tries: count(prev.tries) + 1,
        streak: ok ? 0 : count(prev.streak) + 1,
        blocks: count(prev.blocks) + blockedNow,
        recoveries: count(prev.recoveries) + recovered,
        last: at,
      };
      const prevCtx = mem.contexts[key] || { wins: 0, losses: 0, tries: 0, streak: 0, blocks: 0, recoveries: 0, last: "" };
      mem.contexts[key] = {
        wins: count(prevCtx.wins) + (ok ? 1 : 0),
        losses: count(prevCtx.losses) + (ok ? 0 : 1),
        tries: count(prevCtx.tries) + 1,
        streak: ok ? 0 : count(prevCtx.streak) + 1,
        blocks: count(prevCtx.blocks) + blockedNow,
        recoveries: count(prevCtx.recoveries) + recovered,
        last: at,
      };

      if (ok) {
        if (atIndex >= 0) mem.blocked.splice(atIndex, 1);
      } else {
        const streak = failureStreak(mem.history, kind, context);
        const failures = atIndex >= 0 ? Math.max(mem.blocked[atIndex].failures + 1, streak) : streak;
        const atMs = parseTime(at);
        const until = Number.isFinite(atMs) ? new Date(atMs + cooldownFor(failures, cooldownMs)).toISOString() : "";
        const reason = detail.slice(0, BLOCK_DETAIL_MAX);
        if (atIndex >= 0) {
          mem.blocked[atIndex].failures = failures;
          mem.blocked[atIndex].since = at;
          mem.blocked[atIndex].until = until;
          mem.blocked[atIndex].detail = reason;
        } else if (streak >= BLOCK_AFTER) {
          mem.blocked.push({ kind: kind, context: context, failures: failures, since: at, until: until, detail: reason });
        }
      }
      return mem;
    }

    // Compact snapshot of one observation so an idle cycle still leaves a record.
    function observationSummary(observation, ts, chosen, durationMs) {
      const obs = isObj(observation) ? observation : {};
      const checks = Array.isArray(obs.checks) ? obs.checks : [];
      const failing = [];
      let okCount = 0;
      for (let i = 0; i < checks.length; i += 1) {
        const c = checks[i];
        if (!c) continue;
        if (c.ok) okCount += 1;
        else if (failing.length < 8) failing.push(String(c.name || "check"));
      }
      const tests = isObj(obs.tests) ? obs.tests : {};
      return {
        ts: ts || nowIso(),
        version: String(obs.version || ""),
        checks_ok: okCount,
        checks_failed: checks.length - okCount,
        failing: failing,
        tests_total: count(tests.total),
        tests_passed: count(tests.passed),
        tests_failed: count(tests.failed),
        errors: Array.isArray(obs.errors) ? obs.errors.length : 0,
        chosen: chosen ? String(chosen.kind) + ":" + String(chosen.context == null ? "repo" : chosen.context) : "",
        ms: count(durationMs),
        tests_ms: count(tests.ms),
        checks_ms: Math.max(0, count(durationMs) - count(tests.ms)),
      };
    }

    function testCacheOf(observation) {
      const tests = observation && isObj(observation.tests) ? observation.tests : null;
      if (!tests || !tests.fingerprint) return null;
      if (tests.command === "skipped" || tests.command === "not run in the browser") return null;
      if (count(tests.total) <= 0 || count(tests.failed) > 0) return null;
      const at = typeof tests.cached_at === "string" && tests.cached_at
        ? tests.cached_at
        : (typeof observation.timestamp === "string" ? observation.timestamp : "");
      if (!at) return null;
      return {
        fp: String(tests.fingerprint),
        total: count(tests.total),
        passed: count(tests.passed),
        failed: 0,
        skipped: count(tests.skipped),
        at: at,
      };
    }

    function ciCacheOf(observation) {
      const ci = observation && isObj(observation.ci) ? observation.ci : null;
      if (!ci || !isObj(ci.last)) return null;
      const last = ci.last;
      if (typeof last.status !== "string" || !last.status || typeof last.conclusion !== "string") return null;
      const repo = typeof ci.repo === "string" && ci.repo ? ci.repo : "ezurinho/slither-wraith";
      const at = typeof ci.at === "string" && ci.at ? ci.at : (typeof observation.timestamp === "string" ? observation.timestamp : "");
      if (!at) return null;
      return {
        repo: repo,
        at: at,
        last: {
          status: last.status,
          conclusion: last.conclusion,
          headSha: typeof last.headSha === "string" ? last.headSha : "",
          workflow: typeof last.workflow === "string" ? last.workflow : "",
        },
      };
    }

    function withObservation(memory, observation, ts, chosen, durationMs) {
      const mem = sanitizeMemory(memory);
      if (observation) {
        mem.last_observation = observationSummary(observation, ts, chosen, durationMs);
        const cache = testCacheOf(observation);
        if (cache) mem.test_cache = cache;
        const ciCache = ciCacheOf(observation);
        if (ciCache) mem.ci_cache = ciCache;
      }
      return mem;
    }

    function memoryHealth(memory, nowIsoValue) {
      const mem = sanitizeMemory(memory);
      const now = nowIsoValue || nowIso();
      const nowMs = parseTime(now);
      const issues = [];
      let expired = 0;
      for (let i = 0; i < mem.blocked.length; i += 1) {
        const b = mem.blocked[i];
        if (!isBlocked(b.kind, b.context, mem, now)) expired += 1;
      }
      if (expired) issues.push(expired + " expired block" + (expired === 1 ? "" : "s"));
      if (mem.history.length > HISTORY_WARN) issues.push("history has " + mem.history.length + " entries");
      if (mem.test_cache && count(mem.test_cache.failed) > 0) issues.push("test cache has failures");
      if (mem.ci_cache) {
        const at = parseTime(mem.ci_cache.at);
        if (!Number.isFinite(at) || (Number.isFinite(nowMs) && nowMs - at > CACHE_STALE_MS)) issues.push("old CI cache");
      }
      return {
        ok: issues.length === 0,
        expired: expired,
        history: mem.history.length,
        detail: issues.length ? issues.join("; ") : "memory has no expired blocks, old caches or a long history",
      };
    }

    function pruneMemory(memory, nowIsoValue) {
      const mem = sanitizeMemory(memory);
      const now = nowIsoValue || nowIso();
      const nowMs = parseTime(now);
      const notes = [];
      const beforeBlocked = mem.blocked.length;
      mem.blocked = mem.blocked.filter(function (b) {
        return isBlocked(b.kind, b.context, mem, now);
      });
      if (mem.blocked.length !== beforeBlocked) {
        const n = beforeBlocked - mem.blocked.length;
        notes.push(n + " expired block" + (n === 1 ? "" : "s") + " removed");
      }
      if (mem.history.length > HISTORY_WARN) {
        const dropped = mem.history.length - HISTORY_TRIM_TO;
        mem.history = mem.history.slice(-HISTORY_TRIM_TO);
        notes.push(dropped + " old history entries dropped");
      }
      if (mem.test_cache && count(mem.test_cache.failed) > 0) {
        mem.test_cache = null;
        notes.push("failed test cache removed");
      }
      if (mem.ci_cache) {
        const at = parseTime(mem.ci_cache.at);
        if (!Number.isFinite(at) || (Number.isFinite(nowMs) && nowMs - at > CACHE_STALE_MS)) {
          mem.ci_cache = null;
          notes.push("old CI cache removed");
        }
      }
      return {
        memory: mem,
        changed: notes.length > 0,
        detail: notes.length ? notes.join(", ") : "memory is already clean",
      };
    }

    function summarize(memory, withLast, nowIsoValue) {
      const mem = sanitizeMemory(memory);
      const nowValue = nowIsoValue || nowIso();
      let wins = 0;
      let tries = 0;
      const perKind = {};
      Object.keys(mem.stats).sort().forEach(function (kind) {
        const s = mem.stats[kind];
        wins += s.wins;
        tries += s.tries;
        const contexts = {};
        const prefix = kind + CTX_SEP;
        Object.keys(mem.contexts).sort().forEach(function (key) {
          if (key.indexOf(prefix) !== 0) return;
          const c = mem.contexts[key];
          const ctx = key.slice(prefix.length);
          const ctxTimes = lastOutcomeTimes(mem.history, kind, ctx);
          const ctxDetails = lastOutcomeDetails(mem.history, kind, ctx);
          contexts[ctx] = {
            wins: c.wins,
            losses: c.losses,
            tries: c.tries,
            streak: c.streak,
            blocks: c.blocks,
            recoveries: c.recoveries,
            rate: statRate(c),
            recent_rate: contextRecentRate(kind, ctx, mem),
            time_rate: contextTimeRecentRate(kind, ctx, mem, nowValue),
            confidence: contextConfidence(kind, ctx, mem),
            confidence_label: contextConfidenceLabel(kind, ctx, mem),
            low_bound: wilsonLower(c.wins, c.losses),
            win_streak: winStreak(mem.history, kind, ctx),
            momentum: momentumBonus({ kind: kind, context: ctx }, mem, nowValue),
            retry: retryBonus({ kind: kind, context: ctx }, mem, nowValue),
            last: c.last || "",
            last_ok: ctxTimes.ok,
            last_fail: ctxTimes.fail,
            last_ok_detail: ctxDetails.ok,
            last_fail_detail: ctxDetails.fail,
            explore_scale: exploreScaleFor(kind, ctx, mem),
          };
        });
        let kindRetry = 0;
        for (let i = 0; i < mem.blocked.length; i += 1) {
          const b = mem.blocked[i];
          if (!b || b.kind !== kind) continue;
          const r = retryBonus({ kind: kind, context: b.context }, mem, nowValue);
          if (r > kindRetry) kindRetry = r;
        }
        const kindTimes = lastOutcomeTimes(mem.history, kind, null);
        const kindDetails = lastOutcomeDetails(mem.history, kind, null);
        perKind[kind] = {
          wins: s.wins,
          losses: s.losses,
          tries: s.tries,
          blocks: s.blocks,
          recoveries: s.recoveries,
          rate: rate(kind, mem),
          recent_rate: recentRate(kind, mem),
          time_rate: timeRecentRate(kind, mem, nowValue),
          confidence: confidence(kind, mem),
          confidence_label: confidenceLabel(kind, mem),
          low_bound: wilsonLower(s.wins, s.losses),
          win_streak: winStreak(mem.history, kind, null),
          momentum: momentumBonus({ kind: kind, context: null }, mem, nowValue),
          retry: kindRetry,
          streak: s.streak,
          last: s.last || "",
          last_ok: kindTimes.ok,
          last_fail: kindTimes.fail,
          last_ok_detail: kindDetails.ok,
          last_fail_detail: kindDetails.fail,
          explore_scale: exploreScaleFor(kind, null, mem),
          contexts: contexts,
        };
      });
      const hitRate = tries > 0 ? wins / tries : 0;
      const recent = recentOutcomes(mem.history, RECENT_WINDOW);
      const recentHit = recent.tries > 0 ? recent.wins / recent.tries : 0;
      const trend = recent.tries > 0
        ? (recentHit > hitRate + 0.05 ? "up" : (recentHit < hitRate - 0.05 ? "down" : "flat"))
        : "flat";
      const out = {
        hit_rate: hitRate,
        wins: wins,
        tries: tries,
        recent_hit_rate: recentHit,
        recent_tries: recent.tries,
        hit_trend: trend,
        explore_scale: exploreScale(mem),
        confidence: confidenceFromTries(tries),
        confidence_label: labelFromTries(tries),
        low_bound: wilsonLower(wins, tries - wins),
        per_kind: perKind,
        blocked: mem.blocked.map(function (b) {
          const entry = { kind: b.kind, context: b.context, failures: b.failures, since: b.since, until: b.until || "" };
          if (b.detail) entry.detail = b.detail;
          if (nowIsoValue) {
            const untilMs = blockUntilOf(b, COOLDOWN_MS);
            const nowMs = parseTime(nowIsoValue);
            entry.left_ms = Number.isFinite(untilMs) && Number.isFinite(nowMs) ? Math.max(0, untilMs - nowMs) : 0;
          }
          return entry;
        }),
      };
      if (nowIsoValue) {
        let active = 0;
        for (let i = 0; i < mem.blocked.length; i += 1) {
          if (isBlocked(mem.blocked[i].kind, mem.blocked[i].context, mem, nowIsoValue)) active += 1;
        }
        out.blocked_active = active;
      }
      if (withLast) {
        out.last = mem.history.length ? mem.history[mem.history.length - 1] : null;
        out.last_observation = mem.last_observation || null;
        out.ci_cache = mem.ci_cache || null;
      }
      return out;
    }

    function reportLine(title, memory) {
      const sum = summarize(memory, false);
      const pct = sum.tries > 0 ? Math.round((sum.wins / sum.tries) * 100) : 0;
      const name = title ? String(title) : "nothing to do";
      return "agent: " + name + " \u00b7 hit rate " + pct + "% (" + sum.wins + "/" + sum.tries + ") \u00b7 " + sum.blocked.length + " blocked";
    }

    function checkOf(observation, name) {
      const list = observation && Array.isArray(observation.checks) ? observation.checks : [];
      for (let i = 0; i < list.length; i += 1) {
        if (list[i] && list[i].name === name) return list[i];
      }
      return null;
    }

    function rankCandidates(observation, memory, rules) {
      const mem = sanitizeMemory(memory);
      const out = [];
      const list = Array.isArray(rules) ? rules : [];
      for (let i = 0; i < list.length; i += 1) {
        let raw = null;
        try {
          raw = list[i](observation || {});
        } catch (_) {
          raw = null;
        }
        if (!raw) continue;
        const items = Array.isArray(raw) ? raw : [raw];
        for (let j = 0; j < items.length; j += 1) {
          const c = items[j];
          if (!c || !c.kind) continue;
          const kind = String(c.kind);
          const context = String(c.context == null ? "repo" : c.context);
          const base = clamp01(c.base);
          out.push({
            id: kind + ":" + context,
            kind: kind,
            context: context,
            title: String(c.title || kind),
            reason: String(c.reason || ""),
            base: base,
            score: scoreCandidate(base, effectiveRate(kind, context, mem)),
            expected: String(c.expected || ""),
          });
        }
      }
      out.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        if (b.base !== a.base) return b.base - a.base;
        const ta = count(mem.stats[a.kind] && mem.stats[a.kind].tries);
        const tb = count(mem.stats[b.kind] && mem.stats[b.kind].tries);
        if (ta !== tb) return ta - tb;
        if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
        if (a.context !== b.context) return a.context < b.context ? -1 : 1;
        return 0;
      });
      return out;
    }

    function createAgent(adapter) {
      const env = adapter || {};
      const readMemory = typeof env.readMemory === "function" ? env.readMemory : function () { return null; };
      const writeMemory = typeof env.writeMemory === "function" ? env.writeMemory : function () {};
      const now = typeof env.now === "function" ? env.now : nowIso;
      const cooldownMs = Number.isFinite(Number(env.cooldownMs)) ? Math.max(0, Number(env.cooldownMs)) : COOLDOWN_MS;
      const observeFn = typeof env.observe === "function" ? env.observe : function () {
        return {
          version: "",
          tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: "" },
          checks: [],
          ci: { workflows: [], last: "unknown" },
          errors: [],
          deps: { missing: 0, outdated: 0, pinned: 0 },
          timestamp: now(),
        };
      };
      const rules = Array.isArray(env.rules) ? env.rules : [];
      const actions = isObj(env.actions) ? env.actions : {};

      function currentMemory() {
        return sanitizeMemory(readMemory());
      }

      function observe(options) {
        return observeFn(options || {});
      }

      function decide(observation, memory) {
        const mem = memory ? sanitizeMemory(memory) : currentMemory();
        return rankCandidates(observation, mem, rules);
      }

      function act(candidate, options) {
        if (!candidate || !candidate.kind) return { ok: false, changed: false, detail: "no candidate" };
        const fn = actions[candidate.kind];
        if (typeof fn !== "function") return { ok: false, changed: false, detail: "no action for " + candidate.kind };
        try {
          const res = fn(candidate, options || {});
          if (!res || typeof res !== "object") return { ok: false, changed: false, detail: "action returned nothing" };
          return { ok: res.ok === true, changed: res.changed === true, detail: res.detail == null ? "" : String(res.detail) };
        } catch (err) {
          return { ok: false, changed: false, detail: err && err.message ? err.message : String(err) };
        }
      }

      function learn(candidate, result, observation, durationMs) {
        const at = now();
        const mem = applyOutcome(currentMemory(), candidate, result, at, { cooldownMs: cooldownMs });
        const next = observation ? withObservation(mem, observation, at, candidate, durationMs) : mem;
        writeMemory(next);
        return summarize(next, false);
      }

      function status() {
        return summarize(currentMemory(), true, now());
      }

      function hit_rate() {
        return status().hit_rate;
      }

      function run_cycle(options) {
        const opts = options || {};
        const startedAt = Date.now();
        const obs = observe(opts);
        const observeMs = Math.max(0, Date.now() - startedAt);
        const rawBefore = readMemory();
        const memoryWasValid = rawBefore == null || validateMemory(rawBefore).ok;
        const before = sanitizeMemory(rawBefore);
        const at = now();
        const candidates = decide(obs, before);
        const skippedBlocked = [];
        const allowed = [];
        for (let i = 0; i < candidates.length; i += 1) {
          const c = candidates[i];
          if (isBlocked(c.kind, c.context, before, at, cooldownMs)) skippedBlocked.push(c.id);
          else allowed.push(c);
        }
        const picked = pickAllowed(allowed, before, at);
        const chosen = picked ? picked.candidate : null;
        const top = candidates.length ? candidates[0] : null;
        const topBlocked = !!(top && skippedBlocked.indexOf(top.id) >= 0);
        const explored = !!(chosen && top && top.id !== chosen.id);
        const exploreReason = explored ? (topBlocked ? "blocked" : "ucb") : "";
        let runnerUp = 0;
        if (chosen) {
          for (let i = 0; i < allowed.length; i += 1) {
            const c = allowed[i];
            if (!c || c.id === chosen.id) continue;
            const s = ucbScore(c, before, at);
            if (s > runnerUp) runnerUp = s;
          }
        }
        const margin = picked ? Math.max(0, picked.score - runnerUp) : 0;
        const chosenExplore = chosen ? exploreScaleFor(chosen.kind, chosen.context, before) : 0;
        const dry = opts.dryRun === true || opts["dry-run"] === true;
        if (dry) {
          return {
            observation: obs,
            candidates: candidates,
            chosen: chosen,
            result: null,
            dry_run: true,
            explored: explored,
            explored_from: explored && top ? top.id : "",
            explore_reason: exploreReason,
            chosen_ucb: picked ? picked.score : 0,
            chosen_caution: chosen ? cautionPenalty(chosen, before, at) : 0,
            chosen_momentum: chosen ? momentumBonus(chosen, before, at) : 0,
            chosen_retry: chosen ? retryBonus(chosen, before, at) : 0,
            chosen_margin: margin,
            chosen_explore_scale: chosenExplore,
            skipped_blocked: skippedBlocked,
            observe_ms: observeMs,
            memory: summarize(before, false, at),
            report_line: reportLine(chosen ? chosen.title : "", before),
          };
        }
        let result = null;
        if (chosen) {
          result = act(chosen, Object.assign({}, opts, { observation: obs }));
          learn(chosen, result, obs, observeMs);
        } else if (memoryWasValid) {
          writeMemory(withObservation(before, obs, at, null, observeMs));
        }
        const after = currentMemory();
        return {
          observation: obs,
          candidates: candidates,
          chosen: chosen,
          result: result,
          explored: explored,
          explored_from: explored && top ? top.id : "",
          explore_reason: exploreReason,
          chosen_ucb: picked ? picked.score : 0,
          chosen_caution: chosen ? cautionPenalty(chosen, before, at) : 0,
          chosen_momentum: chosen ? momentumBonus(chosen, before, at) : 0,
          chosen_retry: chosen ? retryBonus(chosen, before, at) : 0,
          chosen_margin: margin,
          chosen_explore_scale: chosenExplore,
          skipped_blocked: skippedBlocked,
          observe_ms: observeMs,
          memory: summarize(after, false, at),
          report_line: reportLine(chosen ? chosen.title : "", after),
        };
      }

      return {
        observe: observe,
        decide: decide,
        act: act,
        learn: learn,
        run_cycle: run_cycle,
        status: status,
        hit_rate: hit_rate,
        rate: function (kind) { return rate(kind, currentMemory()); },
        effective_rate: function (kind, context) { return effectiveRate(kind, context == null ? "repo" : context, currentMemory()); },
        confidence: function (kind) { return confidence(kind, currentMemory()); },
      };
    }

    return {
      MEMORY_VERSION: MEMORY_VERSION,
      HISTORY_MAX: HISTORY_MAX,
      BLOCK_AFTER: BLOCK_AFTER,
      COOLDOWN_MS: COOLDOWN_MS,
      MAX_COOLDOWN_MS: MAX_COOLDOWN_MS,
      COOLDOWN_BACKOFF_AFTER: COOLDOWN_BACKOFF_AFTER,
      RECENT_DECAY: RECENT_DECAY,
      RECENT_WINDOW: RECENT_WINDOW,
      CONFIDENCE_PRIOR: CONFIDENCE_PRIOR,
      UCB_C: UCB_C,
      EXPLORE_SPREAD: EXPLORE_SPREAD,
      TIME_HALF_LIFE_MS: TIME_HALF_LIFE_MS,
      CAUTION_PENALTY: CAUTION_PENALTY,
      MOMENTUM_STEP: MOMENTUM_STEP,
      MOMENTUM_CAP: MOMENTUM_CAP,
      MOMENTUM_MIN: MOMENTUM_MIN,
      RETRY_BONUS: RETRY_BONUS,
      WILSON_Z: WILSON_Z,
      BLOCK_DETAIL_MAX: BLOCK_DETAIL_MAX,
      HISTORY_WARN: HISTORY_WARN,
      HISTORY_TRIM_TO: HISTORY_TRIM_TO,
      CACHE_STALE_MS: CACHE_STALE_MS,
      contextKey: contextKey,
      emptyMemory: emptyMemory,
      sanitizeMemory: sanitizeMemory,
      validateMemory: validateMemory,
      rate: rate,
      contextRate: contextRate,
      recentRate: recentRate,
      contextRecentRate: contextRecentRate,
      timeRecentRate: timeRecentRate,
      contextTimeRecentRate: contextTimeRecentRate,
      effectiveRate: effectiveRate,
      confidence: confidence,
      confidenceLabel: confidenceLabel,
      contextConfidence: contextConfidence,
      contextConfidenceLabel: contextConfidenceLabel,
      wilsonLower: wilsonLower,
      score: scoreCandidate,
      totalTries: totalTries,
      exploreScale: exploreScale,
      exploreScaleFor: exploreScaleFor,
      scopeHitRate: scopeHitRate,
      candidateTries: candidateTries,
      effectiveTries: effectiveTries,
      cautionPenalty: cautionPenalty,
      momentumBonus: momentumBonus,
      retryBonus: retryBonus,
      ucbBonus: ucbBonus,
      ucbScore: ucbScore,
      pickAllowed: pickAllowed,
      blockEntry: blockEntry,
      cooldownFor: cooldownFor,
      isBlocked: isBlocked,
      cooldownLeft: cooldownLeft,
      failureStreak: failureStreak,
      kindFailureStreak: kindFailureStreak,
      winStreak: winStreak,
      lastOutcomeTimes: lastOutcomeTimes,
      lastOutcomeDetails: lastOutcomeDetails,
      recentOutcomes: recentOutcomes,
      applyOutcome: applyOutcome,
      observationSummary: observationSummary,
      withObservation: withObservation,
      testCacheOf: testCacheOf,
      ciCacheOf: ciCacheOf,
      memoryHealth: memoryHealth,
      pruneMemory: pruneMemory,
      summarize: summarize,
      reportLine: reportLine,
      checkOf: checkOf,
      rankCandidates: rankCandidates,
      createAgent: createAgent,
    };
  })();

  // Browser adapter for the panel line. It only reads local state (storage,
  // memory, staged update, mounted panel) and never sends a request.
  function makeBrowserAdapter() {
    const KEY = "sl.agent";
    const ARCHIVE_KEY = "sl.agent.archive";
    const PROBE_KEY = "sl.agent.probe";
    let fallback = null;

    function getRaw(key) {
      try { return localStorage.getItem(key); } catch (_) { return null; }
    }
    function setRaw(key, value) {
      try { localStorage.setItem(key, value); return true; } catch (_) { return false; }
    }
    function readRawMemory() {
      const raw = getRaw(KEY);
      if (raw == null || raw === "") return null;
      try { return JSON.parse(raw); } catch (_) { return "__bad__"; }
    }
    function check(observation, name) {
      return SlitherWraithAgentCore.checkOf(observation, name);
    }

    return {
      now: function () { return new Date().toISOString(); },
      readMemory: function () {
        const raw = readRawMemory();
        if (raw === "__bad__" || raw == null) return fallback;
        return raw;
      },
      writeMemory: function (mem) {
        fallback = mem;
        return setRaw(KEY, JSON.stringify(mem));
      },
      observe: function () {
        const raw = readRawMemory();
        const valid = raw !== null && raw !== "__bad__" && SlitherWraithAgentCore.validateMemory(raw).ok;
        let storageOk = false;
        try {
          localStorage.setItem(PROBE_KEY, "1");
          localStorage.removeItem(PROBE_KEY);
          storageOk = true;
        } catch (_) {
          storageOk = false;
        }
        let stageOk = true;
        let stageDetail = "no staged update";
        const stageRaw = getRaw("sl.upd.stage");
        if (stageRaw != null && stageRaw !== "") {
          const staged = typeof readStagedUpdate === "function" ? readStagedUpdate() : null;
          stageOk = !!staged;
          stageDetail = staged ? "staged update " + staged.v + " is valid" : "saved update is invalid or not newer";
        }
        let panelOk = false;
        try {
          const kids = document.body && document.body.children ? document.body.children : [];
          for (let i = 0; i < kids.length; i += 1) {
            const cls = String((kids[i] && kids[i].className) || "");
            if (cls.indexOf("sob-panel") >= 0 || cls.indexOf("sob-hud") >= 0) { panelOk = true; break; }
          }
        } catch (_) {
          panelOk = false;
        }
        const errors = [];
        try {
          const log = S && Array.isArray(S.log) ? S.log : [];
          for (let i = log.length - 1; i >= 0 && errors.length < 10; i -= 1) {
            const msg = String((log[i] && log[i].msg) || "");
            if (msg.indexOf("script error:") === 0) errors.push(msg.slice(0, 200));
          }
          if (S && S.lastErr && S.errCount > 0 && performance.now() - S.errAt < 60000) errors.unshift(String(S.lastErr));
        } catch (_) {}
        const memoryDetail = valid
          ? "memory is valid"
          : raw === null
            ? "no memory yet"
            : raw === "__bad__"
              ? "memory is not valid JSON"
              : SlitherWraithAgentCore.validateMemory(raw).detail;
        let healthOk = false;
        let healthDetail = "memory is missing";
        if (raw === "__bad__") healthDetail = "memory is invalid";
        else if (valid) {
          const health = SlitherWraithAgentCore.memoryHealth(raw, new Date().toISOString());
          healthOk = health.ok;
          healthDetail = health.detail;
        } else if (raw !== null) {
          healthDetail = "memory is invalid";
        }
        const checks = [
          { name: "storage", ok: storageOk, detail: storageOk ? "localStorage works" : "localStorage is blocked" },
          { name: "memory_valid", ok: valid, detail: memoryDetail },
          { name: "memory_health", ok: healthOk, detail: healthDetail },
          { name: "update_stage", ok: stageOk, detail: stageDetail },
          { name: "panel_mounted", ok: panelOk, detail: panelOk ? "panel and hud are mounted" : "panel is not mounted" },
        ];
        return {
          version: VERSION,
          tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: "not run in the browser" },
          checks: checks,
          ci: { workflows: [], last: "unknown" },
          errors: errors.slice(0, 10),
          deps: { missing: 0, outdated: 0, pinned: 0 },
          timestamp: new Date().toISOString(),
        };
      },
      rules: [
        function (obs) {
          const c = check(obs, "memory_valid");
          if (!c || c.ok) return null;
          return {
            kind: "repair_memory",
            context: "memory",
            title: "repair agent memory",
            reason: "agent memory is missing or invalid",
            base: 0.85,
            expected: "fresh memory saved in sl.agent",
          };
        },
        function (obs) {
          const mv = check(obs, "memory_valid");
          const mh = check(obs, "memory_health");
          if (!mv || !mv.ok || !mh || mh.ok) return null;
          return {
            kind: "prune_memory",
            context: "memory",
            title: "prune agent memory",
            reason: "memory has expired blocks or a long history",
            base: 0.5,
            expected: "clean memory saved in sl.agent",
          };
        },
        function (obs) {
          const c = check(obs, "update_stage");
          if (!c || c.ok) return null;
          return {
            kind: "drop_stale_update",
            context: "update",
            title: "drop stale update",
            reason: "a saved update is invalid or not newer",
            base: 0.75,
            expected: "stale update removed",
          };
        },
      ],
      actions: {
        repair_memory: function () {
          const raw = readRawMemory();
          let archived = false;
          if (raw === "__bad__") {
            if (setRaw(ARCHIVE_KEY, getRaw(KEY) || "")) archived = true;
          } else if (raw !== null && !SlitherWraithAgentCore.validateMemory(raw).ok) {
            if (setRaw(ARCHIVE_KEY, JSON.stringify({ at: new Date().toISOString(), memory: raw }))) archived = true;
          }
          const fresh = SlitherWraithAgentCore.emptyMemory();
          if (!setRaw(KEY, JSON.stringify(fresh))) {
            return { ok: false, changed: false, detail: "localStorage is blocked" };
          }
          fallback = fresh;
          return { ok: true, changed: true, detail: archived ? "memory archived and reset" : "memory started" };
        },
        prune_memory: function () {
          const raw = readRawMemory();
          if (raw === null || raw === "__bad__" || !SlitherWraithAgentCore.validateMemory(raw).ok) {
            return { ok: false, changed: false, detail: "memory is not valid" };
          }
          const res = SlitherWraithAgentCore.pruneMemory(raw, new Date().toISOString());
          if (!res.changed) return { ok: true, changed: false, detail: res.detail };
          if (!setRaw(KEY, JSON.stringify(res.memory))) {
            return { ok: false, changed: false, detail: "localStorage is blocked" };
          }
          fallback = res.memory;
          return { ok: true, changed: true, detail: res.detail };
        },
        drop_stale_update: function () {
          const had = getRaw("sl.upd.stage") != null;
          try {
            if (typeof dropStagedUpdate === "function") dropStagedUpdate();
            else localStorage.removeItem("sl.upd.stage");
          } catch (_) {}
          return { ok: true, changed: had, detail: had ? "stale update removed" : "no staged update" };
        },
      },
    };
  }

  if (typeof window !== "undefined") {
    try {
      window.SlitherWraithAgent = SlitherWraithAgentCore.createAgent(makeBrowserAdapter());
    } catch (_) {}
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = SlitherWraithAgentCore;
    module.exports.makeBrowserAdapter = makeBrowserAdapter;
  }

  /* ---------------- boot ---------------- */

  applyTheme();
  syncPanel();
  applyVisibility();
  applyPanelPos();
  applyName();
  if (document.hidden) startBg();
  checkUpdate(false);
  setInterval(function () { checkUpdate(false); }, 10 * 60 * 1000);
  (function () {
    const link = document.getElementById("sob-upd");
    if (link) link.addEventListener("click", function (ev) {
      ev.preventDefault();
      checkUpdate(true);
    });
    const get = document.getElementById("sob-upd-get");
    if (get) get.addEventListener("click", function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      const url = get.href;
      if (!url) return;
      const tag = (link && link.dataset && link.dataset.tag) || "";
      const box = document.getElementById("sob-upd-note");
      // A staged update is verified and waiting: a reload runs it now.
      if (link && link.dataset && link.dataset.ready === "1") {
        try {
          if (window.location && typeof window.location.reload === "function") { window.location.reload(); return; }
        } catch (_) {}
        try {
          if (typeof location !== "undefined" && typeof location.reload === "function") { location.reload(); return; }
        } catch (_) {}
        return;
      }
      saveVerifiedUpdate(url, tag, box).then(function (ok) {
        if (!ok && typeof window.open === "function") window.open(url, "_blank", "noopener");
      }).catch(function () {
        if (box) { box.textContent = "download failed - opening GitHub"; box.className = "sob-note on"; }
        if (typeof window.open === "function") window.open(url, "_blank", "noopener");
      });
    });
  })();
  if (CFG.human.stealth) {
    togglePanel(false);
    chip.textContent = "\u00b7";
  }
  window.addEventListener("beforeunload", function (e) {
    try { flushBudget(); } catch (_) {}
    if (CFG.closeWarn !== true || !CFG.enabled || S.halted) return;
    if (window.playing === false || !S.runOpen) return;
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    if (e) e.returnValue = "";
    return "";
  });
  window.addEventListener("pagehide", function () {
    try { flushBudget(); } catch (_) {}
  });

  setInterval(function () {
    try {
      paint();
    } catch (err) {
      noteError("paint", err);
    }
  }, 250);
  function runAgentCycle(options) {
    try {
      const agent = window.SlitherWraithAgent;
      if (!agent || typeof agent.run_cycle !== "function") return null;
      const report = agent.run_cycle(options || {});
      if (!report) return null;
      S.agentLine = report.report_line || "";
      S.agentSummary = report.memory || null;
      S.agentReport = report;
      try { paintAgent(); } catch (_) {}
      return report;
    } catch (err) {
      try { noteError("agent", err); } catch (_) {}
      return null;
    }
  }
  document[Symbol.for("f7a2")] = {
    CFG: CFG,
    S: S,
    save: saveCfg,
    dbg: { loopCapLabel: loopCapLabel, loopCapReached: loopCapReached, loopState: loopState, loopLine: loopLine, fpsState: fpsState, fpsLine: fpsLine, nextBackoff: nextBackoff, inputInterval: inputInterval, boostBudget: boostBudget, boostBudgetLine: boostBudgetLine, lastDays: lastDays, lastDaysLine: lastDaysLine, paintLast14: paintLast14, weekRecap: weekRecap, weekRecapLine: weekRecapLine, weekDelta: weekDelta, weekDeltaLine: weekDeltaLine, weekDeltaClass: weekDeltaClass, paintWeek: paintWeek, weekDeltaTime: weekDeltaTime, weekDeltaBest: weekDeltaBest, deltaSpan: deltaSpan, rateKMin: rateKMin, rateHalfHour: rateHalfHour, rateLine: rateLine, bestTimeLine: bestTimeLine, surviveStats: surviveStats, surviveLine: surviveLine, kpm: kpm, kpmLine: kpmLine, fmtKpm: fmtKpm, minimapView: minimapView, minimapPoint: minimapPoint, sessionSummary: sessionSummary, sessionSummaryLine: sessionSummaryLine, sessionClipText: sessionClipText, runDeltaText: runDeltaText, recordsOf: recordsOf, recordsLine: recordsLine, autoRestart: autoRestartTick, parseMetaVersion: parseMetaVersion, parseSumHash: parseSumHash, sha256Hex: sha256Hex, downloadBytes: downloadBytes, saveVerifiedUpdate: saveVerifiedUpdate, parseDigest: parseDigest, utf8Bytes: utf8Bytes, utf8Text: utf8Text, expectedHashes: expectedHashes, verifyBytes: verifyBytes, readStagedUpdate: readStagedUpdate, saveStagedUpdate: saveStagedUpdate, dropStagedUpdate: dropStagedUpdate, readFailedUpdate: readFailedUpdate, markFailedUpdate: markFailedUpdate, runStagedUpdate: runStagedUpdate, stageVerifiedUpdate: stageVerifiedUpdate, paintUpdate: paintUpdate, paintUpdateFromCache: paintUpdateFromCache, readUpdateCache: readUpdateCache, saveUpdateCache: saveUpdateCache, checkUpdate: checkUpdate, newerVersion: newerVersion, goalTarget: goalTarget, goalLabelText: goalLabelText, goalCurrent: goalCurrent, resetGoalState: resetGoalState, showGoalAlert: showGoalAlert, hideGoalAlert: hideGoalAlert, paintGoal: paintGoal, simulate: simulate, simTurnCap: simTurnCap, applyZoom: applyZoom, safeTick: safeTick, noteError: noteError, dangerAt: dangerAt, headDangerAt: headDangerAt, plan: plan, ownPad: ownPad, atEdge: atEdge, grid: bodyGrid, foodGrid: foodGrid, riskOf: riskOf, autoJoin: autoJoinTick, playButton: playButton, finishRun: finishRun, perceive: perceive, ownHitAt: ownHitAt, recordKill: recordKill, showRecap: showRecap, hideRecap: hideRecap, readPanelPos: readPanelPos, writePanelPos: writePanelPos, stuckTick: stuckTick, clusterDir: clusterDir, shieldDir: shieldDir, huntAssistDir: huntAssistDir, huntAssistScore: huntAssistScore, foodAt: foodAt, foodWeight: foodWeight, exportCfg: exportCfg, importCfg: importCfg, runsCsv: runsCsv, downloadText: downloadText, daysCsv: daysCsv, insightsOf: insightsOf, statsJson: statsJson, runTimeline: runTimeline, traceInfo: traceInfo, traceHeadline: traceHeadline, traceMix: traceMix, recordTrace: recordTrace, resetTrace: resetTrace, readGoalHist: readGoalHist, recordGoalDone: recordGoalDone, goalHistLine: goalHistLine, statsLine: statsLine, copySummary: copySummary, cueTones: cueTones, playCue: playCue, goalEta: goalEta, readDaily: readDaily, writeDaily: writeDaily, recordDaily: recordDaily, recentDays: recentDays, dayStamp: dayStamp, nearInfo: nearInfo, nearHeadDist: nearHeadDist, updateBoost: updateBoost, tiltShort: tiltShort, tiltStep: tiltStep, tiltLabel: tiltLabel, tiltLine: tiltLine, haltForTilt: haltForTilt, haltForChampion: haltForChampion, bgSupported: bgSupported, bgPump: bgPump, bgReady: bgReady, bgKick: bgKick, startBg: startBg, stopBg: stopBg, wakeSupported: wakeSupported, wakeWanted: wakeWanted, wakeHeld: wakeHeld, wakeState: wakeState, syncWake: syncWake, releaseWake: releaseWake, toggleBot: toggleBot, netOutage: netOutage, netGuardStep: netGuardStep, reconnectNeeded: reconnectNeeded, reconnectState: reconnectState, reconnectTick: reconnectTick, readBudget: readBudget, flushBudget: flushBudget, paceAt: paceAt, paceDelta: paceDelta, paceLine: paceLine, readPace: readPace, writePace: writePace, tick: tick, paint: paint, syncPanel: syncPanel, refreshServerList: refreshServerList, refreshSavedServers: refreshSavedServers, readSavedServers: readSavedServers, writeSavedServers: writeSavedServers, saveServer: saveServer, removeSavedServer: removeSavedServer, clearSavedServers: clearSavedServers, skinPrev: skinPrev, skinSet: skinSet, applyLowGraphics: applyLowGraphics, applyFilter: applyFilter, bestServer: bestServer, applyBestServer: applyBestServer, leaderboardRows: leaderboardRows, leaderboardLine: leaderboardLine, serverAddr: serverAddr, readName: readName, writeName: writeName, applyName: applyName, clearName: clearName, cosmeticMax: cosmeticMax, cosmeticUnlocked: cosmeticUnlocked, cosmeticCurrent: cosmeticCurrent, cosmeticApply: cosmeticApply, cosmeticNext: cosmeticNext, cosmeticPrev: cosmeticPrev, cosmeticClear: cosmeticClear, cosmeticLabel: cosmeticLabel, arenaInfo: arenaInfo, borderState: borderState, rankInfo: rankInfo, rankText: rankText, lengthOf: lengthOf, gamePing: gamePing, applyBackground: applyBackground, bgColorValue: bgColorValue, bgLabel: bgLabel, normBg: normBg, wallR: wallR, keyAction: keyAction, keyFor: keyFor, setKey: setKey, resetKeys: resetKeys, normKey: normKey, keyLabel: keyLabel, keysLineText: keysLineText, keyHelpHtml: keyHelpHtml, startRebind: startRebind, cancelRebind: cancelRebind, finishRebind: finishRebind, nearRate: () => S.nearRate, setNearRate: (v) => { S.nearRate = v; }, onKeyDown: onKeyDown, onWheel: onWheel, zoomStep: zoomStep, resetZoom: resetZoom, setZoom: setZoom, zoomValue: zoomValue, takeScreenshot: takeScreenshot, serverLabel: serverLabel, serverList: serverList, parseServer: parseServer, setServer: setServer, joinServer: joinServer, clearServer: clearServer, serverNowText: serverNowText, skinNext: skinNext, skinRandom: skinRandom, skinLabel: skinLabel, skinApply: skinApply, skinCurrent: skinCurrent, skinMax: skinMax, humanTick: humanTick, onBreak: onBreak, api: api, gameFps: gameFps, gameLag: gameLag, gameZoom: gameZoom, serverId: serverId, liveNick: liveNick, nameNowText: nameNowText, applyUiScale: applyUiScale, gameTurnRate: gameTurnRate, normAccent: normAccent, accentVars: accentVars, themeAccent: themeAccent, menuOpen: menuOpen, championInfo: championInfo, teamInfo: teamInfo, championTick: championTick, saveButton: saveButton, resetPanelPos: resetPanelPos, gameJoining: gameJoining, normChampionMsg: normChampionMsg, championInput: championInput, applyChampionMsg: applyChampionMsg, emptyChamp: emptyChamp, readChamp: readChamp, writeChamp: writeChamp, serverCopyText: serverCopyText, requestServerList: requestServerList, haltForGoal: haltForGoal, cosmeticRandom: cosmeticRandom, autoLowTick: autoLowTick, paintTabTitle: paintTabTitle, tabTitleText: tabTitleText, readNames: readNames, writeNames: writeNames, pushName: pushName, dailyBudgetMin: dailyBudgetMin, setDailyBudget: setDailyBudget, applySearch: applySearch, clearSearch: clearSearch, focusSearch: focusSearch, backupData: backupData, backupText: backupText, restoreData: restoreData, reloadAfterRestore: reloadAfterRestore, isBackup: isBackup, loadFileText: loadFileText, normTab: normTab, serverMatch: serverMatch, normFilter: normFilter, filterCss: filterCss, filterLabel: filterLabel, applyTheme: applyTheme, applyVisibility: applyVisibility, agentRun: runAgentCycle, agent: window.SlitherWraithAgent, paintAgent: paintAgent },
  };

  runAgentCycle();
  paint();
  requestAnimationFrame(frame);
  document[BOOT_OK] = VERSION;
  } catch (err) {
    try {
      const box = document.createElement("div");
      box.className = "sob sob-chip";
      box.style.display = "flex";
      box.style.maxWidth = "320px";
      box.style.whiteSpace = "normal";
      box.textContent = "slither wraith: " + (err && err.message ? err.message : String(err));
      (document.body || document.documentElement).appendChild(box);
    } catch (_) { /* nothing left to paint on */ }
    if (window.console && console.error) console.error("[slither-wraith] boot failed", err);
  }
})();
