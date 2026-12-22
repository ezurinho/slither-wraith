  /* ---------------- grid ---------------- */

  class Grid {
    constructor(cell, stride) {
      this.cell = cell;
      this.stride = stride || 3;
      this.cells = new Map();
    }
    clear() {
      this.cells.clear();
    }
    add(x, y, r, vx, vy) {
      const k = Math.floor(x / this.cell) + "|" + Math.floor(y / this.cell);
      let a = this.cells.get(k);
      if (!a) {
        a = [];
        this.cells.set(k, a);
      }
      if (this.stride === 5) a.push(x, y, r, vx || 0, vy || 0);
      else a.push(x, y, r);
    }
    near(x, y, r, cb) {
      const c = this.cell;
      const s = this.stride;
      const x0 = Math.floor((x - r) / c);
      const x1 = Math.floor((x + r) / c);
      const y0 = Math.floor((y - r) / c);
      const y1 = Math.floor((y + r) / c);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          const a = this.cells.get(ix + "|" + iy);
          if (!a) continue;
          for (let i = 0; i < a.length; i += s) cb(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]);
        }
      }
    }
  }

  const bodyGrid = new Grid(80, 5);
  const foodGrid = new Grid(96);
