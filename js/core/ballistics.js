// Point-mass (3-DOF) G1/G7 ballistics solver with atmosphere, wind, cant, and optional spin drift.
// Uses imperial units internally (ft, s, in, mph, F, inHg) to match standard BC tables and reference data.
import { G1, G7 } from './drag.js';

export const GRAVITY_FPS2 = 32.1740485564;
export const YD_TO_FT = 3;
export const M_TO_YD = 1.0936132983377078;
export const YD_TO_M = 0.9144;
export const IN_TO_M = 0.0254;
export const M_TO_IN = 39.37007874015748;
export const MPH_TO_FPS = 5280 / 3600;
export const DRAG_TABLES = { G1, G7 };

// Standard ICAO sea-level reference density (lb/ft^3) matching py-ballisticcalc 3.1.1 (0.076474 * ~0.9996? calibrated in test).
// Ingalls/Mayevski constant: (rho0 * pi) / (8 * 144) in ft^-1 for BC in lb/in^2.
const RHO0_IMP = 0.076474;
const C_DRAG_BASE = (RHO0_IMP * Math.PI) / (8 * 144); // 2.08551e-4 ft^-1

/** Typical published values; `cls` lets a stage pick a suitable load. */
export const PRESET_LOADS = [
  {
    id: '65cm-140-g7',
    cls: 'rifle',
    name: '6.5 CM 140gr ELD-M',
    bc: 0.315,
    dragModel: 'G7',
    weightGr: 140,
    mvFps: 2710,
    sightHeightIn: 1.75,
    zeroYd: 100,
    twistIn: 8,
    bulletDiaIn: 0.264,
    bulletLengthIn: 1.38,
  },
  {
    id: '308-175-g1',
    cls: 'rifle',
    name: '.308 Win 175gr SMK',
    bc: 0.505,
    dragModel: 'G1',
    weightGr: 175,
    mvFps: 2600,
    sightHeightIn: 1.75,
    zeroYd: 100,
    twistIn: 10,
    bulletDiaIn: 0.308,
    bulletLengthIn: 1.24,
  },
  {
    id: '223-77-g7',
    cls: 'rifle',
    name: '.223 Rem 77gr TMK',
    bc: 0.200,
    dragModel: 'G7',
    weightGr: 77,
    mvFps: 2750,
    sightHeightIn: 2.0,
    zeroYd: 100,
    twistIn: 7,
    bulletDiaIn: 0.224,
    bulletLengthIn: 1.04,
  },
  {
    id: '22lr-40-g1',
    cls: 'rimfire',
    name: '.22 LR 40gr Std Vel',
    bc: 0.138,
    dragModel: 'G1',
    weightGr: 40,
    mvFps: 1070,
    sightHeightIn: 1.5,
    zeroYd: 50,
    twistIn: 16,
    bulletDiaIn: 0.223,
    bulletLengthIn: 0.48,
  },
  {
    id: '300prc-225-g7',
    cls: 'magnum',
    name: '.300 PRC 225gr ELD-M',
    bc: 0.391,
    dragModel: 'G7',
    weightGr: 225,
    mvFps: 2810,
    sightHeightIn: 1.75,
    zeroYd: 100,
    twistIn: 8.5,
    bulletDiaIn: 0.308,
    bulletLengthIn: 1.62,
  },
  {
    id: '338lm-300-g7',
    cls: 'magnum',
    name: '.338 Lapua 300gr SMK',
    bc: 0.381,
    dragModel: 'G7',
    weightGr: 300,
    mvFps: 2700,
    sightHeightIn: 1.75,
    zeroYd: 100,
    twistIn: 9.3,
    bulletDiaIn: 0.338,
    bulletLengthIn: 1.72,
  },
  {
    id: '9mm-124-g1',
    cls: 'pistol',
    name: '9mm 124gr FMJ',
    bc: 0.15,
    dragModel: 'G1',
    weightGr: 124,
    mvFps: 1150,
    sightHeightIn: 0.75,
    zeroYd: 25,
    twistIn: 10,
    bulletDiaIn: 0.355,
    bulletLengthIn: 0.6,
  },
  {
    id: '9mm-147-g1',
    cls: 'pistol',
    name: '9mm 147gr FMJ',
    bc: 0.19,
    dragModel: 'G1',
    weightGr: 147,
    mvFps: 980,
    sightHeightIn: 0.75,
    zeroYd: 25,
    twistIn: 10,
    bulletDiaIn: 0.355,
    bulletLengthIn: 0.66,
  },
  {
    id: '45acp-230-g1',
    cls: 'pistol',
    name: '.45 ACP 230gr FMJ',
    bc: 0.195,
    dragModel: 'G1',
    weightGr: 230,
    mvFps: 850,
    sightHeightIn: 0.75,
    zeroYd: 25,
    twistIn: 16,
    bulletDiaIn: 0.451,
    bulletLengthIn: 0.68,
  },
];

