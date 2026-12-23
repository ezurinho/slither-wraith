  /* ---------------- hud ---------------- */

  const hud = node("div", "sob sob-hud");
  const hRow = node("div", "sob-hrow");
  const hDot = node("span", "sob-dot");
  const hState = node("span", "sob-state", "STARTING");
  const hFps = node("span", "sob-fps", "fps 0");
  hRow.appendChild(hDot);
  hRow.appendChild(hState);
  hRow.appendChild(hFps);

  const hBig = node("div", "sob-big");
  const hSize = node("span", "", "0");
  const hDelta = node("span", "sob-delta", "");
  hBig.appendChild(hSize);
  hBig.appendChild(node("em", "", "length"));
  hBig.appendChild(hDelta);

  const spark = document.createElement("canvas");
  spark.className = "sob-spark";
  const radar = document.createElement("canvas");
  radar.className = "sob-radar";
  radar.title = "Threat radar: you in the centre, enemies amber, close ones red, food dim";
  const minimap = document.createElement("canvas");
  minimap.className = "sob-minimap";
  minimap.title = "Minimap: arena wall, you at the centre, enemies and food";

  const hAlert = node("div", "sob-alert", "");
  hAlert.setAttribute("role", "status");

  const lineThreat = node("div", "sob-hline");
  lineThreat.appendChild(node("b", "", "threat"));
  const gThreat = node("span", "sob-gauge", "");
  lineThreat.appendChild(gThreat);

  const lineBoost = node("div", "sob-hline");
  lineBoost.appendChild(node("b", "", "boost"));
  const gBoost = node("span", "sob-gauge", "");
  lineBoost.appendChild(gBoost);

  const lineSess = node("div", "sob-hline");
  lineSess.appendChild(node("b", "", "sess"));
  const gSess = node("span", "sob-gauge", "");
  lineSess.appendChild(gSess);

  const lineGoal = node("div", "sob-hline");
  lineGoal.title = "Session goal progress: current / target";
  lineGoal.appendChild(node("b", "", "goal"));
  const gGoal = node("span", "sob-gauge", "");
  lineGoal.appendChild(gGoal);

  const lineKills = node("div", "sob-hline");
  lineKills.title = "Kills this session and kills per minute";
  lineKills.appendChild(node("b", "", "kills"));
  const gKills = node("span", "sob-gauge", "");
  lineKills.appendChild(gKills);

  hud.appendChild(hRow);
  hud.appendChild(hBig);
  hud.appendChild(spark);
  hud.appendChild(radar);
  hud.appendChild(minimap);
  hud.appendChild(hAlert);
  hud.appendChild(lineThreat);
  hud.appendChild(lineBoost);
  hud.appendChild(lineSess);
  hud.appendChild(lineGoal);
  hud.appendChild(lineKills);
  (document.body || document.documentElement).appendChild(hud);
