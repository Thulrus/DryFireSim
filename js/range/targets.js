// Built-in stages and target definitions. Sizes are in inches, distances in yards, positions in feet.
//
// Each stage has: group (menu heading), desc, eyeFt (shooter's eye height), loadClass (kind of load it is meant for),
// an optional `course` (see course.js; without one it is open practice), and optional extras:
//   windShift  {mph: [min, max], everySec: [min, max]}: crosswind that changes and is not shown
//   randomYd   [min, max]: targets get random distances, hidden until hit
// Every stage has a `terrain`: its setting, from landscapes.js. Give target heights with onHill() where the ground is not flat.
//   maxYd      farthest custom target, where a wall or berm ends the range
import { PRONE_EYE_FT, TERRAINS, groundFt, visibleHeight } from './terrain.js';

export { PRONE_EYE_FT };
export const STANDING_EYE_FT = 5;

const steel = (id, label, shape, yd, xFt, yFt, widthIn, heightIn = widthIn, extra = {}) =>
  ({ id, label, kind: 'steel', shape, yd, xFt, yFt, widthIn, heightIn, ...extra });
const paper = (id, label, shape, yd, xFt, yFt, widthIn, heightIn = widthIn, extra = {}) =>
  ({ id, label, kind: 'paper', shape, yd, xFt, yFt, widthIn, heightIn, ...extra });
const bay = { sign: false, stand: 'post' };

// Practical-shooting cardboard and the 25 yd bullseye, at their real sizes.
const cardboard = (id, label, yd, xFt, yFt) => paper(id, label, 'uspsa', yd, xFt, yFt, 17.7, 29.5, bay);
const B8_RINGS = [[10, 3.36], [9, 5.54], [8, 8], [7, 11], [6, 14.8], [5, 19.68]].map(([score, diaIn]) => ({ score, diaIn }));

/** Two rows of five dots, numbered left to right from the top. */
const dotGrid = (prefix, yd, diaIn, stepXFt, stepYFt, midYFt, extra = {}) => Array.from({ length: 10 }, (_, i) =>
  paper(`${prefix}${i + 1}`, `Dot ${i + 1}`, 'circle', yd, (i % 5 - 2) * stepXFt, midYFt + (i < 5 ? 0.5 : -0.5) * stepYFt, diaIn, diaIn,
    { sign: false, stand: 'none', ...extra }));

const pistol = { group: 'Pistol', eyeFt: STANDING_EYE_FT, loadClass: 'pistol' };
const longRange = { group: 'Long range', eyeFt: PRONE_EYE_FT, loadClass: 'rifle' };
const rimfire = { group: 'Rimfire', eyeFt: PRONE_EYE_FT, loadClass: 'rimfire' };

/** Steel whose center is aboveFt over the ground where it stands. */
const onHill = (terrain, id, label, shape, yd, xFt, aboveFt, widthIn, heightIn, extra) =>
  steel(id, label, shape, yd, xFt, groundFt(terrain, xFt, -yd * 3) + aboveFt, widthIn, heightIn, extra);
const { hillside, valley, canyon, ranch, desert, lane, quarry, prairie, grassland, basin, snowfield, farm, creek } = TERRAINS;
const hills = { group: 'Hills and valleys', eyeFt: PRONE_EYE_FT, loadClass: 'rifle' };

