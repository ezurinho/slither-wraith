  /* ---------------- planning ---------------- */

  function simSteps(speed) {
    if (CFG.steps >= 4) return Math.round(CFG.steps);
    const reach = Math.max(80, speed * CFG.horizonMs);
    const n = Math.ceil(reach / Math.max(8, CFG.samplePx));
    return clamp(n, 6, 24);
  }

  // Turn cap for one simulation step. The game turn rate is rad/s and stepMs
  // is ms, so the snake gets stepMs / 1000 seconds to turn. Pages without the
  // game values fall back to the human turn rate.
  function simTurnCap(stepMs) {
    const rate = gameTurnRate(window) || CFG.human.turnRate;
    return Math.min(CFG.turnStep, rate * (stepMs / 1000));
  }

  function simulate(targetDir, speed) {
    let x = S.x;
    let y = S.y;
    let h = S.heading != null ? S.heading : S.cursor;
    let reward = 0;
    let danger = 0;
    let wall = 0;
    let cut = 0;

    const lag = clamp(now() - S.percAt, 0, 140);
    const pad = ownPad() + S.speed * lag;
    const cx = S.arenaCx || 0;
    const cy = S.arenaCy || 0;
    const lim = wallR() * CFG.wallSoft;
    const steps = simSteps(speed);
    const stepMs = CFG.horizonMs / steps;
    const maxTurn = simTurnCap(stepMs);
    const headReach = Math.max(CFG.headReach, speed * CFG.horizonMs * 0.95);

    for (let i = 1; i <= steps; i++) {
      const d = angDiff(targetDir, h);
      h = wrap(h + clamp(d, -maxTurn, maxTurn));
      x += Math.cos(h) * speed * stepMs;
      y += Math.sin(h) * speed * stepMs;

      const tMs = i * stepMs;
      // the far end of the horizon still has to count; tapering it to zero hid real walls
      const near = 1 - 0.55 * ((i - 1) / steps);

      reward += foodAt(x, y, 70) * (1 - i / (steps + 2));

      const db = dangerAt(x, y, pad, tMs, lag) * near;
      if (db > danger) danger = db;

      const dh = headDangerAt(x, y, tMs, headReach) * near;
      if (dh > danger) danger = dh;

      const rr = Math.hypot(x - cx, y - cy);
      if (rr > lim) {
        const w = (rr - lim) / (wallR() - lim);
        if (w > wall) wall = w;
      }

      if (S.preyPath.length) {
        // our simulated path IS our future body. A kill is their head reaching
        // a point we already occupy, later in the horizon. j === i is head-on
        // head, which kills both: never rewarded.
        for (let j = i + 1; j <= steps; j++) {
          const pp = S.preyPath[j - 1];
          if (!pp) continue;
          if (hyp(pp.x, pp.y, x, y) < pp.r + S.rad) {
            const cw = (1 - (j - 1) / steps) * (1 - (j - i - 1) / steps);
            if (cw > cut) cut = cw;
          }
        }
      }
    }

    return { reward: reward, danger: danger, wall: wall, cut: cut };
  }

  function plan() {
    const base = S.heading != null ? S.heading : S.cursor;
    const speed = S.speed;
    const steps = simSteps(speed);

    const t = now();
    const spd = S.boosting ? clamp(S.speedBase * 1.8, 0.05, 0.95) : speed;
    const ad = adaptive();
    // while "waking" the snake is already moving: keep avoiding, stop hunting
    const aggro = t < S.wakeAt ? 0 : 1;

    S.hotspots = S.hotspots.filter((h) => h.until > t);
    if (!S.roam || t - S.roam.at > 14000 || hyp(S.roam.x, S.roam.y, S.x, S.y) < 420) {
      S.roam = pickRoam(t);
    }
    if (S.roam && t - (S.roam.wayAt || 0) > 2000) {
      S.roam.wayAt = t;
      S.roam.way = routeTo(S.roam.x, S.roam.y, t);
    }

    S.bait = baitCheck();
    S.cluster = CFG.clusterFeed && !S.netLag ? clusterDir() : null;
    S.huntTip = S.netLag ? null : huntAssistDir();
    const shield = shieldDir(t);
    S.shield = !!shield;

    let cand = S.netLag ? null : pickPrey();
    if (S.prey && t - S.preyAt < 6000) {
      const keep = S.heads.find((h) => h.s === S.prey.s);
      if (keep && (!cand || keep.d < cand.d * 1.35)) cand = keep;
    }
    S.prey = cand;
    if (cand) S.preyAt = t;

    if (S.prey) {
      S.ghost = {
        x: S.prey.x,
        y: S.prey.y,
        vx: S.prey.vx,
        vy: S.prey.vy,
        rad: S.prey.rad,
        until: t + 1600,
      };
    } else if (S.ghost && (t > S.ghost.until || hyp(S.ghost.x, S.ghost.y, S.x, S.y) > 2600)) {
      S.ghost = null;
    }

    const pp = S.netLag ? null : S.prey || S.ghost;
    S.preyPath = [];
    if (pp) {
      const pStep = CFG.horizonMs / steps;
      for (let i = 1; i <= steps; i++) {
        S.preyPath.push({
          x: pp.x + pp.vx * pStep * i,
          y: pp.y + pp.vy * pStep * i,
          r: pp.rad,
        });
      }
    }

    const offs = [-1.57, -1.05, -0.7, -0.44, -0.2, 0, 0.2, 0.44, 0.7, 1.05, 1.57];
    const cands = offs.map((o) => wrap(base + o));

    const foods = topFoods(4);
    for (let i = 0; i < foods.length; i++) {
      cands.push(Math.atan2(foods[i].y - S.y, foods[i].x - S.x));
    }
    if (S.cluster) {
      cands.push(S.cluster.dir);
      cands.push(wrap(S.cluster.dir + 0.4));
      cands.push(wrap(S.cluster.dir - 0.4));
    }
    if (shield) {
      cands.push(shield.dir);
      cands.push(wrap(shield.dir + 0.35));
      cands.push(wrap(shield.dir - 0.35));
    }
    if (S.huntTip) {
      cands.push(S.huntTip.dir);
      cands.push(wrap(S.huntTip.dir + 0.35));
      cands.push(wrap(S.huntTip.dir - 0.35));
    }

    const esc = escapeDir();
    if (esc !== null) cands.push(esc);

    // a committed exit stays in the candidate set so the planner can keep
    // scoring it instead of rediscovering it every frame
    if (S.escDir !== null && t - S.escAt < CFG.escHoldMs) cands.push(S.escDir);

    S.hunt = S.netLag ? [] : huntTargets();
    for (let i = 0; i < S.hunt.length; i++) {
      cands.push(Math.atan2(S.hunt[i].y - S.y, S.hunt[i].x - S.x));
    }

    if (CFG.encircle && S.prey) {
      const od = orbitDirs(S.prey);
      for (let i = 0; i < od.length; i++) cands.push(od[i]);
    }

    const rr = Math.hypot(S.x - (S.arenaCx || 0), S.y - (S.arenaCy || 0));
    if (rr > wallR() * CFG.wallSoft * 0.8) {
      const inward = Math.atan2((S.arenaCy || 0) - S.y, (S.arenaCx || 0) - S.x);
      cands.push(wrap(inward + 0.55));
      cands.push(wrap(inward - 0.55));
    }

    // Commitment: with symmetric hazards the candidate scores tie to a few
    // decimals and the argmax flips ~PI between frames, which steers straight
    // through the wall. Once panicked, lock a side and re-anchor it slowly.
    const escActive = S.escDir !== null && t - S.escAt < CFG.escHoldMs;

    let best = null;
    let rejected = 0;
    let fallback = null; // least-dangerous candidate when everything is rejected
    for (let i = 0; i < cands.length; i++) {
      const dir = cands[i];
      const r = simulate(dir, spd);
      // A path that ends in near-certain contact cannot be bought with food:
      // body contact is a hard constraint, not a soft trade-off.
      if (r.danger > CFG.dangerReject) {
        rejected++;
        if (!fallback || r.danger < fallback.danger) {
          fallback = { dir, u: -Infinity, danger: r.danger, reward: r.reward, wall: r.wall };
        }
        continue;
      }
      const u =
        r.reward * CFG.rewardW -
        r.danger * CFG.dangerW * CFG.caution -
        r.wall * CFG.wallW -
        Math.abs(angDiff(dir, base)) * CFG.turnW +
        huntScore(dir) * ad.hunt * aggro +
        roamScore(dir) * aggro +
        hotspotScore(dir) * ad.hot * aggro * (S.netLag ? 0 : 1) -
        loopPenalty(dir, spd) +
        killScore(dir) * ad.hunt * aggro +
        r.cut * CFG.cutW * ad.hunt * aggro +
        clusterScore(dir) * CFG.clusterW * aggro +
        huntAssistScore(dir) * aggro +
        (shield ? Math.cos(angDiff(dir, shield.dir)) * SHIELD_W : 0) +
        S.bait * CFG.baitW * (1 - clamp(Math.abs(angDiff(dir, base)) / 0.8, 0, 1)) +
        (escActive ? Math.cos(angDiff(dir, S.escDir)) * CFG.escW : 0);

      if (!best || u > best.u) {
        best = { dir: dir, u: u, danger: r.danger, reward: r.reward, wall: r.wall };
      }
    }

    if (!best) {
      // Every candidate walks into contact: take the least-dangerous one and
      // drop the escape lock so the next frame can re-evaluate.
      best = fallback || { dir: base, u: -Infinity, danger: 0, reward: 0, wall: 0 };
      S.want = edgeSteer(t, best.dir);
      S.threat = best.danger;
      S.escDir = null;
      S.escAt = 0;
      recordTrace({
        reason: "fallback",
        deg: 0,
        scored: cands.length - rejected,
        rejected: rejected,
        margin: null,
        danger: best.danger,
        reward: best.reward,
        wall: best.wall,
        switch: false,
        locked: false,
      });
      return;
    }

    const here = simulate(base, spd);
    const hereU =
      here.reward * CFG.rewardW -
      here.danger * CFG.dangerW * CFG.caution -
      here.wall * CFG.wallW;

    if (here.danger > 0.5 && here.danger < best.danger && here.danger < 0.85) {
      best = { dir: base, u: hereU, danger: here.danger, reward: here.reward, wall: here.wall };
    }

    // Panic commitment: pick a side once, hold it until the hazard clears.
    const peak = Math.max(here.danger, best.danger);
    let locked = false;
    if (peak > CFG.panicDanger) {
      if (S.escDir === null) {
        // Commit to a side that points away from the nearest body, not to the
        // grazing best direction that got us into the panic.
        S.escDir = escapeDir() !== null ? escapeDir() : wrap(best.dir);
      } else {
        // re-anchor toward the current best at a bounded rate; the cosine
        // bonus above already keeps that best near the lock
        S.escDir = wrap(S.escDir + clamp(angDiff(best.dir, S.escDir), -0.5, 0.5) * 0.25);
      }
      S.escAt = t;
      locked = true;
      best = { dir: S.escDir, u: best.u, danger: best.danger, reward: best.reward, wall: best.wall };
    } else if (here.danger < 0.12 && best.danger < 0.25) {
      S.escDir = null;
    }

    S.uBest = best.u;

    const blind = t < S.mistakeUntil;
    const switchNow = !blind && (locked || here.danger > 0.45 || best.u > hereU + CFG.hysteresis);
    S.want = edgeSteer(t, switchNow ? best.dir : base);
    S.threat = Math.max(here.danger, best.danger);
    S.esc = !blind && !S.bait && (here.danger > 0.7 || best.danger > 0.7);
    S.gain = best.reward;

    let reason = "cruise";
    if (blind) reason = "hold";
    else if (locked || S.esc) reason = "escape";
    else if (!switchNow) reason = "hold";
    else if (S.bait) reason = "bait";
    else if (shield) reason = "shield";
    else if (S.prey) reason = "hunt";
    else if (S.cluster) reason = "cluster";
    else if (best.reward > 0.0001) reason = "food";
    else if (S.roam) reason = "roam";
    const chosenDir = switchNow ? best.dir : base;
    const margin = Number.isFinite(best.u) && Number.isFinite(hereU) ? best.u - hereU : null;
    recordTrace({
      reason: reason,
      deg: Math.round(angDiff(chosenDir, base) * 180 / Math.PI),
      scored: cands.length - rejected,
      rejected: rejected,
      margin: margin,
      danger: Math.max(here.danger, best.danger),
      reward: best.reward,
      wall: best.wall,
      switch: switchNow,
      locked: locked,
    });

    // Anti-stuck: when the head makes no net progress for stuckMs, hold one
    // escape heading until stuckUntil, stop boosting, and let the planner
    // breathe again after the hold. The user can turn it off in the panel.
    if (CFG.antiStuck && S.stuck && t < S.stuckUntil) {
      S.want = edgeSteer(t, S.stuckDir);
      S.escDir = S.stuckDir;
      S.escAt = t;
      S.esc = true;
      S.gain = 0;
      recordTrace({
        reason: "anti-stuck",
        deg: Math.round(angDiff(S.stuckDir, base) * 180 / Math.PI),
        scored: cands.length - rejected,
        rejected: rejected,
        margin: null,
        danger: S.threat,
        reward: 0,
        wall: best.wall,
        switch: true,
        locked: true,
      });
      return;
    }
  }

  // Anti-stuck detector: a live snake with a moving frame loop normally covers
  // >42 px in 1.2 s even at base speed. No net displacement means it is pinned
  // or circling against a body/wall; hold an escape heading briefly.
  function stuckTick(t, x, y) {
    if (!CFG.antiStuck || !S.alive) {
      S.trackAt = 0;
      return false;
    }
    if (t < S.wakeAt) {
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
      return false;
    }
    if (!S.trackAt || S.trackAt > t) {
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
      return false;
    }
    if (t < S.stuckUntil) return true;
    if (S.stuck) {
      S.stuck = false;
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
    }
    if (t - S.trackAt >= CFG.stuckMs) {
      if (hyp(x, y, S.trackX, S.trackY) < 42) {
        const esc = escapeDir();
        let dir = esc;
        if (dir === null) {
          const cx = S.arenaCx || 0;
          const cy = S.arenaCy || 0;
          const d = Math.hypot(x - cx, y - cy);
          dir = d > 40 ? wrap(Math.atan2(cy - y, cx - x)) : wrap((S.heading != null ? S.heading : S.cursor) + Math.PI * 0.5);
        }
        S.stuck = true;
        S.stuckUntil = t + CFG.stuckHoldMs;
        S.stuckDir = dir;
        S.stuckTries += 1;
        S.escDir = dir;
        S.escAt = t;
        S.trackAt = t;
        S.trackX = x;
        S.trackY = y;
        if (S.boosting) setBoost(false);
        return true;
      }
      S.trackAt = t;
      S.trackX = x;
      S.trackY = y;
    }
    return false;
  }
