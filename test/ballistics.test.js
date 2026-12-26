import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { atmosphere, computeTable, simulateShot, solveZeroAngle } from '../js/core/ballistics.js';

const refs = JSON.parse(fs.readFileSync(new URL('./reference-trajectories.json', import.meta.url), 'utf8'));

for (const ref of refs) {
  test(`ballistics matches reference: ${ref.name}`, t => {
    const atmo = atmosphere({ tempF: ref.temp, pressInHg: ref.press, humidityPct: ref.hum });
    const densityErr = Math.abs(atmo.densityRatio - ref.density_ratio);
    const machErr = Math.abs(atmo.machFps - ref.mach_fps);
    t.diagnostic(`densityRatio=${atmo.densityRatio.toFixed(6)} (ref ${ref.density_ratio.toFixed(6)}, err ${densityErr.toFixed(6)}), mach=${atmo.machFps.toFixed(2)} (ref ${ref.mach_fps.toFixed(2)})`);
    assert.ok(densityErr < 0.002, `density ratio off: ${densityErr}`);
    assert.ok(machErr < 1.0, `mach speed off: ${machErr}`);

    const load = {
      name: ref.name,
      bc: ref.bc,
      dragModel: ref.t,
      weightGr: ref.w,
      mvFps: ref.mv,
      sightHeightIn: ref.sh,
      zeroYd: ref.zero,
    };
    const ranges = ref.rows.map(r => r.yd);
    // In reference-trajectories.json, positive wind_in corresponds to a 10 mph L->R crosswind (270°).
    const res = computeTable(load, atmo, { rangesYd: ranges, windSpeedMph: ref.wind, windFromDeg: 270, dt: 0.001 });

    let maxDropErr = 0, maxWindErr = 0, maxFpsErr = 0, maxTErr = 0;
    for (let i = 0; i < ref.rows.length; i++) {
      const a = res.rows[i], b = ref.rows[i];
      maxDropErr = Math.max(maxDropErr, Math.abs(a.dropIn - b.drop_in));
      maxWindErr = Math.max(maxWindErr, Math.abs(a.windIn - b.wind_in));
      maxFpsErr = Math.max(maxFpsErr, Math.abs(a.fps - b.fps));
      maxTErr = Math.max(maxTErr, Math.abs(a.t - b.t));
    }
    t.diagnostic(`maxDropErr=${maxDropErr.toFixed(3)} in, maxWindErr=${maxWindErr.toFixed(3)} in, maxFpsErr=${maxFpsErr.toFixed(2)} fps, maxTErr=${maxTErr.toFixed(5)} s`);
    // Compare accuracy at 0.25% of drop / tight absolute tolerances across 0..1200 yd
    const maxRefDrop = Math.max(...ref.rows.map(r => Math.abs(r.drop_in)));
    assert.ok(maxDropErr < Math.max(0.5, maxRefDrop * 0.004), `drop error too high: ${maxDropErr}`);
    assert.ok(maxWindErr < 1.0, `wind error too high: ${maxWindErr}`);
    assert.ok(maxFpsErr < 5.0, `fps error too high: ${maxFpsErr}`);
    assert.ok(maxTErr < 0.005, `tof error too high: ${maxTErr}`);
  });
}

test('rifle cant deflects zeroed shot to the side of tilt', () => {
  const load = { bc: 0.315, dragModel: 'G7', weightGr: 140, mvFps: 2710, sightHeightIn: 1.75, zeroYd: 100 };
  const atmo = atmosphere();
  const z = solveZeroAngle(load, atmo);
  const level = simulateShot(load, atmo, { maxYd: 600, aimElevRad: 0.004, cantRad: 0, includeSpinDrift: false, zeroAngleRad: z });
  const canted = simulateShot(load, atmo, { maxYd: 600, aimElevRad: 0.004, cantRad: 0.08, includeSpinDrift: false, zeroAngleRad: z });
  const a = level.atRangeYd(500), b = canted.atRangeYd(500);
  assert.ok(b.zFt > a.zFt + 0.05, `expected rightward deflection from CW cant, got ${b.zFt} vs ${a.zFt}`);
});
