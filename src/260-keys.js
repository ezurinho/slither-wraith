  /* ---------------- keys ---------------- */

  function keyName(e) {
    const raw = String(e && e.key != null ? e.key : "");
    if (!raw) return "";
    if (raw === " ") return "Space";
    if (raw.length === 1) return raw.toLowerCase();
    if (/^f([1-9]|1[0-2])$/i.test(raw)) return raw.toUpperCase();
    return raw;
  }

  function onKeyDown(e) {
    if (!e) return;
    const key = keyName(e);
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === "k") {
      if (focusSearch()) e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typingTarget(e)) return;
    if (S.rebind) {
      if (e.repeat) return;
      if (key === "Escape") {
        cancelRebind();
        e.preventDefault();
        return;
      }
      if (/^(Shift|Control|Alt|Meta|CapsLock)$/.test(key)) return;
      finishRebind(key);
      e.preventDefault();
      return;
    }
    if (key === "Escape" && pickOpen) {
      pickOpen = false;
      applyTheme();
      e.preventDefault();
      return;
    }
    if (key === "Escape" && panel.style.display !== "none") {
      togglePanel(false);
      e.preventDefault();
      return;
    }
    if (panel.style.display !== "none" && normMode(CFG.mode) === "advanced" && !keyAction(key) && /^[1-4]$/.test(key)) {
      clearSearch();
      setTab(TABS[Number(key) - 1].id);
      e.preventDefault();
      return;
    }
    if (key === "/" && !keyAction(key) && focusSearch()) {
      e.preventDefault();
      return;
    }
    const action = keyAction(key);
    if (!action) return;
    if (e.repeat && action !== "zoomIn" && action !== "zoomOut") return;

    if (action === "panel") {
      togglePanel();
      e.preventDefault();
    } else if (action === "bot") {
      toggleBot();
      e.preventDefault();
    } else if (action === "boost") {
      CFG.boost = !CFG.boost;
      saveCfg();
      syncPanel();
      paint();
      e.preventDefault();
    } else if (action === "stop") {
      panic();
      e.preventDefault();
    } else if (action === "log") {
      try {
        const blob = new Blob([JSON.stringify(S.log)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "slither-" + Date.now() + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (err) {}
      e.preventDefault();
    } else if (action === "zoomIn") {
      zoomStep(ZOOM_STEP);
      e.preventDefault();
    } else if (action === "zoomOut") {
      zoomStep(-ZOOM_STEP);
      e.preventDefault();
    } else if (action === "zoomReset") {
      resetZoom();
      e.preventDefault();
    } else if (action === "shot") {
      flashSaved(takeScreenshot() ? "screenshot" : "no screenshot");
      e.preventDefault();
    }
  }
  window.addEventListener("keydown", onKeyDown, true);

  const WHEEL_STEP = 60;
  function onWheel(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
    if (CFG.wheelZoom === false) return;
    if (typingTarget(e)) return;
    try {
      if (panel && e.target && typeof panel.contains === "function" && panel.contains(e.target)) return;
    } catch (err) {}
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1;
    const dy = (Number(e.deltaY) || 0) * unit;
    if (!dy) return;
    if (typeof e.preventDefault === "function") e.preventDefault();
    // A trackpad sends many small wheel events: collect them so one swipe is
    // one zoom step, while a mouse wheel (100 or 120 per notch) steps at once.
    if (S.wheelAcc && (S.wheelAcc > 0) !== (dy > 0)) S.wheelAcc = 0;
    S.wheelAcc = (Number(S.wheelAcc) || 0) + dy;
    if (Math.abs(S.wheelAcc) < WHEEL_STEP) return;
    const dir = S.wheelAcc < 0 ? 1 : -1;
    S.wheelAcc = 0;
    zoomStep(dir * ZOOM_STEP);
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
      flushBudget();
      if (S.boosting && !bgReady()) setBoost(false);
      startBg();
    } else {
      stopBg();
    }
    syncWake();
  });
