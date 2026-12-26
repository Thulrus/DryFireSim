import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../js/range/targets.js';
import { groundFt, isHidden, scatter, TERRAINS, visibleHeight } from '../js/range/terrain.js';

test('no berm or hill hides any built-in target', () => {
  for (const st of STAGES) for (const t of st.targets) {
    const bottom = t.yFt - t.heightIn / 24;
    assert.equal(isHidden(t.xFt, bottom, -t.yd * 3, st.eyeFt, st.terrain), false, `${st.id}: ${t.label}`);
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

test('hill targets stand on posts of a normal height', () => {
  for (const st of STAGES.filter(s => s.terrain)) for (const t of st.targets) {
    const bottom = t.yFt - t.heightIn / 24 - groundFt(st.terrain, t.xFt, -t.yd * 3);
    assert.ok(bottom > 0.5 && bottom < 6, `${st.id}: ${t.label} ${bottom}`);
  }
});

test('custom targets on hills are raised until they can be seen', () => {
  for (const [name, terrain] of Object.entries(TERRAINS)) for (let yd = 25; yd <= 1500; yd += 25) for (const x of [-0.05, 0, 0.05]) {
    const y = visibleHeight(terrain, x * yd * 3, yd, 12, Math.max(1.5, yd * 0.005));
    assert.equal(isHidden(x * yd * 3, y - 0.5, -yd * 3, undefined, terrain), false, `${name} ${yd} yd`);
  }
  assert.equal(isHidden(0, TERRAINS.hillside.profile.at(-1)[1] + 1, -1500 * 3, undefined, TERRAINS.hillside), true);
});

test('trees, rocks and wind flags do not cover hill targets', () => {
  for (const st of STAGES.filter(s => s.terrain)) {
    const things = scatter(st.terrain, st.targets, st.eyeFt).map(s => ({ x: s.xFt, d: -s.zFt, y: s.yFt, h: s.size, half: s.size * (s.kind === 'tree' ? 0.22 : 0.6) }));
    assert.ok(things.length > 100, st.id);
    for (let yd = 200; yd <= 1200; yd += 200) for (const side of [-1, 1]) {
      const x = side * (24 + yd * 0.025);
      things.push({ x, d: yd * 3, y: groundFt(st.terrain, x, -yd * 3), h: 10, half: 5.5 });
    }
    for (const t of st.targets) for (const s of things) {
      const d = t.yd * 3, f = d / s.d, hw = t.widthIn / 24, hh = t.heightIn / 24, up = y => st.eyeFt + (y - st.eyeFt) * f;
      const covers = s.d < d && (s.x + s.half) * f > t.xFt - hw && (s.x - s.half) * f < t.xFt + hw && up(s.y + s.h) > t.yFt - hh && up(s.y) < t.yFt + hh;
      assert.ok(!covers, `${st.id}/${t.id}: covered by something ${s.half} ft wide at ${s.d / 3} yd`);
    }
  }
});
