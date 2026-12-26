// Turns tracked homographies into a point of aim on the screen.
//
// The camera is rigidly attached to the rifle, so the zeroed line of sight is a fixed line in the
// camera's frame. If the camera sat exactly on that line it would be one fixed pixel. Because it is
// offset, the pixel moves slightly with distance, which is corrected from the change in image scale.
// Dialing a turret moves the reticle, not the tube, so the shooter re-points the rifle and this line
// moves with it, exactly as the bore of a real rifle would.
import { invert, jacobian, project } from './homography.js';

const areaScale = (H, x, y) => { const j = jacobian(H, x, y); return Math.sqrt(Math.abs(j[0] * j[3] - j[1] * j[2])); };
/** Camera roll relative to the screen, in radians. Positive when the camera is turned clockwise. */
export const rollOf = (H, x, y) => { const j = jacobian(H, x, y); return Math.atan2(j[1] - j[2], j[0] + j[3]); };

export function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

/**
 * @param samples homographies captured while aiming at `dot`
 * @param dot [x, y] in screen units
 * @param o {distanceMm, mmPerUnit, scopeRightMm, scopeUpMm} scope axis position relative to the camera
 */
export function makeZero(samples, dot, o) {
  const n = samples.length, px = samples.map(H => project(H, ...dot));
  const mean = [0, 1].map(k => px.reduce((s, p) => s + p[k], 0) / n);
  const scale = samples.reduce((s, H) => s + areaScale(H, ...dot), 0) / n;
  const rolls = samples.map(H => rollOf(H, ...dot));
  const roll = Math.atan2(rolls.reduce((s, r) => s + Math.sin(r), 0), rolls.reduce((s, r) => s + Math.cos(r), 0));
  const spreadPx = Math.sqrt(px.reduce((s, p) => s + (p[0] - mean[0]) ** 2 + (p[1] - mean[1]) ** 2, 0) / n);
  return {
    p: mean, scale, roll, distanceMm: o.distanceMm, mmPerUnit: o.mmPerUnit,
    f: scale / o.mmPerUnit * o.distanceMm, right: o.scopeRightMm || 0, up: o.scopeUpMm || 0,
    spreadUnits: spreadPx / scale,
  };
}

/** Returns {x, y, cant, distanceMm} in screen units, or null. cant is positive clockwise from behind the rifle. */
export function solveAim(H, zero) {
  const Hi = invert(H);
  if (!Hi) return null;
  // Scope offset expressed along the camera's image axes at the time of zeroing.
  const c = Math.cos(zero.roll), s = Math.sin(zero.roll);
  const ox = c * zero.right - s * zero.up, oy = -s * zero.right - c * zero.up;
  let p = zero.p, S = project(Hi, ...p), dist = zero.distanceMm;
  for (let i = 0; i < 2; i++) {
    dist = zero.f * zero.mmPerUnit / areaScale(H, ...S);
    const k = zero.f * (1 / dist - 1 / zero.distanceMm);
    p = [zero.p[0] + ox * k, zero.p[1] + oy * k];
    S = project(Hi, ...p);
  }
  if (!isFinite(S[0]) || !isFinite(S[1])) return null;
  return { x: S[0], y: S[1], cant: wrapAngle(rollOf(H, ...S) - zero.roll), distanceMm: dist };
}

/**
 * Aim at the moment of the trigger break: a straight-line fit through the recent samples, evaluated
 * just before the shot so that camera delay and the hammer's own jolt are left out.
 * history: [{t, x, y, cant}] in milliseconds.
 */
export function aimAtBreak(history, tShot, { leadMs = 30, windowMs = 200 } = {}) {
  const at = tShot - leadMs;
  const pts = history.filter(p => p.t <= at + 5 && p.t >= at - windowMs);
  if (!pts.length) return null;
  const last = pts[pts.length - 1];
  if (at - last.t > 150) return null;
  if (pts.length < 4) return { x: last.x, y: last.y, cant: last.cant, vx: 0, vy: 0, n: pts.length };
  const mt = pts.reduce((s, p) => s + p.t, 0) / pts.length, den = pts.reduce((s, p) => s + (p.t - mt) ** 2, 0);
  const fit = k => {
    const m = pts.reduce((s, p) => s + p[k], 0) / pts.length;
    const v = pts.reduce((s, p) => s + (p.t - mt) * (p[k] - m), 0) / den;
    return [m + v * (at - mt), v * 1000];
  };
  const [x, vx] = fit('x'), [y, vy] = fit('y'), [cant] = fit('cant');
  return { x, y, cant, vx, vy, n: pts.length };
}
