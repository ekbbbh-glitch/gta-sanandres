// Trafik yöneticisi: yapay zekâ araçları, park halindeki araçlar, polis ve yayalar
import * as THREE from 'three';
import { CarAI, PedAI } from './ai.js';
import { VehicleBody, resolveVehicles } from './physics.js';
import { createCarMesh, syncCarMesh, createHumanMesh, animateHuman, CAR_COLORS } from './models.js';
import { C, R, N, LIM, rand, randInt, pick } from './config.js';

const PARKED_TYPES = ['sedan', 'sedan', 'sedan', 'sport', 'van', 'taxi'];
const TRAFFIC_TYPES = ['sedan', 'sedan', 'sedan', 'taxi', 'van', 'sport'];

export class Traffic {
  constructor(scene, map) {
    this.scene = scene;
    this.map = map;
    this.vehicles = [];   // { body, mesh, ai }
    this.bodies = [];     // AI algılama için gövde listesi
    this.peds = [];       // PedAI (+ .mesh)
    this.avoid = [];      // araçların kaçınacağı yayalar (+ oyuncu)
    this.tmp = { dx: 0, dz: 0, hit: false };
    this.time = 0;
    this.onImpact = null;      // (a, b, şiddet)
    this.onPedKilled = null;   // (ped, vehicleBody)
  }

  // ---------- Araç ekleme / çıkarma ----------
  _add(type, kind, color) {
    const body = new VehicleBody(type);
    body.kind = kind;
    const mesh = createCarMesh(type, color ?? pick(CAR_COLORS));
    this.scene.add(mesh);
    const entry = { body, mesh, ai: null };
    this.vehicles.push(entry);
    this.bodies.push(body);
    return entry;
  }

  remove(entry) {
    this.scene.remove(entry.mesh);
    const i = this.vehicles.indexOf(entry);
    if (i >= 0) this.vehicles.splice(i, 1);
    const j = this.bodies.indexOf(entry.body);
    if (j >= 0) this.bodies.splice(j, 1);
  }

  addTraffic(player) {
    const e = this._add(pick(TRAFFIC_TYPES), 'ai');
    e.ai = new CarAI(e.body, { cruise: rand(10, 17) });
    if (!e.ai.placeRandom(player, 25, 260, this.bodies)) { this.remove(e); return null; }
    return e;
  }

  addPolice(player, minD = 90, maxD = 180) {
    const e = this._add('police', 'police');
    e.ai = new CarAI(e.body, { chase: false, cruise: 17 });
    e.ai.cruiseBase = 17;
    if (!e.ai.placeRandom(player, minD, maxD, this.bodies)) { this.remove(e); return null; }
    return e;
  }

