  /* ---------------- keys ---------------- */

  window.addEventListener(
    "keydown",
    function (e) {
      if (e.ctrlKey || e.metaKey) return;

      if (e.key === "F7") {
        togglePanel();
        e.preventDefault();
      } else if (e.key === "F8") {
        toggleBot();
        e.preventDefault();
      } else if (e.key === "F9") {
        CFG.boost = !CFG.boost;
        saveCfg();
        syncPanel();
        paint();
        e.preventDefault();
      } else if (e.key === "F10") {
        panic();
        e.preventDefault();
      } else if (e.key === "F6") {
        try {
          const blob = new Blob([JSON.stringify(S.log)], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "slither-" + Date.now() + ".json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        } catch (err) {}
        e.preventDefault();
      }
    },
    true
  );

  document.addEventListener(
    "mousemove",
    function (e) {
      if (!e.isTrusted) return;
      if (CFG.enabled) S.suppressUntil = now() + CFG.takeOverMs;
      if (CFG.assist && steerCv && e.target === steerCv) {
        CFG.assist = false;
        saveCfg();
        syncPanel();
        flashSaved();
      }
    },
    true
  );

  document.addEventListener(
    "mousedown",
    function (e) {
      if (e.isTrusted && CFG.enabled) S.suppressUntil = now() + CFG.takeOverMs;
    },
    true
  );

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (S.boosting && !bgReady()) setBoost(false);
      startBg();
    } else {
      stopBg();
    }
    syncWake();
  });
