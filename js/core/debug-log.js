// Records what a page sees and hears to the local test server, for finding faults. It works only with a server started by
// `node tools/serve.mjs --debug`; anywhere else, GitHub Pages included, startDebugLog() returns null and nothing is recorded.
const MAX_WAITING = 40; // uploads held if the network is slow; beyond this the oldest are dropped, and counted

/** onState(ok) runs when the server stops answering, so nothing is being recorded, and when it is back. */
export async function startDebugLog(role, onState) {
  if (location.hostname.endsWith('.github.io')) return null;
  try {
    const lan = await fetch('./__lan', { cache: 'no-store' });
    if (!lan.ok || !(await lan.json()).debug) return null;
    const res = await fetch(`./__debug/start?role=${role}`, { method: 'POST' });
    return res.ok ? new DebugLog((await res.json()).session, onState) : null;
  } catch { return null; }
}

class DebugLog {
  constructor(session, onState) {
    this.onState = onState;
    this.ok = true;
    this.base = `./__debug/${session}`;
    this.lines = [];
    this.queue = [];
    this.sending = false;
    this.dropped = 0;
    this.pcm = null;
    this.mic = 0;
    this.event('start', { wall: new Date().toISOString(), agent: navigator.userAgent, cores: navigator.hardwareConcurrency, url: location.pathname });
    setInterval(() => this.flush(), 1000);
    addEventListener('pagehide', () => { this.event('pagehide'); navigator.sendBeacon(`${this.base}/log`, this.takeLines()); });
    addEventListener('error', e => this.event('error', { message: e.message, at: `${e.filename}:${e.lineno}` }));
    addEventListener('unhandledrejection', e => this.event('error', { message: String(e.reason?.stack || e.reason) }));
    document.addEventListener('visibilitychange', () => this.event('visibility', { state: document.visibilityState }));
  }

  /** One line of the log. t is performance.now(), the clock used for frames, clicks and poses. */
  event(name, data = {}) {
    if (name === 'mic') { this.sendAudio(); this.mic++; data = { file: `mic-${this.mic}.wav`, ...data }; }
    this.lines.push(JSON.stringify({ t: Math.round(performance.now() * 10) / 10, name, ...data }));
  }

  /** A block of microphone audio. firstSample counts from when the microphone was turned on, as in 'sound' events. */
  audio(samples, sampleRate, firstSample, endMs) {
    if (!this.pcm) {
      this.pcm = { from: firstSample, sr: sampleRate, data: new Int16Array(sampleRate + 4096), n: 0 };
      if (firstSample % (sampleRate * 10) < sampleRate) this.event('audio-clock', { mic: this.mic, sample: firstSample + samples.length, endMs });
    }
    const p = this.pcm;
    for (let i = 0; i < samples.length; i++) p.data[p.n++] = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32768)));
    if (p.n >= sampleRate) this.sendAudio();
  }

  sendAudio() {
    const p = this.pcm;
    this.pcm = null;
    if (p?.n) this.post(`audio?mic=${this.mic}&sr=${p.sr}&from=${p.from}`, p.data.slice(0, p.n));
  }

  /** A grayscale camera image, exactly as the tracker got it. */
  frame(gray, w, h, tag) {
    const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`);
    const body = new Uint8Array(head.length + gray.length);
    body.set(head);
    body.set(gray, head.length);
    const name = `${String(Math.round(performance.now())).padStart(8, '0')}-${tag}.pgm`;
    this.event('frame', { file: name });
    this.post(`frame?name=${name}`, body);
  }

  takeLines() { return this.lines.splice(0).map(l => l + '\n').join(''); }

  flush() {
    if (this.dropped) { this.event('dropped-uploads', { n: this.dropped }); this.dropped = 0; }
    if (this.lines.length) this.post('log', this.takeLines());
  }

  post(what, body) {
    this.queue.push([what, body]);
    if (this.queue.length > MAX_WAITING) { this.queue.shift(); this.dropped++; }
    if (!this.sending) this.drain();
  }

  async drain() {
    this.sending = true;
    while (this.queue.length) {
      const [what, body] = this.queue.shift();
      let ok = false;
      try { ok = (await fetch(`${this.base}/${what}`, { method: 'POST', body })).ok; } catch {}
      if (ok !== this.ok) { this.ok = ok; this.onState?.(ok); }
      if (!ok) { this.dropped++; await new Promise(r => setTimeout(r, 1000)); }
    }
    this.sending = false;
  }
}