export const STAGES = [
  {
    id: 'steel-gallery', name: 'Known-Distance Steel (300–1000 yd)', ...longRange, terrain: ranch,
    desc: 'Six steel targets at marked distances. Dial from the DOPE card and take your time.',
    targets: [
      onHill(ranch, 's300', '300yd 8" Gong', 'circle', 300, -20, 2.6, 8),
      onHill(ranch, 's400', '400yd 10" Gong', 'circle', 400, -38, 2.6, 10),
      onHill(ranch, 's500', '500yd 12" Gong', 'circle', 500, 14, 2.6, 12),
      onHill(ranch, 's650', '650yd 2/3 IPSC', 'ipsc', 650, 50, 2.6, 12, 20),
      onHill(ranch, 's800', '800yd IPSC', 'ipsc', 800, -52, 2.6, 18, 30),
      onHill(ranch, 's1000', '1000yd Plate', 'rect', 1000, 110, 2.6, 20, 24),
    ],
  },
  {
    id: 'prs-timed', name: 'PRS Ladder (90 s)', ...longRange, terrain: desert,
    desc: 'Hit five targets from near to far, switching sides each time.',
    course: { par: 90, best: 'time' },
    targets: [
      onHill(desert, 't300', '300yd IPSC', 'ipsc', 300, -27, 2.8, 10, 16),
      onHill(desert, 't400', '400yd 10" Gong', 'circle', 400, 24, 2.8, 10),
      onHill(desert, 't550', '550yd 12" Plate', 'rect', 550, -25, 2.8, 12, 16),
      onHill(desert, 't700', '700yd IPSC', 'ipsc', 700, 63, 2.8, 15, 24),
      onHill(desert, 't850', '850yd 18" Gong', 'circle', 850, -105, 2.8, 18),
    ],
  },
  {
    id: 'troop-line', name: 'Troop Line, Out and Back (150 s)', ...longRange, terrain: lane,
    desc: 'Same-size targets every 100 yards. Hit each one going out to 700, then again coming back.',
    course: { order: ['l300', 'l400', 'l500', 'l600', 'l700', 'l600', 'l500', 'l400', 'l300'], par: 150, best: 'time' },
    targets: [300, 400, 500, 600, 700].map((yd, i) =>
      onHill(lane, `l${yd}`, `${yd}yd 2/3 IPSC`, 'ipsc', yd, (i * 14 - 28) * yd * 0.003, 2.6, 12, 20)),
  },
  {
    id: 'kyl', name: 'Know Your Limits (300 yd)', ...longRange, terrain: quarry,
    desc: 'Plates from 12 down to 4 inches. Work toward the smallest; the first miss ends your run.',
    course: { missEnds: true, best: 'hits' },
    targets: [12, 10, 8, 6, 4].map((d, i) =>
      onHill(quarry, `k${d}`, `${d}" Plate`, 'circle', 300, i * 7 - 14, 3, d, d, { sign: i === 0, stand: 'post' })),
  },
  {
    id: 'unknown', name: 'Unknown Distance (350–900 yd)', ...longRange, terrain: prairie,
    desc: 'You know each target\'s size but not how far it is. Measure it with your reticle: yards = height in inches × 27.8 ÷ mils. Distances change every time.',
    course: { order: 'any', best: 'time' }, randomYd: [350, 900],
    targets: [
      steel('u1', 'IPSC, 30" tall', 'ipsc', 500, -36, 4, 18, 30),
      steel('u2', 'Plate, 24" tall', 'rect', 500, -18, 4, 18, 24),
      steel('u3', 'Gong, 20" wide', 'circle', 500, 0, 4, 20),
      steel('u4', 'IPSC, 24" tall', 'ipsc', 500, 18, 4, 14, 24),
      steel('u5', 'Plate, 18" tall', 'rect', 500, 36, 4, 24, 18),
    ].map(t => ({ ...t, sign: false })),
  },
  {
    id: 'wind', name: 'Shifting Wind (10 shots)', ...longRange, terrain: grassland,
    desc: 'The crosswind keeps changing and the numbers are hidden. Read the flags: they droop in light wind and stand out from about 12 mph.',
    course: { order: 'any', need: 99, shots: 10, best: 'hits' },
    windShift: { mph: [2, 14], everySec: [10, 20] },
    targets: [
      onHill(grassland, 'w400', '400yd 12" Plate', 'rect', 400, -30, 3, 12),
      onHill(grassland, 'w600', '600yd 18" Plate', 'rect', 600, 0, 3, 18),
      onHill(grassland, 'w800', '800yd 24" Plate', 'rect', 800, 60, 3, 24),
    ],
  },
  {
    id: 'elr', name: 'Extreme Long Range (1000–1500 yd)', ...longRange, terrain: basin, loadClass: 'magnum',
    desc: 'Big steel, very far out, with a magnum load. Expect flight times of two seconds and more.',
    targets: [
      onHill(basin, 'e1000', '1000yd 20" Gong', 'circle', 1000, -105, 4, 20),
      onHill(basin, 'e1150', '1150yd 24" Plate', 'rect', 1150, -38, 4, 24),
      onHill(basin, 'e1300', '1300yd 30" Plate', 'rect', 1300, 43, 4, 30),
      onHill(basin, 'e1500', '1500yd 36" Plate', 'rect', 1500, 150, 4, 36),
    ],
  },
  {
    id: 'mover-400', name: 'Movers (400 and 600 yd)', ...longRange, terrain: snowfield,
    desc: 'Two targets at walking pace. Lead them, or wait at one end.',
    targets: [
      onHill(snowfield, 'm400', '400yd Mover (4 mph)', 'ipsc', 400, -18, 2.7, 18, 24, { paint: '#e8622c', mover: { spanFt: 14, speedMph: 4 } }),
      onHill(snowfield, 'm600', '600yd Mover (5 mph)', 'ipsc', 600, 27, 2.7, 18, 28, { paint: '#e8622c', mover: { spanFt: 20, speedMph: 5 } }),
    ],
  },
  {
    id: 'hillside', name: 'Hillside Steel (250–700 yd)', ...hills, terrain: hillside,
    desc: 'Steel climbing a wooded hillside, each one higher than the last. Shoot in any order.',
    targets: [
      onHill(hillside, 'h250', '250yd 8" Gong', 'circle', 250, -14, 2.5, 8),
      onHill(hillside, 'h350', '350yd 10" Gong', 'circle', 350, 45, 2.5, 10),
      onHill(hillside, 'h425', '425yd 12" Plate', 'rect', 425, -62, 2.5, 12),
      onHill(hillside, 'h500', '500yd 2/3 IPSC', 'ipsc', 500, 10, 3, 12, 20),
      onHill(hillside, 'h600', '600yd 18" Gong', 'circle', 600, 95, 3, 18),
      onHill(hillside, 'h700', '700yd IPSC', 'ipsc', 700, -70, 3, 18, 30),
    ],
  },
  {
    id: 'valley', name: 'Valley Overlook (350–1200 yd)', ...hills, terrain: valley,
    desc: 'Shoot down from a ridge into a river valley, then across to the far slope.',
    targets: [
      onHill(valley, 'v350', '350yd 10" Gong', 'circle', 350, -40, 2.5, 10),
      onHill(valley, 'v450', '450yd 12" Plate', 'rect', 450, 48, 2.5, 12),
      onHill(valley, 'v600', '600yd 2/3 IPSC', 'ipsc', 600, -20, 3, 12, 20),
      onHill(valley, 'v800', '800yd IPSC', 'ipsc', 800, 110, 3.5, 18, 30),
      onHill(valley, 'v1000', '1000yd 24" Gong', 'circle', 1000, -120, 4, 24),
      onHill(valley, 'v1200', '1200yd 30" Plate', 'rect', 1200, 60, 4, 30),
    ],
  },
  {
    id: 'canyon', name: 'Canyon Run (150 s)', ...hills, terrain: canyon,
    desc: 'Six targets on the canyon floor and high on both walls. Hit them in order, switching between low and high.',
    course: { par: 150, best: 'time' },
    targets: [
      onHill(canyon, 'c250', '250yd Floor', 'circle', 250, 18, 2.5, 10),
      onHill(canyon, 'c400', '400yd Left Wall', 'rect', 400, -76, 2.5, 12),
      onHill(canyon, 'c375', '375yd Floor', 'circle', 375, -22, 2.5, 12),
      onHill(canyon, 'c475', '475yd Right Wall', 'ipsc', 475, 92, 3, 12, 20),
      onHill(canyon, 'c550', '550yd Floor', 'ipsc', 550, 20, 3, 12, 20),
      onHill(canyon, 'c775', '775yd Head Wall', 'circle', 775, -18, 3.5, 20),
    ],
  },
  {
    id: 'plate-rack', name: 'Plate Rack (15 yd)', ...pistol, terrain: TERRAINS.plateBay, maxYd: 20,
    desc: 'Knock down six 8-inch plates in any order, as fast as you can.',
    course: { order: 'any', par: 15, delay: [1.5, 4], best: 'time' },
    targets: [0, 1, 2, 3, 4, 5].map(i =>
      steel(`pr${i + 1}`, `Plate ${i + 1}`, 'circle', 15, i - 2.5, 5.2, 8, 8, { ...bay, stand: 'none', falls: true })),
  },
  {
    id: 'first-shot', name: 'First Shot (12 yd, 5 rounds)', ...pistol, terrain: TERRAINS.gravelBay, maxYd: 18,
    desc: 'One shot per beep, two seconds each time. Start from low ready; the wait is random.',
    course: { shots: 1, par: 2, delay: [2, 5], reps: 5, best: 'points' },
    targets: [cardboard('fs', 'Target', 12, 0, 5.25)],
  },
  {
    id: 'bill-drill', name: 'Bill Drill (12 yd, 6 shots)', ...pistol, terrain: TERRAINS.timberBay, maxYd: 18,
    desc: 'Six shots into the center of one target. Go only as fast as you can keep them in the A zone.',
    course: { need: 6, shots: 6, par: 10, delay: [1.5, 4], best: 'points' },
    targets: [cardboard('bd', 'Target', 12, 0, 5.25)],
  },
  {
    id: 'transitions', name: 'Three-Target Transitions (15 yd)', ...pistol, terrain: TERRAINS.panelBay, maxYd: 19,
    desc: 'Two hits on each of three targets, in any order.',
    course: { order: 'any', need: 2, par: 15, delay: [1.5, 4], best: 'time' },
    targets: [cardboard('tt1', 'Left', 15, -2.7, 5.2), cardboard('tt2', 'Center', 15, 0, 5.2), cardboard('tt3', 'Right', 15, 2.7, 5.2)],
  },
  {
    id: 'ten-dots', name: 'Ten Dots (5 yd)', ...pistol, terrain: TERRAINS.dotRange, maxYd: 11,
    desc: 'One careful shot at each 2-inch dot, in order. No time limit. Up close, shots land a little below the sights.',
    course: { advance: 'shot', best: 'hits' },
    targets: dotGrid('pd', 5, 2, 0.5, 0.45, 5.08),
  },
  {
    id: 'bullseye', name: 'Bullseye (25 yd, 10 shots)', ...pistol, terrain: TERRAINS.bullseyeRange, maxYd: 31,
    desc: 'Ten slow shots at a standard bullseye. A perfect score is 100.',
    course: { need: 10, shots: 10, best: 'points' },
    targets: [paper('b8', 'Bullseye', 'paper', 25, 0, 5.1, 21, 24, { ...bay, rings: B8_RINGS })],
  },
  {
    id: 'walk-back', name: 'Walk-Back Steel (7–50 yd)', ...pistol, terrain: TERRAINS.street, maxYd: 55,
    desc: 'The same 8-inch plate, farther each time. The first miss ends your run.',
    course: { missEnds: true, best: 'hits' },
    targets: [[7, -1.35], [10, -1.0], [15, -0.3], [20, 0.9], [25, 2.4], [35, 5], [50, 9]].map(([yd, x]) =>
      steel(`wb${yd}`, `${yd}yd Plate`, 'circle', yd, x, 5.1, 8, 8, bay)),
  },
  {
    id: 'rimfire', name: 'Rimfire Steel and Paper (50–250 yd)', ...rimfire, terrain: farm,
    desc: 'Open practice with a .22, from paper at 50 out to steel at 250.',
    targets: [
      onHill(farm, 'r50', '50yd Paper', 'paper', 50, -5.5, 1.5, 8, 8, { kind: 'paper' }),
      onHill(farm, 'r100', '100yd 4" Gong', 'circle', 100, -4.5, 1.8, 4),
      onHill(farm, 'r150', '150yd 6" Gong', 'circle', 150, 0, 1.8, 6),
      onHill(farm, 'r200', '200yd 8" Gong', 'circle', 200, 9, 1.8, 8),
      onHill(farm, 'r250', '250yd IPSC', 'ipsc', 250, 23, 1.8, 10, 16),
    ],
  },
  {
    id: 'rimfire-match', name: 'Rimfire Match (120 s)', ...rimfire, terrain: creek,
    desc: 'Two hits on each of five small targets, near to far.',
    course: { need: 2, par: 120, best: 'time' },
    targets: [
      onHill(creek, 'q50', '50yd 2" Plate', 'circle', 50, -5, 1.6, 2),
      onHill(creek, 'q75', '75yd 3" Plate', 'circle', 75, 5, 1.6, 3),
      onHill(creek, 'q100', '100yd 4" Plate', 'circle', 100, -4.5, 1.6, 4),
      onHill(creek, 'q125', '125yd 5" Plate', 'circle', 125, 3, 1.6, 5),
      onHill(creek, 'q150', '150yd 6" Plate', 'circle', 150, 14, 1.6, 6),
    ],
  },
  {
    id: 'zero-paper', name: 'Group Paper (100 and 200 yd)', group: 'Groups', eyeFt: PRONE_EYE_FT, loadClass: 'rifle', terrain: TERRAINS.plain,
    desc: 'Shoot groups and read their size in the Log tab.',
    targets: [
      paper('p100', '100yd Grid Paper', 'paper', 100, -3, 1.5, 12),
      paper('p200', '200yd Sight-In', 'paper', 200, 9, 1.5, 18),
    ],
  },
  {
    id: 'dots-100', name: 'Dot Drill (100 yd, 10 shots)', group: 'Groups', eyeFt: PRONE_EYE_FT, loadClass: 'rifle', terrain: TERRAINS.dotBoard,
    desc: 'One shot at each 2-inch dot, in order. No sighters and no time limit.',
    course: { advance: 'shot', best: 'hits' },
    targets: dotGrid('rd', 100, 2, 1.6, 1.4, 1.9),
  },
];

