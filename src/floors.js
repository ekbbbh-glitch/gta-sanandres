// Lobi ve kat planları: asansör, merdiven, daireler (her bina/kat farklı), ofis katları, oyuncunun evi
import { lerp, mulberry32 } from './config.js';
import { Plan, CEIL, WT } from './plan.js';

const PALETTES = [
  { wall: 0xd9d2c3, floor: 0x8a6a4a, a: 0x7a5233, b: 0xf0f0f0, sofa: 0x2c6fbb },
  { wall: 0xcfd8dc, floor: 0x6d7782, a: 0x4e5b66, b: 0xb8d8f0, sofa: 0xb33a3a },
  { wall: 0xe8dcc8, floor: 0x9a8b78, a: 0x5b3a22, b: 0xf3e2b0, sofa: 0x2e8b57 },
  { wall: 0xd8c8d8, floor: 0x5a4a5a, a: 0x3a2f3a, b: 0xe8c8e8, sofa: 0x8e44ad },
  { wall: 0xc8d8c8, floor: 0x7a8a6a, a: 0x6a5a3a, b: 0xd8f0d0, sofa: 0xd4a017 },
  { wall: 0xe6e0d6, floor: 0x4a4f58, a: 0x222831, b: 0xffffff, sofa: 0x16a085 },
  { wall: 0xd6c4b0, floor: 0xa08060, a: 0x3b2a1a, b: 0xf5d0a0, sofa: 0xe67e22 },
];
const BASE = { w: 0xffffff, k: 0x15161a, p: 0x8a5a2b, g: 0x3f8a40, y: 0xfff0b0, m: 0xaadfff };
const STEEL = 0xb8c0c8;

function palette(rnd) {
  const p = PALETTES[Math.floor(rnd() * PALETTES.length)];
  return { ...BASE, ...p };
}

// Asansör kapısı (duvara yaslı görsel) ve merdiven (basamaklar)
function elevatorDeco(p, x, z, wall) {
  // wall: 'W' | 'E'
  if (wall === 'W') p.addBox(WT / 2, WT / 2 + 0.2, z - 1.0, z + 1.0, 0, 2.4, STEEL, false);
  else p.addBox(p.w - WT / 2 - 0.2, p.w - WT / 2, z - 1.0, z + 1.0, 0, 2.4, STEEL, false);
  p.addBox(x - 0.1, x + 0.1, z - 0.05, z + 0.05, 0, 0.01, STEEL, false);
}
function stairsDeco(p, wall, z, depthSpan = 2.1) {
  for (let i = 0; i < 6; i++) {
    const len = depthSpan - i * 0.33;
    if (wall === 'W') p.addBox(WT / 2, WT / 2 + len, z - 1.2, z + 1.2, 0, 0.5 * (i + 1), 0x8a8f98);
    else p.addBox(p.w - WT / 2 - len, p.w - WT / 2, z - 1.2, z + 1.2, 0, 0.5 * (i + 1), 0x8a8f98);
  }
}

// ---------------- Lobi (zemin kat) ----------------
export function planLobby(b, rnd, nFloors, opts = {}) {
  const pal = palette(rnd);
  const W = 22 + Math.floor(rnd() * 9), D = 14 + Math.floor(rnd() * 5);
  const p = new Plan(W, D, b.name ? `${b.name} · Lobi` : 'Bina lobisi');
  p.floorColor = pal.floor; p.wallColor = pal.wall;
  p.outerWalls();
  // Çıkış kapısı (güney duvarı)
  p.addBox(W / 2 - 1.2, W / 2 + 1.2, 0, 0.2, 0, 2.5, 0x4a7a90, false);
  p.spawn = { x: W / 2, z: 2.6, heading: 0 };
  p.clear.push({ x: W / 2, z: 2.2, r: 1.6 });
  p.spot('exit', W / 2, 1.1, 'Dışarı çık');
  // Asansör (doğu) + merdiven (batı)
  elevatorDeco(p, W - 1.7, D / 2, 'E');
  stairsDeco(p, 'W', D / 2);
  p.clear.push({ x: W - 1.8, z: D / 2, r: 1.5 }, { x: 3.4, z: D / 2, r: 1.5 });
  p.spot('elevator', W - 1.8, D / 2, 'Asansör', { nFloors });
  p.spot('stairs', 3.4, D / 2, 'Merdiven', { up: true, down: false });
  // Dekor (her lobi farklı)
  const room = { x0: 0.15, x1: W - 0.15, z0: 0.15, z1: D - 0.15 };
  p.placeOnWall(room, 'counter', 'N', 0.3 + rnd() * 0.4, { ...pal, a: pal.sofa });
  const nPlants = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < nPlants; i++) p.scatter(room, 'plant', ['N', 'S', 'W', 'E'], pal, rnd);
  const nSofa = Math.floor(rnd() * 3);
  for (let i = 0; i < nSofa; i++) p.scatter(room, 'sofa', ['N', 'S'], { ...pal, a: pal.sofa }, rnd);
  for (let i = 0; i < 1 + Math.floor(rnd() * 3); i++) p.scatter(room, 'shelf', ['W', 'E', 'N'], pal, rnd);
  p.place('rug', W / 2, D / 2, 'S', { ...pal, a: pal.sofa });
  for (let i = 1; i <= 3; i++) p.light((W * i) / 4, CEIL - 0.3, D / 2, 0xfff1d6, 12, 16);
  return p;
}