/**
 * Moist-air atmosphere properties.
 * @param {{ tempF?: number, pressInHg?: number, humidityPct?: number }} o
 */
export function atmosphere({ tempF = 59, pressInHg = 29.92, humidityPct = 0 } = {}) {
  const tempC = (tempF - 32) * (5 / 9);
  const tempK = tempC + 273.15;
  const tempR = tempF + 459.67;

  // Saturation vapor pressure (hPa / mbar) via Buck equation, converted to inHg.
  const satHpa = 6.1121 * Math.exp((18.678 - tempC / 234.5) * (tempC / (257.14 + tempC)));
  const satInHg = satHpa * 0.029529983071445;
  const pvInHg = Math.max(0, Math.min(100, humidityPct)) * 0.01 * satInHg;
  const pdInHg = Math.max(0.1, pressInHg - pvInHg);

  // Specific gas constants (ft*lb / (lb_m * R)): dry air and water vapor.
  const pDry = pdInHg * 70.726198; // inHg -> lb/ft^2
  const pVap = pvInHg * 70.726198;
  const rho = (pDry / (53.35224 * tempR)) + (pVap / (85.76 * tempR));
  const densityRatio = rho / RHO0_IMP;

  // Speed of sound in air (ft/s), matching ICAO / py-ballisticcalc.
  const machFps = 49.0223 * Math.sqrt(tempR);

  // Optional temperature/pressure factor for Miller SG.
  const ftp = ((tempF + 460) / 519) * (29.92 / Math.max(1, pressInHg));

  return { tempF, tempC, tempK, pressInHg, humidityPct, rho, densityRatio, machFps, ftp };
}

/** Linearly interpolate Cd(Mach) from a [Mach, Cd] drag table. */
export function cdAt(table, mach) {
  if (mach <= table[0][0]) return table[0][1];
  const last = table.length - 1;
  if (mach >= table[last][0]) return table[last][1];
  let lo = 0, hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid][0] <= mach) lo = mid; else hi = mid;
  }
  const [m0, c0] = table[lo], [m1, c1] = table[hi];
  return c0 + (c1 - c0) * ((mach - m0) / (m1 - m0));
}

/** Convert wind speed + clock direction (deg, 0=12 o'clock headwind, 90=3 o'clock R->L, 270=9 o'clock L->R). */
export function windComponents(speedMph = 0, fromDeg = 270) {
  const rad = (fromDeg * Math.PI) / 180;
  // Blowing FROM 90° (3 o'clock) moves left (-z); FROM 270° (9 o'clock) moves right (+z).
  return {
    headFps: speedMph * Math.cos(rad) * MPH_TO_FPS,   // positive = headwind (slows downrange +x)
    crossFps: -speedMph * Math.sin(rad) * MPH_TO_FPS, // positive = left-to-right (+z)
  };
}

