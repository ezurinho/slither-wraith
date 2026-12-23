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
