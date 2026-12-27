import test from 'node:test';
import assert from 'node:assert/strict';
import { ExposureControl, markerWhite } from '../js/phone/exposure.js';
import { buildLayout } from '../js/core/markers.js';
import { MarkerTracker } from '../js/core/detector.js';
import { camera, render } from './synthcam.js';

/** A camera whose settings take 100 ms to show. `gain` is how bright the monitor looks; `sees` is the usable range. */
function rig({ caps, gain = 1 / 12000, obeys = true, start = null } = {}) {
  caps ??= { exposureMode: ['continuous', 'manual'], exposureTime: { min: 1, max: 5000 }, iso: { min: 50, max: 3200 }, exposureCompensation: { min: -2, max: 2 } };
  const set = { exposureMode: 'continuous', exposureTime: 100, iso: 100, exposureCompensation: 0 };
  const r = { now: 0, gain, auto: 3, set, calls: 0, sees: true, white: null, good: [], shown: [] };
  const track = {
    getCapabilities: () => caps,
    getSettings: () => ({ ...set }),
    applyConstraints: async ({ advanced }) => {
      r.calls++;
      // Like Chrome: a set with anything out of range is skipped, and no error is raised.
      for (const s of advanced) {
        const ok = Object.entries(s).every(([k, v]) => k === 'pointsOfInterest' || (Array.isArray(caps[k]) ? caps[k].includes(v) : caps[k] && v >= caps[k].min && v <= caps[k].max));
        if (ok && obeys) Object.assign(set, s);
      }
    },
  };
  r.ctl = new ExposureControl(track, { start, onGood: l => r.good.push(l) });
  r.run = async (sec, each) => {
    for (const end = r.now + sec * 1000; r.now < end; r.now += 33) {
      const light = set.exposureMode === 'continuous' ? r.auto * 2 ** set.exposureCompensation : set.exposureTime * set.iso * r.gain;
      r.shown.push(light);
      const seen = r.shown.at(-4) ?? light;
      const v = Math.round(255 * Math.min(1, seen) ** (1 / 2.2));
      r.white = r.sees && seen < 6 && seen > 0.02 ? v : null; // far too bright or dark: markers not found
      each?.(r);
      r.ctl.update(r.white, r.now);
      await null; await null; await null;
    }
  };
  return r;
}
const wellExposed = r => r.white > 125 && r.white < 225;

test('finds a good exposure from any starting brightness, then leaves it alone', async () => {
  for (const gain of [1 / 400000, 1 / 60000, 1 / 12000, 1 / 2500, 1 / 1200]) {
    const r = rig({ gain });
    await r.ctl.begin();
    await r.run(12);
    assert.ok(wellExposed(r), `gain ${gain}: white ${r.white}`);
    const calls = r.calls;
    await r.run(30, k => { k.gain = gain * (1 + 0.2 * Math.sin(k.now / 700)); }); // small changes in the scene
    // One correction is fair if it had settled near the edge of the tolerance. More would be hunting.
    assert.ok(r.calls <= calls + 1, `gain ${gain}: exposure kept moving, ${r.calls - calls} changes`);
    assert.ok(r.set.exposureTime <= 100, 'shutter too slow for a moving rifle');
  }
});

test('recovers when the light really changes', async () => {
  const r = rig();
  await r.ctl.begin();
  await r.run(6);
  for (const gain of [1 / 3000, 1 / 40000, 1 / 1000]) {
    r.gain = gain;
    await r.run(10);
    assert.ok(wellExposed(r), `gain ${gain}: white ${r.white}`);
  }
});

test('a locked exposure never moves by itself, but the slider still works', async () => {
  const r = rig();
  await r.ctl.begin();
  await r.run(6);
  r.ctl.setLocked(true);
  const { exposureTime, iso } = r.set, calls = r.calls;
  r.gain *= 4;
  await r.run(10);
  r.sees = false;
  await r.run(10);
  assert.equal(r.calls, calls);
  await r.ctl.setBias(-1);
  assert.ok(Math.abs(r.set.exposureTime * r.set.iso / (exposureTime * iso) - 0.5) < 0.02);
});

test('pointing away does not lose the good exposure', async () => {
  const r = rig();
  await r.ctl.begin();
  await r.run(6);
  const before = r.set.exposureTime * r.set.iso;
  r.sees = false;
  await r.run(2);
  assert.equal(r.set.exposureTime * r.set.iso, before, 'changed too soon');
  await r.run(9);
  assert.equal(r.set.exposureTime * r.set.iso, before, 'did not come back');
});

test('without manual control it nudges the camera, and a camera that ignores requests is noticed', async () => {
  const some = { exposureMode: ['continuous'], exposureCompensation: { min: -4, max: 4 } };
  const r = rig({ caps: some });
  assert.equal(r.ctl.kind, 'assist');
  await r.ctl.begin();
  await r.run(12);
  assert.ok(wellExposed(r), `white ${r.white}`);
  r.ctl.setLocked(true);
  assert.equal(r.ctl.locked, false);

  const deaf = rig({ obeys: false });
  await deaf.ctl.begin();
  await deaf.run(12);
  assert.equal(deaf.ctl.kind, 'assist');

  const none = rig({ caps: {} });
  await none.ctl.begin();
  await none.run(3);
  assert.equal(none.calls, 0);
});

test('measures marker white in a real picture, whatever surrounds the screen', () => {
  const w = 640, h = 360, layout = buildLayout(1600, 900, 0.09, 1);
  const pic = render(camera({ x: 300, y: 170, z: -1000 }, 640, w, h, 0.373).H, layout, w, h);
  const tracker = new MarkerTracker();
  tracker.setLayout(layout);
  const found = tracker.process(pic, w, h);
  assert.ok(found?.n >= 6);
  const white = markerWhite(pic, w, h, found.corners);
  const real = 255 * 0.8 ** (1 / 2.2); // how the test camera draws white
  assert.ok(Math.abs(white - real) < 12, `${white} vs ${real}`);
  assert.equal(markerWhite(pic, w, h, []), null);
});
