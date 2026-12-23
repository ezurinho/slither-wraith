  /* ---------------- api ---------------- */

  function api() {
    const self = window.slither;
    if (!self || self.dead) return null;
    if (window.playing === false) return null;

    const snakes = window.slithers || window.snakes || [];
    const foods = window.foods || [];
    const foodCount =
      typeof window.foods_c === "number" ? Math.min(window.foods_c, foods.length) : foods.length;

    return { self: self, snakes: snakes, foods: foods, foodCount: foodCount };
  }

  function radiusOf(s) {
    const sc = typeof s.sc === "number" ? s.sc : 1;
    return Math.max(6, sc * 14.5);
  }

  // Server address shown in diagnostics: the game keeps the chosen server in
  // window.bso (ip and po). A plain server_ip string is a fallback.
  function serverLabel(win) {
    const w = win || window;
    const b = w && w.bso;
    if (b && typeof b === "object") {
      const ip = typeof b.ip === "string" ? b.ip.trim() : "";
      const po = b.po != null ? String(b.po).trim() : "";
      if (ip) return ip + (po ? ":" + po : "");
    }
    if (w && typeof w.server_ip === "string" && w.server_ip.trim()) return w.server_ip.trim();
    return "";
  }
