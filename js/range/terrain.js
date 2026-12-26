// Berm layout, kept free of three.js so line of sight can be unit tested. Units are feet unless named otherwise.
import { PRONE_EYE_FT } from './targets.js';

const YD = 3;
/** Berms between the shooter and farther targets stay below eye level, so they can never hide a target. */
const lowBerm = yd => ({ yd, zFt: -yd * YD - 28, widthFt: 1200, depthFt: 18, topFt: 0.9 });

export const BERMS = [
  ...[300, 500, 800, 1000, 1200].map(lowBerm),
  // Tall backstop, beyond the farthest allowed custom target (1500 yd).
  { yd: 1560, zFt: -1560 * YD, widthFt: 1800, depthFt: 40, topFt: 60 },
];

/** True if a berm blocks the view from the shooter's eye to a point. */
export function isHidden(xFt, yFt, zFt, eyeFt = PRONE_EYE_FT) {
  return BERMS.some(b => {
    const front = b.zFt + b.depthFt / 2, back = b.zFt - b.depthFt / 2;
    if (zFt >= front) return false;
    return [front, Math.max(back, zFt)].some(z => {
      const f = z / zFt;
      return eyeFt + (yFt - eyeFt) * f < b.topFt && Math.abs(xFt * f) < b.widthFt / 2;
    });
  });
}
