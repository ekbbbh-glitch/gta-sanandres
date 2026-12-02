// Mantık testi: trafik şeritte kalıyor mu, binalara giriyor mu, sıkışıyor mu?
import { generateCity, CityMap } from '../src/citydata.js';
import { VehicleBody, resolveVehicles } from '../src/physics.js';
import { CarAI, PedAI } from '../src/ai.js';
import { N, C, LIM } from '../src/config.js';

const city = generateCity();
const map = new CityMap(city);
const player = { x: 0, z: 0 };
const bodies = [];
const ais = [];
for (let i = 0; i < 50; i++) {
  const b = new VehicleBody(i % 7 === 0 ? 'van' : 'sedan');
  b.kind = 'ai';
  const ai = new CarAI(b);
  if (!ai.placeRandom(player, 20, 500, bodies)) throw new Error('yerleştirilemedi');
  bodies.push(b); ais.push(ai);
}
const peds = [];
for (let i = 0; i < 40; i++) { const p = new PedAI(); p.placeRandom(player, 0, 600); peds.push(p); }

const tmp = { dx: 0, dz: 0, hit: false };
let wallHits = 0, respawns = 0, offRoad = 0, steps = 0, pedInBuilding = 0;
const dt = 1 / 60;
let speedSum = 0;
for (let t = 0; t < 60 * 180; t++) {
  const ctx = { target: player, bodies, peds };
  for (const ai of ais) {
    const inp = ai.think(dt, ctx);
    ai.body.step(dt, inp, map);
    if (ai.body.impact > 3) wallHits++;
    if (ai.needsRespawn) { respawns++; ai.placeRandom(player, 20, 500, bodies); }
    steps++;
    speedSum += ai.body.speed;
  }
  resolveVehicles(bodies, null);
  for (const p of peds) {
    p.step(dt, map, tmp);
    if (t % 60 === 0) {
      map.push(p.x, p.z, 0.2, tmp);
      if (tmp.hit) pedInBuilding++;
    }
  }
  if (t % 600 === 0) {
    for (const b of bodies) {
      // yol üzerinde mi? (x veya z yol bandında)
      const onX = Math.abs(((b.z % C) + C * 1.5) % C - C / 2) > 0; // yer tutucu
      void onX;
      const rx = ((b.x + LIM) % C + C) % C, rz = ((b.z + LIM) % C + C) % C;
      const nearRoadX = Math.min(rx, C - rx) < 9.5, nearRoadZ = Math.min(rz, C - rz) < 9.5;
      if (!nearRoadX && !nearRoadZ) offRoad++;
    }
  }
}
console.log(JSON.stringify({
  simSeconds: 180, vehicles: bodies.length,
  wallHits, respawns, offRoadSamples: offRoad,
  avgSpeed: +(speedSum / steps).toFixed(2),
  pedInBuildingSamples: pedInBuilding,
  wrecked: bodies.filter(b => b.wrecked).length,
}, null, 2));
