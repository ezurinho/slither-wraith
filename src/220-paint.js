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
