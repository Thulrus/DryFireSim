// One-parameter radial lens model. Radius is normalised by half the image diagonal.
import { fitHomography, project } from './homography.js';

export class Lens {
  constructor(w, h, k1 = 0) {
    this.cx = (w - 1) / 2; this.cy = (h - 1) / 2; this.r2 = 1 / (this.cx ** 2 + this.cy ** 2); this.k1 = k1;
  }
  undistort([x, y]) {
    if (!this.k1) return [x, y];
    const dx = x - this.cx, dy = y - this.cy, f = 1 + this.k1 * (dx * dx + dy * dy) * this.r2;
    return [this.cx + dx * f, this.cy + dy * f];
  }
  distort([x, y]) {
    if (!this.k1) return [x, y];
    const ux = x - this.cx, uy = y - this.cy;
    let dx = ux, dy = uy;
    for (let i = 0; i < 6; i++) { const f = 1 + this.k1 * (dx * dx + dy * dy) * this.r2; dx = ux / f; dy = uy / f; }
    return [this.cx + dx, this.cy + dy];
  }
}

/** Collects marker corners from varied views and finds the k1 that makes them most planar. */
export class LensCalibrator {
  constructor(w, h) { this.w = w; this.h = h; this.frames = []; this.cells = new Set(); }
  get progress() { return Math.min(1, this.frames.length / 40); }
  add(src, dst) {
    if (src.length < 16 || this.frames.length >= 60) return;
    let mx = 0, my = 0;
    for (const p of dst) { mx += p[0]; my += p[1]; }
    mx /= dst.length; my /= dst.length;
    // Keep views only when the screen sits somewhere new in the image.
    const near = this.frames.some(f => Math.hypot(f.mx - mx, f.my - my) < this.w * 0.012);
    if (!near) this.frames.push({ src, dst, mx, my });
  }
  cost(k1) {
    const lens = new Lens(this.w, this.h, k1);
    let sum = 0, n = 0;
    for (const f of this.frames) {
      const und = f.dst.map(p => lens.undistort(p)), H = fitHomography(f.src, und);
      if (!H) continue;
      f.src.forEach((s, i) => {
        const p = project(H, s[0], s[1]);
        sum += (p[0] - und[i][0]) ** 2 + (p[1] - und[i][1]) ** 2; n++;
      });
    }
    return n ? Math.sqrt(sum / n) : Infinity;
  }
  solve() {
    if (this.frames.length < 8) return null;
    let a = -0.35, b = 0.35;
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a), d = a + g * (b - a), fc = this.cost(c), fd = this.cost(d);
    for (let i = 0; i < 24; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = this.cost(c); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = this.cost(d); }
    }
    const k1 = (a + b) / 2, before = this.cost(0), after = this.cost(k1);
    // Do not add a correction that the data does not support.
    return after < before * 0.97 ? { k1, before, after } : { k1: 0, before, after: before };
  }
}
