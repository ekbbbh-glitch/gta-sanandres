// Ana oyun: sahne, kamera, arananlık, görevler, kayıt, döngü
import * as THREE from 'three';
import { generateCity, CityMap } from './citydata.js';
import { World } from './world.js';
import { WorldExtras } from './worldx.js';
import { Traffic } from './traffic.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { GameAudio } from './audio.js';
import { UI } from './ui.js';
import { Phone } from './phone.js';
import { BigMap } from './bigmap.js';
import { Story } from './story.js';
import { InteriorView } from './interiorview.js';
import { homeInfo, CEIL } from './interiors.js';
import { HeliBody, createHeliMesh, syncHeliMesh, surfaceAt } from './helicopter.js';
import { newCharStates, CHAR_DEFS, CHAR_ORDER } from './characters.js';
import { createHumanMesh } from './models.js';
import { derived, tick as bodyTick } from './body.js';
import { loadSave, writeSave } from './save.js';
import { C, N, clamp, rand, angleDiff } from './config.js';
import { worldMethods } from './game_world.js';

const SPAWN = { x: 11, z: 11 };

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);
    this.camera.position.set(SPAWN.x, 4, SPAWN.z - 6);

    this.city = generateCity();
    this.map = new CityMap(this.city);
    this.world = new World(this.scene, this.city);
    this.extras = new WorldExtras(this.scene, this.city);
    this.traffic = new Traffic(this.scene, this.map);
    this.input = new Input(canvas);
    this.hud = new HUD(this.city);
    this.audio = new GameAudio();
    this.interior = new InteriorView(this.scene);
    this.surface = (x, z, y) => surfaceAt(this.city, this.map, x, z, y);

    // Durum
    this.money = CHAR_DEFS.deniz.money;
    this.heat = 0; this.copSeenT = 99; this.bustT = 0;
    this.state = 'menu';          // menu | play | dead
    this.mode = 'free';           // free | story
    this.stateT = 0;
    this.camYaw = 0; this.camPitch = 0.3; this.lookIdle = 9;
    this.inside = null;           // { bid, floor, plan, ret:{x,z,heading} }
    this.interiorMap = null;
    this.fade = 0; this._fade = null;
    this.suppressPause = false;
    this.waypoint = null;
    this.stats = { sets: 0, meals: 0, sleeps: 0 };
    this.chars = newCharStates();
    this.activeChar = 'deniz';
    this.started = false; this.loaded = false; this.storyEntered = false;
    this.lastSave = 0;
    this.home = homeInfo(this.city);

    // Başlangıç dünyası
    const origin = { x: SPAWN.x, z: SPAWN.z };
    this.traffic.addParked(46);
    for (let i = 0; i < 30; i++) this.traffic.addTraffic(origin);
    for (let i = 0; i < 2; i++) this.traffic.addPolice(origin, 70, 200);
    this.traffic.addPeds(38, origin);
    this.player = new Player(this, SPAWN.x, SPAWN.z);
    this.player.refreshBody();

    this.traffic.onPedKilled = (ped, body) => {
      if (body.kind === 'player') { this.addHeat(0.8, 'Yayaya çarptın!'); this.audio.punch(); this.addMoney(10); }
    };
    this.traffic.onImpact = (a, b, imp) => {
      const p = a.kind === 'player' ? a : b.kind === 'player' ? b : null;
      if (!p) return;
      const o = p === a ? b : a;
      if (imp > 4) { this.audio.crash(imp); this.hud.flash(0.12); }
      if (imp > 5 && this.state === 'play') {
        if (o.kind === 'police') this.addHeat(1.0, 'Polis aracına çarptın!');
        else if (o.kind === 'ai') this.addHeat(0.3, 'Kaza!');
      }
    };

    this._spawnHelis();
    this._spawnIdleChars();

    // Arayüz ve hikâye (DOM gerekir)
    this.ui = new UI(this);
    this.phone = new Phone(this);
    this.bigmap = new BigMap(this);
    this.story = new Story(this);

    // Görev işareti + yan işler
    this.mission = null;
    this._buildMarker();
    this.nextMission();

    // Işıklar (oyuncu aracı farları)
    this.lights = [0, 1].map(() => {
      const l = new THREE.SpotLight(0xfff0d0, 0, 90, 0.55, 0.6, 1.2);
      this.scene.add(l, l.target);
      return l;
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.input.onLockChange = (locked) => {
      if (!locked && this.state === 'play' && !this.suppressPause && !this.ui.modalOpen()) this.pause();
    };
    this.last = performance.now();
    this.paused = true;
  }

  get body() { return this.chars[this.activeChar].body; }
  get pos() { return this.inside ? this.inside.ret : { x: this.player.px, z: this.player.pz }; }
  get activeMap() { return this.inside ? this.interiorMap : this.map; }
  get stars() { return Math.min(5, Math.floor(this.heat)); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Modal / pointer lock ----------
  onModalOpen() {
    this.suppressPause = true;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }
  onModalClose() {
    if (this.ui && this.ui.modalOpen()) return;
    this.suppressPause = false;
    if (this.state === 'play' && !this.paused) this.input.lock();
  }

  // ---------- Başlat / duraklat ----------
  begin(mode = 'story') {
    this.audio.start();
    if (!this.started) { this.started = true; this._initGame(mode); }
    else this._setMode(mode);
    this.state = this.state === 'dead' ? 'dead' : 'play';
    this.paused = false;
    this.last = performance.now();
    this.hud.root.classList.remove('hidden');
    document.getElementById('menu').classList.add('hidden');
    this.input.lock();
  }

  pause() {
    this.paused = true;
    const m = document.getElementById('menu');
    m.classList.remove('hidden');
    document.getElementById('play').textContent = this.mode === 'story' ? 'DEVAM' : 'HİKÂYE MODU';
    document.getElementById('free').textContent = this.mode === 'free' ? 'SERBEST MODA DEVAM' : 'SERBEST MOD';
    document.getElementById('newgame').classList.remove('hidden');
    this.audio.setEngine(false, 0, 0); this.audio.setSiren(0, 0); this.audio.setRotor(0);
    this.saveGame();
  }

  _setMode(mode) {
    this.mode = mode;
    this.story.active = mode === 'story' && !this.story.done;
    if (this.story.active && !this.storyEntered) { this.storyEntered = true; this.story.resume(); }
  }

  _initGame(mode) {
    const save = loadSave();
    if (save) this._applySave(save);
    this.mode = mode;
    if (mode === 'story' && !this.story.done) {
      this.story.active = true;
      this.storyEntered = true;
      if (save && save.story && (save.story.ch > 0 || save.story.i > 0)) this.story.resume();
      else this.story.start();
    } else this.story.active = false;
    // Yeni hikâye: evin içinde uyanarak başla
    if (!save && mode === 'story') this.startAtHome();
    else this._placeFromSave();
    this.chars[this.activeChar].unlocked = true;
  }

  // ---------- Kayıt ----------
  saveGame(toast = false) {
    if (!this.started) return;
    const c = this.chars[this.activeChar];
    c.pos = this._outPos();
    const ok = writeSave({
      chars: this.chars, active: this.activeChar, money: this.money, time: this.world.time,
      stats: this.stats, story: this.story.toJSON(), messages: this.phone.messages.slice(0, 40),
      waypoint: this.waypoint,
    });
    if (toast) this.hud.toast(ok ? 'Oyun kaydedildi' : 'Kaydedilemedi', ok ? '#7dff8a' : '#ff7a5a');
    this.lastSave = performance.now();
  }
  autosave() { this.saveGame(false); }

  _outPos() {
    const p = this.player;
    if (this.inside) return { x: this.inside.ret.x, z: this.inside.ret.z };
    const base = { x: p.px, z: p.pz };
    if (p.roof) { base.roofBid = p.roof.bid; base.y = p.roof.y; }
    return base;
  }

  _applySave(s) {
    for (const id of CHAR_ORDER) {
      const d = s.chars && s.chars[id];
      if (!d) continue;
      Object.assign(this.chars[id].body, d.body);
      this.chars[id].unlocked = !!d.unlocked; this.chars[id].pos = d.pos || null; this.chars[id].outfit = d.outfit || 0;
    }
    this.activeChar = s.active || 'deniz';
    this.money = s.money ?? this.money;
    if (s.time !== undefined) this.world.time = s.time;
    if (s.stats) Object.assign(this.stats, s.stats);
    if (s.story) this.story.restore(s.story);
    if (s.messages) this.phone.messages = s.messages;
    this.waypoint = s.waypoint || null;
    this.loaded = true;
    this.applyLook(this.activeChar);
  }

  _placeFromSave() {
    const pos = this.chars[this.activeChar].pos;
    if (pos) this.placePlayerAt(pos); else this.placePlayerAt({ x: SPAWN.x, z: SPAWN.z });
    this._spawnIdleChars();
  }

  // ---------- Arananlık ----------
  addMoney(n) { this.money = Math.max(0, this.money + n); }
  setHeat(h) { this.heat = Math.min(5.99, Math.max(this.heat, h)); this.copSeenT = 0; }

  addHeat(n, msg) {
    const before = this.stars;
    this.heat = Math.min(5.99, this.heat + n);
    this.copSeenT = 0;
    if (this.stars > before) {
      this.hud.toast(`${msg ? msg + ' ' : ''}ARANIYORSUN ${'★'.repeat(this.stars)}`, '#ffd23f');
      this.audio.wanted();
    }
  }

  _updateWanted(dt) {
    const p = this.player;
    const cops = this.traffic.copBodies();
    let near = 1e9;
    for (const c of cops) near = Math.min(near, Math.hypot(c.x - p.px, c.z - p.pz));
    this.nearestCop = near;
    if (this.stars > 0) {
      if (near < 55) this.copSeenT = 0; else this.copSeenT += dt;
      if (this.copSeenT > 9) {
        this.heat -= dt * 0.22;
        if (this.heat < 1) { this.heat = 0; this.hud.toast('Polisten kurtuldun!', '#7dff8a'); }
      }
      if (near < 4.5 && p.speed < 4 && !p.heli) {
        this.bustT += dt;
        if (this.bustT > 2.4) this.die('busted');
      } else this.bustT = Math.max(0, this.bustT - dt * 1.5);
    } else {
      this.bustT = 0;
      this.heat = Math.max(0, this.heat - dt * 0.05);
    }
  }

  die(kind) {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.stateT = 0;
    this.deathKind = kind;
    if (this.ui.wo) this.ui.endWorkout(false);
    if (kind === 'wasted') { this.money = Math.max(0, this.money - 250); this.hud.showBanner('ÖLDÜN', 'wasted'); }
    else { this.money = Math.max(0, this.money - Math.floor(this.money * 0.15) - 100); this.hud.showBanner('YAKALANDIN', 'busted'); }
  }

  _respawn() {
    if (this.inside) this._leaveInterior();
    const home = this.homeOutPos();
    this.player.respawn(home.x, home.z);
    this.heat = 0; this.bustT = 0; this.copSeenT = 99;
    this.hud.hideBanner();
    this.state = 'play';
    this.camYaw = 0;
  }

  // ---------- Görevler (yan işler) ----------
  _buildMarker() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 80, 20, 1, true), mat);
    beam.position.y = 40;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.25, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }));
    ring.position.y = 0.4;
    g.add(beam, ring);
    this.marker = g; this.markerMat = mat;
    this.scene.add(g);
  }

  nextMission() {
    const px = this.player ? this.pos.x : SPAWN.x, pz = this.player ? this.pos.z : SPAWN.z;
    let best = null;
    for (let t = 0; t < 40; t++) {
      const i = Math.floor(rand(-N, N + 1)), j = Math.floor(rand(-N, N + 1));
      const vertical = Math.random() < 0.5;
      const x = vertical ? i * C : i * C + rand(-25, 25);
      const z = vertical ? j * C + rand(-25, 25) : j * C;
      const d = Math.hypot(x - px, z - pz);
      if (d > 140 && d < 460) { best = { x, z, d }; break; }
    }
    if (!best) best = { x: -C * 2, z: C * 2, d: 300 };
    best.reward = Math.round((150 + best.d * 0.9) / 10) * 10;
    this.mission = best;
  }

  storyTarget() { return this.story.active && !this.story.done ? this.story.target() : null; }
  currentTarget() {
    const st = this.storyTarget();
    if (st) return st;
    if (this.story.active && !this.story.done) return null;
    return this.mission;
  }

  _updateMission(dt) {
    const st = this.storyTarget();
    const t = this.currentTarget();
    const m = this.mission, p = this.player;
    this.marker.visible = !!t && !this.inside;
    if (t) {
      this.marker.position.set(t.x, p.roof ? p.roof.y : 0.02, t.z);
      this.markerMat.opacity = 0.28 + Math.sin(this.traffic.time * 4) * 0.08;
      this.marker.rotation.y += dt;
    }
    if (st || this.inside || !t || t !== m) return;
    const d = Math.hypot(m.x - p.px, m.z - p.pz);
    if (d < 5 && p.y < 1.5 && !p.heli) {
      this.addMoney(m.reward);
      this.hud.toast(`Varış! +$${m.reward}`, '#7dff8a');
      this.audio.mission();
      this.nextMission();
    }
  }

  // ---------- Kamera ----------
  _updateCamera(dt) {
    const inp = this.input, p = this.player, cam = this.camera;
    const frozen = this.ui.modalOpen();
    const moved = !frozen && (inp.mdx !== 0 || inp.mdy !== 0);
    if (!frozen) {
      this.camYaw -= inp.mdx * 0.0026;
      this.camPitch = clamp(this.camPitch + inp.mdy * 0.0022, -0.05, 1.15);
    }
    const arrows = frozen ? 0 : inp.axis('ArrowLeft', 'ArrowRight');
    this.camYaw -= arrows * 1.9 * dt;
    if (moved || arrows) this.lookIdle = 0; else this.lookIdle += dt;

    let dist = this.inside ? 3.3 : 4.8, ty = p.y + 1.55, tx = p.x, tz = p.z;
    if (p.heli) {
      const b = p.heli.body;
      tx = b.x; tz = b.z; ty = b.y + 2.2; dist = 15 + Math.abs(b.fwd) * 0.08;
      if (this.lookIdle > 1.2) {
        const k = 1 - Math.exp(-1.8 * dt);
        this.camYaw += angleDiff(b.heading, this.camYaw) * k;
        this.camPitch += (0.22 - this.camPitch) * k;
      }
    } else if (p.veh) {
      const b = p.veh.body;
      tx = b.x; tz = b.z; ty = 1.3;
      dist = 8.6 + Math.abs(b.speed) * 0.06;
      if (this.lookIdle > 1.2) {
        const k = 1 - Math.exp(-2.4 * dt);
        this.camYaw += angleDiff(b.heading, this.camYaw) * k;
        this.camPitch += (0.2 - this.camPitch) * k;
      }
    }

    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    let cx = tx - Math.sin(this.camYaw) * cp * dist;
    let cz = tz - Math.cos(this.camYaw) * cp * dist;
    let dy = ty + sp * dist;
    const out = { dx: 0, dz: 0, hit: false };
    if (this.inside) {
      this.interiorMap.push(cx, cz, 0.5, out);
      if (out.hit) { cx += out.dx; cz += out.dz; }
      dy = clamp(dy, 0.6, CEIL - 0.25);
    } else if (!p.roof && !p.heli) {
      this.map.push(cx, cz, 0.9, out);
      if (out.hit && dy < 70) { cx += out.dx; cz += out.dz; }
      dy = Math.max(dy, 0.7);
    } else dy = Math.max(dy, (p.roof ? p.roof.y : 0) + 0.7);
    const k = 1 - Math.exp(-(this.inside ? 22 : 16) * dt);
    cam.position.x += (cx - cam.position.x) * k;
    cam.position.y += (dy - cam.position.y) * k;
    cam.position.z += (cz - cam.position.z) * k;
    cam.lookAt(tx, ty + 0.2, tz);
    const spd = p.veh ? Math.abs(p.veh.body.speed) : p.heli ? Math.abs(p.heli.body.fwd) * 0.5 : 0;
    const fov = 62 + Math.min(18, spd * 0.35);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }

  // ---------- Döngü ----------
  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  update(dt) {
    const inp = this.input, p = this.player;
    this._updateFade(dt);
    const busyBefore = this.ui.busy();
    if (inp.hit('KeyQ') && !this.ui.modalOpen()) this.world.setShadows(!this.world.shadowsOn);
    this.world.timeScale = inp.down('KeyT') && !this.ui.modalOpen() ? 24 / 15 : 24 / 600;

    // Arayüz katmanları (klavye)
    this.ui.update(dt, inp);
    if (this.state === 'play') { this.phone.update(dt, inp); this.bigmap.update(dt, inp); }

    if (this.state === 'dead') {
      this.stateT += dt;
      if (this.stateT > 3.2) this._respawn();
    } else if (this.state === 'play' && !busyBefore && !this.ui.busy()) {
      p.actions();
    }
    if (this.swingT > 0) {
      this.swingT -= dt;
      const moveKey = inp.down('KeyW') || inp.down('KeyA') || inp.down('KeyS') || inp.down('KeyD');
      if (this.swingT <= 0 || moveKey) { this.swingT = 0; if (p.exercise && p.exercise.kind === 'swing') p.exercise = null; }
    }

    const frozen = this.ui.modalOpen() || this.fade > 0.05;
    const anchor = this.pos;
    const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      if (this.state === 'play' && !frozen) p.step(h, this.camYaw);
      else if (this.state === 'play' && p.exercise) p.exercise.t += h;
      this.traffic.update(h, { player: { x: anchor.x, z: anchor.z }, wanted: this.state === 'play' ? this.stars : 0 });
    }
    this._updateHelis(dt);
    if (this.state === 'play') {
      if (p.hp <= 0) this.die('wasted');
      this._updateWanted(dt);
      this._updateMission(dt);
      if (!this.ui.modalOpen()) this.story.update();
      bodyTick(this.body, dt * this.world.timeScale, p.speed > 5);
      this._bodyT = (this._bodyT || 0) + dt;
      if (this._bodyT > 1) { this._bodyT = 0; p.refreshBody(); }
      if (performance.now() - this.lastSave > 60000) this.autosave();
    }
    p.updateMesh(dt);
    this._updateCamera(dt);
    this.world.indoor = !!this.inside;
    this.world.update(dt, anchor);
    this.extras.update(this.world.nightF || 0, this.traffic.time);
    this.interior.update(dt, p.x, p.z);
    this._updateLights();
    this._updateHud(dt);
  }

  _updateLights() {
    const p = this.player, v = p.veh;
    for (let i = 0; i < 2; i++) {
      const l = this.lights[i];
      if (!v || this.inside || this.world.nightF < 0.2) { l.intensity = 0; continue; }
      const b = v.body, fx = Math.sin(b.heading), fz = Math.cos(b.heading);
      const side = i === 0 ? -0.6 : 0.6;
      l.position.set(b.x + fx * 2 - fz * side, 0.8, b.z + fz * 2 + fx * side);
      l.target.position.set(b.x + fx * 30 - fz * side, 0, b.z + fz * 30 + fx * side);
      l.intensity = 90 * this.world.nightF;
    }
  }

  _updateHud(dt) {
    const p = this.player, hud = this.hud;
    hud.setMoney(this.money);
    hud.setStars(this.stars, this.stars > 0 && this.copSeenT > 9);
    hud.setHealth(p.hp);
    hud.setStamina(this.body.stamina);
    if (p.heli) hud.setVehicle({ health: p.heli.body.health, speed: p.heli.body.fwd }, 'HELİKOPTER');
    else hud.setVehicle(p.veh ? p.veh.body : null, 'ARAÇ');
    hud.setClock(this.world.hour);

    let hint = '';
    if (!this.ui.modalOpen() && this.state === 'play') {
      const a = this.contextAction();
      hint = a ? a.text : '';
      if (p.heli) hint = (hint ? hint + '  ·  ' : '') + `İrtifa ${Math.max(0, Math.round(p.heli.body.altitude))} m`;
      if (this.inside && this.inside.plan.spots) {
        const st = this.nearSpot();
        if (st && st.kind === 'stairs' && st.data && st.data.down) hint += '  ·  G — Aşağı';
      }
    }
    if (this.bustT > 0.2) hint = 'YAKALANIYORSUN! Kaç!';
    hud.setHint(hint);

    const st = this.storyTarget();
    const obj = this.story.active && !this.story.done ? this.story.objective() : '';
    if (obj) hud.setObjective(obj);
    else if (this.mission && !this.inside && !(this.story.active && !this.story.done)) hud.setObjective(`YAN İŞ · SARI İŞARETE GİT · ${Math.round(Math.hypot(this.mission.x - p.px, this.mission.z - p.pz))} m · $${this.mission.reward}`);
    else hud.setObjective('');

    let place = '';
    if (this.inside) place = this.inside.plan.title;
    else if (p.roof) place = `${this.city.helipads.find((q) => q.bid === p.roof.bid)?.name || 'Çatı'} · Çatı`;
    hud.setPlace(place);
    if (this.waypoint) hud.setGps(`📍 Hedef ${Math.round(Math.hypot(this.waypoint.x - this.pos.x, this.waypoint.z - this.pos.z))} m`);
    else hud.setGps('');
    hud.tick(dt);

    const cops = this.traffic.copBodies();
    const mm = this.inside ? null : this.currentTarget();
    const a = this.pos;
    hud.drawMinimap({ x: a.x, z: a.z }, this.camYaw + Math.PI, this.inside ? [] : cops, mm, this.traffic.bodies, this.waypoint);

    const sp = p.veh ? Math.abs(p.veh.body.speed) / p.veh.body.def.maxSpeed : 0;
    this.audio.setEngine(!!p.veh, sp, p.veh ? Math.max(0, p.veh.body.input.throttle) : 0);
    this.audio.setRotor(p.heli ? p.heli.body.spool : 0);
    this.audio.setSiren(this.inside ? 0 : clamp(1 - (this.nearestCop ?? 999) / 110, 0, 1) * (this.stars > 0 ? 1 : 0.4), this.traffic.time);
  }

  run() {
    const loop = (t) => { this.frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
}

Object.assign(Game.prototype, worldMethods);
export { SPAWN, createHumanMesh, HeliBody, createHeliMesh, syncHeliMesh, derived };
