// Keeps the screen markers well exposed. The camera's own auto-exposure judges the whole scene, so a dark room makes it
// blow out the monitor. This looks only at the white squares of the markers, picks an exposure that suits them, and then
// holds it, changing it only when they get clearly too bright or too dark.
//
// 'manual': the browser lets us set shutter time (and ISO). Fully under our control, and can be locked.
// 'assist': the camera stays on auto, but meters the middle of the picture and we nudge it brighter or darker.
// 'none':   the browser offers neither.
//
// Exposure is handled as a level in stops (powers of two): log2(shutter time x ISO), or the correction in 'assist'.
import { CELLS, cellIsWhite, squareToQuad } from '../core/markers.js';
import { project } from '../core/homography.js';

const TARGET = 0.4;        // wanted brightness of marker white, linear, 1 = clipped. One stop over already costs accuracy
const CLIPPED = 248;       // pixel value at which the true brightness is unknown
const TOLERANCE = 0.65;    // stops of error to leave alone, so that exposure stays still
const BAD_MS = 400;        // how long it must be wrong before correcting
const SETTLE_MS = { manual: 450, assist: 1100 }; // wait for a change to show in the picture
const LOST_MS = 2500;      // markers unseen for this long: exposure may be why
const RESWEEP_MS = 15000;  // but do not keep hunting while the rifle simply points elsewhere
const SWEEP = [-1, 1, -2, 2, -3, 3, 0];
const LONGEST = 100;       // 1/100 s, in the API's units of 0.1 ms: short enough to limit blur, long enough to avoid bands
const LONGEST_NO_ISO = 330;

const toLinear = v => Math.pow(v / 255, 2.2);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Typical pixel value of the markers' white squares, or null. `items` are the tracker's [{ id, q }]. */
export function markerWhite(gray, w, h, items) {
  const seen = [];
  for (const { id, q } of items) {
    const T = squareToQuad(q);
    for (let r = 0; r < CELLS; r++) for (let c = 0; c < CELLS; c++) {
      if (!cellIsWhite(id, r, c)) continue;
      const [x, y] = project(T, (c + 0.5) / CELLS, (r + 0.5) / CELLS).map(Math.round);
      if (x >= 0 && y >= 0 && x < w && y < h) seen.push(gray[y * w + x]);
    }
  }
  return seen.length ? seen.sort((a, b) => a - b)[seen.length >> 1] : null;
}

export class ExposureControl {
  /** `start` is a level that worked before with this camera. onChange runs after any change; onGood gets a working level. */
  constructor(track, { start = null, bias = 0, onChange, onGood } = {}) {
    this.track = track;
    this.caps = track.getCapabilities?.() || {};
    this.onChange = onChange;
    this.onGood = onGood;
    this.bias = bias;
    this.locked = false;
    this.white = null;
    this.good = null;
    this.badSince = null;
    this.lastSeen = null;
    this.busy = false;
    this.readyAt = 0;
    this.sweepAt = 0;
    this.stuck = 0;
    this.lastTry = null;
    this.applied = 0;

    const { exposureMode, exposureTime, iso } = this.caps;
    if (exposureMode?.includes('manual') && exposureTime?.max > 0) {
      this.kind = 'manual';
      const isoMin = iso?.max > 0 ? Math.max(1, iso.min) : 1;
      this.min = Math.log2(Math.max(0.5, exposureTime.min) * isoMin);
      this.max = Math.log2(Math.min(exposureTime.max, iso?.max > 0 ? LONGEST : LONGEST_NO_ISO) * (iso?.max > 0 ? iso.max : 1));
      this.level = clamp(start ?? Math.log2(LONGEST * (iso?.max > 0 ? 200 : 1)), this.min, this.max);
    } else this.useAssist();
    this.base = this.level;
  }

  useAssist() {
    const c = this.caps.exposureCompensation;
    this.kind = c && c.max > c.min ? 'assist' : 'none';
    this.min = c?.min ?? 0;
    this.max = c?.max ?? 0;
    this.level = this.base = 0;
    this.locked = false;
    this.good = this.lastTry = null;
    this.stuck = this.sweepAt = 0;
  }

  get canLock() { return this.kind === 'manual' && this.applied > 0; }

  /** Take over from the camera. The first update() does this too. */
  begin() { return this.set(this.level); }

  setLocked(on) {
    this.locked = on && this.canLock;
    this.badSince = null;
    this.onChange?.();
  }

  /** The user's brightness slider, in stops. Works on a locked exposure too. */
  setBias(bias) {
    const by = bias - this.bias;
    this.bias = bias;
    this.pending = clamp((this.pending ?? this.level) + by, this.min, this.max);
    if (!this.busy) return this.set(this.pending);
  }

