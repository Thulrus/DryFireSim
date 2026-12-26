// Simulated camera looking at the marker screen. Screen axes: x right, y down, z into the screen (mm).
import { cellIsWhite } from '../js/core/markers.js';
import { invert, project } from '../js/core/homography.js';
import { Lens } from '../js/core/lens.js';

export function rng(seed) {
  let s = seed >>> 0;
  const u = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return { u, n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) };
}
const mul = (A, B) => A.map(r => [0, 1, 2].map(c => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]));

/** pose {x, y, z (mm, negative = in front), yaw, pitch, roll (rad, roll clockwise from behind)} */
export function camera(pose, f, w, h, mmPerUnit) {
  const [a, b, c] = [pose.yaw || 0, pose.pitch || 0, pose.roll || 0];
  const Ry = [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
  const Rx = [[1, 0, 0], [0, Math.cos(b), Math.sin(b)], [0, -Math.sin(b), Math.cos(b)]];
  const Rz = [[Math.cos(c), Math.sin(c), 0], [-Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
  const R = mul(Rz, mul(Rx, Ry)), C = [pose.x, pose.y, pose.z];
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  const t = R.map(r => -(r[0] * C[0] + r[1] * C[1] + r[2] * C[2]));
  const m = R.map((r, i) => [r[0] * mmPerUnit, r[1] * mmPerUnit, t[i]]);
  const H = [0, 1, 2].map(k => f * m[0][k] + cx * m[2][k]).concat([0, 1, 2].map(k => f * m[1][k] + cy * m[2][k]), m[2]);
  /** Where a line fixed in the camera frame (origin s, direction d) meets the screen, in screen units. */
  const hit = (s, d) => {
    const w3 = v => [0, 1, 2].map(k => R[0][k] * v[0] + R[1][k] * v[1] + R[2][k] * v[2]);
    const o = w3(s).map((v, i) => v + C[i]), q = w3(d), k = -o[2] / q[2];
    return [(o[0] + k * q[0]) / mmPerUnit, (o[1] + k * q[1]) / mmPerUnit];
  };
  const toCam = ([x, y]) => m.map(r => r[0] * x + r[1] * y + r[2]);
  return { H, hit, toCam };
}

export function render(H, layout, w, h, { noise = 3, blur = 0.8, k1 = 0, seed = 1, cover = null } = {}) {
  const Hi = invert(H), lens = new Lens(w, h, k1), R = rng(seed), q = layout.cell;
  const light = (x, y) => {
    if (cover && cover(x, y)) return 0.2;
    for (const m of layout.markers) {
      const r = Math.floor((y - m.y) / q), c = Math.floor((x - m.x) / q);
      if (r < -1 || c < -1 || r > 6 || c > 6) continue;
      return r < 0 || c < 0 || r > 5 || c > 5 || cellIsWhite(m.id, r, c) ? 0.8 : 0.02;
    }
    if (x < 0 || y < 0 || x > layout.w || y > layout.h) return 0.05;
    return 0.18 + 0.06 * Math.sin(x * 0.05) * Math.cos(y * 0.07);
  };
  let a = new Float32Array(w * h);
  const S = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const p = lens.undistort([x + (i + 0.5) / S - 0.5, y + (j + 0.5) / S - 0.5]);
      s += light(...project(Hi, p[0], p[1]));
    }
    a[y * w + x] = s / (S * S);
  }
  const rad = Math.ceil(blur * 3), ker = [];
  for (let i = -rad; i <= rad; i++) ker.push(Math.exp(-i * i / (2 * blur * blur)));
  const ks = ker.reduce((p, c) => p + c, 0);
  for (const st of [1, w]) {
    const b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = st === 1 ? x : y, max = st === 1 ? w - 1 : h - 1, i0 = y * w + x;
      let s = 0;
      for (let i = -rad; i <= rad; i++) s += ker[i + rad] * a[i0 + (Math.min(max, Math.max(0, at + i)) - at) * st];
      b[i0] = s / ks;
    }
    a = b;
  }
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, 255 * a[i] ** (1 / 2.2) + noise * R.n()));
  return g;
}
