import test from 'node:test';
import assert from 'node:assert/strict';
import { angularBox, layOut, STAGES } from '../js/range/targets.js';
import { groundFt, isHidden, propBoxes, scatter, TERRAINS, TREE_HALF, visibleHeight } from '../js/range/terrain.js';

/** The stage as built, plus several random layouts for unknown-distance stages. */
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const layouts = st => (st.randomYd ? Array.from({ length: 40 }, () => layOut(st, rand)) : [st.targets]);

test('every stage has a setting, and no ground hides a target', () => {
  for (const st of STAGES) {
    assert.ok(st.terrain, st.id);
    for (const targets of layouts(st)) for (const t of targets) {
      for (const x of t.mover ? [-t.mover.spanFt / 2, 0, t.mover.spanFt / 2] : [0]) {
        assert.equal(isHidden(t.xFt + x, t.yFt - t.heightIn / 24, -t.yd * 3, st.eyeFt, st.terrain), false, `${st.id}: ${t.label} at ${t.yd}`);
      }
    }
  }
});

test('rifle targets stand on posts of a sensible height', () => {
  for (const st of STAGES.filter(s => s.loadClass !== 'pistol')) for (const targets of layouts(st)) for (const t of targets) {
    const bottom = t.yFt - t.heightIn / 24 - groundFt(st.terrain, t.xFt, -t.yd * 3);
    assert.ok(bottom > 0.5 && bottom < (st.randomYd ? 14 : 6), `${st.id}: ${t.label} at ${t.yd}, ${bottom}`);
  }
});

test('custom targets are raised until they can be seen', () => {
  for (const st of STAGES) for (let yd = st.maxYd ? 5 : 25; yd <= (st.maxYd || 1500); yd += st.maxYd ? 1 : 25) for (const x of [-0.05, 0, 0.05]) {
    const above = st.loadClass === 'pistol' ? st.eyeFt : Math.max(1.5, yd * 0.005);
    const y = visibleHeight(st.terrain, x * yd * 3, yd, 12, above, st.eyeFt);
    assert.equal(isHidden(x * yd * 3, y - 0.5, -yd * 3, st.eyeFt, st.terrain), false, `${st.id} ${yd} yd`);
  }
});

test('the line-of-sight check does detect a blocked view', () => {
  assert.equal(isHidden(0, 151, -1500 * 3, 1.5, TERRAINS.hillside), true);
});

test('plants, rocks, wind flags and props do not cover targets', () => {
  for (const st of STAGES) for (const targets of layouts(st)) {
    const halfOf = { tree: TREE_HALF[st.terrain.look?.tree || 'pine'], rock: 0.6, bush: 0.7, grass: 0.7 };
    const things = scatter(st.terrain, targets, st.eyeFt).map(s => ({ x: s.xFt, d: -s.zFt, y: s.yFt, h: s.size, half: s.size * halfOf[s.kind], kind: s.kind }));
    things.push(...propBoxes(st.terrain));
    for (const t of targets) for (const s of things) {
      const d = t.yd * 3, f = d / s.d, hw = t.widthIn / 24 + (t.mover ? t.mover.spanFt / 2 : 0), hh = t.heightIn / 24, up = y => st.eyeFt + (y - st.eyeFt) * f;
      const covers = s.d < d && (s.x + s.half) * f > t.xFt - hw && (s.x - s.half) * f < t.xFt + hw && up(s.y + s.h) > t.yFt - hh && up(s.y) < t.yFt + hh;
      assert.ok(!covers, `${st.id}/${t.id} at ${t.yd}: covered by ${s.kind || 'a flag or prop'} at x ${s.x}, ${s.d / 3} yd`);
    }
  }
});

test('random distances stay on screen and do not cover each other', () => {
  for (const st of STAGES.filter(s => s.randomYd)) for (const targets of layouts(st)) {
    const boxes = targets.map(t => angularBox(t, st.eyeFt));
    boxes.forEach((a, i) => {
      assert.ok(a.bottom > -29 && a.top < 35, `${st.id}/${targets[i].id} at ${targets[i].yd}`);
      for (const b of boxes.slice(i + 1)) assert.ok(a.right < b.left || b.right < a.left, `${st.id} ${targets[i].id}`);
    });
  }
});
