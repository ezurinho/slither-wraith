  /* ---------------- keep awake ---------------- */

  // Keep awake: ask the browser for a screen wake lock while the bot runs, so
  // the screen does not dim or lock during an AFK session. Only a visible
  // HTTPS page can hold it. A hidden tab releases it and the lock is requested
  // again when the tab comes back.
  let wakeSentinel = null;
  let wakePending = false;
  let wakeDenied = false;
  let wakeToken = 0;

  function wakeSupported() {
    return typeof navigator !== "undefined" && !!navigator && !!navigator.wakeLock && typeof navigator.wakeLock.request === "function";
  }
  function wakeWanted() {
    return CFG.keepAwake === true && CFG.enabled && !S.halted && !document.hidden;
  }
  function wakeHeld() {
    return !!wakeSentinel;
  }
  function wakeState() {
    if (!CFG.keepAwake) return { code: "off", text: "", tone: "off" };
    if (!wakeSupported()) return { code: "unsupported", text: "awake unsupported", tone: "warn" };
    if (wakeHeld()) return { code: "on", text: "awake", tone: "ok" };
    if (wakeDenied && wakeWanted()) return { code: "denied", text: "awake denied", tone: "warn" };
    return { code: "off", text: "", tone: "off" };
  }
  function releaseWake() {
    const s = wakeSentinel;
    wakeSentinel = null;
    if (s && typeof s.release === "function") {
      try { s.release(); } catch (e) {}
    }
  }
  function syncWake() {
    if (!wakeSupported()) return false;
    if (!wakeWanted()) {
      wakeToken += 1;
      wakePending = false;
      releaseWake();
      return false;
    }
    if (wakeSentinel || wakePending) return true;
    wakePending = true;
    const token = ++wakeToken;
    let p;
    try {
      p = navigator.wakeLock.request("screen");
    } catch (e) {
      wakePending = false;
      wakeDenied = true;
      return false;
    }
    Promise.resolve(p).then(function (sentinel) {
      if (token !== wakeToken) {
        if (sentinel && typeof sentinel.release === "function") {
          try { sentinel.release(); } catch (e) {}
        }
        return;
      }
      wakePending = false;
      if (!wakeWanted()) {
        if (sentinel && typeof sentinel.release === "function") {
          try { sentinel.release(); } catch (e) {}
        }
        return;
      }
      wakeSentinel = sentinel;
      wakeDenied = false;
      if (sentinel && typeof sentinel.addEventListener === "function") {
        sentinel.addEventListener("release", function () {
          if (wakeSentinel === sentinel) wakeSentinel = null;
        });
      }
    }).catch(function () {
      if (token !== wakeToken) return;
      wakePending = false;
      wakeDenied = true;
    });
    return true;
  }
