// Oyuncu: yürüme, zıplama, yumruk, araca binme / inme, araç sürme, hasar
import { createHumanMesh, animateHuman } from './models.js';
import { C, R, N, LIM, clamp, angleDiff } from './config.js';

const WALK = 3.4, RUN = 7.2;

// Yol mu kaldırım mı? (yükseklik farkı için)
export function groundAt(x, z) {
  if (Math.abs(x) > LIM + R / 2 || Math.abs(z) > LIM + R / 2) return 0.25;
  const dx = Math.abs(x - Math.round(x / C) * C);
  const dz = Math.abs(z - Math.round(z / C) * C);
  return dx < R / 2 || dz < R / 2 ? 0 : 0.25;
}

export class Player {
  constructor(g, x, z) {
    this.g = g;
    this.x = x; this.z = z; this.y = groundAt(x, z); this.vy = 0;
    this.vx = 0; this.vz = 0;
    this.heading = 0;
    this.hp = 100;
    this.veh = null;           // { body, mesh, ai }
    this.punchT = 0;
    this.hurtT = 0;
    this.phase = 0;
    this.amount = 0;
    this.tmp = { dx: 0, dz: 0, hit: false };
    this.mesh = createHumanMesh({ shirt: 0xff2fa0, pants: 0x1b1b2a, skin: 0xe0ac69 });
    g.scene.add(this.mesh);
    this.avoid = { x, z, dead: false };   // araçlar oyuncudan kaçınsın
    g.traffic.avoid.push(this.avoid);
  }

  get px() { return this.veh ? this.veh.body.x : this.x; }
  get pz() { return this.veh ? this.veh.body.z : this.z; }
  get speed() { return this.veh ? Math.abs(this.veh.body.speed) : Math.hypot(this.vx, this.vz); }

  // Karede bir kez: tek seferlik eylemler
  actions() {
    const g = this.g, inp = g.input;
    if (inp.hit('KeyF')) this.toggleVehicle();
    if (inp.hit('KeyH') && this.veh) g.audio.horn();
    if (inp.clicked && !this.veh && this.punchT <= 0) this.punch();
  }

  toggleVehicle() {
    const g = this.g;
    if (this.veh) {
      if (Math.abs(this.veh.body.speed) > 9) return;
      this.exitVehicle();
      return;
    }
    const e = g.traffic.nearestVehicle(this.x, this.z, 3.8);
    if (!e || e.body.wrecked) return;
    const was = e.body.kind;
    g.traffic.claim(e);
    this.veh = e;
    this.vx = this.vz = 0;
    g.audio.door();
    if (was === 'police') g.addHeat(1.6, 'Polis aracı çaldın!');
    else if (was === 'ai') g.addHeat(0.55, 'Araç gasp!');
  }

  exitVehicle() {
    const g = this.g, b = this.veh.body;
    const rx = -Math.cos(b.heading), rz = Math.sin(b.heading);
    let ok = false;
    for (const side of [-1, 1]) {
      const x = b.x + rx * side * 2.3, z = b.z + rz * side * 2.3;
      g.map.push(x, z, 0.45, this.tmp);
      if (!this.tmp.hit) { this.x = x; this.z = z; ok = true; break; }
    }
    if (!ok) { this.x = b.x + rx * 2.3; this.z = b.z + rz * 2.3; }
    this.y = groundAt(this.x, this.z);
    this.heading = b.heading;
    g.traffic.release(this.veh);
    this.veh = null;
    this.vx = this.vz = 0;
    g.audio.door();
  }

  punch() {
    const g = this.g;
    this.punchT = 0.42;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const p = g.traffic.nearestPed(this.x, this.z, 1.9, fx, fz);
    g.audio.punch();
    if (p) {
      p.dead = true; p.deadTime = 0;
      g.audio.crash(2);
      g.money += 5 + Math.floor(Math.random() * 36);
      g.addHeat(0.55, 'Saldırı!');
    }
  }

  // Her alt adımda
  step(dt, camYaw) {
    this.punchT = Math.max(0, this.punchT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.veh) this._drive(dt); else this._walk(dt, camYaw);
    this.avoid.x = this.px; this.avoid.z = this.pz;
  }

