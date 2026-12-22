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

    const lim = CFG.wallRadius * CFG.wallSoft * 0.92;
    let best = null;

    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU);
      const d = rand(1100, 4200);
      const x = clamp(S.x + Math.cos(a) * d, -lim, lim);
      const y = clamp(S.y + Math.sin(a) * d, -lim, lim);
      if (Math.hypot(x, y) > lim) continue;

      const z = S.zones.get(zoneKey(x, y));
      const fresh = z ? clamp((t - z.at) / 60000, 0, 1) : 1;
      const known = z ? clamp(z.food / 3, 0, 1) : 0;
      const back = Math.cos(angDiff(Math.atan2(y - S.y, x - S.x), S.cursor));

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
    const lim = CFG.wallRadius * CFG.wallSoft * 0.95;
    let x = S.x;
    let y = S.y;
    let hop = null;

    for (let step = 0; step < 5; step++) {
      let best = null;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        const nx = x + Math.cos(a) * 1000;
        const ny = y + Math.sin(a) * 1000;
        if (Math.hypot(nx, ny) > lim) continue;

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
