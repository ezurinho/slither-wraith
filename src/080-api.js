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
