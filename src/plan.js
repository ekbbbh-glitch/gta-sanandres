// İç mekân planı altyapısı: duvar, mobilya, çarpışma, yürünebilirlik doğrulaması (saf mantık)
import { clamp, lerp } from './config.js';

export const INT_X = 6000, INT_Z = 0;   // iç mekânlar şehrin çok uzağında yer alır
export const CEIL = 3.2, WT = 0.3;

// Eşya tanımları: L = duvar boyunca uzunluk, Dp = duvardan derinlik
// parça: [u0,u1, v0,v1, y, h, renkAnahtarı]  (u: duvar boyunca, v: duvardan odaya doğru; merkeze göre)
export const FURN = {
  bed:      { L: 1.7, Dp: 2.2, parts: [[-0.85, 0.85, -1.1, 1.1, 0, 0.4, 'a'], [-0.8, 0.8, -1.0, 1.05, 0.4, 0.25, 'b'], [-0.7, -0.1, -1.0, -0.55, 0.65, 0.12, 'w'], [0.1, 0.7, -1.0, -0.55, 0.65, 0.12, 'w'], [-0.9, 0.9, -1.12, -1.04, 0, 1.0, 'a']] },
  sofa:     { L: 2.1, Dp: 0.95, parts: [[-1.05, 1.05, -0.475, 0.475, 0, 0.45, 'a'], [-1.05, 1.05, -0.475, -0.2, 0.45, 0.45, 'a'], [-1.05, -0.85, -0.475, 0.475, 0.45, 0.22, 'a'], [0.85, 1.05, -0.475, 0.475, 0.45, 0.22, 'a']] },
  tv:       { L: 1.7, Dp: 0.45, parts: [[-0.85, 0.85, -0.22, 0.22, 0, 0.5, 'a'], [-0.65, 0.65, -0.2, -0.12, 0.55, 0.75, 'k']] },
  wardrobe: { L: 1.5, Dp: 0.62, parts: [[-0.75, 0.75, -0.31, 0.31, 0, 2.1, 'a']] },
  fridge:   { L: 0.78, Dp: 0.72, parts: [[-0.39, 0.39, -0.36, 0.36, 0, 1.85, 'w']] },
  counter:  { L: 2.8, Dp: 0.65, parts: [[-1.4, 1.4, -0.32, 0.32, 0, 0.92, 'a'], [-1.42, 1.42, -0.34, 0.34, 0.92, 0.05, 'w']] },
  desk:     { L: 1.5, Dp: 0.75, parts: [[-0.75, 0.75, -0.37, 0.37, 0.68, 0.06, 'a'], [-0.72, -0.62, -0.34, 0.34, 0, 0.68, 'a'], [0.62, 0.72, -0.34, 0.34, 0, 0.68, 'a'], [-0.3, 0.3, -0.25, -0.1, 0.74, 0.4, 'k']] },
  shelf:    { L: 1.3, Dp: 0.38, parts: [[-0.65, 0.65, -0.19, 0.19, 0, 1.9, 'a']] },
  plant:    { L: 0.55, Dp: 0.55, parts: [[-0.2, 0.2, -0.2, 0.2, 0, 0.4, 'p'], [-0.3, 0.3, -0.3, 0.3, 0.4, 0.9, 'g']] },
  table:    { L: 1.5, Dp: 0.95, parts: [[-0.75, 0.75, -0.47, 0.47, 0.72, 0.06, 'a'], [-0.65, -0.55, -0.37, -0.27, 0, 0.72, 'a'], [0.55, 0.65, 0.27, 0.37, 0, 0.72, 'a'], [-0.65, -0.55, 0.27, 0.37, 0, 0.72, 'a'], [0.55, 0.65, -0.37, -0.27, 0, 0.72, 'a']] },
  nightstand: { L: 0.45, Dp: 0.4, parts: [[-0.22, 0.22, -0.2, 0.2, 0, 0.5, 'a'], [-0.08, 0.08, -0.08, 0.08, 0.5, 0.3, 'y']] },
  tub:      { L: 1.7, Dp: 0.78, parts: [[-0.85, 0.85, -0.39, 0.39, 0, 0.55, 'w']] },
  toilet:   { L: 0.42, Dp: 0.65, parts: [[-0.2, 0.2, -0.32, 0.1, 0, 0.4, 'w'], [-0.2, 0.2, -0.32, -0.2, 0.4, 0.4, 'w']] },
  sink:     { L: 0.55, Dp: 0.45, parts: [[-0.27, 0.27, -0.22, 0.22, 0, 0.85, 'w']] },
  stool:    { L: 0.45, Dp: 0.45, parts: [[-0.2, 0.2, -0.2, 0.2, 0, 0.6, 'a']] },
  locker:   { L: 0.9, Dp: 0.5, parts: [[-0.45, 0.45, -0.25, 0.25, 0, 1.9, 'a']] },
  pullbar:  { L: 1.3, Dp: 0.25, parts: [[-0.65, -0.55, -0.1, 0.1, 0, 2.4, 'k'], [0.55, 0.65, -0.1, 0.1, 0, 2.4, 'k'], [-0.65, 0.65, -0.1, 0.1, 2.2, 0.1, 'a']] },
  mirror:   { L: 3.0, Dp: 0.08, parts: [[-1.5, 1.5, -0.04, 0.04, 0.4, 2.2, 'm']], deco: true },
  rug:      { L: 2.6, Dp: 1.8, parts: [[-1.3, 1.3, -0.9, 0.9, 0, 0.02, 'a']], deco: true },
};

