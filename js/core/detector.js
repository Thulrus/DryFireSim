// Finds the screen markers in a grayscale image and fits the screen-to-camera homography.
import { CELLS, cellIsWhite, markerCorners, matchCode, squareToQuad } from './markers.js';
import { fitHomography, project } from './homography.js';
import { Lens } from './lens.js';

const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) SRGB_TO_LIN[i] = Math.pow(i / 255, 2.2) * 255;

/** Bilinear sample linearized from sRGB (gamma 2.2) so optical blur edges stay symmetric. */
function bilinearLin(g, w, h, x, y) {
  if (x < 0 || y < 0 || x > w - 1.001 || y > h - 1.001) return -1;
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi;
  const a = SRGB_TO_LIN[g[i]], b = SRGB_TO_LIN[g[i + 1]];
  const c = SRGB_TO_LIN[g[i + w]], d = SRGB_TO_LIN[g[i + w + 1]];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** Lightweight separable [1, 2, 1] smooth into `out` to suppress pixel noise before thresholding. */
function smooth3(g, w, h, tmp, out) {
  for (let y = 0; y < h; y++) {
    const row = y * w;
    tmp[row] = g[row];
    for (let x = 1; x < w - 1; x++) tmp[row + x] = (g[row + x - 1] + 2 * g[row + x] + g[row + x + 1] + 2) >> 2;
    tmp[row + w - 1] = g[row + w - 1];
  }
  for (let x = 0; x < w; x++) {
    out[x] = tmp[x];
    for (let y = 1; y < h - 1; y++) {
      const i = y * w + x;
      out[i] = (tmp[i - w] + 2 * tmp[i] + tmp[i + w] + 2) >> 2;
    }
    out[(h - 1) * w + x] = tmp[(h - 1) * w + x];
  }
}

/** Dark pixels relative to the local mean. */
function threshold(g, w, h, bin) {
  const W = w + 1, sum = threshold.sum?.length === W * (h + 1) ? threshold.sum : (threshold.sum = new Uint32Array(W * (h + 1)));
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x < w; x++) { run += g[y * w + x]; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + run; }
  }
  const r = Math.max(8, Math.round(w / 24));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = sum[y1 * W + x1] - sum[y0 * W + x1] - sum[y1 * W + x0] + sum[y0 * W + x0];
      bin[y * w + x] = (g[y * w + x] + 4) * (y1 - y0) * (x1 - x0) < s ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) bin[x] = bin[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) bin[y * w] = bin[y * w + w - 1] = 0;
}

const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];

/** Traces dark regions and returns convex quads. */
function findQuads(bin, w, h) {
  const quads = [], off = DX.map((d, i) => DY[i] * w + d), maxLen = 4 * (w + h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const s = y * w + x;
    if (bin[s] !== 1 || bin[s - 1] !== 0) continue;
    const pts = [];
    let p = s, dir = 7, closed = false;
    for (let n = 0; n < maxLen; n++) {
      pts.push(p); bin[p] = 2;
      let k = 0, d = (dir + 6) & 7; // start searching from behind
      for (; k < 8; k++, d = (d + 1) & 7) if (bin[p + off[d]]) break;
      if (k === 8) break;
      p += off[d]; dir = d;
      if (p === s) { closed = true; break; }
    }
    if (!closed || pts.length < 36) continue;
    const q = quadFrom(pts, w);
    if (q) quads.push(q);
  }
  return quads;
}

function quadFrom(pts, w) {
  const n = pts.length, X = i => pts[i] % w, Y = i => (pts[i] / w) | 0;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += X(i); my += Y(i); }
  mx /= n; my /= n;
  const far = (x, y) => { let b = 0, bd = -1; for (let i = 0; i < n; i++) { const d = (X(i) - x) ** 2 + (Y(i) - y) ** 2; if (d > bd) { bd = d; b = i; } } return b; };
  const a = far(mx, my), c = far(X(a), Y(a));
  const ax = X(a), ay = Y(a), dx = X(c) - ax, dy = Y(c) - ay, len = Math.hypot(dx, dy);
  if (len < 12) return null;
  let b = -1, d = -1, bm = 0, dm = 0;
  for (let i = 0; i < n; i++) {
    const s = ((X(i) - ax) * dy - (Y(i) - ay) * dx) / len;
    if (s > bm) { bm = s; b = i; } else if (s < dm) { dm = s; d = i; }
  }
  if (b < 0 || d < 0 || bm < len * 0.2 || -dm < len * 0.2) return null;
  // In image coordinates (y down) this order is clockwise.
  let q = [a, b, c, d].map(i => [X(i), Y(i)]);
  let area = 0;
  for (let i = 0; i < 4; i++) { const u = q[i], v = q[(i + 1) & 3]; area += u[0] * v[1] - u[1] * v[0]; }
  if (area < 0) { q = [q[0], q[3], q[2], q[1]]; area = -area; }
  if (area < 200) return null;
  const tol = 1.6 + Math.sqrt(area / 2) * 0.035;
  let bad = 0;
  for (let i = 0; i < n; i++) {
    let m = Infinity;
    for (let k = 0; k < 4; k++) {
      const u = q[k], v = q[(k + 1) & 3], ex = v[0] - u[0], ey = v[1] - u[1];
      m = Math.min(m, Math.abs((X(i) - u[0]) * ey - (Y(i) - u[1]) * ex) / Math.hypot(ex, ey));
    }
    if (m > tol) bad++;
  }
  return bad > n * 0.04 ? null : q;
}

