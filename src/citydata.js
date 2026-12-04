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

      // Park bloğu (bazıları sabit: calisthenics ve oyun parkı)
      const forced = FORCED_PARKS.find((f) => f.i === i && f.j === j);
      if (forced || (!downtown && rnd() < 0.09)) {
        const park = { i, j, ...r, kind: forced ? forced.kind : 'plain', equipment: [], spots: [] };
        if (forced) fillPark(park, cx, cz);
        parks.push(park);
        for (let t = 0; t < 14; t++) {
          const x = r.x0 + 6 + rnd() * (r.x1 - r.x0 - 12);
          const z = r.z0 + 6 + rnd() * (r.z1 - r.z0 - 12);
          // Donanım alanının (merkez) dışında kalsın
          if (forced && Math.abs(x - cx) < 22 && Math.abs(z - cz) < 22) continue;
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
          id: buildings.length,
          x0, x1, z0, z1, h, i, j,
          blk: { bx0, bx1, bz0, bz1 },
          color: PALETTE[Math.floor(rnd() * PALETTE.length)],
          roofBox: rnd() < 0.6,
          neon: null,
          kind: 'apartment',
          door: null,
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
        addSolid(i, j, { x0, x1, z0, z1, h });
      }
    }
  }

  // Kapılar, özel binalar, helipadler
  const doors = [];
  for (const b of buildings) {
    b.door = makeDoor(b, rnd);
    if (b.door) doors.push(b.door);
  }
  const specials = assignSpecials(buildings);
  const helipads = assignHelipads(buildings);
  return { buildings, parks, trees, solids, doors, specials, helipads };
}

// ---------- Sabit parklar ----------
const FORCED_PARKS = [
  { i: 5, j: 4, kind: 'calisthenics' },
  { i: 2, j: 3, kind: 'playground' },
  { i: 6, j: 6, kind: 'calisthenics' },
  { i: 1, j: 5, kind: 'playground' },
];

// Donanım yerleşimi (park merkezine göre). spots: etkileşim noktaları.
function fillPark(park, cx, cz) {
  const eq = park.equipment, spots = park.spots;
  const add = (type, dx, dz, rot = 0, spot = null) => {
    eq.push({ type, x: cx + dx, z: cz + dz, rot });
    if (spot) spots.push({ kind: spot, x: cx + dx, z: cz + dz, label: spot });
  };
  if (park.kind === 'calisthenics') {
    add('pullup', -9, -8, 0, 'pullup');
    add('pullup', -3, -8, 0, 'pullup');
    add('pullup', 3, -8, 0, 'pullup');
    add('dip', 9, -8, 0, 'dip');
    add('dip', 9, -2, Math.PI / 2, 'dip');
    add('monkey', -2, 5, 0, 'monkey');
    add('mat', 9, 6, 0, 'pushup');
    add('mat', 13, 6, 0, 'pushup');
    add('bench', -12, 5, Math.PI / 2, null);
  } else {
    add('swing', -8, -6, 0, 'swing');
    add('swing', -8, 2, 0, 'swing');
    add('slide', 6, -6, 0, null);
    add('seesaw', 6, 4, 0, null);
    add('sandbox', -2, 9, 0, null);
    add('bench', 12, -2, Math.PI / 2, null);
  }
}