// Duvara göre yerel (u,v) → dünya (x,z)
function toWorld(wall, cx, cz, u, v) {
  switch (wall) {
    case 'N': return [cx + u, cz - v];
    case 'S': return [cx + u, cz + v];
    case 'W': return [cx + v, cz + u];
    default:  return [cx - v, cz + u];   // 'E'
  }
}

export class Plan {
  constructor(w, d, title) {
    this.w = w; this.d = d; this.title = title;
    this.boxes = [];      // {x0,x1,z0,z1,y,h,color,solid}
    this.solids = [];     // çarpışma AABB
    this.spots = [];      // {kind,x,z,label,data}
    this.lights = [];     // {x,y,z,color,intensity,dist}
    this.clear = [];      // mobilya konmaması gereken daireler (kapı önleri)
    this.spawn = { x: w / 2, z: 2, heading: 0 };
    this.floorColor = 0x5b5f68; this.wallColor = 0xcfc8bb; this.ceilColor = 0xe6e6e6;
    this.outdoorExit = null;
  }

  addBox(x0, x1, z0, z1, y, h, color, solid = true) {
    this.boxes.push({ x0, x1, z0, z1, y, h, color, solid });
    if (solid) this.solids.push({ x0, x1, z0, z1 });
  }

  // Yatay duvar (x ekseni boyunca), kapı boşlukları gaps=[{a,b}] (boşluk üstüne lento konur)
  wallH(z, xa, xb, gaps = [], color = this.wallColor) {
    let cur = xa;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      if (g.a > cur) this.addBox(cur, g.a, z - WT / 2, z + WT / 2, 0, CEIL, color);
      this.addBox(g.a, g.b, z - WT / 2, z + WT / 2, 2.3, CEIL - 2.3, color, false);
      this.clear.push({ x: (g.a + g.b) / 2, z, r: 1.3 });
      cur = g.b;
    }
    if (xb > cur) this.addBox(cur, xb, z - WT / 2, z + WT / 2, 0, CEIL, color);
  }

  wallV(x, za, zb, gaps = [], color = this.wallColor) {
    let cur = za;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      if (g.a > cur) this.addBox(x - WT / 2, x + WT / 2, cur, g.a, 0, CEIL, color);
      this.addBox(x - WT / 2, x + WT / 2, g.a, g.b, 2.3, CEIL - 2.3, color, false);
      this.clear.push({ x, z: (g.a + g.b) / 2, r: 1.3 });
      cur = g.b;
    }
    if (zb > cur) this.addBox(x - WT / 2, x + WT / 2, cur, zb, 0, CEIL, color);
  }

  outerWalls(color = this.wallColor) {
    this.wallH(0, 0, this.w, this.gapsS || [], color);
    this.wallH(this.d, 0, this.w, [], color);
    this.wallV(0, 0, this.d, [], color);
    this.wallV(this.w, 0, this.d, [], color);
  }

  spot(kind, x, z, label = '', data = null) { this.spots.push({ kind, x, z, label, data }); }
  light(x, y, z, color = 0xfff1d6, intensity = 14, dist = 14) { this.lights.push({ x, y, z, color, intensity, dist }); }

  // Bu kutu (footprint) boş mu? margin: etraftaki boşluk
  fits(x0, x1, z0, z1, margin = 0.45) {
    const e = WT / 2 - 1e-6;
    if (x0 < e || z0 < e || x1 > this.w - e || z1 > this.d - e) return false;
    for (const s of this.solids) {
      const m = s.item ? margin : 0.02;          // duvara yaslanabilir, eşyalar arası boşluk bırak
      if (x1 + m > s.x0 && x0 - m < s.x1 && z1 + m > s.z0 && z0 - m < s.z1) return false;
    }
    for (const c of this.clear) {
      const qx = clamp(c.x, x0, x1), qz = clamp(c.z, z0, z1);
      if ((qx - c.x) ** 2 + (qz - c.z) ** 2 < c.r * c.r) return false;
    }
    return true;
  }

  // Eşya yerleştir. wall: 'N'|'S'|'W'|'E' (sırtı o duvara dönük). colors: {a,b,w,k,p,g,y,m}
  place(type, cx, cz, wall, colors, margin = 0.45) {
    const f = FURN[type];
    const parts = f.parts.map(([u0, u1, v0, v1, y, h, key]) => {
      const A = toWorld(wall, cx, cz, u0, v0), B = toWorld(wall, cx, cz, u1, v1);
      return { x0: Math.min(A[0], B[0]), x1: Math.max(A[0], B[0]), z0: Math.min(A[1], B[1]), z1: Math.max(A[1], B[1]), y, h, key };
    });
    const solidParts = f.deco ? [] : parts;
    if (!f.deco) {
      const fx0 = Math.min(...parts.map((q) => q.x0)), fx1 = Math.max(...parts.map((q) => q.x1));
      const fz0 = Math.min(...parts.map((q) => q.z0)), fz1 = Math.max(...parts.map((q) => q.z1));
      if (!this.fits(fx0, fx1, fz0, fz1, margin)) return false;
    }
    for (const q of parts) {
      const col = colors[q.key] ?? 0x888888;
      this.boxes.push({ x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1, y: q.y, h: q.h, color: col, solid: !f.deco && q.h > 0.3 });
    }
    // çarpışma: parçaların birleşik kutusu (tek AABB, basit ve sağlam)
    if (!f.deco) {
      void solidParts;
      const box = {
        x0: Math.min(...parts.map((q) => q.x0)), x1: Math.max(...parts.map((q) => q.x1)),
        z0: Math.min(...parts.map((q) => q.z0)), z1: Math.max(...parts.map((q) => q.z1)), item: type,
      };
      this.solids.push(box);
      this.lastItem = box;
    }
    return true;
  }

  // Dairesel boşluk testi (r yarıçaplı oyuncu burada durabilir mi?)
  freeCircle(x, z, r = 0.42) {
    if (x < r || z < r || x > this.w - r || z > this.d - r) return false;
    for (const s of this.solids) {
      const qx = clamp(x, s.x0, s.x1), qz = clamp(z, s.z0, s.z1);
      if ((qx - x) ** 2 + (qz - z) ** 2 < r * r) return false;
    }
    return true;
  }

  // Son yerleştirilen eşyanın yanına (ayakta durulacak) etkileşim noktası koy
  spotNearLast(kind, label = '', data = null, dist = 0.85) {
    const s = this.lastItem;
    if (!s) return false;
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    for (const [x, z] of [[cx, s.z1 + dist], [cx, s.z0 - dist], [s.x1 + dist, cz], [s.x0 - dist, cz]]) {
      if (this.freeCircle(x, z, 0.45)) { this.spot(kind, x, z, label, data); return true; }
    }
    return false;
  }

  // Odanın bir duvarı boyunca eşya yerleştirmeyi dene (t: 0..1 konum)
  placeOnWall(room, type, wall, t, colors, inset = 0.15) {
    const f = FURN[type];
    const { x0, x1, z0, z1 } = room;
    let cx, cz;
    const lenX = x1 - x0, lenZ = z1 - z0;
    if (wall === 'N') { cz = z1 - inset - f.Dp / 2; cx = lerp(x0 + f.L / 2 + inset, x1 - f.L / 2 - inset, t); }
    else if (wall === 'S') { cz = z0 + inset + f.Dp / 2; cx = lerp(x0 + f.L / 2 + inset, x1 - f.L / 2 - inset, t); }
    else if (wall === 'W') { cx = x0 + inset + f.Dp / 2; cz = lerp(z0 + f.L / 2 + inset, z1 - f.L / 2 - inset, t); }
    else { cx = x1 - inset - f.Dp / 2; cz = lerp(z0 + f.L / 2 + inset, z1 - f.L / 2 - inset, t); }
    if ((wall === 'N' || wall === 'S') && lenX < f.L + 0.3) return false;
    if ((wall === 'W' || wall === 'E') && lenZ < f.L + 0.3) return false;
    return this.place(type, cx, cz, wall, colors);
  }

  // Rastgele duvar/konum dene
  scatter(room, type, walls, colors, rnd, tries = 14) {
    for (let i = 0; i < tries; i++) {
      const w = walls[Math.floor(rnd() * walls.length)];
      if (this.placeOnWall(room, type, w, rnd(), colors)) return true;
    }
    return false;
  }

  // Odanın ortasına (duvarsız) eşya
  placeCenter(room, type, colors, rnd, tries = 10) {
    const f = FURN[type];
    for (let i = 0; i < tries; i++) {
      const cx = lerp(room.x0 + f.L / 2 + 1.0, room.x1 - f.L / 2 - 1.0, rnd());
      const cz = lerp(room.z0 + f.Dp / 2 + 1.0, room.z1 - f.Dp / 2 - 1.0, rnd());
      if (cx < room.x0 || cz < room.z0) continue;
      if (this.place(type, cx, cz, 'S', colors, 0.7)) return true;
    }
    return false;
  }
}

