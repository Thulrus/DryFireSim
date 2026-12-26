// Procedural Web Audio API sounds for DryFireSim: crisp muzzle/trigger cue,
// realistic speed-of-sound delayed steel gong ring, paper thump, and dirt miss puff.

export class RangeAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    /** Called as (delaySec, durationSec) for every sound, so the phone's microphone can ignore it. */
    this.onPlay = null;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** Subtle dry snap confirming shot registration. */
  playShotAck() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.onPlay?.(0, 0.04);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.03);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Delayed steel ring scaled by plate size (in) and range distance (yd). */
  playSteelRing(delaySec, plateSizeIn = 12, rangeYd = 500) {
    const ctx = this.ensure();
    if (!ctx) return;
    // Only the strike could pass for a trigger click; the ring that follows is not sharp enough.
    this.onPlay?.(Math.max(0.02, Math.min(5, delaySec)), 0.05);
    const t0 = ctx.currentTime + Math.max(0.02, Math.min(5, delaySec));
    const baseFreq = Math.max(380, Math.min(1800, 12500 / Math.max(6, plateSizeIn)));
    const vol = Math.max(0.08, Math.min(0.32, 0.35 * (400 / Math.max(250, rangeYd))));

    // Metallic strike transient (filtered noise burst)
    const bufLen = Math.floor(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = baseFreq * 1.9;
    bp.Q.value = 3.5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.9, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05);
    noise.connect(bp); bp.connect(ng); ng.connect(ctx.destination);
    noise.start(t0);

    // Inharmonic steel partials
    const ratios = [1.0, 1.58, 2.34, 3.12];
    const decays = [1.1, 0.8, 0.5, 0.32];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * r, t0);
      g.gain.setValueAtTime(vol * (0.55 / (idx + 1)), t0);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + decays[idx]);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + decays[idx] + 0.05);
    });
  }

  /** Soft muffled thump for dirt berm splash / miss. */
  playMissThump(delaySec) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.onPlay?.(Math.max(0.02, Math.min(5, delaySec)), 0.1);
    const t0 = ctx.currentTime + Math.max(0.02, Math.min(5, delaySec));
    const bufLen = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.35));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
    src.connect(lp); lp.connect(g); g.connect(ctx.destination);
    src.start(t0);
  }

  /** Timer beep for timed stages. */
  playBeep(freq = 1200, dur = 0.18) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.onPlay?.(0, dur);
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
}
