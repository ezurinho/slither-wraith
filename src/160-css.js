  /* ---------------- css ---------------- */

  // The RGB skin animates a registered number: hsl() reads it, the browser
  // interpolates it every frame. An engine without @property shows a solid hue.
  try {
    // window.CSS, not CSS: the stylesheet const below shadows that name here.
    if (window.CSS && typeof window.CSS.registerProperty === "function") {
      window.CSS.registerProperty({ name: "--sl-hue", syntax: "<number>", inherits: true, initialValue: "0" });
    }
  } catch (_) { /* already registered, or an engine without @property */ }

  const CSS = `
  .sob{--bg:#0c120f;--raise:#131b16;--head:#101712;--line:#213129;--line-2:#30463b;
    --ink:#e8f3ec;--ink-2:#b9d8c8;--mut:#93b6a4;--dim:#75937f;
    --acc:#3ddc8f;--acc-2:#9be9c2;--acc-bg:#123522;--acc-line:#245038;--acc-hover:#18452c;
    --stop-bg:#3a1a14;--stop-ink:#f0b4a4;--stop-line:#5a2a20;--stop-hover:#471f18;
    --hover:#18231d;--on:#3ddc8f;--warn:#e8b84a;--bad:#f06a4d;--shadow:0 12px 32px rgba(0,0,0,.45);
    position:fixed;z-index:2147483000;box-sizing:border-box;
    font:12px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:12px;
    box-shadow:var(--shadow);font-variant-numeric:tabular-nums;user-select:none;text-transform:lowercase}
  .sob-diag{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px;font:600 10px/1.4 inherit;letter-spacing:.02em}
  .sob-diag span{padding:3px 7px;border:1px solid var(--line);border-radius:999px;color:var(--mut);background:var(--raise);transition:transform 150ms ease,opacity 150ms ease}
  .sob-diag .ok{color:var(--acc-2);border-color:var(--acc-line)}
  .sob-diag .warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line))}
  .sob-diag .bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
  .sob[data-theme="light"]{--bg:#f7f8f4;--raise:#ffffff;--head:#eff2eb;--line:#d6dcd1;--line-2:#bfc9bd;
    --ink:#18231c;--ink-2:#2f4438;--mut:#4c6355;--dim:#5d7165;
    --acc:#0b7a4c;--acc-2:#0a5c3a;--acc-bg:#e2f2e8;--acc-line:#a6d8be;--acc-hover:#d3ecdc;
    --stop-bg:#fbe9e4;--stop-ink:#9a2f1c;--stop-line:#e3b3a8;--stop-hover:#f6dcd5;
    --hover:#e8ece4;--on:#0b7a4c;--warn:#8a5f0c;--bad:#c2412a;--shadow:0 12px 32px rgba(20,30,24,.14)}
  .sob[data-theme="ember"]{--bg:#17110e;--raise:#1f1612;--head:#1b1410;--line:#38271f;--line-2:#4d382d;
    --ink:#f2e6dd;--ink-2:#e0bfa9;--mut:#b28f7a;--dim:#9a7d6c;
    --acc:#ff8a4c;--acc-2:#ffb78a;--acc-bg:#3a2015;--acc-line:#5c3320;--acc-hover:#47261a;
    --hover:#241812;--on:#ff8a4c;--warn:#e2b13c;--bad:#e2573c}
  .sob[data-theme="moss"]{--bg:#10130d;--raise:#161b12;--head:#131810;--line:#283021;--line-2:#3a4630;
    --ink:#e8efdc;--ink-2:#c4d3aa;--mut:#93a87c;--dim:#82966f;
    --acc:#a8d95b;--acc-2:#cbe894;--acc-bg:#253218;--acc-line:#3c5126;--acc-hover:#2e3f1d;
    --hover:#1a2014;--on:#a8d95b;--warn:#e2b13c;--bad:#e2573c}
  .sob[data-theme="tide"]{--bg:#0c1317;--raise:#111b21;--head:#0e171d;--line:#1f313a;--line-2:#2e4753;
    --ink:#dfeef2;--ink-2:#a9ced8;--mut:#7ea5b0;--dim:#6f919d;
    --acc:#49c6e5;--acc-2:#8fe2f5;--acc-bg:#103442;--acc-line:#1d4c5f;--acc-hover:#164453;
    --hover:#132128;--on:#49c6e5;--warn:#e2b13c;--bad:#e2573c}
  @keyframes sl-rgb-hue{to{--sl-hue:360}}
  .sob[data-theme="rgb"]{--sl-hue:0;--bg:#0c0e12;--raise:#12151b;--head:#10131a;
    --line:hsl(var(--sl-hue) 45% 32%);--line-2:hsl(var(--sl-hue) 55% 44%);
    --ink:#e9eef5;--ink-2:hsl(calc(var(--sl-hue) + 30) 75% 84%);--mut:hsl(var(--sl-hue) 35% 72%);--dim:hsl(var(--sl-hue) 28% 60%);
    --acc:hsl(var(--sl-hue) 88% 62%);--acc-2:hsl(calc(var(--sl-hue) + 35) 90% 74%);--acc-bg:hsl(var(--sl-hue) 60% 16%);--acc-line:hsl(var(--sl-hue) 55% 36%);--acc-hover:hsl(var(--sl-hue) 60% 22%);
    --stop-bg:#3a1a14;--stop-ink:#f0b4a4;--stop-line:#5a2a20;--stop-hover:#471f18;
    --hover:hsl(var(--sl-hue) 40% 14%);--on:hsl(var(--sl-hue) 88% 62%);--warn:#e2b13c;--bad:#e2573c;--shadow:0 12px 32px rgba(0,0,0,.45);
    animation:sob-in 180ms ease-out,sl-rgb-hue 9s linear infinite}
  .sob *{box-sizing:border-box}
  @keyframes sob-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
  .sob-panel,.sob-hud,.sob-stats{animation:sob-in 180ms ease-out}
  .sob-dot{width:7px;height:7px;border-radius:50%;background:var(--on);flex:0 0 auto}
  .sob-dot.off{background:var(--dim)}
  .sob-dot.warn{background:var(--warn)}
  .sob-dot.bad{background:var(--bad)}

  .sob-hud{left:14px;bottom:14px;width:222px;padding:10px 12px 11px;pointer-events:none;background:var(--raise)}
  .sob-hrow{display:flex;align-items:center;gap:7px;margin-bottom:6px}
  .sob-state{font-size:10px;letter-spacing:.06em;color:var(--acc-2);font-weight:600}
  .sob-fps{margin-left:auto;font-size:10px;color:var(--dim)}
  .sob-big{font-size:22px;font-weight:600;color:var(--ink);line-height:1.1;display:flex;align-items:baseline;gap:6px}
  .sob-big em{font-style:normal;font-size:10px;font-weight:400;color:var(--dim);letter-spacing:.04em}
  .sob-delta{font-size:10px;color:var(--acc);margin-left:auto}
  .sob-delta.neg{color:var(--bad)}
  .sob-spark{display:block;width:100%;height:30px;margin:6px 0 7px}
  .sob-radar{display:block;width:100%;height:104px;margin:2px 0 7px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
  .sob-minimap{display:block;width:140px;height:140px;margin:0 auto 7px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}
  .sob-hline{display:flex;align-items:center;gap:8px;font-size:10px;color:var(--dim);margin-top:3px}
  .sob-hline b{font-weight:400;color:var(--ink-2);min-width:34px}
  .sob-alert{display:none;align-items:center;gap:6px;margin:2px 0 4px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;font-size:10.5px;font-weight:600;color:var(--mut);background:var(--bg);transition:transform 140ms ease,opacity 140ms ease}
  .sob-alert.on{display:flex;animation:sob-in 150ms ease-out}
  .sob-alert.warn{color:var(--warn);border-color:var(--warn)}
  .sob-alert.bad{color:var(--bad);border-color:var(--bad)}
  .sob-gauge{margin-left:auto;letter-spacing:.1em;color:var(--acc);font-size:11px}

  .sob-stats{left:14px;top:14px;display:flex;align-items:center;gap:12px;padding:6px 10px;
    background:var(--raise);border-radius:10px;font-size:10px}
  .sob-stat{display:flex;align-items:baseline;gap:4px;padding:1px 5px;border-radius:6px;
    transition:transform 160ms ease,opacity 160ms ease}
  .sob-stat:hover{background:var(--hover);transform:translateY(-1px)}
  .sob-stat:active{transform:translateY(0) scale(.98)}
  .sob-stat i{font-style:normal;color:var(--dim)}
  .sob-stat b{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-stat.len b,.sob-stat.peak b{color:var(--acc)}
  .sob-stats-x{cursor:pointer;color:var(--dim);padding:0 4px;font:inherit;font-size:13px;line-height:1;
    background:none;border:0;border-radius:4px}
  .sob-stats-x:hover{color:var(--ink)}
  .sob-stats-x:focus-visible{outline:1px solid var(--acc);outline-offset:1px}

  .sob-panel{right:14px;top:14px;width:252px;overflow:hidden}
  .sob-head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--head);
    border-bottom:1px solid var(--line);cursor:move}
  .sob-title{font-size:10px;font-weight:700;letter-spacing:.06em;color:var(--acc-2)}
  .sob-theme{margin-left:auto;padding:2px 7px;font:inherit;font-size:9px;letter-spacing:.04em;cursor:pointer;
    color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px}
  .sob-mode{padding:2px 7px;font:inherit;font-size:9px;letter-spacing:.04em;cursor:pointer;
    color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px}
  .sob-mode:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-mode:active{transform:translateY(0) scale(.98)}
  .sob-mode:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-panel[data-mode="simple"] [data-adv]{display:none}
  .sob-panel[data-mode="advanced"] .sob-body{animation:sob-mode-in 180ms ease-out}
  @keyframes sob-mode-in{from{opacity:.6;transform:translateY(4px)}to{opacity:1;transform:none}}
  .sob-x{cursor:pointer;color:var(--mut);font-size:14px;line-height:1;padding:0 2px}
  .sob-x:hover{color:var(--ink)}
  .sob-body{padding:11px 12px 12px;max-height:calc(100vh - 90px);overflow:auto}
  .sob-chip{right:14px;bottom:14px;width:34px;height:34px;display:none;align-items:center;
    justify-content:center;cursor:pointer;font-weight:700;font-size:12px;letter-spacing:.05em;
    color:var(--acc-2);background:var(--head)}
  .sob-chip:hover{background:var(--hover);transform:translateY(-1px)}
  .sob-recap{left:50%;margin-left:-136px;bottom:16px;width:272px;padding:10px 12px;background:var(--raise);display:none}
  .sob-recap.on{display:block;animation:sob-in 160ms ease-out}
  .sob-recap-head{display:flex;align-items:center;gap:7px;margin-bottom:6px;font-size:11px;font-weight:700;letter-spacing:.04em;color:var(--bad)}
  .sob-recap-best{margin-left:auto;padding:1px 7px;border:1px solid var(--acc-line);border-radius:999px;background:var(--acc-bg);color:var(--acc-2);font-size:9px;font-weight:600}
  .sob-recap-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
  .sob-recap-grid span{display:flex;flex-direction:column;gap:1px;padding:5px 6px;border:1px solid var(--line);border-radius:7px;background:var(--bg)}
  .sob-recap-grid i{font-style:normal;font-size:8.5px;letter-spacing:.04em;color:var(--dim)}
  .sob-recap-grid b{font-weight:600;font-size:11.5px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-recap-hint{margin-top:6px;font-size:9px;color:var(--dim)}

  .sob-btn{width:100%;padding:8px 10px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;
    background:var(--acc-bg);color:var(--acc-2);border:1px solid var(--acc-line);border-radius:8px;letter-spacing:.02em}
  .sob-btn:hover{background:var(--acc-hover);border-color:var(--acc-line);transform:translateY(-1px)}
  .sob-btn:active{transform:translateY(0) scale(.98)}
  .sob-btn.stop{background:var(--stop-bg);color:var(--stop-ink);border-color:var(--stop-line)}
  .sob-btn.stop:hover{background:var(--stop-hover)}
  .sob-btn.ghost{background:transparent;color:var(--mut);border-color:var(--line);font-weight:400}
  .sob-btn.ghost:hover{background:var(--hover);color:var(--ink);border-color:var(--line-2)}
  .sob-btn.armed{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line);font-weight:600}
  .sob-btn.armed:hover{background:var(--acc-hover)}

  .sob-seg{display:flex;gap:6px;margin:10px 0 2px}
  .sob-seg button{flex:1;padding:6px 0;font:inherit;font-size:10px;letter-spacing:.04em;cursor:pointer;
    background:var(--raise);color:var(--mut);border:1px solid var(--line);border-radius:7px}
  .sob-seg button:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-seg button:active{transform:translateY(0) scale(.98)}
  .sob-seg button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line)}
  .sob-btn,.sob-seg button,.sob-theme,.sob-mode,.sob-chip,.sob-stats-x{transition:transform 140ms ease,opacity 140ms ease}

  .sob-sec{margin:14px 0 6px;font-size:9px;letter-spacing:.05em;color:var(--dim);font-weight:600}
  .sob-row{display:flex;align-items:center;gap:8px;margin:5px 0;cursor:pointer}
  .sob-lab{font-size:12px;color:var(--ink-2)}
  .sob-check{width:14px;height:14px;accent-color:var(--acc);cursor:pointer;flex:0 0 auto;margin:0}
  .sob-slider{margin:8px 0 2px}
  .sob-slider .top{display:flex;align-items:baseline;margin-bottom:4px}
  .sob-slider .name{font-size:11px;color:var(--mut)}
  .sob-slider .val{margin-left:auto;font-size:11px;color:var(--ink)}
  .sob input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:18px;background:transparent;cursor:pointer}
  .sob input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:var(--line)}
  .sob input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4.5px;
    border-radius:50%;background:var(--acc);border:none;box-shadow:0 0 0 3px var(--acc-bg)}
  .sob input[type=range]::-moz-range-track{height:3px;border-radius:2px;background:var(--line)}
  .sob input[type=range]::-moz-range-thumb{width:12px;height:12px;border:none;border-radius:50%;background:var(--acc)}
  .sob-foot{margin-top:12px;padding-top:9px;border-top:1px solid var(--line);font-size:10px;color:var(--dim);line-height:1.8;
    position:sticky;bottom:-12px;background:var(--bg);z-index:1}
  .sob-foot b{color:var(--mut);font-weight:600;font-family:ui-monospace,Consolas,monospace}
  .sob-foot a{display:inline-block;padding:2px 9px;margin-left:2px;border:1px solid var(--line);border-radius:999px;background:var(--raise);color:var(--mut);text-decoration:none;font-weight:600;transition:transform 160ms ease,opacity 160ms ease,color 160ms ease}
  .sob-foot a:hover{color:var(--acc-2);border-color:var(--acc-line);transform:translateY(-1px);text-decoration:none}
  .sob-foot a.new{display:inline-block;padding:1px 8px;border:1px solid var(--acc-line);border-radius:999px;background:var(--acc-bg);color:var(--acc-2);font-weight:700;transition:transform 160ms ease,opacity 160ms ease}
  .sob-foot a.new:hover{text-decoration:none;transform:translateY(-1px)}
  .sob-note{margin-top:4px;font-size:10px;line-height:1.45;color:var(--mut);display:none}
  .sob-upd-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);text-decoration:none;color:var(--tx)}
  .sob-upd-dot{width:6px;height:6px;border-radius:50%;background:var(--mut);display:inline-block}
  .sob-upd-pill.new{border-color:var(--acc);color:var(--acc);font-weight:700}
  .sob-upd-pill.new .sob-upd-dot{background:var(--acc)}
  .sob-upd-pill.ok .sob-upd-dot{background:#3fb27f}
  .sob-upd-pill.err .sob-upd-dot{background:#d9534f}
  .sob-upd-get{margin-left:6px;color:var(--acc);font-weight:700;text-decoration:underline}
  .sob-upd-get[hidden]{display:none}
  .sob-note.on{display:block}
  .sob-saved{font-size:10px;color:var(--dim);margin-top:8px;min-height:12px}
  @media (max-width:560px){
    .sob-stats{left:10px;right:10px;justify-content:space-between}
    .sob-panel{top:56px;right:10px;left:10px;width:auto}
    .sob-body{max-height:calc(100vh - 290px)}
    .sob-hud{left:10px;bottom:10px;width:calc(100vw - 20px)}
    .sob-health{grid-template-columns:repeat(2,1fr)}
    .sob-trace{grid-template-columns:repeat(2,1fr)}
  }
  /* Layout pass: the panel was cramped at 252 px with 9-12 px text. Wider
     sheet, one clear step between sections, taller controls and a 160 ms
     hover/press on transform and opacity only. */
  .sob-panel{width:300px}
  .sob-head{padding:12px 14px;gap:9px}
  .sob-title{font-size:12px;letter-spacing:.02em}
  .sob-body{padding:14px 16px 16px;max-height:calc(100vh - 96px)}
  .sob-btn{padding:10px 12px;font-size:12.5px;border-radius:9px}
  .sob-seg button{padding:7px 10px;font-size:11.5px}
  .sob-sec{margin:18px 0 8px;font-size:10px;letter-spacing:.08em;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .sob-mini{cursor:pointer;font:inherit;font-size:9px;color:var(--dim);background:transparent;border:1px solid var(--line);border-radius:6px;padding:1px 7px;letter-spacing:.04em}
  .sob-mini:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-mini:active{transform:translateY(0) scale(.98)}
  .sob-mini:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-mini.on{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-pick{display:none;flex-wrap:wrap;gap:6px;margin:2px 0 10px;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-pick button{cursor:pointer;font:inherit;font-size:10px;letter-spacing:.03em;padding:4px 9px;border-radius:6px;border:1px solid var(--line);background:transparent;color:var(--mut)}
  .sob-pick button:hover{color:var(--ink);border-color:var(--line-2);transform:translateY(-1px)}
  .sob-pick button:active{transform:translateY(0) scale(.98)}
  .sob-pick button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line);font-weight:600}
  .sob-pick-accent{flex:1 1 100%;display:flex;align-items:center;gap:6px;margin-top:2px}
  .sob-pick-accent .sob-pick-label{font-size:10px;color:var(--mut);flex:0 0 auto}
  .sob-pick-accent input[type=color]{width:30px;height:22px;padding:0;border:1px solid var(--line);border-radius:6px;background:transparent;cursor:pointer}
  .sob-pick-accent button{flex:0 0 auto;padding:3px 8px;font-size:10px}
  .sob-runs,.sob-life{display:flex;gap:6px;margin:2px 0 4px}
  .sob-runs span,.sob-life span{flex:1;display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-runs i,.sob-life i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-runs b,.sob-life b{font-weight:600;font-size:12.5px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-rate{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-rate b{color:var(--acc-2);font-weight:600}
  .sob-rate.fast b{color:var(--acc)}
  .sob-survive{margin:0 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-survive b{color:var(--acc-2);font-weight:600}
  .sob-kpm{margin:0 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-kpm b{color:var(--acc-2);font-weight:600}
.sob-loop.ok b{color:var(--on,var(--acc-2))}
.sob-loop.warn b{color:var(--warn,#e0a54a)}
.sob-loop.bad b{color:var(--bad,#e06a5a)}
.sob-fpsrow.ok b{color:var(--on,var(--acc-2))}
.sob-fpsrow.warn b{color:var(--warn,#e0a54a)}
.sob-fpsrow.bad b{color:var(--bad,#e06a5a)}
  .sob-tilt.bad b{color:var(--bad,#e06a5a)}
  .sob-pace.up b{color:var(--on,var(--acc-2))}
  .sob-pace.down b{color:var(--bad,#e06a5a)}
  .sob-boost.full b{color:var(--bad)}
  .sob-sesscard{margin:8px 0 2px;padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--raise);font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums;animation:sob-in 160ms ease-out}
  .sob-sesscard b{color:var(--acc-2);font-weight:600}
  .sob-sesscopy{margin-left:8px;vertical-align:baseline}
  .sob-sesscard{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 0}
  .sob-hist{margin:2px 0 4px;border:1px solid var(--line);border-radius:8px;background:var(--raise);overflow:hidden}
  .sob-hist .row{display:flex;align-items:baseline;gap:8px;padding:5px 8px;border-top:1px solid var(--line);font-size:11px;color:var(--mut)}
  .sob-hist .row:first-child{border-top:0}
  .sob-hist .row b{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;min-width:42px}
  .sob-hist .row em{font-style:normal;margin-left:auto;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-hist .row.wall b{color:var(--bad)}
  .sob-hist .empty{padding:6px 8px;font-size:10px;color:var(--dim)}
  .sob-causes{margin:2px 0 4px;font-size:10px;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-goals{display:flex;flex-direction:column;gap:5px;margin:2px 0 7px}
  .sob-daykills{margin:0 0 6px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-goal{display:grid;grid-template-columns:44px 1fr 62px;align-items:center;gap:7px;font-size:10px;color:var(--mut)}
  .sob-goal i{font-style:normal;color:var(--dim);letter-spacing:.04em}
  .sob-goal b{font-weight:600;font-size:10.5px;color:var(--ink);text-align:right;font-variant-numeric:tabular-nums}
  .sob-goal.done b{color:var(--acc-2)}
  .sob-track{display:block;height:6px;border:1px solid var(--line);border-radius:999px;background:var(--bg);overflow:hidden}
  .sob-track em{display:block;height:100%;width:0;background:var(--acc);border-radius:999px;transition:width 180ms ease,opacity 180ms ease}
  .sob-goal.done .sob-track em{background:var(--acc-2)}
  .sob-sgoal{display:flex;flex-direction:column;gap:6px;margin:2px 0 6px}
  .sob-sgoal-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .sob-sgoal-modes{display:flex;gap:4px}
  .sob-sgoal-mode{cursor:pointer;font:inherit;font-size:10px;color:var(--dim);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:3px 8px;transition:transform 160ms ease,opacity 160ms ease}
  .sob-sgoal-mode:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-sgoal-mode:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-sgoal-mode.on{color:var(--ink);border-color:var(--acc);background:var(--acc-bg)}
  .sob-sgoal-edit{display:flex;align-items:center;gap:4px;font-size:10px;color:var(--dim)}
  .sob-sgoal-input{width:62px;box-sizing:border-box;font:inherit;font-size:10.5px;color:var(--ink);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:3px 6px;font-variant-numeric:tabular-nums}
  .sob-sgoal-input:focus{outline:1px solid var(--acc);outline-offset:1px}
  .sob-sgoal-row{display:flex;align-items:center;gap:7px}
  .sob-sgoal-row .sob-track{flex:1}
  .sob-sgoal.done .sob-track em{background:var(--acc-2)}
  .sob-sgoal.done .sob-sgoal-val{color:var(--acc-2)}
  .sob-sgoal-val{font-weight:600;font-size:10.5px;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
  .sob-sgoal-note{font-size:9px;color:var(--dim)}
  .sob-sgoal-eta{font-size:9.5px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-sgoal-hist{font-size:9.5px;color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-runbars{display:flex;align-items:flex-end;gap:4px;height:34px;margin:2px 0 3px;padding:6px 8px 0;border:1px solid var(--line);border-radius:8px;background:var(--raise)}
  .sob-rbar{flex:1;height:100%;display:flex;align-items:flex-end;min-width:4px;max-width:22px}
  .sob-rbar em{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:2px 2px 0 0;opacity:.72;transition:height 180ms ease,opacity 180ms ease,transform 180ms ease}
  .sob-rbar.wall em{background:var(--bad)}
  .sob-rbar.menu em{background:var(--dim)}
  .sob-rbar.best em{opacity:1;box-shadow:inset 0 0 0 1px var(--acc-2)}
  .sob-rbar:hover em{transform:translateY(-2px);opacity:1}
  .sob-runline{font-size:9px;color:var(--dim);font-variant-numeric:tabular-nums;margin:0 0 4px}
  .sob-rbar-empty{font-size:10px;color:var(--dim);line-height:20px}
  .sob-goal-alert{left:50%;margin-left:-146px;top:16px;width:292px;padding:10px 12px;background:var(--raise);border-color:var(--acc-line);display:none;cursor:pointer}
  .sob-goal-alert.on{display:block;animation:sob-in 160ms ease-out}
  .sob-goal-alert b{display:block;font-size:11px;letter-spacing:.04em;color:var(--acc-2);margin-bottom:3px}
  .sob-goal-alert span{display:block;font-size:11px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-goal-alert i{display:block;margin-top:5px;font-style:normal;font-size:9px;color:var(--dim)}
  .sob-bars{display:flex;align-items:flex-end;gap:5px;height:40px;margin:4px 0 4px}
  .sob-bday{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px;font-size:8.5px;color:var(--dim)}
  .sob-bday em{display:block;width:100%;height:0;min-height:2px;background:var(--acc-bg);border-top:2px solid var(--acc);border-radius:2px 2px 0 0;transition:height 180ms ease,opacity 180ms ease}
  .sob-bday.on em{background:var(--acc);border-top-color:var(--acc-2)}
  .sob-bday u{text-decoration:none;letter-spacing:.02em}
  .sob-bday.on u{color:var(--ink-2)}
  .sob-health{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-health span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-health i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-health b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-insight{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:2px 0 4px}
  .sob-insight span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-insight i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-insight b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-insight b.up{color:var(--acc-2)}
  .sob-insight b.down{color:var(--warn)}
  .sob-focus{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-week{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-week span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-week i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-week b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-week-line{color:var(--mut)}
  .sob-week-delta{display:inline-flex;align-items:center;gap:6px;margin:2px 0 4px;padding:3px 8px;border:1px solid var(--line);border-radius:999px;background:var(--raise);font-size:10px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums;transition:transform 180ms ease,opacity 180ms ease,border-color 180ms ease}
  .sob-week-delta.up{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-week-delta.down{color:var(--warn)}
  .sob-week-delta.flat{color:var(--mut)}
  .sob-week-delta .sob-delta-arrow{display:inline-block;transition:transform 180ms ease}
  .sob-week-delta.up .sob-delta-arrow{transform:translateY(-1px)}
  .sob-week-delta.down .sob-delta-arrow{transform:translateY(1px)}
  .sob-week-delta.pop{animation:sob-delta-in 180ms ease-out}
  .sob-records{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-records span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-records i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-records b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-records-line{color:var(--mut)}
  .sob-recbars .sob-rb{flex:1;height:100%;display:flex;align-items:flex-end;min-width:4px;max-width:22px}
  .sob-recbars .sob-rb-fill{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:2px 2px 0 0;opacity:.55;transition:height 180ms ease,opacity 180ms ease,transform 180ms ease}
  .sob-recbars .sob-rb.rec .sob-rb-fill{opacity:1;box-shadow:inset 0 0 0 1px var(--acc-2)}
.sob-lastbars{display:flex;align-items:flex-end;gap:3px;height:34px;margin:4px 0 2px}
.sob-lastbars .sob-lbar{flex:1;display:flex;align-items:flex-end;height:100%;min-width:6px;max-width:26px;border-radius:3px 3px 0 0;background:var(--line);overflow:hidden}
.sob-lastbars .sob-lbar i{display:block;width:100%;min-height:2px;border-radius:3px 3px 0 0;transition:height 180ms ease}
.sob-lastbars .sob-lbar.win i{background:var(--acc)}
.sob-lastbars .sob-lbar.loss i{background:var(--bad)}
.sob-lastbars .sob-lbar.rec{box-shadow:inset 0 0 0 1px var(--acc-2)}
.sob-lastbars .sob-lbar-label{font-size:9px;letter-spacing:.05em;color:var(--dim);margin-left:6px}
.sob-lastbars .sob-lbar-label b{color:var(--acc-2);font-weight:600;font-variant-numeric:tabular-nums}
  .sob-recbars .sob-rb:hover .sob-rb-fill{transform:translateY(-2px);opacity:1}
  @keyframes sob-delta-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .sob-focus.wall{color:var(--bad)}
  .sob-focus.enemy{color:var(--warn)}
  .sob-focus.menu{color:var(--acc-2)}
  .sob-filters{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:2px 0 5px}
  .sob-filter{cursor:pointer;font:inherit;font-size:10px;color:var(--dim);background:var(--raise);border:1px solid var(--line);border-radius:6px;padding:4px 0;transition:transform 160ms ease,opacity 160ms ease}
  .sob-filter:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-filter:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-filter.on{color:var(--ink);border-color:var(--acc);background:var(--acc-bg)}
  .sob-trace{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:2px 0 4px}
  .sob-trace span{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--raise);transition:transform 160ms ease,opacity 160ms ease}
  .sob-trace i{font-style:normal;font-size:9px;letter-spacing:.05em;color:var(--dim)}
  .sob-trace b{font-weight:600;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob-trace-why{margin:2px 0 4px;font-size:10px;color:var(--mut);line-height:1.4;font-variant-numeric:tabular-nums}
  .sob-trace-mix{margin:2px 0 4px;font-size:9.5px;color:var(--dim);font-variant-numeric:tabular-nums;line-height:1.4}
  .sob-hstatus{margin:2px 0 4px;font-size:10px;color:var(--mut)}
  .sob-hstatus.good{color:var(--acc-2)}
  .sob-hstatus.fair{color:var(--warn)}
  .sob-hstatus.poor{color:var(--bad)}
  .sob-io{width:100%;box-sizing:border-box;margin:2px 0 4px;padding:6px 8px;resize:vertical;min-height:44px;
    font:9.5px/1.5 ui-monospace,Consolas,monospace;color:var(--mut);background:var(--raise);border:1px solid var(--line);border-radius:8px}
  .sob-io:focus{outline:1px solid var(--acc);outline-offset:1px;color:var(--ink)}
  .sob-cfg-row{display:flex;flex:1 1 100%;gap:6px;justify-content:flex-end;margin-top:4px}
  .sob-pick button,.sob-hist,.sob-life span{transition:transform 160ms ease,opacity 160ms ease}
  .sob-pick button{transition:transform 140ms ease,opacity 140ms ease}
  .sob-check{padding:5px 0;font-size:12px;gap:9px}
  .sob-check input{width:15px;height:15px}
  .sob-slider{margin:12px 0 4px}
  .sob-slider .name{font-size:11.5px}
  .sob-slider .val{font-size:11.5px}
  .sob-slider input{height:18px}
  .sob-row{margin:7px 0}
  .sob-hud{width:240px;padding:12px 14px 13px}
  .sob-big{font-size:30px}
  .sob-stats{padding:8px 12px;gap:14px;font-size:11px}
  .sob-stat{padding:2px 6px}
  .sob-foot{margin-top:14px;line-height:1.7;font-size:10.5px}
  .sob-btn,.sob-seg button,.sob-theme,.sob-mode,.sob-chip,.sob-stats-x,.sob-stat,.sob-mini{transition:transform 160ms ease,opacity 160ms ease}
  /* Narrow screens: keep the sheet inside the viewport after the wider
     layout pass above (the earlier 560px query was overridden by it). */
  @media (max-width:560px){
    .sob-panel{top:56px;left:10px;right:10px;width:auto}
    .sob-body{max-height:calc(100vh - 290px)}
    .sob-health,.sob-trace{grid-template-columns:repeat(2,1fr)}
  }
  /* 6.44 panel pass: state tag, four tabs in advanced mode, bigger text,
     stronger contrast and a compact HUD. Flat surfaces, one accent per skin,
     motion on transform and opacity only. */
  .sob{font:12.5px/1.45 "Bahnschrift","DIN Alternate","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;
    border-radius:14px;letter-spacing:.005em}
  .sob-body{scrollbar-width:thin;scrollbar-color:var(--line-2) transparent}
  .sob-body::-webkit-scrollbar{width:8px}
  .sob-body::-webkit-scrollbar-thumb{background:var(--line-2);border-radius:8px;border:2px solid var(--bg)}
  .sob-body::-webkit-scrollbar-track{background:transparent}
  .sob button,.sob a,.sob input,.sob textarea{font-family:inherit}
  .sob button:focus-visible,.sob a:focus-visible,.sob input:focus-visible,.sob textarea:focus-visible{outline:2px solid var(--acc);outline-offset:2px}

  .sob-head{padding:11px 14px;gap:8px;min-height:46px}
  .sob-head .sob-dot{order:0;width:8px;height:8px}
  .sob-dot{position:relative}
  .sob-dot.on::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:1px solid var(--on);opacity:0;animation:sob-ping 2.4s ease-out infinite}
  @keyframes sob-ping{0%{transform:scale(.6);opacity:.7}70%{transform:scale(1.7);opacity:0}100%{transform:scale(1.7);opacity:0}}
  .sob-title{order:1;font-size:12.5px;font-weight:700;letter-spacing:.01em;color:var(--acc-2)}
  .sob-state-tag{order:2;padding:1px 7px;border:1px solid var(--line);border-radius:999px;font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--mut);background:var(--raise)}
  .sob-state-tag.ok{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-state-tag.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line))}
  .sob-state-tag.bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
  .sob-theme{order:3;margin-left:auto;font-size:10.5px;padding:3px 9px;border-radius:7px;color:var(--mut);background:var(--raise)}
  .sob-mode{order:4;font-size:10.5px;padding:3px 9px;border-radius:7px;color:var(--mut);background:var(--raise)}
  .sob-theme:hover,.sob-mode:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover)}
  .sob-x{order:5;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:7px;background:transparent;color:var(--mut);font:inherit;font-size:16px;line-height:1;cursor:pointer}
  .sob-x:hover{color:var(--ink);background:var(--hover)}

  .sob-body{padding:14px 16px 16px;max-height:calc(100vh - 76px)}
  .sob-btn{padding:10px 14px;font-size:13px;font-weight:700;border-radius:10px;letter-spacing:.01em}
  .sob-btn:not(.stop):not(.ghost):not(.armed){background:var(--acc);color:#06140d;border-color:var(--acc)}
  .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc-2);border-color:var(--acc-2)}
  .sob[data-theme="light"] .sob-btn:not(.stop):not(.ghost):not(.armed){color:#fff}
  .sob[data-theme="light"] .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc-2);border-color:var(--acc-2);color:#fff}
  .sob-btn.stop{background:var(--stop-bg);color:var(--stop-ink);border-color:var(--stop-line)}
  .sob-btn.stop:hover{background:var(--stop-hover);border-color:var(--bad)}
  .sob-btn.ghost,.sob-btn.armed{padding:7px 12px;font-size:11.5px;border-radius:9px}
  .sob-btn.ghost{font-weight:600;color:var(--mut)}
  .sob-btn.armed{font-weight:700}
  .sob-seg{gap:4px;margin:10px 0 2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--raise)}
  .sob-seg button{padding:6px 8px;font-size:11.5px;font-weight:600;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--mut)}
  .sob-seg button:hover{color:var(--ink);background:var(--hover);border-color:transparent;transform:none}
  .sob-seg button:active{transform:scale(.98)}
  .sob-seg button.on{background:var(--acc-bg);color:var(--acc-2);border-color:var(--acc-line)}

  .sob-diag{gap:5px;margin:10px 0 2px;font-size:10.5px;font-weight:600;letter-spacing:.01em}
  .sob-diag span{display:inline-flex;align-items:center;gap:5px;padding:3px 8px 3px 7px;border-radius:999px;background:var(--raise);color:var(--mut);border:1px solid var(--line)}
  .sob-diag span::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dim);flex:0 0 auto}
  .sob-diag .ok{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-diag .ok::before{background:var(--acc)}
  .sob-diag .warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 40%,var(--line));background:color-mix(in srgb,var(--warn) 10%,var(--bg))}
  .sob-diag .warn::before{background:var(--warn)}
  .sob-diag .bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line));background:color-mix(in srgb,var(--bad) 12%,var(--bg))}
  .sob-diag .bad::before{background:var(--bad)}

  .sob-tabs{display:flex;gap:4px;margin:12px -16px 0;padding:8px 16px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--head);position:sticky;top:0;z-index:3}
  .sob-tab{flex:1;padding:6px 4px;font:inherit;font-size:11px;font-weight:600;letter-spacing:.02em;color:var(--mut);background:transparent;border:1px solid transparent;border-radius:7px;cursor:pointer;transition:transform 140ms ease,opacity 140ms ease}
  .sob-tab:hover{color:var(--ink);background:var(--hover)}
  .sob-tab:active{transform:scale(.97)}
  .sob-tab.on{color:var(--acc-2);background:var(--acc-bg);border-color:var(--acc-line)}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="play"] > [data-tab]:not([data-tab="play"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="stats"] > [data-tab]:not([data-tab="stats"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="tune"] > [data-tab]:not([data-tab="tune"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body[data-tab="config"] > [data-tab]:not([data-tab="config"]){display:none}
  .sob-panel[data-mode="advanced"] .sob-body > [data-tab]{animation:sob-tab-in 160ms ease-out}
  @keyframes sob-tab-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .sob-search-row{display:flex;align-items:center;gap:6px;margin:10px 0 2px}
  .sob-search{flex:1;min-width:0;font:inherit;font-size:11px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:5px 8px}
  .sob-search::placeholder{color:var(--dim)}
  .sob-search:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-search-n{font-size:10px;color:var(--dim);min-width:44px;text-align:right;font-variant-numeric:tabular-nums}
  .sob-search-x{cursor:pointer;font:inherit;font-size:12px;line-height:1;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px;padding:3px 7px}
  .sob-search-x:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-search-x:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-panel[data-mode="simple"] .sob-search-row{display:none}

  .sob-sec{margin:16px 0 8px;padding-top:12px;border-top:1px solid var(--line);font-size:10.5px;letter-spacing:.06em;color:var(--mut);font-weight:700;gap:6px}
  .sob-tabs + .sob-sec,.sob-search-row + .sob-sec{border-top:0;padding-top:0;margin-top:12px}
  .sob-sub{margin:10px 0 2px;font-size:10px;font-weight:600;letter-spacing:.05em;color:var(--dim)}
  .sob-mini{font-size:10.5px;padding:2px 8px;border-radius:6px;color:var(--mut);letter-spacing:.02em}
  .sob-mini:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover);transform:none}
  .sob-srv-now,.sob-skin-now{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-srv{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;margin:3px 0;padding:4px 8px;font:inherit;font-size:10px;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:6px;cursor:pointer;text-align:left}
  .sob-srv:hover{color:var(--ink);border-color:var(--line-2);background:var(--hover)}
  .sob-srv:active{transform:scale(.99)}
  .sob-srv:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-srv b{color:var(--ink);font-weight:600}
  .sob-srv span{color:var(--dim);font-variant-numeric:tabular-nums}
  .sob-srv-row,.sob-name-row,.sob-champ-row{display:flex;gap:4px;margin:4px 0}
  .sob-srv-row input,.sob-name-row input,.sob-champ-row input{flex:1;min-width:0;font:inherit;font-size:10px;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 6px}
  .sob-srv-row input::placeholder,.sob-name-row input::placeholder,.sob-champ-row input::placeholder{color:var(--dim)}
  .sob-srv-row input:focus-visible,.sob-name-row input:focus-visible,.sob-champ-row input:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-srv-row .sob-mini,.sob-name-row .sob-mini,.sob-champ-row .sob-mini{flex:0 0 auto}
  .sob-name-now{font-size:10px;color:var(--dim);margin:2px 0 6px}
  .sob-name-row{flex-wrap:wrap}
  .sob-name-hist{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
  .sob-name-chip{cursor:pointer;font:inherit;font-size:9.5px;color:var(--mut);background:var(--raise);border:1px solid var(--line);border-radius:999px;padding:2px 8px;transition:transform 160ms ease,color 160ms ease}
  .sob-name-chip:hover{color:var(--ink);border-color:var(--line-2)}
  .sob-name-chip:focus-visible{outline:1px solid var(--acc);outline-offset:1px}
  .sob-champ-msg{margin:6px 0 2px}
  .sob-champ-lab{font-size:10px;color:var(--dim);margin-bottom:2px}
  .sob-champ-line{font-size:10px;color:var(--dim);margin-top:4px}
  .sob-srv-row .sob-srv{flex:1;width:auto}
  .sob-srv-row .sob-bg-color{flex:0 0 34px;width:34px;height:22px;padding:1px;cursor:pointer}
  .sob-srv-saved{margin:2px 0 4px}
  .sob-srv-filter-row{margin:2px 0 4px}
  .sob-srv-count{flex:0 0 auto;font-size:10px;color:var(--dim);font-variant-numeric:tabular-nums;white-space:nowrap}
  .sob-lb{margin:2px 0 4px}
  .sob-lb-row{display:flex;align-items:center;gap:6px;padding:2px 0;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-lb-row.self{color:var(--ink)}
  .sob-lb-rank{flex:0 0 22px;color:var(--dim)}
  .sob-lb-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);font-weight:600}
  .sob-lb-score{flex:0 0 auto;color:var(--dim)}
  .sob-lb-row.self .sob-lb-name{color:var(--acc)}
  .sob-lb-line{margin:2px 0 4px;font-size:10px;color:var(--mut);font-variant-numeric:tabular-nums}
  .sob-keybox{margin:2px 0 6px}
  .sob-key-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:3px 0;font-size:10px;color:var(--mut)}
  .sob-key-row span{color:var(--mut)}
  .sob-key-btn{min-width:64px;text-align:center;font-variant-numeric:tabular-nums}
  .sob-key-btn.wait{color:var(--acc);border-color:var(--acc)}
  .sob-row{margin:1px -8px;padding:5px 8px;border-radius:8px;gap:10px;min-height:30px}
  .sob-row:hover{background:var(--hover)}
  .sob-lab{font-size:12px;color:var(--ink-2);flex:1}
  .sob-row:has(.sob-check:checked) .sob-lab{color:var(--ink)}
  .sob-check{width:16px;height:16px;accent-color:var(--acc)}
  .sob-slider{margin:10px 0 6px}
  .sob-slider .top{margin-bottom:2px}
  .sob-slider .name{font-size:11.5px;color:var(--mut)}
  .sob-slider .val{font-size:11.5px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
  .sob input[type=range]{height:22px}
  .sob input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:var(--line)}
  .sob input[type=range]::-webkit-slider-thumb{width:14px;height:14px;margin-top:-5px;box-shadow:0 0 0 3px var(--acc-bg)}
  .sob input[type=range]::-moz-range-track{height:4px;border-radius:999px;background:var(--line)}
  .sob input[type=range]::-moz-range-thumb{width:14px;height:14px}

  .sob-runs span,.sob-life span,.sob-health span,.sob-insight span,.sob-week span,.sob-records span,.sob-trace span{padding:7px 9px;border-radius:9px;background:var(--raise);border-color:var(--line)}
  .sob-runs i,.sob-life i,.sob-health i,.sob-insight i,.sob-week i,.sob-records i,.sob-trace i{font-size:10px;letter-spacing:.04em;color:var(--dim)}
  .sob-runs b,.sob-life b,.sob-health b,.sob-insight b,.sob-week b,.sob-records b,.sob-trace b{font-size:13.5px;font-weight:700;color:var(--ink)}
  .sob-rate,.sob-survive,.sob-kpm{margin:0 0 3px;font-size:11px;line-height:1.45;color:var(--mut)}
  .sob-rate b,.sob-survive b,.sob-kpm b{color:var(--ink-2);font-weight:600}
  .sob-rate.fast b{color:var(--acc)}
  .sob-loop.ok b,.sob-fpsrow.ok b{color:var(--acc-2)}
  .sob-loop.warn b,.sob-fpsrow.warn b{color:var(--warn)}
  .sob-loop.bad b,.sob-fpsrow.bad b,.sob-tilt.bad b,.sob-pace.down b,.sob-boost.full b{color:var(--bad)}
  .sob-pace.up b{color:var(--acc-2)}
  .sob-sesscard{margin:8px 0 2px;padding:8px 10px;border-radius:9px;font-size:10.5px;line-height:1.5;gap:4px 0}
  .sob-hist{border-radius:9px}
  .sob-hist .row{padding:6px 9px;font-size:11.5px;gap:8px}
  .sob-hist .row b{min-width:46px;font-weight:700}
  .sob-hist .empty{padding:8px 9px;font-size:10.5px}
  .sob-goal{grid-template-columns:42px 1fr 78px;gap:8px;font-size:11px}
  .sob-goal i{font-size:10px;color:var(--mut)}
  .sob-goal b{font-size:11px}
  .sob-track{height:7px}
  .sob-sgoal{gap:7px}
  .sob-sgoal-mode{font-size:10.5px;padding:4px 10px;border-radius:7px}
  .sob-sgoal-input{font-size:11px;padding:4px 7px;width:68px;border-radius:7px}
  .sob-sgoal-val{font-size:11.5px}
  .sob-sgoal-note,.sob-sgoal-eta,.sob-sgoal-hist{font-size:10.5px}
  .sob-runbars{height:40px;padding:7px 9px 0;border-radius:9px;gap:4px}
  .sob-runline{font-size:10px;margin:0 0 5px}
  .sob-bars{height:46px;gap:6px}
  .sob-bday{font-size:9.5px}
  .sob-lastbars{height:38px;gap:3px}
  .sob-filters{gap:4px}
  .sob-filter{font-size:10.5px;padding:5px 0;border-radius:7px}
  .sob-trace-why,.sob-trace-mix,.sob-hstatus,.sob-focus,.sob-causes{font-size:10.5px;line-height:1.5}
  .sob-io{font:10.5px/1.5 ui-monospace,Consolas,monospace;padding:8px 9px;border-radius:9px;min-height:56px}

  .sob-foot{margin:14px -16px -16px;padding:9px 16px 10px;background:var(--head);border-top:1px solid var(--line);font-size:10.5px;line-height:1.75;bottom:-16px}
  .sob-foot b{display:inline-block;padding:0 4px;border:1px solid var(--line);border-radius:4px;background:var(--raise);font-size:9.5px;line-height:1.5;color:var(--ink-2);font-weight:600}
  .sob-foot a{font-size:10px;padding:2px 9px}
  .sob-note{font-size:10px}
  .sob-saved{margin:8px 0 0;font-size:10.5px;color:var(--acc-2);min-height:14px}
  .sob-pick{gap:5px;padding:8px;border-radius:10px}
  .sob-pick button{flex:1 1 28%;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:5px 6px;font-size:10.5px;border-radius:7px}
  .sob-pick button::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--dim);flex:0 0 auto}
  .sob-pick button[data-theme-option="carbon"]::before{background:#3ddc8f}
  .sob-pick button[data-theme-option="ember"]::before{background:#ff8a4c}
  .sob-pick button[data-theme-option="moss"]::before{background:#a8d95b}
  .sob-pick button[data-theme-option="tide"]::before{background:#49c6e5}
  .sob-pick button[data-theme-option="light"]::before{background:#f7f8f4;box-shadow:inset 0 0 0 1px #bfc9bd}
  .sob-pick button[data-theme-option="rgb"]::before{background:#3ddc8f;box-shadow:3px 0 0 #49c6e5,-3px 0 0 #ff8a4c}

  .sob-hud{width:244px;padding:12px 14px 13px;border-radius:14px}
  .sob-hrow{margin-bottom:4px;gap:8px}
  .sob-state{font-size:11px;letter-spacing:.05em;font-weight:700}
  .sob-fps{font-size:10.5px}
  .sob-big{font-size:32px;font-weight:700;letter-spacing:-.01em}
  .sob-big em{font-size:10.5px}
  .sob-delta{font-size:11px;font-weight:600}
  .sob-spark{height:28px;margin:4px 0 6px}
  .sob-radar{height:104px;margin:2px 0 6px;border-radius:10px}
  .sob-minimap{margin:0 auto 6px;border-radius:12px}
  .sob-alert{padding:6px 9px;border-radius:9px;font-size:11px;margin:2px 0 5px}
  .sob-alert.warn{background:color-mix(in srgb,var(--warn) 12%,var(--bg))}
  .sob-alert.bad{background:color-mix(in srgb,var(--bad) 14%,var(--bg))}
  .sob-hline{font-size:10.5px;margin-top:4px;gap:8px}
  .sob-hline b{min-width:38px;color:var(--mut)}
  .sob-gauge{font-size:11px;letter-spacing:.14em}

  .sob-stats{padding:8px 12px;gap:12px;font-size:11.5px;border-radius:12px}
  .sob-stat{padding:2px 6px;gap:5px}
  .sob-stat i{font-size:10.5px;color:var(--dim)}
  .sob-stat b{font-size:12px;font-weight:700}
  .sob-stats-x{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px}
  .sob-stats-x:hover{background:var(--hover)}

  .sob-recap{width:300px;margin-left:-150px;padding:12px 14px;border-radius:14px}
  .sob-recap-head{font-size:11.5px;margin-bottom:8px;letter-spacing:.03em}
  .sob-recap-best{font-size:10px;padding:2px 8px}
  .sob-recap-grid{gap:6px}
  .sob-recap-grid span{padding:7px 8px;border-radius:9px}
  .sob-recap-grid i{font-size:10px}
  .sob-recap-grid b{font-size:13px;font-weight:700}
  .sob-recap-hint{font-size:10px;margin-top:8px}
  .sob-goal-alert{width:320px;margin-left:-160px;padding:12px 14px;border-radius:14px}
  .sob-goal-alert b{font-size:12px}
  .sob-goal-alert span{font-size:12px}
  .sob-goal-alert i{font-size:10px}
  .sob-chip{width:auto;min-width:34px;height:32px;padding:0 12px;border-radius:999px;font-size:11px;letter-spacing:.03em}

  @media (max-width:560px){
    .sob-stats{left:10px;right:10px;gap:8px;padding:6px 8px;font-size:10.5px;overflow:hidden}
    .sob-stat{padding:1px 2px;gap:3px;white-space:nowrap}
    .sob-stat i{font-size:9.5px}
    .sob-stat b{font-size:10.5px}
    .sob-panel{top:52px;left:10px;right:10px;width:auto}
    .sob-body{max-height:calc(100vh - 108px);padding:12px 14px 14px}
    .sob-tabs{margin:10px -14px 0;padding:7px 14px}
    .sob-foot{margin:12px -14px -14px;padding:8px 14px 9px}
    .sob-hud{left:10px;bottom:10px;width:calc(100vw - 20px)}
    .sob-recap{left:10px;right:10px;width:auto;margin-left:0}
    .sob-goal-alert{left:10px;right:10px;width:auto;margin-left:0}
  }
  @media (max-width:380px){
    .sob-stats{gap:5px;padding:5px 6px}
    .sob-stat i{font-size:9px}
    .sob-stat b{font-size:10px}
  }
  /* 6.71 UI pass: one type scale, one spacing rhythm, bigger touch targets,
     a real checkbox and slider, a sticky footer that never clips, and hover
     feedback only where a pointer can hover. */
  .sob{--r-1:7px;--r-2:8px;--r-3:10px;--r-4:12px}
  .sob-head{padding:12px 14px;gap:8px;min-height:48px}
  .sob-title{font-size:13px}
  .sob-state-tag{padding:2px 8px;font-size:10.5px}
  .sob-theme,.sob-mode{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:26px;padding:4px 10px;font-size:11px;border-radius:var(--r-2)}
  .sob-theme::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--acc);box-shadow:0 0 0 2px var(--acc-bg);flex:0 0 auto}
  .sob-panel[data-mode="advanced"] .sob-mode{color:var(--acc-2);border-color:var(--acc-line);background:var(--acc-bg)}
  .sob-x{width:28px;height:28px;font-size:17px;border-radius:var(--r-2)}
  .sob-tab{min-height:34px;padding:8px 4px;font-size:11.5px;border-radius:var(--r-2)}
  .sob-tab.on{font-weight:700}
  .sob-search{min-height:30px;padding:6px 9px;font-size:11.5px;border-radius:var(--r-2)}
  .sob-search-x{min-height:30px;padding:4px 9px;border-radius:var(--r-2)}
  .sob-search-n{font-size:10.5px}
  .sob-sec{margin:14px 0 6px;padding-top:10px;font-size:11px;letter-spacing:.07em;gap:6px}
  .sob-sub{margin:12px 0 4px;padding-left:8px;border-left:2px solid var(--line-2);font-size:10.5px;font-weight:700;letter-spacing:.06em}
  .sob-mini{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:24px;padding:3px 9px;font-size:11px;border-radius:var(--r-1)}
  .sob-btn{min-height:42px;padding:11px 14px;font-size:13px;border-radius:var(--r-3)}
  .sob-btn.ghost,.sob-btn.armed{min-height:32px;padding:6px 12px;font-size:12px;border-radius:var(--r-2)}
  .sob-btn:active{transform:scale(.97)}
  .sob-seg button{min-height:32px;padding:7px 8px;font-size:12px;border-radius:var(--r-1)}
  .sob-row{min-height:36px;margin:2px -8px;padding:6px 8px;gap:10px;border-radius:9px}
  .sob-lab{font-size:12.5px;line-height:1.35}
  .sob-check{-webkit-appearance:none;appearance:none;width:18px;height:18px;padding:0;margin:0;flex:0 0 auto;border:1.5px solid var(--dim);border-radius:6px;background:var(--bg);cursor:pointer;transition:transform 140ms ease}
  .sob-check:hover{border-color:var(--acc)}
  .sob-check:active{transform:scale(.94)}
  .sob-check:checked{border-color:var(--acc);background:var(--acc) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5' fill='none' stroke='%2306140d' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/12px 12px no-repeat}
  .sob[data-theme="light"] .sob-check:checked{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-6.5' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}
  .sob-slider{margin:12px 0 6px}
  .sob-slider .top{margin-bottom:4px}
  .sob-slider .name{font-size:12px}
  .sob-slider .val{font-size:12px;font-weight:600}
  .sob input[type=range]{height:26px}
  .sob input[type=range]::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:var(--line-2)}
  .sob input[type=range]::-webkit-slider-thumb{width:16px;height:16px;margin-top:-6px;border:2px solid var(--bg);border-radius:50%;background:var(--acc);box-shadow:0 0 0 1px var(--acc-line),0 0 0 4px var(--acc-bg);transition:transform 140ms ease}
  .sob input[type=range]:hover::-webkit-slider-thumb{transform:scale(1.08)}
  .sob input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--acc)}
  .sob input[type=range]::-moz-range-track{height:4px;border-radius:999px;background:var(--line-2)}
  .sob input[type=range]::-moz-range-thumb{width:16px;height:16px;border:2px solid var(--bg);border-radius:50%;background:var(--acc);box-shadow:0 0 0 1px var(--acc-line),0 0 0 4px var(--acc-bg)}
  .sob-runs,.sob-life,.sob-week,.sob-records,.sob-health,.sob-insight,.sob-trace{gap:6px}
  .sob-runs span,.sob-life span,.sob-health span,.sob-insight span,.sob-week span,.sob-records span,.sob-trace span{padding:8px 10px;gap:2px;border-radius:var(--r-3)}
  .sob-runs i,.sob-life i,.sob-health i,.sob-insight i,.sob-week i,.sob-records i,.sob-trace i{font-size:10px;letter-spacing:.05em}
  .sob-runs b,.sob-life b,.sob-health b,.sob-insight b,.sob-week b,.sob-records b,.sob-trace b{font-size:14px}
  .sob-sesscard{margin:10px 0 2px;padding:10px 12px;border-radius:var(--r-3);font-size:11px;line-height:1.55;gap:5px 0}
  .sob-hist{border-radius:var(--r-3)}
  .sob-hist .row{padding:7px 10px;font-size:12px;gap:8px}
  .sob-hist .empty{padding:10px;font-size:11px;text-align:center;color:var(--mut)}
  .sob-runbars{height:44px;padding:8px 10px 0;border-radius:var(--r-3)}
  .sob-rbar-empty{flex:1;text-align:center;font-size:11px;line-height:28px;color:var(--mut)}
  .sob-goals{gap:7px}
  .sob-goal{grid-template-columns:44px 1fr 82px;gap:8px;font-size:11px}
  .sob-goal i{font-size:10px}
  .sob-goal b{font-size:11.5px}
  .sob-track{height:8px}
  .sob-daykills{font-size:10.5px}
  .sob-sgoal{gap:7px}
  .sob-sgoal-mode{min-height:28px;padding:4px 10px;font-size:11px;border-radius:var(--r-2)}
  .sob-sgoal-input{min-height:28px;padding:4px 8px;font-size:11.5px;border-radius:var(--r-2)}
  .sob-sgoal-val{font-size:12px}
  .sob-sgoal-note,.sob-sgoal-eta,.sob-sgoal-hist{font-size:10.5px}
  .sob-filters{gap:5px}
  .sob-filter{min-height:28px;padding:5px 0;font-size:11px;border-radius:var(--r-2)}
  .sob-focus{margin:4px 0;font-size:11px;line-height:1.5}
  .sob-trace-why,.sob-trace-mix,.sob-hstatus,.sob-causes{font-size:11px;line-height:1.5}
  .sob-week-delta{min-height:26px;padding:4px 10px;font-size:10.5px}
  .sob-lb-row{padding:3px 0;font-size:11px}
  .sob-lb-line{font-size:11px}
  .sob-keybox{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px}
  .sob-key-row{margin:0;font-size:10.5px;gap:6px}
  .sob-key-btn{min-width:56px;min-height:24px;padding:2px 8px;font-size:10.5px}
  .sob-name-chip{min-height:22px;padding:2px 8px;font-size:10.5px}
  .sob-name-now{font-size:10.5px}
  .sob-srv-now,.sob-skin-now{font-size:11px}
  .sob-champ-lab,.sob-champ-line{font-size:10.5px}
  .sob-srv{min-height:32px;margin:4px 0;padding:6px 9px;font-size:11px;border-radius:var(--r-2)}
  .sob-srv b{font-size:11.5px}
  .sob-srv-row,.sob-name-row,.sob-champ-row{gap:6px;margin:4px 0}
  .sob-srv-row input,.sob-name-row input,.sob-champ-row input{min-height:28px;padding:5px 8px;font-size:11.5px;border-radius:var(--r-2)}
  .sob-srv-row .sob-mini,.sob-name-row .sob-mini,.sob-champ-row .sob-mini{min-height:28px}
  .sob-io{min-height:52px;padding:7px 9px;font-size:10.5px;line-height:1.45;border-radius:var(--r-3)}
  .sob-diag{gap:5px;margin:10px 0 2px;font-size:11px}
  .sob-diag span{padding:4px 9px 4px 8px}
  .sob-saved{font-size:11px}
  .sob-pick{gap:6px;margin:4px 0 12px;padding:10px;border-radius:var(--r-4)}
  .sob-pick button{min-height:30px;padding:6px 8px;font-size:11px;border-radius:var(--r-2)}
  .sob-pick-accent .sob-pick-label{font-size:11px}
  .sob-pick-accent input[type=color]{width:34px;height:26px;border-radius:var(--r-1)}
  .sob-pick-accent button{min-height:26px;padding:4px 9px;font-size:10.5px}
  .sob-body{padding-bottom:0}
  .sob-foot{margin:16px -16px 0;padding:10px 16px 14px;bottom:0;font-size:10.5px;line-height:1.75}
  .sob-foot b{padding:0 4px;font-size:9.5px}
  .sob-foot a{padding:3px 10px;font-size:10.5px}
  .sob-note{margin-top:5px;font-size:10px;line-height:1.5}
  .sob-recap-head{font-size:12px}
  .sob-recap-grid b{font-size:14px}
  .sob-recap-grid i{font-size:10px}
  .sob-recap-hint{font-size:10.5px}
  .sob-goal-alert b,.sob-goal-alert span{font-size:12px}
  .sob-goal-alert i{font-size:10.5px}
  .sob-chip{width:36px;height:36px;font-size:12px}
  .sob-hud{padding:12px 14px 14px}
  .sob-big{font-size:32px;line-height:1.05}
  .sob-hline{margin-top:5px;font-size:11px}
  .sob-hline b{min-width:40px}
  .sob-gauge{font-size:11.5px}
  @media (min-width:561px){
    .sob-panel{width:320px}
    .sob-hud{width:248px}
    .sob-stats{padding:8px 12px;gap:12px;font-size:11.5px}
    .sob-stat{padding:3px 7px;border-radius:var(--r-1)}
    .sob-stat i{font-size:10.5px}
    .sob-stat b{font-size:12.5px}
  }
  @media (max-width:560px){
    .sob-foot{margin:12px -14px 0;padding:8px 14px 12px}
  }
  @media (hover:none){
    .sob-btn:hover,.sob-mini:hover,.sob-srv:hover,.sob-tab:hover,.sob-pick button:hover,.sob-stat:hover,.sob-seg button:hover,.sob-theme:hover,.sob-mode:hover,.sob-x:hover,.sob-stats-x:hover,.sob-foot a:hover,.sob-foot a.new:hover,.sob-name-chip:hover,.sob-chip:hover,.sob-sgoal-mode:hover,.sob-filter:hover,.sob-search-x:hover,.sob-rbar:hover em,.sob-recbars .sob-rb:hover .sob-rb-fill,.sob input[type=range]:hover::-webkit-slider-thumb{transform:none}
    .sob-btn:hover{background:var(--acc-bg)}
    .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc);border-color:var(--acc)}
    .sob[data-theme="light"] .sob-btn:not(.stop):not(.ghost):not(.armed):hover{background:var(--acc);color:#fff}
    .sob-btn.stop:hover{background:var(--stop-bg);border-color:var(--stop-line)}
    .sob-btn.ghost:hover{background:transparent;color:var(--mut);border-color:var(--line)}
    .sob-btn.armed:hover{background:var(--acc-bg)}
    .sob-x:hover,.sob-mini:hover,.sob-srv:hover,.sob-tab:hover,.sob-pick button:hover,.sob-stat:hover,.sob-seg button:hover,.sob-stats-x:hover,.sob-search-x:hover{background:transparent}
    .sob-theme:hover,.sob-mode:hover,.sob-sgoal-mode:hover,.sob-filter:hover,.sob-name-chip:hover{background:var(--raise)}
    .sob-tab.on:hover,.sob-pick button.on:hover,.sob-seg button.on:hover,.sob-sgoal-mode.on:hover,.sob-filter.on:hover{background:var(--acc-bg)}
    .sob-foot a:hover{background:var(--raise)}
    .sob-foot a.new:hover{background:var(--acc-bg)}
    .sob-chip:hover{background:var(--head)}
    .sob-row:hover{background:transparent}
  }
  @media (prefers-reduced-motion:reduce){.sob,.sob *{transition:none!important;animation:none!important}.sob[data-theme="rgb"]{--sl-hue:190}}
  @media (prefers-reduced-motion:reduce){.sob *::before,.sob *::after{animation:none!important;transition:none!important}}
  `;

  const styleEl = document.createElement("style");
  styleEl.textContent = CSS;
  (document.head || document.documentElement).appendChild(styleEl);
