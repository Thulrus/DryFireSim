// Fiducial markers: 6x6 cells, a one-cell black border around a 4x4 code. Drawn on a white quiet zone.

export const CELLS = 6;
export const QUIET = 1; // quiet zone, in cells

const bitCount = v => { let n = 0; while (v) { n += v & 1; v >>>= 1; } return n; };

/** Rotates a 4x4 code (bit 15 is top-left, row-major) by 90 degrees clockwise. */
export function rotateCode(c) {
  let o = 0;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    if (c >> (15 - ((3 - k) * 4 + r)) & 1) o |= 1 << (15 - (r * 4 + k));
  }
  return o;
}

/** Codes at least 6 bits apart in every rotation, so a few misread cells cannot swap two markers. */
function buildDictionary(count, minDist) {
  const out = [];
  const rots = c => { const r = [c]; for (let i = 0; i < 3; i++) r.push(rotateCode(r[i])); return r; };
  for (let i = 1; i < 65535 && out.length < count; i++) {
    const c = Math.imul(i, 40503) & 0xffff; // deterministic shuffle of the 16-bit codes
    const ones = bitCount(c);
    if (ones < 5 || ones > 11) continue;
    const r = rots(c);
    if (r.slice(1).some(x => bitCount(x ^ c) < minDist)) continue;
    if (out.some(o => r.some(x => bitCount(x ^ o) < minDist))) continue;
    out.push(c);
  }
  return out;
}
export const DICTIONARY = buildDictionary(8, 6);

/** Returns {id, rot} for a sampled code, allowing one wrong bit, or null. */
export function matchCode(code) {
  let c = code;
  for (let rot = 0; rot < 4; rot++) {
    for (let id = 0; id < DICTIONARY.length; id++) if (bitCount(c ^ DICTIONARY[id]) <= 1) return { id, rot };
    c = rotateCode(c);
  }
  return null;
}

/** True when the cell (0..5, 0..5) of marker id is white. */
export function cellIsWhite(id, r, c) {
  if (r === 0 || c === 0 || r === CELLS - 1 || c === CELLS - 1) return false;
  return !!(DICTIONARY[id] >> (15 - ((r - 1) * 4 + (c - 1))) & 1);
}

/**
 * Eight markers around the edge of a w x h screen, on whole device pixels.
 * x, y, s describe the black square, without the quiet zone.
 */
export function buildLayout(w, h, fraction = 0.12, dpr = 1) {
  const cell = Math.max(3, Math.round(Math.min(w, h) * fraction * dpr / CELLS)) / dpr;
  const s = cell * CELLS, q = cell * QUIET;
  const snap = v => Math.round(v * dpr) / dpr;
  const x = [q, snap((w - s) / 2), snap(w - s - q)], y = [q, snap((h - s) / 2), snap(h - s - q)];
  const at = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
  return { w, h, cell, markers: at.map(([i, j], id) => ({ id, x: x[i], y: y[j], s })) };
}

export function markerCorners(m) {
  return [[m.x, m.y], [m.x + m.s, m.y], [m.x + m.s, m.y + m.s], [m.x, m.y + m.s]];
}

/** Draws the layout on a 2D context whose units are the layout's units. */
export function drawMarkers(ctx, layout, white = '#fff') {
  const q = layout.cell * QUIET;
  for (const m of layout.markers) {
    ctx.fillStyle = white;
    ctx.fillRect(m.x - q, m.y - q, m.s + 2 * q, m.s + 2 * q);
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x, m.y, m.s, m.s);
    ctx.fillStyle = white;
    for (let r = 1; r < 5; r++) for (let c = 1; c < 5; c++) {
      if (cellIsWhite(m.id, r, c)) ctx.fillRect(m.x + c * layout.cell, m.y + r * layout.cell, layout.cell, layout.cell);
    }
  }
}

/** Homography from the unit square to a quad given as TL, TR, BR, BL. */
export function squareToQuad(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