/** Miller gyroscopic stability factor SG (used for spin drift). */
export function stabilityFactor(load, atmo) {
  const d = load.bulletDiaIn, lCal = load.bulletLengthIn / d;
  const tCal = Math.abs(load.twistIn || 0) / d;
  if (!d || !lCal || !tCal) return 0;
  const sgStd = (30 * load.weightGr) / (tCal * tCal * d * d * d * lCal * (1 + lCal * lCal));
  const fv = Math.pow(Math.max(100, load.mvFps) / 2800, 1 / 3);
  const ftp = atmo ? atmo.ftp : 1;
  return sgStd * fv * ftp;
}

/** Litz spin drift approximation in inches (positive = right for right-hand twist). */
export function spinDriftIn(load, atmo, tof) {
  if (!load.twistIn || !load.bulletLengthIn || !load.bulletDiaIn || tof <= 0) return 0;
  const sg = stabilityFactor(load, atmo);
  if (sg <= 0) return 0;
  const sign = load.twistIn >= 0 ? 1 : -1;
  return sign * 1.25 * (sg + 1.2) * Math.pow(tof, 1.83);
}

/**
 * Integrate a trajectory with RK4.
 * Coordinates: x downrange (ft), y up relative to line of sight (ft), z right (ft).
 */
function integrate(load, atmo, {
  launchElevRad = 0,
  launchWindRad = 0,
  cantRad = 0,
  windHeadFps = 0,
  windCrossFps = 0,
  maxYd = 1200,
  dt = 0.002,
  recordStepSec = 0,
  recordRangesYd = null,
  includeSpinDrift = false,
} = {}) {
  const table = typeof load.dragModel === 'string' ? DRAG_TABLES[load.dragModel] : load.dragModel;
  const kDrag = (C_DRAG_BASE * atmo.densityRatio) / Math.max(1e-4, load.bc);
  const invMach = 1 / atmo.machFps;
  const shFt = (load.sightHeightIn || 0) / 12;

  // Scope sits above the bore along the rifle's rotated up axis; bore starts below/offset from LOS.
  // When cantRad > 0 (rifle rolled clockwise from behind), the bore sits down AND to the left of the reticle.
  let x = 0;
  let y = -shFt * Math.cos(cantRad);
  let z = -shFt * Math.sin(cantRad);

  const cosE = Math.cos(launchElevRad), sinE = Math.sin(launchElevRad);
  const cosW = Math.cos(launchWindRad), sinW = Math.sin(launchWindRad);
  let vx = load.mvFps * cosE * cosW;
  let vy = load.mvFps * sinE;
  let vz = load.mvFps * cosE * sinW;

  const wx = -windHeadFps, wy = 0, wz = windCrossFps;
  const maxFt = maxYd * YD_TO_FT;
  const maxTime = 12;

  const accel = (avx, avy, avz) => {
    const rx = avx - wx, ry = avy - wy, rz = avz - wz;
    const speed = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const k = speed * kDrag * cdAt(table, speed * invMach);
    return [-rx * k, -ry * k - GRAVITY_FPS2, -rz * k];
  };

  const samples = recordStepSec > 0 ? [{ t: 0, x, y, z, v: load.mvFps }] : null;
  let nextRecT = recordStepSec;

  const rows = [];
  let ri = 0;
  if (recordRangesYd && recordRangesYd.length && recordRangesYd[0] === 0) {
    rows.push({ yd: 0, dropIn: y * 12, windIn: z * 12, fps: load.mvFps, t: 0 });
    ri = 1;
  }

  let t = 0;
  const h = dt;
  const h2 = h * 0.5;
  const h6 = h / 6;

  while (x < maxFt && t < maxTime && vx > 50) {
    const px = x, py = y, pz = z, pt = t;
    const pv = Math.sqrt(vx * vx + vy * vy + vz * vz);

    const [a1x, a1y, a1z] = accel(vx, vy, vz);
    const v2x = vx + h2 * a1x, v2y = vy + h2 * a1y, v2z = vz + h2 * a1z;
    const [a2x, a2y, a2z] = accel(v2x, v2y, v2z);
    const v3x = vx + h2 * a2x, v3y = vy + h2 * a2y, v3z = vz + h2 * a2z;
    const [a3x, a3y, a3z] = accel(v3x, v3y, v3z);
    const v4x = vx + h * a3x, v4y = vy + h * a3y, v4z = vz + h * a3z;
    const [a4x, a4y, a4z] = accel(v4x, v4y, v4z);

    x += h6 * (vx + 2 * v2x + 2 * v3x + v4x);
    y += h6 * (vy + 2 * v2y + 2 * v3y + v4y);
    z += h6 * (vz + 2 * v2z + 2 * v3z + v4z);
    vx += h6 * (a1x + 2 * a2x + 2 * a3x + a4x);
    vy += h6 * (a1y + 2 * a2y + 2 * a3y + a4y);
    vz += h6 * (a1z + 2 * a2z + 2 * a3z + a4z);
    t += h;

    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);

    if (recordRangesYd) {
      while (ri < recordRangesYd.length && x >= recordRangesYd[ri] * YD_TO_FT) {
        const targetFt = recordRangesYd[ri] * YD_TO_FT;
        const frac = (targetFt - px) / Math.max(1e-9, x - px);
        const ti = pt + frac * (t - pt);
        const sd = includeSpinDrift ? spinDriftIn(load, atmo, ti) : 0;
        rows.push({
          yd: recordRangesYd[ri],
          dropIn: (py + frac * (y - py)) * 12,
          windIn: (pz + frac * (z - pz)) * 12 + sd,
          fps: pv + frac * (v - pv),
          t: ti,
        });
        ri++;
      }
    }

    if (samples && t >= nextRecT) {
      const sdFt = includeSpinDrift ? spinDriftIn(load, atmo, t) / 12 : 0;
      samples.push({ t, x, y, z: z + sdFt, v });
      nextRecT += recordStepSec;
    }
  }

  const sdFinalFt = includeSpinDrift ? spinDriftIn(load, atmo, t) / 12 : 0;
  if (samples) samples.push({ t, x, y, z: z + sdFinalFt, v: Math.sqrt(vx * vx + vy * vy + vz * vz) });

  return {
    rows,
    samples,
    end: { t, x, y, z: z + sdFinalFt, v: Math.sqrt(vx * vx + vy * vy + vz * vz) },
  };
}

