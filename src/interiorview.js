// İç mekân görünümü: planı three.js sahnesine kurar (tek kat aynı anda)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INT_X, INT_Z, CEIL } from './plan.js';

const SPOT_COLOR = {
  exit: 0xff5a5a, elevator: 0x22e6ff, stairs: 0x7cff3a, counter: 0xffd23f,
  treadmill: 0xff2fa0, bench: 0xff2fa0, dumbbell: 0xff2fa0, squat: 0xff2fa0, pullup: 0xff2fa0,
  bed: 0xa56bff, home: 0xa56bff, fridge: 0xa56bff, wardrobe: 0xa56bff, tv: 0xa56bff,
  locked: 0x7a3b3b, aptDoor: 0x9aa3ad, homeDoor: 0x7dff8a,
};
const POOL = 8;

function colorize(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export class InteriorView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.plan = null;
    this.pool = [];
    this._t = 0;
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.PointLight(0xfff1d6, 0, 14, 2);
      l.visible = false;
      scene.add(l);
      this.pool.push(l);
    }
    this.ambient = new THREE.AmbientLight(0xffffff, 0);
    scene.add(this.ambient);
  }

  show(plan) {
    this.hide();
    this.plan = plan;
    const g = new THREE.Group();
    g.position.set(INT_X, 0, INT_Z);

    // Zemin ve tavan
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(plan.w, plan.d).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: plan.floorColor, roughness: 0.85 })
    );
    floor.position.set(plan.w / 2, 0.002, plan.d / 2);
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(plan.w, plan.d).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: plan.ceilColor, roughness: 0.95 })
    );
    ceil.position.set(plan.w / 2, CEIL, plan.d / 2);
    g.add(floor, ceil);

    // Duvarlar + mobilyalar (tek birleşik ağ)
    const parts = [];
    for (const b of plan.boxes) {
      const sx = b.x1 - b.x0, sz = b.z1 - b.z0;
      if (sx <= 0 || sz <= 0 || b.h <= 0) continue;
      const geo = new THREE.BoxGeometry(sx, b.h, sz);
      geo.translate((b.x0 + b.x1) / 2, b.y + b.h / 2, (b.z0 + b.z1) / 2);
      parts.push(colorize(geo, b.color));
    }
    if (parts.length) {
      g.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 })));
    }

    // Etkileşim noktası işaretleri (zeminde parlayan halkalar)
    const rings = [];
    for (const s of plan.spots) {
      const col = SPOT_COLOR[s.kind];
      if (col === undefined) continue;
      const r = new THREE.RingGeometry(0.32, 0.5, 20).rotateX(-Math.PI / 2);
      r.translate(s.x, 0.03, s.z);
      rings.push(colorize(r, col));
    }
    if (rings.length) g.add(new THREE.Mesh(mergeGeometries(rings), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

    this.scene.add(g);
    this.group = g;
    this.ambient.intensity = 0.55;
    this._assign(plan.spawn.x, plan.spawn.z, true);
  }

  hide() {
    if (this.group) {
      this.scene.remove(this.group);
      this.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      this.group = null;
    }
    this.plan = null;
    for (const l of this.pool) { l.visible = false; l.intensity = 0; }
    this.ambient.intensity = 0;
  }

  // En yakın ışıkları havuzdaki gerçek ışıklara ata
  _assign(lx, lz, force) {
    const plan = this.plan;
    if (!plan) return;
    const arr = plan.lights.map((l) => ({ l, d: (l.x - lx) ** 2 + (l.z - lz) ** 2 })).sort((a, b) => a.d - b.d);
    for (let i = 0; i < POOL; i++) {
      const pl = this.pool[i], e = arr[i];
      if (!e) { pl.visible = false; pl.intensity = 0; continue; }
      pl.visible = true;
      pl.position.set(INT_X + e.l.x, e.l.y, INT_Z + e.l.z);
      pl.color.setHex(e.l.color);
      pl.intensity = e.l.intensity * 1.7;
      pl.distance = e.l.dist * 1.4;
    }
    void force;
  }

  update(dt, wx, wz) {
    if (!this.plan) return;
    this._t += dt;
    if (this._t > 0.3) { this._t = 0; this._assign(wx - INT_X, wz - INT_Z, false); }
  }
}
