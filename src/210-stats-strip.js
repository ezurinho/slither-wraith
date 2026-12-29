  /* ---------------- stats strip ---------------- */

  const stats = node("div", "sob sob-stats");
  function statCell(label, cls) {
    const cell = node("span", "sob-stat" + (cls ? " " + cls : ""));
    cell.appendChild(node("i", "", label));
    const value = node("b", "", "\u2014");
    cell.appendChild(value);
    stats.appendChild(cell);
    return value;
  }
  const stFps = statCell("fps");
  const stPing = statCell("ping");
  const stLen = statCell("len", "len");
  stLen.parentNode.title = "Current length";
  const stPeak = statCell("peak", "peak");
  stPeak.parentNode.title = "Longest length of this session";
  const stRank = statCell("rank");
  const stHide = node("button", "sob-stats-x", "\u00d7");
  stHide.type = "button";
  stHide.setAttribute("aria-label", "Hide the stats strip");
  stHide.title = "Hide the stats strip";
  stHide.addEventListener("click", function () {
    CFG.stats = false;
    saveCfg();
    syncPanel();
    applyVisibility();
  });
  stats.appendChild(stHide);
  (document.body || document.documentElement).appendChild(stats);

  // Dark first: a fresh install and any saved value that is not known
  // starts in carbon. The header button opens the flat picker.
  function applyTheme() {
    const theme = normTheme(CFG.theme);
    pickAccent.value = normAccent(CFG.accent) || themeAccent(theme);
    [hud, panel, chip, stats].forEach(function (el) {
      el.dataset.theme = theme;
      el.dataset.host = HOST;
    });
    recap.dataset.theme = theme;
    recap.dataset.host = HOST;
    if (goalToast) {
      goalToast.dataset.theme = theme;
      goalToast.dataset.host = HOST;
    }
    const av = accentVars(CFG.accent);
    [hud, panel, chip, stats, recap, goalToast].forEach(function (el) {
      if (!el || !el.style || typeof el.style.setProperty !== "function") return;
      if (av) {
        Object.keys(av).forEach(function (k) {
          el.style.setProperty(k, av[k]);
        });
      } else {
        ["--acc", "--acc-2", "--acc-bg", "--acc-line", "--acc-hover"].forEach(function (k) {
          el.style.removeProperty(k);
        });
      }
    });
    pTheme.textContent = theme;
    pTheme.title = "Pick a theme (current: " + theme + ")";
    pTheme.setAttribute("aria-expanded", String(!!pickOpen));
    THEMES.forEach(function (name) {
      pickBtns[name].className = name === theme ? "on" : "";
      pickBtns[name].setAttribute("aria-pressed", String(name === theme));
    });
    pick.style.display = pickOpen ? "flex" : "none";
    applyMode();
  }

  function applyMode() {
    const mode = normMode(CFG.mode);
    panel.dataset.mode = mode;
    pMode.textContent = mode;
    pMode.title = "Panel mode: " + mode + " (click for " + (mode === "simple" ? "advanced" : "simple") + ")";
    pMode.setAttribute("aria-pressed", String(mode === "advanced"));
    if (mode === "simple") clearSearch();
    setTab(panelTab);
  }

  function checkRow(label, get, set, keepPreset) {
    const row = node("label", "sob-row");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "sob-check";
    box.checked = !!get();
    box.addEventListener("change", function () {
      set(box.checked);
      if (keepPreset === false) CFG.preset = "custom";
      saveCfg();
      syncPanel();
      applyVisibility();
      flashSaved();
    });
    row.appendChild(box);
    row.appendChild(node("span", "sob-lab", label));
    row._box = box;
    return row;
  }

  function slider(label, min, max, step, get, set, fmt, keepPreset) {
    const wrap = node("div", "sob-slider");
    const top = node("div", "top");
    const val = node("span", "val", fmt(get()));
    top.appendChild(node("span", "name", label));
    top.appendChild(val);
    const inp = document.createElement("input");
    inp.type = "range";
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(get());
    inp.addEventListener("input", function () {
      set(parseFloat(inp.value));
      val.textContent = fmt(get());
      if (!keepPreset) CFG.preset = "custom";
      saveCfg();
      syncPanel();
      flashSaved();
    });
    wrap.appendChild(top);
    wrap.appendChild(inp);
    wrap._input = inp;
    wrap._val = val;
    wrap._fmt = fmt;
    wrap._get = get;
    return wrap;
  }

  let savedTimer = 0;
  function flashSaved(msg) {
    saved.textContent = msg || "saved";
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () {
      saved.textContent = "";
    }, 900);
  }

  function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    Object.assign(CFG, p);
    CFG.preset = name;
    saveCfg();
    syncPanel();
    flashSaved();
  }

  function syncPanel() {
    rBoost._box.checked = !!CFG.boost;
    rFull._box.checked = CFG.fullAuto !== false;
    rJoin._box.checked = !!CFG.autoJoin;
    rRestart._box.checked = CFG.autoRestart !== false;
    rReconnect._box.checked = CFG.autoReconnect !== false;
    rChampion._box.checked = CFG.autoChampion !== false;
    rStopChamp._box.checked = CFG.stopChampion === true;
    rBestJoin._box.checked = CFG.autoBestServer === true;
    rSortPlayers._box.checked = CFG.serverSortPlayers === true;
    champMsgInput.value = CFG.championMsg || "";
    rMinimap._box.checked = CFG.minimap !== false;
    rShield._box.checked = CFG.spawnShield !== false;
    rTilt._box.checked = CFG.tiltGuard !== false;
    rBg._box.checked = CFG.bgPlay !== false;
    rAwake._box.checked = CFG.keepAwake === true;
    rNet._box.checked = CFG.netGuard !== false;
    rBoostGuard._box.checked = !!CFG.boostGuard;
    rFarmBoost._box.checked = !!CFG.farmBoost;
    rHunt._box.checked = !!CFG.hunt;
    rHuntAssist._box.checked = !!CFG.huntAssist;
    rValue._box.checked = !!CFG.valueFood;
    rMoving._box.checked = CFG.movingFood !== false;
    rSound._box.checked = !!CFG.sound;
    rBreaks._box.checked = !!CFG.breaks;
    rShot._box.checked = CFG.autoShot === true;
    rShotKill._box.checked = CFG.autoShotKill === true;
    rShotBest._box.checked = CFG.autoShotBest === true;
    rShotChampion._box.checked = CFG.autoShotChampion === true;
    rShotGoal._box.checked = CFG.autoShotGoal === true;
    rTabTitle._box.checked = CFG.tabTitle === true;
    rCloseWarn._box.checked = CFG.closeWarn === true;
    bgNow.textContent = bgLabel(CFG.bg);
    bgPick.value = bgColorValue(CFG.bg) || "#000000";
    bgChoices.forEach(function (name) {
      const on = normBg(CFG.bg) === name;
      bgBtnMap[name].className = "sob-mini" + (on ? " on" : "");
      bgBtnMap[name].setAttribute("aria-pressed", String(on));
    });
    filterNow.textContent = filterLabel(CFG.filter);
    filterChoices.forEach(function (name) {
      const on = normFilter(CFG.filter) === name;
      filterBtnMap[name].className = "sob-mini" + (on ? " on" : "");
      filterBtnMap[name].setAttribute("aria-pressed", String(on));
    });
    rDeathZones._box.checked = CFG.deathZones !== false;
    rSkin._box.checked = CFG.skinRandom === true;
    rCosmetic._box.checked = CFG.cosmeticRandom === true;
    rStats._box.checked = !!CFG.stats;
    rHud._box.checked = CFG.hud !== false;
    rWheel._box.checked = CFG.wheelZoom !== false;
    rSmooth._box.checked = CFG.smoothZoom !== false;
    rRadar._box.checked = !!CFG.radar;
    rWarn._box.checked = !!CFG.warnAlert;
    rSessGoal._box.checked = CFG.sessionGoal !== false;
    rStopGoal._box.checked = CFG.stopAtGoal === true;
    const goalModeNow = CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length";
    ["length", "time", "kills"].forEach(function (mode) {
      sessGoalModeBtns[mode].className = "sob-sgoal-mode" + (mode === goalModeNow ? " on" : "");
      sessGoalModeBtns[mode].setAttribute("aria-pressed", String(mode === goalModeNow));
    });
    sessGoalInput.min = goalModeNow === "time" || goalModeNow === "kills" ? "1" : "500";
    sessGoalInput.max = goalModeNow === "time" ? "240" : goalModeNow === "kills" ? "50" : "100000";
    sessGoalInput.step = goalModeNow === "time" || goalModeNow === "kills" ? "1" : "100";
    sessGoalInput.value = String(goalModeNow === "time" ? CFG.goalTimeMin : goalModeNow === "kills" ? CFG.goalKills : CFG.goalLen);
    sessGoalUnit.textContent = goalModeNow === "time" ? "min" : goalModeNow === "kills" ? "kills" : "length";
    rEdge._box.checked = !!CFG.edgeGuard;
    rLag._box.checked = !!CFG.lagGuard;
    rLow._box.checked = CFG.lowGraphics === true;
    rAutoLow._box.checked = CFG.autoLowGraphics === true;
    applyLowGraphics(CFG.lowGraphics, S.lowApplied === true);
    rStuck._box.checked = !!CFG.antiStuck;
    rCluster._box.checked = CFG.clusterFeed !== false;
    rCircle._box.checked = !!CFG.encircle;
    [sCaution, sLook, sTurn, sClear, sKill, sHot].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    [sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    [sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sLoopCap, sZoom].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    sTiltMax._input.value = String(sTiltMax._get());
    sTiltMax._val.textContent = sTiltMax._fmt(sTiltMax._get());
    sUiScale._input.value = String(sUiScale._get());
    sUiScale._val.textContent = sUiScale._fmt(sUiScale._get());
    sMinimapSize._input.value = String(sMinimapSize._get());
    sMinimapSize._val.textContent = sMinimapSize._fmt(sMinimapSize._get());
    [sJoinWait, sWakeWait, sRadarRange, sDayBudget].forEach(function (s) {
      s._input.value = String(s._get());
      s._val.textContent = s._fmt(s._get());
    });
    pickAccent.value = normAccent(CFG.accent) || themeAccent(CFG.theme);
    applyUiScale();
    ["safe", "normal", "aggro"].forEach(function (n) {
      segBtns[n].className = CFG.preset === n ? "on" : "";
    });
    assistBtn.textContent = CFG.assist ? "assist on" : "assist off";
    assistBtn.className = "sob-btn " + (CFG.assist ? "armed" : "ghost");
    assistBtn.setAttribute("aria-pressed", String(!!CFG.assist));
    serverNow.textContent = serverNowText();
    refreshNameHist();
    skinNow.textContent = skinLabel();
    keysLine.textContent = keysLineText();
    Object.keys(keyBtns).forEach(function (a) {
      if (S.rebind !== a) keyBtns[a].textContent = keyLabel(keyFor(a));
    });
    if (keyHelp) keyHelp.innerHTML = keyHelpHtml();
  }

  // UI scale: the panel, HUD, stats strip, chip, recap and goal toast share
  // one zoom factor. 1.00 leaves the styles alone; lower fits small screens.
  function applyUiScale() {
    const n = Number(CFG.uiScale);
    const s = Number.isFinite(n) ? Math.round(clamp(n, 0.8, 1.4) * 100) / 100 : 1;
    const v = s === 1 ? "" : String(s);
    [hud, panel, chip, stats, recap, goalToast].forEach(function (el) {
      if (el && el.style) el.style.zoom = v;
    });
    return s;
  }

  function applyVisibility() {
    const show = panel.style.display !== "none";
    panel.style.display = show ? "block" : "none";
    // The HUD has its own switches (hud, radar, minimap, gauges). The stats
    // strip toggle only hides the strip; closing the panel must not hide the
    // live numbers, and the chip is the way back in.
    hud.style.display = CFG.hud !== false ? "block" : "none";
    radar.style.display = CFG.radar ? "block" : "none";
    stats.style.display = CFG.stats ? "flex" : "none";
    chip.style.display = show ? "none" : "flex";
    chip.textContent = CFG.human && CFG.human.stealth ? "\u00b7" : "wraith";
  }

  function togglePanel(force) {
    const show = force !== undefined ? force : panel.style.display === "none";
    panel.style.display = show ? "block" : "none";
    applyVisibility();
  }

  pTheme.addEventListener("click", function () {
    pickOpen = !pickOpen;
    applyTheme();
  });
  pMode.addEventListener("click", function () {
    CFG.mode = normMode(CFG.mode) === "advanced" ? "simple" : "advanced";
    saveCfg();
    applyMode();
    flashSaved();
  });
  pClose.addEventListener("click", function () {
    togglePanel(false);
  });
  chip.addEventListener("click", function () {
    togglePanel(true);
  });

  // Saved panel position: restored at boot, clamped so the header never leaves
  // the viewport, written back when a drag drops the panel.
  let panelPos = readPanelPos();
  function applyPanelPos() {
    if (!panelPos) return;
    const vw = typeof window.innerWidth === "number" ? window.innerWidth : 1280;
    const vh = typeof window.innerHeight === "number" ? window.innerHeight : 800;
    const w = Math.min(panel.offsetWidth || 302, vw);
    const left = clamp(panelPos.left, 0, Math.max(0, vw - w));
    const top = clamp(panelPos.top, 0, Math.max(0, vh - 48));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
    panel.style.right = "auto";
  }
  function resetPanelPos() {
    panelPos = null;
    try { localStorage.removeItem(PANEL_KEY); } catch (e) {}
    if (panel.style) {
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
    }
    return true;
  }

  // After a backup restore: read the settings and stats back from storage and
  // refresh every card, the name box, the saved servers and the panel dock.
  // The run switch stays as it was, so a restore never starts or stops the bot.
  function reloadAfterRestore() {
    const wasEnabled = CFG.enabled;
    Object.assign(CFG, loadCfg());
    sanitizeCfg(CFG);
    CFG.enabled = wasEnabled;
    saveCfg();
    panelTab = normTab(CFG.tab);
    S.runsLog = readRuns();
    S.life = readLife();
    S.champ = readChamp();
    S.daily = readDaily();
    S.pace = readPace();
    const b = readBudget();
    S.budgetLeft = b.cap > 0 ? Math.max(0, b.cap - b.ms - (Number(S.playedMs) || 0)) : 0;
    panelPos = readPanelPos();
    applyPanelPos();
    pickOpen = false;
    clearSearch();
    nameInput.value = readName();
    applyName();
    refreshSavedServers();
    syncPanel();
    applyTheme();
    applyVisibility();
    paint();
    return true;
  }

  let drag = null;
  head.addEventListener("pointerdown", function (e) {
    if (e.target === pClose || e.target === pTheme || e.target === pMode) return;
    const r = panel.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
    try { if (head.setPointerCapture) head.setPointerCapture(e.pointerId); } catch (e2) {}
  });
  head.addEventListener("pointermove", function (e) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (dx || dy) drag.moved = true;
    panel.style.left = drag.left + dx + "px";
    panel.style.top = drag.top + dy + "px";
    panel.style.right = "auto";
  });
  head.addEventListener("pointerup", function () {
    if (drag && drag.moved) {
      const left = parseFloat(panel.style.left);
      const top = parseFloat(panel.style.top);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        panelPos = { left: left, top: top };
        writePanelPos(left, top);
      }
    }
    drag = null;
  });
  head.addEventListener("pointercancel", function () {
    drag = null;
  });
  window.addEventListener("resize", applyPanelPos);