// Çarpışma haritası: CityMap.push ile aynı arayüz (dünya koordinatları)
export class PlanMap {
  constructor(plan, ox = INT_X, oz = INT_Z) { this.plan = plan; this.ox = ox; this.oz = oz; }
  push(x, z, r, out) {
    let cx = x - this.ox, cz = z - this.oz;
    const sx = cx, sz = cz;
    out.hit = false;
    for (const s of this.plan.solids) {
      const qx = clamp(cx, s.x0, s.x1), qz = clamp(cz, s.z0, s.z1);
      const dx = cx - qx, dz = cz - qz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), p = r - d; cx += (dx / d) * p; cz += (dz / d) * p; }
      else {
        const l = cx - s.x0, rr = s.x1 - cx, t = cz - s.z0, b = s.z1 - cz, m = Math.min(l, rr, t, b);
        if (m === l) cx = s.x0 - r; else if (m === rr) cx = s.x1 + r; else if (m === t) cz = s.z0 - r; else cz = s.z1 + r;
      }
      out.hit = true;
    }
    // plan dışına çıkma
    cx = clamp(cx, r, this.plan.w - r); cz = clamp(cz, r, this.plan.d - r);
    if (cx !== sx || cz !== sz) out.hit = out.hit || Math.abs(cx - sx) + Math.abs(cz - sz) > 1e-6;
    out.dx = cx - sx; out.dz = cz - sz;
    return out.hit;
  }
}

