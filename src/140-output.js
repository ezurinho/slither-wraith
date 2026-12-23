  /* ---------------- output ---------------- */

  let steerCv = null;
  let steerRect = null;
  let steerRectAt = 0;

  function canvasRect() {
    if (!steerCv || !steerCv.isConnected) {
      steerCv = window.mc || document.querySelector("canvas");
      steerRect = null;
    }
    if (!steerCv) return null;
    const t = now();
    if (!steerRect || t - steerRectAt > 500 || !steerRect.width || !steerRect.height) {
      steerRect = steerCv.getBoundingClientRect();
      steerRectAt = t;
    }
    return steerRect;
  }

  function steer(ang) {
    if (typeof window.xm === "number" && typeof window.ym === "number") {
      window.xm = Math.round(Math.cos(ang) * 240);
      window.ym = Math.round(Math.sin(ang) * 240);
      return;
    }
    const r = canvasRect();
    if (!r) return;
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
  }

  function setBoost(on) {
    if (on === S.boosting) return;

    if (typeof window.setAcceleration === "function") {
      window.setAcceleration(on ? 1 : 0);
    } else if (window.slither && typeof window.slither === "object") {
      try { window.slither.wmd = !!on; } catch (e) {}
    } else {
      const cv = window.mc || document.querySelector("canvas") || document;
      cv.dispatchEvent(
        new MouseEvent(on ? "mousedown" : "mouseup", {
          button: 0,
          buttons: on ? 1 : 0,
          bubbles: true,
          cancelable: true,
          view: window,
        })
      );
    }

    S.boosting = on;
    if (on) S.boostLog.push({ on: now(), off: 0 });
    else {
      const last = S.boostLog[S.boostLog.length - 1];
      if (last && !last.off) last.off = now();
    }
  }

  // View zoom: the game reads gsc (and desired_gsc) as its scale and moves it
  // toward its own target zoom for the current length. The slider is relative
  // to that target, so 1.00x is the game default at any length. 1.00 leaves
  // the game alone; any other value is written every frame so the game cannot
  // reset it. Back at 1.00 the scale snaps to the game target once.
  const ZOOM_MIN = 0.5;
  const ZOOM_MAX = 1.5;
  const ZOOM_STEP = 0.05;
  const ZOOM_GLIDE = 0.1;
  function zoomValue(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(clamp(n, ZOOM_MIN, ZOOM_MAX) * 100) / 100 : 1;
  }
  function applyZoom() {
    const z = zoomValue(CFG.zoom);
    if (z === 1 && !S.zoomApplied) {
      S.zoomShown = 1;
      S.zoomAt = now();
      return;
    }
    // The skin picker and builder set their own preview zoom (1.3). Leave it alone.
    if (window.choosing_skin === true) return;
    const base = gameZoom(window);
    let shown = z;
    if (CFG.smoothZoom !== false) {
      const t = now();
      if (S.zoomShown == null) S.zoomShown = z;
      const dt = Math.min(0.1, Math.max(0, (t - (Number(S.zoomAt) || t)) / 1000));
      S.zoomAt = t;
      const d = z - S.zoomShown;
      if (dt <= 0 || Math.abs(d) > ZOOM_GLIDE || Math.abs(d) < 0.004) S.zoomShown = z;
      else S.zoomShown = clamp(S.zoomShown + d * Math.min(1, dt * 14), ZOOM_MIN, ZOOM_MAX);
      shown = S.zoomShown;
    } else {
      S.zoomShown = z;
    }
    if (z === 1 && shown === 1) {
      window.gsc = base;
      window.desired_gsc = base;
      S.zoomApplied = false;
      return;
    }
    const v = Math.round(shown * base * 10000) / 10000;
    window.gsc = v;
    window.desired_gsc = v;
    S.zoomApplied = true;
  }

  // Low graphics: use the game's own quality flag. Off leaves the game alone
  // unless this script turned it on before.
  function applyLowGraphics(on, force) {
    const low = on === true;
    if (!low && force !== true) return false;
    try {
      const want = low ? "0" : "1";
      if (localStorage.getItem("qual") !== want) localStorage.setItem("qual", want);
      if (window.want_quality !== (low ? 0 : 1)) window.want_quality = low ? 0 : 1;
      if (window.high_quality !== !low) window.high_quality = !low;
      if (window.gla !== (low ? 0 : 1)) window.gla = low ? 0 : 1;
      if (window.qsm !== (low ? 1.7 : 1)) window.qsm = low ? 1.7 : 1;
      if (window.wdfg !== 0) window.wdfg = 0;
    } catch (e) {}
    S.lowApplied = low;
    return low;
  }
  // Game view filter: a CSS filter on the game canvas only. none leaves the
  // view alone; the rest help on very bright or very dark screens.
  function applyFilter() {
    const cv = window.mc || (document.querySelector ? document.querySelector("canvas") : null);
    if (!cv || !cv.style) return "";
    const css = filterCss(CFG.filter);
    if (cv.style.filter !== css) cv.style.filter = css;
    return css;
  }
  function setZoom(v, quiet) {
    const z = zoomValue(v);
    if (zoomValue(CFG.zoom) === z) return z;
    CFG.zoom = z;
    saveCfg();
    syncPanel();
    if (!quiet) flashSaved("zoom " + z.toFixed(2) + "x");
    return z;
  }
  function zoomStep(delta) {
    return setZoom(zoomValue(CFG.zoom) + Number(delta || 0));
  }
  function resetZoom() {
    return setZoom(1);
  }

  // Screenshot: save the game canvas as a PNG. Another script can taint the
  // canvas, so a failed capture returns false and the panel says so.
  function takeScreenshot() {
    try {
      const cv = window.mc || (document.querySelector ? document.querySelector("canvas") : null);
      if (!cv || typeof cv.toDataURL !== "function") return false;
      const url = cv.toDataURL("image/png");
      if (!url || String(url).indexOf("data:image") !== 0) return false;
      const a = document.createElement("a");
      a.href = url;
      a.download = "slither-" + Date.now() + ".png";
      a.click();
      return true;
    } catch (e) {
      return false;
    }
  }
