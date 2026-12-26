// Keeps the screen on. Browsers drop the lock whenever the page is hidden and may refuse it (battery saver),
// so this asks again when the page returns, on the next tap, and shortly after losing it.
const RETRY_MS = 1000;

export class KeepAwake {
  /** onChange gets 'off', 'on', 'refused' or 'unsupported'. */
  constructor(onChange, { nav = navigator, doc = document } = {}) {
    this.onChange = onChange;
    this.nav = nav;
    this.doc = doc;
    this.wanted = false;
    this.lock = null;
    this.asking = false;
    this.status = 'off';
    const again = () => this.request();
    doc.addEventListener('visibilitychange', again);
    doc.addEventListener('pointerdown', again);
  }

  want(on) {
    this.wanted = on;
    if (on) return this.request();
    this.lock?.release().catch(() => {});
    this.lock = null;
    this.report('off');
  }

  report(status) {
    if (status === this.status) return;
    this.status = status;
    this.onChange?.(status);
  }

  async request() {
    if (!this.wanted || this.lock || this.asking || this.doc.visibilityState !== 'visible') return;
    if (!this.nav.wakeLock) { this.report('unsupported'); return; }
    this.asking = true;
    try {
      const lock = await this.nav.wakeLock.request('screen');
      if (!this.wanted) { lock.release().catch(() => {}); return; }
      this.lock = lock;
      lock.addEventListener('release', () => {
        if (this.lock !== lock) return;
        this.lock = null;
        setTimeout(() => this.request(), RETRY_MS);
      });
      this.report('on');
    } catch {
      // Hiding the page also fails the request. That is not a refusal: returning to the page asks again.
      if (this.doc.visibilityState === 'visible') this.report('refused');
    } finally {
      this.asking = false;
    }
  }
}