// ---------------- Üst katlar (koridor + daireler) ----------------
export function planFloor(b, floor, nFloors, rnd, opts = {}) {
  const office = b.kind === 'tower';
  const bare = !!opts.bare;
  const nApt = 2 + Math.floor(rnd() * 3);          // her yanda 2-4 birim
  const aw = 8.6 + rnd() * 1.6;
  const W = nApt * aw + 6, D = 20;
  const zS = 8, zN = 12;                            // koridor duvarları
  const p = new Plan(W, D, `${b.name || 'Bina'} · Kat ${floor}`);
  const pal = palette(rnd);
  p.floorColor = office ? 0x5a5f6a : pal.floor;
  p.wallColor = office ? 0xdfe3e8 : pal.wall;
  p.outerWalls();

  // Uçlardaki dolgu blokları (asansör/merdiven duvarları)
  for (const [x0, x1, z0, z1] of [[0, 3, 0, zS], [0, 3, zN, D], [W - 3, W, 0, zS], [W - 3, W, zN, D]]) p.addBox(x0, x1, z0, z1, 0, CEIL, p.wallColor);
  p.spawn = { x: 3.4, z: 10, heading: Math.PI / 2 };
  p.clear.push({ x: 1.8, z: 10, r: 1.4 }, { x: W - 3.3, z: 10, r: 1.4 });
  elevatorDeco(p, 1.7, 10, 'W');
  stairsDeco(p, 'E', 10, 2.1);
  p.spot('elevator', 1.8, 10, 'Asansör', { nFloors });
  const roofAccess = b.kind === 'tower' && floor === nFloors - 1;
  p.spot('stairs', W - 3.3, 10, roofAccess ? 'Merdiven / Çatı' : 'Merdiven', { up: floor < nFloors - 1 || roofAccess, down: true, roof: roofAccess });
  for (let i = 1; i <= 3; i++) p.light((W * i) / 4, CEIL - 0.3, 10, 0xfff1d6, 10, 14);

  // Birimler: güney (z 0..8) ve kuzey (z 12..20)
  const gapsS = [], gapsN = [];
  const units = [];
  let letter = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < nApt; i++) {
      const x0 = 3 + i * aw, x1 = x0 + aw;
      units.push({ side, x0, x1, label: `${floor}${'ABCDEFGH'[letter++]}`, idx: i });
    }
  }
  const furnishers = [];
  const home = opts.homeUnit;           // { side:-1, idx:1 } ya da null
  for (const u of units) {
    const isHome = !!home && u.side === home.side && u.idx === home.idx;
    const locked = !isHome && !office && rnd() < 0.45;
    const unit = buildUnit(p, { ...u, W, D, zc: u.side < 0 ? zS : zN, locked, pal: palette(rnd), rnd, isHome, office, bare });
    (u.side < 0 ? gapsS : gapsN).push(...unit.gaps);
    if (unit.furnish) furnishers.push(unit.furnish);
  }
  p.wallH(zS, 0, W, gapsS);
  p.wallH(zN, 0, W, gapsN);
  for (const fn of furnishers) fn();        // duvarlar ve kapı boşlukları hazır, şimdi mobilya
  return p;
}

