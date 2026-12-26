// Three.js 3D range rendered at true angular scale (matching physical monitor size & viewing distance).
// Coordinate convention: right-handed, camera at origin looking along -Z, +X right, +Y up, units = FEET.
import * as THREE from '../../vendor/three.module.js';
import { YD_TO_FT } from '../core/ballistics.js';
import { BERMS } from './terrain.js';
import { PRONE_EYE_FT, USPSA_OUTLINE, USPSA_ZONES } from './targets.js';

// The sun only grazes plate faces, so they need some brightness of their own to show at long range.
const STEEL_GLOW = 0x909090;

function makePaperTexture(widthIn, heightIn) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#f2efe6';
  g.fillRect(0, 0, 512, 512);

  // 1-inch grid lines
  const pxPerInX = 512 / widthIn;
  const pxPerInY = 512 / heightIn;
  g.strokeStyle = 'rgba(70,115,155,0.28)';
  g.lineWidth = 1;
  for (let x = -Math.ceil(widthIn / 2); x <= Math.ceil(widthIn / 2); x++) {
    const px = 256 + x * pxPerInX;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, 512); g.stroke();
  }
  for (let y = -Math.ceil(heightIn / 2); y <= Math.ceil(heightIn / 2); y++) {
    const py = 256 + y * pxPerInY;
    g.beginPath(); g.moveTo(0, py); g.lineTo(512, py); g.stroke();
  }

  // Concentric scoring rings
  const maxR = Math.min(widthIn, heightIn) * 0.45 * pxPerInX;
  [1.0, 0.72, 0.56, 0.42, 0.30, 0.18, 0.08].forEach((f, i) => {
    g.beginPath();
    g.arc(256, 256, maxR * f, 0, Math.PI * 2);
    if (i >= 4) { g.fillStyle = i === 6 ? '#c9342b' : '#1b1d20'; g.fill(); }
    g.strokeStyle = i >= 4 ? '#f2efe6' : '#2a2e34';
    g.lineWidth = 2;
    g.stroke();
  });

  // Center aiming cross
  g.strokeStyle = '#ff6b4a';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(240, 256); g.lineTo(272, 256); g.moveTo(256, 240); g.lineTo(256, 272); g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Standard bullseye: black center, light outer rings. */
