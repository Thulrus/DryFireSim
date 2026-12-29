import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TriggerDetector } from '../js/phone/trigger.js';

const SR = 48000, BLOCK = 1024;

/** Repeatable random numbers, so a failure can be reproduced. */
function rng(seed) {
  let s = seed >>> 0;
  const u = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  return { u, gauss: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) };
}
function noise(sec, rms, seed = 1) {
  const r = rng(seed);
  return Float32Array.from({ length: Math.round(sec * SR) }, () => r.gauss() * rms);
}
/** Trigger-like click: a hard broadband strike that dies out within a few milliseconds. */
function addClick(x, atSec, peak = 0.6, seed = 9) {
  const r = rng(seed), i0 = Math.round(atSec * SR);
  for (let i = 0; i < SR * 0.02; i++) {
    x[i0 + i] += peak * Math.exp(-i / (SR * 0.0025)) * (0.7 * Math.cos(2 * Math.PI * 3200 * i / SR) + 0.3 * (2 * r.u() - 1));
  }
  return x;
}
/** Voice-like sound: a buzz with harmonics that lasts a few hundred milliseconds. */
function addVoice(x, atSec, durSec, peak = 0.3) {
  const i0 = Math.round(atSec * SR), n = Math.round(durSec * SR);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let h = 1; h <= 8; h++) v += Math.cos(2 * Math.PI * 140 * h * i / SR) / h;
    x[i0 + i] += peak * v / 2.7 * Math.min(1, i / (SR * 0.02), (n - i) / (SR * 0.05));
  }
  return x;
}

/** Feed audio through the detector with performance.now() following the audio clock.
 *  `events` are [seconds, function] pairs to run on the way, in order. */
function feed(det, x, sr = SR, events = []) {
  const real = performance.now, todo = events.slice();
  try {
    for (let i = 0; i + BLOCK <= x.length; i += BLOCK) {
      const t = 100000 + ((i + BLOCK) / sr) * 1000;
      performance.now = () => t;
      while (todo.length && todo[0][0] * 1000 <= t - 100000) todo.shift()[1]();
      det.handleBuffer({ sampleRate: sr, getChannelData: () => x.subarray(i, i + BLOCK) });
    }
  } finally { performance.now = real; }
}
/** Hold the button from `before` seconds ahead of each time given until `after` seconds past it. */
const presses = (det, times, before = 0.9, after = 0.35) => times.flatMap(t => [[t - before, () => det.beginPull()], [t + after, () => det.endPull()]]);
function listen(x, setup) {
  const clicks = [];
  const det = new TriggerDetector({ onClick: e => clicks.push((e.t - 100000) / 1000) });
  det.running = true;
  setup?.(det);
  feed(det, x);
  return clicks;
}

test('steady background noise never fires, at any level', () => {
  for (const rms of [0.002, 0.01, 0.02, 0.05, 0.1]) assert.deepEqual(listen(noise(12, rms)), [], `rms ${rms}`);
});

test('a room that suddenly gets louder does not keep firing', () => {
  const x = noise(12, 0.003);
  noise(9, 0.04, 5).forEach((v, i) => { x[i + 3 * SR] += v; });
  assert.ok(listen(x).length <= 1);
});

test('talking does not fire', () => {
  const x = noise(8, 0.003);
  for (let t = 2; t < 7; t += 0.7) addVoice(x, t, 0.4);
  assert.deepEqual(listen(x), []);
});

test('real clicks fire once each, with accurate times, wherever they fall in a block', () => {
  for (const rms of [0.002, 0.01, 0.02]) {
    const at = [2, 3.0071, 4.0133, 5.0199, 6.0207], x = noise(8, rms);
    at.forEach((t, i) => addClick(x, t, 0.6, 20 + i));
    const got = listen(x);
    assert.equal(got.length, at.length, `rms ${rms}: ${got}`);
    got.forEach((t, i) => assert.ok(Math.abs(t - at[i]) < 0.003, `${t} vs ${at[i]}`));
  }
});

test('turning the mic off stops every listener, even after a double tap', async () => {
  let live = 0;
  const nodes = [];
  const wire = { connect() {}, disconnect() {}, gain: {} };
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => {
    live++;
    await new Promise(r => setTimeout(r, 5));
    let on = true;
    return { getTracks: () => [{ stop: () => { if (on) live--; on = false; } }] };
  } } } });
  globalThis.window = { AudioContext: class {
    state = 'running';
    createMediaStreamSource() { return { ...wire }; }
    createScriptProcessor() { const n = { ...wire }; nodes.push(n); return n; }
    createGain() { return { ...wire }; }
    async close() {}
  } };
  try {
    let clicks = 0;
    const det = new TriggerDetector({ onClick: () => clicks++ });
    await Promise.all([det.start(), det.start()]);
    det.stop();
    assert.equal(live, 0, 'a microphone stream is still open');
    const x = addClick(noise(2, 0.003), 1);
    for (const n of nodes) if (n.onaudioprocess) feed({ handleBuffer: b => n.onaudioprocess({ inputBuffer: b }) }, x);
    assert.equal(clicks, 0);

    const pending = det.start(); // switched off while the permission prompt is still open
    det.stop();
    await pending;
    assert.equal(live, 0, 'stopping during start left the microphone on');
  } finally {
    Object.defineProperty(globalThis, 'navigator', nav);
    delete globalThis.window;
  }
});