/** A copy of a stage's targets to put on the range. On unknown-distance stages, each gets a new random distance. */
export function layOut(stage, rand = Math.random) {
  return stage.targets.map(t => {
    if (!stage.randomYd) return { ...t };
    const [min, max] = stage.randomYd, yd = Math.round((min + rand() * (max - min)) / 5) * 5, xFt = (t.xFt * yd) / t.yd;
    return { ...t, yd, xFt, yFt: visibleHeight(stage.terrain, xFt, yd, t.heightIn, 3.5, stage.eyeFt), hidden: true };
  });
}

/** Angles in mrad from the center of the screen to the target's edges. */
export function angularBox(t, eyeFt) {
  const d = t.yd * 3 / 1000, hw = t.widthIn / 24 + (t.mover ? t.mover.spanFt / 2 : 0), hh = t.heightIn / 24;
  return { left: (t.xFt - hw) / d, right: (t.xFt + hw) / d, bottom: (t.yFt - hh - eyeFt) / d, top: (t.yFt + hh - eyeFt) / d };
}

/** Outline of the practical-shooting cardboard: half its width at height y, both as fractions of its size. */
export const USPSA_OUTLINE = [[-0.5, 0.33], [-0.32, 0.5], [0.2, 0.5], [0.3, 0.32], [0.3, 1 / 6], [0.5, 1 / 6]];
export const USPSA_ZONES = { A: [[-0.167, 0.167, -0.14, 0.235], [-0.11, 0.11, 0.37, 0.43]], C: [[-0.333, 0.333, -0.27, 0.3], [-1 / 6, 1 / 6, 0.3, 0.5]] };

