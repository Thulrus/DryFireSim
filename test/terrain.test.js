import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../js/range/targets.js';
import { isHidden } from '../js/range/terrain.js';

test('no berm hides any built-in target', () => {
  for (const st of STAGES) for (const t of st.targets) {
    const bottom = t.yFt - t.heightIn / 24;
    assert.equal(isHidden(t.xFt, bottom, -t.yd * 3, st.eyeFt), false, `${st.id}: ${t.label}`);
  }
});

test('no berm hides a default-size custom target out to 1500 yd', () => {
  for (let yd = 25; yd <= 1500; yd += 25) {
    assert.equal(isHidden(0, Math.max(1.5, yd * 0.005) - 0.5, -yd * 3), false, `${yd} yd`);
  }
});

test('the line-of-sight check does detect a blocked view', () => {
  assert.equal(isHidden(0, 5, -1700 * 3), true);
});
