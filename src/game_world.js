// Oyun dünyası mantığı: bina içi, asansör/merdiven, çatı, helikopter, spor, yemek, uyku,
// karakter değiştirme, telefon/harita yardımcıları. Game sınıfına karıştırılır (Object.assign).
import { getPlan, floorsOf, PlanMap, INT_X, INT_Z, HOME_FLOOR, HOME_LABEL } from './interiors.js';
import { HeliBody, createHeliMesh, syncHeliMesh } from './helicopter.js';
import { createHumanMesh, applyBody, syncCarMesh } from './models.js';
import { groundAt } from './player.js';
import { CHAR_DEFS, OUTFITS } from './characters.js';
import { EQUIP, doRep, finishSet, eat, sleep as bodySleep, derived, bodyLabel } from './body.js';
import { FOODS, MENUS } from './items.js';
import { clearSave } from './save.js';
import { C, clamp } from './config.js';

const OUTFIT_NAMES = ['Varsayılan', 'Yeşil tişört', 'Turuncu tişört', 'Mavi tişört', 'Beyaz tişört', 'Siyah tişört', 'Kırmızı tişört'];
const SHOP_TITLES = { grocery: 'MARKET', gym: 'SPOR BARI', burger: 'BURGER', doner: 'DÖNERCİ', cafe: 'KAFE', home: 'BUZDOLABI' };
const TV_LINES = [
  'Haber: Şehirde trafik yoğun, polis sürücüleri uyarıyor.',
  'Spor: Demir Spor\'da bu hafta bedava deneme seansı.',
  'Hava durumu: Gece neon, gündüz güneşli. Hep aynı şehir.',
  'Reklam: "Dengeli beslen, düzenli spor yap. Ya da burger ye."',
];
const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

