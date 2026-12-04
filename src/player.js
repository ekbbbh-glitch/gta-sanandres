// Oyuncu: yürüme, zıplama, yumruk, araç/helikopter, çatı, bina içi, antrenman animasyonu
import { createHumanMesh, animateHuman, applyBody, setLook } from './models.js';
import { C, R, LIM, clamp, angleDiff } from './config.js';
import { derived, sprint, rest } from './body.js';
import { HeliBody, surfaceAt } from './helicopter.js';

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
    this.heli = null;          // { body, mesh }
    this.roof = null;          // { bid, y, rect:{x0,x1,z0,z1}, hatch }
    this.exercise = null;      // { kind, t }
    this.punchT = 0;
    this.hurtT = 0;
    this.phase = 0;
    this.amount = 0;
    this.tmp = { dx: 0, dz: 0, hit: false };
    this.mesh = createHumanMesh({ shirt: 0xff2fa0, pants: 0x1b1b2a, skin: 0xe0ac69, hair: 0x2a1a10, own: true });
    g.scene.add(this.mesh);
    this.avoid = { x, z, dead: false };   // araçlar oyuncudan kaçınsın
    g.traffic.avoid.push(this.avoid);
  }

  get px() { return this.heli ? this.heli.body.x : this.veh ? this.veh.body.x : this.x; }
  get pz() { return this.heli ? this.heli.body.z : this.veh ? this.veh.body.z : this.z; }
  get py() { return this.heli ? this.heli.body.y : this.y; }
  get speed() { return this.heli ? Math.abs(this.heli.body.fwd) : this.veh ? Math.abs(this.veh.body.speed) : Math.hypot(this.vx, this.vz); }

  // Karede bir kez: tek seferlik eylemler
  actions() {
    const g = this.g, inp = g.input;
    if (inp.hit('KeyF')) { const a = g.contextAction(); if (a) a.run(); }
    if (inp.hit('KeyG') && g.inside) g.stairsDown();
    if (inp.hit('KeyH') && this.veh) g.audio.horn();
    if (inp.clicked && !this.veh && !this.heli && this.punchT <= 0 && !this.exercise) this.punch();
  }

  // ---------- Araç ----------
  enterVehicle(e) {
    const g = this.g;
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
    if (Math.abs(b.speed) > 9) return;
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

  // ---------- Helikopter ----------
  enterHeli(e) {
    this.heli = e;
    e.body.on = true;
    this.roof = null;
    this.vx = this.vz = 0;
    this.g.audio.door();
  }

  exitHeli() {
    const g = this.g, b = this.heli.body;
    if (!b.onGround || Math.abs(b.fwd) > 3) return;
    const rx = -Math.cos(b.heading), rz = Math.sin(b.heading);
    let x = b.x + rx * 3.8, z = b.z + rz * 3.8;
    const roof = g.roofAt(b.x, b.z, b.y);
    if (!roof && g.surface(b.x, b.z, b.y) > 0.3) { g.hud.toast('Buraya inemezsin: yalnızca helipadlerde in', '#ff7a5a'); return; }
    if (roof) {
      x = clamp(x, roof.rect.x0 + 1, roof.rect.x1 - 1); z = clamp(z, roof.rect.z0 + 1, roof.rect.z1 - 1);
      this.roof = roof; this.y = roof.y;
    } else { this.roof = null; this.y = groundAt(x, z); }
    this.x = x; this.z = z;
    b.on = false; b.input = { fwd: 0, yaw: 0, lift: 0 };
    this.heli = null;
    this.vx = this.vz = 0;
    g.audio.door();
  }

  punch() {
    const g = this.g;
    this.punchT = 0.42;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const p = g.inside ? null : g.traffic.nearestPed(this.x, this.z, 1.9, fx, fz);
    g.audio.punch();
    if (p) {
      p.dead = true; p.deadTime = 0;
      g.audio.crash(2);
      g.addMoney(5 + Math.floor(Math.random() * 36));
      g.addHeat(0.55, 'Saldırı!');
    }
  }

  // ---------- Her alt adım ----------
  step(dt, camYaw) {
    this.punchT = Math.max(0, this.punchT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.exercise) { this.exercise.t += dt; this.vx = this.vz = 0; }
    else if (this.heli) this._fly(dt);
    else if (this.veh) this._drive(dt);
    else this._walk(dt, camYaw);
    this.avoid.x = this.px; this.avoid.z = this.pz;
  }

  _drive(dt) {
    const g = this.g, inp = g.input, b = this.veh.body;
    const i = b.input;
    i.throttle = clamp(inp.axis('KeyS', 'KeyW') + inp.axis('ArrowDown', 'ArrowUp'), -1, 1);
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

  _fly(dt) {
    const g = this.g, inp = g.input, b = this.heli.body;
    b.input.fwd = clamp(inp.axis('KeyS', 'KeyW') + inp.axis('ArrowDown', 'ArrowUp'), -1, 1);
    b.input.yaw = inp.axis('KeyA', 'KeyD');
    b.input.lift = (inp.down('Space') ? 1 : 0) - (inp.down('ShiftLeft') || inp.down('ShiftRight') ? 1 : 0);
    b.step(dt, b.input, g.map, g.surface);
    this.x = b.x; this.z = b.z; this.y = b.y;
    if (b.wrecked) {
      const roof = g.roofAt(b.x, b.z, b.y);
      b.on = false; this.heli = null;
      this.roof = roof || null;
      this.y = roof ? roof.y : groundAt(b.x, b.z);
      this.damage(60);
      g.hud.toast('Helikopter düştü!', '#ff7a5a');
    }
  }

  _walk(dt, camYaw) {
    const g = this.g, inp = g.input, map = g.activeMap;
    const body = g.body, d = derived(body);
    const mx = inp.axis('KeyA', 'KeyD'), mz = inp.axis('KeyS', 'KeyW');
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let dx = fx * mz - Math.cos(camYaw) * mx;
    let dz = fz * mz + Math.sin(camYaw) * mx;
    const len = Math.hypot(dx, dz);
    const wantRun = (inp.down('ShiftLeft') || inp.down('ShiftRight')) && len > 0.01;
    const run = wantRun && body.stamina > 0.02;
    let target = 0;
    if (len > 0.01) { dx /= len; dz /= len; target = run ? RUN * d.runMult : WALK * (0.9 + d.runMult * 0.1); }
    if (run) sprint(body, dt); else rest(body, dt, len > 0.01);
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

    // Zemin yüksekliği (yol / kaldırım / çatı / bina içi)
    const gy = g.inside ? 0 : this.roof ? this.roof.y : groundAt(this.x, this.z);
    if (this.y <= gy + 0.01 && this.vy <= 0 && inp.down('Space')) this.vy = 6.4;
    this.vy -= 18 * dt;
    this.y += this.vy * dt;
    if (this.y < gy) { this.y = gy; this.vy = 0; }

    if (this.roof) {
      // Çatıda: bina sınırları içinde kal, çatı kapısı bloğundan geç
      const r = this.roof.rect;
      this.x = clamp(this.x, r.x0 + 0.8, r.x1 - 0.8); this.z = clamp(this.z, r.z0 + 0.8, r.z1 - 0.8);
      const h = this.roof.hatch, hh = 1.7 + 0.42;
      const qx = clamp(this.x, h.x - 1.6, h.x + 1.6), qz = clamp(this.z, h.z - 1.6, h.z + 1.6);
      const ex = this.x - qx, ez = this.z - qz, dd = Math.hypot(ex, ez);
      if (dd < 0.42 && this.y < this.roof.y + 3) {
        if (dd > 1e-4) { this.x = qx + (ex / dd) * 0.42; this.z = qz + (ez / dd) * 0.42; }
        else this.x = h.x - hh;
      }
      return;
    }

    // Binalara / duvarlara çarpma
    map.push(this.x, this.z, 0.42, this.tmp);
    if (this.tmp.hit) { this.x += this.tmp.dx; this.z += this.tmp.dz; }
    if (g.inside) return;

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
        const dd = Math.sqrt(d2) || 0.01;
        this.x += (ex / dd) * (rr - dd);
        this.z += (ez / dd) * (rr - dd);
        const rel = Math.abs(b.speed);
        if (rel > 4.5 && this.hurtT <= 0) {
          this.damage((rel - 3) * 3.5);
          this.vx += (ex / dd) * rel * 0.5;
          this.vz += (ez / dd) * rel * 0.5;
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

  // ---------- Mesh ----------
  setLook(look) { setLook(this.mesh, look); }
  refreshBody() { applyBody(this.mesh, derived(this.g.body)); }

  updateMesh(dt) {
    const m = this.mesh;
    m.visible = !this.veh && !this.heli;
    if (!m.visible) return;
    m.position.set(this.x, this.y, this.z);
    m.rotation.set(0, this.heading, 0);
    animateHuman(m, this.phase, this.amount);
    const u = m.userData;
    if (this.exercise) {
      const t = this.exercise.t, k = this.exercise.kind;
      const s = Math.sin(t * 3.2), a = Math.abs(s);
      if (k === 'pullup' || k === 'dip' || k === 'monkey') {
        m.position.y = this.y + 0.35 + 0.4 * a;
        u.armL.rotation.x = u.armR.rotation.x = -Math.PI * 0.95 + a * 0.5;
        u.legL.rotation.x = u.legR.rotation.x = 0.2;
      } else if (k === 'pushup') {
        m.rotation.x = -1.35; m.position.y = this.y + 0.2 + 0.12 * a;
        u.armL.rotation.x = u.armR.rotation.x = 1.4 - a * 0.9;
      } else if (k === 'bench') {
        m.rotation.x = -Math.PI / 2; m.position.y = this.y + 0.62;
        u.armL.rotation.x = u.armR.rotation.x = -1.6 + a * 0.7;
      } else if (k === 'treadmill') {
        animateHuman(m, t * 9, 1);
      } else if (k === 'swing') {
        m.position.y = this.y + 0.55 + 0.1 * s; m.rotation.x = 0.25 * s;
        u.legL.rotation.x = u.legR.rotation.x = -1.2;
        u.armL.rotation.x = u.armR.rotation.x = -0.9;
      } else {          // dambıl, squat
        m.position.y = this.y - 0.3 * a;
        u.armL.rotation.x = u.armR.rotation.x = -1.2 + a * 0.8;
        u.legL.rotation.x = u.legR.rotation.x = a * 0.5;
      }
    } else if (this.punchT > 0) {
      const t = 1 - this.punchT / 0.42;
      u.armR.rotation.x = -Math.sin(t * Math.PI) * 1.9;
    }
  }

  // Işınlama: mod bayraklarını sıfırla
  placeAt(x, z, y) {
    this.x = x; this.z = z; this.y = y;
    this.vx = this.vz = this.vy = 0;
    this.exercise = null;
  }

  respawn(x, z) {
    if (this.veh) { this.g.traffic.release(this.veh); this.veh = null; }
    if (this.heli) { this.heli.body.on = false; this.heli = null; }
    this.roof = null;
    this.placeAt(x, z, groundAt(x, z));
    this.hp = 100;
    this.punchT = 0;
  }
}

export { HeliBody, surfaceAt };
