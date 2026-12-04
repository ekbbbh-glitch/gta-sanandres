// Şehrin görsel dünyası: yollar, binalar, ışıklar, gece-gündüz (three.js)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, R, N, LIM, WORLD, clamp, lerp, smoothstep, mulberry32 } from './config.js';
import { blockRect } from './citydata.js';

const TILE = 16; // pencere dokusu karosu (metre)

function makeWindowTextures() {
  const rnd = mulberry32(99);
  const S = 256;
  const a = document.createElement('canvas'); a.width = a.height = S;
  const e = document.createElement('canvas'); e.width = e.height = S;
  const ca = a.getContext('2d'), ce = e.getContext('2d');
  ca.fillStyle = '#d8d8d8'; ca.fillRect(0, 0, S, S);
  ce.fillStyle = '#000'; ce.fillRect(0, 0, S, S);
  const cells = 4, cs = S / cells;
  const lit = ['#ffd98a', '#fff0c8', '#9fe8ff', '#ffc27a', '#ffffff'];
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = i * cs + cs * 0.18, y = j * cs + cs * 0.15, w = cs * 0.64, h = cs * 0.62;
      ca.fillStyle = '#26323f'; ca.fillRect(x, y, w, h);
      ca.fillStyle = '#aab6c2'; ca.fillRect(x, y + h, w, 3);
      if (rnd() < 0.55) {
        ce.fillStyle = lit[Math.floor(rnd() * lit.length)];
        ce.fillRect(x, y, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(a);
  const em = new THREE.CanvasTexture(e);
  for (const t of [map, em]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  return { map, em };
}

function makeRoadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2c31'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${40 + Math.random() * 30},${40 + Math.random() * 30},${44 + Math.random() * 30},0.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }
  g.fillStyle = '#e8c547';                       // orta çizgi (kesikli)
  g.fillRect(0, 61, 128, 3); g.fillRect(0, 66, 128, 3);
  g.fillStyle = '#d8d8d8';                       // kenar çizgileri
  g.fillRect(0, 7, 256, 3); g.fillRect(0, 118, 256, 3);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function colorize(geo, hex) {
  const col = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export class World {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.time = 17.6; // başlangıç saati (gün batımı)
    this.timeScale = 24 / 600; // 10 dakikada bir gün
    this.shadowsOn = true;
    this.indoor = false;       // iç mekânda güneş/gökyüzü kapatılır

    this._buildGround();
    this._buildRoads();
    this._buildBlocks();
    this._buildBuildings();
    this._buildTrees();
    this._buildLamps();
    this._buildLights();
  }

  _buildGround() {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD * 2 + 800, WORLD * 2 + 800).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x2f4a33, roughness: 1 })
    );
    g.position.y = -0.06;
    g.receiveShadow = true;
    this.scene.add(g);
  }

  _buildRoads() {
    const tex = makeRoadTexture();
    const len = 2 * LIM + R;
    const texX = tex;
    const texZ = tex.clone(); texZ.needsUpdate = true;
    texX.repeat.set(len / 24, 1);
    texZ.repeat.set(len / 24, 1);
    const asphalt = (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0 });
    const mx = asphalt(texX), mz = asphalt(texZ);
    for (let k = -N; k <= N; k++) {
      const gx = new THREE.PlaneGeometry(len, R).rotateX(-Math.PI / 2);
      const rx = new THREE.Mesh(gx, mx);
      rx.position.set(0, 0.0, k * C);
      rx.receiveShadow = true;
      this.scene.add(rx);
      const gz = new THREE.PlaneGeometry(len, R).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
      const rz = new THREE.Mesh(gz, mz);
      rz.position.set(k * C, 0.0, 0);
      rz.receiveShadow = true;
      this.scene.add(rz);
    }
    // Kavşaklar (çizgisiz asfalt + zebra çizgileri)
    const inter = new THREE.MeshStandardMaterial({ color: 0x2b2c31, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const ig = new THREE.PlaneGeometry(R, R).rotateX(-Math.PI / 2);
    const cw = [];
    const zebra = (x, z, alongX) => {
      for (let s = -3; s <= 3; s++) {
        const gg = alongX ? new THREE.PlaneGeometry(2.4, 0.9) : new THREE.PlaneGeometry(0.9, 2.4);
        gg.rotateX(-Math.PI / 2);
        gg.translate(x + (alongX ? 0 : s * 2.2), 0.02, z + (alongX ? s * 2.2 : 0));
        cw.push(gg);
      }
    };
    for (let i = -N; i <= N; i++) {
      for (let j = -N; j <= N; j++) {
        const m = new THREE.Mesh(ig, inter);
        m.position.set(i * C, 0.012, j * C);
        m.receiveShadow = true;
        this.scene.add(m);
        const o = R / 2 + 2.2;
        if (i > -N) zebra(i * C - o, j * C, true);
        if (i < N) zebra(i * C + o, j * C, true);
        if (j > -N) zebra(i * C, j * C - o, false);
        if (j < N) zebra(i * C, j * C + o, false);
      }
    }
    if (cw.length) {
      const m = new THREE.Mesh(mergeGeometries(cw), new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      this.scene.add(m);
    }
  }

  _buildBlocks() {
    const slabs = [], grass = [];
    for (let i = 0; i < 2 * N; i++) {
      for (let j = 0; j < 2 * N; j++) {
        const r = blockRect(i, j);
        const isPark = this.city.parks.some((p) => p.i === i && p.j === j);
        const g = new THREE.BoxGeometry(r.x1 - r.x0, 0.25, r.z1 - r.z0);
        g.translate((r.x0 + r.x1) / 2, 0.125, (r.z0 + r.z1) / 2);
        (isPark ? grass : slabs).push(g);
      }
    }
    const sm = new THREE.Mesh(mergeGeometries(slabs), new THREE.MeshStandardMaterial({ color: 0x8b8b88, roughness: 0.95 }));
    sm.receiveShadow = true;
    this.scene.add(sm);
    if (grass.length) {
      const gm = new THREE.Mesh(mergeGeometries(grass), new THREE.MeshStandardMaterial({ color: 0x3d7a3a, roughness: 1 }));
      gm.receiveShadow = true;
      this.scene.add(gm);
    }
  }

  _buildBuildings() {
    const { map, em } = makeWindowTextures();
    this.winMat = new THREE.MeshStandardMaterial({
      map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0,
      vertexColors: true, roughness: 0.8, metalness: 0.1,
    });
    const bodies = [], roofs = [], signs = [];
    for (const b of this.city.buildings) {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.h;
      const g = new THREE.BoxGeometry(w, h, d);
      const uv = g.attributes.uv;
      // yüzler: +x, -x, +y, -y, +z, -z (her biri 4 köşe)
      for (let f = 0; f < 6; f++) {
        for (let v = 0; v < 4; v++) {
          const idx = f * 4 + v;
          let u = uv.getX(idx), t = uv.getY(idx);
          if (f === 0 || f === 1) { u *= d / TILE; t *= h / TILE; }
          else if (f === 4 || f === 5) { u *= w / TILE; t *= h / TILE; }
          else { u = 0.02; t = 0.02; }
          uv.setXY(idx, u, t);
        }
      }
      g.translate((b.x0 + b.x1) / 2, 0.25 + h / 2, (b.z0 + b.z1) / 2);
      bodies.push(colorize(g, b.color));

      if (b.roofBox) {
        const rg = new THREE.BoxGeometry(Math.min(6, w * 0.3), 2, Math.min(6, d * 0.3));
        const u2 = rg.attributes.uv;
        for (let q = 0; q < u2.count; q++) u2.setXY(q, 0.02, 0.02);
        rg.translate((b.x0 + b.x1) / 2 + w * 0.15, 0.25 + h + 1, (b.z0 + b.z1) / 2 - d * 0.1);
        roofs.push(colorize(rg, 0x777777));
      }

      if (b.neon) {
        const n = b.neon;
        const sg = new THREE.BoxGeometry(n.w, n.hgt, 0.35);
        let px = (b.x0 + b.x1) / 2, pz = (b.z0 + b.z1) / 2;
        if (n.face === 0) { pz = b.z1 + 0.18; }
        else if (n.face === 1) { pz = b.z0 - 0.18; }
        else if (n.face === 2) { sg.rotateY(Math.PI / 2); px = b.x1 + 0.18; }
        else { sg.rotateY(Math.PI / 2); px = b.x0 - 0.18; }
        sg.translate(px, 0.25 + n.y, pz);
        signs.push(colorize(sg, n.color));
      }
    }
    const bm = new THREE.Mesh(mergeGeometries(bodies), this.winMat);
    bm.castShadow = true; bm.receiveShadow = true;
    this.scene.add(bm);
    if (roofs.length) {
      const rm = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.9 }));
      rm.castShadow = true;
      this.scene.add(rm);
    }
    if (signs.length) {
      this.signMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      this.scene.add(new THREE.Mesh(mergeGeometries(signs), this.signMat));
    }
    this.bodyMesh = bm;
  }

  _buildTrees() {
    const trunks = [], crowns = [];
    for (const t of this.city.trees) {
      const tg = new THREE.CylinderGeometry(0.28, 0.36, t.h * 0.45, 6);
      tg.translate(t.x, 0.25 + t.h * 0.225, t.z);
      trunks.push(colorize(tg, 0x5b3a22));
      const cg = new THREE.ConeGeometry(2.1, t.h * 0.85, 7);
      cg.translate(t.x, 0.25 + t.h * 0.45 + t.h * 0.4, t.z);
      crowns.push(colorize(cg, 0x2f6b34));
    }
    // Yol kenarı ağaçları (süs, çarpışmasız)
    const rnd = mulberry32(5);
    for (let k = -N; k <= N; k++) {
      for (let s = 0; s < 60; s++) {
        const a = -LIM + rnd() * 2 * LIM;
        if (Math.abs(((a % C) + C) % C) < 12 || Math.abs(((a % C) + C) % C - C) < 12) continue;
        const side = rnd() < 0.5 ? 1 : -1;
        if (rnd() < 0.6) continue;
        const px = a, pz = k * C + side * (R / 2 + 0.9);
        const tg = new THREE.CylinderGeometry(0.14, 0.18, 2.4, 5);
        tg.translate(px, 1.45, pz);
        trunks.push(colorize(tg, 0x5b3a22));
        const cg = new THREE.SphereGeometry(1.3, 6, 5);
        cg.translate(px, 3.3, pz);
        crowns.push(colorize(cg, 0x3f8a40));
      }
    }
    if (trunks.length) {
      const tm = new THREE.Mesh(mergeGeometries(trunks), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
      tm.castShadow = true;
      this.scene.add(tm);
      const cm = new THREE.Mesh(mergeGeometries(crowns), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
      cm.castShadow = true;
      this.scene.add(cm);
    }
  }

  _buildLamps() {
    const poles = [], heads = [];
    for (let i = 0; i < 2 * N; i++) {
      for (let j = 0; j < 2 * N; j++) {
        const r = blockRect(i, j);
        const pts = [
          [r.x0 + 0.5, r.z0 + 0.5], [r.x1 - 0.5, r.z0 + 0.5],
          [r.x0 + 0.5, r.z1 - 0.5], [r.x1 - 0.5, r.z1 - 0.5],
          [(r.x0 + r.x1) / 2, r.z0 + 0.5], [(r.x0 + r.x1) / 2, r.z1 - 0.5],
          [r.x0 + 0.5, (r.z0 + r.z1) / 2], [r.x1 - 0.5, (r.z0 + r.z1) / 2],
        ];
        for (const [x, z] of pts) {
          const p = new THREE.BoxGeometry(0.22, 6.5, 0.22); p.translate(x, 3.5, z);
          poles.push(p);
          const h = new THREE.BoxGeometry(0.9, 0.25, 0.9); h.translate(x, 6.8, z);
          heads.push(h);
        }
      }
    }
    this.scene.add(new THREE.Mesh(mergeGeometries(poles), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.7, metalness: 0.4 })));
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0x555555, toneMapped: false });
    this.scene.add(new THREE.Mesh(mergeGeometries(heads), this.lampMat));
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x2a2a30, 0.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 500;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0x9ec8ff, 120, 900);
    this.scene.background = new THREE.Color(0x9ec8ff);
    this._cols = {
      night: new THREE.Color(0x070b1c), day: new THREE.Color(0x8ec9ff), dusk: new THREE.Color(0xff8a5c),
    };
    this._tmpC = new THREE.Color();
  }

  setShadows(on) {
    this.shadowsOn = on;
    this.sun.castShadow = on;
  }

  get hour() { return this.time; }
  get night() { return this.nightF; }

  update(dt, focus) {
    this.time = (this.time + dt * this.timeScale) % 24;
    const ang = ((this.time - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(ang);
    const day = smoothstep(-0.12, 0.25, elev);
    const dusk = clamp(1 - Math.abs(elev) / 0.28, 0, 1);
    this.nightF = 1 - day;

    const sky = this._tmpC.copy(this._cols.night).lerp(this._cols.day, day).lerp(this._cols.dusk, dusk * 0.65);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.scene.fog.far = lerp(520, 950, day);

    // Güneş / ay
    const dirx = Math.cos(ang) * 0.7, diry = Math.max(Math.abs(elev), 0.25), dirz = 0.5;
    this.sun.position.set(focus.x + dirx * 220, diry * 220, focus.z + dirz * 220);
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.target.updateMatrixWorld();
    if (elev > 0) {
      this.sun.color.set(0xfff1d6).lerp(new THREE.Color(0xff9b5e), dusk * 0.7);
      this.sun.intensity = lerp(0.2, 2.4, smoothstep(0, 0.35, elev));
    } else {
      this.sun.color.set(0x8aa8ff);
      this.sun.intensity = 0.35;
    }
    this.hemi.intensity = lerp(0.28, 0.85, day);
    this.hemi.color.set(0xbfd8ff).lerp(new THREE.Color(0x4a5a99), this.nightF);

    if (this.indoor) {
      this.sun.intensity = 0;
      this.hemi.intensity = 0.05;
      this.scene.background.setHex(0x0b0d14);
      this.scene.fog.color.setHex(0x0b0d14);
      this.scene.fog.near = 80; this.scene.fog.far = 600;
    } else this.scene.fog.near = 120;

    // Pencereler, neon, lambalar
    this.winMat.emissiveIntensity = this.nightF * 1.35;
    this.lampMat.color.setHex(0x444444).lerp(new THREE.Color(0xffd27a), this.nightF);
    if (this.signMat) this.signMat.color.setScalar(lerp(0.35, 1.4, this.nightF));
  }
}
