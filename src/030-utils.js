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
