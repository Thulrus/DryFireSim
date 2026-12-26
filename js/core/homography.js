// Planar homographies as row-major 9-element arrays. H maps screen coordinates to camera pixels.

export function project(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

export function multiply(A, B) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  }
  return o;
}

export function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!isFinite(det) || Math.abs(det) < 1e-18) return null;
  const s = 1 / det;
  return [A * s, (c * h - b * i) * s, (b * f - c * e) * s,
    B * s, (a * i - c * g) * s, (c * d - a * f) * s,
    C * s, (b * g - a * h) * s, (a * e - b * d) * s];
}

/** Jacobian [du/dx, du/dy, dv/dx, dv/dy] of H at (x, y). */
export function jacobian(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  const u = (H[0] * x + H[1] * y + H[2]) / w, v = (H[3] * x + H[4] * y + H[5]) / w;
  return [(H[0] - u * H[6]) / w, (H[1] - u * H[7]) / w, (H[3] - v * H[6]) / w, (H[4] - v * H[7]) / w];
}

/** Gaussian elimination with partial pivoting. A is n rows of n+1 (augmented). */
export function solveLinear(A) {
  const n = A.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-14) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (f) for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = A[r][n];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

function normalizer(pts) {
  let mx = 0, my = 0;
  for (const p of pts) { mx += p[0]; my += p[1]; }
  mx /= pts.length; my /= pts.length;
  let d = 0;
  for (const p of pts) d += Math.hypot(p[0] - mx, p[1] - my);
  d /= pts.length;
  const s = d > 0 ? Math.SQRT2 / d : 1;
  return { s, mx, my, T: [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1], Ti: [1 / s, 0, mx, 0, 1 / s, my, 0, 0, 1] };
}

/** Least-squares homography from >= 4 correspondences. */
export function fitHomography(src, dst) {
  if (src.length < 4) return null;
  const a = normalizer(src), b = normalizer(dst);
  const N = Array.from({ length: 8 }, () => new Array(9).fill(0));
  const row = new Array(9);
  const add = () => {
    for (let i = 0; i < 8; i++) if (row[i]) for (let j = 0; j < 9; j++) N[i][j] += row[i] * row[j];
  };
  let h = null;
  // Second pass divides by the projective depth, turning algebraic error into geometric error.
  for (let pass = 0; pass < 2; pass++) {
    for (const r of N) r.fill(0);
    for (let i = 0; i < src.length; i++) {
      const x = (src[i][0] - a.mx) * a.s, y = (src[i][1] - a.my) * a.s;
      const u = (dst[i][0] - b.mx) * b.s, v = (dst[i][1] - b.my) * b.s;
      const k = h ? 1 / (h[6] * x + h[7] * y + 1) : 1;
      row[0] = x * k; row[1] = y * k; row[2] = k; row[3] = row[4] = row[5] = 0;
      row[6] = -u * x * k; row[7] = -u * y * k; row[8] = u * k; add();
      row[0] = row[1] = row[2] = 0; row[3] = x * k; row[4] = y * k; row[5] = k;
      row[6] = -v * x * k; row[7] = -v * y * k; row[8] = v * k; add();
    }
    h = solveLinear(N.map(r => r.slice()));
    if (!h) return null;
  }
  const H = multiply(b.Ti, multiply([...h, 1], a.T));
  const n = H[8];
  if (!isFinite(n) || Math.abs(n) < 1e-15) return null;
  return H.map(v => v / n);
}
