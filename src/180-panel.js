  /* ---------------- panel ---------------- */

  const panel = node("div", "sob sob-panel");
  const head = node("div", "sob-head");
  const pDot = node("span", "sob-dot");
  const pTitle = node("span", "sob-title", "autopilot");
  const pTheme = node("button", "sob-theme", "carbon");
  pTheme.type = "button";
  pTheme.title = "Pick a theme";
  pTheme.setAttribute("aria-haspopup", "true");
  pTheme.setAttribute("aria-expanded", "false");
  const pMode = node("button", "sob-mode", "simple");
  pMode.type = "button";
  pMode.title = "Panel mode: simple (click for advanced)";
  pMode.setAttribute("aria-pressed", "false");
  const pClose = node("button", "sob-x", "\u00d7");
  pClose.type = "button";
  pClose.setAttribute("aria-label", "Close the panel");
  pClose.title = "Close the panel (F7 opens it)";
  const pState = node("span", "sob-state-tag", "starting");
  head.appendChild(pDot);
  head.appendChild(pTitle);
  head.appendChild(pTheme);
  head.appendChild(pMode);
  head.appendChild(pClose);
  head.appendChild(pState);

  const body = node("div", "sob-body");
  const mainBtn = node("button", "sob-btn", "stop");
  mainBtn.type = "button";

  // Flat theme picker: one chip per skin, opened from the header button.
  const pick = node("div", "sob-pick");
  pick.setAttribute("role", "group");
  pick.setAttribute("aria-label", "Theme picker");
  const pickBtns = {};
  THEMES.forEach(function (name) {
    const b = node("button", "", name);
    b.type = "button";
    b.setAttribute("data-theme-option", name);
    b.addEventListener("click", function () {
      CFG.theme = normTheme(name);
      saveCfg();
      pickOpen = false;
      applyTheme();
      paint();
      flashSaved();
    });
    pickBtns[name] = b;
    pick.appendChild(b);
  });
  const pickAccentRow = node("div", "sob-pick-accent");
  const pickAccentLabel = node("span", "sob-pick-label", "accent");
  const pickAccent = document.createElement("input");
  pickAccent.type = "color";
  pickAccent.className = "sob-accent-color";
  pickAccent.value = normAccent(CFG.accent) || themeAccent(CFG.theme);
  pickAccent.title = "Custom accent color for the panel, HUD and stats strip";
  pickAccent.setAttribute("aria-label", "Custom accent color");
  pickAccent.addEventListener("input", function () {
    CFG.accent = normAccent(pickAccent.value);
    saveCfg();
    applyTheme();
    paint();
    flashSaved("accent " + CFG.accent);
  });
  const pickAccentReset = node("button", "", "theme accent");
  pickAccentReset.type = "button";
  pickAccentReset.title = "Use the accent color of the current theme";
  pickAccentReset.addEventListener("click", function () {
    CFG.accent = "";
    saveCfg();
    applyTheme();
    syncPanel();
    paint();
    flashSaved("theme accent");
  });
  pickAccentRow.appendChild(pickAccentLabel);
  pickAccentRow.appendChild(pickAccent);
  pickAccentRow.appendChild(pickAccentReset);
  pick.appendChild(pickAccentRow);
  let pickOpen = false;

  const seg = node("div", "sob-seg");
  const segBtns = {};
  ["safe", "normal", "aggro"].forEach(function (name) {
    const b = node("button", "", name);
    b.type = "button";
    b.addEventListener("click", function () {
      applyPreset(name);
    });
    segBtns[name] = b;
    seg.appendChild(b);
  });

  const assistBtn = node("button", "sob-btn ghost", "assist off");
  assistBtn.type = "button";
  assistBtn.title = "Moves the cursor toward the escape heading only while armed and the autopilot is off. No boost, no start.";
  assistBtn.addEventListener("click", function () {
    CFG.assist = !CFG.assist;
    saveCfg();
    syncPanel();
    paint();
    flashSaved();
  });

  // Advanced tabs: four short tabs split the long settings list. Every
  // control stays a direct child of the body. CSS hides nodes whose data-tab
  // is not the active tab.
  const TABS = [
    { id: "play", label: "play", title: "What the bot does: boost, hunting, loop and safety" },
    { id: "stats", label: "stats", title: "Session, today, week, history and records" },
    { id: "tune", label: "tune", title: "Steering, boost, health and trace" },
    { id: "config", label: "config", title: "Export, import and reset settings" },
  ];
  let panelTab = normTab(CFG.tab);
  const tabs = node("div", "sob-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Panel tabs");
  const tabBtns = {};
  TABS.forEach(function (t, i) {
    const b = node("button", "sob-tab", t.label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("data-tab-option", t.id);
    b.title = t.title + " (key " + (i + 1) + ")";
    b.addEventListener("click", function () {
      clearSearch();
      setTab(t.id);
    });
    tabBtns[t.id] = b;
    tabs.appendChild(b);
  });

  // Settings search: one box under the tabs filters every tab by text. While
  // a query is active the body shows only the matching rows and their section
  // headers; clearing it puts the current tab back.
  const searchRow = node("div", "sob-search-row");
  const searchInput = document.createElement("input");
  searchInput.type = "text";
  searchInput.className = "sob-search";
  searchInput.placeholder = "find a setting";
  searchInput.title = "Type to find a setting on every tab";
  searchInput.setAttribute("aria-label", "Find a setting");
  searchInput.spellcheck = false;
  const searchCount = node("span", "sob-search-n", "");
  const searchClear = node("button", "sob-search-x", "\u00d7");
  searchClear.type = "button";
  searchClear.title = "Clear the search";
  searchClear.setAttribute("aria-label", "Clear the search");
  searchRow.appendChild(searchInput);
  searchRow.appendChild(searchCount);
  searchRow.appendChild(searchClear);
  let searchText = "";
  let searchOrig = null;
  function rememberTab(el) {
    if (!searchOrig) searchOrig = new Map();
    if (!searchOrig.has(el)) searchOrig.set(el, el.getAttribute("data-tab"));
  }
  function restoreSearchTabs() {
    if (searchOrig) {
      searchOrig.forEach(function (tab, el) {
        if (el && typeof el.setAttribute === "function") el.setAttribute("data-tab", tab);
      });
    }
    searchOrig = null;
  }
  function clearSearch() {
    restoreSearchTabs();
    searchText = "";
    if (searchInput.value) searchInput.value = "";
    searchCount.textContent = "";
    if (panel.dataset) delete panel.dataset.search;
    return 0;
  }
  function elText(el) {
    if (!el) return "";
    let s = typeof el.textContent === "string" ? el.textContent : "";
    const kids = el.children || [];
    for (let i = 0; i < kids.length; i += 1) {
      const c = kids[i];
      if (!c) continue;
      s += " " + elText(c);
      if (c.title) s += " " + c.title;
      if (c.placeholder) s += " " + c.placeholder;
    }
    return s;
  }
  function searchLabel(el) {
    let s = elText(el);
    if (el.title) s += " " + el.title;
    if (el.placeholder) s += " " + el.placeholder;
    if (typeof el.getAttribute === "function") {
      const aria = el.getAttribute("aria-label");
      if (aria) s += " " + aria;
    }
    return s.toLowerCase();
  }
  function applySearch(raw) {
    const q = String(raw == null ? "" : raw).trim().toLowerCase();
    restoreSearchTabs();
    if (!q) {
      searchText = "";
      searchCount.textContent = "";
      if (panel.dataset) delete panel.dataset.search;
      return 0;
    }
    searchText = q;
    panel.dataset.search = "1";
    const kids = body.children || [];
    let lastSec = null;
    let hits = 0;
    for (let i = 0; i < kids.length; i += 1) {
      const el = kids[i];
      if (!el || typeof el.getAttribute !== "function") continue;
      const cls = String(el.className || "");
      if (cls.indexOf("sob-sec") >= 0 || cls.indexOf("sob-sub") >= 0) lastSec = el;
      const tab = el.getAttribute("data-tab");
      if (!tab) continue;
      if (searchLabel(el).indexOf(q) >= 0) {
        rememberTab(el);
        el.setAttribute("data-tab", panelTab);
        hits += 1;
        if (lastSec && lastSec !== el && lastSec.getAttribute("data-tab") !== panelTab) {
          rememberTab(lastSec);
          lastSec.setAttribute("data-tab", panelTab);
        }
      } else {
        rememberTab(el);
        el.setAttribute("data-tab", "__none");
      }
    }
    searchCount.textContent = hits ? hits + (hits === 1 ? " hit" : " hits") : "no hits";
    return hits;
  }
  function focusSearch() {
    if (!searchRow || panel.style.display === "none") return false;
    if (normMode(CFG.mode) !== "advanced") return false;
    try {
      if (searchInput.focus) searchInput.focus();
    } catch (e) {}
    return true;
  }
  searchInput.addEventListener("input", function () {
    applySearch(searchInput.value);
  });
  searchInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      ev.preventDefault();
      clearSearch();
      flashSaved("search cleared");
    } else if (ev.key === "Enter") {
      ev.preventDefault();
    }
  });
  searchClear.addEventListener("click", function () {
    clearSearch();
    try {
      if (searchInput.focus) searchInput.focus();
    } catch (e) {}
  });
  let lastTab = panelTab;
  const tabScroll = {};
  function setTab(id) {
    panelTab = tabBtns[id] ? id : "play";
    body.dataset.tab = panelTab;
    TABS.forEach(function (t) {
      const on = t.id === panelTab;
      tabBtns[t.id].className = "sob-tab" + (on ? " on" : "");
      tabBtns[t.id].setAttribute("aria-selected", String(on));
    });
    if (lastTab !== panelTab) {
      tabScroll[lastTab] = body.scrollTop || 0;
      lastTab = panelTab;
      body.scrollTop = tabScroll[panelTab] || 0;
      if (CFG.tab !== panelTab) {
        CFG.tab = panelTab;
        saveCfg();
      }
    }
  }
  function subHead(text) {
    const el = node("div", "sob-sub", text);
    el.setAttribute("data-adv", "1");
    el.setAttribute("data-tab", "play");
    return el;
  }
  const subBoost = subHead("boost");
  const subHunt = subHead("hunting");
  const subLoop = subHead("loop");
  const subSafe = subHead("safety");
  const subHud = subHead("hud and sound");
  const subServer = subHead("server");
  const subSkin = subHead("skin");

  // Diagnostics: the first thing to look at when the bot "does nothing".
  // game says whether the page is in the menu or in a race, inject says the
  // script booted, run says whether the budget or the size cap halted it.
  const diag = node("div", "sob-diag");
  const dGame = node("span", "", "game —");
  const dInj = node("span", "ok", "inject ok");
  const dRun = node("span", "ok", "run ok");
  const dServer = node("span", "", "server");
  dServer.style.display = "none";
  dServer.title = "Game server address from the game's server list";
  const dWall = node("span", "", "wall \u2014");
  dWall.style.display = "none";
  dWall.title = "Distance to the arena wall; it kills on contact";
  const dBorder = node("span", "", "border");
  dBorder.style.display = "none";
  dBorder.title = "The dynamic arena border has shrunk; the wall is closer than the start radius";
  const dPreyFood = node("span", "", "prey");
  dPreyFood.style.display = "none";
  dPreyFood.title = "Moving food in range: worth more than pellets";
  const dZoom = node("span", "", "zoom");
  dZoom.style.display = "none";
  dZoom.title = "View zoom is not 1.00x; z / x / c or the mouse wheel changes it";
  const dLow = node("span", "", "low graphics");
  dLow.style.display = "none";
  dLow.title = "The game low quality mode is on";
  diag.appendChild(dGame);
  diag.appendChild(dInj);
  diag.appendChild(dRun);
  diag.appendChild(dServer);
  diag.appendChild(dWall);
  diag.appendChild(dBorder);
  diag.appendChild(dPreyFood);
  diag.appendChild(dZoom);
  diag.appendChild(dLow);
  const dEdge = node("span", "", "edge guard");
  dEdge.style.display = "none";
  dEdge.title = "Within 6% of the arena radius: steering is forced inward and boost stops";
  diag.appendChild(dEdge);
  const dStuck = node("span", "", "anti-stuck");
  dStuck.style.display = "none";
  dStuck.title = "No net progress detected: holding an escape heading with boost off";
  diag.appendChild(dStuck);
  const dLag = node("span", "", "lag guard");
  dLag.style.display = "none";
  dLag.title = "Frame rate below the limit: boost stops and the safety margin grows";
  diag.appendChild(dLag);
  const dNet = node("span", "", "net guard");
  dNet.style.display = "none";
  dNet.title = "Game data went quiet: keeping more distance, stopping boost and skipping hunts for 15 s";
  diag.appendChild(dNet);
  const dGameLag = node("span", "", "game lag");
  dGameLag.style.display = "none";
  dGameLag.title = "The game itself is lagging: no ping answer from the server for 750 ms";
  diag.appendChild(dGameLag);
  const dReconnect = node("span", "", "reconnect");
  dReconnect.style.display = "none";
  dReconnect.title = "The game socket closed while live: calling the game connect() again";
  diag.appendChild(dReconnect);
  const dAwake = node("span", "", "awake");
  dAwake.style.display = "none";
  dAwake.title = "Keep awake: the browser holds a screen wake lock while the bot runs";
  diag.appendChild(dAwake);
  const dShield = node("span", "", "spawn shield");
  dShield.style.display = "none";
  dShield.title = "First 1.8 s after a respawn: steer away from the nearest enemy head";
  diag.appendChild(dShield);
  const dHunt = node("span", "", "hunt assist");
  dHunt.style.display = "none";
  dHunt.title = "Hunt assist has a smaller enemy head in range and is leading it";
  diag.appendChild(dHunt);
  const dLast = node("span", "", "last run");
  dLast.style.display = "none";
  dLast.title = "Most recent finished run: length, duration and what ended it";
  diag.appendChild(dLast);
  const dWarn = node("span", "", "danger");
  dWarn.style.display = "none";
  dWarn.title = "Nearest enemy head is inside the danger distance";
  diag.appendChild(dWarn);
  const dGoal = node("span", "", "goal done");
  dGoal.style.display = "none";
  dGoal.title = "Session goal reached; reset goal to arm it again";
  diag.appendChild(dGoal);
  const dBoostHold = node("span", "", "boost guard");
  dBoostHold.style.display = "none";
  dBoostHold.title = "Boost held back while the nearest enemy head is inside the boost gap";
  diag.appendChild(dBoostHold);
  const dBg = node("span", "", "bg play");
  dBg.style.display = "none";
  dBg.title = "Background play: game frames pumped while the tab was hidden";
  diag.appendChild(dBg);
  const dErr = node("span", "", "script error");
  dErr.style.display = "none";
  dErr.title = "Last script error";
  diag.appendChild(dErr);
  const dChampion = node("span", "", "champion");
  dChampion.style.display = "none";
  dChampion.title = "You are the new champion! The game shows the victory screen";
  diag.appendChild(dChampion);
  const dMenu = node("span", "", "menu open");
  dMenu.style.display = "none";
  dMenu.title = "The game menu is open (skin, server or cosmetic): auto join waits";
  diag.appendChild(dMenu);
  const dTeam = node("span", "", "team");
  dTeam.style.display = "none";
  dTeam.title = "Team mode is on; scores from the game";
  diag.appendChild(dTeam);

  const playSec = node("div", "sob-sec", "play");
  const soundTest = node("button", "sob-mini", "test sound");
  soundTest.type = "button";
  soundTest.title = "Play the goal cue once at the current volume";
  soundTest.addEventListener("click", function () {
    flashSaved(playCue("goal", true) ? "cue played" : "no audio");
  });
  soundTest.style.marginLeft = "auto";
  playSec.appendChild(soundTest);
  const shotBtn = node("button", "sob-mini", "screenshot");
  shotBtn.type = "button";
  shotBtn.title = "Save the game canvas as a PNG file";
  shotBtn.addEventListener("click", function () {
    flashSaved(takeScreenshot() ? "screenshot" : "no screenshot");
  });
  playSec.appendChild(shotBtn);
  const rBoost = checkRow("boost", () => CFG.boost, (v) => (CFG.boost = v), false);
  const rBoostGuard = checkRow("boost guard", () => CFG.boostGuard, (v) => (CFG.boostGuard = v), false);
  rBoostGuard.title = "Hold boost back while the nearest enemy head is inside the boost gap; an escape boost still runs";
  const rFarmBoost = checkRow("farm boost", () => CFG.farmBoost, (v) => (CFG.farmBoost = v), false);
  rFarmBoost.title = "Use boost bursts on a dense food cluster while the water is clear";
  const rHunt = checkRow("hunt small snakes", () => CFG.hunt, (v) => (CFG.hunt = v), false);
  const rHuntAssist = checkRow("hunt assist", () => CFG.huntAssist, (v) => (CFG.huntAssist = v));
  rHuntAssist.title = "Opt-in intercept heading toward a smaller enemy head; silent near the wall or under the lag guard";
  const rValue = checkRow("value food", () => CFG.valueFood, (v) => (CFG.valueFood = v));
  rValue.title = "Weight larger food orbs above single pellets in food, cluster and top-food scores";
  const rMoving = checkRow("moving food", () => CFG.movingFood !== false, (v) => (CFG.movingFood = v));
  rMoving.title = "Chase moving food orbs from the game prey list; they are worth more than pellets";
  const rSound = checkRow("sound cues", () => CFG.sound, (v) => (CFG.sound = v));
  rSound.title = "Short synthesized tones when a run ends, a kill lands, the session goal is reached, a champion screen opens, an enemy closes in, or auto reconnect is back in game";
  const rBreaks = checkRow("break timer", () => CFG.breaks, (v) => (CFG.breaks = v));
  const rShot = checkRow("shot on death", () => CFG.autoShot === true, (v) => (CFG.autoShot = v));
  rShot.title = "Save a PNG of the game canvas when a run ends (not on the menu or an empty run)";
  const rShotKill = checkRow("shot on kill", () => CFG.autoShotKill === true, (v) => (CFG.autoShotKill = v));
  rShotKill.title = "Save a PNG of the game canvas when a kill is recorded";
  const rShotBest = checkRow("shot on best", () => CFG.autoShotBest === true, (v) => (CFG.autoShotBest = v));
  rShotBest.title = "Save a PNG of the game canvas when a run beats your saved best";
  const rShotChampion = checkRow("shot on champion", () => CFG.autoShotChampion === true, (v) => (CFG.autoShotChampion = v));
  rShotChampion.title = "Save a PNG of the game canvas when you are the new champion";
  const rShotGoal = checkRow("shot on goal", () => CFG.autoShotGoal === true, (v) => (CFG.autoShotGoal = v));
  rShotGoal.title = "Save a PNG of the game canvas when the session goal is reached";
  const rTabTitle = checkRow("tab title", () => CFG.tabTitle === true, (v) => (CFG.tabTitle = v));
  rTabTitle.title = "Show length and goal progress in the browser tab title";
  const rCloseWarn = checkRow("close warning", () => CFG.closeWarn === true, (v) => (CFG.closeWarn = v));
  rCloseWarn.title = "Ask before closing or reloading the tab while a race is live";
  const serverNow = node("div", "sob-srv-now sob-server-now", "server auto");
  serverNow.title = "Current server, a forced server for the next join, or auto";
  const serverBox = node("div", "sob-srv-box");
  const serverInput = document.createElement("input");
  serverInput.type = "text";
  serverInput.className = "sob-srv-input";
  serverInput.placeholder = "ip:port";
  serverInput.title = "Server address to join: ip:port or host:port";
  const serverJoin = node("button", "sob-mini", "join");
  serverJoin.type = "button";
  serverJoin.title = "Join this server now, or use it on the next join while live";
  const serverAuto = node("button", "sob-mini", "auto");
  serverAuto.type = "button";
  serverAuto.title = "Clear the forced server and let the game pick again";
  const serverBest = node("button", "sob-mini", "best");
  serverBest.type = "button";
  serverBest.title = "Join the active server with the lowest ping";
  const serverSave = node("button", "sob-mini", "save");
  serverSave.type = "button";
  serverSave.title = "Save the current server or the ip:port in the box";
  const serverClearSaved = node("button", "sob-mini", "clear saved");
  serverClearSaved.type = "button";
  serverClearSaved.title = "Remove every saved server";
  const serverRefresh = node("button", "sob-mini", "refresh");
  serverRefresh.type = "button";
  serverRefresh.title = "Read the game server list again";
  const serverCopy = node("button", "sob-mini", "copy");
  serverCopy.type = "button";
  serverCopy.title = "Copy the current or forced server address to share with friends";
  const serverRow = node("div", "sob-srv-row");
  serverRow.appendChild(serverInput);
  serverRow.appendChild(serverJoin);
  serverRow.appendChild(serverAuto);
  serverRow.appendChild(serverBest);
  const serverSavedRow = node("div", "sob-srv-row");
  serverSavedRow.appendChild(serverSave);
  serverSavedRow.appendChild(serverClearSaved);
  serverSavedRow.appendChild(serverRefresh);
  serverSavedRow.appendChild(serverCopy);
  const serverSavedBox = node("div", "sob-srv-saved");
  const serverFilterRow = node("div", "sob-srv-row sob-srv-filter-row");
  const serverFilter = document.createElement("input");
  serverFilter.type = "text";
  serverFilter.className = "sob-srv-filter";
  serverFilter.placeholder = "filter servers";
  serverFilter.title = "Type an ip, a port or #id to find a server in the full list";
  serverFilter.setAttribute("aria-label", "Filter servers");
  serverFilter.spellcheck = false;
  const serverCount = node("span", "sob-srv-count", "");
  serverFilterRow.appendChild(serverFilter);
  serverFilterRow.appendChild(serverCount);
  const rBestJoin = checkRow("best on join", () => CFG.autoBestServer === true, (v) => (CFG.autoBestServer = v));
  rBestJoin.title = "Before each auto join, auto restart or auto reconnect, pick the active server with the lowest ping";
  const rSortPlayers = checkRow("sort by players", () => CFG.serverSortPlayers === true, (v) => {
    CFG.serverSortPlayers = v;
    refreshServerList(true);
  });
  rSortPlayers.title = "Sort the server list by players instead of ping";
  function refreshSavedServers() {
    const list = readSavedServers();
    const live = {};
    serverList(window, 1000).forEach(function (s) { live[s.label] = s; });
    if (typeof serverSavedBox.replaceChildren === "function") serverSavedBox.replaceChildren();
    else {
      serverSavedBox.children = [];
      serverSavedBox.innerHTML = "";
    }
    serverSavedBox.style.display = list.length ? "" : "none";
    list.forEach(function (s) {
      const row = node("div", "sob-srv-row");
      const b = node("button", "sob-srv");
      b.type = "button";
      const l = live[s.label];
      b.title = "Join saved server " + s.label + (l && l.sid > 0 ? " \u00b7 server #" + l.sid : "");
      b.appendChild(node("b", "", s.label));
      b.appendChild(node("span", "", l ? (l.ptm >= 0 ? l.ptm + "ms" : "\u2014") + (l.ac > 0 ? " \u00b7 " + l.ac : "") : "saved"));
      b.addEventListener("click", function () {
        const res = joinServer(s.ip, s.po);
        flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
        syncPanel();
        paint();
      });
      const x = node("button", "sob-mini", "x");
      x.type = "button";
      x.title = "Remove saved server " + s.label;
      x.addEventListener("click", function () {
        removeSavedServer(s.label);
        refreshSavedServers();
        flashSaved("saved removed");
      });
      row.appendChild(b);
      row.appendChild(x);
      serverSavedBox.appendChild(row);
    });
  }
  serverSave.addEventListener("click", function () {
    let parsed = null;
    const typed = String(serverInput.value == null ? "" : serverInput.value).trim();
    if (typed) parsed = parseServer(typed);
    if (!parsed) {
      const cur = serverLabel(window);
      if (cur) parsed = parseServer(cur);
      if (!parsed && S.forcedServer) parsed = parseServer(S.forcedServer);
    }
    if (!parsed) {
      flashSaved("no server");
      return;
    }
    if (saveServer(parsed.ip, parsed.po)) {
      serverInput.value = "";
      refreshSavedServers();
      flashSaved("server saved");
    } else {
      flashSaved("bad server");
    }
  });
  serverClearSaved.addEventListener("click", function () {
    clearSavedServers();
    refreshSavedServers();
    flashSaved("saved cleared");
  });
  serverRefresh.addEventListener("click", function () {
    flashSaved("refreshing servers");
    const asked = requestServerList(window, function (ok, n) {
      refreshServerList(true);
      flashSaved(ok ? (n ? "servers " + n : "no servers") : "refresh failed");
      syncPanel();
      paint();
    });
    if (!asked) {
      refreshServerList(true);
      const n = serverList(window, 1000).length;
      flashSaved(n ? "servers " + n : "no servers");
    }
    syncPanel();
    paint();
  });
  serverCopy.addEventListener("click", function () {
    const addr = serverCopyText(window, S.forcedServer);
    if (!addr) {
      flashSaved("no server");
      return;
    }
    copySummary(addr);
  });
  serverJoin.addEventListener("click", function () {
    const parsed = parseServer(serverInput.value);
    if (!parsed) {
      flashSaved("bad server");
      return;
    }
    const res = joinServer(parsed.ip, parsed.po);
    flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
    syncPanel();
    paint();
  });
  serverInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      serverJoin.click();
    }
  });
  serverAuto.addEventListener("click", function () {
    clearServer();
    flashSaved("server auto");
    syncPanel();
    paint();
  });
  serverBest.addEventListener("click", function () {
    const s = bestServer(window);
    if (!s) {
      flashSaved("no servers");
      return;
    }
    const res = joinServer(s.ip, s.po);
    flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
    syncPanel();
    paint();
  });
  const skinNow = node("div", "sob-skin-now", "skin \u2014");
  skinNow.title = "Current skin number";
  const skinPrevBtn = node("button", "sob-mini", "prev skin");
  skinPrevBtn.type = "button";
  skinPrevBtn.title = "Change to the previous skin; saved for the next run too";
  skinPrevBtn.addEventListener("click", function () {
    const n = skinPrev();
    flashSaved(n >= 0 ? "skin " + n : "no skin");
    syncPanel();
    paint();
  });
  const skinNextBtn = node("button", "sob-mini", "next skin");
  skinNextBtn.type = "button";
  skinNextBtn.title = "Change to the next skin; saved for the next run too";
  skinNextBtn.addEventListener("click", function () {
    const n = skinNext();
    flashSaved(n >= 0 ? "skin " + n : "no skin");
    syncPanel();
    paint();
  });
  const skinBtns = node("div", "sob-srv-row");
  skinBtns.appendChild(skinPrevBtn);
  skinBtns.appendChild(skinNextBtn);
  const skinInput = document.createElement("input");
  skinInput.type = "text";
  skinInput.className = "sob-srv-input";
  skinInput.placeholder = "skin";
  skinInput.title = "Skin number from 0 to the game max";
  const skinSetBtn = node("button", "sob-mini", "set");
  skinSetBtn.type = "button";
  skinSetBtn.title = "Set this skin number";
  skinSetBtn.addEventListener("click", function () {
    const n = skinSet(skinInput.value);
    flashSaved(n >= 0 ? "skin " + n : "bad skin");
    syncPanel();
    paint();
  });
  skinInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      skinSetBtn.click();
    }
  });
  const skinSetRow = node("div", "sob-srv-row");
  skinSetRow.appendChild(skinInput);
  skinSetRow.appendChild(skinSetBtn);
  const rSkin = checkRow("random skin", () => CFG.skinRandom === true, (v) => (CFG.skinRandom = v));
  rSkin.title = "Pick a random skin before each run";
  const subCosmetic = node("div", "sob-sub", "cosmetic");
  const cosmeticNow = node("div", "sob-skin-now", "cosmetic none");
  cosmeticNow.title = "Current cosmetic accessory";
  const cosmeticPrevBtn = node("button", "sob-mini", "prev cosmetic");
  cosmeticPrevBtn.type = "button";
  cosmeticPrevBtn.title = "Change to the previous unlocked cosmetic";
  cosmeticPrevBtn.addEventListener("click", function () {
    cosmeticPrev();
    flashSaved(cosmeticLabel());
    syncPanel();
    paint();
  });
  const cosmeticNextBtn = node("button", "sob-mini", "next cosmetic");
  cosmeticNextBtn.type = "button";
  cosmeticNextBtn.title = "Change to the next unlocked cosmetic";
  cosmeticNextBtn.addEventListener("click", function () {
    cosmeticNext();
    flashSaved(cosmeticLabel());
    syncPanel();
    paint();
  });
  const cosmeticNoneBtn = node("button", "sob-mini", "none");
  cosmeticNoneBtn.type = "button";
  cosmeticNoneBtn.title = "Remove the cosmetic accessory";
  cosmeticNoneBtn.addEventListener("click", function () {
    cosmeticClear();
    flashSaved("cosmetic none");
    syncPanel();
    paint();
  });
  const cosmeticBtns = node("div", "sob-srv-row");
  cosmeticBtns.appendChild(cosmeticPrevBtn);
  cosmeticBtns.appendChild(cosmeticNextBtn);
  cosmeticBtns.appendChild(cosmeticNoneBtn);
  const rCosmetic = checkRow("random cosmetic", () => CFG.cosmeticRandom === true, (v) => (CFG.cosmeticRandom = v));
  rCosmetic.title = "Pick a random unlocked cosmetic before each run";
  const subBg = node("div", "sob-sub", "background");
  const bgNow = node("div", "sob-skin-now", "background game");
  bgNow.title = "Current game background";
  const bgBtns = node("div", "sob-srv-row");
  const bgChoices = ["game", "black", "slate", "navy", "moss"];
  const bgBtnMap = {};
  bgChoices.forEach(function (name) {
    const b = node("button", "sob-mini", name);
    b.type = "button";
    b.title = name === "game" ? "Use the game background image" : "Paint the game background " + name;
    b.addEventListener("click", function () {
      CFG.bg = name;
      saveCfg();
      applyBackground();
      syncPanel();
      flashSaved(bgLabel(CFG.bg));
      paint();
    });
    bgBtnMap[name] = b;
    bgBtns.appendChild(b);
  });
  const bgPickRow = node("div", "sob-srv-row");
  const bgPickLabel = node("span", "sob-lab", "custom");
  bgPickLabel.title = "Pick any flat background color";
  const bgPick = document.createElement("input");
  bgPick.type = "color";
  bgPick.className = "sob-bg-color";
  bgPick.value = bgColorValue(CFG.bg) || "#000000";
  bgPick.title = "Pick any flat background color";
  bgPick.setAttribute("aria-label", "Custom background color");
  bgPick.addEventListener("input", function () {
    CFG.bg = normBg(bgPick.value);
    saveCfg();
    applyBackground();
    syncPanel();
    flashSaved(bgLabel(CFG.bg));
    paint();
  });
  bgPickRow.appendChild(bgPickLabel);
  bgPickRow.appendChild(bgPick);
  const filterNow = node("div", "sob-skin-now", "filter none");
  filterNow.title = "Game view filter: none, bright, night or warm";
  const filterBtns = node("div", "sob-srv-row");
  const filterChoices = ["none", "bright", "night", "warm"];
  const filterBtnMap = {};
  filterChoices.forEach(function (name) {
    const b = node("button", "sob-mini", name);
    b.type = "button";
    b.title = "Game view filter: " + name;
    b.addEventListener("click", function () {
      CFG.filter = normFilter(name);
      saveCfg();
      applyFilter();
      syncPanel();
      flashSaved(filterLabel(CFG.filter));
      paint();
    });
    filterBtnMap[name] = b;
    filterBtns.appendChild(b);
  });
  const rDeathZones = checkRow("death zones", () => CFG.deathZones !== false, (v) => (CFG.deathZones = v));
  rDeathZones.title = "Draw the recent death zones as dim crosses on the minimap";
  let srvAt = 0;
  let srvSig = "";
  function serverMatch(s, q) {
    const hay = (s.label + " #" + (s.sid > 0 ? s.sid : "")).toLowerCase();
    return hay.indexOf(q) >= 0;
  }
  function refreshServerList(force) {
    const t = now();
    if (!force && t - srvAt < 2000) return;
    srvAt = t;
    const all = serverList(window, 1000, CFG.serverSortPlayers === true);
    const q = String(S.srvFilter || "").trim().toLowerCase();
    const matches = q ? all.filter(function (s) { return serverMatch(s, q); }) : all;
    const list = q ? matches.slice(0, 12) : all.slice(0, 4);
    const sig = q + "|" + all.length + "|" + matches.length + "|" + list.map(function (s) { return s.label + ":" + s.ptm + ":" + s.ac + ":" + s.sid; }).join("|");
    if (!force && sig === srvSig) return;
    srvSig = sig;
    if (typeof serverBox.replaceChildren === "function") serverBox.replaceChildren();
    else {
      serverBox.children = [];
      serverBox.innerHTML = "";
    }
    if (!all.length) {
      const has = window.sos && window.sos.length;
      serverBox.appendChild(node("div", "sob-srv-now", has ? "no servers" : "server list loading"));
      serverCount.textContent = "";
      serverCount.title = "";
      refreshSavedServers();
      return;
    }
    if (!list.length) {
      serverBox.appendChild(node("div", "sob-srv-now", "no server matches"));
      serverCount.textContent = "0 of " + all.length + " servers";
      serverCount.title = "";
      refreshSavedServers();
      return;
    }
    serverCount.textContent = q
      ? matches.length + " of " + all.length + " servers"
      : all.length + (all.length === 1 ? " server" : " servers");
    serverCount.title = q && matches.length > list.length
      ? "Showing the top " + list.length + " of " + matches.length + " matches"
      : "";
    list.forEach(function (s) {
      const b = node("button", "sob-srv");
      b.type = "button";
      b.title = "Join " + s.label + (s.sid > 0 ? " \u00b7 server #" + s.sid : "") + (s.ptm >= 0 ? " \u00b7 ping " + s.ptm + " ms" : "") + (s.ac > 0 ? " \u00b7 " + s.ac + " on" : "");
      b.appendChild(node("b", "", s.label));
      b.appendChild(node("span", "", (s.ptm >= 0 ? s.ptm + "ms" : "\u2014") + (s.ac > 0 ? " \u00b7 " + s.ac : "")));
      b.addEventListener("click", function () {
        const res = joinServer(s.ip, s.po);
        flashSaved(res.ok ? (res.live ? "server set \u00b7 next join" : res.connected ? "connecting" : "server set") : (res.reason || "no server hook"));
        syncPanel();
        paint();
      });
      serverBox.appendChild(b);
    });
    refreshSavedServers();
  }
  serverFilter.addEventListener("input", function () {
    S.srvFilter = String(serverFilter.value == null ? "" : serverFilter.value);
    refreshServerList(true);
  });
  const rStats = checkRow("stats strip", () => CFG.stats, (v) => (CFG.stats = v));
  const rFull = checkRow("full auto", () => CFG.fullAuto, (v) => (CFG.fullAuto = v));
  rFull.title = "Play nonstop: start from the menu by itself, rejoin after every death with backoff, stop on the daily budget or loop cap";
  const sLoopCap = slider("loop cap", 0, 50, 1, () => CFG.fullAutoMaxLoops, (v) => (CFG.fullAutoMaxLoops = Math.round(v)), (v) => loopCapLabel(v));
  sLoopCap.title = "Stop full auto after this many runs in one page load; 0 means no cap";
  const rTilt = checkRow("tilt guard", () => CFG.tiltGuard !== false, (v) => (CFG.tiltGuard = v));
  rTilt.title = "Stop full auto after a streak of short runs (wall or enemy deaths under the short-run length); start clears it";
  const sTiltMax = slider("tilt limit", 2, 12, 1, () => CFG.tiltMax, (v) => (CFG.tiltMax = Math.round(v)), (v) => tiltLabel(v));
  sTiltMax.title = "How many short runs in a row stop full auto; a run at or above the short-run length resets the streak";
  const rJoin = checkRow("auto join", () => CFG.autoJoin, (v) => (CFG.autoJoin = v));
  rJoin.title = "After a death, press Play Again once after a short random wait";
  const sJoinWait = slider("join wait", 1.5, 10, 0.1, () => CFG.joinMaxMs / 1000, (v) => { CFG.joinMaxMs = Math.round(v * 1000); CFG.joinMinMs = Math.round(v * 1000 * 0.37); }, (v) => v.toFixed(1) + " s");
  sJoinWait.title = "Longest wait before auto join presses play on the menu; the short wait is about a third of it";
  const rHud = checkRow("hud", () => CFG.hud !== false, (v) => (CFG.hud = v));
  rHud.title = "Show the HUD: state, size, sparkline, radar, minimap and gauges";
  const rRadar = checkRow("radar", () => CFG.radar, (v) => (CFG.radar = v));
  rRadar.title = "Threat radar in the HUD: you in the centre, enemies and food around you";
  const rMinimap = checkRow("minimap", () => CFG.minimap !== false, (v) => (CFG.minimap = v));
  rMinimap.title = "Arena minimap in the HUD: wall circle, you, enemies and food";
  const rRestart = checkRow("auto restart", () => CFG.autoRestart !== false, (v) => (CFG.autoRestart = v));
  rRestart.title = "After a run ends, press Play Again after a random 0.8-2.2 s wait";
  const rReconnect = checkRow("auto reconnect", () => CFG.autoReconnect !== false, (v) => {
    CFG.autoReconnect = v;
    if (v) {
      S.reconnectGaveUp = false;
      S.reconnectTries = 0;
      S.reconnectWindowAt = 0;
    }
  });
  rReconnect.title = "When the game socket drops while live, call the game connect() again after a short wait";
  const rChampion = checkRow("champion continue", () => CFG.autoChampion !== false, (v) => (CFG.autoChampion = v));
  rChampion.title = "When you are the new champion, press Save Message after a short wait so the loop keeps going";
  const rStopChamp = checkRow("stop at champion", () => CFG.stopChampion === true, (v) => (CFG.stopChampion = v));
  rStopChamp.title = "Stop the autopilot when you are the new champion instead of pressing Save Message";
  const rChampionMsg = node("div", "sob-champ-msg");
  const champMsgLab = node("div", "sob-champ-lab", "champion message");
  const champMsgRow = node("div", "sob-champ-row");
  const champMsgInput = document.createElement("input");
  champMsgInput.type = "text";
  champMsgInput.className = "sob-champ-input";
  champMsgInput.placeholder = "save message";
  champMsgInput.maxLength = 140;
  champMsgInput.title = "Short message sent with Save Message when you win (140 chars)";
  champMsgInput.setAttribute("aria-label", "Champion message");
  champMsgInput.value = CFG.championMsg || "";
  const champMsgSet = node("button", "sob-mini", "save message");
  champMsgSet.type = "button";
  champMsgSet.title = "Save this champion message";
  const champMsgClear = node("button", "sob-mini", "clear message");
  champMsgClear.type = "button";
  champMsgClear.title = "Clear the champion message";
  champMsgRow.appendChild(champMsgInput);
  champMsgRow.appendChild(champMsgSet);
  champMsgRow.appendChild(champMsgClear);
  rChampionMsg.appendChild(champMsgLab);
  rChampionMsg.appendChild(champMsgRow);
  champMsgSet.addEventListener("click", function () {
    CFG.championMsg = normChampionMsg(champMsgInput.value);
    champMsgInput.value = CFG.championMsg;
    saveCfg();
    flashSaved(CFG.championMsg ? "champion message saved" : "champion message cleared");
  });
  champMsgClear.addEventListener("click", function () {
    CFG.championMsg = "";
    champMsgInput.value = "";
    saveCfg();
    flashSaved("champion message cleared");
  });
  champMsgInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      champMsgSet.click();
    }
  });
  const rBg = checkRow("background play", () => CFG.bgPlay !== false, (v) => {
    CFG.bgPlay = v;
    if (!v) stopBg();
    else if (document.hidden) startBg();
  });
  rBg.title = "Keep the game and the bot running when the tab is hidden: a worker pumps the game loop";
  const rAwake = checkRow("keep awake", () => CFG.keepAwake === true, (v) => {
    CFG.keepAwake = v;
    wakeDenied = false;
    syncWake();
  });
  rAwake.title = "Ask the browser to keep the screen on while the bot runs (needs HTTPS)";
  const rWarn = checkRow("danger alert", () => CFG.warnAlert, (v) => (CFG.warnAlert = v));
  rWarn.title = "Show a HUD badge and radar ring when the nearest enemy head is inside the danger distance";
  const rSessGoal = checkRow("session goal", () => CFG.sessionGoal, (v) => { CFG.sessionGoal = v; resetGoalState(); });
  rSessGoal.title = "Alert once when this session reaches the length or time goal";
  const rStopGoal = checkRow("stop at goal", () => CFG.stopAtGoal === true, (v) => (CFG.stopAtGoal = v));
  rStopGoal.title = "Stop the autopilot when the session goal is reached; start or reset goal to go again";
  const rEdge = checkRow("edge guard", () => CFG.edgeGuard, (v) => (CFG.edgeGuard = v));
  rEdge.title = "Near the arena wall the autopilot turns straight inward and stops boosting";
  const rLag = checkRow("lag guard", () => CFG.lagGuard, (v) => (CFG.lagGuard = v));
  rLag.title = "When the frame rate drops below " + CFG.lagMinFps + " fps, boost stops and the safety margin grows; after " + (CFG.lagHoldMs / 1000).toFixed(1) + " s the input rate backs off x" + CFG.lagBackoffFactor;
  const rLow = checkRow("low graphics", () => CFG.lowGraphics === true, (v) => {
    CFG.lowGraphics = v;
    applyLowGraphics(v, true);
  });
  rLow.title = "Use the game's own low quality mode to raise fps";
  const rAutoLow = checkRow("auto low graphics", () => CFG.autoLowGraphics === true, (v) => (CFG.autoLowGraphics = v));
  rAutoLow.title = "Turn low graphics on when the frame rate stays below " + CFG.lagMinFps + " fps for " + (CFG.lagHoldMs / 1000).toFixed(1) + " s";
  const rNet = checkRow("net guard", () => CFG.netGuard !== false, (v) => (CFG.netGuard = v));
  rNet.title = "When game data stops arriving for 0.25 s, keep more distance, stop boost and skip hunts for 15 s";
  const rStuck = checkRow("anti-stuck", () => CFG.antiStuck, (v) => (CFG.antiStuck = v));
  rStuck.title = "No net progress for " + (CFG.stuckMs / 1000).toFixed(1) + " s: hold an escape heading for " + (CFG.stuckHoldMs / 1000).toFixed(1) + " s and stop boosting";
  const rCluster = checkRow("food cluster", () => CFG.clusterFeed, (v) => (CFG.clusterFeed = v));
  rCluster.title = "Steer toward the side with the densest food instead of single dots";
  const rShield = checkRow("spawn shield", () => CFG.spawnShield, (v) => (CFG.spawnShield = v));
  rShield.title = "For the first 1.8 s after a respawn, keep open water from the nearest enemy head";

  const runSec = node("div", "sob-sec", "session");
  const runClear = node("button", "sob-mini", "reset runs");
  runClear.type = "button";
  runClear.title = "Clear the run count, the last run and the best run";
  runSec.appendChild(runClear);
  const runBox = node("div", "sob-runs");
  function runCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    runBox.appendChild(cell);
    return b;
  }
  const runCount = runCell("runs");
  const runLast = runCell("last");
  const runBest = runCell("best");
  const runKills = runCell("kills");
  runKills.parentNode.title = "Enemies that crashed into your body this page load";
  const runRate = node("div", "sob-rate");
  runRate.title = "Score rate of the last run: length over time. K/hh is K per half hour";
  const runRateVal = node("b", "sob-rate-val", "rate \u2014");
  runRate.appendChild(runRateVal);
  const runSurvive = node("div", "sob-survive");
  runSurvive.title = "Longest run time and mean run length from the last saved runs";
  const runSurviveVal = node("b", "sob-survive-val", "best time \u2014 \u00b7 avg length \u2014");
  runSurvive.appendChild(runSurviveVal);
  const runKpm = node("div", "sob-kpm");
  runKpm.title = "Kills per minute this session: kills over the elapsed session time";
  const runKpmVal = node("b", "sob-kpm-val", "kills \u2014");
  runKpm.appendChild(runKpmVal);
  const runBoost = node("div", "sob-kpm sob-boost");
  runBoost.title = "Boost budget: time spent boosting in the rolling window against the duty cap";
  const runBoostVal = node("b", "sob-boost-val", "boost \u2014");
  runBoost.appendChild(runBoostVal);
  const runLoop = node("div", "sob-kpm sob-loop");
  runLoop.title = "Endless loop: rejoin count and what the bot is doing now";
  const runLoopVal = node("b", "sob-loop-val", "loop 0 \u00b7 off");
  runLoop.appendChild(runLoopVal);
  const runFps = node("div", "sob-kpm sob-fpsrow");
  runFps.title = "Live frame rate from requestAnimationFrame and the sustained-low lag guard";
  const runFpsVal = node("b", "sob-fpsrow-val", "fps \u2014 \u00b7 waiting");
  runFps.appendChild(runFpsVal);
  const runTilt = node("div", "sob-kpm sob-tilt");
  runTilt.title = "Tilt guard: short runs in a row against the limit; at the limit full auto stops";
  const runTiltVal = node("b", "sob-tilt-val", "tilt \u2014");
  runTilt.appendChild(runTiltVal);
  const runPace = node("div", "sob-kpm sob-pace");
  runPace.title = "Current run length against the best saved run at the same time";
  const runPaceVal = node("b", "sob-pace-val", "pace \u2014");
  runPace.appendChild(runPaceVal);
  const runBudget = node("div", "sob-kpm sob-budget");
  runBudget.title = "Daily play budget left today; the autopilot stops when it runs out";
  const runBudgetVal = node("b", "sob-budget-val", "budget \u2014");
  runBudget.appendChild(runBudgetVal);
  const sessCard = node("div", "sob-sesscard");
  sessCard.title = "Session summary: runs, best run, time on this page, kills, mean length, session peak length, loop count, average time per run and the change against the previous run";
  const sessCardVal = node("b", "sob-sesscard-val", "session \u2014");
  sessCard.appendChild(sessCardVal);
  const sessCopy = node("button", "sob-mini sob-sesscopy", "copy");
  sessCopy.type = "button";
  sessCopy.title = "Copy this session summary as one line for the clipboard";
  sessCard.appendChild(sessCopy);
  sessCopy.addEventListener("click", function () {
    const line = sessionClipText(sessionSummary(S.runsLog, S, Date.now()));
    if (!line) {
      flashSaved("no session to copy");
      return;
    }
    copySummary(line);
  });
  runClear.addEventListener("click", function () {
    S.runs = 0;
    S.lastRun = 0;
    S.bestRun = 0;
    S.lastRunMs = 0;
    S.killSession = 0;
    S.goalKillBase = 0;
    paint();
    flashSaved();
  });

  const lbSec = node("div", "sob-sec", "leaderboard");
  const lbBox = node("div", "sob-lb");
  const lbLine = node("div", "sob-lb-line", "leaderboard \u2014 no data");
  lbLine.title = "Live top players from the game leaderboard";
  let lbSig = "";

  // Lifetime totals and the last ten runs survive reloads; the session cells
  // above stay per page load, these two cards are the long memory.
  const lifeSec = node("div", "sob-sec", "lifetime");
  const lifeClear = node("button", "sob-mini", "reset lifetime");
  lifeClear.type = "button";
  lifeClear.title = "Clear the lifetime best, total runs and total play time";
  lifeSec.appendChild(lifeClear);
  const lifeBox = node("div", "sob-life");
  function lifeCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    lifeBox.appendChild(cell);
    return b;
  }
  const lifeBest = lifeCell("best ever");
  const lifeRuns = lifeCell("total runs");
  const lifeTime = lifeCell("played");
  const lifeKills = lifeCell("kills");
  lifeKills.parentNode.title = "Enemies that crashed into your body across page loads";
  const lifeChamp = node("div", "sob-champ-line", "champion wins \u2014");
  lifeChamp.title = "Champion screens seen across page loads";
  lifeSec.appendChild(lifeChamp);
  lifeClear.addEventListener("click", function () {
    S.life = emptyLife();
    writeLife();
    S.pace = null;
    writePace(null);
    S.champ = emptyChamp();
    writeChamp();
    paint();
    flashSaved();
  });

  const histSec = node("div", "sob-sec", "run history");
  const histClear = node("button", "sob-mini", "clear history");
  histClear.type = "button";
  histClear.title = "Clear the last runs kept across reloads";
  histSec.appendChild(histClear);
  const histCsv = node("button", "sob-mini", "export csv");
  histCsv.type = "button";
  histCsv.title = "Download the saved runs as CSV: cause, time, length, peak, duration";
  histSec.appendChild(histCsv);
  histCsv.addEventListener("click", function () {
    const ok = downloadText("slither-runs-" + dayKey() + ".csv", runsCsv(S.runsLog), "text/csv");
    flashSaved(ok ? "exported" : "no export");
  });
  const histBars = node("div", "sob-runbars");
  const histLine = node("div", "sob-runline", "last \u2014");
  const histBox = node("div", "sob-hist");
  const histFilters = node("div", "sob-filters");
  const histFilterDefs = ["all", "wall", "enemy", "menu"];
  let histFilter = "all";
  const histFilterBtns = [];
  histFilterDefs.forEach(function (name) {
    const b = node("button", "sob-filter" + (name === "all" ? " on" : ""), name);
    b.type = "button";
    b.setAttribute("data-filter", name);
    b.setAttribute("aria-pressed", name === "all" ? "true" : "false");
    b.title = name === "all" ? "Show every saved run" : "Show only runs ended by " + name;
    b.addEventListener("click", function () {
      histFilter = name;
      paintHist();
    });
    histFilters.appendChild(b);
    histFilterBtns.push({ name: name, btn: b });
  });

  // Insights card: aggregate of the saved runs and an export of the same data.
  const insSec = node("div", "sob-sec", "insights");
  const insJson = node("button", "sob-mini", "export json");
  insJson.type = "button";
  insJson.title = "Download the saved lifetime, daily totals and runs as JSON";
  insSec.appendChild(insJson);
  const insCopy = node("button", "sob-mini", "copy summary");
  insCopy.type = "button";
  insCopy.title = "Copy a one-line summary of your saved stats";
  insSec.appendChild(insCopy);
  const insDays = node("button", "sob-mini", "export days");
  insDays.type = "button";
  insDays.title = "Download the saved daily totals as CSV: date, runs, best, time, kills and last run";
  insSec.appendChild(insDays);
  insCopy.addEventListener("click", function () {
    copySummary(statsLine(S.runsLog, S.life, S.daily, Date.now()));
  });
  const insBox = node("div", "sob-insight");
  function insCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "—");
    cell.appendChild(b);
    insBox.appendChild(cell);
    return b;
  }
  const insAvgLen = insCell("avg length");
  const insAvgTime = insCell("avg time");
  const insTrend = insCell("trend");
  const insFocus = node("div", "sob-focus", "focus —");
  insFocus.title = "What ends most of your saved runs, with the setting to adjust";
  // Weekly recap card: the saved daily totals of the last seven local days.
  const weekSec = node("div", "sob-sec", "weekly recap");
  const weekCopy = node("button", "sob-mini", "copy recap");
  weekCopy.type = "button";
  weekCopy.title = "Copy a one-line recap of the last seven days";
  weekSec.appendChild(weekCopy);
  const weekBox = node("div", "sob-week");
  function weekCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    weekBox.appendChild(cell);
    return b;
  }
  const weekPlayed = weekCell("days");
  const weekRuns = weekCell("runs");
  const weekBest = weekCell("best day");
  const weekStreak = weekCell("streak");
  const weekLine = node("div", "sob-focus sob-week-line", "week \u2014");
  weekLine.title = "Last seven local days from the saved daily totals";
  const weekKills = node("div", "sob-focus sob-week-kills", "week kills 0");
  weekKills.title = "Kills in the last seven local days from the saved daily totals";
  const weekDeltaChip = node("span", "sob-week-delta flat");
  weekDeltaChip.title = "Runs, time and best length this week against the seven local days before";
  const weekDeltaArrow = node("span", "sob-delta-arrow", "\u2192");
  weekDeltaChip.appendChild(weekDeltaArrow);
  const weekDeltaText = node("span", "sob-delta-text", "vs last week \u2014 no earlier week yet");
  weekDeltaChip.appendChild(weekDeltaText);
  weekCopy.addEventListener("click", function () {
    copySummary(weekRecapLine(weekRecap(S.daily, dayStamp(Date.now()))));
  });
  insJson.addEventListener("click", function () {
    const ok = downloadText("slither-stats-" + dayKey() + ".json", statsJson(S.runsLog, S.life, S.daily, Date.now()), "application/json");
    flashSaved(ok ? "exported" : "no export");
  });
  insDays.addEventListener("click", function () {
    const ok = downloadText("slither-days-" + dayKey() + ".csv", daysCsv(S.daily), "text/csv");
    flashSaved(ok ? "exported" : "no export");
  });

  // 6.31.0: records card over the saved runs: how many times a run beat every
  // run saved before it, the last record's length and jump over the average,
  // how many runs came since and the longest gap between two records.
  const recSec = node("div", "sob-sec", "records");
  const recBox = node("div", "sob-records");
  function recCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    recBox.appendChild(cell);
    return b;
  }
  const recCount = recCell("records");
  const recLast = recCell("last best");
  const recSince = recCell("since");
  const recGap = recCell("longest gap");
  const recLine = node("div", "sob-focus sob-records-line", "records \u2014 no new best yet");
  recLine.title = "Runs that beat every saved run before them (last ten saved runs)";
  const recBars = node("div", "sob-runbars sob-recbars");
  const last14Strip = node("div", "sob-lastbars");
  const last14Line = node("div", "sob-focus sob-last14-line", "last 14 days \u2014 no runs");
  last14Line.title = "Best run per day over the last fourteen days (bars: best, hover for day and runs)";

  // Health card: measured frame rate and local probe latency, no invented numbers.
  const healthSec = node("div", "sob-sec", "health");
  const healthReset = node("button", "sob-mini", "reset health");
  healthReset.type = "button";
  healthReset.title = "Clear the rolling frame-rate and ping samples";
  healthSec.appendChild(healthReset);
  const healthBox = node("div", "sob-health");
  function healthCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    healthBox.appendChild(cell);
    return b;
  }
  // Steer trace card: why the last plan picked its heading, how many candidates
  // were scored or rejected, and the recent reason mix. All local and honest.
  const traceSec = node("div", "sob-sec", "steer trace");
  const traceReset = node("button", "sob-mini", "reset trace");
  traceReset.type = "button";
  traceReset.title = "Clear the recent steering decision mix";
  traceSec.appendChild(traceReset);
  const traceBox = node("div", "sob-trace");
  const traceWhy = node("div", "sob-trace-why", "why \u2014");
  const traceMixLine = node("div", "sob-trace-mix", "recent \u2014");
  function traceCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "\u2014");
    cell.appendChild(b);
    traceBox.appendChild(cell);
    return b;
  }
  const trMargin = traceCell("margin");
  const trDanger = traceCell("danger");
  const trScored = traceCell("scored");
  const trReward = traceCell("reward");
  traceReset.addEventListener("click", function () {
    resetTrace();
    paintTrace();
    flashSaved();
  });
  const hFpsAvg = healthCell("fps avg");
  const hFpsMin = healthCell("fps min");
  const hPingAvg = healthCell("ping avg");
  const hPingMax = healthCell("ping max");
  const healthLine = node("div", "sob-hstatus", "health waiting");
  healthReset.addEventListener("click", function () {
    S.fpsLog = [];
    S.pingLog = [];
    S.pingMiss = 0;
    S.pingTries = 0;
    paintHealth();
    flashSaved();
  });
  histClear.addEventListener("click", function () {
    S.runsLog = [];
    histFilter = "all";
    writeRuns();
    paint();
    flashSaved();
  });
  // Death causes across every saved run: which wall, enemy or menu ends the
  // most lives. Lifetime totals keep the numbers; this line explains them.
  const lifeCauses = node("div", "sob-causes", "causes \u2014");
  lifeCauses.title = "Lifetime runs by what ended them: wall, enemy or menu";

  // Today card: three saved goals with flat bars and seven real daily columns.
  const daySec = node("div", "sob-sec", "today");
  const dayReset = node("button", "sob-mini", "reset today");
  dayReset.type = "button";
  dayReset.title = "Clear today's runs, best and play time from the daily card";
  daySec.appendChild(dayReset);
  const goalsBox = node("div", "sob-goals");
  function goalRow(name, parent) {
    const el = node("div", "sob-goal");
    el.setAttribute("data-goal", name);
    const label = node("i", "", name);
    const value = node("b", "", "0");
    const track = node("span", "sob-track");
    const fill = node("em", "");
    track.appendChild(fill);
    el.appendChild(label);
    el.appendChild(track);
    el.appendChild(value);
    (parent || goalsBox).appendChild(el);
    return { el: el, value: value, fill: fill };
  }
  const goalRunsRow = goalRow("runs");
  const goalBestRow = goalRow("best");
  const goalMinRow = goalRow("play");
  // Daily kills goal: its own small box under the three goal rows, so the
  // pinned three-row goals box keeps its shape.
  const goalKillsBox = node("div", "sob-goals sob-goals-kills");
  goalKillsBox.title = "Daily kills goal: kills today against the daily kills slider";
  const goalKillsRow = goalRow("kills", goalKillsBox);
  const dayKills = node("div", "sob-daykills", "today kills 0");
  dayKills.title = "Kills today and kills per minute of play today";
  const dayBars = node("div", "sob-bars");
  dayBars.title = "Last seven days by local date: bar height is runs against the daily runs goal";
  const dayCols = [];
  for (let i = 0; i < 7; i += 1) {
    const col = node("span", "sob-bday");
    const bar = node("em", "");
    const lab = node("u", "", "");
    col.appendChild(bar);
    col.appendChild(lab);
    dayBars.appendChild(col);
    dayCols.push({ col: col, bar: bar, lab: lab });
  }
  dayReset.addEventListener("click", function () {
    const d = readDaily();
    delete d.days[dayStamp(Date.now())];
    S.daily = d;
    writeDaily();
    paintDaily();
    paint();
    flashSaved();
  });

  // Session goal card: time or length target with editable number input.
  const sessGoalSec = node("div", "sob-sec", "session goal");
  const sessGoalReset = node("button", "sob-mini", "reset goal");
  sessGoalReset.type = "button";
  sessGoalReset.title = "Clear progress and arm the session goal again";
  sessGoalSec.appendChild(sessGoalReset);
  const sessGoalBox = node("div", "sob-sgoal");
  sessGoalBox.setAttribute("data-mode", CFG.goalMode === "time" ? "time" : CFG.goalMode === "kills" ? "kills" : "length");
  sessGoalBox.setAttribute("data-current", "0");
  sessGoalBox.setAttribute("data-target", "5000");
  sessGoalBox.setAttribute("data-progress", "0");
  sessGoalBox.setAttribute("data-reached", "false");
  const sessGoalTop = node("div", "sob-sgoal-top");
  const sessGoalModes = node("div", "sob-sgoal-modes");
  const sessGoalModeBtns = {};
  ["length", "time", "kills"].forEach(function (mode) {
    const b = node("button", "sob-sgoal-mode", mode);
    b.type = "button";
    b.setAttribute("data-mode", mode);
    b.setAttribute("aria-pressed", "false");
    b.title = mode === "time" ? "Session goal measured in minutes" : mode === "kills" ? "Session goal measured in kills this session" : "Session goal measured in peak length";
    b.addEventListener("click", function () {
      if (CFG.goalMode === mode) return;
      CFG.goalMode = mode;
      CFG.preset = "custom";
      saveCfg();
      resetGoalState();
      syncPanel();
      flashSaved();
      paint();
    });
    sessGoalModes.appendChild(b);
    sessGoalModeBtns[mode] = b;
  });
  sessGoalTop.appendChild(sessGoalModes);
  const sessGoalEdit = node("label", "sob-sgoal-edit");
  const sessGoalInput = document.createElement("input");
  sessGoalInput.type = "number";
  sessGoalInput.className = "sob-sgoal-input";
  sessGoalInput.setAttribute("aria-label", "Session goal target");
  sessGoalInput.value = String(CFG.goalMode === "time" ? CFG.goalTimeMin : CFG.goalMode === "kills" ? CFG.goalKills : CFG.goalLen);
  function applyGoalInput() {
    const raw = parseFloat(sessGoalInput.value);
    if (CFG.goalMode === "time") {
      CFG.goalTimeMin = clamp(Number.isFinite(raw) ? Math.round(raw) : DEFAULTS.goalTimeMin, 1, 240);
    } else if (CFG.goalMode === "kills") {
      CFG.goalKills = clamp(Number.isFinite(raw) ? Math.round(raw) : DEFAULTS.goalKills, 1, 50);
    } else {
      CFG.goalLen = Math.round(clamp(Number.isFinite(raw) ? raw : DEFAULTS.goalLen, 500, 100000) / 100) * 100;
    }
    CFG.preset = "custom";
    saveCfg();
    resetGoalState();
    syncPanel();
    flashSaved();
    paint();
  }
  sessGoalInput.addEventListener("change", applyGoalInput);
  sessGoalInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      applyGoalInput();
    }
  });
  const sessGoalUnit = node("span", "sob-sgoal-unit", "length");
  sessGoalEdit.appendChild(sessGoalInput);
  sessGoalEdit.appendChild(sessGoalUnit);
  sessGoalTop.appendChild(sessGoalEdit);
  const sessGoalRowEl = node("div", "sob-sgoal-row");
  const sessGoalTrack = node("span", "sob-track");
  const sessGoalFill = node("em", "");
  sessGoalTrack.appendChild(sessGoalFill);
  const sessGoalVal = node("b", "sob-sgoal-val", "0 / 5,000");
  sessGoalRowEl.appendChild(sessGoalTrack);
  sessGoalRowEl.appendChild(sessGoalVal);
  const sessGoalNote = node("div", "sob-sgoal-note", "one alert per goal \u00b7 resets on reload");
  const sessGoalEta = node("div", "sob-sgoal-eta", "eta \u2014");
  const sessGoalHist = node("div", "sob-sgoal-hist", "done 0");
  sessGoalBox.appendChild(sessGoalTop);
  sessGoalBox.appendChild(sessGoalRowEl);
  sessGoalBox.appendChild(sessGoalEta);
  sessGoalBox.appendChild(sessGoalHist);
  sessGoalBox.appendChild(sessGoalNote);
  sessGoalReset.addEventListener("click", function () {
    resetGoalState();
    syncPanel();
    flashSaved();
    paint();
  });

  const tuneSec = node("div", "sob-sec", "tuning");
  const sCaution = slider("careful", 0.6, 1.7, 0.05, () => CFG.caution, (v) => (CFG.caution = v), (v) => v.toFixed(2));
  const sLook = slider("look ahead", 300, 800, 20, () => CFG.horizonMs, (v) => (CFG.horizonMs = v), (v) => v + " ms");
  const sWakeWait = slider("wake wait", 0.4, 1.8, 0.1, () => CFG.human.respawnMax / 1000, (v) => { CFG.human.respawnMax = Math.round(v * 1000); CFG.human.respawnMin = Math.max(100, Math.round(v * 1000 * 0.22)); }, (v) => v.toFixed(1) + " s");
  sWakeWait.title = "Longest wait after spawn before the bot starts to move; the short wait is about a fifth of it";
  const sTurn = slider("turn cost", 0.5, 6, 0.1, () => CFG.turnW, (v) => (CFG.turnW = v), (v) => v.toFixed(1));
  const sClear = slider("clearance", 0, 240, 1, () => CFG.padExtra, (v) => (CFG.padExtra = v), (v) => "+" + Math.round(v) + " px");
  sClear.title = "Extra pad around the head in the body and wall model; the turn radius still wins when it is larger";
  const sZoom = slider("zoom", 0.5, 1.5, 0.05, () => CFG.zoom, (v) => (CFG.zoom = v), (v) => v.toFixed(2) + "x", true);
  sZoom.title = "Game view zoom: 1.00x is the game default; lower sees more, higher sees closer";
  const sUiScale = slider("ui scale", 0.8, 1.4, 0.05, () => CFG.uiScale, (v) => (CFG.uiScale = v), (v) => v.toFixed(2) + "x", true);
  sUiScale.title = "Scale the panel, HUD and stats strip: 1.00x is normal; lower fits small screens";
  const sMinimapSize = slider("minimap size", 100, 220, 10, () => CFG.minimapSize, (v) => (CFG.minimapSize = Math.round(v)), (v) => Math.round(v) + " px", true);
  sMinimapSize.title = "Minimap size in pixels: 140 is the default; bigger shows more detail";
  const sRadarRange = slider("radar range", 400, 1800, 100, () => CFG.senseRadius, (v) => (CFG.senseRadius = Math.round(v)), (v) => Math.round(v) + " px");
  sRadarRange.title = "Radar span and food sense range in pixels: bigger sees more, smaller sees closer";
  const rWheel = checkRow("wheel zoom", () => CFG.wheelZoom !== false, (v) => (CFG.wheelZoom = v));
  rWheel.title = "Use the mouse wheel over the game to change the view zoom; z / x / c also work";
  const rSmooth = checkRow("smooth zoom", () => CFG.smoothZoom !== false, (v) => (CFG.smoothZoom = v));
  rSmooth.title = "Glide the zoom to the new level instead of jumping";
  const zoomReset = node("button", "sob-mini", "reset zoom");
  zoomReset.type = "button";
  zoomReset.title = "Set the view zoom back to 1.00x";
  zoomReset.addEventListener("click", function () {
    resetZoom();
  });
  tuneSec.appendChild(zoomReset);
  const sBoostGap = slider("boost gap", 100, 600, 10, () => CFG.boostSafe, (v) => (CFG.boostSafe = v), (v) => Math.round(v) + " px");
  sBoostGap.title = "Nearest enemy head distance below which boost guard holds a boost back";
  const sBoostDuty = slider("boost duty", 5, 100, 1, () => CFG.boostDuty * 100, (v) => (CFG.boostDuty = v / 100), (v) => Math.round(v) + "%");
  sBoostDuty.title = "Share of the boost window the boost may run";
  const sBoostMin = slider("boost min size", 0, 2000, 10, () => CFG.boostMinSize, (v) => (CFG.boostMinSize = v), (v) => commas(Math.round(v)));
  sBoostMin.title = "Smallest length that may boost";
  const sSoundVol = slider("cue volume", 0, 100, 5, () => CFG.soundVol * 100, (v) => (CFG.soundVol = v / 100), (v) => Math.round(v) + "%");
  sSoundVol.title = "Volume of the sound cues";
  const sWarn = slider("danger distance", 100, 600, 10, () => CFG.warnDist, (v) => (CFG.warnDist = v), (v) => Math.round(v) + " px");
  sWarn.title = "Nearest enemy head distance that turns on the danger badge, radar ring and diagnostics pill";
  const sGoalRuns = slider("daily runs", 1, 50, 1, () => CFG.goalRuns, (v) => (CFG.goalRuns = v), (v) => String(Math.round(v)));
  const sGoalBest = slider("daily best", 1000, 100000, 1000, () => CFG.goalBest, (v) => (CFG.goalBest = v), (v) => commas(v));
  const sGoalMin = slider("daily minutes", 5, 240, 5, () => CFG.goalMin, (v) => (CFG.goalMin = v), (v) => Math.round(v) + "m");
  const sGoalDayKills = slider("daily kills", 1, 50, 1, () => CFG.goalDayKills, (v) => (CFG.goalDayKills = Math.round(v)), (v) => String(Math.round(v)));
  sGoalDayKills.title = "Kills today that fill the daily kills goal bar";
  const sDayBudget = slider("daily budget", 0, 240, 1, () => dailyBudgetMin(), (v) => setDailyBudget(v), (v) => (v > 0 ? Math.round(v) + "m" : "auto"));
  sDayBudget.title = "Play time limit for today in minutes; the bot stops when it runs out. Auto picks a random limit between 55 and 140 minutes";

  const rCircle = checkRow("circle prey", () => CFG.encircle, (v) => (CFG.encircle = v));
  const sKill = slider("kill weight", 0, 40, 1, () => CFG.killW, (v) => (CFG.killW = v), (v) => String(Math.round(v)));
  const sHot = slider("hotspot", 0, 50, 1, () => CFG.hotW, (v) => (CFG.hotW = v), (v) => String(Math.round(v)));

  const resetBtn = node("button", "sob-btn ghost", "reset defaults");
  resetBtn.type = "button";
  resetBtn.style.marginTop = "10px";
  resetBtn.style.width = "calc(50% - 5px)";
  const resetPanel = node("button", "sob-btn ghost", "reset panel");
  resetPanel.type = "button";
  resetPanel.title = "Dock the panel back to the top right corner";
  resetPanel.style.marginTop = "10px";
  resetPanel.style.width = "calc(50% - 5px)";
  resetPanel.style.marginLeft = "10px";

  // Config card: export writes the settings JSON into the box (and tries the
  // clipboard), import applies whatever JSON sits in the box.
  const cfgSec = node("div", "sob-sec", "config");
  const cfgExport = node("button", "sob-mini", "export");
  cfgExport.type = "button";
  cfgExport.title = "Show the current settings as JSON and try to copy them";
  const cfgImport = node("button", "sob-mini", "import");
  cfgImport.type = "button";
  cfgImport.title = "Load the settings or backup JSON in the box";
  const cfgDownload = node("button", "sob-mini", "download");
  cfgDownload.type = "button";
  cfgDownload.title = "Save the settings as a slither-config.json file";
  const cfgBackup = node("button", "sob-mini", "backup");
  cfgBackup.type = "button";
  cfgBackup.title = "Save all data as a slither-backup.json file: settings, runs, daily totals, names and servers";
  const cfgRestore = node("button", "sob-mini", "restore");
  cfgRestore.type = "button";
  cfgRestore.title = "Load the backup JSON in the box and put all data back";
  const cfgLoad = node("button", "sob-mini", "load file");
  cfgLoad.type = "button";
  cfgLoad.title = "Read a config or backup JSON file into the box";
  const cfgFile = document.createElement("input");
  cfgFile.type = "file";
  cfgFile.className = "sob-file";
  cfgFile.accept = ".json,application/json";
  cfgFile.style.display = "none";
  cfgFile.setAttribute("aria-label", "Load config or backup file");
  const cfgRow = node("div", "sob-cfg-row");
  cfgRow.appendChild(cfgBackup);
  cfgRow.appendChild(cfgRestore);
  cfgRow.appendChild(cfgLoad);
  cfgSec.appendChild(cfgExport);
  cfgSec.appendChild(cfgImport);
  cfgSec.appendChild(cfgDownload);
  cfgSec.appendChild(cfgRow);
  cfgSec.appendChild(cfgFile);
  const cfgIo = document.createElement("textarea");
  cfgIo.className = "sob-io";
  cfgIo.rows = 3;
  cfgIo.spellcheck = false;
  cfgIo.placeholder = "config or backup json";
  cfgIo.setAttribute("aria-label", "Config JSON");
  let restoreArmed = false;
  let restoreTimer = 0;
  function disarmRestore() {
    restoreArmed = false;
    cfgRestore.textContent = "restore";
    cfgRestore.className = "sob-mini";
    clearTimeout(restoreTimer);
  }
  function armRestore() {
    restoreArmed = true;
    cfgRestore.textContent = "press again";
    cfgRestore.className = "sob-mini on";
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(disarmRestore, 4000);
  }
  function loadFileText(text) {
    const raw = String(text == null ? "" : text).trim();
    if (!raw) return "bad file";
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return "bad file";
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "bad file";
    cfgIo.value = raw;
    if (isBackup(parsed)) {
      armRestore();
      return "file loaded \u00b7 press restore";
    }
    disarmRestore();
    return "file loaded \u00b7 press import";
  }
  cfgIo.addEventListener("input", function () {
    if (restoreArmed) disarmRestore();
  });
  cfgExport.addEventListener("click", function () {
    cfgIo.value = exportCfg();
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(cfgIo.value).catch(function () {});
      }
    } catch (e) {}
    flashSaved("copied");
  });
  cfgImport.addEventListener("click", function () {
    let parsed = null;
    try {
      parsed = JSON.parse(cfgIo.value);
    } catch (e) {}
    if (isBackup(parsed)) {
      flashSaved("use restore");
      return;
    }
    if (importCfg(cfgIo.value)) {
      pickOpen = false;
      syncPanel();
      panelTab = normTab(CFG.tab);
      applyTheme();
      applyVisibility();
      clearSearch();
      paint();
      flashSaved("saved");
    } else {
      flashSaved("bad config");
    }
  });
  cfgDownload.addEventListener("click", function () {
    const ok = downloadText("slither-config.json", exportCfg(), "application/json");
    flashSaved(ok ? "config saved" : "no download");
  });
  cfgBackup.addEventListener("click", function () {
    disarmRestore();
    cfgIo.value = backupText();
    const ok = downloadText("slither-backup.json", cfgIo.value, "application/json");
    flashSaved(ok ? "backup saved" : "no download");
  });
  cfgLoad.addEventListener("click", function () {
    try { cfgFile.value = ""; } catch (e) {}
    if (typeof cfgFile.click === "function") cfgFile.click();
  });
  cfgFile.addEventListener("change", function () {
    const f = cfgFile.files && cfgFile.files[0];
    if (!f) return;
    const done = function (text) {
      flashSaved(loadFileText(text));
      try { cfgFile.value = ""; } catch (e) {}
    };
    if (typeof f.text === "function") {
      f.text().then(done).catch(function () { flashSaved("bad file"); });
    } else if (typeof FileReader === "function") {
      const fr = new FileReader();
      fr.onload = function () { done(fr.result); };
      fr.onerror = function () { flashSaved("bad file"); };
      fr.readAsText(f);
    } else {
      flashSaved("bad file");
    }
  });
  cfgRestore.addEventListener("click", function () {
    if (!restoreArmed) {
      armRestore();
      flashSaved("press again to restore");
      return;
    }
    disarmRestore();
    if (restoreData(cfgIo.value)) {
      reloadAfterRestore();
      flashSaved("restored");
    } else {
      flashSaved("bad backup");
    }
  });

  const nameSec = node("div", "sob-sec", "name");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "sob-name-input";
  nameInput.placeholder = "player name";
  nameInput.title = "Player name saved for the next load";
  nameInput.value = readName();
  const nameSet = node("button", "sob-mini", "set");
  nameSet.type = "button";
  nameSet.title = "Save this player name and fill the game name box";
  const nameClear = node("button", "sob-mini", "clear");
  nameClear.type = "button";
  nameClear.title = "Forget the saved player name and clear the game name box";
  const nameRow = node("div", "sob-name-row");
  nameRow.appendChild(nameInput);
  nameRow.appendChild(nameSet);
  nameRow.appendChild(nameClear);
  const nameHist = node("div", "sob-name-hist");
  nameRow.appendChild(nameHist);
  function refreshNameHist() {
    const list = readNames();
    if (typeof nameHist.replaceChildren === "function") nameHist.replaceChildren();
    else {
      nameHist.children = [];
      nameHist.innerHTML = "";
    }
    nameHist.style.display = list.length ? "" : "none";
    list.forEach(function (n) {
      const b = node("button", "sob-name-chip", n);
      b.type = "button";
      b.title = "Use saved name " + n;
      b.addEventListener("click", function () {
        nameInput.value = n;
        const s = writeName(n);
        nameInput.value = s;
        applyName();
        syncPanel();
        paint();
        flashSaved("name " + s);
      });
      nameHist.appendChild(b);
    });
  }
  const nameNow = node("div", "sob-name-now", "name \u2014");
  nameNow.title = "Saved player name and the name the game sent on connect";
  nameSet.addEventListener("click", function () {
    const s = writeName(nameInput.value);
    nameInput.value = s;
    applyName();
    syncPanel();
    paint();
    flashSaved(s ? "name saved" : "name cleared");
  });
  nameClear.addEventListener("click", function () {
    clearName();
    nameInput.value = "";
    syncPanel();
    paint();
    flashSaved("name cleared");
  });
  nameInput.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      nameSet.click();
    }
  });

  const keysSec = node("div", "sob-sec", "keys");
  const keysBox = node("div", "sob-keybox");
  const keyBtns = {};
  const KEY_ROWS = [
    ["log", "log"],
    ["panel", "panel"],
    ["bot", "start/stop"],
    ["boost", "boost"],
    ["stop", "stop now"],
    ["shot", "screenshot"],
    ["zoomIn", "zoom in"],
    ["zoomOut", "zoom out"],
    ["zoomReset", "zoom reset"],
  ];
  let rebindBtn = null;
  function startRebind(action, btn) {
    if (!KEY_DEFAULTS[action]) return;
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    S.rebind = action;
    rebindBtn = btn;
    btn.textContent = "press a key";
    btn.className = "sob-mini sob-key-btn wait";
    flashSaved("press a key");
  }
  function cancelRebind() {
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    S.rebind = "";
    rebindBtn = null;
    syncPanel();
  }
  function finishRebind(key) {
    const action = S.rebind;
    if (!action) return false;
    const k = normKey(key);
    if (!k) {
      cancelRebind();
      flashSaved("bad key");
      return false;
    }
    setKey(action, k);
    S.rebind = "";
    if (rebindBtn) rebindBtn.className = "sob-mini sob-key-btn";
    rebindBtn = null;
    syncPanel();
    paint();
    flashSaved("key " + keyLabel(k));
    return true;
  }
  KEY_ROWS.forEach(function (pair) {
    const action = pair[0];
    const label = pair[1];
    const row = node("div", "sob-key-row");
    row.appendChild(node("span", "", label));
    const b = node("button", "sob-mini sob-key-btn", keyLabel(keyFor(action)));
    b.type = "button";
    b.title = "Click, then press a key to change " + label;
    b.addEventListener("click", function () {
      startRebind(action, b);
    });
    keyBtns[action] = b;
    row.appendChild(b);
    keysBox.appendChild(row);
  });
  const keysReset = node("button", "sob-mini", "reset keys");
  keysReset.type = "button";
  keysReset.title = "Put every key back to its default";
  keysReset.addEventListener("click", function () {
    if (S.rebind) cancelRebind();
    resetKeys();
    syncPanel();
    paint();
    flashSaved("keys reset");
  });
  keysBox.appendChild(keysReset);

  const keysLine = node("div", "sob-focus sob-keys", keysLineText());
  keysLine.title = "Keyboard shortcuts and the mouse wheel zoom";

  const agentLine = node("div", "sob-agent", "");
  const agentDot = node("span", "sob-agent-dot");
  agentDot.setAttribute("aria-hidden", "true");
  const agentText = node("span", "sob-agent-text", "agent: waiting");
  agentLine.appendChild(agentDot);
  agentLine.appendChild(agentText);
  agentLine.title = "Repo agent: last decision, hit rate and blocked actions";
  agentLine.setAttribute("data-agent", "idle");

  const saved = node("div", "sob-saved", "");
  saved.setAttribute("role", "status");
  saved.setAttribute("aria-live", "polite");
  const foot = node("div", "sob-foot");
  foot.innerHTML =
    '<span id="sob-keyhelp"><b>f6</b> log &nbsp; <b>f7</b> panel &nbsp; <b>f8</b> start/stop<br>' +
    '<b>f9</b> boost &nbsp; <b>f10</b> stop now &nbsp; <b>p</b> shot &nbsp; <b>z/x/c</b> zoom</span><br>' +
    '<span id="sob-session">session 0:00</span> &nbsp; ' +
    '<a id="sob-upd" class="sob-upd-pill" data-state="idle" style="display:none" href="https://github.com/' + REPO + '/releases/latest" target="_blank" rel="noopener noreferrer" aria-label="Check for updates on GitHub" title="Check GitHub for a newer version"><span class="sob-upd-dot" aria-hidden="true"></span><span id="sob-upd-label">check update</span></a> ' +
    '<a id="sob-upd-get" class="sob-upd-get" target="_blank" rel="noopener noreferrer" hidden></a>' +
    '<div class="sob-note" id="sob-upd-note"></div>';
  const keyHelp = foot.querySelector ? foot.querySelector("#sob-keyhelp") : null;

  const killSec = node("div", "sob-sec", "kill");
  body.appendChild(mainBtn);
  body.appendChild(pick);
  body.appendChild(seg);
  body.appendChild(assistBtn);
  body.appendChild(diag);
  body.appendChild(tabs);
  body.appendChild(searchRow);
  body.appendChild(playSec);
  body.appendChild(subBoost);
  body.appendChild(rBoost);
  body.appendChild(rBoostGuard);
  body.appendChild(rFarmBoost);
  body.appendChild(subHunt);
  body.appendChild(rHunt);
  body.appendChild(rHuntAssist);
  body.appendChild(rValue);
  body.appendChild(rMoving);
  body.appendChild(subLoop);
  body.appendChild(rFull);
  body.appendChild(sLoopCap);
  body.appendChild(rJoin);
  body.appendChild(sJoinWait);
  body.appendChild(rTilt);
  body.appendChild(sTiltMax);
  body.appendChild(rRestart);
  body.appendChild(rReconnect);
  body.appendChild(rChampion);
  body.appendChild(rChampionMsg);
  body.appendChild(rStopChamp);
  body.appendChild(rBg);
  body.appendChild(rAwake);
  body.appendChild(subSafe);
  body.appendChild(rEdge);
  body.appendChild(rLag);
  body.appendChild(rLow);
  body.appendChild(rAutoLow);
  body.appendChild(rNet);
  body.appendChild(rStuck);
  body.appendChild(rCluster);
  body.appendChild(rShield);
  body.appendChild(rWarn);
  body.appendChild(rSessGoal);
  body.appendChild(rStopGoal);
  body.appendChild(subHud);
  body.appendChild(rHud);
  body.appendChild(rRadar);
  body.appendChild(rMinimap);
  body.appendChild(rStats);
  body.appendChild(rSound);
  body.appendChild(rBreaks);
  body.appendChild(rShot);
  body.appendChild(rShotKill);
  body.appendChild(rShotBest);
  body.appendChild(rShotChampion);
  body.appendChild(rShotGoal);
  body.appendChild(rTabTitle);
  body.appendChild(rCloseWarn);
  body.appendChild(subServer);
  body.appendChild(serverNow);
  body.appendChild(serverFilterRow);
  body.appendChild(serverBox);
  body.appendChild(serverRow);
  body.appendChild(serverSavedRow);
  body.appendChild(serverSavedBox);
  body.appendChild(rBestJoin);
  body.appendChild(rSortPlayers);
  body.appendChild(subSkin);
  body.appendChild(skinNow);
  body.appendChild(skinBtns);
  body.appendChild(skinSetRow);
  body.appendChild(rSkin);
  body.appendChild(subCosmetic);
  body.appendChild(cosmeticNow);
  body.appendChild(cosmeticBtns);
  body.appendChild(rCosmetic);
  body.appendChild(subBg);
  body.appendChild(bgNow);
  body.appendChild(bgBtns);
  body.appendChild(bgPickRow);
  body.appendChild(filterNow);
  body.appendChild(filterBtns);
  body.appendChild(rDeathZones);
  refreshSavedServers();
  body.appendChild(runSec);
  body.appendChild(runBox);
  body.appendChild(runRate);
  body.appendChild(runSurvive);
  body.appendChild(runKpm);
  body.appendChild(runBoost);
  body.appendChild(runLoop);
  body.appendChild(runFps);
  body.appendChild(runTilt);
  body.appendChild(runPace);
  body.appendChild(runBudget);
  body.appendChild(sessCard);
  body.appendChild(lbSec);
  body.appendChild(lbBox);
  body.appendChild(lbLine);
  body.appendChild(daySec);
  body.appendChild(goalsBox);
  body.appendChild(goalKillsBox);
  body.appendChild(dayKills);
  body.appendChild(dayBars);
  body.appendChild(histSec);
  body.appendChild(histBars);
  body.appendChild(histLine);
  body.appendChild(histFilters);
  body.appendChild(histBox);
  body.appendChild(insSec);
  body.appendChild(insBox);
  body.appendChild(insFocus);
  body.appendChild(weekSec);
  body.appendChild(weekBox);
  body.appendChild(weekLine);
  body.appendChild(weekKills);
  body.appendChild(weekDeltaChip);
  body.appendChild(recSec);
  body.appendChild(recBox);
  body.appendChild(recLine);
  body.appendChild(recBars);
  body.appendChild(last14Strip);
  body.appendChild(last14Line);
  body.appendChild(lifeSec);
  body.appendChild(lifeBox);
  body.appendChild(lifeCauses);
  body.appendChild(sessGoalSec);
  body.appendChild(sessGoalBox);
  body.appendChild(tuneSec);
  body.appendChild(sCaution);
  body.appendChild(sLook);
  body.appendChild(sWakeWait);
  body.appendChild(sTurn);
  body.appendChild(sClear);
  body.appendChild(sZoom);
  body.appendChild(sUiScale);
  body.appendChild(sMinimapSize);
  body.appendChild(sRadarRange);
  body.appendChild(rWheel);
  body.appendChild(rSmooth);
  body.appendChild(sBoostGap);
  body.appendChild(sBoostDuty);
  body.appendChild(sBoostMin);
  body.appendChild(sSoundVol);
  body.appendChild(sWarn);
  body.appendChild(sGoalRuns);
  body.appendChild(sGoalBest);
  body.appendChild(sGoalMin);
  body.appendChild(sGoalDayKills);
  body.appendChild(sDayBudget);
  body.appendChild(killSec);
  body.appendChild(rCircle);
  body.appendChild(sKill);
  body.appendChild(sHot);
  body.appendChild(healthSec);
  body.appendChild(healthReset);
  body.appendChild(healthBox);
  body.appendChild(healthLine);
  body.appendChild(traceSec);
  body.appendChild(traceBox);
  body.appendChild(traceWhy);
  body.appendChild(traceMixLine);
  body.appendChild(cfgSec);
  body.appendChild(cfgIo);
  body.appendChild(nameSec);
  body.appendChild(nameRow);
  body.appendChild(nameNow);
  body.appendChild(keysSec);
  body.appendChild(keysBox);
  body.appendChild(keysLine);
  body.appendChild(resetBtn);
  body.appendChild(resetPanel);
  body.appendChild(agentLine);
  body.appendChild(saved);
  body.appendChild(foot);

  // Tab tags: CSS hides nodes from other tabs. The command bar and footer
  // have no tag, so they stay on every tab.
  const TAB_OF = {
    play: [playSec, subBoost, rBoost, rBoostGuard, rFarmBoost, subHunt, rHunt, rHuntAssist, rValue, rMoving, subLoop, rFull, sLoopCap, rJoin, sJoinWait, rTilt, sTiltMax, rRestart, rReconnect, rChampion, rChampionMsg, rStopChamp, rBg, rAwake, subSafe, rEdge, rLag, rLow, rAutoLow, rNet, rStuck, rCluster, rShield, rWarn, rSessGoal, rStopGoal, subHud, rHud, rRadar, rMinimap, rStats, rSound, rBreaks, rShot, rShotKill, rShotBest, rShotChampion, rShotGoal, rTabTitle, rCloseWarn, subServer, serverNow, serverFilterRow, serverBox, serverRow, serverSavedRow, serverSavedBox, rBestJoin, rSortPlayers, subSkin, skinNow, skinBtns, skinSetRow, rSkin, subCosmetic, cosmeticNow, cosmeticBtns, rCosmetic, subBg, bgNow, bgBtns, bgPickRow, filterNow, filterBtns, rDeathZones],
    stats: [runSec, runBox, runRate, runSurvive, runKpm, runBoost, runLoop, runFps, runTilt, runPace, runBudget, sessCard, lbSec, lbBox, lbLine, daySec, goalsBox, goalKillsBox, dayKills, dayBars, histSec, histBars, histLine, histFilters, histBox, insSec, insBox, insFocus, weekSec, weekBox, weekLine, weekKills, weekDeltaChip, recSec, recBox, recLine, recBars, last14Strip, last14Line, lifeSec, lifeBox, lifeCauses, sessGoalSec, sessGoalBox],
    tune: [tuneSec, sCaution, sLook, sWakeWait, sTurn, sClear, sZoom, sUiScale, sMinimapSize, sRadarRange, rWheel, rSmooth, sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills, sDayBudget, killSec, rCircle, sKill, sHot, healthSec, healthReset, healthBox, healthLine, traceSec, traceBox, traceWhy, traceMixLine],
    config: [cfgSec, cfgIo, nameSec, nameRow, nameNow, keysSec, keysBox, keysLine, resetBtn, resetPanel],
  };
  Object.keys(TAB_OF).forEach(function (id) {
    TAB_OF[id].forEach(function (el) {
      if (el && typeof el.setAttribute === "function") el.setAttribute("data-tab", id);
    });
  });

  // Simple mode keeps the essentials (start/stop, presets, diagnostics, session,
  // today goals, weekly recap and the footer). Everything else is marked
  // data-adv and hidden by CSS while the panel is in simple mode.
  [tabs, assistBtn, playSec, subBoost, subHunt, subLoop, subSafe, subHud, subServer, subSkin, subCosmetic, subBg, rBoost, rBoostGuard, rFarmBoost, rHunt, rHuntAssist, rValue, rMoving, rSound, rBreaks, rShot, rShotKill, rShotBest, rShotChampion, rShotGoal, rTabTitle, rCloseWarn, rStats, rHud, rJoin, sJoinWait, rRestart, rChampionMsg, rRadar, rMinimap, rWarn, rSessGoal, rStopGoal, rEdge, rLag, rLow, rAutoLow, rStuck, rCluster, rShield, serverNow, serverFilterRow, serverFilter, serverCount, serverBox, serverRow, serverInput, serverJoin, serverAuto, serverBest, serverSave, serverClearSaved, serverRefresh, serverCopy, serverSavedRow, serverSavedBox, rBestJoin, rSortPlayers, skinNow, skinPrevBtn, skinNextBtn, skinBtns, skinInput, skinSetBtn, skinSetRow, rSkin, cosmeticNow, cosmeticPrevBtn, cosmeticNextBtn, cosmeticNoneBtn, cosmeticBtns, rCosmetic, bgNow, bgBtns, bgBtnMap.game, bgBtnMap.black, bgBtnMap.slate, bgBtnMap.navy, bgBtnMap.moss, bgPickRow, bgPick, filterNow, filterBtns, lbSec, lbBox, lbLine, lifeSec, lifeBox, lifeCauses, sessGoalSec, sessGoalBox, histSec, histBars, histLine, histFilters, histBox, insSec, insBox, insFocus, recSec, recBox, recLine, recBars, healthSec, healthReset, healthBox, healthLine, traceSec, traceBox, traceWhy, traceMixLine, tuneSec, sCaution, sLook, sWakeWait, sTurn, sClear, sZoom, sUiScale, sMinimapSize, sRadarRange, rWheel, rSmooth, sBoostGap, sBoostDuty, sBoostMin, sSoundVol, sWarn, sGoalRuns, sGoalBest, sGoalMin, sGoalDayKills, sDayBudget, killSec, rCircle, sKill, sHot, cfgSec, cfgIo, nameSec, nameRow, nameNow, nameInput, nameSet, nameClear, keysSec, keysBox, keysLine, resetBtn, resetPanel].forEach(function (el) {
    if (el && typeof el.setAttribute === "function") el.setAttribute("data-adv", "1");
  });

  panel.appendChild(head);
  panel.appendChild(body);
  (document.body || document.documentElement).appendChild(panel);

  const chip = node("button", "sob sob-chip", "A");
  chip.type = "button";
  chip.setAttribute("aria-label", "Open the panel");
  chip.title = "Open the panel (F7)";
  (document.body || document.documentElement).appendChild(chip);