  _drive(dt) {
    const g = this.g, inp = g.input, b = this.veh.body;
    const i = b.input;
    i.throttle = inp.axis('KeyS', 'KeyW') + inp.axis('ArrowDown', 'ArrowUp');
    i.throttle = clamp(i.throttle, -1, 1);
    i.steer = inp.axis('KeyA', 'KeyD');
    i.handbrake = inp.down('Space');
    b.step(dt, i, g.map);
    this.x = b.x; this.z = b.z; this.y = 0;
    if (b.wrecked) {
      this.exitVehicle();
      this.damage(40);
      g.hud.toast('Araç parçalandı!', '#ff7a5a');
    }
  }

  _walk(dt, camYaw) {
    const g = this.g, inp = g.input, map = g.map;
    const mx = inp.axis('KeyA', 'KeyD'), mz = inp.axis('KeyS', 'KeyW');
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let dx = fx * mz - Math.cos(camYaw) * mx;
    let dz = fz * mz + Math.sin(camYaw) * mx;
    const len = Math.hypot(dx, dz);
    const run = inp.down('ShiftLeft') || inp.down('ShiftRight');
    let target = 0;
    if (len > 0.01) { dx /= len; dz /= len; target = run ? RUN : WALK; }
    const k = 1 - Math.exp(-10 * dt);
    this.vx += (dx * target - this.vx) * k;
    this.vz += (dz * target - this.vz) * k;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const sp = Math.hypot(this.vx, this.vz);
    if (sp > 0.4) {
      const want = Math.atan2(this.vx, this.vz);
      this.heading += angleDiff(want, this.heading) * Math.min(1, dt * 14);
    }
    this.phase += sp * dt * 2.3;
    this.amount += ((sp > 0.3 ? Math.min(1, sp / 4) : 0) - this.amount) * Math.min(1, dt * 10);

    // Zıplama / yerçekimi
    const gy = groundAt(this.x, this.z);
    if (this.y <= gy + 0.01 && this.vy <= 0 && inp.down('Space')) this.vy = 6.4;
    this.vy -= 18 * dt;
    this.y += this.vy * dt;
    if (this.y < gy) { this.y = gy; this.vy = 0; }

    // Binalara çarpma
    map.push(this.x, this.z, 0.42, this.tmp);
    if (this.tmp.hit) { this.x += this.tmp.dx; this.z += this.tmp.dz; }

    // Araçlarla çarpışma
    const vs = g.traffic.vehicles;
    for (let v = 0; v < vs.length; v++) {
      const b = vs[v].body;
      const ddx = b.x - this.x, ddz = b.z - this.z;
      if (ddx * ddx + ddz * ddz > 36) continue;
      if (this.y > 1.4) continue;            // arabanın üstünden atla
      const cs = b.circles();
      for (let c = 0; c < 2; c++) {
        const ex = this.x - cs[c].x, ez = this.z - cs[c].z;
        const rr = cs[c].r + 0.4;
        const d2 = ex * ex + ez * ez;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.01;
        this.x += (ex / d) * (rr - d);
        this.z += (ez / d) * (rr - d);
        const rel = Math.abs(b.speed);
        if (rel > 4.5 && this.hurtT <= 0) {
          this.damage((rel - 3) * 3.5);
          this.vx += (ex / d) * rel * 0.5;
          this.vz += (ez / d) * rel * 0.5;
        }
      }
    }
  }

  damage(n) {
    if (this.hurtT > 0 && n < 30) return;
    this.hp = Math.max(0, this.hp - n);
    this.hurtT = 0.5;
    this.g.hud.flash(Math.min(0.6, 0.15 + n / 80));
    this.g.audio.punch();
  }

  // Mesh güncelle
  updateMesh(dt) {
    const m = this.mesh;
    m.visible = !this.veh;
    if (this.veh) return;
    m.position.set(this.x, this.y, this.z);
    m.rotation.y = this.heading;
    animateHuman(m, this.phase, this.amount);
    if (this.punchT > 0) {
      const t = 1 - this.punchT / 0.42;
      m.userData.armR.rotation.x = -Math.sin(t * Math.PI) * 1.9;
    }
  }

  respawn(x, z) {
    if (this.veh) { this.g.traffic.release(this.veh); this.veh = null; }
    this.x = x; this.z = z; this.y = groundAt(x, z);
    this.vx = this.vz = this.vy = 0;
    this.hp = 100;
    this.punchT = 0;
  }
}
