// Şehir yerleşimi (saf veri) + çarpışma haritası. three.js'e bağımlı değil.
import { C, R, N, LIM, WORLD, clamp, mulberry32 } from './config.js';

export function blockRect(i, j) {
  return {
    x0: (i - N) * C + R / 2,
    x1: (i - N + 1) * C - R / 2,
    z0: (j - N) * C + R / 2,
    z1: (j - N + 1) * C - R / 2,
  };
}

const PALETTE = [0xb9b4aa, 0x9aa3ad, 0xc7bfae, 0x8e9aa8, 0xa89f94, 0x7d8793, 0xcdbba4, 0x6f7b86];
const NEON = [0xff2fa0, 0x22e6ff, 0xffb020, 0x7cff3a, 0xa56bff];

export function generateCity(seed = 20260511) {
  const rnd = mulberry32(seed);
  const buildings = [];
  const parks = [];
  const trees = [];
  const solids = new Map(); // blok anahtarı -> AABB listesi

  const addSolid = (i, j, s) => {
    const key = i * 100 + j;
    if (!solids.has(key)) solids.set(key, []);
    solids.get(key).push(s);
  };

  for (let i = 0; i < 2 * N; i++) {
    for (let j = 0; j < 2 * N; j++) {
      const r = blockRect(i, j);
      const cx = (r.x0 + r.x1) / 2;
      const cz = (r.z0 + r.z1) / 2;
      const dist = Math.hypot(cx, cz);
      const downtown = dist < 130;

      // Park bloğu
      if (!downtown && rnd() < 0.09) {
        parks.push({ i, j, ...r });
        for (let t = 0; t < 14; t++) {
          const x = r.x0 + 6 + rnd() * (r.x1 - r.x0 - 12);
          const z = r.z0 + 6 + rnd() * (r.z1 - r.z0 - 12);
          const h = 5 + rnd() * 4;
          trees.push({ x, z, h });
          addSolid(i, j, { x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45, tree: true });
        }
        continue;
      }

      const inset = 3.5;
      const bx0 = r.x0 + inset, bx1 = r.x1 - inset;
      const bz0 = r.z0 + inset, bz1 = r.z1 - inset;
      const W = bx1 - bx0, D = bz1 - bz0;
      const gap = 2.5;
      const layout = Math.floor(rnd() * 4);
      const rects = [];
      if (layout === 0) {
        rects.push([bx0, bx1, bz0, bz1]);
      } else if (layout === 1) {
        const m = bx0 + W * (0.4 + rnd() * 0.2);
        rects.push([bx0, m - gap / 2, bz0, bz1], [m + gap / 2, bx1, bz0, bz1]);
      } else if (layout === 2) {
        const m = bz0 + D * (0.4 + rnd() * 0.2);
        rects.push([bx0, bx1, bz0, m - gap / 2], [bx0, bx1, m + gap / 2, bz1]);
      } else {
        const mx = bx0 + W * (0.4 + rnd() * 0.2);
        const mz = bz0 + D * (0.4 + rnd() * 0.2);
        rects.push(
          [bx0, mx - gap / 2, bz0, mz - gap / 2],
          [mx + gap / 2, bx1, bz0, mz - gap / 2],
          [bx0, mx - gap / 2, mz + gap / 2, bz1],
          [mx + gap / 2, bx1, mz + gap / 2, bz1]
        );
      }

      for (const [x0, x1, z0, z1] of rects) {
        const bcx = (x0 + x1) / 2, bcz = (z0 + z1) / 2;
        const t = clamp(1 - Math.hypot(bcx, bcz) / 320, 0, 1);
        let h = 10 + Math.pow(t, 1.5) * (55 + rnd() * 45) + rnd() * 14;
        if (downtown && rnd() < 0.35) h += 30 + rnd() * 40;
        const b = {
          x0, x1, z0, z1, h, i, j,
          color: PALETTE[Math.floor(rnd() * PALETTE.length)],
          roofBox: rnd() < 0.6,
          neon: null,
        };
        if (rnd() < 0.4 && h > 14) {
          b.neon = {
            face: Math.floor(rnd() * 4),
            y: 4 + rnd() * Math.min(h - 6, 20),
            w: 4 + rnd() * 8,
            hgt: 1 + rnd() * 1.5,
            color: NEON[Math.floor(rnd() * NEON.length)],
          };
        }
        buildings.push(b);
        addSolid(i, j, { x0, x1, z0, z1 });
      }
    }
  }
  return { buildings, parks, trees, solids };
}

// Daire - AABB çarpışması (bina, ağaç gövdesi, dünya sınırı)
export class CityMap {
  constructor(city) {
    this.city = city;
    this.grid = city.solids;
  }

  // out.dx/out.dz: dairenin geri itilmesi gereken yer değiştirme
  push(x, z, r, out) {
    let cx = x, cz = z;
    out.hit = false;
    const i0 = Math.max(0, Math.floor((x - r + LIM) / C));
    const i1 = Math.min(2 * N - 1, Math.floor((x + r + LIM) / C));
    const j0 = Math.max(0, Math.floor((z - r + LIM) / C));
    const j1 = Math.min(2 * N - 1, Math.floor((z + r + LIM) / C));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const list = this.grid.get(i * 100 + j);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const s = list[k];
          const qx = clamp(cx, s.x0, s.x1);
          const qz = clamp(cz, s.z0, s.z1);
          const ddx = cx - qx, ddz = cz - qz;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const p = r - d;
            cx += (ddx / d) * p;
            cz += (ddz / d) * p;
          } else {
            const l = cx - s.x0, rr = s.x1 - cx, t = cz - s.z0, b = s.z1 - cz;
            const m = Math.min(l, rr, t, b);
            if (m === l) cx = s.x0 - r;
            else if (m === rr) cx = s.x1 + r;
            else if (m === t) cz = s.z0 - r;
            else cz = s.z1 + r;
          }
          out.hit = true;
        }
      }
    }
    const B = WORLD - r;
    if (cx > B) { cx = B; out.hit = true; }
    if (cx < -B) { cx = -B; out.hit = true; }
    if (cz > B) { cz = B; out.hit = true; }
    if (cz < -B) { cz = -B; out.hit = true; }
    out.dx = cx - x;
    out.dz = cz - z;
    return out.hit;
  }
}