function inUspsa(u, v) {
  for (let i = 1; i < USPSA_OUTLINE.length; i++) {
    const [y0, w0] = USPSA_OUTLINE[i - 1], [y1, w1] = USPSA_OUTLINE[i];
    if (y1 > y0 && v >= y0 && v <= y1 && Math.abs(u) <= w0 + (w1 - w0) * (v - y0) / (y1 - y0)) return true;
  }
  return false;
}

/** Exact hit test against target silhouette in target-local inches (dx right, dy up). */
export function hitTestTarget(t, dxIn, dyIn) {
  const hw = t.widthIn / 2;
  const hh = t.heightIn / 2;
  if (t.shape === 'circle') {
    return (dxIn / hw) ** 2 + (dyIn / hh) ** 2 <= 1;
  }
  if (t.shape === 'ipsc') {
    // Upper head box (top 22% height, 44% width) + main torso box
    const adx = Math.abs(dxIn);
    if (dyIn > hh || dyIn < -hh) return false;
    if (dyIn >= hh - t.heightIn * 0.22) return adx <= hw * 0.44;
    // Chamfered shoulders
    if (dyIn >= hh - t.heightIn * 0.34) {
      const f = (dyIn - (hh - t.heightIn * 0.34)) / (t.heightIn * 0.12);
      return adx <= hw * (1 - 0.56 * f);
    }
    return adx <= hw;
  }
  if (t.shape === 'uspsa') return inUspsa(dxIn / t.widthIn, dyIn / t.heightIn);
  // rect / paper
  return Math.abs(dxIn) <= hw && Math.abs(dyIn) <= hh;
}

