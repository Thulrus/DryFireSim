// Draws a stage's setting from landscapes.js: ground, sky, far ridges, plants, props, wind flags, and drifting snow or dust.
import * as THREE from '../../vendor/three.module.js';
import { YD_TO_FT } from '../core/ballistics.js';
import { HILL_FLAGS } from './landscapes.js';
import { groundFt, scatter } from './terrain.js';

const UP = new THREE.Vector3(0, 1, 0);

/** Repeatable random numbers, so a setting looks the same each time. */
function random(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** Empty a group and free what its meshes used. */
export function disposeChildren(group) {
  for (const ch of [...group.children]) {
    group.remove(ch);
    ch.traverse(obj => {
      if (obj.isInstancedMesh) obj.dispose();
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
  }
}

function canvasTexture(w, h, draw, repeat = null) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  tex.anisotropy = 8;
  return tex;
}

/** Light gray speckle that multiplies the ground color, so ground close by is not one flat color. */
const speckle = () => canvasTexture(256, 256, (g, w) => {
  const rand = random(11);
  g.fillStyle = '#ececec'; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 5200; i++) {
    const v = 175 + Math.floor(rand() * 80), r = 0.5 + rand() ** 3 * 3;
    g.fillStyle = `rgba(${v},${v},${v},0.6)`;
    g.beginPath(); g.arc(rand() * w, rand() * w, r, 0, 7); g.fill();
  }
});

/** Boards or blocks: `rows` courses, each a slightly different shade, with dark gaps. */
const courses = (rows, color, { upright = false, joints = 0 } = {}) => canvasTexture(256, 256, (g, w) => {
  const rand = random(rows * 31 + 5), h = w / rows;
  if (upright) { g.translate(w, 0); g.rotate(Math.PI / 2); }
  for (let r = 0; r < rows; r++) {
    g.fillStyle = color; g.fillRect(0, r * h, w, h);
    g.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,255,255'},${rand() * 0.14})`; g.fillRect(0, r * h, w, h);
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(0,0,0,${rand() * 0.12})`; g.fillRect(0, r * h + rand() * h, w, 1); }
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, r * h, w, Math.max(1, h * 0.06));
    for (let j = 0; j < joints; j++) g.fillRect(((j + (r % 2) / 2) * w) / joints, r * h, 2, h);
  }
});

const cloudTexture = seed => canvasTexture(256, 96, (g, w, h) => {
  const rand = random(seed);
  for (let i = 0; i < 26; i++) {
    const u = rand() * 2 - 1, r = (0.5 + rand() * 0.5) * 26 * (1 - Math.abs(u) * 0.65), x = w / 2 + u * w * 0.36, y = h * 0.72 - r * 0.6 - rand() * 14 * (1 - Math.abs(u));
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }
});

const softDot = () => canvasTexture(64, 64, g => {
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
});

const TREES = { // parts of each kind of tree, for a height of 1: [geometry, color, height of its center, width, height]
  pine: () => [[new THREE.CylinderGeometry(0.03, 0.04, 1, 5), '#4f3b29', 0.1, 1, 0.3], [new THREE.ConeGeometry(0.22, 1, 7), '#33502f', 0.45, 1, 0.6], [new THREE.ConeGeometry(0.15, 1, 7), '#3d5c37', 0.76, 1, 0.48]],
  snowpine: () => [[new THREE.CylinderGeometry(0.03, 0.04, 1, 5), '#4a3c30', 0.1, 1, 0.3], [new THREE.ConeGeometry(0.22, 1, 7), '#3b5247', 0.42, 1, 0.56], [new THREE.ConeGeometry(0.17, 1, 7), '#c9d5dc', 0.62, 1, 0.42], [new THREE.ConeGeometry(0.12, 1, 7), '#e8eef2', 0.82, 1, 0.36]],
  round: () => [[new THREE.CylinderGeometry(0.03, 0.045, 1, 5), '#57432f', 0.18, 1, 0.4], [new THREE.IcosahedronGeometry(0.33, 1), '#4c6b30', 0.6, 1, 0.95], [new THREE.IcosahedronGeometry(0.23, 1), '#5d7d3a', 0.78, 1, 0.9]],
  juniper: () => [[new THREE.IcosahedronGeometry(0.42, 1), '#4d5a3a', 0.4, 1, 0.9], [new THREE.IcosahedronGeometry(0.26, 1), '#5c6844', 0.74, 1, 0.9]],
  cactus: () => [[new THREE.CylinderGeometry(0.05, 0.055, 1, 7), '#56703f', 0.5, 1, 1], [new THREE.BoxGeometry(0.44, 0.07, 0.07), '#56703f', 0.42, 1, 1], [new THREE.BoxGeometry(0.07, 0.3, 0.07).translate(0.2, 0.13, 0), '#5d7845', 0.42, 1, 1], [new THREE.BoxGeometry(0.07, 0.22, 0.07).translate(-0.2, 0.1, 0), '#5d7845', 0.42, 1, 1]],
};

export class Scenery {
  constructor(scene) {
    this.scene = scene;
    this.ground = new THREE.Group(); // ground, sky, props and flags: rebuilt when the stage changes
    this.plants = new THREE.Group(); // rebuilt whenever the targets change
    scene.add(this.ground, this.plants);
    this.hemi = new THREE.HemisphereLight('#d9ecff', '#7d6b52', 0.9);
    this.sun = new THREE.DirectionalLight('#fff4dc', 1.7);
    scene.add(this.hemi, this.sun);
    scene.fog = new THREE.FogExp2('#b9c6cf', 0.00018);
    this.wind = { uTime: { value: 0 }, uPush: { value: 0 } }; // shared with the grass shader
    this.flags = [];
    this.clouds = [];
    this.air = null;
    this.terrain = null;
  }

  setTerrain(terrain) {
    if (terrain === this.terrain) return;
    this.terrain = terrain;
    disposeChildren(this.ground);
    this.flags = [];
    this.clouds = [];
    this.air = null;
    this.scene.background?.dispose?.();
    if (terrain.indoorYd) this.buildIndoor(terrain);
    else {
      this.buildSky(terrain.look);
      this.buildGround(terrain);
      for (const [yd, x] of terrain.flags || HILL_FLAGS) this.addFlag(x, -yd * YD_TO_FT);
      if (terrain.look.air) this.addAir(terrain.look.air);
    }
    for (const p of terrain.props || []) this.addProp(p);
  }

  setLight(sun, ambient, skyColor, groundColor) {
    this.sun.color.set(sun.color);
    this.sun.intensity = sun.power;
    this.sun.position.set(...sun.from);
    this.hemi.color.set(skyColor);
    this.hemi.groundColor.set(groundColor);
    this.hemi.intensity = ambient;
  }

  buildSky(look) {
    const [top, horizon] = look.sky;
    // The camera always looks level, so a gradient fixed to the screen keeps its horizon in the right place.
    this.scene.background = canvasTexture(4, 512, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h * 0.52);
      grad.addColorStop(0, top); grad.addColorStop(1, horizon);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
    this.scene.fog.color.set(horizon);
    this.scene.fog.density = 0.00018 * (look.haze || 1);
    this.setLight(look.sun, look.ambient || 0.9, '#d9ecff', '#7d6b52');

    const rand = random(23), { count = 0, color, opacity } = look.clouds || {};
    const textures = count ? [1, 2, 3].map(i => cloudTexture(i * 97)) : [];
    for (let i = 0; i < count; i++) {
      // Sizes and heights as angles, for a sheet 30,000 ft away. Low clouds look flatter and smaller.
      const up = 0.03 + rand() ** 1.6 * 0.34, wide = (0.05 + rand() * 0.09) * (0.7 + up * 5), d = 30000;
      const cloud = new THREE.Mesh(new THREE.PlaneGeometry(wide * d, wide * d * 0.3),
        new THREE.MeshBasicMaterial({ map: textures[i % 3], color, transparent: true, opacity: opacity * (0.6 + rand() * 0.4), fog: false, depthWrite: false, toneMapped: false }));
      cloud.position.set((rand() * 2 - 1) * 0.75 * d, up * d, -d - i);
      cloud.renderOrder = -10;
      this.ground.add(cloud);
      this.clouds.push(cloud);
    }
    (look.ridges || []).forEach((r, i) => this.addRidge(r, 22000 - i * 5000, horizon, i));
  }

  /** A line of far mountains, hills or mesas, faceted and fading toward the horizon color at its foot. */
  addRidge({ kind, mrad: [low, high], color, snow }, d, horizon, seed) {
    const cols = 300, rows = 8, rand = random(41 + seed * 7), phase = rand() * 50;
    const top = u => {
      const x = u * 55 + phase;
      if (kind === 'mesa') {
        const f = 0.5 + 0.5 * Math.sin(x * 0.9) * Math.sin(x * 0.37 + 2);
        return Math.max(0, Math.min(1, (f - 0.42) * 9)) * (0.8 + 0.2 * Math.sign(Math.sin(x * 0.23)));
      }
      const soft = 0.5 + 0.25 * Math.sin(x * 0.7) + 0.25 * Math.sin(x * 1.63 + 1);
      return kind === 'hills' ? soft : soft * 0.55 + 0.3 * (1 - Math.abs(Math.sin(x * 2.1))) + 0.15 * (1 - Math.abs(Math.sin(x * 5.3 + 1)));
    };
    const base = new THREE.Color(color), fade = new THREE.Color(horizon), white = new THREE.Color('#f4f7fa'), c = new THREE.Color();
    const grid = [];
    for (let row = 0; row <= rows; row++) for (let i = 0; i <= cols; i++) {
      const v = (i / cols) * 2 - 1, u = 0.3 * v + 0.7 * v ** 3, f = row / rows, inner = row > 0 && row < rows; // finest near the middle
      const y = ((low + (high - low) * top(u)) / 1000) * f * (inner ? 0.95 + rand() * 0.08 : 1);
      grid.push([u + (inner ? ((rand() - 0.5) * 0.9) / cols : 0), y, f]);
    }
    // Each facet gets one shade: brighter when it leans toward the light, snowy near the top, and faded near its foot.
    const pos = [], colors = [], facet = (...corners) => {
      const [a, b, d3] = corners, up = (a[1] + b[1] + d3[1]) / 3, f = (a[2] + b[2] + d3[2]) / 3;
      c.copy(base).multiplyScalar(0.86 + rand() * 0.24);
      if (kind === 'mesa') c.multiplyScalar(0.92 + 0.12 * Math.sin(up * 900));
      if (snow && up * 1000 > low + (high - low) * (0.3 + rand() * 0.3)) c.lerp(white, 0.8);
      c.lerp(fade, 0.7 - f * 0.45);
      for (const [x, y] of corners) { pos.push(x * d * 1.3, y * d, -d); colors.push(c.r, c.g, c.b); }
    };
    for (let row = 1; row <= rows; row++) for (let i = 1; i <= cols; i++) {
      const b = row * (cols + 1) + i, a = b - cols - 1;
      facet(grid[a - 1], grid[a], grid[b]);
      facet(grid[a - 1], grid[b], grid[b - 1]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.ground.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, toneMapped: false })));
  }

  buildGround(terrain) {
    const { look } = terrain;
    // Rows close together near the shooter, 12 ft apart out to 1600 yd, then sparse. Columns are closest near the middle.
    const rows = [], cols = 140;
    for (let d = -60; d < 9000; d += d < 0 ? 12 : d < 4800 ? Math.max(1, Math.min(12, d * 0.012)) : 300) rows.push(d);
    const pos = [], color = [], uv = [], index = [];
    const [low, high, cliff, lane] = [look.low, look.high, look.cliff || look.high, look.lane?.color || look.low].map(v => new THREE.Color(v)), c = new THREE.Color();
    const heights = terrain.profile.map(p => p[1]), bottom = Math.min(...heights), span = Math.max(1, Math.max(...heights) - bottom);
    rows.forEach((d, r) => {
      const step = Math.max(1, Math.min(12, d * 0.012));
      for (let i = 0; i <= cols; i++) {
        const u = (i / cols) * 2 - 1, x = (0.25 * u + 0.75 * u ** 3) * (150 + Math.max(0, d) * 1.2), y = groundFt(terrain, x, -d);
        const patch = 0.5 + 0.5 * Math.sin(x / 23 + d / 61) * Math.sin(d / 97 - x / 47);
        c.copy(low).lerp(high, Math.min(1, ((y - bottom) / span) * 0.65 + patch * 0.35));
        if (look.cliff) {
          const slope = Math.abs(groundFt(terrain, x, -d - step) - groundFt(terrain, x, -d + step)) / (2 * step);
          c.lerp(cliff, Math.max(0, Math.min(1, (slope - 0.3) * 3)));
        }
        if (look.lane) {
          const inside = Math.max(0, Math.min(1, (look.lane.halfFt - Math.abs(x)) / 4));
          c.lerp(lane, inside);
          if (inside > 0) c.multiplyScalar(Math.floor(d / 60) % 2 ? 1.05 : 0.95);
        }
        if (look.strata) c.multiplyScalar(0.93 + 0.1 * Math.sin(y * 0.9 + Math.sin(x / 60)) * Math.sin(y * 0.37));
        c.multiplyScalar(0.95 + 0.1 * Math.abs(Math.sin(i * 12.9 + r * 78.2)));
        pos.push(x, y, -d);
        color.push(c.r, c.g, c.b);
        uv.push(x / 9, (d + y) / 9);
        if (r && i) { const b = r * (cols + 1) + i, a = b - cols - 1; index.push(a - 1, a, b, a - 1, b, b - 1); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const map = speckle();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    this.ground.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color(1.3, 1.3, 1.3), vertexColors: true, map, roughness: 1 })));

    if (terrain.waterFt === undefined) return;
    // Only as long as the low stretch it fills: one huge sheet reaching under the camera was drawn over nearer ground.
    const wet = terrain.profile.map((p, i) => (p[1] < terrain.waterFt ? i : -1)).filter(i => i >= 0);
    const near = terrain.profile[wet[0] - 1][0] * YD_TO_FT, far = terrain.profile[wet.at(-1) + 1][0] * YD_TO_FT;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, far - near, 24, 1), new THREE.MeshBasicMaterial({ color: '#4f7f99' }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, terrain.waterFt, -(near + far) / 2);
    this.ground.add(water);
  }

  /** A plain indoor lane: pale walls, ceiling lights, dividers to each side and a dark rubber backstop. */
  buildIndoor({ indoorYd }) {
    this.scene.background = new THREE.Color('#2a2e33');
    this.scene.fog.density = 0;
    this.setLight({ color: '#ffffff', power: 0.9, from: [0, 300, 400] }, 1.6, '#f4f6f8', '#8a8d90');
    const d = indoorYd * YD_TO_FT, w = Math.max(6, d * 0.15), h = 9, side = w / 2;
    const add = (geo, opts, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, ...opts }));
      m.position.set(x, y, z);
      this.ground.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(w, 0.2, d + 10), { color: '#6b6f73' }, 0, -0.1, -d / 2);
    add(new THREE.BoxGeometry(w, 0.2, d + 10), { color: '#b9bec2' }, 0, h, -d / 2);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.2, h, d + 10), { map: courses(14, '#a9afb3', { joints: 4 }) }, s * side, h / 2, -d / 2);
      add(new THREE.BoxGeometry(0.08, 0.5, d), { color: '#d9a441' }, s * (side - 0.15), 3.2, -d / 2);
    }
    add(new THREE.PlaneGeometry(w, h), { map: courses(18, '#4b5055', { upright: true }) }, 0, h / 2, -d);
    const lamp = { color: '#ffffff', emissive: '#f7fbff', emissiveIntensity: 1 };
    for (let z = 6; z < d; z += 9) for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.5, 0.08, 5), lamp, s * w * 0.24, h - 0.15, -z);
    add(new THREE.BoxGeometry(w * 0.9, 0.12, 0.12), lamp, 0, h - 0.6, -d + 1.2);
  }

  addFlag(x, z) {
    const y = groundFt(this.terrain, x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 10, 6), new THREE.MeshStandardMaterial({ color: '#444b52', roughness: 0.7 }));
    pole.position.set(x, y + 5, z);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.3, 6, 1).translate(2.75, 0, 0), new THREE.MeshStandardMaterial({ color: '#e65a28', side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(x, y + 9.2, z);
    this.ground.add(pole, flag);
    this.flags.push({ mesh: flag, phase: -z / 300 + Math.sign(x) });
  }

  /** Snow falling or dust blowing through the view. update() moves it with the wind. */
  addAir(kind) {
    const rand = random(77), snow = kind === 'snow', n = snow ? 900 : 70, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = snow ? 40 + rand() ** 0.6 * 700 : 350 + rand() * 1500, x = (rand() * 2 - 1) * (snow ? d * 0.3 + 10 : d * 0.25);
      pos.set([x, snow ? rand() * 100 - 35 : groundFt(this.terrain, x, -d) + 1 + rand() * 4, -d], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: softDot(), color: snow ? '#ffffff' : '#e8cf9f', size: snow ? 0.9 : 16, transparent: true, opacity: snow ? 0.75 : 0.07, depthWrite: false });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.ground.add(points);
    this.air = { points, snow };
  }

  addProp(p) {
    const z = -p.yd * YD_TO_FT, base = p.kind === 'fence' ? 0 : groundFt(this.terrain, p.xFt, z), group = new THREE.Group();
    const part = (geo, material, x, y, dz = 0) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95, ...(typeof material === 'string' ? { color: material } : material) }));
      m.position.set(x, y, dz);
      group.add(m);
      return m;
    };
    const box = (w, h, d, material, x, y, dz = 0) => part(new THREE.BoxGeometry(w, h, d), material, x, y, dz);
    group.position.set(p.xFt, base, z);

    if (p.kind === 'fence') {
      group.position.set(0, 0, 0);
      const len = Math.hypot((p.toYd - p.yd) * YD_TO_FT, p.toXFt - p.xFt), n = Math.ceil(len / 10);
      const at = i => { const f = i / n, x = p.xFt + (p.toXFt - p.xFt) * f, zz = -(p.yd + (p.toYd - p.yd) * f) * YD_TO_FT; return new THREE.Vector3(x, groundFt(this.terrain, x, zz), zz); };
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 4.6, 0.35), new THREE.MeshStandardMaterial({ color: '#6d5a45', roughness: 1 }), n + 1);
      const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.3, 0.12), new THREE.MeshStandardMaterial({ color: '#8a755c', roughness: 1 }), n * 2);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i <= n; i++) {
        const a = at(i);
        posts.setMatrixAt(i, m.compose(new THREE.Vector3(a.x, a.y + 1.8, a.z), q.identity(), one));
        if (i === n) break;
        const run = at(i + 1).sub(a), long = run.length();
        q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), run.clone().normalize());
        [2, 3.6].forEach((h, k) => rails.setMatrixAt(i * 2 + k, m.compose(a.clone().addScaledVector(run, 0.5).add(new THREE.Vector3(0, h, 0)), q, new THREE.Vector3(long, 1, 1))));
      }
      group.add(posts, rails);
    } else if (p.kind === 'barn') {
      const red = { map: courses(26, '#8e3a2c', { upright: true }) };
      box(36, 18, 50, red, 0, 9, -25);
      const gable = new THREE.Shape([[-18, 0], [18, 0], [11, 9], [0, 14], [-11, 9]].map(v => new THREE.Vector2(...v)));
      part(new THREE.ExtrudeGeometry(gable, { depth: 50, bevelEnabled: false }), '#84372b', 0, 18, -50);
      for (const s of [-1, 1]) {
        const lower = box(13, 0.7, 53, '#5b5f63', s * 15.2, 22.4, -25); lower.rotation.z = -s * 0.9;
        const upper = box(13.4, 0.7, 53, '#666b70', s * 5.7, 30, -25); upper.rotation.z = -s * 0.43;
      }
      box(12, 13, 0.4, '#e8e2d4', 0, 6.5, 0.2); box(11, 12, 0.5, '#6f2c22', 0, 6, 0.3);
      const brace = box(15.4, 0.7, 0.6, '#e8e2d4', 0, 6, 0.4); brace.rotation.z = 0.82;
      const brace2 = box(15.4, 0.7, 0.6, '#e8e2d4', 0, 6, 0.4); brace2.rotation.z = -0.82;
      box(4.6, 4.6, 0.4, '#e8e2d4', 0, 23.5, 0.2); box(3.6, 3.6, 0.5, '#33211b', 0, 23.5, 0.3);
    } else if (p.kind === 'silo') {
      part(new THREE.CylinderGeometry(6.5, 6.5, 36, 18), { map: courses(16, '#a8adb0') }, 0, 18);
      part(new THREE.SphereGeometry(6.6, 18, 8, 0, 7, 0, Math.PI / 2), '#7f878c', 0, 36);
    } else if (p.kind === 'bale') {
      const bale = part(new THREE.CylinderGeometry(2.4, 2.4, 5, 18), '#c0a050', 0, 2.3); bale.rotation.z = Math.PI / 2; bale.rotation.y = 0.5;
    } else if (p.kind === 'digger') {
      const yellow = '#d9a11e', dark = '#33363a';
      box(13, 2.6, 3, dark, 0, 1.3, 4); box(13, 2.6, 3, dark, 0, 1.3, -4); box(11, 4.5, 8, yellow, -1, 5.2); box(4.5, 4.5, 4, '#4c6675', 2.6, 8.6, 2);
      const boom = box(13, 1.6, 1.4, yellow, 8, 11, 0); boom.rotation.z = 0.6;
      const stick = box(10, 1.2, 1.1, yellow, 13.4, 10.4, 0); stick.rotation.z = -1.1;
      box(3, 3, 3.6, dark, 13, 4.6, 0);
    } else if (p.kind === 'barrels') {
      for (let i = 0; i < p.count; i++) for (let k = 0; k < (p.high || 1); k++) {
        const x = (i - (p.count - 1) / 2) * 2.05;
        part(new THREE.CylinderGeometry(0.95, 0.95, 2.9, 20), p.color || '#2f5f8f', x, 1.5 + k * 3);
        for (const h of [0.5, 1.5, 2.5]) part(new THREE.CylinderGeometry(1, 1, 0.12, 20), '#2b2b2b', x, h + k * 3);
      }
    } else if (p.kind === 'tyres') {
      for (let h = 0.4; h < p.ft; h += 0.8) { const t = part(new THREE.TorusGeometry(0.92, 0.37, 10, 22), '#26282a', Math.sin(h * 9) * 0.08, h); t.rotation.x = Math.PI / 2; }
    } else if (p.kind === 'logwall' || p.kind === 'blocks') {
      const logs = p.kind === 'logwall', map = logs ? courses(6, '#6b5138') : courses(5, '#8f8f8a', { joints: 2 });
      map.wrapS = THREE.RepeatWrapping; map.repeat.set(p.wideFt / 7, 1);
      box(p.wideFt, p.ft, 0.8, { map }, 0, p.ft / 2);
      if (logs) for (let x = -p.wideFt / 2; x <= p.wideFt / 2; x += 3.75) box(0.5, p.ft + 0.25, 0.4, '#4d3927', x + 1.9, p.ft / 2, 0.5);
    } else if (p.kind === 'panel') {
      box(p.wideFt, p.ft, 0.15, { map: courses(7, '#5a4a38', { upright: true }) }, 0, p.ft / 2);
      for (const h of [0.12, 0.62, 0.97]) box(p.wideFt + 0.1, 0.28, 0.12, '#3f3226', 0, p.ft * h, 0.12);
    } else if (p.kind === 'rack') {
      box(p.wideFt, 0.22, 0.25, '#30343a', 0, p.topFt - 0.11);
      for (const x of [-0.46, 0, 0.46]) box(0.16, p.topFt, 0.16, '#30343a', x * p.wideFt, p.topFt / 2, -0.1);
    } else if (p.kind === 'board') {
      box(p.wideFt, p.ft, 0.08, p.color, 0, p.yFt, -0.12);
      if (p.posts) for (const s of [-1, 1]) box(0.2, p.yFt + p.ft / 2, 0.2, '#6d5a45', s * (p.wideFt / 2 - 0.2), (p.yFt + p.ft / 2) / 2, -0.3);
    } else if (p.kind === 'trough') {
      box(5.6, 1.5, 2, { map: courses(3, '#6a5138') }, 0, 0.9); box(5.2, 0.1, 1.7, '#4f7f99', 0, 1.6);
    } else if (p.kind === 'store') {
      const { wideFt: w, ft: h } = p, dark = '#2a211b', trim = '#3f3024';
      box(w, h, 1, { map: courses(18, p.color) }, 0, h / 2, -1);
      box(w + 0.5, 0.5, 1.6, trim, 0, h - 0.1, -1);
      box(w, 0.3, 5, trim, 0, 7.3, 1.6); // porch roof, posts and deck
      for (const s of [-1, 0.33, -0.33, 1]) box(0.35, 7.3, 0.35, trim, s * (w / 2 - 0.3), 3.65, 3.8);
      box(w, 0.5, 5, '#80684c', 0, 0.25, 1.6);
      box(3, 6, 0.2, dark, 0, 3.4, -0.4);
      for (const s of [-1, 1]) { box(2.3, 3, 0.2, '#c9a55a', s * w * 0.32, 4, -0.42); box(0.15, 3, 0.25, trim, s * w * 0.32, 4, -0.4); }
      const map = canvasTexture(512, 80, (g, cw, ch) => {
        g.fillStyle = '#e2cfa4'; g.fillRect(0, 0, cw, ch);
        g.strokeStyle = '#4a3322'; g.lineWidth = 6; g.strokeRect(5, 5, cw - 10, ch - 10);
        g.fillStyle = '#4a2f1d'; g.font = 'bold 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.sign, cw / 2, ch / 2 + 3, cw - 40);
      });
      box(w * 0.78, w * 0.78 * 80 / 512, 0.15, { map }, 0, 7.6 + (h - 7.6) * 0.48, -0.4);
    }
    this.ground.add(group);
    if (!['fence', 'store', 'board', 'panel', 'rack', 'logwall', 'blocks'].includes(p.kind)) this.addShadows([{ x: p.xFt, z, size: p.kind === 'barn' ? 44 : p.kind === 'barrels' ? p.count * 2.3 : 9 }], this.ground);
  }

  /** Soft dark patches on the ground, stretched away from the sun. */
  addShadows(items, group) {
    const { look } = this.terrain, strength = look?.shadow ?? 0.42;
    if (!items.length || !look) return;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: softDot(), color: '#10140c', transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), items.length);
    const [sx, sy, sz] = look.sun.from, flat = Math.hypot(sx, sz), stretch = Math.min(1.1, flat / sy * 0.6);
    const m = new THREE.Matrix4(), tilt = new THREE.Quaternion(), spin = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(sx, sz)), normal = new THREE.Vector3();
    items.forEach((it, i) => {
      const long = it.size * (0.8 + stretch), x = it.x - (sx / flat) * it.size * stretch * 0.4, z = it.z - (sz / flat) * it.size * stretch * 0.4;
      const g = (dx, dz) => groundFt(this.terrain, x + dx, z + dz), e = Math.max(1, it.size / 3);
      normal.set((g(-e, 0) - g(e, 0)) / (2 * e), 1, (g(0, -e) - g(0, e)) / (2 * e)).normalize();
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, g(0, 0) + 0.12 + -z * 0.00015, z), tilt.setFromUnitVectors(UP, normal).multiply(spin), new THREE.Vector3(it.size * 0.8, 1, long)));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  /** Plants, rocks and shadows, kept clear of the targets on screen. */
  placeAround(targets, eyeFt) {
    disposeChildren(this.plants);
    if (this.terrain.indoorYd) return;
    const { look } = this.terrain, items = scatter(this.terrain, targets, eyeFt);
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), tint = new THREE.Color();
    const addAll = (kind, geo, material, lift, w, h, vary = 0) => {
      const list = items.filter(i => i.kind === kind);
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      list.forEach((it, n) => {
        mesh.setMatrixAt(n, m.compose(new THREE.Vector3(it.xFt, it.yFt + lift * it.size, it.zFt), turn.setFromAxisAngle(UP, it.turn), new THREE.Vector3(w * it.size, h * it.size, w * it.size)));
        if (vary) mesh.setColorAt(n, tint.setScalar(1 - vary / 2 + vary * ((it.turn * 7.3) % 1)));
      });
      mesh.computeBoundingSphere();
      this.plants.add(mesh);
    };
    const solid = color => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
    for (const [geo, color, lift, w, h] of TREES[look.tree || 'pine']()) addAll('tree', geo, solid(color), lift, w, h, 0.28);
    addAll('rock', new THREE.DodecahedronGeometry(0.6), solid(look.rock || look.cliff || look.high), 0, 1, 0.8, 0.2);
    if (look.bushes) addAll('bush', new THREE.IcosahedronGeometry(0.62, 1), solid(new THREE.Color(look.low).lerp(new THREE.Color('#3f5230'), 0.62)), 0.25, 1, 0.75, 0.3);
    if (look.grass) addAll('grass', this.tuft(), this.grassMaterial(), 0, 1, 1, 0.3);
    this.addShadows([
      ...items.filter(i => i.kind === 'tree').map(i => ({ x: i.xFt, z: i.zFt, size: i.size * 0.6 })),
      ...items.filter(i => i.kind === 'rock' || i.kind === 'bush').map(i => ({ x: i.xFt, z: i.zFt, size: i.size * 1.7 })),
      ...targets.map(t => ({ x: t.xFt, z: -t.yd * YD_TO_FT, size: t.widthIn / 12 + 2 })),
    ], this.plants);
  }

  /** Seven blades of grass, for a height of 1. */
  tuft() {
    const pos = [], rand = random(5);
    for (let i = 0; i < 7; i++) {
      const x = (rand() - 0.5) * 0.9, z = (rand() - 0.5) * 0.5, lean = (rand() - 0.5) * 0.5, h = 0.6 + rand() * 0.4;
      // Drawn from both sides, so no blade turns its unlit back to the shooter.
      pos.push(x - 0.06, 0, z, x + 0.06, 0, z, x + lean, h, z, x + 0.06, 0, z, x - 0.06, 0, z, x + lean, h, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // lit like the ground
    return geo;
  }

  grassMaterial() {
    const { look } = this.terrain;
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.high).multiplyScalar(1.12), roughness: 1 });
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.wind);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uPush;')
        // Bend sideways in world space, more toward the tip, with gusts that travel across the field.
        .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
          float gust = 0.65 + 0.35 * sin(uTime * 2.3 + instanceMatrix[3].x * 0.06 + instanceMatrix[3].z * 0.03);
          mvPosition.x += position.y * uPush * gust;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
    };
    return mat;
  }

  /** Move everything the wind moves. fromDeg is a clock direction: 90 blows right to left. */
  update(dt, time, mph, fromDeg) {
    const fromRad = (fromDeg * Math.PI) / 180, toX = -Math.sin(fromRad), toZ = Math.cos(fromRad); // +Z is toward the shooter
    const yaw = Math.atan2(-toZ, toX), droop = Math.max(0, 1 - mph / 12);
    for (const f of this.flags) {
      f.mesh.rotation.y = yaw + Math.sin(time * (2.5 + mph * 0.45) + f.phase) * 0.14;
      f.mesh.rotation.z = -droop * 0.7;
    }
    this.wind.uTime.value = time;
    this.wind.uPush.value = toX * Math.min(1, mph / 14);
    for (const c of this.clouds) {
      c.position.x += toX * (30 + mph * 6) * dt;
      if (Math.abs(c.position.x) > 24000) c.position.x *= -0.98;
    }
    if (!this.air) return;
    const { points, snow } = this.air, p = points.geometry.attributes.position, push = toX * mph * 1.467 * (snow ? 0.35 : 1);
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), wide = -z * (snow ? 0.3 : 0.25) + 10;
      let x = p.getX(i) + push * dt + (snow ? Math.sin(time * 1.3 + i) * 0.6 * dt : 0);
      if (Math.abs(x) > wide) x = -Math.sign(x) * wide;
      if (snow) {
        const y = p.getY(i) - (3 + (i % 5) * 0.5) * dt;
        p.setY(i, y < -35 ? 65 : y);
      } else if (i % 8 === 0) p.setY(i, groundFt(this.terrain, x, z) + 1 + (i % 4)); // follow the ground
      p.setX(i, x);
    }
    p.needsUpdate = true;
  }
}