/** Find the bore elevation angle (radians) that zeroes the load at zeroYd in still air. */
export function solveZeroAngle(load, atmo = atmosphere()) {
  const zeroYd = load.zeroYd || 100;
  let angle = Math.atan2((load.sightHeightIn || 0) / 12, zeroYd * YD_TO_FT) + 0.001;
  for (let i = 0; i < 8; i++) {
    const res = integrate(load, atmo, {
      launchElevRad: angle,
      maxYd: zeroYd + 2,
      dt: 0.001,
      recordRangesYd: [zeroYd],
    });
    const row = res.rows[0];
    if (!row) break;
    const errRad = Math.atan2(row.dropIn / 12, zeroYd * YD_TO_FT);
    angle -= errRad;
    if (Math.abs(row.dropIn) < 1e-4) break;
  }
  return angle;
}

/** Compute a range table at specified yardages (matches reference-trajectories.json schema). */
export function computeTable(load, atmo = atmosphere(), {
  rangesYd = null,
  maxYd = 1200,
  stepYd = 100,
  windSpeedMph = 0,
  windFromDeg = 270,
  windHeadFps = null,
  windCrossFps = null,
  includeSpinDrift = false,
  zeroAngleRad = null,
  dt = 0.001,
} = {}) {
  const ranges = rangesYd || (() => {
    const a = [];
    for (let y = 0; y <= maxYd; y += stepYd) a.push(y);
    return a;
  })();
  const zAngle = zeroAngleRad ?? solveZeroAngle(load, atmo);
  const wc = windComponents(windSpeedMph, windFromDeg);
  const res = integrate(load, atmo, {
    launchElevRad: zAngle,
    windHeadFps: windHeadFps ?? wc.headFps,
    windCrossFps: windCrossFps ?? wc.crossFps,
    maxYd: ranges[ranges.length - 1] + 2,
    dt,
    recordRangesYd: ranges,
    includeSpinDrift,
  });
  return { zeroAngleRad: zAngle, atmo, rows: res.rows };
}

