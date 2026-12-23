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

      // si su trayectoria pasa por nuestra cabeza, es choque frontal, no bait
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
