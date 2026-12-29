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