test('sounds the PC is about to play are ignored', () => {
  const x = addClick(addClick(noise(6, 0.003), 2), 4);
  const got = listen(x, d => d.ignoreBetween?.(100000 + 1900, 100000 + 2400));
  assert.equal(got.length, 1);
  assert.ok(Math.abs(got[0] - 4) < 0.003);
});

test('a trained detector keeps the trained click and rejects different sounds', () => {
  const det = new TriggerDetector();
  det.running = true;
  det.startTraining(3);
  const x = noise(10, 0.003);
  [2, 5, 8].forEach((t, i) => addClick(x, t, 0.6, 50 + i));
  feed(det, x, SR, presses(det, [2, 5, 8]));
  assert.ok(det.profile && !det.training);

  const count = y => { let n = 0; det.onClick = () => n++; det.resetAudio(); feed(det, y); return n; };
  let same = 0, hiss = 0, knock = 0;
  for (let k = 0; k < 20; k++) {
    same += count(addClick(noise(2, 0.003, k + 1), 1, 0.5, 70 + k));
    const a = noise(2, 0.003, k + 1), b = noise(2, 0.003, k + 1), r = rng(200 + k);
    for (let i = 0; i < 960; i++) {
      a[SR + i] += 0.2 * r.gauss() * Math.exp(-i / 120);
      b[SR + i] += 0.6 * Math.exp(-i / 280) * Math.cos(2 * Math.PI * 300 * i / SR);
    }
    hiss += count(a); knock += count(b);
  }
  assert.ok(same >= 18, `kept ${same}/20 real clicks`);
  assert.ok(hiss <= 1 && knock <= 1, `let through ${hiss} hisses and ${knock} knocks of 20`);
});

// Nine pulls of the 3D-printed trigger, recorded by a phone (16-bit mono WAV, 44.1 kHz). Every pull has a strike,
// which is two hits 5 ms apart, and a reset, which is one hit and sometimes just as loud.
// The recording is private and not in the repository, so the tests that need it are skipped without it.
const wavUrl = new URL('./stand-in-pulls.wav', import.meta.url);
const wav = fs.existsSync(wavUrl) ? fs.readFileSync(wavUrl) : Buffer.alloc(0);
const needsRecording = { skip: wav.length ? false : 'test/stand-in-pulls.wav is not in the repository' };
const REC_SR = 44100, dataAt = wav.indexOf('data') + 8;
const REC = Float32Array.from({ length: Math.max(0, wav.length - dataAt) >> 1 }, (_, i) => wav.readInt16LE(dataAt + i * 2) / 32768);
const STRIKES = [1.36, 3.835, 6.07, 8.29, 10.697, 13.1, 15.59, 18.02, 20.79];
const RESETS = [2.31, 4.685, 6.825, 9.075, 11.64, 13.91, 16.42, 18.78, 21.66];

/** The recorded pulls in a new order, after a quiet lead-in. `skip` leaves out samples, to move the block edges. */
function pulls(order, { gain = 1, rms = 0, skip = 0, squeeze = 0 } = {}) {
  const parts = [REC.subarray(Math.round(0.2 * REC_SR) + skip, Math.round(1.0 * REC_SR))], strikes = [], resets = [];
  let len = parts[0].length;
  for (const p of order) {
    const from = STRIKES[p] - 0.35, to = RESETS[p] + 0.65 - squeeze;
    strikes.push(len / REC_SR + 0.35);
    resets.push(len / REC_SR + RESETS[p] - from);
    parts.push(REC.subarray(Math.round(from * REC_SR), Math.round(to * REC_SR)));
    len += parts.at(-1).length;
    const gap = REC.subarray(Math.round(0.2 * REC_SR), Math.round(0.9 * REC_SR)); // room noise between pulls
    if (!squeeze) { parts.push(gap); len += gap.length; }
  }
  const x = new Float32Array(len + REC_SR), r = rng(len);
  let at = 0;
  for (const p of parts) { x.set(p, at); at += p.length; }
  for (let i = 0; i < x.length; i++) x[i] = x[i] * gain + rms * r.gauss();
  return { x, strikes, resets };
}
const near = (list, t) => list.some(a => Math.abs(a - t) < 0.03);

