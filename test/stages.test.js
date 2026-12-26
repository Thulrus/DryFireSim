import test from 'node:test';
import assert from 'node:assert/strict';
import { angularBox, hitTestTarget, scoreHit, STAGES } from '../js/range/targets.js';
import { Course } from '../js/range/course.js';
import { atmosphere, dopeAt, PRESET_LOADS, simulateShot, solveZeroAngle } from '../js/core/ballistics.js';

const stage = id => STAGES.find(s => s.id === id);
const run = (id, rand = () => 0) => { const c = new Course(stage(id), rand); c.start(0); c.tick(c.goAt); return c; };

test('every target fits between the markers and above the readout on a default screen', () => {
  // 597 mm wide 16:9 screen at 3 m: usable area in mrad from the center.
  for (const st of STAGES) for (const t of st.targets) {
    if (!st.randomYd) { // random layouts are checked in terrain.test.js
      const yd = t.yd;
      const b = angularBox({ ...t, yd, xFt: t.xFt * yd / t.yd }, st.eyeFt);
      // Rifle targets also stay below the row of status buttons along the top.
      assert.ok(b.left > -85 && b.right < 85 && b.top < (st.loadClass === 'pistol' ? 42 : 35) && b.bottom > -29, `${st.id}/${t.id} at ${yd}: ${JSON.stringify(b)}`);
    }
  }
});

test('targets in a stage do not cover each other', () => {
  for (const st of STAGES) st.targets.forEach((t, i) => st.targets.slice(i + 1).forEach(o => {
    const a = angularBox(t, st.eyeFt), b = angularBox(o, st.eyeFt);
    assert.ok(a.right < b.left || b.right < a.left || a.top < b.bottom || b.top < a.bottom, `${st.id}: ${t.id} and ${o.id}`);
  }));
});