/** Samples the 6x6 cells. Returns values and the black/white midpoint, or null when contrast is too low. */
function sampleCells(g, w, h, quad) {
  const T = squareToQuad(quad), v = new Float32Array(36);
  let lo = Infinity, hi = -Infinity;
  for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
    let s = 0;
    for (let k = 0; k < 5; k++) {
      const ox = k === 1 ? -0.18 : k === 2 ? 0.18 : 0, oy = k === 3 ? -0.18 : k === 4 ? 0.18 : 0;
      const [x, y] = project(T, (c + 0.5 + ox) / CELLS, (r + 0.5 + oy) / CELLS), b = bilinearLin(g, w, h, x, y);
      if (b < 0) return null;
      s += b;
    }
    s /= 5; v[r * CELLS + c] = s;
    if (s < lo) lo = s; if (s > hi) hi = s;
  }
  return hi - lo < 16 ? null : { v, mid: (lo + hi) / 2 };
}

function decode(g, w, h, quad) {
  const s = sampleCells(g, w, h, quad);
  if (!s) return null;
  let code = 0, border = 0;
  for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
    const white = s.v[r * CELLS + c] > s.mid;
    if (r === 0 || c === 0 || r === 5 || c === 5) border += white; else if (white) code |= 1 << (15 - ((r - 1) * 4 + (c - 1)));
  }
  if (border > 2) return null;
  const m = matchCode(code);
  if (!m) return null;
  // The code matched after `rot` clockwise turns, so the marker's own top-left is further along the quad.
  const k = (4 - m.rot) & 3;
  return { id: m.id, corners: [0, 1, 2, 3].map(i => quad[(i + k) & 3]) };
}

function matches(g, w, h, quad, id) {
  const s = sampleCells(g, w, h, quad);
  if (!s) return false;
  let wrong = 0;
  for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) wrong += (s.v[r * CELLS + c] > s.mid) !== cellIsWhite(id, r, c);
  return wrong <= 4;
}

/** Fits a line to the subpixel dark-to-bright crossings along one marker edge. */
function fitEdge(g, w, h, a, b, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 8) return null;
  const nx = dy / len, ny = -dx / len; // outward for clockwise corners
  const n = Math.min(120, Math.max(8, Math.round(len * 0.84)));
  const step = 0.5, m = Math.ceil(r / step), prof = new Float32Array(2 * m + 1), pts = [];
  for (let i = 0; i < n; i++) {
    const t = 0.08 + 0.84 * (i + 0.5) / n, px = a[0] + dx * t, py = a[1] + dy * t;
    let ok = true;
    for (let k = -m; k <= m; k++) {
      const v = bilinearLin(g, w, h, px + nx * k * step, py + ny * k * step);
      if (v < 0) { ok = false; break; }
      prof[k + m] = v;
    }
    if (!ok) continue;
    let best = 0, at = -1;
    for (let k = 1; k < 2 * m; k++) { const d = prof[k + 1] - prof[k - 1]; if (d > best) { best = d; at = k; } }
    if (at < 0 || best < 4) continue;
    // Plateaus either side of the edge, then the midpoint crossing nearest the steepest point.
    const lo0 = Math.max(0, at - 4), hi0 = Math.min(2 * m, at + 4);
    let lo = Infinity, hi = -Infinity;
    for (let k = lo0; k <= at; k++) lo = Math.min(lo, prof[k]);
    for (let k = at; k <= hi0; k++) hi = Math.max(hi, prof[k]);
    if (hi - lo < 10) continue;
    const mid = (lo + hi) / 2;
    let cross = null;
    for (let k = lo0; k < hi0; k++) if (prof[k] <= mid && prof[k + 1] > mid) {
      const c = k + (mid - prof[k]) / (prof[k + 1] - prof[k]);
      if (cross === null || Math.abs(c - at) < Math.abs(cross - at)) cross = c;
    }
    if (cross === null) continue;
    const o = (cross - m) * step;
    pts.push([px + nx * o, py + ny * o]);
  }
  if (pts.length < Math.max(5, n * 0.5)) return null;
  let use = pts, line = null;
  for (let pass = 0; pass < 3; pass++) {
    let mx = 0, my = 0;
    for (const p of use) { mx += p[0]; my += p[1]; }
    mx /= use.length; my /= use.length;
    let xx = 0, xy = 0, yy = 0;
    for (const p of use) { const u = p[0] - mx, v = p[1] - my; xx += u * u; xy += u * v; yy += v * v; }
    const th = 0.5 * Math.atan2(2 * xy, xx - yy), A = -Math.sin(th), B = Math.cos(th);
    line = [A, B, -(A * mx + B * my)];
    const res = pts.map(p => Math.abs(line[0] * p[0] + line[1] * p[1] + line[2]));
    const med = res.slice().sort((p, q) => p - q)[res.length >> 1], lim = Math.max(0.15, med * 3.5);
    use = pts.filter((_, i) => res[i] <= lim);
    if (use.length < 5) return null;
  }
  return line;
}

