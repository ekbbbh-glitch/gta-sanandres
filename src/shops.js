// Dükkân iç planları: spor salonu, market (bakkal), burger/döner, kafe
import { lerp } from './config.js';
import { Plan, FURN, CEIL } from './plan.js';

// Spor ve market eşyaları
Object.assign(FURN, {
  treadmill: { L: 0.95, Dp: 2.1, parts: [[-0.47, 0.47, -0.95, 1.05, 0, 0.28, 'k'], [-0.47, -0.37, -1.05, -0.9, 0, 1.25, 'a'], [0.37, 0.47, -1.05, -0.9, 0, 1.25, 'a'], [-0.47, 0.47, -1.05, -0.88, 1.1, 0.35, 'k']] },
  benchpress: { L: 1.9, Dp: 2.0, parts: [[-0.22, 0.22, -0.9, 0.9, 0, 0.45, 'a'], [-0.85, -0.7, -0.95, -0.8, 0, 1.35, 'k'], [0.7, 0.85, -0.95, -0.8, 0, 1.35, 'k'], [-0.95, 0.95, -0.92, -0.82, 1.25, 0.08, 'm']] },
  dumbbells: { L: 1.9, Dp: 0.6, parts: [[-0.95, 0.95, -0.3, 0.3, 0, 0.85, 'a'], [-0.9, 0.9, -0.22, 0.22, 0.85, 0.12, 'k']] },
  squatrack: { L: 1.7, Dp: 1.4, parts: [[-0.85, 0.85, -0.7, 0.7, 0, 0.08, 'k'], [-0.85, -0.75, -0.6, -0.5, 0, 2.2, 'k'], [0.75, 0.85, -0.6, -0.5, 0, 2.2, 'k'], [-0.95, 0.95, -0.58, -0.52, 1.5, 0.08, 'm']] },
  aisle: { L: 4.2, Dp: 0.7, parts: [[-2.1, 2.1, -0.35, 0.35, 0, 1.45, 'a'], [-2.0, 2.0, -0.3, 0.3, 1.45, 0.2, 'y']] },
  booth: { L: 1.8, Dp: 0.9, parts: [[-0.9, 0.9, -0.45, 0.45, 0, 0.45, 'a'], [-0.9, 0.9, -0.45, -0.2, 0.45, 0.55, 'a']] },
});

const GYM_COL = { w: 0xffffff, k: 0x15161a, a: 0xff2fa0, m: 0xc8d0d8, p: 0x555555, g: 0x3f8a40, y: 0xfff0b0 };

function shell(W, D, title, floorColor, wallColor) {
  const p = new Plan(W, D, title);
  p.floorColor = floorColor; p.wallColor = wallColor;
  p.outerWalls();
  p.addBox(W / 2 - 1.2, W / 2 + 1.2, 0, 0.2, 0, 2.5, 0x4a7a90, false);   // çıkış kapısı
  p.spawn = { x: W / 2, z: 2.6, heading: 0 };
  p.clear.push({ x: W / 2, z: 2.2, r: 1.6 });
  p.spot('exit', W / 2, 1.1, 'Dışarı çık');
  return p;
}

// ---------------- Spor salonu ----------------
export function planGym(b, rnd) {
  const W = 26 + Math.floor(rnd() * 6), D = 17 + Math.floor(rnd() * 3);
  const p = shell(W, D, b.name || 'Spor salonu', 0x3a3d45, 0x2a2c36);
  const room = { x0: 0.15, x1: W - 0.15, z0: 0.15, z1: D - 0.15 };
  const col = { ...GYM_COL, a: rnd() < 0.5 ? 0xff2fa0 : 0x22e6ff };
  // Kasa / bar (kuzey-doğu)
  p.placeOnWall(room, 'counter', 'E', 0.15, { ...col, a: 0x333842 });
  p.spotNearLast('counter', 'Bar', { menu: 'gym', shop: b.name || 'Spor salonu' }, 1.0);
  // Aynalar
  p.place('mirror', W / 2, D - 0.2, 'N', col);
  p.place('mirror', W / 4, D - 0.2, 'N', col);
  // Ekipmanlar (hepsi bir kez zorunlu, geri kalanı rastgele)
  const put = (type, kind, label, walls, n, tries = 40) => {
    for (let i = 0; i < n; i++) {
      for (let t = 0; t < tries; t++) {
        const w = walls[Math.floor(rnd() * walls.length)];
        if (p.placeOnWall(room, type, w, rnd(), col)) { p.spotNearLast(kind, label, null, 1.3); break; }
      }
    }
  };
  put('treadmill', 'treadmill', 'Koşu bandı', ['N', 'N', 'W'], 3);
  put('benchpress', 'bench', 'Bench press', ['W', 'N', 'S'], 2);
  put('dumbbells', 'dumbbell', 'Dambıl rafı', ['W', 'N', 'S'], 2);
  put('squatrack', 'squat', 'Squat rafı', ['N', 'W', 'S'], 2);
  for (let i = 0; i < 2; i++) p.scatter(room, 'locker', ['W', 'S'], { ...col, a: 0x4a5058 }, rnd);
  p.scatter(room, 'plant', ['S', 'W'], col, rnd);
  for (let i = 1; i <= 4; i++) p.light((W * i) / 5, CEIL - 0.3, D / 2, i % 2 ? 0xff7ac8 : 0x7aeaff, 11, 16);
  return p;
}

