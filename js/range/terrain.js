// Ground shape, scattered plants and line of sight, kept free of three.js so they can be unit tested. Units are feet
// unless named otherwise. The landscapes themselves are data in landscapes.js.
import { HILL_FLAGS, PROP_SIZES, TERRAINS } from './landscapes.js';

export { TERRAINS };
export const PRONE_EYE_FT = 1.5;

const YD = 3;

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
  const d = Math.max(0, -zFt), { walls, roughFt = 0 } = terrain;
  const bumps = Math.sin(xFt / 31 + d / 83) * Math.sin(d / 57 - xFt / 71) * 0.6 + Math.sin(xFt / 13 + 1) * Math.sin(d / 29) * 0.4;
  let y = curve(terrain.profile, d / YD) + roughFt * bumps * smooth((d - 60) / 400);
  for (const m of terrain.mounds || []) y += m.ft * Math.exp(-(((d - m.yd * YD) / m.longFt) ** 2) - ((xFt - m.xFt) / m.wideFt) ** 2);
  if (walls) y += walls.riseFt * smooth((Math.abs(xFt + 14 * Math.sin(d / 330)) - walls.halfFt) / walls.runFt);
  return y;
}

/** True if the ground blocks the view from the shooter's eye to a point. */
export function isHidden(xFt, yFt, zFt, eyeFt, terrain) {
  const steps = Math.ceil(-zFt / 4);
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    if (eyeFt + (yFt - eyeFt) * f < groundFt(terrain, xFt * f, zFt * f)) return true;
  }
  return false;
}

/** Center height for a target aboveFt over the ground, raised if needed until the shooter can see all of it. */
export function visibleHeight(terrain, xFt, yd, heightIn, aboveFt, eyeFt = PRONE_EYE_FT) {
  let y = groundFt(terrain, xFt, -yd * YD) + aboveFt;
  while (isHidden(xFt, y - heightIn / 24, -yd * YD, eyeFt, terrain)) y += 0.5;
  return y;
}

/** Everything built or planted by hand as upright boxes {x, d, y, h, half}: flags on 10 ft poles, and props. */
export function propBoxes(terrain) {
  const out = (terrain.flags || HILL_FLAGS).map(([yd, x]) => ({ x, d: yd * YD, y: groundFt(terrain, x, -yd * YD), h: 10, half: 5.5 }));
  for (const p of terrain.props || []) {
    if (p.kind === 'fence') {
      const n = Math.ceil(Math.hypot((p.toYd - p.yd) * YD, p.toXFt - p.xFt) / 5);
      for (let i = 0; i <= n; i++) {
        const x = p.xFt + (p.toXFt - p.xFt) * i / n, d = (p.yd + (p.toYd - p.yd) * i / n) * YD;
        out.push({ x, d, y: groundFt(terrain, x, -d), h: 4.2, half: p.toYd === p.yd ? 2.6 : 0.3 });
      }
      continue;
    }
    const [w, h] = PROP_SIZES[p.kind](p);
    out.push({ x: p.xFt, d: p.yd * YD, y: groundFt(terrain, p.xFt, -p.yd * YD), h, half: w / 2 });
  }
  return out;
}

/** Plants and rocks for a stage: the same ones each time, leaving out any that would overlap a target on screen. */
export function scatter(terrain, targets = [], eyeFt = PRONE_EYE_FT) {
  if (terrain.indoorYd) return [];
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const boxes = targets.map(t => {
    const d = t.yd * YD, gap = Math.min(1, d * 0.004), hw = t.widthIn / 24 + (t.mover ? t.mover.spanFt / 2 : 0) + gap, hh = t.heightIn / 24 + gap;
    return { l: (t.xFt - hw) / d - 0.002, r: (t.xFt + hw) / d + 0.002, b: (t.yFt - hh - eyeFt) / d - 0.002, t: (t.yFt + hh - eyeFt) / d + 0.002 };
  });
  const { look } = terrain, built = propBoxes(terrain).filter(p => p.h !== 10), out = [];
  const add = (kind, count, minFt, maxFt, halfPerFt, fromFt = 240, toFt = 4640, clearFt = 0) => {
    for (let i = 0; i < count; i++) {
      const d = fromFt + rand() ** 0.7 * (toFt - fromFt), wide = look.narrow ? 8 + d * 0.16 : 60 + d * 0.22, spot = rand() * 2 - 1;
      // With a cleared strip down the middle, everything goes to its sides, thickest along the edge.
      const xFt = clearFt ? Math.sign(spot) * (clearFt + spot * spot * wide) : spot * wide;
      const size = minFt + rand() * (maxFt - minFt), turn = rand() * 6.3, yFt = groundFt(terrain, xFt, -d);
      if (terrain.waterFt !== undefined && yFt < terrain.waterFt + (kind === 'tree' ? 1 : 0.2)) continue;
      const half = size * halfPerFt, top = yFt + size;
      const foot = Math.max((yFt - eyeFt) / d, (look.hiddenMrad ?? -1e3) / 1000);
      if (boxes.some(b => (xFt + half) / d > b.l && (xFt - half) / d < b.r && (top - eyeFt) / d > b.b && foot < b.t)) continue;
      if (kind !== 'grass' && built.some(p => Math.abs(p.x - xFt) < p.half + half && Math.abs(p.d - d) < p.half + half)) continue;
      out.push({ kind, xFt, yFt, zFt: -d, size, turn });
    }
  };
  add('tree', look.trees, ...(look.treeFt || [12, 30]), TREE_HALF[look.tree || 'pine'], look.treeFromFt, look.treeToFt, look.clearFt);
  add('rock', look.rocks, 1, 5, 0.7);
  add('bush', look.bushes || 0, 1.5, 4, 0.8, 150, 3200, look.clearFt);
  add('grass', look.grass || 0, 0.7, 1.7, 0.8, 70, 1300, look.lane && look.lane.halfFt);
  return out;
}

/** Half the width of each kind of tree, as a share of its height. */
export const TREE_HALF = { pine: 0.25, snowpine: 0.25, round: 0.4, juniper: 0.5, cactus: 0.25 };