  addParked(count) {
    let placed = 0, tries = 0;
    while (placed < count && tries++ < count * 20) {
      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const k = randInt(-N, N);
      const side = Math.random() < 0.5 ? 1 : -1;
      const a = rand(-LIM + 20, LIM - 20);
      const m = ((a % C) + C) % C;
      if (m < 16 || m > C - 16) continue;           // kavşaktan uzak
      const p = k * C + side * 7.3;
      const x = axis === 'x' ? a : p, z = axis === 'x' ? p : a;
      if (this.bodies.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 36)) continue;
      const e = this._add(pick(PARKED_TYPES), 'parked');
      e.body.x = x; e.body.z = z;
      e.body.heading = axis === 'x' ? (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2) : (Math.random() < 0.5 ? 0 : Math.PI);
      syncCarMesh(e.mesh, e.body, 0);
      placed++;
    }
  }

  addPeds(count, player) {
    for (let i = 0; i < count; i++) {
      const p = new PedAI();
      if (!p.placeRandom(player, 8, 220)) continue;
      p.mesh = createHumanMesh();
      this.scene.add(p.mesh);
      this.peds.push(p);
      this.avoid.push(p);
    }
  }

  // ---------- Oyuncu etkileşimi ----------
  nearestVehicle(x, z, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.vehicles) {
      if (e.body.kind === 'player') continue;
      const d = (e.body.x - x) ** 2 + (e.body.z - z) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  claim(entry) {            // oyuncu araca bindi
    entry.ai = null;
    entry.body.kind = 'player';
    entry.body.input = { throttle: 0, steer: 0, handbrake: false };
    return entry;
  }

  release(entry) {          // oyuncu araçtan indi
    entry.body.kind = 'parked';
    entry.body.input = { throttle: 0, steer: 0, handbrake: true };
  }

  copBodies() { return this.vehicles.filter((e) => e.body.kind === 'police').map((e) => e.body); }

  nearestPed(x, z, maxD, fx, fz) {
    let best = null, bd = maxD * maxD;
    for (const p of this.peds) {
      if (p.dead) continue;
      const dx = p.x - x, dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d >= bd) continue;
      if (fx !== undefined && dx * fx + dz * fz < 0) continue; // arkada kalanı sayma
      bd = d; best = p;
    }
    return best;
  }

  // ---------- Güncelleme ----------
  // ctx: { player:{x,z}, wanted, dtSteps }
  update(dt, ctx) {
    this.time += dt;
    const player = ctx.player;
    const wanted = ctx.wanted;

    // Polis sayısı
    const want = Math.max(2, wanted * 2);
    let cops = this.vehicles.filter((e) => e.body.kind === 'police');
    if (cops.length < want && this.time % 0.5 < dt) this.addPolice(player, wanted > 0 ? 70 : 120, wanted > 0 ? 160 : 220);

    // Araç zekâsı
    for (let i = 0; i < this.vehicles.length; i++) {
      const e = this.vehicles[i];
      const b = e.body;
      if (e.ai) {
        if (b.kind === 'police') {
          const chase = wanted > 0 && !b.wrecked;
          e.ai.chase = chase;
          e.ai.cruise = chase ? 24 + wanted * 3 : 15;
        }
        const inp = e.ai.think(dt, { target: player, bodies: this.bodies, peds: this.avoid });
        b.step(dt, inp, this.map);
        // Çok uzaklaşan / sıkışan araçları yeniden yerleştir
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (b.kind === 'police') {
          if (d > 320 || e.ai.needsRespawn) {
            if (cops.length > want || d > 320) {
              if (!e.ai.placeRandom(player, 90, 200, this.bodies)) e.ai.needsRespawn = false;
            } else e.ai.needsRespawn = false;
          } else if (wanted === 0 && cops.length > want && d > 110) {
            this.remove(e); i--; cops = cops.filter((c) => c !== e);
            continue;
          }
          if (b.wrecked && d > 60) { this.remove(e); i--; continue; }
        } else {
          if (b.wrecked && d > 50) {
            this.remove(e); i--;
            this.addTraffic(player);
            continue;
          }
          if (d > 280 || e.ai.needsRespawn) e.ai.placeRandom(player, 110, 250, this.bodies);
        }
      } else if (b.kind === 'parked' && b.moving) {
        b.input.throttle = 0; b.input.handbrake = true;
        b.step(dt, b.input, this.map);
      }
    }

    resolveVehicles(this.bodies, this.onImpact);

    // Yayalar
    for (const p of this.peds) {
      p.step(dt, this.map, this.tmp);
      const dp = Math.hypot(p.x - player.x, p.z - player.z);
      if (dp > 240 || (p.dead && p.deadTime > 10 && dp > 25)) {
        p.placeRandom(player, 70, 200);
        p.mesh.rotation.x = 0;
      }
      p.mesh.position.set(p.x, p.dead ? 0.2 : 0.25, p.z);
      if (p.dead) { p.mesh.rotation.x = -Math.PI / 2; }
      else { p.mesh.rotation.y = p.heading; animateHuman(p.mesh, p.phase, 1); }
    }

    // Araç - yaya çarpışması
    for (const e of this.vehicles) {
      const b = e.body;
      if (Math.abs(b.speed) < 3.5) continue;
      const cs = b.circles();
      for (const p of this.peds) {
        if (p.dead) continue;
        for (let c = 0; c < 2; c++) {
          const dx = p.x - cs[c].x, dz = p.z - cs[c].z;
          const rr = cs[c].r + 0.35;
          if (dx * dx + dz * dz < rr * rr) {
            p.dead = true; p.deadTime = 0;
            if (this.onPedKilled) this.onPedKilled(p, b);
            break;
          }
        }
      }
    }

    // Mesh senkronu
    for (const e of this.vehicles) syncCarMesh(e.mesh, e.body, this.time);
  }
}
