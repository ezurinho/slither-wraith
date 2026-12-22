  /* ---------------- death recap ---------------- */

  // Slide-in summary shown for a few seconds when a life ends. It repeats what
  // the run history keeps, but right in front of the eyes at the moment of death.
  const recap = node("div", "sob sob-recap");
  recap.setAttribute("role", "status");
  recap.setAttribute("aria-live", "polite");
  recap.dataset.open = "false";
  const recapHead = node("div", "sob-recap-head");
  const recapDot = node("span", "sob-dot bad");
  const recapTitle = node("span", "sob-recap-title", "run ended");
  const recapBest = node("span", "sob-recap-best", "new best");
  recapBest.style.display = "none";
  recapHead.appendChild(recapDot);
  recapHead.appendChild(recapTitle);
  recapHead.appendChild(recapBest);
  const recapBox = node("div", "sob-recap-grid");
  function recapCell(label) {
    const cell = node("span", "");
    cell.appendChild(node("i", "", label));
    const b = node("b", "", "—");
    cell.appendChild(b);
    recapBox.appendChild(cell);
    return b;
  }
  const recLen = recapCell("length");
  const recPeak = recapCell("peak");
  const recKills = recapCell("kills");
  const recTime = recapCell("time");
  const recapHint = node("div", "sob-recap-hint", "click to dismiss");
  recap.appendChild(recapHead);
  recap.appendChild(recapBox);
  recap.appendChild(recapHint);
  (document.body || document.documentElement).appendChild(recap);
  let recapTimer = 0;
  function hideRecap() {
    clearTimeout(recapTimer);
    recapTimer = 0;
    recap.className = "sob sob-recap";
    recap.dataset.open = "false";
  }
  function showRecap(rec) {
    const why = CAUSES.indexOf(rec.cause) >= 0 ? rec.cause : "enemy";
    recapTitle.textContent = (why === "menu" ? "ended" : "died") + " · " + why;
    recapBest.style.display = rec.best ? "" : "none";
    recLen.textContent = commas(rec.len);
    recPeak.textContent = commas(rec.peak);
    recKills.textContent = String(rec.kills);
    recTime.textContent = clock(rec.ms);
    recap.dataset.cause = why;
    recap.dataset.open = "true";
    recap.className = "sob sob-recap on";
    clearTimeout(recapTimer);
    recapTimer = setTimeout(hideRecap, 6000);
  }
  recap.addEventListener("click", hideRecap);