function buildUnit(p, u) {
  const { side, x0, x1, zc, rnd, pal, W, D } = u;
  const gaps = [];
  const z0 = side < 0 ? 0 : zc, z1 = side < 0 ? zc : D;
  const iz0 = side < 0 ? 0.15 : zc + WT / 2, iz1 = side < 0 ? zc - WT / 2 : D - 0.15;
  p.wallV(x0, z0, z1, [], pal.wall);
  p.wallV(x1, z0, z1, [], pal.wall);

  const mirror = rnd() < 0.5;
  const span = x1 - x0;
  const gx = mirror ? lerp(x1 - span * 0.5, x1 - 1.4, rnd()) : lerp(x0 + 1.4, x0 + span * 0.5, rnd());
  const corrSide = side < 0 ? zc + 0.95 : zc - 0.95;      // koridor tarafında durulacak nokta
  const inSide = side < 0 ? zc - 1.0 : zc + 1.0;          // birim içinde, kapının hemen arkası
  if (u.locked) {
    p.addBox(gx - 0.85, gx + 0.85, zc - 0.2, zc + 0.2, 0, 2.2, 0x7a3b3b, false);
    p.spot('locked', gx, corrSide, `Daire ${u.label} (kilitli)`);
    return { gaps, furnish: null };
  }
  gaps.push({ a: gx - 0.9, b: gx + 0.9 });
  p.spot(u.isHome ? 'homeDoor' : 'aptDoor', gx, corrSide, u.isHome ? `Evin · Daire ${u.label}` : `Daire ${u.label}`, { label: u.label });
  p.spot('probe', gx, inSide, '', { must: u.isHome });

  // Oda bölümü
  const f = 0.6 + rnd() * 0.06;
  const xs = mirror ? x1 - span * f : x0 + span * f;
  const living = mirror ? { x0: xs + WT / 2, x1: x1 - WT / 2 } : { x0: x0 + WT / 2, x1: xs - WT / 2 };
  const bed = mirror ? { x0: x0 + WT / 2, x1: xs - WT / 2 } : { x0: xs + WT / 2, x1: x1 - WT / 2 };
  living.z0 = bed.z0 = iz0; living.z1 = bed.z1 = iz1;
  const gz = lerp(iz0 + 1.6, iz1 - 1.6, rnd());
  p.wallV(xs, z0, z1, [{ a: gz - 0.75, b: gz + 0.75 }], pal.wall);
  p.spot('probe', mirror ? xs - 0.9 : xs + 0.9, gz, '', { must: u.isHome });

  // Banyo kovuğu: yatak odasının dış duvar tarafındaki köşede
  const nook = { x0: 0, x1: 0, z0: 0, z1: 0 };
  const nW = 2.7;
  const nx1 = mirror ? bed.x0 + nW : bed.x1;
  const nx0 = mirror ? bed.x0 : bed.x1 - nW;
  const zFar = side < 0 ? iz0 : iz1;
  const zNook = side < 0 ? iz0 + nW : iz1 - nW;
  const doNook = !u.bare && !u.office;
  let nookInfo = null;
  if (doNook) {
    nook.x0 = nx0; nook.x1 = nx1; nook.z0 = Math.min(zFar, zNook); nook.z1 = Math.max(zFar, zNook);
    const inner = mirror ? nx1 : nx0;
    const dgx = mirror ? nx0 + 1.0 : nx1 - 1.0;
    p.wallH(zNook, nx0 - WT / 2, nx1 + WT / 2, [{ a: dgx - 0.45, b: dgx + 0.45 }], pal.wall);
    p.wallV(inner, Math.min(zFar, zNook), Math.max(zFar, zNook), [], pal.wall);
    p.spot('probe', dgx, side < 0 ? zNook + 0.9 : zNook - 0.9, '', { must: false });
    nookInfo = { room: { x0: nook.x0 + 0.15, x1: nook.x1 - 0.15, z0: nook.z0 + 0.15, z1: nook.z1 - 0.15 }, far: side < 0 ? 'S' : 'N', sideW: mirror ? 'E' : 'W', cx: (nook.x0 + nook.x1) / 2, cz: (nook.z0 + nook.z1) / 2 };
  }

  if (u.bare) return { gaps, furnish: null };
  const furnish = () => {
    if (nookInfo) {
      const bw = { ...u.pal, a: 0xdddddd, w: 0xffffff };
      p.placeOnWall(nookInfo.room, 'tub', nookInfo.far, 0.5, bw);
      p.placeOnWall(nookInfo.room, 'toilet', nookInfo.sideW, 0.9, bw);
      p.placeOnWall(nookInfo.room, 'sink', nookInfo.sideW, 0.1, bw);
      p.light(nookInfo.cx, CEIL - 0.3, nookInfo.cz, 0xe8f4ff, 6, 6);
    }

  // Mobilyalar
  const walls = ['N', 'S', 'W', 'E'];
  const opp = { N: 'S', S: 'N', W: 'E', E: 'W' };
  const col = (extra) => ({ ...u.pal, ...extra });
  const bedRoom = doNook ? { x0: bed.x0, x1: bed.x1, z0: bed.z0, z1: bed.z1 } : bed;
  if (u.office) {
    for (let i = 0; i < 3; i++) p.scatter(living, 'desk', walls, col({ a: 0x6b5a48 }), rnd);
    for (let i = 0; i < 2; i++) p.scatter(bed, 'desk', walls, col({ a: 0x6b5a48 }), rnd);
    p.placeCenter(living, 'table', col({ a: 0x4a4f58 }), rnd);
    for (let i = 0; i < 2; i++) p.scatter(living, 'shelf', walls, col(), rnd);
    for (let i = 0; i < 2; i++) p.scatter(bed, 'shelf', walls, col(), rnd);
    p.scatter(living, 'plant', walls, col(), rnd); p.scatter(bed, 'plant', walls, col(), rnd);
  } else {
    // Oturma odası: TV ve karşısına kanepe, ortada halı + masa, mutfak tezgâhı + buzdolabı
    const wa = walls[Math.floor(rnd() * 4)];
    p.place('rug', (living.x0 + living.x1) / 2, (living.z0 + living.z1) / 2, 'S', col({ a: u.pal.sofa }));
    p.placeOnWall(living, 'tv', wa, 0.3 + rnd() * 0.4, col({ a: 0x3a3a40 }));
    p.placeOnWall(living, 'sofa', opp[wa], 0.2 + rnd() * 0.6, col({ a: u.pal.sofa }));
    p.scatter(living, 'counter', walls, col({ a: 0x6a6f78 }), rnd);
    p.scatter(living, 'fridge', walls, col(), rnd);
    if (rnd() < 0.6) p.placeCenter(living, 'table', col(), rnd);
    if (u.isHome) {
      p.scatter(living, 'desk', walls, col(), rnd);
    } else {
      if (rnd() < 0.5) p.scatter(living, 'desk', walls, col(), rnd);
    }
    for (let i = 0; i < 1 + Math.floor(rnd() * 2); i++) p.scatter(living, 'plant', walls, col(), rnd);
    if (rnd() < 0.6) p.scatter(living, 'shelf', walls, col(), rnd);
    // Yatak odası
    const wb = walls[Math.floor(rnd() * 4)];
    let placedBed = p.placeOnWall(bedRoom, 'bed', wb, rnd(), col({ a: 0x6a4a30, b: u.pal.b }));
    if (!placedBed) placedBed = p.scatter(bedRoom, 'bed', walls, col({ a: 0x6a4a30, b: u.pal.b }), rnd, 24);
    if (u.isHome && placedBed) p.spotNearLast('bed', 'Yatak', null);
    p.scatter(bedRoom, 'nightstand', walls, col(), rnd);
    p.scatter(bedRoom, 'wardrobe', walls, col({ a: 0x5a4636 }), rnd);
    if (u.isHome) { if (p.lastItem && p.lastItem.item === 'wardrobe') p.spotNearLast('wardrobe', 'Gardırop', null); }
    if (rnd() < 0.5) p.scatter(bedRoom, 'plant', walls, col(), rnd);
    p.place('rug', (bedRoom.x0 + bedRoom.x1) / 2, (bedRoom.z0 + bedRoom.z1) / 2, 'S', col({ a: 0xc0c8d0 }));
  }
  // Ev: etkileşim noktaları
  if (u.isHome) {
    p.spot('home', gx, inSide + (side < 0 ? -0.6 : 0.6), 'Ev');   // kayıt/ev işlevi için iç nokta
    homeExtras(p, living, walls, col, rnd);
  }
  p.light((living.x0 + living.x1) / 2, CEIL - 0.3, (living.z0 + living.z1) / 2, 0xfff1d6, 10, 10);
  p.light((bed.x0 + bed.x1) / 2, CEIL - 0.3, (bed.z0 + bed.z1) / 2, 0xffe2b0, 8, 8);
  };
  return { gaps, furnish };
}

function homeExtras(p, living, walls, col, rnd) {
  // Buzdolabı noktası ve barfiks demiri
  const fr = p.solids.slice().reverse().find((s) => s.item === 'fridge');
  if (fr) { p.lastItem = fr; p.spotNearLast('fridge', 'Buzdolabı', null); }
  if (p.scatter(living, 'pullbar', walls, col({ a: 0xb8c0c8 }), rnd, 24)) p.spotNearLast('pullup', 'Barfiks', null, 0.9);
  const tv = p.solids.slice().reverse().find((s) => s.item === 'tv');
  if (tv) { p.lastItem = tv; p.spotNearLast('tv', 'Televizyon', null, 1.4); }
}
