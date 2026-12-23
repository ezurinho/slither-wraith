  /* ---------------- keys ---------------- */

  function onKeyDown(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
    if (typingTarget(e)) return;
    const key = String(e.key || "");
    const low = key.toLowerCase();
    if (e.repeat && low !== "z" && low !== "x") return;

    if (key === "F7") {
      togglePanel();
      e.preventDefault();
    } else if (key === "F8") {
      toggleBot();
      e.preventDefault();
    } else if (key === "F9") {
      CFG.boost = !CFG.boost;
      saveCfg();
      syncPanel();
      paint();
      e.preventDefault();
    } else if (key === "F10") {
      panic();
      e.preventDefault();
    } else if (key === "F6") {
      try {
        const blob = new Blob([JSON.stringify(S.log)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "slither-" + Date.now() + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (err) {}
      e.preventDefault();
    } else if (low === "z") {
      zoomStep(ZOOM_STEP);
      e.preventDefault();
    } else if (low === "x") {
      zoomStep(-ZOOM_STEP);
      e.preventDefault();
    } else if (low === "c") {
      resetZoom();
      e.preventDefault();
    } else if (low === "p") {
      flashSaved(takeScreenshot() ? "screenshot" : "no screenshot");
      e.preventDefault();
    }
  }
  window.addEventListener("keydown", onKeyDown, true);

  function onWheel(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
    if (CFG.wheelZoom === false) return;
    if (typingTarget(e)) return;
    try {
      if (panel && e.target && typeof panel.contains === "function" && panel.contains(e.target)) return;
    } catch (err) {}
    const dy = Number(e.deltaY) || 0;
    if (!dy) return;
    if (typeof e.preventDefault === "function") e.preventDefault();
    zoomStep(dy < 0 ? ZOOM_STEP : -ZOOM_STEP);
  }
  window.addEventListener("wheel", onWheel, { passive: false });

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
