  /* ---------------- auto join ---------------- */

  // Auto next game: after a death the page returns to its start screen with a
  // Play Again button. While the bot is on and Auto join is on, one click is
  // made after a short random wait. The first game of a session still starts
  // by hand: the wait only runs after the page was seen live once.
  function playButton() {
    try {
      const pb = window.play_btn;
      if (pb && pb.elem) {
        if (pb.disabled) return null;
        return pb.elem;
      }
      const wrap = document.getElementById ? document.getElementById("playh") : null;
      if (wrap && wrap.querySelector) {
        const b = wrap.querySelector(".btnt") || wrap.querySelector("[id*=play]") || wrap.querySelector("button");
        if (b && !b.disabled) return b;
      }
      if (document.querySelector) {
        const b = document.querySelector("#playh .btnt, #playh button, #startbutton, #playagain, #play-again, .btnt.sadg1");
        if (b && !b.disabled) return b;
      }
    } catch (e) { /* the start screen changes without notice */ }
    return null;
  }

  // Auto restart: while the page sits on a menu and the option is on, press
  // Play Again after a random 0.8-2.2 s wait. Unlike auto join it does not
  // wait for a live race first. When it handles the menu, auto join stands
  // down so the button is never clicked twice.
  // Full auto limits: an optional loop cap per page load and a backoff that
  // doubles on every miss of the Play Again button up to joinBackoffMaxMs.
  function loopCapReached(loops, cap) {
    const n = Math.max(0, Math.round(Number(loops) || 0));
    const c = Math.max(0, Math.round(Number(cap) || 0));
    return c > 0 && n >= c;
  }
  function loopCapLabel(cap) {
    const c = Math.max(0, Math.round(Number(cap) || 0));
    if (c <= 0) return "no cap";
    return c === 1 ? "1 loop" : c + " loops";
  }
  // Tilt guard (6.42.0): stop the loop after a streak of short runs. A short
  // run is a wall or enemy death under the length floor; a run the player ended
  // by leaving to the menu is not a loss and resets the streak, and so does any
  // run that reaches the floor. Pure over its inputs so the unit test can pin
  // the counting without a page.
  function tiltShort(len, cause, minLen) {
    const floor = Math.max(1, Math.round(Number(minLen) || 1000));
    if (cause !== "wall" && cause !== "enemy") return false;
    return Math.max(0, Math.round(Number(len) || 0)) < floor;
  }
  function tiltStep(streak, len, cause, guard, max, minLen) {
    const cur = Math.max(0, Math.round(Number(streak) || 0));
    if (guard === false) return { streak: 0, halted: false };
    if (!tiltShort(len, cause, minLen)) return { streak: 0, halted: false };
    const cap = Math.max(0, Math.round(Number(max) || 0));
    const next = cur + 1;
    return { streak: next, halted: cap > 0 && next >= cap };
  }
  function tiltLabel(max) {
    const c = Math.max(0, Math.round(Number(max) || 0));
    return c === 1 ? "1 short run" : c + " short runs";
  }
  function tiltLine(streak, max) {
    const s = Math.max(0, Math.round(Number(streak) || 0));
    const c = Math.max(0, Math.round(Number(max) || 0));
    if (!(s > 0) || !(c > 0)) return "tilt \u2014";
    return "tilt " + s + "/" + c + " short runs";
  }
  function haltForTilt() {
    S.halted = true;
    S.state = "TILT";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("tilt guard: " + S.tiltStreak + " short runs in a row, autopilot stopped");
  }
  function loopCapHit() {
    return loopCapReached(S.loops, CFG.fullAutoMaxLoops);
  }
  function haltForLoops() {
    S.halted = true;
    S.state = "LOOPS";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("full auto: loop cap reached (" + S.loops + " loops)");
  }
  function haltForGoal() {
    S.halted = true;
    S.state = "GOAL";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("goal: session goal reached, autopilot stopped");
  }
  function haltForChampion() {
    S.halted = true;
    S.state = "CHAMP";
    S.kind = "off";
    S.joinAt = 0;
    S.restartAt = 0;
    S.backoffMs = 0;
    if (typeof log === "function") log("champion: stop at champion, autopilot stopped");
  }
  function holdBackoff(t) {
    S.backoffMs = nextBackoff(S.backoffMs, CFG.joinBackoffMs, CFG.joinBackoffMaxMs);
    S.joinMiss = (S.joinMiss || 0) + 1;
    if (typeof log === "function") log("full auto: no play button, retry in " + (S.backoffMs / 1000).toFixed(1) + " s");
    return t + S.backoffMs;
  }

  function autoRestartTick(t) {
    if (window.playing !== false) {
      S.restartAt = 0;
      return false;
    }
    if (window.connecting === true || window.want_play === true) {
      S.restartAt = 0;
      return false;
    }
    // Menu guard: never press Play while the player is in the skin picker,
    // server picker, cosmetic picker or the champion screen.
    if (menuOpen(window)) {
      S.restartAt = 0;
      return false;
    }
    // Stop now / main stop turns the whole loop off: a stopped autopilot must
    // never press Play Again on its own (6.42.0).
    if (!CFG.enabled) {
      S.restartAt = 0;
      return false;
    }
    if ((CFG.autoRestart === false && !CFG.fullAuto) || S.halted) {
      S.restartAt = 0;
      return false;
    }
    if (CFG.fullAuto && loopCapHit()) {
      haltForLoops();
      return false;
    }
    if (!S.restartAt) {
      S.restartAt = t + rand(800, 2200);
      if (typeof log === "function") log("auto restart: play again in " + ((S.restartAt - t) / 1000).toFixed(1) + " s");
      return true;
    }
    if (t < S.restartAt) return true;
    const b = playButton();
    if (!b) {
      S.restartAt = holdBackoff(t);
      return true;
    }
    if (CFG.autoBestServer === true && !S.forcedServer) {
      const best = applyBestServer();
      if (best && typeof log === "function") log("auto best server: " + best.label);
    }
    S.restartAt = 0;
    S.loops = (S.loops || 0) + 1;
    try { b.click(); } catch (e) {
      try { b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (e2) { /* no button */ }
    }
    S.backoffMs = 0;
    S.joinMiss = 0;
    if (typeof log === "function") log("auto restart: pressed play again");
    return true;
  }

  function autoJoinTick(t) {
    if (window.playing !== false) {
      if (window.playing === true || window.slither) {
        S.wasLive = true;
        S.everLive = true;
      }
      S.joinAt = 0;
      S.backoffMs = 0;
      return false;
    }
    if (window.connecting === true || window.want_play === true) {
      S.joinAt = 0;
      return false;
    }
    // Menu guard: never press Play while the player is in the skin picker,
    // server picker, cosmetic picker or the champion screen.
    if (menuOpen(window)) {
      S.joinAt = 0;
      return false;
    }
    // Stop now / main stop turns the whole loop off: no auto join while off.
    if (!CFG.enabled) {
      S.joinAt = 0;
      return false;
    }
    if (!CFG.autoJoin || S.halted) {
      S.joinAt = 0;
      return false;
    }
    // Full auto starts the first game from the menu too: auto join no longer
    // waits for a live race first.
    if (!S.wasLive && !CFG.fullAuto) {
      S.joinAt = 0;
      return false;
    }
    if (CFG.fullAuto && loopCapHit()) {
      haltForLoops();
      return false;
    }
    if (!S.joinAt) {
      S.joinAt = t + rand(CFG.joinMinMs, CFG.joinMaxMs);
      S.restartAt = 0;
      S.joinTries = 0;
      if (typeof log === "function") log("auto join: play again in " + ((S.joinAt - t) / 1000).toFixed(1) + " s");
      return false;
    }
    if (t < S.joinAt) return false;
    const b = playButton();
    if (!b) {
      S.joinAt = holdBackoff(t);
      return false;
    }
    S.joinTries += 1;
    S.loops = (S.loops || 0) + 1;
    S.joinAt = 0;
    S.backoffMs = 0;
    S.joinMiss = 0;
    S.wasLive = false;
    if (CFG.autoBestServer === true && !S.forcedServer) {
      const best = applyBestServer();
      if (best && typeof log === "function") log("auto best server: " + best.label);
    }
    try { b.click(); } catch (e) {
      try { b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (e2) { /* no button */ }
    }
    if (typeof log === "function") log("auto join: pressed play (try " + S.joinTries + ")");
    return true;
  }

  // The game's Save Message button on the champion screen. The game keeps the
  // button object in window.save_btn; the DOM query is only a fallback.
  function saveButton() {
    try {
      const sb = window.save_btn;
      if (sb && sb.elem && !sb.disabled) return sb.elem;
      if (document.querySelector) {
        const b = document.querySelector("#saveh .btnt, #saveh button");
        if (b && !b.disabled) return b;
      }
    } catch (e) { /* the victory screen changes without notice */ }
    return null;
  }

  // Champion screen: when you are the new champion the game shows a victory
  // screen with a Save Message button. The bot logs it once, can save a PNG,
  // and (when champion continue is on) presses Save Message after a short
  // wait so full auto keeps going. The menu guard holds auto join meanwhile.
  function championTick(t) {
    const info = championInfo(window);
    if (!info) {
      S.champSeen = false;
      S.champContinue = false;
      S.champAt = 0;
      S.champShot = false;
      return false;
    }
    if (!S.champSeen) {
      S.champSeen = true;
      S.champContinue = false;
      S.champAt = t + rand(1200, 2400);
      S.champShot = false;
      playCue("champion");
      if (CFG.enabled) applyChampionMsg(window);
      S.champ = S.champ && typeof S.champ === "object" ? S.champ : emptyChamp();
      S.champ.wins = Math.max(0, Math.round(Number(S.champ.wins) || 0)) + 1;
      if (info.score > (Number(S.champ.best) || 0)) S.champ.best = info.score;
      writeChamp();
      if (typeof log === "function") log("champion: you are the new champion" + (info.score > 0 ? " with " + info.score : ""));
      if (CFG.autoShotChampion === true && !S.champShot) {
        S.champShot = true;
        if (takeScreenshot()) flashSaved("screenshot");
        else flashSaved("no screenshot");
      }
    }
    if (CFG.stopChampion === true && S.champContinue !== true) {
      if (CFG.enabled && !S.halted) haltForChampion();
      return true;
    }
    if (CFG.autoChampion === false || !CFG.enabled || S.halted) return true;
    if (!S.champAt) return true;
    if (t < S.champAt) return true;
    const b = saveButton();
    if (!b) {
      S.champAt = t + 800;
      return true;
    }
    if (normChampionMsg(CFG.championMsg)) applyChampionMsg(window);
    S.champAt = t + 3000;
    try { b.click(); } catch (e) {
      try { b.onclick(); } catch (e2) { /* no button */ }
    }
    if (typeof log === "function") log("champion: pressed save message");
    return true;
  }
