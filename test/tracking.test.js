import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout, DICTIONARY } from '../js/core/markers.js';
import { MarkerTracker } from '../js/core/detector.js';
import { LensCalibrator } from '../js/core/lens.js';
import { aimAtBreak, makeZero, solveAim } from '../js/core/aim.js';
import { project } from '../js/core/homography.js';
import { camera, render, rng } from './synthcam.js';

const W = 1280, HT = 720, L = buildLayout(1920, 1080), MM = 597 / 1920, D = 3000, F = 2600;
const base = { x: 298, y: 168, z: -D };
const track = (H, o, t = new MarkerTracker()) => { if (!t.layout) t.setLayout(L); return t.process(render(H, L, W, HT, o), W, HT); };

test('dictionary has eight codes', () => assert.equal(DICTIONARY.length, 8));

test('finds all markers at any phone rotation', () => {
  for (const roll of [0, 0.4, Math.PI / 2, Math.PI]) {
    const c = camera({ ...base, z: -4200, roll, yaw: 0.02 }, F, W, HT, MM), r = track(c.H);
    assert.ok(r, `lost at roll ${roll}`);
    const a = project(r.H, 960, 540), b = project(c.H, 960, 540);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1, `roll ${roll}: ${a} vs ${b}`);
    if (Math.abs(Math.sin(roll)) < 0.5) assert.equal(r.n, 8);
  }
});

test('aim error and jitter, with scope offset, sway, turret dial and cant', t => {
  const R = rng(7), s = [25, -70, 0], dot = [960, 540], mount = 0.15; // phone rolled in its mount
  const cr = Math.cos(mount), sr = Math.sin(mount);
  const z0 = camera({ ...base, roll: mount }, F, W, HT, MM), sc = [cr * s[0] + sr * s[1], -sr * s[0] + cr * s[1], 0];
  const target = z0.toCam(dot), d = target.map((v, i) => v - sc[i]);
  const tr = new MarkerTracker(), zs = [];
  for (let i = 0; i < 4; i++) zs.push(track(z0.H, { seed: i + 1 }, tr).H);
  const zero = makeZero(zs, dot, { distanceMm: D, mmPerUnit: MM, scopeRightMm: 25, scopeUpMm: 70 });
  const errs = [];
  for (let i = 0; i < 14; i++) {
    const cant = 0.05 * R.n(), c = camera({ x: base.x + 15 * R.n(), y: base.y + 15 * R.n(), z: -D + 40 * R.n(), yaw: 0.012 * R.n(), pitch: 0.008 * R.n(), roll: mount + cant }, F, W, HT, MM);
    const r = track(c.H, { seed: 50 + i }, tr);
    assert.ok(r, `lost frame ${i}`);
    const a = solveAim(r.H, zero), truth = c.hit(sc, d);
    errs.push(Math.hypot(a.x - truth[0], a.y - truth[1]) * MM / D * 1000);
    assert.ok(Math.abs(a.cant - cant) < 0.003, `cant ${a.cant} vs ${cant}`);
  }
  const rms = Math.sqrt(errs.reduce((p, e) => p + e * e, 0) / errs.length);
  t.diagnostic(`aim error rms ${rms.toFixed(4)} mrad (${(rms * 3.438).toFixed(3)} MOA), max ${Math.max(...errs).toFixed(4)} mrad`);
  assert.ok(rms < 0.05);
});

test('survives heavy noise, blur and a covered marker', t => {
  const c = camera({ ...base, yaw: 0.05, pitch: -0.02 }, F, W, HT, MM);
  const r = track(c.H, { noise: 10, blur: 1.8, cover: (x, y) => x < 100 && y < 120 });
  assert.ok(r && r.n >= 5, `n=${r?.n}`);
  const a = project(r.H, 960, 540), b = project(c.H, 960, 540), e = Math.hypot(a[0] - b[0], a[1] - b[1]) / F * 1000;
  t.diagnostic(`n=${r.n}, error ${e.toFixed(4)} mrad`);
  assert.ok(e < 0.1);
});

test('no false lock without a screen', () => {
  const R = rng(3), g = new Uint8Array(W * HT).map(() => 100 + 40 * R.u());
  const t = new MarkerTracker(); t.setLayout(L);
  assert.equal(t.process(g, W, HT), null);
});

test('lens calibration recovers distortion', t => {
  const k1 = -0.06, cal = new LensCalibrator(W, HT), R = rng(11);
  for (let i = 0; i < 12; i++) {
    const c = camera({ ...base, yaw: 0.12 * (R.u() - 0.5), pitch: 0.06 * (R.u() - 0.5) }, F, W, HT, MM), r = track(c.H, { k1, seed: i, blur: 0.8 });
    if (r) cal.add(r.src, r.dst);
  }
  const s = cal.solve();
  t.diagnostic(`k1 ${s?.k1} from ${cal.frames.length} views`);
  assert.ok(Math.abs(s.k1 - k1) < 0.01);
});

test('aim at the break ignores motion after the shot', () => {
  const h = [];
  for (let t = 0; t <= 400; t += 33) h.push({ t, x: t > 305 ? 900 : 100 + t * 0.1, y: 50, cant: 0 });
  const a = aimAtBreak(h, 330, { leadMs: 30 });
  assert.ok(Math.abs(a.x - 130) < 0.01 && Math.abs(a.vx - 100) < 0.1);
});
