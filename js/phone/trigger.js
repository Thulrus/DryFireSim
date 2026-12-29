// On-device acoustic dry-fire trigger click detector.
// Processes microphone audio locally and emits click timestamps only; audio never leaves the device.

const STORAGE_KEY = 'dryfiresim.triggerProfile.v4'; // v4: v3 could have learned a faint creak instead of the strike
const SETTINGS_KEY = 'dryfiresim.triggerSettings.v3';

// Band edges in DFT bins for a 256-sample window: about 190 Hz to 24 kHz at 48 kHz.
const BAND_EDGES = [1, 2, 3, 4, 5, 7, 9, 12, 16, 21, 27, 35, 45, 58, 75, 97, 128];
const HANN = Float32Array.from({ length: 256 }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / 255));

const ENV_STEPS = 30; // loudness per millisecond, from 5 ms before the strike to 25 ms after
const ENV_SLIDE = 3;  // milliseconds two envelopes may be shifted to line up

// Training, in milliseconds
const TRAIN_PRESS = 250;       // skip the tap of the finger landing on the button
const TRAIN_RELEASE = 40;      // and the one of it lifting off
const TRAIN_SHORTEST = 300;    // a hold with less listening time than this was probably a tap
const TRAIN_LONGEST = 10000;   // stop listening if the button is never let go
const TRAIN_MAX_PULLS = 8;     // stop asking if the pulls never agree
const TRAIN_LOUDER = 1.5;      // a later sound in the same hold replaces an earlier one if this much louder: a strike beats the
                               // creak before it, but a reset does not beat its strike
const SAME_LEVEL = 4;          // pulls of one trigger differ in loudness by less than this factor
const SAME_SOUND = 0.8;        // two recordings of one sound match at least this well

/** What a click sounds like: tone (16 bands, log scale) and how its loudness changes over time.
 *  The timing matters most. A hammer that bounces and a trigger reset can have the same tone. */
function soundFeature(h, at, ms) {
  const env = new Float32Array(ENV_STEPS), step = ms(1), from = at - ms(5);
  for (let k = 0; k < ENV_STEPS; k++) {
    let sum = 0;
    for (let i = from + k * step; i < from + (k + 1) * step; i++) sum += (h[i] || 0) ** 2;
    env[k] = Math.sqrt(sum / step);
  }

  const power = new Float64Array(16);
  for (let f = 0; f < 8; f++) { // windows every 128 samples, covering about 24 ms
    const start = at - 96 + f * 128;
    for (let b = 0; b < 16; b++) {
      for (let k = BAND_EDGES[b]; k < BAND_EDGES[b + 1]; k++) {
        // Goertzel: the strength of one frequency without a sine table
        const c = 2 * Math.cos((2 * Math.PI * k) / 256);
        let s1 = 0, s2 = 0;
        for (let n = 0; n < 256; n++) { const s0 = (h[start + n] || 0) * HANN[n] + c * s1 - s2; s2 = s1; s1 = s0; }
        power[b] += (s1 * s1 + s2 * s2 - c * s1 * s2) / (BAND_EDGES[b + 1] - BAND_EDGES[b]);
      }
    }
  }
  // Ignore anything 30 dB below the strongest band: that is room noise or microphone limits, not the click.
  const floor = Math.max(...power) * 1e-3 + 1e-12;
  return { env: Array.from(env), spec: Array.from(power, p => Math.log10(p + floor)) };
}

/** Similarity in shape of a[ai..] and b[bi..]: 1 is identical, 0 unrelated. Overall loudness does not matter. */
function correlate(a, ai, b, bi, n) {
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[ai + i]; mb += b[bi + i]; }
  ma /= n; mb /= n;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[ai + i] - ma, y = b[bi + i] - mb;
    dot += x * y; na += x * x; nb += y * y;
  }
  return Math.max(0, dot / (Math.sqrt(na * nb) || 1));
}