export const worldMethods = {
  // ---------- Geçiş efekti ----------
  transition(cb) {
    if (this._fade) { cb(); return; }
    this._fade = { phase: 'out', cb };
  },

  _updateFade(dt) {
    const f = this._fade;
    const el = this._fadeEl || (this._fadeEl = document.getElementById('fade'));
    if (!f) { if (this.fade !== 0) { this.fade = 0; if (el) el.style.opacity = 0; } return; }
    if (f.phase === 'out') {
      this.fade = Math.min(1, this.fade + dt / 0.22);
      if (this.fade >= 1) {
        try { f.cb(); } catch (e) { console.error(e); }
        f.phase = 'in'; f.hold = 0.12;
      }
    } else {
      f.hold -= dt;
      if (f.hold <= 0) this.fade = Math.max(0, this.fade - dt / 0.28);
      if (this.fade <= 0) this._fade = null;
    }
    if (el) el.style.opacity = this.fade;
  },

  _snapCamera() {
    const p = this.player, cam = this.camera;
    cam.position.set(p.x - Math.sin(this.camYaw) * 3, p.y + 1.8, p.z - Math.cos(this.camYaw) * 3);
  },

  // ---------- Yardımcılar ----------
  curBuilding() { return this.inside ? this.city.buildings[this.inside.bid] : null; },
  insideKind() { const b = this.curBuilding(); return b ? b.kind : null; },

  roofAt(x, z, y) {
    for (const r of this.roofs) {
      if (x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1 && y >= r.y - 0.4) return r;
    }
    return null;
  },

  homeOutPos() {
    const h = this.home;
    if (!h) return { x: 11, z: 11 };
    const d = this.city.buildings[h.bid].door;
    return { x: d.ix + d.nx * 1.2, z: d.iz + d.nz * 1.2 };
  },

  defaultPos(id) {
    const sp = this.city.specials;
    const doorOf = (s) => { const d = this.city.buildings[s.bid].door; return { x: d.ix + d.nx * 1.2, z: d.iz + d.nz * 1.2 }; };
    if (id === 'kemal') { const g = sp.find((s) => s.kind === 'gym'); if (g) return doorOf(g); }
    if (id === 'mira') { const p = this.city.helipads[0]; if (p) { const d = this.city.buildings[p.bid].door; return { x: d.ix + d.nx * 1.2, z: d.iz + d.nz * 1.2 }; } }
    return this.homeOutPos();
  },

  snapToRoad(x, z) {
    const rx = Math.round(x / C) * C, rz = Math.round(z / C) * C;
    if (Math.abs(x - rx) < Math.abs(z - rz)) return { x: rx + 7.3, z, axis: 'z' };
    return { x, z: rz + 7.3, axis: 'x' };
  },

  // ---------- Çatılar ve helikopterler ----------
  _spawnHelis() {
    this.roofs = this.city.helipads.map((p) => {
      const b = this.city.buildings[p.bid];
      return { bid: p.bid, y: p.y, rect: { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }, hatch: p.hatch };
    });
    this.helis = this.city.helipads.map((p, i) => {
      const mesh = createHeliMesh(i === 0 ? 0xe8e8ee : i === 1 ? 0x22e6ff : 0xffd23f, i === 0 ? 0xff2fa0 : 0x1b1b2a);
      this.scene.add(mesh);
      const body = new HeliBody(p.x, p.y, p.z, i * 1.2);
      syncHeliMesh(mesh, body, 0);
      return { body, mesh, pad: i, wreckT: 0 };
    });
  },

  _updateHelis(dt) {
    const idle = { fwd: 0, yaw: 0, lift: 0 };
    for (const h of this.helis) {
      const b = h.body;
      if (this.player.heli !== h) {
        if (!b.onGround || b.spool > 0.01 || b.wrecked) {
          b.input = idle; b.on = false;
          b.step(dt, idle, this.map, this.surface);
        }
        if (b.wrecked) {
          h.wreckT += dt;
          if (h.wreckT > 20) {        // yeniden doğ
            const p = this.city.helipads[h.pad];
            h.body = new HeliBody(p.x, p.y, p.z, 0); h.wreckT = 0;
          }
        }
      }
      syncHeliMesh(h.mesh, h.body, this.traffic.time);
      h.mesh.visible = true;
    }
  },

  // Oyuncu bir helikopterle i. helipadin üzerine indi mi?
  heliLandedAt(i) {
    const h = this.player.heli, p = this.city.helipads[i];
    if (!h || !p) return false;
    return h.body.onGround && Math.hypot(h.body.x - p.x, h.body.z - p.z) < p.r;
  },

  // ---------- Araçlar ----------
  spawnStoryCar(type, at) {
    const o = at || { x: this.pos.x, z: this.pos.z };
    const r = this.snapToRoad(o.x, o.z);
    const e = this.traffic._add(type || 'sedan', 'parked', 0xff2fa0);
    e.body.x = r.x; e.body.z = r.z;
    e.body.heading = r.axis === 'x' ? Math.PI / 2 : 0;
    syncCarMesh(e.mesh, e.body, 0);
    this.hud.toast('Araç yakında park halinde', '#7dff8a');
    this.storyCar = e;
    return e;
  },

  // ---------- Karakterler ----------
  applyLook(id) {
    const c = this.chars[id];
    const look = { ...CHAR_DEFS[id].look };
    const o = OUTFITS[c.outfit || 0];
    if (o != null) look.shirt = o;
    this.player.setLook(look);
  },

  _spawnIdleChars() {
    if (!this.idle) this.idle = {};
    for (const id of Object.keys(this.idle)) { this.scene.remove(this.idle[id]); }
    this.idle = {};
    for (const id of Object.keys(this.chars)) {
      const c = this.chars[id];
      if (id === this.activeChar || !c.unlocked) continue;
      const pos = c.pos || this.defaultPos(id);
      const look = { ...CHAR_DEFS[id].look };
      const o = OUTFITS[c.outfit || 0]; if (o != null) look.shirt = o;
      const m = createHumanMesh(look);
      applyBody(m, derived(c.body));
      m.position.set(pos.x, pos.roofBid !== undefined ? pos.y : groundAt(pos.x, pos.z), pos.z);
      m.rotation.y = 0.8;
      this.scene.add(m);
      this.idle[id] = m;
    }
  },

  unlockChar(id) {
    const c = this.chars[id];
    if (!c) return;
    c.unlocked = true;
    if (!c.pos && id !== this.activeChar) c.pos = this.defaultPos(id);
    this._spawnIdleChars();
  },

  switchChar(id) {
    const c = this.chars[id];
    if (!c || !c.unlocked || id === this.activeChar) return;
    if (this.player.heli) { this.hud.toast('Önce helikopterden in', '#ff7a5a'); return; }
    this.transition(() => {
      const old = this.activeChar;
      const p = this.player;
      if (p.veh) { this.traffic.release(p.veh); p.veh = null; }
      this.chars[old].pos = this._outPos();
      if (this.inside) this._leaveInterior();
      this.activeChar = id;
      this.applyLook(id);
      this.placePlayerAt(c.pos || this.defaultPos(id));
      c.pos = null;
      p.refreshBody();
      this._spawnIdleChars();
      this.camYaw = 0; this._snapCamera();
      this.hud.toast(`${CHAR_DEFS[id].name} olarak oynuyorsun`, '#22e6ff', 2.6);
      this.autosave();
    });
  },

  placePlayerAt(pos) {
    const p = this.player;
    let roof = null, y;
    if (pos.roofBid !== undefined) roof = this.roofs.find((r) => r.bid === pos.roofBid) || null;
    y = roof ? roof.y : groundAt(pos.x, pos.z);
    p.placeAt(pos.x, pos.z, y);
    p.roof = roof;
    if (!roof) {
      const o = { dx: 0, dz: 0, hit: false };
      for (let i = 0; i < 4; i++) { this.map.push(p.x, p.z, 0.5, o); if (!o.hit) break; p.x += o.dx; p.z += o.dz; }
    }
    p.avoid.x = p.x; p.avoid.z = p.z;
  },

  // ---------- Bina içi ----------
  _findFree(plan, x, z) {
    if (plan.freeCircle(x, z, 0.45)) return [x, z];
    for (let r = 0.4; r <= 3; r += 0.4) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (plan.freeCircle(px, pz, 0.45)) return [px, pz];
      }
    }
    return [plan.spawn.x, plan.spawn.z];
  },

  _showInterior(bid, floor, at, ret) {
    const b = this.city.buildings[bid];
    const plan = getPlan(b, floor);
    ret = ret || (this.inside ? this.inside.ret : null) || { x: 11, z: 11, nx: 0, nz: 1 };
    this.inside = { bid, floor, plan, ret };
    this.interiorMap = new PlanMap(plan);
    this.interior.show(plan);
    this.world.indoor = true;
    let x = plan.spawn.x, z = plan.spawn.z, h = plan.spawn.heading || 0;
    if (at && at !== 'door') {
      const kinds = Array.isArray(at) ? at : [at];
      const sp = kinds.map((k) => plan.spots.find((s) => s.kind === k)).find(Boolean);
      if (sp) { [x, z] = this._findFree(plan, sp.x, sp.z); h = Math.atan2(plan.spawn.x - x, plan.spawn.z - z) || h; }
    }
    const p = this.player;
    p.placeAt(INT_X + x, INT_Z + z, 0);
    p.roof = null; p.heading = h; this.camYaw = h;
    p.avoid.x = p.x; p.avoid.z = p.z;
    this._snapCamera();
    this.audio.door();
  },

  enterBuilding(bid) {
    const b = this.city.buildings[bid];
    const d = b.door;
    const p = this.player;
    this.transition(() => {
      p.roof = null;
      this._showInterior(bid, 0, 'door', { x: d.ix + d.nx * 1.0, z: d.iz + d.nz * 1.0, nx: d.nx, nz: d.nz });
      this.hud.toast(b.name || 'Bina', '#22e6ff');
    });
  },

  _leaveInterior() {
    const r = this.inside.ret;
    this.interior.hide();
    this.inside = null; this.interiorMap = null;
    this.world.indoor = false;
    this.player.heading = Math.atan2(r.nx || 0, r.nz || 1);
    this.placePlayerAt({ x: r.x, z: r.z });
    this.camYaw = this.player.heading; this._snapCamera();
    this.audio.door();
  },

  exitBuilding() { this.transition(() => this._leaveInterior()); },

  changeFloor(floor, via) {
    const bid = this.inside.bid;
    const n = floorsOf(this.city.buildings[bid]);
    floor = clamp(floor, 0, n - 1);
    this._showInterior(bid, floor, via === 'elevator' ? 'elevator' : 'stairs');
    this.hud.toast(floor === 0 ? 'Zemin kat' : `Kat ${floor}`, '#22e6ff', 1.6);
    this.audio.tone(via === 'elevator' ? 660 : 330, 0.12, 'sine', 0.1);
  },

  toRoof(bid) {
    const r = this.roofs.find((q) => q.bid === bid);
    if (!r) return;
    this.transition(() => {
      this.interior.hide();
      this.inside = null; this.interiorMap = null; this.world.indoor = false;
      const p = this.player;
      p.placeAt(r.hatch.x, r.hatch.z - 2.7, r.y);
      p.roof = r; p.heading = 0; this.camYaw = 0;
      this._snapCamera();
      this.hud.toast('Çatıdasın', '#22e6ff');
    });
  },

  fromRoof(r) {
    const b = this.city.buildings[r.bid];
    const n = floorsOf(b);
    this.transition(() => {
      const d = b.door;
      this.player.roof = null;
      this.inside = null;
      this._showInterior(r.bid, n - 1, 'stairs', { x: d.ix + d.nx * 1.0, z: d.iz + d.nz * 1.0, nx: d.nx, nz: d.nz });
    });
  },

  startAtHome() {
    const h = this.home;
    if (!h) return;
    const d = this.city.buildings[h.bid].door;
    this.player.roof = null;
    this._showInterior(h.bid, HOME_FLOOR, ['bed', 'home'], { x: d.ix + d.nx * 1.0, z: d.iz + d.nz * 1.0, nx: d.nx, nz: d.nz });
    this.hud.toast(`Evin: Site Apartmanı ${HOME_LABEL}`, '#a56bff', 3);
  },

  // ---------- Bağlam eylemi (F) ----------
  nearSpot(maxD = 1.7) {
    if (!this.inside) return null;
    const p = this.player, plan = this.inside.plan;
    const lx = p.x - INT_X, lz = p.z - INT_Z;
    let best = null, bd = maxD * maxD;
    for (const s of plan.spots) {
      if (s.kind === 'probe' || s.kind === 'aptDoor' || s.kind === 'homeDoor') continue;
      const d = dist2(s.x, s.z, lx, lz);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  },

  contextAction() {
    const g = this, p = this.player;
    if (p.exercise) return null;
    if (p.heli) {
      const b = p.heli.body;
      if (b.onGround && Math.abs(b.fwd) < 3) return { text: 'F — Helikopterden in', run: () => p.exitHeli() };
      return null;
    }
    if (p.veh) {
      if (Math.abs(p.veh.body.speed) < 9) return { text: 'F — Araçtan in', run: () => p.exitVehicle() };
      return null;
    }

    if (this.inside) {
      const s = this.nearSpot();
      return s ? this._spotAction(s) : null;
    }

    // Çatı: kapıdan in / helikopter
    if (p.roof) {
      const r = p.roof;
      if (dist2(p.x, p.z, r.hatch.x, r.hatch.z - 2.3) < 2.4 * 2.4) return { text: 'F — Merdivenle in', run: () => g.fromRoof(r) };
    }
    for (const h of this.helis) {
      const b = h.body;
      if (b.wrecked || Math.abs(p.y - b.y) > 3) continue;
      if (dist2(p.x, p.z, b.x, b.z) < 5 * 5) return { text: 'F — Helikoptere bin', run: () => p.enterHeli(h) };
    }
    if (p.roof) return null;

    // Park donanımı
    for (const park of this.city.parks) {
      if (!park.spots.length || p.x < park.x0 - 4 || p.x > park.x1 + 4 || p.z < park.z0 - 4 || p.z > park.z1 + 4) continue;
      for (const s of park.spots) {
        if (dist2(s.x, s.z, p.x, p.z) < 2.0 * 2.0) {
          if (s.kind === 'swing') return { text: 'F — Salıncakta sallan', run: () => g.startSwing(s) };
          const e = EQUIP[s.kind];
          if (e) return { text: `F — ${e.name} (antrenman)`, run: () => g.startWorkout(s.kind, s.x, s.z, null) };
        }
      }
    }

    // Bina girişi
    for (const b of this.city.buildings) {
      const d = b.door;
      if (!d) continue;
      if (dist2(d.ix, d.iz, p.x, p.z) < 2.4 * 2.4) {
        if (b.kind === 'apartment' && !b.name) return { text: 'F — Binaya gir', run: () => g.enterBuilding(b.id) };
        return { text: `F — ${b.name || 'Binaya'} gir`, run: () => g.enterBuilding(b.id) };
      }
    }

    // Araç
    const v = this.traffic.nearestVehicle(p.x, p.z, 3.8);
    if (v && p.y < 1.4) return { text: 'F — Araca bin', run: () => p.enterVehicle(v) };
    return null;
  },

  _spotAction(s) {
    const g = this, f = this.inside.floor;
    switch (s.kind) {
      case 'exit': return { text: 'F — Dışarı çık', run: () => g.exitBuilding() };
      case 'elevator': return { text: 'F — Asansör', run: () => g.openElevator() };
      case 'stairs': return { text: 'F — Merdiven' + (s.data && s.data.down ? '  ·  G — Aşağı' : ''), run: () => g.openStairs(s) };
      case 'locked': return { text: s.label, run: () => g.hud.toast('Kapı kilitli. Zili çalmak işe yaramadı.', '#ff7a5a') };
      case 'counter': return { text: `F — ${s.label}`, run: () => g.openShop(s.data.menu, s.data.shop) };
      case 'bed': return { text: 'F — Uyu', run: () => g.openBed() };
      case 'fridge': return { text: 'F — Buzdolabı (bedava yemek)', run: () => g.openShop('home', 'Ev buzdolabı', true) };
      case 'wardrobe': return { text: 'F — Gardırop', run: () => g.openWardrobe() };
      case 'tv': return { text: 'F — Televizyon', run: () => g.ui.say([{ who: 'TV', text: TV_LINES[Math.floor(Math.random() * TV_LINES.length)] }]) };
      case 'home': return { text: `F — Oyunu kaydet (${HOME_LABEL})`, run: () => g.saveGame(true) };
      default: {
        const e = EQUIP[s.kind];
        if (e) return { text: `F — ${e.name}`, run: () => g.startWorkout(s.kind, s.x, s.z, this.inside.plan) };
        void f;
        return null;
      }
    }
  },

  // ---------- Asansör / merdiven ----------
  openElevator() {
    const g = this, b = this.curBuilding(), cur = this.inside.floor, n = floorsOf(b);
    const items = [];
    for (let f = n - 1; f >= 0; f--) {
      const isHome = b.kind === 'home' && f === HOME_FLOOR;
      items.push({
        label: f === 0 ? 'Zemin (lobi)' : `Kat ${f}`,
        sub: isHome ? `Senin dairen ${HOME_LABEL}` : '',
        right: f === cur ? 'buradasın' : '',
        disabled: f === cur,
        onPick: () => { g.ui.closeMenu(); g.audio.tone(520, 0.1, 'sine', 0.1); g.transition(() => g.changeFloor(f, 'elevator')); },
      });
    }
    this.ui.openMenu({ title: 'ASANSÖR', subtitle: b.name || 'Bina', items, columns: n > 9 ? '2' : null });
  },

  openStairs(s) {
    const g = this, b = this.curBuilding(), cur = this.inside.floor, n = floorsOf(b);
    const d = s.data || {};
    const items = [];
    if (d.roof && cur === n - 1) items.push({ label: 'Çatıya çık', sub: 'Helikopter pisti', onPick: () => { g.ui.closeMenu(); g.toRoof(b.id); } });
    else if (d.up) items.push({ label: 'Üst kata çık', right: `Kat ${cur + 1}`, onPick: () => { g.ui.closeMenu(); g.transition(() => g.changeFloor(cur + 1, 'stairs')); } });
    if (d.down) items.push({ label: 'Alt kata in', right: cur - 1 === 0 ? 'Zemin' : `Kat ${cur - 1}`, onPick: () => { g.ui.closeMenu(); g.transition(() => g.changeFloor(cur - 1, 'stairs')); } });
    if (!items.length) { this.hud.toast('Burada merdiven yok', '#ff7a5a'); return; }
    this.ui.openMenu({ title: 'MERDİVEN', subtitle: cur === 0 ? 'Zemin kat' : `Kat ${cur}`, items });
  },

  stairsDown() {
    const s = this.nearSpot();
    if (!s || s.kind !== 'stairs' || !(s.data && s.data.down)) return;
    const cur = this.inside.floor;
    this.transition(() => this.changeFloor(cur - 1, 'stairs'));
  },

  // ---------- Spor ----------
  startWorkout(kind, sx, sz, plan) {
    const g = this, p = this.player, e = EQUIP[kind], body = this.body;
    if (body.fatigue > 0.96) { this.hud.toast('Bitkinsin! Dinlen ya da uyu.', '#ff7a5a'); return; }
    // Konum / yön
    if (plan) {
      let best = null, bd = 1e9;
      for (const s of plan.solids) {
        if (!s.item) continue;
        const d = dist2((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, sx, sz);
        if (d < bd) { bd = d; best = s; }
      }
      p.x = INT_X + sx; p.z = INT_Z + sz;
      if (best) p.heading = Math.atan2((best.x0 + best.x1) / 2 - sx, (best.z0 + best.z1) / 2 - sz);
    } else { p.x = sx; p.z = sz; }
    p.vx = p.vz = 0;
    p.exercise = { kind, t: 0 };
    this.ui.startWorkout(kind, { name: e.name }, {
      onRep: (q) => {
        if (q <= 0) { g.audio.tone(140, 0.08, 'sawtooth', 0.08); return; }
        doRep(g.body, kind, q);
        g.audio.tone(300 + q * 400, 0.06, 'square', 0.07);
        if (g.body.fatigue > 0.96) { g.hud.toast('Bitkinsin!', '#ff7a5a'); g.ui.endWorkout(false); }
      },
      onSet: () => {
        finishSet(g.body);
        g.stats.sets++;
        g.audio.coin();
        g.hud.toast(`Set tamam! Toplam ${g.stats.sets}`, '#7dff8a');
        g.player.refreshBody();
      },
      onEnd: () => { p.exercise = null; p.refreshBody(); g.autosave(); },
    });
  },

  startSwing(s) {
    const p = this.player;
    p.x = s.x; p.z = s.z; p.vx = p.vz = 0;
    p.exercise = { kind: 'swing', t: 0 };
    this.swingT = 5;
    this.body.stamina = Math.min(1, this.body.stamina + 0.3);
    this.hud.toast('Salıncakta dinleniyorsun', '#7dff8a');
  },

  // ---------- Yemek ----------
  openShop(menuKey, shopName, free = false) {
    const g = this;
    const keys = MENUS[menuKey] || [];
    const build = () => keys.map((k) => {
      const f = FOODS[k], price = free ? 0 : f.price;
      return {
        label: f.name, sub: `${f.kcal} kcal`, right: free ? 'bedava' : `$${price}`,
        disabled: !free && g.money < price,
        onPick: () => g.buyFood(k, free, () => { g.ui.refreshMenu(build()); g.ui.setFooter(g._shopFooter()); }),
      };
    });
    this.ui.openMenu({ title: SHOP_TITLES[menuKey] || 'MENÜ', subtitle: shopName, items: build(), footer: this._shopFooter(), columns: null });
  },

  _shopFooter() { return `Para: $${this.money} · ${bodyLabel(this.body)} · Yağ %${derived(this.body).bodyFatPct} · Kas %${derived(this.body).musclePct}`; },

  buyFood(key, free, done) {
    const f = FOODS[key];
    if (!free) {
      if (this.money < f.price) { this.hud.toast('Yetersiz para', '#ff7a5a'); return; }
      this.addMoney(-f.price);
    }
    const r = eat(this.body, f);
    this.stats.meals++;
    this.audio.coin();
    let msg = `${f.name} yedin`;
    if (r.fatGain > 0.0025) msg += ' · göbek büyüyor';
    if (r.muscleLoss > 0.001) msg += ' · kas kaybı';
    if (r.muscleGain > 0.0004) msg += ' · kaslara iyi geldi';
    this.hud.toast(msg, r.fatGain > 0.0025 ? '#ffb020' : '#7dff8a', 2.4);
    this.player.refreshBody();
    if (done) done();
  },

  // ---------- Yatak / gardırop ----------
  openBed() {
    const g = this;
    const go = (hours, label) => () => {
      g.ui.closeMenu();
      g.transition(() => {
        g.world.time = (g.world.time + hours) % 24;
        bodySleep(g.body, hours);
        g.heat = 0; g.bustT = 0;
        g.stats.sleeps = (g.stats.sleeps || 0) + 1;
        g.player.hp = 100;
        g.player.refreshBody();
        g.hud.toast(`${label} uyudun. Dinlendin.`, '#a56bff', 2.6);
        g.autosave();
      });
    };
    this.ui.openMenu({
      title: 'YATAK', subtitle: `Saat ${Math.floor(this.world.hour)}:${String(Math.floor((this.world.hour % 1) * 60)).padStart(2, '0')}`,
      items: [
        { label: 'Kısa şekerleme', right: '2 saat', onPick: go(2, '2 saat') },
        { label: 'Gece uykusu', right: '8 saat', onPick: go(8, '8 saat') },
        { label: 'Sabaha kadar', right: '06:00', onPick: go(((6 - this.world.hour) % 24 + 24) % 24 || 8, 'Sabaha kadar') },
      ],
    });
  },

  openWardrobe() {
    const g = this, c = this.chars[this.activeChar];
    const items = OUTFITS.map((o, i) => ({
      label: OUTFIT_NAMES[i], right: (c.outfit || 0) === i ? '✓' : '',
      onPick: () => { c.outfit = i; g.applyLook(g.activeChar); g.ui.closeMenu(); g.hud.toast(`${OUTFIT_NAMES[i]} giydin`, '#a56bff'); },
    }));
    this.ui.openMenu({ title: 'GARDIROP', subtitle: CHAR_DEFS[this.activeChar].name, items });
  },

  // ---------- Harita, GPS, taksi ----------
  setWaypoint(x, z) {
    this.waypoint = { x, z };
    this.hud.toast('Hedef işaretlendi', '#6fb0ff');
  },

  openMap() { if (this.state === 'play') this.bigmap.show(); },

  taxiFare() {
    if (!this.waypoint) return 0;
    const a = this.pos;
    return Math.max(10, Math.round(10 + Math.hypot(this.waypoint.x - a.x, this.waypoint.z - a.z) * 0.06));
  },

  callTaxi() {
    const wp = this.waypoint;
    if (!wp) return;
    const fare = this.taxiFare();
    if (this.stars > 0) { this.hud.toast('Polis varken taksi gelmez!', '#ff7a5a'); return; }
    if (this.player.heli) { this.hud.toast('Önce helikopterden in', '#ff7a5a'); return; }
    if (this.money < fare) { this.hud.toast(`Taksi ücreti $${fare}. Yetersiz para.`, '#ff7a5a'); return; }
    this.addMoney(-fare);
    this.transition(() => {
      const p = this.player;
      if (p.veh) { this.traffic.release(p.veh); p.veh = null; }
      if (this.inside) this._leaveInterior();
      const r = this.snapToRoad(wp.x, wp.z);
      this.placePlayerAt({ x: r.x, z: r.z });
      this.waypoint = null;
      this._snapCamera();
      this.hud.toast(`Taksi seni bıraktı (-$${fare})`, '#ffd23f');
    });
  },

  toMenu() {
    this.pause();
    if (document.exitPointerLock) document.exitPointerLock();
  },

  resetSave() { clearSave(); },
};