function meet(p, q) {
  const d = p[0] * q[1] - p[1] * q[0];
  return Math.abs(d) < 1e-6 ? null : [(p[1] * q[2] - p[2] * q[1]) / d, (p[2] * q[0] - p[0] * q[2]) / d];
}

/** Subpixel corners, searching first widely and then close to the edge. */
function refine(g, w, h, quad, wide) {
  let q = quad;
  for (let pass = 0; pass < 2; pass++) {
    let side = 0;
    for (let i = 0; i < 4; i++) side += Math.hypot(q[(i + 1) & 3][0] - q[i][0], q[(i + 1) & 3][1] - q[i][1]);
    const cell = side / 4 / CELLS;
    const r = pass === 0 ? Math.max(2, Math.min(wide, cell * 0.8)) : Math.max(1.5, Math.min(4, cell * 0.7));
    const lines = [];
    for (let i = 0; i < 4; i++) { const l = fitEdge(g, w, h, q[i], q[(i + 1) & 3], r); if (!l) return null; lines.push(l); }
    const out = [];
    for (let i = 0; i < 4; i++) {
      const c = meet(lines[(i + 3) & 3], lines[i]);
      if (!c || Math.hypot(c[0] - q[i][0], c[1] - q[i][1]) > r * 3 + 1) return null;
      out.push(c);
    }
    q = out;
  }
  return q;
}

export class MarkerTracker {
  constructor() { this.layout = null; this.lens = null; this.k1 = 0; this.reset(); }
  reset() { this.last = null; this.lastN = 0; this.missCount = 0; this.shift = [0, 0]; }
  setLayout(layout) { this.layout = layout; this.reset(); }
  setLens(k1) { this.k1 = k1; this.lens = null; this.reset(); }

