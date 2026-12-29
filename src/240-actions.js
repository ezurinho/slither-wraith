  /* ---------------- actions ---------------- */

  function toggleBot() {
    const running = CFG.enabled && !S.halted;
    if (running) {
      CFG.enabled = false;
      setBoost(false);
    } else {
      // Start after a halt: only the daily budget halt clears today's budget.
      // A tilt guard halt clears the streak and a loop cap halt clears the
      // loop count; neither touches the play budget.
      if (S.halted) {
        if (S.state === "DONE") {
          const b = readBudget();
          b.cap = 0;
          b.ms = 0;
          try {
            localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
          } catch (e) {}
        }
        if (S.state === "LOOPS") S.loops = 0;
      }
      S.halted = false;
      S.tiltStreak = 0;
      S.joinAt = 0;
      S.restartAt = 0;
      S.backoffMs = 0;
      S.reconnectAt = 0;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
      S.reconnectGaveUp = false;
      S.champContinue = !!championInfo(window);
      CFG.enabled = true;
    }
    saveCfg();
    paint();
  }

  function panic() {
    CFG.enabled = false;
    S.reconnectAt = 0;
    setBoost(false);
    S.suppressUntil = now() + 5000;
    saveCfg();
    paint();
  }

  mainBtn.addEventListener("click", toggleBot);

  resetBtn.addEventListener("click", function () {
    const wasEnabled = CFG.enabled;
    if (S.rebind) cancelRebind();
    Object.assign(CFG, DEFAULTS, { human: Object.assign({}, HUMAN_DEFAULTS) });
    pickOpen = false;
    saveCfg();
    syncPanel();
    resetGoalState();
    S.srvFilter = "";
    if (serverFilter.value) serverFilter.value = "";
    refreshServerList(true);
    if (panelTab !== "play") setTab("play");
    if (CFG.enabled !== wasEnabled) {
      CFG.enabled = wasEnabled;
      saveCfg();
    }
    applyTheme();
    applyVisibility();
    paint();
    flashSaved();
  });

  resetPanel.addEventListener("click", function () {
    resetPanelPos();
    flashSaved("panel reset");
  });
