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
