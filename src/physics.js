// Araç fiziği (arcade tarzı) - three.js'e bağımlı değil
import { clamp } from './config.js';

export const VEHICLE_TYPES = {
  sedan:  { L: 4.4, W: 1.9,  H: 1.45, maxSpeed: 36, accel: 13, brake: 26, mass: 1.0 },
  taxi:   { L: 4.4, W: 1.9,  H: 1.45, maxSpeed: 38, accel: 14, brake: 27, mass: 1.0 },
  sport:  { L: 4.3, W: 1.95, H: 1.2,  maxSpeed: 52, accel: 22, brake: 32, mass: 0.9 },
  van:    { L: 5.4, W: 2.1,  H: 2.2,  maxSpeed: 28, accel: 9,  brake: 22, mass: 1.7 },
  police: { L: 4.6, W: 1.95, H: 1.45, maxSpeed: 46, accel: 20, brake: 30, mass: 1.1 },
};

const NULL_INPUT = { throttle: 0, steer: 0, handbrake: true };
const _tmp = { dx: 0, dz: 0, hit: false };

export class VehicleBody {
  constructor(type, x = 0, z = 0, heading = 0) {
    this.type = type;
    this.def = VEHICLE_TYPES[type];
    this.x = x; this.z = z; this.heading = heading;
    this.vx = 0; this.vz = 0;
    this.speed = 0;          // ileri yöndeki işaretli hız
    this.steerAngle = 0;     // + = sağa
    this.health = 100;
    this.wrecked = false;
    this.impact = 0;         // son adımdaki en büyük çarpma şiddeti
    this.kind = 'parked';    // 'player' | 'ai' | 'police' | 'parked'
    this.input = { throttle: 0, steer: 0, handbrake: false };
    this.wheelSpin = 0;
    this._c = [{ x: 0, z: 0, r: 0 }, { x: 0, z: 0, r: 0 }];
  }

  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }

  circles() {
    const o = this.def.L * 0.27;
    const r = this.def.W * 0.52;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const a = this._c[0], b = this._c[1];
    a.x = this.x + fx * o; a.z = this.z + fz * o; a.r = r;
    b.x = this.x - fx * o; b.z = this.z - fz * o; b.r = r;
    return this._c;
  }

  damage(amount) {
    if (this.wrecked || amount <= 0) return;
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0;
      this.wrecked = true;
    }
  }

  get moving() {
    return Math.abs(this.speed) > 0.02 || Math.abs(this.vx) > 0.02 || Math.abs(this.vz) > 0.02;
  }

  step(dt, inp, city) {
    const d = this.def;
    if (this.wrecked) inp = NULL_INPUT;
    this.impact = 0;

    // Boyuna hız
    const sp = this.speed;
    let acc = 0;
    if (inp.throttle > 0) {
      acc = inp.throttle * d.accel * (1 - clamp(sp / d.maxSpeed, 0, 1));
    } else if (inp.throttle < 0) {
      if (sp > 0.8) acc = inp.throttle * d.brake;
      else acc = inp.throttle * d.accel * 0.45 * (1 - clamp(-sp / (d.maxSpeed * 0.3), 0, 1));
    }
    acc -= sp * 0.12; // hava direnci
    this.speed += acc * dt;
    if (inp.throttle === 0 || inp.handbrake) {
      const fr = (inp.handbrake ? 20 : 2.5) * dt;
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), fr);
    }

    // Direksiyon (bisiklet modeli)
    const maxSteer = 0.62 / (1 + Math.abs(this.speed) / 14) + 0.06;
    const target = clamp(inp.steer, -1, 1) * maxSteer;
    this.steerAngle += (target - this.steerAngle) * (1 - Math.exp(-9 * dt));
    const wb = d.L * 0.62;
    const yaw = clamp((this.speed / wb) * Math.tan(this.steerAngle), -2.4, 2.4);
    this.heading -= yaw * dt;

    // Hız vektörü (kayma için gecikmeli)
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const grip = inp.handbrake ? 1.2 : 7.5;
    const k = 1 - Math.exp(-grip * dt);
    this.vx += (fx * this.speed - this.vx) * k;
    this.vz += (fz * this.speed - this.vz) * k;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.wheelSpin += this.speed * dt / 0.38;

    if (city) this._collideCity(city);
  }

  _collideCity(city) {
    let hit = false;
    for (let it = 0; it < 2; it++) {
      const cs = this.circles();
      let any = false;
      for (let c = 0; c < 2; c++) {
        city.push(cs[c].x, cs[c].z, cs[c].r, _tmp);
        if (!_tmp.hit) continue;
        any = true;
        this.x += _tmp.dx;
        this.z += _tmp.dz;
        const len = Math.hypot(_tmp.dx, _tmp.dz);
        if (len > 1e-6) {
          const nx = _tmp.dx / len, nz = _tmp.dz / len;
          const vn = this.vx * nx + this.vz * nz;
          if (vn < 0) {
            this.vx -= nx * vn * 1.25;
            this.vz -= nz * vn * 1.25;
            this.impact = Math.max(this.impact, -vn);
          }
        }
        // ikinci daire için güncel konum
        const cs2 = this.circles();
        cs[0] = cs2[0]; cs[1] = cs2[1];
      }
      if (!any) break;
      hit = true;
    }
    if (hit) {
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      this.speed = (this.vx * fx + this.vz * fz) * 0.9;
      if (this.impact > 7) this.damage((this.impact - 7) * 2.2);
    }
  }
}

// Araç - araç çarpışmaları. onImpact(a, b, şiddet) çağrılır.
export function resolveVehicles(list, onImpact) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const ddx = a.x - b.x, ddz = a.z - b.z;
      if (ddx * ddx + ddz * ddz > 64) continue;
      const ma = a.def.mass, mb = b.def.mass;
      for (let p = 0; p < 2; p++) {
        for (let q = 0; q < 2; q++) {
          const cp = a.circles()[p], cq = b.circles()[q];
          const dx = cp.x - cq.x, dz = cp.z - cq.z;
          const rr = cp.r + cq.r;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr) continue;
          const dist = Math.sqrt(d2) || 1e-4;
          const nx = dx / dist, nz = dz / dist;
          const over = rr - dist;
          a.x += nx * over * (mb / (ma + mb));
          a.z += nz * over * (mb / (ma + mb));
          b.x -= nx * over * (ma / (ma + mb));
          b.z -= nz * over * (ma / (ma + mb));
          const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (rv < 0) {
            const jimp = (-(1 + 0.3) * rv) / (1 / ma + 1 / mb);
            a.vx += (nx * jimp) / ma; a.vz += (nz * jimp) / ma;
            b.vx -= (nx * jimp) / mb; b.vz -= (nz * jimp) / mb;
            a.speed = a.vx * a.fx + a.vz * a.fz;
            b.speed = b.vx * b.fx + b.vz * b.fz;
            const imp = -rv;
            a.impact = Math.max(a.impact, imp);
            b.impact = Math.max(b.impact, imp);
            if (imp > 5) {
              a.damage((imp - 5) * 1.8 * (mb / ma));
              b.damage((imp - 5) * 1.8 * (ma / mb));
            }
            if (onImpact && imp > 2) onImpact(a, b, imp);
          }
        }
      }
    }
  }
}