test('ids are unique, courses refer to real targets, and every stage has a matching load', () => {
  const ids = STAGES.flatMap(s => s.targets.map(t => t.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(STAGES.map(s => s.id)).size, STAGES.length);
  for (const st of STAGES) {
    assert.ok(PRESET_LOADS.some(p => p.cls === st.loadClass), st.id);
    assert.ok(st.desc && st.group && st.name, st.id);
    if (Array.isArray(st.course?.order)) for (const id of st.course.order) assert.ok(st.targets.some(t => t.id === id), id);
  }
});

test('every target can be hit using its dope with the load its stage picks', () => {
  const atmo = atmosphere();
  for (const st of STAGES) {
    const load = PRESET_LOADS.find(p => p.cls === st.loadClass), zeroAngleRad = solveZeroAngle(load, atmo);
    for (const t of st.targets) {
      const d = dopeAt(load, atmo, t.yd, 8, 270, true);
      const sim = simulateShot(load, atmo, { maxYd: t.yd, aimElevRad: d.dropMrad / 1000, aimWindRad: d.windMrad / 1000, windSpeedMph: 8, windFromDeg: 270, zeroAngleRad });
      const at = sim.atRangeYd(t.yd);
      assert.ok(at && hitTestTarget(t, at.zFt * 12, at.yFt * 12), `${st.id}/${t.id}`);

      // The same dope must work when the target is above or below the shooter, as on the hilly stages.
      const up = t.yFt - st.eyeFt, tilt = Math.atan(up / (t.yd * 3));
      const real = simulateShot(load, atmo, { maxYd: t.yd, aimElevRad: tilt + d.dropMrad / 1000, aimWindRad: d.windMrad / 1000, windSpeedMph: 8, windFromDeg: 270, zeroAngleRad }).atRangeYd(t.yd);
      assert.ok(real && hitTestTarget(t, real.zFt * 12, (real.yFt - up) * 12), `${st.id}/${t.id} at its real height`);
    }
  }
});

test('cardboard zones and bullseye rings score correctly', () => {
  const card = stage('bill-drill').targets[0], b8 = stage('bullseye').targets[0];
  const zone = (x, y) => (hitTestTarget(card, x, y) ? scoreHit(card, x, y).zone : 'miss');
  assert.equal(zone(0, 0), 'A');
  assert.equal(zone(0, 12), 'A');
  assert.equal(zone(5, 0), 'C');
  assert.equal(zone(8, 0), 'D');
  assert.equal(zone(5, 12), 'miss'); // beside the head
  assert.equal(zone(9.5, 0), 'miss');
  assert.equal(scoreHit(b8, 1, 1).score, 10);
  assert.equal(scoreHit(b8, 2.5, 0).score, 9);
  assert.equal(scoreHit(b8, 9, 0).score, 5);
});

test('any-order course: each target counts once, repeats and misses do not', () => {
  const c = run('plate-rack'), t0 = c.goAt;
  assert.equal(c.shot(t0 + 500, { targetId: 'pr3', hit: true }).kind, 'hit');
  assert.equal(c.shot(t0 + 900, { targetId: 'pr3', hit: true }).kind, 'repeat');
  assert.equal(c.shot(t0 + 1300, {}).kind, 'miss');
  let last;
  ['pr1', 'pr2', 'pr4', 'pr5', 'pr6'].forEach((id, i) => { last = c.shot(t0 + 2000 + i * 500, { targetId: id, hit: true }); });
  assert.equal(last.ended, 'done');
  assert.deepEqual([c.summary().cleared, c.summary().sec, c.summary().hits, c.summary().shots], [true, 4, 6, 8]);
});

test('ordered course: wrong targets do not advance, and targets may repeat', () => {
  const c = run('troop-line'), t0 = c.goAt;
  assert.equal(c.shot(t0 + 1000, { targetId: 'l500', hit: true }).kind, 'wrong');
  let last;
  c.spec.order.forEach((id, i) => { assert.equal(c.targetId, id); last = c.shot(t0 + 2000 + i * 1000, { targetId: id, hit: true }); });
  assert.equal(last.ended, 'done');
  assert.ok(c.summary().cleared);
});

test('a miss ends Know Your Limits; shot limits end the others', () => {
  const k = run('kyl');
  k.shot(k.goAt + 1000, { targetId: 'k12', hit: true });
  assert.equal(k.shot(k.goAt + 2000, {}).ended, 'done');
  assert.deepEqual([k.summary().cleared, k.summary().hits], [false, 1]);

  const b = run('bill-drill');
  let last;
  for (let i = 0; i < 6; i++) last = b.shot(b.goAt + 500 * (i + 1), { targetId: 'bd', hit: i !== 2, points: 5 });
  assert.equal(last.ended, 'done');
  assert.deepEqual([b.summary().cleared, b.summary().hits, b.summary().points], [false, 5, 25]);

  const d = run('ten-dots');
  for (let i = 0; i < 10; i++) last = d.shot(d.goAt + 1000 * i, { targetId: `pd${i + 1}`, hit: i < 7 });
  assert.equal(last.ended, 'done');
  assert.deepEqual([d.summary().hits, d.summary().cleared], [7, false]);
});

test('timing: early shots do not count, late-arriving shots do, and rounds repeat', () => {
  const c = new Course(stage('first-shot'), () => 0.5);
  c.start(0, 1000);
  assert.equal(c.goAt, 1000 + 3500);
  assert.equal(c.shot(3000, { targetId: 'fs', hit: true }).kind, 'early');
  assert.equal(c.tick(4400), null);
  assert.equal(c.tick(4500), 'go');
  // Fired at 1.95 s but heard 150 ms later, just past the 2 s limit.
  assert.equal(c.tick(6600), null);
  assert.deepEqual(c.shot(6450, { targetId: 'fs', hit: true, points: 5 }, 6600), { kind: 'hit', ended: 'next' });
  for (let i = 0; i < 4; i++) {
    const t = c.goAt;
    assert.equal(c.tick(t), 'go');
    assert.equal(c.tick(t + 2301), i < 3 ? 'next' : 'done');
  }
  const s = c.summary();
  assert.deepEqual([s.good, s.rounds, s.cleared, s.points], [1, 5, false, 5]);
  assert.ok(Math.abs(s.sec - 1.95) < 1e-9);
});

test('personal bests', () => {
  const s = (sec, cleared, points = 0) => ({ sec, cleared, points });
  assert.ok(Course.beats('time', s(5, true), null));
  assert.ok(!Course.beats('time', s(5, false), null));
  assert.ok(Course.beats('time', s(4, true), s(5, true)));
  assert.ok(!Course.beats('points', s(1, true, 20), s(1, true, 25)));
});
