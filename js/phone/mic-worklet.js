// Runs on the audio thread, so camera tracking on the main thread cannot make the microphone skip.
// Collects the input into blocks and posts each with the audio-clock time of its end.
class MicTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(1024);
    this.n = 0;
  }

  process([input]) {
    const ch = input[0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.block[this.n++] = ch[i];
      if (this.n === this.block.length) {
        this.port.postMessage({ samples: this.block, endMs: ((currentFrame + i + 1) / sampleRate) * 1000 }, [this.block.buffer]);
        this.block = new Float32Array(1024);
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic-tap', MicTap);
