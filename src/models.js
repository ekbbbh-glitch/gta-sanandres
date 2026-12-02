// Düşük poligonlu araç ve insan modelleri (three.js)
import * as THREE from 'three';
import { VEHICLE_TYPES } from './physics.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const matCache = new Map();
export function stdMat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, ...opts }));
  }
  return matCache.get(key);
}
const glass = new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.15, metalness: 0.6 });
const tire = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff2c4 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14).rotateZ(Math.PI / 2);

export const CAR_COLORS = [0xc0392b, 0x2c6fbb, 0xe0e0e0, 0x1f1f24, 0xd4a017, 0x2e8b57, 0x8e44ad, 0xe67e22, 0x7f8c8d, 0x16a085];

// Araç ağı: group.userData içinde tekerlekler ve ışıklar tutulur
export function createCarMesh(type, color) {
  const d = VEHICLE_TYPES[type];
  const g = new THREE.Group();
  const bodyColor = type === 'police' ? 0x15171c : type === 'taxi' ? 0xf2c200 : color;
  const bodyMat = stdMat(bodyColor);

  const lowH = type === 'van' ? 1.35 : 0.7;
  const body = new THREE.Mesh(box(d.W, lowH, d.L), bodyMat);
  body.position.y = 0.38 + lowH / 2;
  g.add(body);

  // Kabin
  let cabin;
  if (type === 'van') {
    cabin = new THREE.Mesh(box(d.W - 0.1, 0.8, d.L * 0.3), glass);
    cabin.position.set(0, 0.38 + lowH + 0.2, d.L * 0.28);
    // arka kasa
    const cargo = new THREE.Mesh(box(d.W - 0.05, 0.7, d.L * 0.6), bodyMat);
    cargo.position.set(0, 0.38 + lowH + 0.35, -d.L * 0.18);
    g.add(cargo);
  } else {
    const ch = type === 'sport' ? 0.45 : 0.6;
    const cl = type === 'sport' ? d.L * 0.42 : d.L * 0.5;
    cabin = new THREE.Mesh(box(d.W - 0.2, ch, cl), glass);
    cabin.position.set(0, 0.38 + lowH + ch / 2, type === 'sport' ? -0.2 : -0.15);
  }
  g.add(cabin);

  // Tekerlekler: dönüş pivotu + dönme mesh'i
  const wheels = [];
  const wx = d.W / 2 - 0.1, wzF = d.L * 0.31, wzR = -d.L * 0.31;
  for (const [x, z, front] of [[-wx, wzF, true], [wx, wzF, true], [-wx, wzR, false], [wx, wzR, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.38, z);
    const w = new THREE.Mesh(wheelGeo, tire);
    pivot.add(w);
    g.add(pivot);
    wheels.push({ pivot, mesh: w, front });
  }

  // Farlar ve stop lambaları
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(box(0.38, 0.18, 0.06), headMat);
    hl.position.set(sx * (d.W / 2 - 0.4), 0.75, d.L / 2 + 0.01);
    g.add(hl);
    const tl = new THREE.Mesh(box(0.38, 0.16, 0.06), tailMat);
    tl.position.set(sx * (d.W / 2 - 0.4), 0.8, -d.L / 2 - 0.01);
    g.add(tl);
  }

  // Polis: beyaz şerit ve çakar
  let bar = null;
  if (type === 'police') {
    const stripe = new THREE.Mesh(box(d.W + 0.02, 0.28, d.L * 0.5), stdMat(0xf2f2f2));
    stripe.position.y = 0.38 + lowH / 2;
    g.add(stripe);
    const red = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
    const blue = new THREE.MeshBasicMaterial({ color: 0x1a4dff });
    const r = new THREE.Mesh(box(0.55, 0.14, 0.3), red);
    const b = new THREE.Mesh(box(0.55, 0.14, 0.3), blue);
    r.position.set(-0.3, 0.38 + lowH + 0.68, -0.15);
    b.position.set(0.3, 0.38 + lowH + 0.68, -0.15);
    g.add(r, b);
    bar = { red, blue };
  }

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { wheels, bar, bodyMat, cabin, baseColor: bodyColor, wreckApplied: false };
  return g;
}

// Aracı fizik gövdesiyle eşitle
export function syncCarMesh(mesh, body, time) {
  mesh.position.set(body.x, 0, body.z);
  mesh.rotation.y = body.heading;
  const u = mesh.userData;
  for (const w of u.wheels) {
    w.mesh.rotation.x = body.wheelSpin;
    if (w.front) w.pivot.rotation.y = -body.steerAngle;
  }
  // hafif yalpalama
  mesh.rotation.z = THREE.MathUtils.clamp(-body.steerAngle * body.speed * 0.012, -0.06, 0.06);
  if (u.bar) {
    const on = Math.floor(time * 6) % 2 === 0;
    u.bar.red.color.setHex(on ? 0xff1a1a : 0x330505);
    u.bar.blue.color.setHex(on ? 0x061233 : 0x1a4dff);
  }
  if (body.wrecked && !u.wreckApplied) {
    u.wreckApplied = true;
    mesh.traverse((o) => {
      if (o.isMesh && o.material && o.material.color && !o.material.isMeshBasicMaterial) {
        o.material = o.material.clone();
        o.material.color.multiplyScalar(0.25);
      }
    });
  }
}

// ---------- İnsan ----------
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const SHIRTS = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0x7f8c8d, 0x16a085, 0xecf0f1, 0x34495e];
const PANTS = [0x2c3e50, 0x1b1b1b, 0x4a4a4a, 0x5b4636, 0x30415d];

export function createHumanMesh(opts = {}) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const skin = stdMat(opts.skin ?? pick(SKINS), { metalness: 0, roughness: 0.8 });
  const shirt = stdMat(opts.shirt ?? pick(SHIRTS), { metalness: 0, roughness: 0.8 });
  const pants = stdMat(opts.pants ?? pick(PANTS), { metalness: 0, roughness: 0.9 });
  const g = new THREE.Group();
  const torso = new THREE.Mesh(box(0.5, 0.7, 0.28), shirt);
  torso.position.y = 1.15;
  const head = new THREE.Mesh(box(0.3, 0.3, 0.3), skin);
  head.position.y = 1.67;
  g.add(torso, head);
  const mkLimb = (w, h, d, mat, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = new THREE.Mesh(box(w, h, d), mat);
    m.position.y = -h / 2;
    pivot.add(m);
    g.add(pivot);
    return pivot;
  };
  const legL = mkLimb(0.2, 0.8, 0.22, pants, -0.13, 0.8);
  const legR = mkLimb(0.2, 0.8, 0.22, pants, 0.13, 0.8);
  const armL = mkLimb(0.14, 0.65, 0.14, shirt, -0.33, 1.47);
  const armR = mkLimb(0.14, 0.65, 0.14, shirt, 0.33, 1.47);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legL, legR, armL, armR };
  return g;
}

export function animateHuman(mesh, phase, amount) {
  const u = mesh.userData;
  const s = Math.sin(phase) * 0.9 * amount;
  u.legL.rotation.x = s;
  u.legR.rotation.x = -s;
  u.armL.rotation.x = -s * 0.8;
  u.armR.rotation.x = s * 0.8;
}
