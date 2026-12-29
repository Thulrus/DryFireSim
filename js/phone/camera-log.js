// Watches the camera and tracker for the debug log: one 'cam' line a second, plus images when tracking is lost.
const LOCKED_IMAGE_MS = 20000, LOST_IMAGE_MS = 2000, LOST_FIRST_MS = 300, MAX_IMAGES = 400;

/** Time for a fixed amount of arithmetic. If it grows during a session, the phone is slowing itself down, usually from heat. */
function speedTest() {
  const t = performance.now();
  let x = 1;
  for (let i = 0; i < 400000; i++) x = (Math.imul(x, 1664525) + 1013904223) | 0;
  return performance.now() - t + (x === 7 ? 1e-9 : 0);
}

const round = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);

export class CameraLog {
  /** getState returns { track, video, exposure, link, extra } as they are now. */
  constructor(log, getState) {
    this.log = log;
    this.getState = getState;
    this.images = 0;
    this.lastImage = -Infinity;
    this.lostAt = null;
    this.locked = null;
    this.lastFrame = 0;
    this.lastPresented = null;
    this.due = performance.now() + 1000;
    this.clear();
    setInterval(() => this.second(), 1000);
  }

  clear() {
    this.s = { frames: 0, presented: 0, locked: 0, gapMax: 0, delay: 0, minN: 9, rms: 0, stages: {}, stageMax: 0 };
  }

  /** Log what is asked of the camera, how long it took, and what it then reports. */
  watch(track) {
    this.log.event('camera', { label: track.label, settings: track.getSettings?.(), caps: track.getCapabilities?.() });
    for (const name of ['mute', 'unmute', 'ended']) track.addEventListener(name, () => this.log.event(`camera-${name}`));
    const apply = track.applyConstraints.bind(track);
    track.applyConstraints = async wanted => {
      const t = performance.now();
      let error;
      try { return await apply(wanted); }
      catch (e) { error = String(e); throw e; }
      finally { this.log.event('constraints', { wanted: wanted?.advanced ?? wanted, ms: round(performance.now() - t), error, settings: track.getSettings?.() }); }
    };
  }

  /** After each processed frame. marks is [[stage, performance.now() at its end], ...] following t0. */
  frame({ t0, marks, meta, result, gray, w, h, white }) {
    const s = this.s;
    s.frames++;
    if (this.lastFrame) s.gapMax = Math.max(s.gapMax, t0 - this.lastFrame);
    this.lastFrame = t0;
    if (meta?.presentedFrames) {
      if (this.lastPresented !== null) s.presented += Math.max(0, meta.presentedFrames - this.lastPresented);
      this.lastPresented = meta.presentedFrames;
      if (meta.captureTime) s.delay += t0 - meta.captureTime;
    }
    let last = t0;
    for (const [stage, t] of marks) { s.stages[stage] = (s.stages[stage] || 0) + t - last; last = t; }
    s.stageMax = Math.max(s.stageMax, last - t0);
    if (result) { s.locked++; s.minN = Math.min(s.minN, result.n); s.rms += result.rms; }

    if (!!result !== this.locked) {
      this.locked = !!result;
      this.lostAt = result ? null : t0;
      this.log.event(result ? 'lock' : 'lost', { n: result?.n, white });
    }
    const wait = result ? LOCKED_IMAGE_MS : LOST_IMAGE_MS;
    if (this.images < MAX_IMAGES && t0 - this.lastImage > wait && (result || t0 - this.lostAt > LOST_FIRST_MS)) {
      this.images++;
      this.lastImage = t0;
      this.log.frame(gray, w, h, result ? `lock${result.n}` : 'lost');
    }
  }

  second() {
    const now = performance.now(), late = now - this.due, s = this.s, n = Math.max(1, s.frames);
    this.due = now + 1000;
    const { track, video, exposure, link, extra } = this.getState();
    const set = track?.getSettings?.() || {};
    this.log.event('cam', {
      frames: s.frames, presented: s.presented, locked: s.locked, minN: s.locked ? s.minN : 0, rms: round(s.rms / Math.max(1, s.locked)),
      gapMax: round(Math.max(s.gapMax, this.lastFrame ? now - this.lastFrame : 0)), delay: round(s.delay / n),
      ms: Object.fromEntries(Object.entries(s.stages).map(([k, v]) => [k, round(v / n)])), msMax: round(s.stageMax),
      speed: round(speedTest()), timerLate: round(late),
      white: exposure?.white, exposure: exposure && { kind: exposure.kind, level: round(exposure.level), locked: exposure.locked, applied: exposure.applied },
      shutter: set.exposureTime, iso: set.iso, exposureMode: set.exposureMode, focusMode: set.focusMode, focus: set.focusDistance, fps: set.frameRate,
      track: track ? `${track.readyState}${track.muted ? ' muted' : ''}` : 'none', video: `${video.readyState}${video.paused ? ' paused' : ''}`,
      heapMb: round((performance.memory?.usedJSHeapSize || 0) / 1e6), linkWaiting: link?.waiting?.(), ...extra,
    });
    this.clear();
  }
}