function similarity(a, b) {
  let env = 0;
  for (let d = -ENV_SLIDE; d <= ENV_SLIDE; d++) {
    env = Math.max(env, correlate(a.env, ENV_SLIDE + d, b.env, ENV_SLIDE, ENV_STEPS - 2 * ENV_SLIDE));
  }
  return env ** 0.6 * correlate(a.spec, 0, b.spec, 0, 16) ** 0.4; // a product, so both must agree
}

/** How well a sound matches a set of examples: the average of its two best matches. */
function matchTo(sound, examples) {
  const s = examples.map(e => similarity(sound, e)).sort((a, b) => b - a);
  return s.length > 1 ? (s[0] + s[1]) / 2 : s[0] ?? 0;
}

const median = list => list.slice().sort((a, b) => a - b)[(list.length - 1) >> 1];

const isFeature = f => Array.isArray(f?.env) && f.env.length === ENV_STEPS && Array.isArray(f.spec) && f.spec.length === 16;

export class TriggerDetector {
  constructor({ onClick, onReject, onLevel, onTrainProgress } = {}) {
    this.onClick = onClick;
    this.onReject = onReject;
    this.onLevel = onLevel;
    this.onTrainProgress = onTrainProgress;

    this.ctx = null;
    this.stream = null;
    this.node = null;
    this.running = false;

    this.startGen = 0; // bumped by stop(), so a start still waiting on permission knows to give up
    this.starting = null;
    this.sensitivity = 4; // how many times louder than the room's usual peaks a click must be
    this.minPeak = 0.025;
    this.minMatch = 0.8;    // how closely a sound must match the trained click (0 to 1)
    this.cooldownMs = 320;
    this.debug = null; // { audio(samples, sampleRate, firstSample, endMs), event(name, data) }, set only while recording a debug log
    this.quietSpans = []; // [fromMs, toMs] in which the PC is playing its own sounds
    this.resetAudio();

    this.training = false;
    this.train = null;
    this.loadSettings();
    this.profile = this.loadProfile();
  }

  loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (s && typeof s === 'object') {
        if (typeof s.sensitivity === 'number') this.sensitivity = s.sensitivity;
        if (typeof s.minMatch === 'number') this.minMatch = s.minMatch;
      }
    } catch {}
  }

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        sensitivity: this.sensitivity,
        minMatch: this.minMatch,
      }));
    } catch {}
  }

  loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (!p?.clicks?.length || !p.clicks.every(isFeature) || !p.others?.every(isFeature)) return null;
      return p;
    } catch { return null; }
  }

  saveProfile(p) {
    this.profile = p;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {}
  }

  clearProfile() {
    this.profile = null;
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }

  /**
   * Learn the trigger one pull at a time. The user marks each one: beginPull() when the button goes down, endPull() when it
   * comes up. Nothing outside that is recorded, so resets and handling between pulls do not matter.
   * onTrainProgress gets { phase, n, target }, where n pulls are recorded and phase is one of:
   * 'ready' (waiting for beginPull), 'wait' (skipping the button tap), 'listen', 'got', 'unheard', 'short', 'again',
   * 'done' or 'failed'.
   */
  startTraining(target = 4) {
    this.training = true;
    this.train = { target, from: null, to: null, open: false, best: null, pulls: [] };
    this.reportTraining('ready');
  }

  /** The user is holding the button: the trigger's sound is somewhere between now and endPull(). */
  beginPull() {
    if (!this.training || this.train.from !== null) return;
    Object.assign(this.train, { from: performance.now() + TRAIN_PRESS, to: null, open: false, best: null });
    this.reportTraining('wait');
  }

  /** The button was let go. The pull is taken once the audio up to here has been examined. */
  endPull() {
    if (!this.training || this.train.from === null || this.train.to !== null) return;
    this.train.to = performance.now() - TRAIN_RELEASE;
  }

  /** Forget the last recorded pull, for when it was some other sound. */
  undoPull() {
    if (!this.training || this.train.from !== null || !this.train.pulls.length) return;
    this.train.pulls.pop();
    this.reportTraining('ready');
  }

  cancelTraining() {
    this.training = false;
    this.train = null;
  }

  reportTraining(phase) {
    const { pulls, target } = this.train;
    this.debug?.event('train', { phase, n: pulls.length, peaks: pulls.map(p => p.peak) });
    this.onTrainProgress?.({ phase, n: pulls.length, target });
  }

  resetAudio() {
    this.hist = new Float32Array(0); // recent audio, long enough to judge what surrounds a click
    this.histStart = 0;              // sample number of hist[0]
    this.scanFrom = 0;               // next sample number to look at
    this.levels = [];                // recent block peaks
    this.ambient = 0.01;             // typical block peak in this room
  }

  /** Ignore anything heard between two performance.now() times. */
  ignoreBetween(fromMs, toMs) {
    this.quietSpans.push([fromMs, toMs]);
    if (this.quietSpans.length > 30) this.quietSpans.shift();
  }

  /** Quieter sounds are not looked at. In training and after it, that includes any much quieter than the trigger. */
  get threshold() {
    const pulls = this.train?.pulls;
    const known = this.training ? (pulls.length ? median(pulls.map(p => p.peak)) / SAME_LEVEL : 0) : this.profile?.minPeak ?? 0;
    return Math.max(this.minPeak, this.ambient * this.sensitivity, known);
  }

  /** Resolves true when listening, or false if stop() was called first. Safe to call twice. */
  start() {
    if (this.running) return Promise.resolve(true);
    this.starting ??= this.open(this.startGen).finally(() => { this.starting = null; });
    return this.starting;
  }

  async open(gen) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone API unavailable (requires HTTPS)');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        voiceIsolation: false,
        channelCount: 1,
      },
      video: false,
    });
    if (gen !== this.startGen) {
      stream.getTracks().forEach(t => t.stop());
      return false;
    }
    this.stream = stream;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = new AudioCtx();
    this.resetAudio();
    this.debug?.event('mic', { label: stream.getAudioTracks?.()[0]?.label, settings: stream.getAudioTracks?.()[0]?.getSettings?.(), sampleRate: ctx.sampleRate });

    const src = ctx.createMediaStreamSource(stream);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    const node = await this.openTap(ctx).catch(err => {
      if (gen === this.startGen) throw err; // failing after stop() is expected: the context is closed
      return {};
    });
    if (gen !== this.startGen) { // stop() has already closed the context and the stream
      if (node.port) node.port.onmessage = null;
      node.onaudioprocess = null;
      return false;
    }
    this.node = node;
    src.connect(node);
    node.connect(mute);
    mute.connect(ctx.destination);
    this.running = true;
    if (ctx.state === 'suspended') await ctx.resume();
    return this.running;
  }

  /** A node that passes microphone audio to handleBuffer. */
  async openTap(ctx) {
    if (ctx.audioWorklet) {
      try {
        await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
        const node = new AudioWorkletNode(ctx, 'mic-tap', { numberOfInputs: 1, numberOfOutputs: 1 });
        const sampleRate = ctx.sampleRate, lags = [];
        node.port.onmessage = ({ data }) => {
          // Blocks can wait while the camera is processed. The shortest recent delay ties the two clocks together.
          lags.push(performance.now() - data.endMs);
          if (lags.length > 200) lags.shift();
          this.handleBuffer({ sampleRate, getChannelData: () => data.samples }, data.endMs + Math.min(...lags));
        };
        return node;
      } catch (err) { console.warn('AudioWorklet unavailable, using the older microphone path', err); }
    }
    const node = ctx.createScriptProcessor(1024, 1, 1);
    node.onaudioprocess = ev => this.handleBuffer(ev.inputBuffer);
    return node;
  }

  stop() {
    this.startGen++;
    this.starting = null;
    this.running = false;
    this.cancelTraining();
    if (this.node) this.node.onaudioprocess = null;
    if (this.node?.port) this.node.port.onmessage = null;
    try { this.node?.disconnect(); } catch {}
    try { this.stream?.getTracks().forEach(t => t.stop()); } catch {}
    try { this.ctx?.close()?.catch?.(() => {}); } catch {}
    this.node = null;
    this.stream = null;
    this.ctx = null;
  }

  /** Take the next block of audio. nowMs is the performance.now() time at which it ended. */
  handleBuffer(buffer, nowMs = performance.now()) {
    if (!this.running) return;
    const ch = buffer.getChannelData(0);
    const sr = buffer.sampleRate || 48000;
    const ms = n => Math.round((n * sr) / 1000);

    const keep = Math.min(this.hist.length, ms(350));
    const hist = new Float32Array(keep + ch.length);
    hist.set(this.hist.subarray(this.hist.length - keep));
    hist.set(ch, keep);
    this.histStart += this.hist.length - keep;
    this.hist = hist;
    const end = this.histStart + hist.length;
    this.debug?.audio(ch, sr, end - ch.length, nowMs);

    let peak = 0;
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));

    // The median of the last ~2 s follows the room up and down, and one loud click cannot move it.
    this.levels.push(peak);
    if (this.levels.length > 96) this.levels.shift();
    this.ambient = Math.max(0.002, this.levels.slice().sort((a, b) => a - b)[this.levels.length >> 1]);
    this.onLevel?.(peak, this.threshold);
    if (this.levels.length < 15) { this.scanFrom = end; return; } // learn the room first

    // A click is judged 60 ms after it starts, once it is clear whether the sound died away.
    // Its timestamp is still that of the first loud sample. Without training there is no telling a creak from the strike
    // after it, so wait longer for something louder.
    const settled = this.training || this.profile, lookMs = settled ? 40 : 160;
    const need = ms(lookMs + 20);
    let at = Math.max(this.scanFrom, this.histStart);
    while (at + need <= end) {
      if (Math.abs(hist[at - this.histStart]) < this.threshold) { at++; continue; }
      const tOnset = nowMs - ((end - at) / sr) * 1000;
      // A faint tick just before the strike must not use up the strike's turn.
      const skip = this.louderSoon(at - this.histStart, ms, lookMs);
      if (skip) { at += skip; continue; }
      const used = this.judge(at - this.histStart, tOnset, ms);
      // Only a shot blocks what follows. After anything else, the strike may be milliseconds away.
      at += used ? ms(this.cooldownMs) : ms(10);
    }
    this.scanFrom = at;
    if (this.training) this.stepTraining(nowMs - ((end - at) / sr) * 1000);
  }

  /** Samples to skip from hist[i] if a sound over 5 times louder starts within lookMs, else 0. */
  louderSoon(i, ms, lookMs) {
    const h = this.hist;
    let first = 0;
    for (let k = i; k < i + ms(8); k++) first = Math.max(first, Math.abs(h[k]));
    for (let k = i + ms(8); k < i + ms(lookMs); k++) if (Math.abs(h[k]) > 5 * first) return k - i;
    return 0;
  }

  /** Decide whether the sound starting at hist[i] is a trigger click. Returns true if it fired. */
  judge(i, tOnset, ms) {
    const h = this.hist;
    const rms = (from, to) => {
      let sum = 0;
      from = Math.max(0, from);
      for (let k = from; k < to; k++) sum += h[k] * h[k];
      return Math.sqrt(sum / Math.max(1, to - from));
    };
    if (this.quietSpans.some(([a, b]) => tOnset >= a && tOnset <= b)) return false;

    let peak = 0;
    for (let k = i; k < i + ms(20); k++) peak = Math.max(peak, Math.abs(h[k]));
    const before = rms(i - ms(25), i - ms(1)), after = rms(i + ms(40), i + ms(60));
    const sharp = peak > 5 * before;    // starts suddenly
    const brief = after < 0.18 * peak;  // and dies away
    const verdict = (reason, more) => {
      this.debug?.event('sound', { verdict: reason, sample: this.histStart + i, tOnset, peak, before, after, threshold: this.threshold, ambient: this.ambient, training: this.training, ...more });
    };
    if (!sharp || !brief) {
      verdict(sharp ? 'too-long' : 'not-sudden');
      this.onReject?.({ reason: 'not-a-click', peak });
      return false;
    }

    let start = i; // where it gets properly loud, a steadier landmark than the first sample over the threshold
    while (Math.abs(h[start]) < 0.35 * peak) start++;
    const sound = soundFeature(h, start, ms);
    if (this.training) {
      verdict('candidate');
      this.addTrainingSound(sound, peak, tOnset);
      return false;
    }

    let match = 1;
    if (this.profile) {
      match = matchTo(sound, this.profile.clicks);
      const other = matchTo(sound, this.profile.others);
      if (match < this.minMatch) {
        verdict('mismatch', { match });
        this.onReject?.({ reason: 'mismatch', peak, match, minMatch: this.minMatch });
        return false;
      }
      if (other >= match) {
        verdict('reset', { match, other });
        this.onReject?.({ reason: 'reset', peak, match, other });
        return false;
      }
    }
    verdict('fired', { match });
    this.onClick?.({ t: tOnset, peak, match, source: 'mic' });
    return true;
  }

  addTrainingSound(sound, peak, t) {
    const tr = this.train;
    if (tr.from === null || t < tr.from || (tr.to !== null && t > tr.to)) return;
    if (!tr.best || peak > TRAIN_LOUDER * tr.best.peak) tr.best = { click: sound, peak, t };
  }

  /** Keep the sound chosen for this pull. */
  finishPull() {
    const tr = this.train;
    tr.from = null;
    tr.pulls.push(tr.best);
    const enough = tr.pulls.length >= tr.target;
    const prof = enough ? this.buildProfile(tr.pulls, tr.target) : null;
    if (prof) this.saveProfile(prof);
    const failed = !prof && tr.pulls.length >= TRAIN_MAX_PULLS;
    if (prof || failed) this.training = false; // so whoever hears the report sees training as over
    this.reportTraining(prof ? 'done' : failed ? 'failed' : enough ? 'again' : 'got');
    if (!this.training) this.train = null;
  }

  /** Report when listening opens, and finish the pull once the button is up. t is how far the audio has been examined. */
  stepTraining(t) {
    const tr = this.train;
    if (tr.from === null) return;
    if (tr.to === null && t - tr.from > TRAIN_LONGEST) tr.to = t; // the release was never heard of
    if (tr.to !== null) {
      if (t < tr.to) return;
      if (tr.best) { this.finishPull(); return; }
      const short = tr.to - tr.from < TRAIN_SHORTEST;
      tr.from = null;
      this.reportTraining(short ? 'short' : 'unheard');
    } else if (!tr.open && t >= tr.from) {
      tr.open = true;
      this.reportTraining('listen');
    }
  }

  /** A profile from the pulls whose clicks agree with each other, or null if fewer than `target` do. */
  buildProfile(pulls, target) {
    const alike = pulls.map(p => pulls.filter(q => similarity(p.click, q.click) >= SAME_SOUND
      && Math.max(p.peak, q.peak) < SAME_LEVEL * Math.min(p.peak, q.peak)));
    const good = alike.reduce((a, b) => (b.length > a.length ? b : a));
    if (good.length < target) return null;
    const clicks = good.map(p => p.click);
    const meanPeak = good.reduce((a, p) => a + p.peak, 0) / good.length;
    return { clicks, others: [], minPeak: Math.max(0.02, meanPeak * 0.2), meanPeak };
  }
}
