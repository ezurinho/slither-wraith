  /* ---------------- repo agent core ---------------- */

  // One small autonomous agent for this repo. No LLM and no chatbot: it runs
  // OBSERVE -> DECIDE -> ACT -> LEARN on real repo checks and saves every
  // outcome in memory. The same core runs in the userscript (window.SlitherWraithAgent)
  // and in the Node CLI (tools/agent-cli.mjs). Memory schema version 1:
  // { version, stats: { kind: { wins, losses, tries, last } }, blocked: [...], history: [...] }
  var SlitherWraithAgentCore = (function () {
    "use strict";

    const MEMORY_VERSION = 1;
    const HISTORY_MAX = 200;
    const BLOCK_AFTER = 2;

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

    function emptyMemory() {
      return { version: MEMORY_VERSION, stats: {}, blocked: [], history: [] };
    }

    // Keep only valid fields so a hand-edited or older file can never crash a cycle.
    function sanitizeMemory(raw) {
      const out = emptyMemory();
      if (!isObj(raw)) return out;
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
            last: typeof s.last === "string" ? s.last : "",
          };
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
        if (typeof s.last !== "string") return { ok: false, detail: "stat " + kind + " has a bad last time" };
      }
      for (let i = 0; i < raw.blocked.length; i += 1) {
        const b = raw.blocked[i];
        if (!isObj(b) || typeof b.kind !== "string" || !b.kind) return { ok: false, detail: "blocked entry " + i + " has no kind" };
        if (typeof b.context !== "string") return { ok: false, detail: "blocked entry " + i + " has no context" };
        if (!Number.isFinite(Number(b.failures)) || Number(b.failures) < BLOCK_AFTER) {
          return { ok: false, detail: "blocked entry " + i + " has fewer than " + BLOCK_AFTER + " failures" };
        }
        if (typeof b.since !== "string") return { ok: false, detail: "blocked entry " + i + " has no since time" };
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
      return { ok: true, detail: "memory is valid" };
    }

    // Laplace prior: (wins + 1) / (wins + losses + 2). A new kind starts at 0.5.
    function rate(kind, memory) {
      const mem = memory || emptyMemory();
      const s = mem.stats && mem.stats[kind];
      const wins = s ? count(s.wins) : 0;
      const losses = s ? count(s.losses) : 0;
      return (wins + 1) / (wins + losses + 2);
    }

    function scoreCandidate(base, rateValue) {
      return clamp01(base) * (0.25 + 0.75 * clamp01(rateValue));
    }

    function isBlocked(kind, context, memory) {
      const mem = memory || emptyMemory();
      return (mem.blocked || []).some(function (b) {
        return b.kind === kind && b.context === context;
      });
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

    function applyOutcome(memory, candidate, result, ts) {
      const mem = sanitizeMemory(memory);
      const at = ts || nowIso();
      const ok = !!(result && result.ok);
      const kind = String(candidate.kind);
      const context = String(candidate.context == null ? "repo" : candidate.context);
      const detail = result && result.detail != null ? String(result.detail) : "";
      const score = Number.isFinite(Number(candidate.score)) ? Number(candidate.score) : 0;

      mem.history.push({ ts: at, kind: kind, context: context, score: score, ok: ok, detail: detail });
      if (mem.history.length > HISTORY_MAX) mem.history = mem.history.slice(-HISTORY_MAX);

      const prev = mem.stats[kind] || { wins: 0, losses: 0, tries: 0, last: "" };
      const stat = {
        wins: count(prev.wins) + (ok ? 1 : 0),
        losses: count(prev.losses) + (ok ? 0 : 1),
        tries: count(prev.tries) + 1,
        last: at,
      };
      mem.stats[kind] = stat;

      const atIndex = mem.blocked.findIndex(function (b) {
        return b.kind === kind && b.context === context;
      });
      if (ok) {
        if (atIndex >= 0) mem.blocked.splice(atIndex, 1);
      } else {
        const streak = failureStreak(mem.history, kind, context);
        if (atIndex >= 0) {
          mem.blocked[atIndex].failures = Math.max(mem.blocked[atIndex].failures + 1, streak);
        } else if (streak >= BLOCK_AFTER) {
          mem.blocked.push({ kind: kind, context: context, failures: streak, since: at });
        }
      }
      return mem;
    }

    function summarize(memory, withLast) {
      const mem = sanitizeMemory(memory);
      let wins = 0;
      let tries = 0;
      const perKind = {};
      Object.keys(mem.stats).sort().forEach(function (kind) {
        const s = mem.stats[kind];
        wins += s.wins;
        tries += s.tries;
        perKind[kind] = {
          wins: s.wins,
          losses: s.losses,
          tries: s.tries,
          rate: rate(kind, mem),
          last: s.last || "",
        };
      });
      const out = {
        hit_rate: tries > 0 ? wins / tries : 0,
        wins: wins,
        tries: tries,
        per_kind: perKind,
        blocked: mem.blocked.slice(),
      };
      if (withLast) out.last = mem.history.length ? mem.history[mem.history.length - 1] : null;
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
            score: scoreCandidate(base, rate(kind, mem)),
            expected: String(c.expected || ""),
          });
        }
      }
      out.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        if (b.base !== a.base) return b.base - a.base;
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

      function learn(candidate, result) {
        const mem = applyOutcome(currentMemory(), candidate, result, now());
        writeMemory(mem);
        return summarize(mem, false);
      }

      function status() {
        return summarize(currentMemory(), true);
      }

      function hit_rate() {
        return status().hit_rate;
      }

      function run_cycle(options) {
        const opts = options || {};
        const obs = observe(opts);
        const before = currentMemory();
        const candidates = decide(obs, before);
        const allowed = candidates.filter(function (c) {
          return !isBlocked(c.kind, c.context, before);
        });
        const chosen = allowed.length ? allowed[0] : null;
        const dry = opts.dryRun === true || opts["dry-run"] === true;
        if (dry) {
          return {
            observation: obs,
            candidates: candidates,
            chosen: chosen,
            result: null,
            dry_run: true,
            memory: summarize(before, false),
            report_line: reportLine(chosen ? chosen.title : "", before),
          };
        }
        let result = null;
        if (chosen) {
          result = act(chosen, Object.assign({}, opts, { observation: obs }));
          learn(chosen, result);
        }
        const after = currentMemory();
        return {
          observation: obs,
          candidates: candidates,
          chosen: chosen,
          result: result,
          memory: summarize(after, false),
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
      };
    }

    return {
      MEMORY_VERSION: MEMORY_VERSION,
      HISTORY_MAX: HISTORY_MAX,
      BLOCK_AFTER: BLOCK_AFTER,
      emptyMemory: emptyMemory,
      sanitizeMemory: sanitizeMemory,
      validateMemory: validateMemory,
      rate: rate,
      score: scoreCandidate,
      isBlocked: isBlocked,
      failureStreak: failureStreak,
      applyOutcome: applyOutcome,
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
        const checks = [
          { name: "storage", ok: storageOk, detail: storageOk ? "localStorage works" : "localStorage is blocked" },
          { name: "memory_valid", ok: valid, detail: memoryDetail },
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