  acquire(g, w, h) {
    let img = g, iw = w, ih = h, scale = 1;
    // Downsample large frames during acquisition for faster recovery on mobile CPUs;
    // subpixel corner refinement still runs at full resolution.
    if (w > 1400) {
      scale = 2; iw = w >> 1; ih = h >> 1;
      if (this.half?.length !== iw * ih) this.half = new Uint8Array(iw * ih);
      for (let y = 0; y < ih; y++) for (let x = 0, i = y * 2 * w; x < iw; x++, i += 2) {
        this.half[y * iw + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1] + 2) >> 2;
      }
      img = this.half;
    }
    if (this.bin?.length !== iw * ih) {
      this.bin = new Uint8Array(iw * ih);
      this.lin = new Uint8Array(iw * ih);
      this.tmp = new Uint8Array(iw * ih);
    }
    for (let i = 0; i < iw * ih; i++) this.lin[i] = SRGB_TO_LIN[img[i]] + 0.5;
    smooth3(this.lin, iw, ih, this.tmp, this.lin);
    threshold(this.lin, iw, ih, this.bin);
    const found = new Map();
    for (const quad of findQuads(this.bin, iw, ih)) {
      const q = scale === 1 ? quad : quad.map(([x, y]) => [x * 2 + 0.5, y * 2 + 0.5]);
      const d = decode(g, w, h, q);
      if (d && !found.has(d.id)) found.set(d.id, d.corners);
    }
    return found;
  }

  predict(w, h) {
    const out = new Map();
    for (const m of this.layout.markers) {
      const q = markerCorners(m).map(([x, y]) => {
        const p = this.lens.distort(project(this.last, x, y));
        return [p[0] + this.shift[0], p[1] + this.shift[1]];
      });
      if (q.every(([x, y]) => x > 3 && y > 3 && x < w - 4 && y < h - 4)) out.set(m.id, q);
    }
    return out;
  }

  /** Returns {H, n, rms, corners, src, dst} or null. H maps layout units to undistorted camera pixels. */
  process(g, w, h) {
    if (!this.layout) return null;
    if (!this.lens || this.lens.w !== w || this.lens.h !== h) {
      this.lens = new Lens(w, h, this.k1); this.lens.w = w; this.lens.h = h; this.last = null;
    }
    let r = null;
    if (this.last) {
      const search = this.missCount > 0 ? 18 : 12;
      r = this.solve(g, w, h, this.predict(w, h), search, true);
    }
    if (!r || r.n < Math.min(3, this.lastN)) {
      const again = this.solve(g, w, h, this.acquire(g, w, h), 5, false);
      if (again && (!r || again.n > r.n)) r = again;
    }
    if (!r) {
      // Keep last pose for a few frames so a single motion-blurred or shaky frame doesn't force cold re-acquisition.
      this.missCount++;
      this.shift = [this.shift[0] * 0.5, this.shift[1] * 0.5];
      if (this.missCount >= 4) this.reset();
      return null;
    }
    // Re-project and refine any markers missed during acquisition (small, low-contrast, or near borders).
    if (r.n < this.layout.markers.length) {
      const seen = new Set(r.corners.map(c => c.id));
      const all = new Map(r.corners.map(c => [c.id, c.q]));
      let added = false;
      for (const m of this.layout.markers) {
        if (seen.has(m.id)) continue;
        const q = markerCorners(m).map(([x, y]) => this.lens.distort(project(r.H, x, y)));
        if (q.every(([x, y]) => x > 3 && y > 3 && x < w - 4 && y < h - 4)) { all.set(m.id, q); added = true; }
      }
      if (added) {
        const fuller = this.solve(g, w, h, all, 6, true);
        if (fuller && fuller.n > r.n) r = fuller;
      }
    }
    if (this.last && this.missCount === 0) {
      const c = [this.layout.w / 2, this.layout.h / 2], a = project(this.last, ...c), b = project(r.H, ...c);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      this.shift = Math.hypot(dx, dy) < 80 ? [dx, dy] : [0, 0];
    } else {
      this.shift = [0, 0];
    }
    this.last = r.H; this.lastN = r.n; this.missCount = 0;
    return r;
  }

  solve(g, w, h, quads, wide, verify) {
    let items = [];
    for (const [id, quad] of quads) {
      const m = this.layout.markers.find(k => k.id === id);
      if (!m) continue;
      const q = refine(g, w, h, quad, wide);
      if (!q || (verify && !matches(g, w, h, q, id))) continue;
      items.push({ id, raw: q, src: markerCorners(m), dst: q.map(p => this.lens.undistort(p)) });
    }
    for (let pass = 0; pass < 3 && items.length; pass++) {
      const src = items.flatMap(i => i.src), dst = items.flatMap(i => i.dst), H = fitHomography(src, dst);
      if (!H) return null;
      let sum = 0;
      for (const it of items) {
        let s = 0;
        it.src.forEach((p, k) => { const q = project(H, p[0], p[1]); s += (q[0] - it.dst[k][0]) ** 2 + (q[1] - it.dst[k][1]) ** 2; });
        it.err = Math.sqrt(s / 4); sum += s;
      }
      const errs = items.map(i => i.err).sort((a, b) => a - b), lim = Math.max(0.8, errs[errs.length >> 1] * 3);
      // Drop the worst marker if it disagrees with the rest (partly covered, glare).
      const worst = items.reduce((a, b) => b.err > a.err ? b : a);
      if (items.length >= 4 && worst.err > lim && pass < 2) { items = items.filter(i => i !== worst); continue; }
      const rms = Math.sqrt(sum / src.length);
      if (rms > 6) return null;
      return { H, n: items.length, rms, corners: items.map(i => ({ id: i.id, q: i.raw })), src, dst: items.flatMap(i => i.raw) };
    }
    return null;
  }
}
