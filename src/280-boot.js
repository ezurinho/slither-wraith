  /* ---------------- boot ---------------- */

  applyTheme();
  syncPanel();
  applyVisibility();
  applyPanelPos();
  applyName();
  if (document.hidden) startBg();
  checkUpdate(false);
  setInterval(function () { checkUpdate(false); }, 10 * 60 * 1000);
  (function () {
    const link = document.getElementById("sob-upd");
    if (link) link.addEventListener("click", function (ev) {
      ev.preventDefault();
      checkUpdate(true);
    });
    const get = document.getElementById("sob-upd-get");
    if (get) get.addEventListener("click", function (ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      const url = get.href;
      if (!url) return;
      const tag = (link && link.dataset && link.dataset.tag) || "";
      const box = document.getElementById("sob-upd-note");
      // A staged update is verified and waiting: a reload runs it now.
      if (link && link.dataset && link.dataset.ready === "1") {
        try {
          if (window.location && typeof window.location.reload === "function") { window.location.reload(); return; }
        } catch (_) {}
        try {
          if (typeof location !== "undefined" && typeof location.reload === "function") { location.reload(); return; }
        } catch (_) {}
        return;
      }
      saveVerifiedUpdate(url, tag, box).then(function (ok) {
        if (!ok && typeof window.open === "function") window.open(url, "_blank", "noopener");
      }).catch(function () {
        if (box) { box.textContent = "download failed - opening GitHub"; box.className = "sob-note on"; }
        if (typeof window.open === "function") window.open(url, "_blank", "noopener");
      });
    });
  })();
  if (CFG.human.stealth) {
    togglePanel(false);
    chip.textContent = "\u00b7";
  }
  window.addEventListener("beforeunload", function (e) {
    try { flushBudget(); } catch (_) {}
    if (CFG.closeWarn !== true || !CFG.enabled || S.halted) return;
    if (window.playing === false || !S.runOpen) return;
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    if (e) e.returnValue = "";
    return "";
  });
  window.addEventListener("pagehide", function () {
    try { flushBudget(); } catch (_) {}
  });

  setInterval(function () {
    try {
      paint();
    } catch (err) {
      noteError("paint", err);
    }
  }, 250);
  function runAgentCycle(options) {
    try {
      const agent = window.SlitherWraithAgent;
      if (!agent || typeof agent.run_cycle !== "function") return null;
      const report = agent.run_cycle(options || {});
      if (!report) return null;
      S.agentLine = report.report_line || "";
      S.agentSummary = report.memory || null;
      S.agentReport = report;
      try { paintAgent(); } catch (_) {}
      return report;
    } catch (err) {
      try { noteError("agent", err); } catch (_) {}
      return null;
    }
  }
  document[Symbol.for("f7a2")] = {
    CFG: CFG,
    S: S,
    save: saveCfg,
    dbg: { loopCapLabel: loopCapLabel, loopCapReached: loopCapReached, loopState: loopState, loopLine: loopLine, fpsState: fpsState, fpsLine: fpsLine, nextBackoff: nextBackoff, inputInterval: inputInterval, boostBudget: boostBudget, boostBudgetLine: boostBudgetLine, lastDays: lastDays, lastDaysLine: lastDaysLine, paintLast14: paintLast14, weekRecap: weekRecap, weekRecapLine: weekRecapLine, weekDelta: weekDelta, weekDeltaLine: weekDeltaLine, weekDeltaClass: weekDeltaClass, paintWeek: paintWeek, weekDeltaTime: weekDeltaTime, weekDeltaBest: weekDeltaBest, deltaSpan: deltaSpan, rateKMin: rateKMin, rateHalfHour: rateHalfHour, rateLine: rateLine, bestTimeLine: bestTimeLine, surviveStats: surviveStats, surviveLine: surviveLine, kpm: kpm, kpmLine: kpmLine, fmtKpm: fmtKpm, minimapView: minimapView, minimapPoint: minimapPoint, sessionSummary: sessionSummary, sessionSummaryLine: sessionSummaryLine, sessionClipText: sessionClipText, runDeltaText: runDeltaText, recordsOf: recordsOf, recordsLine: recordsLine, autoRestart: autoRestartTick, parseMetaVersion: parseMetaVersion, parseSumHash: parseSumHash, sha256Hex: sha256Hex, downloadBytes: downloadBytes, saveVerifiedUpdate: saveVerifiedUpdate, parseDigest: parseDigest, utf8Bytes: utf8Bytes, utf8Text: utf8Text, expectedHashes: expectedHashes, verifyBytes: verifyBytes, readStagedUpdate: readStagedUpdate, saveStagedUpdate: saveStagedUpdate, dropStagedUpdate: dropStagedUpdate, readFailedUpdate: readFailedUpdate, markFailedUpdate: markFailedUpdate, runStagedUpdate: runStagedUpdate, stageVerifiedUpdate: stageVerifiedUpdate, paintUpdate: paintUpdate, paintUpdateFromCache: paintUpdateFromCache, readUpdateCache: readUpdateCache, saveUpdateCache: saveUpdateCache, checkUpdate: checkUpdate, newerVersion: newerVersion, goalTarget: goalTarget, goalLabelText: goalLabelText, goalCurrent: goalCurrent, resetGoalState: resetGoalState, showGoalAlert: showGoalAlert, hideGoalAlert: hideGoalAlert, paintGoal: paintGoal, simulate: simulate, simTurnCap: simTurnCap, applyZoom: applyZoom, safeTick: safeTick, noteError: noteError, dangerAt: dangerAt, headDangerAt: headDangerAt, plan: plan, ownPad: ownPad, atEdge: atEdge, grid: bodyGrid, foodGrid: foodGrid, riskOf: riskOf, autoJoin: autoJoinTick, playButton: playButton, finishRun: finishRun, perceive: perceive, ownHitAt: ownHitAt, recordKill: recordKill, showRecap: showRecap, hideRecap: hideRecap, readPanelPos: readPanelPos, writePanelPos: writePanelPos, stuckTick: stuckTick, clusterDir: clusterDir, shieldDir: shieldDir, huntAssistDir: huntAssistDir, huntAssistScore: huntAssistScore, foodAt: foodAt, foodWeight: foodWeight, exportCfg: exportCfg, importCfg: importCfg, runsCsv: runsCsv, downloadText: downloadText, daysCsv: daysCsv, insightsOf: insightsOf, statsJson: statsJson, runTimeline: runTimeline, traceInfo: traceInfo, traceHeadline: traceHeadline, traceMix: traceMix, recordTrace: recordTrace, resetTrace: resetTrace, readGoalHist: readGoalHist, recordGoalDone: recordGoalDone, goalHistLine: goalHistLine, statsLine: statsLine, copySummary: copySummary, cueTones: cueTones, playCue: playCue, goalEta: goalEta, readDaily: readDaily, writeDaily: writeDaily, recordDaily: recordDaily, recentDays: recentDays, dayStamp: dayStamp, nearInfo: nearInfo, nearHeadDist: nearHeadDist, updateBoost: updateBoost, tiltShort: tiltShort, tiltStep: tiltStep, tiltLabel: tiltLabel, tiltLine: tiltLine, haltForTilt: haltForTilt, haltForChampion: haltForChampion, bgSupported: bgSupported, bgPump: bgPump, bgReady: bgReady, bgKick: bgKick, startBg: startBg, stopBg: stopBg, wakeSupported: wakeSupported, wakeWanted: wakeWanted, wakeHeld: wakeHeld, wakeState: wakeState, syncWake: syncWake, releaseWake: releaseWake, toggleBot: toggleBot, netOutage: netOutage, netGuardStep: netGuardStep, reconnectNeeded: reconnectNeeded, reconnectState: reconnectState, reconnectTick: reconnectTick, readBudget: readBudget, flushBudget: flushBudget, paceAt: paceAt, paceDelta: paceDelta, paceLine: paceLine, readPace: readPace, writePace: writePace, tick: tick, paint: paint, syncPanel: syncPanel, refreshServerList: refreshServerList, refreshSavedServers: refreshSavedServers, readSavedServers: readSavedServers, writeSavedServers: writeSavedServers, saveServer: saveServer, removeSavedServer: removeSavedServer, clearSavedServers: clearSavedServers, skinPrev: skinPrev, skinSet: skinSet, applyLowGraphics: applyLowGraphics, applyFilter: applyFilter, bestServer: bestServer, applyBestServer: applyBestServer, leaderboardRows: leaderboardRows, leaderboardLine: leaderboardLine, serverAddr: serverAddr, readName: readName, writeName: writeName, applyName: applyName, clearName: clearName, cosmeticMax: cosmeticMax, cosmeticUnlocked: cosmeticUnlocked, cosmeticCurrent: cosmeticCurrent, cosmeticApply: cosmeticApply, cosmeticNext: cosmeticNext, cosmeticPrev: cosmeticPrev, cosmeticClear: cosmeticClear, cosmeticLabel: cosmeticLabel, arenaInfo: arenaInfo, borderState: borderState, rankInfo: rankInfo, rankText: rankText, lengthOf: lengthOf, gamePing: gamePing, applyBackground: applyBackground, bgColorValue: bgColorValue, bgLabel: bgLabel, normBg: normBg, wallR: wallR, keyAction: keyAction, keyFor: keyFor, setKey: setKey, resetKeys: resetKeys, normKey: normKey, keyLabel: keyLabel, keysLineText: keysLineText, keyHelpHtml: keyHelpHtml, startRebind: startRebind, cancelRebind: cancelRebind, finishRebind: finishRebind, nearRate: () => S.nearRate, setNearRate: (v) => { S.nearRate = v; }, onKeyDown: onKeyDown, onWheel: onWheel, zoomStep: zoomStep, resetZoom: resetZoom, setZoom: setZoom, zoomValue: zoomValue, takeScreenshot: takeScreenshot, serverLabel: serverLabel, serverList: serverList, parseServer: parseServer, setServer: setServer, joinServer: joinServer, clearServer: clearServer, serverNowText: serverNowText, skinNext: skinNext, skinRandom: skinRandom, skinLabel: skinLabel, skinApply: skinApply, skinCurrent: skinCurrent, skinMax: skinMax, humanTick: humanTick, onBreak: onBreak, api: api, gameFps: gameFps, gameLag: gameLag, gameZoom: gameZoom, serverId: serverId, liveNick: liveNick, nameNowText: nameNowText, applyUiScale: applyUiScale, gameTurnRate: gameTurnRate, normAccent: normAccent, accentVars: accentVars, themeAccent: themeAccent, menuOpen: menuOpen, championInfo: championInfo, teamInfo: teamInfo, championTick: championTick, saveButton: saveButton, resetPanelPos: resetPanelPos, gameJoining: gameJoining, normChampionMsg: normChampionMsg, championInput: championInput, applyChampionMsg: applyChampionMsg, emptyChamp: emptyChamp, readChamp: readChamp, writeChamp: writeChamp, serverCopyText: serverCopyText, requestServerList: requestServerList, haltForGoal: haltForGoal, cosmeticRandom: cosmeticRandom, autoLowTick: autoLowTick, paintTabTitle: paintTabTitle, tabTitleText: tabTitleText, readNames: readNames, writeNames: writeNames, pushName: pushName, dailyBudgetMin: dailyBudgetMin, setDailyBudget: setDailyBudget, applySearch: applySearch, clearSearch: clearSearch, focusSearch: focusSearch, backupData: backupData, backupText: backupText, restoreData: restoreData, reloadAfterRestore: reloadAfterRestore, isBackup: isBackup, loadFileText: loadFileText, normTab: normTab, serverMatch: serverMatch, normFilter: normFilter, filterCss: filterCss, filterLabel: filterLabel, applyTheme: applyTheme, applyVisibility: applyVisibility, agentRun: runAgentCycle, agent: window.SlitherWraithAgent, paintAgent: paintAgent },
  };

  runAgentCycle();
  paint();
  requestAnimationFrame(frame);
  document[BOOT_OK] = VERSION;
  } catch (err) {
    try {
      const box = document.createElement("div");
      box.className = "sob sob-chip";
      box.style.display = "flex";
      box.style.maxWidth = "320px";
      box.style.whiteSpace = "normal";
      box.textContent = "slither wraith: " + (err && err.message ? err.message : String(err));
      (document.body || document.documentElement).appendChild(box);
    } catch (_) { /* nothing left to paint on */ }
    if (window.console && console.error) console.error("[slither-wraith] boot failed", err);
  }
})();