// ---------- Kapı ----------
// Kapı, blok sınırına bakan (sokağa açılan) bir cepheye konur.
function makeDoor(b, rnd) {
  const { bx0, bx1, bz0, bz1 } = b.blk;
  const eps = 0.01;
  const faces = [];
  if (Math.abs(b.z0 - bz0) < eps) faces.push({ nx: 0, nz: -1, ax: 'x' });
  if (Math.abs(b.z1 - bz1) < eps) faces.push({ nx: 0, nz: 1, ax: 'x' });
  if (Math.abs(b.x0 - bx0) < eps) faces.push({ nx: -1, nz: 0, ax: 'z' });
  if (Math.abs(b.x1 - bx1) < eps) faces.push({ nx: 1, nz: 0, ax: 'z' });
  if (!faces.length) return null;
  const f = faces[Math.floor(rnd() * faces.length)];
  const w = b.x1 - b.x0, d = b.z1 - b.z0;
  let x, z;
  if (f.ax === 'x') {
    x = (b.x0 + b.x1) / 2 + (rnd() - 0.5) * Math.min(w * 0.4, 10);
    z = f.nz < 0 ? b.z0 : b.z1;
  } else {
    z = (b.z0 + b.z1) / 2 + (rnd() - 0.5) * Math.min(d * 0.4, 10);
    x = f.nx < 0 ? b.x0 : b.x1;
  }
  return {
    bid: b.id, x, z, nx: f.nx, nz: f.nz,
    // kapının önündeki (kaldırım) etkileşim noktası
    ix: x + f.nx * 1.7, iz: z + f.nz * 1.7,
  };
}

// ---------- Özel binalar ----------
// [tür, hedef x, hedef z, tabela, kısıtlar]
const SPECIAL_DEFS = [
  ['grocery',    60,   50, 'SELİM MARKET',   { maxH: 40 }],
  ['home',      -60,   70, 'SİTE APARTMANI', { minH: 24 }],
  ['gym',      -120,  -40, 'DEMİR SPOR',     { maxH: 45 }],
  ['burger',    110,  -70, 'NEON BURGER',    { maxH: 45 }],
  ['cafe',      -40, -110, 'KAFE ORBİT',     { maxH: 45 }],
  ['grocery',  -200,  150, 'MAVİ MARKET',    { maxH: 40 }],
  ['doner',     200,  150, 'DÖNERCİ ZEKİ',   { maxH: 40 }],
  ['gym',       190, -180, 'FORM FİTNESS',   { maxH: 45 }],
];

function assignSpecials(buildings) {
  const out = [];
  for (const [kind, tx, tz, name, c] of SPECIAL_DEFS) {
    let best = null, bd = Infinity;
    for (const b of buildings) {
      if (b.kind !== 'apartment' || !b.door) continue;
      if (c.maxH && b.h > c.maxH) continue;
      if (c.minH && b.h < c.minH) continue;
      const d = Math.hypot((b.x0 + b.x1) / 2 - tx, (b.z0 + b.z1) / 2 - tz);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) continue;
    best.kind = kind;
    best.name = name;
    best.neon = null;                 // tabela ayrı çizilir
    out.push({ kind, bid: best.id, name });
  }
  return out;
}

// ---------- Helipadler ----------
// En yüksek, çatısı geniş 3 bina. Hikâye için en yüksek olan 'atlas' kulesidir.
function assignHelipads(buildings) {
  const cand = buildings
    .filter((b) => b.kind === 'apartment' && b.door && Math.min(b.x1 - b.x0, b.z1 - b.z0) >= 22)
    .sort((a, b) => b.h - a.h);
  const pads = [];
  const names = ['ATLAS KULE', 'ZİRVE PLAZA', 'MERKEZ İŞHANI'];
  for (const b of cand) {
    if (pads.length >= 3) break;
    // Birbirine çok yakın kuleleri seçme
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (pads.some((p) => Math.hypot(p.x - cx, p.z - cz) < 120)) continue;
    b.kind = 'tower';
    b.name = names[pads.length];
    b.roofBox = false;
    pads.push({ bid: b.id, x: cx, z: cz, y: b.h + 0.25, r: 7, name: b.name, hatch: { x: b.x1 - 3.6, z: b.z1 - 3.6 } });
  }
  return pads;
}

// Daire - AABB çarpışması (bina, ağaç gövdesi, dünya sınırı)
export class CityMap {
  constructor(city) {
    this.city = city;
    this.grid = city.solids;
  }

  // out.dx/out.dz: dairenin geri itilmesi gereken yer değiştirme
  // y verilirse (helikopter), binanın çatısından yüksekteyken o bina engel sayılmaz
  push(x, z, r, out, y) {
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
          if (y !== undefined && s.h !== undefined && y > s.h - 0.3) continue;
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
