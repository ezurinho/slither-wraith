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
