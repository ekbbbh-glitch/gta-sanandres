// Polis kovalamacası testi: polisler duran oyuncuya ulaşıyor mu?
import { generateCity, CityMap } from '../src/citydata.js';
import { VehicleBody, resolveVehicles } from '../src/physics.js';
import { CarAI } from '../src/ai.js';

const map = new CityMap(generateCity());
const player = { x: 80 + 4, z: 160 };       // yol kenarı
const bodies = [], cops = [];
for (let i = 0; i < 6; i++) {
  const b = new VehicleBody('police'); b.kind = 'police';
  const ai = new CarAI(b, { chase: true, cruise: 26 });
  ai.placeRandom(player, 120, 300, bodies);
  bodies.push(b); cops.push(ai);
}
const dt = 1 / 60;
let reached = new Set(), stuckEvents = 0, walls = 0, minD = cops.map(() => 1e9);
for (let t = 0; t < 60 * 90; t++) {
  for (let i = 0; i < cops.length; i++) {
    const ai = cops[i];
    const inp = ai.think(dt, { target: player, bodies, peds: [] });
    ai.body.step(dt, inp, map);
    if (ai.body.impact > 6) walls++;
    const d = Math.hypot(ai.body.x - player.x, ai.body.z - player.z);
    minD[i] = Math.min(minD[i], d);
    if (d < 8) reached.add(i);
  }
  resolveVehicles(bodies, null);
}
console.log(JSON.stringify({ reached: reached.size, of: cops.length, minD: minD.map(v => +v.toFixed(1)), walls }));