  /** Shutter time and ISO for a level: the lowest ISO that keeps the shutter at 1/100 s or faster. */
  split(level) {
    const { exposureTime: t, iso } = this.caps, total = 2 ** level;
    if (!(iso?.max > 0)) return { exposureTime: clamp(total, t.min, t.max) };
    const time = clamp(total / Math.max(1, iso.min), t.min, Math.min(LONGEST, t.max));
    return { exposureTime: time, iso: Math.round(clamp(total / time, iso.min, iso.max)) };
  }

  async set(level) {
    if (this.kind === 'none') return;
    this.pending = null;
    this.level = clamp(level, this.min, this.max);
    this.busy = true;
    // One set per setting: the browser skips a whole set, without an error, if any part of it is out of range.
    const sets = [];
    if (this.kind === 'manual') {
      const { exposureTime, iso } = this.split(this.level);
      sets.push({ exposureMode: 'manual' }, { exposureTime });
      if (iso) sets.push({ iso });
    } else {
      if (this.caps.exposureMode?.includes('continuous')) sets.push({ exposureMode: 'continuous' });
      sets.push({ pointsOfInterest: [{ x: 0.5, y: 0.5 }] }, { exposureCompensation: this.level });
    }
    try { await this.track.applyConstraints({ advanced: sets }); } catch {}
    this.busy = false;
    this.applied++;
    this.readyAt = null; // counted from the next frame
    if (this.kind === 'manual' && this.applied > 1 && this.track.getSettings?.().exposureMode === 'continuous') {
      this.useAssist(); // it said it could, but the camera is still on auto
      return this.set(0);
    }
    this.onChange?.();
    if (this.pending != null) return this.set(this.pending);
  }

  /** Call for every frame with markerWhite(), or null when the markers are not found. */
  update(white, now) {
    this.white = white;
    if (white !== null || this.lastSeen === null) this.lastSeen = now;
    if (this.kind === 'none' || this.busy) return;
    if (!this.applied) { this.begin(); return; }
    this.readyAt ??= now + SETTLE_MS[this.kind];
    if (now < this.readyAt || this.locked) return;
    if (white === null) this.search(now);
    else this.correct(white, now);
  }

  correct(white, now) {
    this.sweepAt = 0;
    this.sweepDone = null;
    const target = clamp(TARGET * 2 ** this.bias, 0.02, 0.8);
    const clipped = white >= CLIPPED;
    const error = clipped ? -1 : clamp(Math.log2(target / toLinear(Math.max(4, white))), -2, 2);
    if (!clipped && Math.abs(error) <= TOLERANCE) {
      this.badSince = this.lastTry = null;
      this.stuck = 0;
      if (this.good !== this.level) { this.good = this.level; this.onGood?.(this.level); }
      return;
    }
    this.badSince ??= now;
    if (now - this.badSince < BAD_MS) return;
    const next = clamp(this.level + error, this.min, this.max);
    if (next === this.level) return; // at the camera's limit
    // If several changes made no difference, the camera is ignoring us.
    this.stuck = this.lastTry !== null && Math.abs(white - this.lastTry) < 3 ? this.stuck + 1 : 0;
    this.lastTry = white;
    if (this.kind === 'manual' && this.stuck >= (clipped ? 8 : 3)) { this.useAssist(); this.set(0); return; }
    this.badSince = null;
    this.set(next);
  }

  /** Markers not found: try other exposures around the last good one, then go back to it. */
  search(now) {
    this.badSince = null;
    if (now - this.lastSeen < (this.good === null ? 700 : LOST_MS)) return;
    if (this.sweepAt >= SWEEP.length) {
      this.sweepDone ??= now;
      if (now - this.sweepDone < (this.good === null ? 1500 : RESWEEP_MS)) return;
      this.sweepAt = 0;
      this.sweepDone = null;
    }
    this.set((this.good ?? this.base) + SWEEP[this.sweepAt++]);
  }

  /** What is in use, in words, for the setup screen. */
  describe() {
    const white = this.white === null ? '' : ` · marker white ${this.white} of 255`;
    if (this.kind === 'none') return 'This browser gives no control over exposure.';
    if (!this.applied) return 'Camera on auto until the phone is paired.';
    if (this.kind === 'assist') return `Camera on auto, metering the middle, ${this.level > 0 ? '+' : ''}${this.level.toFixed(1)} stops${white}`;
    const { exposureTime, iso } = this.split(this.level);
    return `Shutter 1/${Math.round(10000 / exposureTime)} s${iso ? ` · ISO ${iso}` : ''}${white}`;
  }
}
