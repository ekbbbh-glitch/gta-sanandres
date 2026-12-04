// Helikopter: arcade uçuş fiziği + low-poly model (özgün tasarım)
import * as THREE from 'three';
import { C, clamp } from './config.js';

const HELI = { maxSpeed: 42, climb: 10, yawRate: 1.5, accel: 14 };

// (x,z) altındaki yüzey yüksekliği: bina çatısı, kaldırım ya da yol. Binanın çatısı için y gerekir.
export function surfaceAt(city, map, x, z, y) {
  const i = Math.floor((x + 320) / C), j = Math.floor((z + 320) / C);
  const list = map.grid.get(i * 100 + j);
  if (list) {
    for (const s of list) {
      if (s.h === undefined) continue;
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && y >= s.h - 0.3) return s.h + 0.25;
    }
  }
  const dx = Math.abs(x - Math.round(x / C) * C), dz = Math.abs(z - Math.round(z / C) * C);
  return dx < 9 || dz < 9 ? 0 : 0.25;
}

export class HeliBody {
  constructor(x, y, z, heading = 0) {
    this.kind = 'heli';
    this.x = x; this.y = y; this.z = z;
    this.heading = heading;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.fwd = 0;               // ileri hız (işaretli)
    this.pitch = 0; this.roll = 0;
    this.rotor = 0;             // dönüş açısı
    this.spool = 0;             // rotor devri 0..1
    this.on = false;
    this.health = 100; this.wrecked = false;
    this.onGround = true;
    this.impact = 0;
    this.input = { fwd: 0, yaw: 0, lift: 0 };
  }

  get speed() { return this.fwd; }
  get altitude() { return this.groundY === undefined ? this.y : this.y - this.groundY; }

  // lift: +1 yüksel, -1 alçal. surface(x,z,y) → zemin yüksekliği. map.push(x,z,r,out,y) → bina çarpışması
  step(dt, inp, map, surface) {
    this.impact = 0;
    if (this.wrecked) { inp = { fwd: 0, yaw: 0, lift: -1 }; this.on = false; }
    // Rotor devri
    this.spool += ((this.on ? 1 : 0) - this.spool) * Math.min(1, dt * (this.on ? 0.7 : 0.4));
    this.rotor += dt * (4 + this.spool * 40);
    const power = clamp((this.spool - 0.55) / 0.45, 0, 1);

    const ground = surface(this.x, this.z, this.y);
    this.groundY = ground;
    const grounded = this.y <= ground + 0.06;

    // Dikey hareket
    let vyT = 0;
    if (power > 0.2) vyT = inp.lift * HELI.climb * power;
    // Yere yaklaşırken alçalma yavaşlar (yumuşak iniş)
    if (vyT < 0) vyT = Math.max(vyT, -(1.3 + Math.max(0, this.y - ground) * 0.7));
    if (power < 0.95 && !grounded) vyT -= (1 - power) * 12;   // devir düşükse düşer
    this.vy += (vyT - this.vy) * Math.min(1, dt * 3);

    // Yatay hareket: yerde yavaş, havada hızlı
    const fMax = grounded ? 4 : HELI.maxSpeed;
    const target = inp.fwd * fMax * (grounded ? 1 : power);
    this.fwd += (target - this.fwd) * Math.min(1, dt * (HELI.accel / 8));
    const yaw = inp.yaw * HELI.yawRate * (grounded && power < 0.5 ? 0.2 : 1) * (0.5 + power * 0.5);
    this.heading -= yaw * dt;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    this.vx += (fx * this.fwd - this.vx) * Math.min(1, dt * 2.2);
    this.vz += (fz * this.fwd - this.vz) * Math.min(1, dt * 2.2);

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.y += this.vy * dt;

    // Bina yanlarına çarpma (çatının üstünden geçebilir)
    if (map) {
      const o = { dx: 0, dz: 0, hit: false };
      map.push(this.x, this.z, 3.3, o, this.y);
      if (o.hit) {
        this.x += o.dx; this.z += o.dz;
        const len = Math.hypot(o.dx, o.dz) || 1;
        const nx = o.dx / len, nz = o.dz / len;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.4; this.vz -= nz * vn * 1.4;
          this.impact = -vn;
          this.fwd *= 0.5;
        }
      }
    }
    // Zemin
    const g2 = surface(this.x, this.z, this.y);
    this.groundY = g2;
    if (this.y < g2) {
      if (this.vy < -7) this.impact = Math.max(this.impact, -this.vy);
      this.y = g2; this.vy = Math.max(0, this.vy);
    }
    this.onGround = this.y <= g2 + 0.06;
    if (this.impact > 8) {
      this.health -= (this.impact - 8) * 4;
      if (this.health <= 0) { this.health = 0; this.wrecked = true; }
    }
    // Yatış (görsel)
    const pt = clamp(this.fwd / HELI.maxSpeed, -1, 1) * 0.28;
    this.pitch += (pt - this.pitch) * Math.min(1, dt * 4);
    const rt = clamp(inp.yaw, -1, 1) * 0.3 * clamp(Math.abs(this.fwd) / 20, 0, 1);
    this.roll += (rt - this.roll) * Math.min(1, dt * 3);
  }
}

// ---------- Model ----------
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.35, ...o });

export function createHeliMesh(color = 0xe8e8ee, stripe = 0xff2fa0) {
  const g = new THREE.Group();
  const body = mat(color), dark = mat(0x23262d), glass = mat(0x14202c, { roughness: 0.1, metalness: 0.7 }), accent = mat(stripe, { metalness: 0.1 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  // Gövde ve kabin
  add(B(1.9, 1.5, 3.4), body, 0, 1.6, 0);
  add(B(1.7, 1.1, 1.3), glass, 0, 1.75, 1.95);
  add(B(1.95, 0.25, 3.5), accent, 0, 1.15, 0);
  // Kuyruk
  add(B(0.45, 0.5, 4.2), body, 0, 1.95, -3.6);
  add(B(0.12, 1.3, 0.8), accent, 0, 2.55, -5.5);
  // Motor kaportası + direk
  add(B(1.0, 0.5, 1.6), dark, 0, 2.55, -0.2);
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8), dark, 0, 2.95, 0);
  // Kızaklar
  for (const sx of [-0.85, 0.85]) {
    add(B(0.1, 0.1, 3.8), dark, sx, 0.15, 0.1);
    add(B(0.08, 0.9, 0.08), dark, sx, 0.6, 1.0);
    add(B(0.08, 0.9, 0.08), dark, sx, 0.6, -0.8);
  }
  // Ana rotor (döner grup)
  const rotor = new THREE.Group();
  rotor.position.set(0, 3.2, 0);
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(B(10.2, 0.07, 0.45), dark);
    blade.rotation.y = (i * Math.PI) / 2;
    rotor.add(blade);
  }
  g.add(rotor);
  // Kuyruk rotoru
  const tail = new THREE.Group();
  tail.position.set(0.3, 2.5, -5.5);
  tail.add(new THREE.Mesh(B(0.06, 1.5, 0.25), dark));
  g.add(tail);
  g.userData = { rotor, tail };
  return g;
}

export function syncHeliMesh(mesh, b, time) {
  mesh.rotation.order = 'YXZ';
  mesh.position.set(b.x, b.y, b.z);
  mesh.rotation.y = b.heading;
  mesh.rotation.x = b.pitch;
  mesh.rotation.z = -b.roll;
  mesh.userData.rotor.rotation.y = b.rotor;
  mesh.userData.tail.rotation.x = b.rotor * 1.3;
  void time;
}