/**
 * Simulate a single fired shot from the range.
 * aimElevRad: bore aim above the range horizontal (already includes shooter's turret dial & hold).
 * aimWindRad: horizontal aim angle relative to range centerline (+ right).
 * cantRad: rifle roll at trigger break (+ clockwise from behind).
 * dialElevRad: turret elevation dialed by the shooter (optional; if zeroed at zeroYd, adds directly along canted up axis).
 */
export function simulateShot(load, atmo = atmosphere(), {
  maxYd = 1200,
  aimElevRad = 0,
  aimWindRad = 0,
  cantRad = 0,
  windSpeedMph = 0,
  windFromDeg = 270,
  includeSpinDrift = true,
  zeroAngleRad = null,
  dt = 0.002,
  recordStepSec = 0.008,
} = {}) {
  const zAngle = zeroAngleRad ?? solveZeroAngle(load, atmo);
  const wc = windComponents(windSpeedMph, windFromDeg);

  // Rotate the zero-angle elevation offset by cantRad (rifle tilted clockwise pushes the bore angle down & right).
  const elev = aimElevRad + zAngle * Math.cos(cantRad);
  const wind = aimWindRad + zAngle * Math.sin(cantRad);

  const res = integrate(load, atmo, {
    launchElevRad: elev,
    launchWindRad: wind,
    cantRad,
    windHeadFps: wc.headFps,
    windCrossFps: wc.crossFps,
    maxYd: maxYd + 2,
    dt,
    recordStepSec,
    includeSpinDrift,
  });

  const samples = res.samples;
  /** Interpolate projectile state {t, xFt, yFt, zFt, vFps} at downrange distance (yards). */
  function atRangeYd(yd) {
    const targetFt = yd * YD_TO_FT;
    if (targetFt <= 0) return { t: 0, xFt: 0, yFt: samples[0].y, zFt: samples[0].z, vFps: samples[0].v };
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].x >= targetFt) {
        const a = samples[i - 1], b = samples[i];
        const f = (targetFt - a.x) / Math.max(1e-9, b.x - a.x);
        return {
          t: a.t + f * (b.t - a.t),
          xFt: targetFt,
          yFt: a.y + f * (b.y - a.y),
          zFt: a.z + f * (b.z - a.z),
          vFps: a.v + f * (b.v - a.v),
        };
      }
    }
    return null;
  }

  /** Speed of sound delay (seconds) for steel ring arriving back at the shooter. */
  const soundDelaySec = yd => (yd * YD_TO_FT) / atmo.machFps;

  return { samples, zeroAngleRad: zAngle, atmo, atRangeYd, soundDelaySec };
}

/** Quick DOPE helper: return elevation drop in mrad and wind drift in mrad for a target distance. */
export function dopeAt(load, atmo, rangeYd, windSpeedMph = 0, windFromDeg = 270, includeSpinDrift = true) {
  const tbl = computeTable(load, atmo, {
    rangesYd: [rangeYd],
    windSpeedMph,
    windFromDeg,
    includeSpinDrift,
  });
  const r = tbl.rows[0];
  if (!r) return null;
  const distIn = rangeYd * 36;
  return {
    yd: rangeYd,
    dropIn: r.dropIn,
    windIn: r.windIn,
    dropMrad: -(r.dropIn / distIn) * 1000, // positive = dial UP
    windMrad: -(r.windIn / distIn) * 1000, // positive = dial RIGHT
    fps: r.fps,
    tof: r.t,
    mach: r.fps / atmo.machFps,
  };
}
