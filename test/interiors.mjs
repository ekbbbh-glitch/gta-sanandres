import { generateCity } from '../src/citydata.js';
import { getPlan, floorsOf, homeInfo, HOME_FLOOR } from '../src/interiors.js';
import { validatePlan, PlanMap } from '../src/plan.js';
let fails = 0;
const t = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fails++; };

const city = generateCity();
let plans = 0, invalid = [], t0 = Date.now();
const kinds = {};
const sigs = new Set();
for (const b of city.buildings) {
  const n = floorsOf(b);
  for (let f = 0; f < n; f++) {
    const p = getPlan(b, f);
    plans++;
    kinds[b.kind] = (kinds[b.kind] || 0) + 1;
    if (!p.valid) invalid.push(`${b.kind}#${b.id} kat ${f}: ${validatePlan(p).unreachable.map(s => s.kind).join(',')}`);
    sigs.add(`${p.w.toFixed(1)}x${p.d.toFixed(1)}:${p.solids.length}`);
  }
}
console.log(`  ${plans} plan, ${Date.now() - t0} ms, tür dağılımı`, JSON.stringify(kinds));
t(invalid.length === 0, `tüm planlar yürünebilir (geçersiz: ${invalid.length})`);
if (invalid.length) console.log('  ', invalid.slice(0, 8).join('\n   '));
t(sigs.size > plans * 0.5, `planlar birbirinden farklı (${sigs.size} farklı imza / ${plans})`);

// Spawn her planda serbest
let badSpawn = 0;
for (const b of city.buildings) for (let f = 0; f < floorsOf(b); f++) {
  const p = getPlan(b, f), m = new PlanMap(p, 0, 0), o = { dx: 0, dz: 0, hit: false };
  m.push(p.spawn.x, p.spawn.z, 0.42, o);
  if (o.hit && Math.hypot(o.dx, o.dz) > 0.01) badSpawn++;
}
t(badSpawn === 0, `başlangıç noktaları serbest (bozuk: ${badSpawn})`);

// Özel binalar doğru içeriğe sahip
const need = { gym: ['treadmill', 'bench', 'dumbbell', 'squat', 'counter', 'exit'], grocery: ['counter', 'exit'], burger: ['counter', 'exit'], doner: ['counter', 'exit'], cafe: ['counter', 'exit'] };
for (const sp of city.specials) {
  if (!need[sp.kind]) continue;
  const b = city.buildings[sp.bid], p = getPlan(b, 0), have = new Set(p.spots.map(s => s.kind));
  const miss = need[sp.kind].filter(k => !have.has(k));
  t(miss.length === 0, `${sp.name}: ${sp.kind} içeriği tam${miss.length ? ' (eksik: ' + miss.join(',') + ')' : ''}`);
}

// Ev
const h = homeInfo(city), hb = city.buildings[h.bid], hp = getPlan(hb, HOME_FLOOR);
const hs = new Set(hp.spots.map(s => s.kind));
console.log('  ev noktaları:', [...hs].join(','));
for (const k of ['homeDoor', 'bed', 'fridge', 'elevator', 'stairs']) t(hs.has(k), `ev katında '${k}' var`);
t(floorsOf(hb) > HOME_FLOOR, `ev binası yeterince yüksek (${floorsOf(hb)} kat)`);

// Kule: üst katta çatı çıkışı
for (const p of city.helipads) {
  const b = city.buildings[p.bid], top = getPlan(b, floorsOf(b) - 1);
  t(top.spots.some(s => s.kind === 'stairs' && s.data.roof), `${p.name}: üst katta çatı merdiveni`);
}
// Asansör ve merdiven her kat ve lobide var
let missing = 0;
for (const b of city.buildings) {
  if (floorsOf(b) < 2) continue;
  for (let f = 0; f < floorsOf(b); f++) {
    const k = new Set(getPlan(b, f).spots.map(s => s.kind));
    if (!k.has('elevator') || !k.has('stairs')) missing++;
  }
}
t(missing === 0, `her katta asansör+merdiven var (eksik: ${missing})`);
process.exit(fails ? 1 : 0);
