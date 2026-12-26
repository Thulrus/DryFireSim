// Ground shape and berms, kept free of three.js so line of sight can be unit tested. Units are feet unless named otherwise.
//
// Flat stages use BERMS. A hilly stage has a `terrain` object instead:
//   profile   [[yd, ft], ...]: ground height straight ahead, relative to the ground at the shooter's feet
//   walls     {halfFt, runFt, riseFt}: ground climbs to each side, starting halfFt from the middle (a canyon)
//   roughFt   height of the small bumps
//   waterFt   height of a water surface that fills anything lower
//   look      colors, and how many trees and rocks to scatter

export const PRONE_EYE_FT = 1.5;

const YD = 3;
/** Berms between the shooter and farther targets stay below eye level, so they can never hide a target. */
const lowBerm = yd => ({ yd, zFt: -yd * YD - 28, widthFt: 1200, depthFt: 18, topFt: 0.9 });

export const BERMS = [
  ...[300, 500, 800, 1000, 1200].map(lowBerm),
  // Tall backstop, beyond the farthest allowed custom target (1500 yd).
  { yd: 1560, zFt: -1560 * YD, widthFt: 1800, depthFt: 40, topFt: 60 },
];

export const TERRAINS = {
  hillside: {
    profile: [[0, 0], [100, -4], [200, -2], [300, 8], [400, 21], [500, 37], [600, 54], [700, 69], [850, 104], [1000, 138], [1200, 150], [3000, 150]],
    roughFt: 1.2,
    look: { low: '#6d7347', high: '#8a7a55', sky: '#93b4d3', trees: 420, rocks: 160 },
  },
  valley: {
    profile: [[0, 0], [8, 0], [50, -10], [150, -22], [350, -27], [450, -30], [600, -32], [650, -38], [700, -38], [750, -30], [900, -19],
      [1000, -4], [1200, 40], [1500, 125], [1800, 190], [3000, 210]],
    roughFt: 0.8,
    waterFt: -34,
    look: { low: '#5d7040', high: '#77754f', sky: '#a5c0d6', trees: 520, rocks: 90 },
  },
  canyon: {
    profile: [[0, 0], [8, 0], [50, -8], [200, -14], [350, -20], [500, -22], [650, -8], [800, 40], [950, 110], [1150, 150], [3000, 170]],
    walls: { halfFt: 40, runFt: 110, riseFt: 130 },
    roughFt: 1.5,
    look: { low: '#a0693f', high: '#7e4630', sky: '#8fb6dc', trees: 60, rocks: 420 },
  },
};

const smooth = f => { const u = Math.max(0, Math.min(1, f)); return u * u * (3 - 2 * u); };

/** Smooth curve through [x, y] points that never overshoots them (monotone cubic). */
function curve(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts.at(-1)[0]) return pts.at(-1)[1];
  const slope = i => (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
  const tangent = i => {
    if (i === 0 || i === pts.length - 1) return 0;
    const a = slope(i - 1), b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const i = pts.findIndex(p => p[0] > x) - 1, h = pts[i + 1][0] - pts[i][0], u = (x - pts[i][0]) / h;
  return pts[i][1] + smooth(u) * (pts[i + 1][1] - pts[i][1]) + h * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 1));
}

/** Ground height at a point. The shooter is at 0, 0 and looks toward negative z. */
export function groundFt(terrain, xFt, zFt) {
  if (!terrain) return 0;
  const d = Math.max(0, -zFt), { walls, roughFt = 0 } = terrain;
  const bumps = Math.sin(xFt / 31 + d / 83) * Math.sin(d / 57 - xFt / 71) * 0.6 + Math.sin(xFt / 13 + 1) * Math.sin(d / 29) * 0.4;
  let y = curve(terrain.profile, d / YD) + roughFt * bumps * smooth((d - 60) / 400);
  if (walls) y += walls.riseFt * smooth((Math.abs(xFt + 14 * Math.sin(d / 330)) - walls.halfFt) / walls.runFt);
  return y;
}

/** True if a berm or a hill blocks the view from the shooter's eye to a point. */
export function isHidden(xFt, yFt, zFt, eyeFt = PRONE_EYE_FT, terrain = null) {
  if (terrain) {
    const steps = Math.ceil(-zFt / 4);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      if (eyeFt + (yFt - eyeFt) * f < groundFt(terrain, xFt * f, zFt * f)) return true;
    }
    return false;
  }
  return BERMS.some(b => {
    const front = b.zFt + b.depthFt / 2, back = b.zFt - b.depthFt / 2;
    if (zFt >= front) return false;
    return [front, Math.max(back, zFt)].some(z => {
      const f = z / zFt;
      return eyeFt + (yFt - eyeFt) * f < b.topFt && Math.abs(xFt * f) < b.widthFt / 2;
    });
  });
}

/** Center height for a target aboveFt over the ground, raised if needed until the shooter can see all of it. */
export function visibleHeight(terrain, xFt, yd, heightIn, aboveFt, eyeFt = PRONE_EYE_FT) {
  let y = groundFt(terrain, xFt, -yd * YD) + aboveFt;
  while (terrain && isHidden(xFt, y - heightIn / 24, -yd * YD, eyeFt, terrain)) y += 0.5;
  return y;
}

/** Trees and rocks for a hilly stage: the same ones each time, leaving out any that would overlap a target on screen. */
export function scatter(terrain, targets = [], eyeFt = PRONE_EYE_FT) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const boxes = targets.map(t => {
    const d = t.yd * YD, hw = t.widthIn / 24 + (t.mover ? t.mover.spanFt / 2 : 0) + 1, hh = t.heightIn / 24 + 1;
    return { l: (t.xFt - hw) / d - 0.002, r: (t.xFt + hw) / d + 0.002, b: (t.yFt - hh - eyeFt) / d - 0.002, t: (t.yFt + hh - eyeFt) / d + 0.002 };
  });
  const out = [];
  const add = (kind, count, minFt, maxFt) => {
    for (let i = 0; i < count; i++) {
      const d = 240 + rand() ** 0.7 * 4400, xFt = (rand() * 2 - 1) * (60 + d * 0.22), size = minFt + rand() * (maxFt - minFt), turn = rand() * 6.3;
      const yFt = groundFt(terrain, xFt, -d);
      if (terrain.waterFt !== undefined && yFt < terrain.waterFt + 1) continue;
      const half = size * (kind === 'tree' ? 0.25 : 0.7), top = yFt + size;
      if (boxes.some(b => (xFt + half) / d > b.l && (xFt - half) / d < b.r && (top - eyeFt) / d > b.b && (yFt - eyeFt) / d < b.t)) continue;
      out.push({ kind, xFt, yFt, zFt: -d, size, turn });
    }
  };
  add('tree', terrain.look.trees, 12, 30);
  add('rock', terrain.look.rocks, 1, 5);
  return out;
}
