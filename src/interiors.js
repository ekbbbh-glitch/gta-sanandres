// İç mekân dağıtıcı: bina + kat → plan (önbellekli, doğrulanmış)
import { clamp, mulberry32 } from './config.js';
import { validatePlan } from './plan.js';
import { planLobby, planFloor } from './floors.js';
import { planGym, planGrocery, planRestaurant } from './shops.js';

export { INT_X, INT_Z, CEIL, PlanMap } from './plan.js';

export const SHOP_KINDS = ['grocery', 'gym', 'burger', 'doner', 'cafe'];
export const HOME_FLOOR = 3;
export const HOME_UNIT = { side: -1, idx: 1 };          // güney sıra, 2. daire → "3B"
export const HOME_LABEL = `${HOME_FLOOR}B`;

export function floorsOf(b) {
  if (SHOP_KINDS.includes(b.kind)) return 1;
  return clamp(Math.round(b.h / 4), 2, 24);
}

const cache = new Map();

function build(b, floor, attempt) {
  const rnd = mulberry32(b.id * 7919 + floor * 131 + attempt * 17 + 5);
  const n = floorsOf(b);
  if (b.kind === 'gym') return planGym(b, rnd);
  if (b.kind === 'grocery') return planGrocery(b, rnd);
  if (b.kind === 'burger' || b.kind === 'doner' || b.kind === 'cafe') return planRestaurant(b, rnd, b.kind);
  if (floor === 0) return planLobby(b, rnd, n);
  const opts = { bare: attempt >= 6 };
  if (b.kind === 'home' && floor === HOME_FLOOR) opts.homeUnit = HOME_UNIT;
  return planFloor(b, floor, n, rnd, opts);
}

// Her çağrıda aynı bina/kat aynı planı verir. Yürünemez bir plan çıkarsa başka tohum denenir.
export function getPlan(b, floor) {
  const key = b.id * 100 + floor;
  if (cache.has(key)) return cache.get(key);
  let plan = null, last = null;
  for (let a = 0; a < 8; a++) {
    plan = build(b, floor, a);
    last = validatePlan(plan);
    if (last.ok) break;
  }
  plan.valid = last.ok;
  plan.floor = floor;
  plan.bid = b.id;
  cache.set(key, plan);
  return plan;
}

export function homeInfo(city) {
  const s = city.specials.find((x) => x.kind === 'home');
  return s ? { bid: s.bid, floor: HOME_FLOOR, label: HOME_LABEL, name: s.name } : null;
}

export function clearPlanCache() { cache.clear(); }
