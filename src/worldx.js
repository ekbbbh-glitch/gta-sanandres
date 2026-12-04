// Şehir eklentileri: kapılar, tabelalar, park donanımları, helipadler (three.js)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from './config.js';

const KIND_COLOR = {
  grocery: '#7cff3a', gym: '#ff2fa0', burger: '#ffb020', doner: '#ff6a3a',
  cafe: '#22e6ff', home: '#a56bff', tower: '#22e6ff',
};
const KIND_AWNING = {
  grocery: 0x2e9b46, gym: 0xc2185b, burger: 0xd98200, doner: 0xc0472a, cafe: 0x1a8fa8, home: 0x6a45c9, tower: 0x1a8fa8,
};

function colorize(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function textTexture(text, color, w = 512, h = 128, bg = 'rgba(8,10,22,0.92)') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 64;
  g.font = `bold ${size}px sans-serif`;
  while (g.measureText(text).width > w - 40 && size > 20) { size -= 4; g.font = `bold ${size}px sans-serif`; }
  g.shadowColor = color; g.shadowBlur = 14;
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function helipadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2f38'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#ffd23f'; g.lineWidth = 10;
  g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('H', 128, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Yerel kutu: (cx,cy,cz) merkezli, rot ile yatayda döndürülür, (ox,oz) ofsetine yerleşir
function boxAt(list, sx, sy, sz, lx, ly, lz, color, rot, ox, oz, rotX = 0) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (rotX) g.rotateX(rotX);
  g.translate(lx, ly, lz);
  g.rotateY(rot);
  g.translate(ox, 0, oz);
  list.push(colorize(g, color));
}

export class WorldExtras {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.signMats = [];
    this.glassMat = null;
    this.padLightMat = null;
    this._doors();
    this._signs();
    this._parks();
    this._helipads();
  }

  _doors() {
    const parts = [];
    const glass = [];
    const bmap = new Map(this.city.buildings.map((b) => [b.id, b]));
    for (const d of this.city.doors) {
      const b = bmap.get(d.bid);
      const shop = b.kind !== 'apartment' && b.kind !== 'tower';
      const zFace = d.nz !== 0;                        // kapı z cephesinde mi
      const rot = zFace ? 0 : Math.PI / 2;
      const ox = d.x + d.nx * 0.12, oz = d.z + d.nz * 0.12;
      const awn = KIND_AWNING[b.kind];
      // Çerçeve + kanat (yerel +z dışarı bakar; nz<0 ise ters çevir)
      const flip = d.nz < 0 || d.nx < 0 ? Math.PI : 0;
      const r = rot + flip;
      boxAt(parts, 3.0, 3.3, 0.2, 0, 0.25 + 1.65, 0.05, 0x2a2a30, r, ox, oz);
      boxAt(parts, 2.4, 3.0, 0.2, 0, 0.25 + 1.5, 0.12, shop ? 0x1e3a4a : 0x5b3a22, r, ox, oz);
      if (shop) {
        boxAt(parts, 5.4, 0.25, 1.6, 0, 0.25 + 3.6, 0.8, awn, r, ox, oz);
        // vitrin camı (geceleri parlar)
        const gg = new THREE.BoxGeometry(4.2, 1.8, 0.1);
        gg.translate(shop ? 4.0 : 0, 0.25 + 1.6, 0.14);
        gg.rotateY(r); gg.translate(ox, 0, oz);
        glass.push(gg);
      }
    }
    if (parts.length) {
      const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
      m.castShadow = true;
      this.scene.add(m);
    }
    if (glass.length) {
      this.glassMat = new THREE.MeshBasicMaterial({ color: 0x4a7a90, toneMapped: false });
      this.scene.add(new THREE.Mesh(mergeGeometries(glass), this.glassMat));
    }
  }

  _signs() {
    const bmap = new Map(this.city.buildings.map((b) => [b.id, b]));
    for (const sp of this.city.specials) {
      const b = bmap.get(sp.bid), d = b.door;
      const tex = textTexture(sp.name, KIND_COLOR[sp.kind] || '#fff');
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), mat);
      m.position.set(d.x + d.nx * 0.4, 0.25 + 5.3, d.z + d.nz * 0.4);
      m.rotation.y = d.nz > 0 ? 0 : d.nz < 0 ? Math.PI : d.nx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(m);
      this.signMats.push(mat);
    }
    // Kule isimleri
    for (const p of this.city.helipads) {
      const b = bmap.get(p.bid), d = b.door;
      const tex = textTexture(p.name, '#22e6ff');
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), mat);
      m.position.set(d.x + d.nx * 0.4, 0.25 + 5.3, d.z + d.nz * 0.4);
      m.rotation.y = d.nz > 0 ? 0 : d.nz < 0 ? Math.PI : d.nx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(m);
      this.signMats.push(mat);
    }
  }

  _parks() {
    const parts = [];
    for (const p of this.city.parks) {
      if (p.kind === 'plain') continue;
      const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
      // Zemin kaplaması
      const floorCol = p.kind === 'calisthenics' ? 0x7a3b3b : 0x2f7fa8;
      const fg = new THREE.BoxGeometry(32, 0.05, 26);
      fg.translate(cx, 0.27, cz);
      parts.push(colorize(fg, floorCol));
      for (const e of p.equipment) this._equip(parts, e);
      // Park tabelası (direk üstünde)
      const tex = textTexture(p.kind === 'calisthenics' ? 'CALISTHENICS PARKI' : 'OYUN PARKI', p.kind === 'calisthenics' ? '#ff6a3a' : '#7cff3a');
      const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true, side: THREE.DoubleSide });
      const sm = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), mat);
      sm.position.set(cx, 3.6, p.z0 + 4);
      this.scene.add(sm);
      this.signMats.push(mat);
      const post = new THREE.BoxGeometry(0.2, 3.4, 0.2);
      post.translate(cx - 2.6, 1.9, p.z0 + 4); parts.push(colorize(post, 0x444444));
      const post2 = new THREE.BoxGeometry(0.2, 3.4, 0.2);
      post2.translate(cx + 2.6, 1.9, p.z0 + 4); parts.push(colorize(post2, 0x444444));
    }
    if (parts.length) {
      const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.2 }));
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  _equip(parts, e) {
    const B = (sx, sy, sz, lx, ly, lz, col, rx = 0) => boxAt(parts, sx, sy, sz, lx, ly + 0.27, lz, col, e.rot, e.x, e.z, rx);
    const steel = 0xb8c0c8, paint = 0xff6a3a;
    switch (e.type) {
      case 'pullup':
        B(0.14, 2.7, 0.14, -1.2, 1.35, 0, steel); B(0.14, 2.7, 0.14, 1.2, 1.35, 0, steel);
        B(2.6, 0.1, 0.1, 0, 2.65, 0, paint);
        B(2.6, 0.1, 0.1, 0, 2.2, 0, steel);
        break;
      case 'dip':
        for (const sx of [-0.45, 0.45]) { B(0.12, 1.2, 0.12, sx, 0.6, -0.8, steel); B(0.12, 1.2, 0.12, sx, 0.6, 0.8, steel); B(0.08, 0.08, 1.8, sx, 1.2, 0, paint); }
        break;
      case 'monkey':
        B(0.14, 2.6, 0.14, -2.2, 1.3, 0, steel); B(0.14, 2.6, 0.14, 2.2, 1.3, 0, steel);
        B(4.6, 0.1, 0.1, 0, 2.55, -0.4, paint); B(4.6, 0.1, 0.1, 0, 2.55, 0.4, paint);
        for (let i = -4; i <= 4; i++) B(0.06, 0.06, 0.8, i * 0.5, 2.55, 0, steel);
        break;
      case 'mat':
        B(2.2, 0.08, 1.1, 0, 0.04, 0, 0x2c6fbb);
        break;
      case 'bench':
        B(2.0, 0.12, 0.6, 0, 0.5, 0, 0x8a5a2b); B(2.0, 0.5, 0.1, 0, 0.9, -0.28, 0x8a5a2b);
        B(0.1, 0.5, 0.5, -0.8, 0.25, 0, 0x333333); B(0.1, 0.5, 0.5, 0.8, 0.25, 0, 0x333333);
        break;
      case 'swing':
        B(0.14, 3.2, 0.14, -2.0, 1.6, -0.9, steel, 0); B(0.14, 3.2, 0.14, -2.0, 1.6, 0.9, steel, 0);
        B(0.14, 3.2, 0.14, 2.0, 1.6, -0.9, steel, 0); B(0.14, 3.2, 0.14, 2.0, 1.6, 0.9, steel, 0);
        B(4.4, 0.14, 0.14, 0, 3.2, 0, 0xe0453a);
        for (const sx of [-0.7, 0.7]) { B(0.04, 2.2, 0.04, sx, 2.1, 0, 0x222222); B(0.6, 0.08, 0.3, sx, 0.9, 0, 0xffd23f); }
        break;
      case 'slide':
        B(1.4, 0.12, 1.4, 0, 2.0, 0, 0xffd23f);
        B(0.12, 2.0, 0.12, -0.6, 1.0, -0.6, steel); B(0.12, 2.0, 0.12, 0.6, 1.0, -0.6, steel);
        B(0.12, 2.0, 0.12, -0.6, 1.0, 0.6, steel); B(0.12, 2.0, 0.12, 0.6, 1.0, 0.6, steel);
        B(1.0, 0.1, 3.4, 0, 1.0, 2.2, 0xe0453a, -0.55);
        break;
      case 'seesaw':
        B(0.2, 0.5, 0.6, 0, 0.25, 0, 0x333333);
        B(0.4, 0.1, 4.0, 0, 0.6, 0, 0x2e9b46, 0.12);
        break;
      case 'sandbox':
        B(4.0, 0.3, 4.0, 0, 0.15, 0, 0x8a5a2b); B(3.6, 0.32, 3.6, 0, 0.16, 0, 0xe8d28a);
        break;
      default: break;
    }
  }

  _helipads() {
    const tex = helipadTexture();
    const lightParts = [], parapet = [], hatchParts = [];
    const bmap = new Map(this.city.buildings.map((b) => [b.id, b]));
    for (const p of this.city.helipads) {
      const b = bmap.get(p.bid);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      pad.position.set(p.x, p.y + 0.03, p.z);
      pad.receiveShadow = true;
      this.scene.add(pad);
      // Çevre ışıkları
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const g = new THREE.BoxGeometry(0.4, 0.3, 0.4);
        g.translate(p.x + Math.cos(a) * (p.r + 0.5), p.y + 0.15, p.z + Math.sin(a) * (p.r + 0.5));
        lightParts.push(g);
      }
      // Çatı korkuluğu
      const t = 0.5, h = 1.1, y = p.y + h / 2;
      const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      for (const [sx, sy, sz, px, pz] of [
        [w, h, t, cx, b.z0 + t / 2], [w, h, t, cx, b.z1 - t / 2],
        [t, h, d, b.x0 + t / 2, cz], [t, h, d, b.x1 - t / 2, cz],
      ]) { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(px, y, pz); parapet.push(colorize(g, 0x9aa3ad)); }
      // Çatı kapısı (merdiven çıkışı)
      const hg = new THREE.BoxGeometry(3.2, 3.0, 3.2);
      hg.translate(p.hatch.x, p.y + 1.5, p.hatch.z);
      hatchParts.push(colorize(hg, 0x6f7b86));
      const dg = new THREE.BoxGeometry(1.2, 2.2, 0.15);
      dg.translate(p.hatch.x, p.y + 1.1, p.hatch.z - 1.66);
      hatchParts.push(colorize(dg, 0xffd23f));
    }
    if (lightParts.length) {
      this.padLightMat = new THREE.MeshBasicMaterial({ color: 0x22e6ff, toneMapped: false });
      this.scene.add(new THREE.Mesh(mergeGeometries(lightParts), this.padLightMat));
    }
    const solid = [...parapet, ...hatchParts];
    if (solid.length) {
      const m = new THREE.Mesh(mergeGeometries(solid), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      m.castShadow = true;
      this.scene.add(m);
    }
  }

  // Gece parlaklığı
  update(nightF, time) {
    const k = lerp(0.6, 1.4, nightF);
    for (const m of this.signMats) m.color.setScalar(k);
    if (this.glassMat) this.glassMat.color.setHex(0x4a7a90).lerp(new THREE.Color(0xffe3a0), nightF);
    if (this.padLightMat) this.padLightMat.color.setHex(Math.floor(time * 2) % 2 === 0 ? 0x22e6ff : 0x0a4a55);
  }
}