test('real recording: after training on 4 pulls, strikes fire and resets do not', needsRecording, () => {
  for (const opt of [{}, { gain: 0.3, skip: 300 }, { gain: 0.1, skip: 700 }, { rms: 0.01, skip: 500 }, { gain: 0.3, rms: 0.005 }]) {
    let hits = 0, extra = 0, total = 0;
    for (let first = 0; first < 9; first++) {
      const order = Array.from({ length: 9 }, (_, i) => (first + i) % 9);
      const { x, strikes } = pulls(order, opt);
      const clicks = [];
      const det = new TriggerDetector({ onClick: e => clicks.push((e.t - 100000) / 1000) });
      det.running = true;
      det.startTraining(4);
      feed(det, x, REC_SR, presses(det, strikes.slice(0, 4)));
      assert.ok(det.profile && !det.training, `training did not finish: start ${first}, ${JSON.stringify(opt)}`);
      const later = strikes.slice(4);
      total += later.length;
      hits += later.filter(t => near(clicks, t)).length;
      extra += clicks.filter(t => !near(later, t)).length;
    }
    assert.equal(hits, total, `${JSON.stringify(opt)}: heard ${hits} of ${total} strikes, ${extra} extra`);
    assert.equal(extra, 0, `${JSON.stringify(opt)}: ${extra} extra shots`);
  }
});

test('real recording: a faint creak before each pull hides neither the strike nor the training', needsRecording, () => {
  for (const early of [0.045, 0.08, 0.15]) for (const loud of [0.03, 0.1]) for (const trained of [true, false]) {
    const { x, strikes, resets } = pulls([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const t of strikes) for (let i = 0; i < 260; i++) x[Math.round((t - early) * REC_SR) + i] += loud * Math.exp(-i / 80) * Math.cos(i / 2);
    const clicks = [], det = new TriggerDetector({ onClick: e => clicks.push((e.t - 100000) / 1000) }), what = `${early} s, ${loud}, trained ${trained}`;
    det.running = true;
    if (trained) det.startTraining(4);
    feed(det, x, REC_SR, trained ? presses(det, strikes.slice(0, 4)) : []);
    const later = strikes.slice(trained ? 4 : 0);
    assert.equal(later.filter(t => near(clicks, t)).length, later.length, `${what}: missed strikes`);
    if (trained) assert.equal(resets.filter(t => near(clicks, t)).length, 0, `${what}: fired on resets`);
  }
});

test('training only records what happens while the button is held', () => {
  const seen = [], det = new TriggerDetector({ onTrainProgress: e => seen.push(e.phase) });
  det.running = true;
  det.startTraining(3);
  const x = noise(20, 0.003), knock = t => { // a different sharp sound
    for (let i = 0; i < 960; i++) x[Math.round(t * SR) + i] += 0.6 * Math.exp(-i / 280) * Math.cos(2 * Math.PI * 300 * i / SR);
  };
  const strikes = [3, 8, 13];
  strikes.forEach((t, i) => {
    addClick(x, t, 0.6, 50 + i);
    knock(t - 1.6); knock(t - 0.85); // handling, then the tap on the button itself
    knock(t + 0.7); knock(t + 1.5);  // trigger reset, bolt
  });
  feed(det, x, SR, presses(det, strikes));
  assert.deepEqual(seen, ['ready', 'wait', 'listen', 'got', 'wait', 'listen', 'got', 'wait', 'listen', 'done']);
  const clicks = [], y = noise(8, 0.003);
  [2, 4, 6].forEach((t, i) => addClick(y, t, 0.6, 80 + i));
  det.onClick = e => clicks.push((e.t - 100000) / 1000);
  det.resetAudio();
  feed(det, y);
  assert.equal(clicks.length, 3);
});

test('a wrong sound in training can be undone, and an empty or short hold records nothing', () => {
  const seen = [], det = new TriggerDetector({ onTrainProgress: e => seen.push(`${e.phase} ${e.n}`), onClick: () => seen.push('shot') });
  det.running = true;
  det.startTraining(3);
  const x = addClick(noise(16, 0.003), 2);
  feed(det, x, SR, [...presses(det, [2]), [3, () => det.undoPull()], [4, () => det.beginPull()], [4.1, () => det.endPull()], [5, () => det.beginPull()], [6, () => det.endPull()], [15, () => det.cancelTraining()]]);
  assert.deepEqual(seen, ['ready 0', 'wait 0', 'listen 0', 'got 1', 'ready 0', 'wait 0', 'short 0', 'wait 0', 'listen 0', 'unheard 0']);
  assert.ok(!det.profile && !det.training);
});

test('a hold that is never let go ends by itself', () => {
  const seen = [], det = new TriggerDetector({ onTrainProgress: e => seen.push(e.phase) });
  det.running = true;
  det.startTraining(3);
  feed(det, noise(14, 0.003), SR, [[1, () => det.beginPull()]]);
  assert.deepEqual(seen, ['ready', 'wait', 'listen', 'unheard']);
});

test('a faint tick just before the strike does not hide it', () => {
  const x = noise(4, 0.001);
  addClick(x, 1.98, 0.04, 3);
  addClick(x, 2, 0.6);
  const got = listen(x);
  assert.equal(got.length, 1);
  assert.ok(Math.abs(got[0] - 2) < 0.003, `${got}`);
});
