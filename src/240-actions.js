  /* ---------------- actions ---------------- */

  function toggleBot() {
    // A halt (daily budget or size cap) used to survive START: the bot looked
    // dead until the next day. START after a halt clears today's budget.
    if (S.halted) {
      const b = readBudget();
      b.cap = 0;
      b.ms = 0;
      try {
        localStorage.setItem(BUDGET_KEY, JSON.stringify(b));
      } catch (e) {}
    }
    S.halted = false;
    S.tiltStreak = 0;
    CFG.enabled = !CFG.enabled;
    if (!CFG.enabled) setBoost(false);
    saveCfg();
    paint();
  }

  function panic() {
    CFG.enabled = false;
    setBoost(false);
    S.suppressUntil = now() + 5000;
    saveCfg();
    paint();
  }

  mainBtn.addEventListener("click", toggleBot);

  resetBtn.addEventListener("click", function () {
    Object.assign(CFG, DEFAULTS, { human: Object.assign({}, HUMAN_DEFAULTS) });
    pickOpen = false;
    saveCfg();
    syncPanel();
    applyTheme();
    applyVisibility();
    paint();
    flashSaved();
  });
