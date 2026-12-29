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