// Yürünebilirlik: oyuncu yarıçapı r ile başlangıçtan tüm noktalara (spot) ulaşılabiliyor mu?
export function validatePlan(plan, r = 0.42, cell = 0.25) {
  const nx = Math.ceil(plan.w / cell), nz = Math.ceil(plan.d / cell);
  const blocked = new Uint8Array(nx * nz);
  const free = (cx, cz) => {
    if (cx < r || cz < r || cx > plan.w - r || cz > plan.d - r) return false;
    for (const s of plan.solids) {
      const qx = clamp(cx, s.x0, s.x1), qz = clamp(cz, s.z0, s.z1);
      if ((qx - cx) ** 2 + (qz - cz) ** 2 < r * r) return false;
    }
    return true;
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) blocked[i * nz + j] = free((i + 0.5) * cell, (j + 0.5) * cell) ? 0 : 1;
  const seen = new Uint8Array(nx * nz);
  const si = clamp(Math.floor(plan.spawn.x / cell), 0, nx - 1), sj = clamp(Math.floor(plan.spawn.z / cell), 0, nz - 1);
  if (blocked[si * nz + sj]) return { ok: false, why: 'spawn engelli', unreachable: [] };
  const q = [si * nz + sj]; seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = (c / nz) | 0, j = c % nz;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const k = a * nz + b;
      if (seen[k] || blocked[k]) continue;
      seen[k] = 1; q.push(k);
    }
  }
  const unreachable = [];
  for (const s of plan.spots) {
    if (s.kind === 'probe' && !(s.data && s.data.must)) continue;   // yalnızca zorunlu probe'lar
    const i = clamp(Math.floor(s.x / cell), 0, nx - 1), j = clamp(Math.floor(s.z / cell), 0, nz - 1);
    if (!seen[i * nz + j]) unreachable.push(s);
  }
  return { ok: unreachable.length === 0, unreachable, reach: q.length / (nx * nz) };
}
