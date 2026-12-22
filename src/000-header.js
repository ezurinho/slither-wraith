// ==UserScript==
// @name         Slither Wraith
// @namespace    https://github.com/ezurinho/slither-wraith
// @version      6.48.0
// @description  Slither.io autopilot: predictive bodies, cut engine, human input model, session budget and telemetry.
// @author       ezurinho
// @homepageURL  https://github.com/ezurinho/slither-wraith
// @supportURL   https://github.com/ezurinho/slither-wraith/issues
// @updateURL    https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.meta.js
// @downloadURL  https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js
// @license      MIT
// @match        *://slither.io/*
// @match        *://www.slither.io/*
// @match        *://slither.com/*
// @match        *://www.slither.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  const GUARD = Symbol.for("f7a1");
  if (document[GUARD]) return;
