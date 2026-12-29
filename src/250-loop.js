  /* ---------------- loop ---------------- */

  // One life ends when the page leaves the race or the snake stops moving for
  // 2.5 s. The peak length and the duration go to the run counters once only.
  function finishRun(t, cause) {
    if (!S.runOpen) return false;
    S.runOpen = false;
    S.runs += 1;
    S.lastRun = S.peak;
    if (S.peak > S.bestRun) S.bestRun = S.peak;
    S.lastRunMs = Math.max(0, t - S.runStartAt);

    let why = cause || "enemy";
    if (CAUSES.indexOf(why) < 0) why = "enemy";
    const len = Math.round(S.lastRun);
    const ms = Math.round(S.lastRunMs);
    const newBest = len > 0 && len > S.life.best;
    if (newBest && S.pacePts.length >= 2) {
      const pts = S.pacePts.slice(0, PACE_MAX_PTS);
      const tail = pts[pts.length - 1];
      if (tail && ms >= tail[0]) {
        if (ms === tail[0]) tail[1] = len;
        else pts.push([ms, len]);
      }
      if (pts.length > PACE_MAX_PTS) pts.length = PACE_MAX_PTS;
      S.pace = { len: len, ms: ms, pts: pts };
      writePace(S.pace);
    }
    S.runsLog.unshift({ len: len, peak: len, ms: ms, cause: why, at: Date.now(), kills: Math.max(0, Math.round(Number(S.kills) || 0)) });
    if (S.runsLog.length > 10) S.runsLog.length = 10;
    writeRuns();
    recordDaily(len, ms, why, Date.now());
    const tilt = tiltStep(S.tiltStreak, len, why, CFG.tiltGuard, CFG.tiltMax, CFG.tiltMinLen);
    S.tiltStreak = tilt.streak;
    if (tilt.halted) haltForTilt();

    S.life.runs += 1;
    S.life.ms += ms;
    if (len > S.life.best) S.life.best = len;
    S.life.causes = S.life.causes && typeof S.life.causes === "object" ? S.life.causes : {};
    S.life.causes[why] = Math.max(0, Number(S.life.causes[why]) || 0) + 1;
    writeLife();
    if (isFinite(S.x) && isFinite(S.y)) S.deathSpot = { x: S.x, y: S.y };
    showRecap({ len: len, peak: Math.round(S.peak), kills: S.kills, ms: ms, cause: why, best: newBest });
    playCue("death");
    const shotDeath = CFG.autoShot && why !== "menu" && len > 0;
    const shotBest = CFG.autoShotBest && newBest && why !== "menu" && len > 0;
    if (shotDeath || shotBest) {
      if (!takeScreenshot()) flashSaved("no screenshot");
    }
    return true;
  }

  function pointCursor(ang) {
    const r = canvasRect();
    if (!r || !steerCv) return false;
    const R = Math.min(r.width, r.height) * 0.4;
    steerCv.dispatchEvent(
      new MouseEvent("mousemove", {
        clientX: r.left + r.width / 2 + Math.cos(ang) * R,
        clientY: r.top + r.height / 2 + Math.sin(ang) * R,
        bubbles: true,
        cancelable: true,
        view: window,
      })
    );
    return true;
  }

  // Safe steering assist: while armed and the autopilot is OFF it only moves
  // the pointer toward the escape heading when a body is close. It never
  // presses the mouse, never boosts and never starts a race; a real move of
  // the player's mouse over the game disarms it.
  function assistTick(t) {
    if (t < S.nextAssist) return;
    S.nextAssist = t + 100;
    const w = api();
    if (!w) return;
    if (typeof window.xm === "number" && typeof window.ym === "number") {
      S.cursor = wrap(Math.atan2(window.ym, window.xm));
    }
    perceive(w);
    plan();
    if (S.threat < 0.3) return;
    pointCursor(wrap(S.escDir !== null ? S.escDir : S.want));
  }

  function safeTick() {
    try {
      tick();
    } catch (err) {
      noteError("tick", err);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    safeTick();
  }

  function autoLowTick() {
    if (CFG.autoLowGraphics !== true || CFG.lowGraphics === true) return false;
    if (!(S.fps > 0) || S.fps >= CFG.lagMinFps) return false;
    if (S.lowFpsMs < CFG.lagHoldMs) return false;
    CFG.lowGraphics = true;
    applyLowGraphics(true, true);
    saveCfg();
    syncPanel();
    if (typeof log === "function") log("auto low graphics: " + S.fps + " fps for " + (S.lowFpsMs / 1000).toFixed(1) + " s");
    return true;
  }

  function tick() {
    S.frames++;
    const t = now();
    applyZoom();
    applyBackground();
    if (window.playing === true || S.alive) {
      S.skinRolled = false;
      S.cosmeticRolled = false;
    } else {
      if (CFG.skinRandom && !S.skinRolled) {
        S.skinRolled = true;
        skinRandom();
      }
      if (CFG.cosmeticRandom && !S.cosmeticRolled) {
        S.cosmeticRolled = true;
        cosmeticRandom();
      }
    }
    hookSocket(t);
    const resting = onBreak();
    const reconnecting = resting ? false : reconnectTick(t);
    if (t - S.fpsAt >= 1000) {
      const gf = gameFps(window, t);
      S.fps = gf != null ? gf : S.frames;
      S.fpsSrc = gf != null ? "game" : "script";
      S.frames = 0;
      if (S.fps > 0) {
        S.fpsLog.push(S.fps);
        if (S.fpsLog.length > 60) S.fpsLog.shift();
      }
      S.fpsAt = t;
      S.lagging = CFG.lagGuard && S.fps > 0 && S.fps < CFG.lagMinFps;
      // Sustained low frame rate: after lagHoldMs below lagMinFps the think,
      // perceive and steer intervals grow by lagBackoffFactor until fps recovers.
      if (S.fps > 0 && S.fps < CFG.lagMinFps) {
        if (!S.lowFpsSince) S.lowFpsSince = t;
        S.lowFpsMs = Math.max(0, t - S.lowFpsSince);
        if (CFG.lagGuard) {
          if (S.lowFpsMs >= CFG.lagHoldMs && !S.lagBackoff) {
            S.lagBackoff = true;
            if (typeof log === "function") log("lag guard: " + S.fps + " fps for " + (S.lowFpsMs / 1000).toFixed(1) + " s, input rate backed off x" + CFG.lagBackoffFactor);
          }
        }
        autoLowTick();
      } else {
        if (S.lagBackoff && typeof log === "function") log("lag guard: fps back to " + S.fps + ", input rate normal");
        S.lowFpsSince = 0;
        S.lowFpsMs = 0;
        S.lagBackoff = false;
      }
    }

    const dt = Math.min(0.05, (t - S.frameT) / 1000);
    S.frameT = t;

    // Auto join owns the menu while it has a join scheduled (it waits for a
    // live race first); auto restart takes over when auto join does not.
    // While a socket reconnect is pending or the human model is on a break,
    // neither one runs.
    championTick(t);
    const joinedNow = (reconnecting || resting) ? false : autoJoinTick(t);
    if (!reconnecting && !resting && !joinedNow && !S.joinAt) autoRestartTick(t);

    if (!CFG.enabled || (document.hidden && !bgReady())) {
      if (S.boosting) setBoost(false);
      if (CFG.assist && !document.hidden) assistTick(t);
      S.state = "OFF";
      S.kind = "off";
      return;
    }

    if (S.halted || !humanTick(t, dt)) {
      if (S.boosting) setBoost(false);
      return;
    }

    S.playedMs += dt * 1000;
    if (t - S.flushAt > 15000) {
      S.flushAt = t;
      flushBudget();
    }

    if (t - S.zoneAt > 1000) {
      S.zoneAt = t;
      visitZone(t);
    }
    if (t - S.trailAt > 400) {
      S.trailAt = t;
      S.trail.push({ x: S.x, y: S.y, t: t });
      if (S.trail.length > 130) S.trail.shift();
    }

    const w = api();
    if (!w) {
      if (S.boosting) setBoost(false);
      if (S.alive && S.x) {
        S.deadZones.push({ x: S.x, y: S.y, until: Date.now() + 300000 });
        if (S.deadZones.length > 8) S.deadZones.shift();
      }
      finishRun(t, window.playing === false ? "menu" : S.wallDist < wallR() * 0.08 ? "wall" : "enemy");
      S.heads = [];
      S.headsAt = 0;
      S.nearPrev = null;
      S.nearD = null;
      S.nearRate = 0;
      S.wallDist = Infinity;
      S.edge = false;
      S.shield = false;
      S.shieldUntil = 0;
      S.alive = false;
      S.state = "NO GAME";
      S.kind = "off";
      return;
    }

    if (!S.alive) {
      S.alive = true;
      S.wasLive = true;
      S.everLive = true;
      S.runOpen = true;
      S.runStartAt = t;
      S.peak = 0;
      S.kills = 0;
      S.killSeen = 0;
      S.preyFood = 0;
      S.hist = [];
      S.boostLog = [];
      S.pacePts = [];
      S.netUntil = 0;
      S.netLag = false;
      S.netOut = false;
      S.wsAt = t;
      S.shieldUntil = t + SHIELD_MS;
      S.speed = 0.32;
      S.speedBase = 0.32;
      if (S.boosting) setBoost(false);
      S.cursor = typeof w.self.wang === "number" ? w.self.wang : S.cursor;
      S.heading = typeof w.self.ang === "number" ? w.self.ang : S.cursor;
      S.target = S.cursor;
      S.want = S.cursor;
      S.cmdWant = S.cursor;
      S.pendingWant = null;
      S.latencyUntil = t;
      S.aimBias = 0;
      S.escDir = null;
      S.lastMove = t;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
      S.spX = w.self.xx;
      S.spY = w.self.yy;
      S.spAt = t;
      S.trackX = w.self.xx;
      S.trackY = w.self.yy;
      S.trackAt = 0;
      S.stuck = false;
      S.stuckUntil = 0;
      S.startedAt = Date.now();
      S.peakLen = 0;
      S.wakeAt = t + rand(CFG.human.respawnMin, CFG.human.respawnMax);
    }

    if (CFG.netGuard && S.wsRef && S.wsAt > 0) {
      const ng = netGuardStep(t, S.wsAt, S.netUntil, NET_LIMIT_MS, NET_HOLD_MS);
      S.netUntil = ng.until;
      S.netLag = ng.active;
      if (ng.outage && !S.netOut) {
        S.netOut = true;
        if (typeof log === "function") log("net guard: game data quiet for " + Math.round(t - S.wsAt) + " ms, keeping distance for " + Math.round(NET_HOLD_MS / 1000) + " s");
      } else if (!ng.active) {
        S.netOut = false;
      }
    } else {
      S.netLag = false;
    }

    // no blind window: the snake is already moving on spawn, so perception and
    // planning keep running. plan() zeroes hunt/roam until wakeAt.

    if (hyp(w.self.xx, w.self.yy, S.lastX, S.lastY) > 1.5) {
      S.lastMove = t;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
    }

    stuckTick(t, w.self.xx, w.self.yy);

    if (t - S.lastMove > 2500) {
      if (S.boosting) setBoost(false);
      finishRun(t, S.wallDist < wallR() * 0.08 ? "wall" : "enemy");
      S.alive = false;
      S.heads = [];
      S.headsAt = 0;
      S.nearPrev = null;
      S.nearD = null;
      S.nearRate = 0;
      S.lastX = w.self.xx;
      S.lastY = w.self.yy;
      S.lastMove = t;
      S.state = "DEAD";
      S.kind = "bad";
      return;
    }

    if (t < S.suppressUntil) {
      if (S.boosting) setBoost(false);
      S.state = "MANUAL";
      S.kind = "warn";
      return;
    }

    if (t >= S.nextPerceive) {
      perceive(w);
      // tighten the sample loop only when danger is near: stale bodies are what
      // kills, but scanning every snake's trail at 30Hz all the time is wasted
      const phz = S.threat > 0.45 ? Math.max(CFG.perceiveHz, 30) : CFG.perceiveHz;
      S.nextPerceive = t + inputInterval(phz, S.lagBackoff, CFG.lagBackoffFactor);
    }
    if (S.runOpen && S.size > 0) {
      const el = Math.max(0, Math.round(t - S.runStartAt));
      const lastPt = S.pacePts.length ? S.pacePts[S.pacePts.length - 1] : null;
      if (!lastPt || el - lastPt[0] >= PACE_STEP_MS) {
        if (S.pacePts.length < PACE_MAX_PTS) S.pacePts.push([el, Math.round(S.size)]);
      }
    }

    if (t >= S.nextThink) {
      plan();
      S.nextThink = t + inputInterval(CFG.thinkHz, S.lagBackoff, CFG.lagBackoffFactor);
      if (Math.random() < CFG.idleChance) {
        S.suppressUntil = t + rand(CFG.idleMs[0], CFG.idleMs[1]);
      }
    }

    driveCursor(dt);
    updateBoost(t);

    if (CFG.antiStuck && S.stuck && t < S.stuckUntil) {
      S.state = "UNSTICK";
      S.kind = "warn";
    } else if (S.esc) {
      S.state = "ESCAPE";
      S.kind = "warn";
    } else if (t < S.wakeAt) {
      S.state = "SPAWN";
      S.kind = "warn";
    } else if (S.roam && hyp(S.roam.x, S.roam.y, S.x, S.y) > 800) {
      S.state = "ROAM";
      S.kind = "on";
    } else if (CFG.hunt) {
      S.state = "HUNT";
      S.kind = "on";
    } else {
      S.state = "FEED";
      S.kind = "on";
    }

    if (t - S.logAt > 250) {
      S.logAt = t;
      S.log.push({
        t: Math.round(t),
        x: Math.round(S.x),
        y: Math.round(S.y),
        z: Math.round(S.size),
        th: +S.threat.toFixed(2),
        es: S.esc ? 1 : 0,
        st: S.state,
        u: Math.round(S.uBest),
      });
      if (S.log.length > 480) S.log.shift();
    }

    if (t >= S.nextSteer) {
      steer(S.cursor + wobble());
      S.nextSteer = t + inputInterval(CFG.steerHz, S.lagBackoff, CFG.lagBackoffFactor);
    }
  }

  function wobble() {
    const t = now() / 1000;
    return (
      Math.sin(t * 0.7 + S.noiseA) * CFG.jitter +
      Math.sin(t * 2.3 + S.noiseB) * CFG.jitter * 0.5
    );
  }