/** Points for a hit, and the zone name to show ('' when there is none). */
export function scoreHit(t, dxIn, dyIn) {
  if (t.shape === 'uspsa') {
    const u = dxIn / t.widthIn, v = dyIn / t.heightIn;
    const inside = zone => USPSA_ZONES[zone].some(([l, r, b, top]) => u >= l && u <= r && v >= b && v <= top);
    return inside('A') ? { score: 5, zone: 'A' } : inside('C') ? { score: 3, zone: 'C' } : { score: 1, zone: 'D' };
  }
  if (t.rings) {
    const score = t.rings.find(r => Math.hypot(dxIn, dyIn) <= r.diaIn / 2)?.score ?? 0;
    return { score, zone: String(score) };
  }
  if (t.shape === 'paper') {
    const score = paperScore(t, dxIn, dyIn);
    return { score, zone: String(score) };
  }
  return { score: 10, zone: '' };
}

/** Paper scoring ring (10 = center, down to 1). */
function paperScore(t, dxIn, dyIn) {
  const r = Math.hypot(dxIn, dyIn);
  const maxR = Math.min(t.widthIn, t.heightIn) / 2;
  const norm = r / maxR;
  if (norm <= 0.08) return 10;
  if (norm <= 0.18) return 9;
  if (norm <= 0.30) return 8;
  if (norm <= 0.42) return 7;
  if (norm <= 0.56) return 6;
  if (norm <= 0.72) return 5;
  return norm <= 1.0 ? 4 : 0;
}
