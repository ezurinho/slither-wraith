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