function makeRingsTexture(t) {
  const c = document.createElement('canvas');
  c.width = Math.round((512 * t.widthIn) / t.heightIn); c.height = 512;
  const g = c.getContext('2d'), px = 512 / t.heightIn;
  g.fillStyle = '#efe6cf';
  g.fillRect(0, 0, c.width, c.height);
  for (const r of [...t.rings].sort((a, b) => b.diaIn - a.diaIn)) {
    g.beginPath(); g.arc(c.width / 2, 256, (r.diaIn / 2) * px, 0, Math.PI * 2);
    g.fillStyle = r.score >= 9 ? '#17181a' : '#efe6cf'; g.fill();
    g.strokeStyle = r.score >= 9 ? '#d8d2c2' : '#4a463e'; g.lineWidth = 1.5; g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cardboard with faint scoring lines, as on the real thing. */
function makeCardboardTexture(wFt, hFt) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#c8a26c';
  g.fillRect(0, 0, 384, 640);
  g.strokeStyle = 'rgba(70,48,22,0.75)';
  g.lineWidth = 2.5;
  for (const [l, r, b, t] of [...USPSA_ZONES.C, ...USPSA_ZONES.A]) {
    g.strokeRect((l + 0.5) * 384, (0.5 - t) * 640, (r - l) * 384, (t - b) * 640);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Extruded shapes use their own x, y (feet from center) as texture coordinates.
  tex.repeat.set(1 / wFt, 1 / hFt);
  tex.offset.set(0.5, 0.5);
  return tex;
}

function uspsaShape(wFt, hFt) {
  const s = new THREE.Shape(), pts = USPSA_OUTLINE.map(([y, w]) => [w * wFt, y * hFt]);
  s.moveTo(...pts[0]);
  pts.slice(1).forEach(p => s.lineTo(...p));
  [...pts].reverse().forEach(([x, y]) => s.lineTo(-x, y));
  s.closePath();
  return s;
}

function makeSteelTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d4d8dc';
  g.fillRect(0, 0, 256, 256);
  // Subtle wear/speckle
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = Math.random() * 3 + 0.5;
    const v = 185 + Math.floor(Math.random() * 55);
    g.fillStyle = `rgba(${v},${v},${v + 2},0.35)`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Subtle center aim diamond
  g.strokeStyle = '#e06d2b';
  g.lineWidth = 6;
  g.strokeRect(114, 114, 28, 28);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeYardSignTexture(yd) {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#20262d';
  g.fillRect(0, 0, 160, 80);
  g.strokeStyle = '#e8c166';
  g.lineWidth = 6;
  g.strokeRect(4, 4, 152, 72);
  g.fillStyle = '#f8f4e8';
  g.font = 'bold 42px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`${yd}`, 80, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ipscShape(wFt, hFt) {
  const hw = wFt / 2, hh = hFt / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, hh - hFt * 0.34);
  s.lineTo(hw * 0.44, hh - hFt * 0.22);
  s.lineTo(hw * 0.44, hh);
  s.lineTo(-hw * 0.44, hh);
  s.lineTo(-hw * 0.44, hh - hFt * 0.22);
  s.lineTo(-hw, hh - hFt * 0.34);
  s.closePath();
  return s;
}

export class RangeScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9ab6cf');
    this.scene.fog = new THREE.FogExp2('#b9c6cf', 0.00018);

    // Camera sits at the shooter's eye, looking along -Z. setView() moves it for each stage.
    this.eyeFt = PRONE_EYE_FT;
    this.camera = new THREE.PerspectiveCamera(10, 16 / 9, 1, 9000);
    this.camera.position.set(0, this.eyeFt, 0);
    this.camera.lookAt(0, this.eyeFt, -1000);

    this.targetGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.targetGroup);
    this.scene.add(this.fxGroup);

    this.targetMeshes = new Map(); // id -> { target, group, pivot, plate, marks: [], baseX, phase }
    this.flags = [];
    this.traces = [];
    this.puffs = [];
    this.time = 0;
    this.windSpeedMph = 8;
    this.windFromDeg = 270;
    this.camYaw = 0;
    this.camPitch = 0;

    this.buildEnvironment();
  }

  buildEnvironment() {
    // Lights
    const hemi = new THREE.HemisphereLight('#d9ecff', '#7d6b52', 0.9);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff4dc', 1.7);
    sun.position.set(450, 900, 300);
    this.scene.add(sun);

    // Desert/plains ground
    const groundGeo = new THREE.PlaneGeometry(9000, 9000, 32, 32);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#b49f7f', roughness: 0.96, metalness: 0.0 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -4000);
    this.scene.add(ground);

    // Subtle distance lane stripes every 100 yd up to 1200 yd
    const bermMat = new THREE.MeshStandardMaterial({ color: '#9c8364', roughness: 0.98 });
    const backstopMat = new THREE.MeshBasicMaterial({ color: '#6b5a45', fog: false }); // dark, for contrast behind plates
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#cbb99a', transparent: true, opacity: 0.35 });
    for (let yd = 100; yd <= 1200; yd += 100) {
      const z = -yd * YD_TO_FT;
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(500, 2.2), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.05, z);
      this.scene.add(stripe);

      // Wind flags alternating sides every 200 yd
      if (yd % 200 === 0) {
        for (const side of [-1, 1]) {
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.14, 10, 6),
            new THREE.MeshStandardMaterial({ color: '#444b52', roughness: 0.7 }),
          );
          pole.position.set(side * (24 + yd * 0.025), 5, z);
          this.scene.add(pole);

          const flagGeo = new THREE.PlaneGeometry(5.5, 1.3, 6, 1);
          flagGeo.translate(2.75, 0, 0);
          const flagMat = new THREE.MeshStandardMaterial({ color: '#e65a28', side: THREE.DoubleSide, roughness: 0.8 });
          const flag = new THREE.Mesh(flagGeo, flagMat);
          flag.position.set(side * (24 + yd * 0.025), 9.2, z);
          this.scene.add(flag);
          this.flags.push({ mesh: flag, phase: yd * 0.01 + side });
        }
      }
    }

    for (const b of BERMS) {
      const h = b.topFt + 1; // sunk 1 ft into the ground
      const berm = new THREE.Mesh(new THREE.BoxGeometry(b.widthFt, h, b.depthFt), b.topFt > 10 ? backstopMat : bermMat);
      berm.position.set(0, b.topFt - h / 2, b.zFt);
      this.scene.add(berm);
    }

    // Pistol bay wall. It is 60 ft tall but mostly sunk, so its top always sits at the same place on screen.
    this.bay = new THREE.Mesh(new THREE.BoxGeometry(300, 60, 6), new THREE.MeshBasicMaterial({ color: '#5d4d3a', fog: false }));
    this.bay.visible = false;
    this.scene.add(this.bay);

    // Distant ridge hills on horizon, behind the backstop so they cannot cover far targets
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#859099', roughness: 1.0 });
    for (let i = -3; i <= 3; i++) {
      const h = 230 + Math.abs(Math.sin(i * 1.7)) * 300;
      const w = 1500 + Math.abs(Math.cos(i * 2.1)) * 800;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h, 8), ridgeMat);
      hill.position.set(i * 1080, h * 0.38, -6800 - Math.abs(i) * 180);
      this.scene.add(hill);
    }
  }

  /** Match the 3D vertical FOV to the user's real monitor height and viewing distance. */
  setOptics(widthPx, heightPx, monitorWidthMm, distanceMm) {
    const aspect = Math.max(0.4, widthPx / Math.max(1, heightPx));
    const monitorHeightMm = monitorWidthMm / aspect;
    const fovRad = 2 * Math.atan((monitorHeightMm / 2) / Math.max(200, distanceMm));
    const fovDeg = THREE.MathUtils.radToDeg(fovRad);
    this.camera.fov = Math.max(1.5, Math.min(75, fovDeg));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(widthPx, heightPx, false);
  }

  /** Eye height for this stage, and an optional dirt wall close behind the targets (pistol bay). */
  setView(eyeFt, bayYd = 0) {
    this.eyeFt = eyeFt;
    this.camera.position.y = eyeFt;
    this.setViewAngles(this.camYaw, this.camPitch);
    this.bay.visible = bayYd > 0;
    if (bayYd > 0) this.bay.position.set(0, eyeFt + bayYd * 3 * 0.045 - 30, -bayYd * 3 - 3);
  }

  /** Set subtle camera view pan/tilt (for browsing wide stages or following target). */
  setViewAngles(yawRad = 0, pitchRad = 0) {
    this.camYaw = yawRad;
    this.camPitch = pitchRad;
    const dist = 1000;
    const tx = Math.sin(yawRad) * Math.cos(pitchRad) * dist;
    const ty = this.eyeFt + Math.sin(pitchRad) * dist;
    const tz = -Math.cos(yawRad) * Math.cos(pitchRad) * dist;
    this.camera.lookAt(tx, ty, tz);
  }

  /** Convert screen CSS pixel (sx, sy) to angular offset (yawRad right, pitchRad up) from camera center. */
  screenToAngles(sx, sy, viewW, viewH) {
    const ndcX = (sx / viewW) * 2 - 1;
    const ndcY = 1 - (sy / viewH) * 2;
    const halfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const halfH = halfV * this.camera.aspect;
    const yaw = Math.atan(ndcX * halfH) + this.camYaw;
    const pitch = Math.atan(ndcY * halfV) + this.camPitch;
    return { yawRad: yaw, pitchRad: pitch };
  }

  /** Project a world point (xFt, yFt, zFt) to screen CSS pixels (sx, sy). */
  worldToScreen(xFt, yFt, zFt, viewW, viewH) {
    const v = new THREE.Vector3(xFt, yFt, zFt).project(this.camera);
    return {
      x: (v.x + 1) * 0.5 * viewW,
      y: (1 - v.y) * 0.5 * viewH,
      visible: v.z > -1 && v.z < 1,
    };
  }

  setWind(speedMph, fromDeg) {
    this.windSpeedMph = speedMph;
    this.windFromDeg = fromDeg;
  }

  loadTargets(targets) {
    // Clear existing targets
    while (this.targetGroup.children.length) {
      const ch = this.targetGroup.children.pop();
      ch.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    }
    this.targetMeshes.clear();

    const frameMat = new THREE.MeshStandardMaterial({ color: '#383e45', roughness: 0.75, metalness: 0.4 });
    const steelTex = makeSteelTexture();

    targets.forEach((t, idx) => {
      const z = -t.yd * YD_TO_FT;
      const wFt = t.widthIn / 12;
      const hFt = t.heightIn / 12;

      const group = new THREE.Group();
      group.position.set(t.xFt, 0, z);

      // Stand: frame with crossbar, single post behind the target, or none
      if (t.stand === 'post') {
        const postH = t.yFt - hFt * 0.45; // just reaches the target's lower edge
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, postH, 0.08), frameMat);
        post.position.set(0, postH * 0.5, -0.12);
        group.add(post);
      } else if (t.stand !== 'none') {
        const legH = t.yFt + hFt * 0.55;
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, legH, 0.16), frameMat);
          leg.position.set(side * (wFt * 0.5 + 0.35), legH * 0.5, 0);
          group.add(leg);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(wFt + 0.9, 0.16, 0.16), frameMat);
        bar.position.set(0, legH, 0);
        group.add(bar);
      }

      // Pivot at crossbar for realistic swing on hit
      const pivot = new THREE.Group();
      pivot.position.set(0, t.yFt, 0);

      let geo;
      if (t.shape === 'circle') {
        geo = new THREE.CylinderGeometry(wFt / 2, wFt / 2, t.kind === 'paper' ? 0.04 : 0.08, 40);
        geo.rotateX(Math.PI / 2);
      } else if (t.shape === 'uspsa') {
        geo = new THREE.ExtrudeGeometry(uspsaShape(wFt, hFt), { depth: 0.04, bevelEnabled: false });
        geo.translate(0, 0, -0.02);
      } else if (t.shape === 'ipsc') {
        geo = new THREE.ExtrudeGeometry(ipscShape(wFt, hFt), { depth: 0.06, bevelEnabled: false });
        geo.translate(0, 0, -0.03);
      } else {
        geo = new THREE.BoxGeometry(wFt, hFt, t.kind === 'paper' ? 0.04 : 0.08);
      }

      let mat;
      if (t.kind === 'paper') {
        const map = t.shape === 'uspsa' ? makeCardboardTexture(wFt, hFt)
          : t.rings ? makeRingsTexture(t)
            : t.shape === 'circle' ? null : makePaperTexture(t.widthIn, t.heightIn);
        mat = new THREE.MeshStandardMaterial({ map, color: '#ffffff', emissive: 0x808080, emissiveMap: map, roughness: 0.95 });
      } else {
        mat = new THREE.MeshStandardMaterial({ map: steelTex, color: '#ffffff', emissive: STEEL_GLOW, roughness: 0.8, metalness: 0.0 });
      }

      const plate = new THREE.Mesh(geo, mat);
      pivot.add(plate);
      group.add(pivot);

      // Yardage sign beside base
      if (t.sign !== false) {
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.max(1.1, t.yd * 0.0022), Math.max(0.55, t.yd * 0.0011)),
          new THREE.MeshBasicMaterial({ map: makeYardSignTexture(t.yd) }),
        );
        sign.position.set(wFt * 0.5 + 0.95, Math.max(0.7, t.yFt - hFt * 0.45), 0.12);
        group.add(sign);
      }

      this.targetGroup.add(group);
      this.targetMeshes.set(t.id, {
        target: t,
        group,
        pivot,
        plate,
        baseX: t.xFt,
        swingVel: 0,
        swingAng: 0,
        marks: [],
        phase: idx * 0.8,
        flash: 0,
        down: false,
      });
    });
  }

  /** Return current dynamic center position {xFt, yFt, zFt} of a target (accounts for movers). */
  getTargetPos(id) {
    const entry = this.targetMeshes.get(id);
    if (!entry) return null;
    return {
      xFt: entry.group.position.x,
      yFt: entry.target.yFt,
      zFt: entry.group.position.z,
    };
  }

  /** Record a hit mark on the plate/paper and kick the steel swing pendulum. */
  registerHit(id, dxIn, dyIn) {
    const entry = this.targetMeshes.get(id);
    if (!entry) return;
    const isPaper = entry.target.kind === 'paper';
    const markR = isPaper ? Math.max(0.015, 0.14 / 12) : Math.max(0.035, 0.45 / 12);
    const mark = new THREE.Mesh(
      new THREE.CircleGeometry(markR, 12),
      new THREE.MeshBasicMaterial({ color: isPaper ? '#141414' : '#3d4147' }),
    );
    mark.position.set(dxIn / 12, dyIn / 12, isPaper ? 0.028 : 0.048);
    entry.pivot.add(mark);
    entry.marks.push({ dxIn, dyIn, mesh: mark });
    if (!isPaper) {
      entry.swingVel += 1.9;
      entry.flash = 1.0;
    }
  }

  /** Knock a target over, or stand it back up. */
  setDown(id, down) {
    const entry = this.targetMeshes.get(id);
    if (!entry || entry.down === down) return;
    entry.down = down;
    entry.swingAng = entry.swingVel = 0;
    entry.fall = down ? 0 : 1;
  }

  clearMarks() {
    for (const entry of this.targetMeshes.values()) {
      for (const m of entry.marks) {
        entry.pivot.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mesh.material.dispose();
      }
      entry.marks = [];
    }
  }

  /** Animate a translucent bullet vapor trace along the RK4 samples. */
  addTrace(samples, maxDistFt) {
    if (!samples || samples.length < 2) return;
    const pts = [];
    for (const s of samples) {
      if (s.x > maxDistFt) break;
      // Solver: x downrange, y up relative to bore/eye, z right -> Three.js: (z, eye + y, -x)
      pts.push(new THREE.Vector3(s.z, this.eyeFt + s.y, -s.x));
    }
    if (pts.length < 2) return;
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: '#fff4d2', transparent: true, opacity: 0.78 });
    const line = new THREE.Line(geo, mat);
    this.fxGroup.add(line);
    this.traces.push({ line, age: 0, life: 1.0 });
  }

  /** Animated dust plume for misses or dirt impact. */
  addDustPuff(xFt, yFt, zFt, isHit = false) {
    const r = Math.abs(zFt) * (isHit ? 0.0007 : 0.0011); // constant size on screen, small enough not to hide targets
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 10, 8),
      new THREE.MeshBasicMaterial({ color: isHit ? '#ffd580' : '#d6c3a1', transparent: true, opacity: isHit ? 0.85 : 0.65 }),
    );
    mesh.position.set(xFt, Math.max(0.2, yFt), zFt);
    this.fxGroup.add(mesh);
    this.puffs.push({ mesh, age: 0, life: isHit ? 0.35 : 1.1, isHit });
  }

  /** Advance movers, target swings, wind flags, traces, and dust puffs. */
  update(dt) {
    this.time += dt;

    // Movers & steel pendulum physics
    for (const entry of this.targetMeshes.values()) {
      const m = entry.target.mover;
      if (m && m.spanFt > 0 && m.speedMph > 0) {
        const speedFps = m.speedMph * (5280 / 3600);
        const period = (2 * m.spanFt) / speedFps;
        const u = ((this.time / period) + entry.phase) % 1;
        const tri = u < 0.5 ? u * 2 : 2 - u * 2;
        entry.group.position.x = entry.baseX + (tri - 0.5) * m.spanFt;
      }
      if (entry.fall !== undefined) {
        const goal = entry.down ? 1 : 0;
        entry.fall += Math.sign(goal - entry.fall) * Math.min(Math.abs(goal - entry.fall), dt * 6);
        entry.pivot.rotation.x = (-entry.fall * Math.PI) / 2;
        entry.pivot.visible = entry.fall < 1;
        if (entry.fall === goal && !entry.down) delete entry.fall;
      } else if (Math.abs(entry.swingVel) > 1e-4 || Math.abs(entry.swingAng) > 1e-4) {
        entry.swingVel += -entry.swingAng * 26 * dt;
        entry.swingVel *= Math.exp(-3.5 * dt);
        entry.swingAng += entry.swingVel * dt;
        entry.pivot.rotation.x = -entry.swingAng;
      }
      if (entry.flash > 0) {
        entry.flash = Math.max(0, entry.flash - dt * 6);
        if (entry.plate.material.emissive) {
          entry.plate.material.emissive.setHex(entry.flash > 0.05 ? 0xffb040 : STEEL_GLOW);
        }
      }
    }

    // Wind flags orient downwind and ripple with wind speed
    const fromRad = (this.windFromDeg * Math.PI) / 180;
    const toX = -Math.sin(fromRad);
    const toZ = Math.cos(fromRad); // +cos means blowing toward shooter (+Z)
    const yaw = Math.atan2(-toZ, toX);
    const droop = Math.max(0, 1 - this.windSpeedMph / 12);
    for (const f of this.flags) {
      f.mesh.rotation.y = yaw + Math.sin(this.time * (2.5 + this.windSpeedMph * 0.45) + f.phase) * 0.14;
      f.mesh.rotation.z = -droop * 0.7;
    }

    // Fade traces
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const tr = this.traces[i];
      tr.age += dt;
      tr.line.material.opacity = Math.max(0, 0.78 * (1 - tr.age / tr.life));
      if (tr.age >= tr.life) {
        this.fxGroup.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.traces.splice(i, 1);
      }
    }

    // Expand & fade dust puffs / sparks
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      const u = p.age / p.life;
      const s = 1 + u * (p.isHit ? 2.2 : 3.4);
      p.mesh.scale.set(s, s, s);
      if (!p.isHit) p.mesh.position.y += dt * Math.abs(p.mesh.position.z) * 0.0015;
      p.mesh.material.opacity = Math.max(0, (p.isHit ? 0.85 : 0.6) * (1 - u));
      if (p.age >= p.life) {
        this.fxGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.puffs.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
