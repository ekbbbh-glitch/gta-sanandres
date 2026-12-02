// Trafik, polis ve yaya yapay zekâsı (three.js'e bağımlı değil)
import { C, N, LIM, clamp, rand, randInt, pick, angleDiff, laneOff } from './config.js';

const SIDE = 11; // kaldırım hattının yol eksenine uzaklığı

// Sonraki kavşağı ve manevrayı seçer (düz / sola / sağa)
function choosePlan(axis, k, dir, nextIdx, goal) {
  const m = nextIdx;
  const opts = [];
  if (Math.abs(m + dir) <= N) opts.push({ turn: false, d2: 0, w: 3 });
  for (const d2 of [1, -1]) {
    if (Math.abs(k + d2) <= N) opts.push({ turn: true, d2, w: 1 });
  }
  if (!opts.length) return { turn: false, d2: 0 };
  if (goal && Math.random() < 0.85) {
    let best = null, bestD = Infinity;
    for (const o of opts) {
      let px, pz;
      if (axis === 'x') {
        px = o.turn ? m * C : (m + dir) * C;
        pz = o.turn ? (k + o.d2) * C : k * C;
      } else {
        pz = o.turn ? m * C : (m + dir) * C;
        px = o.turn ? (k + o.d2) * C : k * C;
      }
      const d = Math.hypot(px - goal.x, pz - goal.z);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  let total = 0;
  for (const o of opts) total += o.w;
  let r = Math.random() * total;
  for (const o of opts) { r -= o.w; if (r <= 0) return o; }
  return opts[0];
}

function nextIndex(a, dir) {
  return dir > 0 ? Math.floor(a / C) + 1 : Math.ceil(a / C) - 1;
}

export class CarAI {
  constructor(body, { chase = false, cruise = rand(11, 17) } = {}) {
    this.body = body;
    this.chase = chase;
    this.cruise = cruise;
    this.axis = 'x'; this.k = 0; this.dir = 1; this.nextIdx = 1;
    this.plan = { turn: false, d2: 0 };
    this.stuck = 0;
    this.recover = 0;
    this.recoverSteer = 1;
    this.needsRespawn = false;
    this.turnTime = 0;
  }

  // Şerit üzerinde (oyuncudan minD..maxD uzakta) rastgele bir yere yerleştir
  placeRandom(player, minD, maxD, others) {
    const b = this.body;
    for (let tries = 0; tries < 60; tries++) {
      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const k = randInt(-N, N);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const a = rand(-LIM + 10, LIM - 10);
      const p = k * C + laneOff(axis, dir);
      const x = axis === 'x' ? a : p;
      const z = axis === 'x' ? p : a;
      const dp = Math.hypot(x - player.x, z - player.z);
      if (dp < minD || dp > maxD) continue;
      let ok = true;
      for (const o of others) {
        if (o === b) continue;
        if ((o.x - x) ** 2 + (o.z - z) ** 2 < 100) { ok = false; break; }
      }
      if (!ok) continue;
      this.axis = axis; this.k = k; this.dir = dir;
      this.nextIdx = nextIndex(a, dir);
      this.plan = choosePlan(axis, k, dir, this.nextIdx, this.chase ? player : null);
      b.x = x; b.z = z;
      b.heading = axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      b.speed = this.cruise * 0.6;
      b.vx = Math.sin(b.heading) * b.speed;
      b.vz = Math.cos(b.heading) * b.speed;
      b.steerAngle = 0;
      this.stuck = 0; this.recover = 0; this.needsRespawn = false; this.turnTime = 0;
      return true;
    }
    return false;
  }

  // ctx: { target:{x,z}, bodies:[], peds:[] }
  think(dt, ctx) {
    const b = this.body;
    const inp = b.input;
    inp.handbrake = false;
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
    const tp = ctx.target;
    const dToP = Math.hypot(tp.x - b.x, tp.z - b.z);
    const direct = this.chase && dToP < 45;

    let tx, tz, vt;
    let s = 0; // kavşak merkezine kalan mesafe

    if (direct) {
      if (this.recover > 0) {
        this.recover -= dt;
        inp.throttle = -1;
        inp.steer = this.recoverSteer;
        return inp;
      }
      tx = tp.x; tz = tp.z;
      vt = Math.min(this.cruise * 1.4, 8 + dToP * 0.9);
      if (dToP < 8) vt = Math.max(vt, 14);
    } else {
      const a = this.axis === 'x' ? b.x : b.z;
      s = (this.nextIdx * C - a) * this.dir;
      const look = Math.max(8, Math.abs(b.speed) * 0.55);
      if (this.plan.turn && s < 10) {
        const nAxis = this.axis === 'x' ? 'z' : 'x';
        const nPerp = this.nextIdx * C + laneOff(nAxis, this.plan.d2);
        const nAlong = this.k * C + this.plan.d2 * 12;
        if (this.axis === 'x') { tx = nPerp; tz = nAlong; } else { tx = nAlong; tz = nPerp; }
      } else {
        const p0 = this.k * C + laneOff(this.axis, this.dir);
        const aa = a + this.dir * look;
        if (this.axis === 'x') { tx = aa; tz = p0; } else { tx = p0; tz = aa; }
      }
      vt = this.cruise;
      if (this.chase) vt = this.cruise * 1.2;
      if (this.plan.turn && s < 22) vt = Math.min(vt, 8);

      // Manevra tamamlandı mı? (merkezi geçti ya da araç yeni yöne döndü)
      let commit = s <= 0;
      if (this.plan.turn && s < 10) {
        this.turnTime += dt;
        const nh = this.axis === 'x'
          ? (this.plan.d2 > 0 ? 0 : Math.PI)
          : (this.plan.d2 > 0 ? Math.PI / 2 : -Math.PI / 2);
        if (Math.abs(angleDiff(nh, b.heading)) < 0.35 || this.turnTime > 6) commit = true;
      }

      // Kavşağa varıldı: manevrayı uygula
      if (commit) {
        this.turnTime = 0;
        if (this.plan.turn) {
          const oldK = this.k;
          this.axis = this.axis === 'x' ? 'z' : 'x';
          this.k = this.nextIdx;
          this.dir = this.plan.d2;
          this.nextIdx = oldK + this.plan.d2;
        } else {
          this.nextIdx += this.dir;
        }
        this.plan = choosePlan(this.axis, this.k, this.dir, this.nextIdx, this.chase ? tp : null);
      }

      // Önündeki engelleri algıla
      const rx = -Math.cos(b.heading), rz = Math.sin(b.heading);
      const bodies = ctx.bodies;
      for (let i = 0; i < bodies.length; i++) {
        const o = bodies[i];
        if (o === b) continue;
        const dx = o.x - b.x, dz = o.z - b.z;
        if (dx * dx + dz * dz > 400) continue;
        const f = dx * fx + dz * fz;
        if (f <= 0 || f > 18) continue;
        const lat = Math.abs(dx * rx + dz * rz);
        if (lat < 2.6) vt = Math.min(vt, Math.max(0, (f - 6) * 1.2));
      }
      const peds = ctx.peds;
      for (let i = 0; i < peds.length; i++) {
        const o = peds[i];
        if (o.dead) continue;
        const dx = o.x - b.x, dz = o.z - b.z;
        if (dx * dx + dz * dz > 225) continue;
        const f = dx * fx + dz * fz;
        if (f <= 0 || f > 11) continue;
        const lat = Math.abs(dx * rx + dz * rz);
        if (lat < 2.0) vt = Math.min(vt, Math.max(0, (f - 5) * 1.5));
      }
    }

    // Direksiyon: hedefe doğru
    const desired = Math.atan2(tx - b.x, tz - b.z);
    const err = angleDiff(desired, b.heading); // + = sola dönmeli
    inp.steer = clamp(-err * 1.8, -1, 1);
    inp.throttle = clamp((vt - b.speed) * 0.5, -1, 1);

    // Sıkışma tespiti
    if (Math.abs(b.speed) < 1.2 && vt > 3) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (direct) {
      if (this.stuck > 1.2) {
        this.recover = 1.2;
        this.recoverSteer = Math.random() < 0.5 ? 1 : -1;
        this.stuck = 0;
      }
    } else if (this.stuck > 8) {
      this.needsRespawn = true;
    }
    return inp;
  }
}

export class PedAI {
  constructor() {
    this.x = 0; this.z = 0; this.heading = 0;
    this.axis = 'x'; this.k = 0; this.dir = 1; this.nextIdx = 1; this.side = 1;
    this.plan = { turn: false, d2: 0 };
    this.speed = rand(1.1, 1.7);
    this.phase = rand(0, 6);
    this.dead = false;
    this.deadTime = 0;
    this.moving = true;
  }

  placeRandom(player, minD, maxD) {
    for (let tries = 0; tries < 40; tries++) {
      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const k = randInt(-N, N);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const side = Math.random() < 0.5 ? 1 : -1;
      const a = rand(-LIM + 10, LIM - 10);
      const p = k * C + side * SIDE;
      const x = axis === 'x' ? a : p;
      const z = axis === 'x' ? p : a;
      const dp = Math.hypot(x - player.x, z - player.z);
      if (dp < minD || dp > maxD) continue;
      this.x = x; this.z = z;
      this.axis = axis; this.k = k; this.dir = dir; this.side = side;
      this.nextIdx = nextIndex(a, dir);
      this.plan = choosePlan(axis, k, dir, this.nextIdx, null);
      this.dead = false; this.deadTime = 0;
      this.heading = axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      return true;
    }
    return false;
  }

  step(dt, city, tmp) {
    if (this.dead) { this.deadTime += dt; this.moving = false; return; }
    const a = this.axis === 'x' ? this.x : this.z;
    const s = (this.nextIdx * C - a) * this.dir;
    let tx, tz;
    if (this.plan.turn && s < 6) {
      const nAxis = this.axis === 'x' ? 'z' : 'x';
      const side2 = this.sideNext || (this.sideNext = Math.random() < 0.5 ? 1 : -1);
      const nPerp = this.nextIdx * C + side2 * SIDE;
      const nAlong = this.k * C + this.plan.d2 * 8;
      if (this.axis === 'x') { tx = nPerp; tz = nAlong; } else { tx = nAlong; tz = nPerp; }
      void nAxis;
    } else {
      const p0 = this.k * C + this.side * SIDE;
      const aa = a + this.dir * 5;
      if (this.axis === 'x') { tx = aa; tz = p0; } else { tx = p0; tz = aa; }
    }
    const reached = this.plan.turn
      ? (s < 6 && Math.hypot(tx - this.x, tz - this.z) < 1.2) || s < -8
      : s <= 0;
    if (reached) {
      if (this.plan.turn) {
        const oldK = this.k;
        this.axis = this.axis === 'x' ? 'z' : 'x';
        this.k = this.nextIdx;
        this.dir = this.plan.d2;
        this.side = this.sideNext || this.side;
        this.sideNext = 0;
        this.nextIdx = oldK + this.plan.d2;
      } else {
        this.nextIdx += this.dir;
      }
      this.plan = choosePlan(this.axis, this.k, this.dir, this.nextIdx, null);
    }
    const dx = tx - this.x, dz = tz - this.z;
    const d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(dx, dz);
    this.heading += angleDiff(want, this.heading) * Math.min(1, dt * 6);
    this.x += (dx / d) * this.speed * dt;
    this.z += (dz / d) * this.speed * dt;
    if (city) {
      city.push(this.x, this.z, 0.4, tmp);
      if (tmp.hit) { this.x += tmp.dx; this.z += tmp.dz; }
    }
    this.phase += this.speed * dt * 2.2;
    this.moving = true;
  }
}

export { pick };
