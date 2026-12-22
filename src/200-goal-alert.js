  /* ---------------- session goal alert ---------------- */

  goalToast = node("div", "sob sob-goal-alert");
  goalToast.setAttribute("role", "status");
  goalToast.setAttribute("aria-live", "polite");
  goalToast.dataset.open = "false";
  goalToast.appendChild(node("b", "sob-goal-alert-title", "session goal reached"));
  goalToastText = node("span", "sob-goal-alert-text", "");
  goalToast.appendChild(goalToastText);
  goalToast.appendChild(node("i", "sob-goal-alert-hint", "click to dismiss"));
  (document.body || document.documentElement).appendChild(goalToast);
  goalToast.addEventListener("click", hideGoalAlert);