// ---------------- Market (bakkal) ----------------
export function planGrocery(b, rnd) {
  const W = 17 + Math.floor(rnd() * 5), D = 13 + Math.floor(rnd() * 2);
  const p = shell(W, D, b.name || 'Market', 0xb8b4aa, 0xe6dfd0);
  const room = { x0: 0.15, x1: W - 0.15, z0: 0.15, z1: D - 0.15 };
  const col = { w: 0xffffff, k: 0x222222, a: 0xc9a36a, y: 0xff6a3a, p: 0x8a5a2b, g: 0x3f8a40, m: 0xaadfff };
  // Kasa (giriş yanında, doğu duvarı)
  p.placeOnWall(room, 'counter', 'E', 0.25, { ...col, a: 0x8a5a2b });
  p.spotNearLast('counter', 'Kasa', { menu: 'grocery', shop: b.name || 'Market' }, 1.0);
  // Buzdolapları (kuzey duvarı)
  for (let i = 0; i < 4; i++) p.placeOnWall(room, 'fridge', 'N', 0.1 + i * 0.22, { ...col, w: 0xe8f4ff });
  // Reyonlar
  const rows = 2 + Math.floor(rnd() * 2);
  for (let r = 0; r < rows; r++) {
    const z = lerp(4.8, D - 4.4, rows === 1 ? 0.5 : r / (rows - 1));
    const x = lerp(W * 0.3, W * 0.62, rnd());
    p.place('aisle', x, z, 'S', { ...col, y: [0xff6a3a, 0x7cff3a, 0xffd23f, 0x22e6ff][Math.floor(rnd() * 4)] }, 0.7);
  }
  for (let i = 0; i < 2; i++) p.scatter(room, 'shelf', ['W'], col, rnd);
  p.scatter(room, 'plant', ['S', 'W'], col, rnd);
  for (let i = 1; i <= 3; i++) p.light((W * i) / 4, CEIL - 0.3, D / 2, 0xfff6e0, 12, 14);
  return p;
}

// ---------------- Restoran / kafe ----------------
export function planRestaurant(b, rnd, kind) {
  const cafe = kind === 'cafe';
  const W = cafe ? 15 + Math.floor(rnd() * 3) : 19 + Math.floor(rnd() * 4), D = cafe ? 12 : 13 + Math.floor(rnd() * 2);
  const wall = kind === 'burger' ? 0xe8b04a : kind === 'doner' ? 0xd0705a : 0x7a9aa8;
  const p = shell(W, D, b.name || 'Restoran', cafe ? 0x7a6650 : 0x6a6a70, wall);
  const room = { x0: 0.15, x1: W - 0.15, z0: 0.15, z1: D - 0.15 };
  const col = { w: 0xffffff, k: 0x222222, a: 0xb24a3a, p: 0x8a5a2b, g: 0x3f8a40, y: 0xfff0b0, m: 0xaadfff };
  p.placeOnWall(room, 'counter', 'N', 0.5, { ...col, a: 0x5a3b22 });
  p.spotNearLast('counter', 'Sipariş ver', { menu: kind, shop: b.name || 'Restoran' }, 1.0);
  // Mutfak arkası dekor
  p.addBox(W * 0.25, W * 0.75, D - 0.9, D - 0.4, 0, 1.0, 0x8a8f98, false);
  const nTables = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < nTables; i++) p.placeCenter({ x0: 1, x1: W - 1, z0: 2.6, z1: D - 3.6 }, 'table', { ...col, a: 0xc9a36a }, rnd, 16);
  for (let i = 0; i < 2; i++) p.scatter(room, 'booth', ['W', 'E', 'S'], { ...col, a: rnd() < 0.5 ? 0xb33a3a : 0x2c6fbb }, rnd);
  for (let i = 0; i < 2; i++) p.scatter(room, 'plant', ['S', 'W', 'E'], col, rnd);
  p.scatter(room, 'stool', ['N', 'S'], col, rnd);
  for (let i = 1; i <= 3; i++) p.light((W * i) / 4, CEIL - 0.3, D / 2, 0xffe2b0, 11, 14);
  return p;
}
