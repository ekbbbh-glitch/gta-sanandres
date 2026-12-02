// Ana oyun: sahne, kamera, arananlık, görevler, döngü
import * as THREE from 'three';
import { generateCity, CityMap } from './citydata.js';
import { World } from './world.js';
import { Traffic } from './traffic.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { GameAudio } from './audio.js';
import { C, R, N, LIM, clamp, lerp, rand, angleDiff } from './config.js';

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
    this.traffic = new Traffic(this.scene, this.map);
    this.input = new Input(canvas);
    this.hud = new HUD(this.city);
    this.audio = new GameAudio();

    this.money = 0;
    this.heat = 0;
    this.copSeenT = 99;
    this.bustT = 0;
    this.state = 'menu';        // menu | play | dead
    this.stateT = 0;
    this.camYaw = 0; this.camPitch = 0.3;
    this.lookIdle = 9;
    this.lastCrash = 0;
    this.fastTime = false;

    // Başlangıç dünyası
    const origin = { x: SPAWN.x, z: SPAWN.z };
    this.traffic.addParked(46);
    const starter = this.traffic._add('sport', 'parked', 0xff2fa0);
    starter.body.x = 7.3; starter.body.z = 24; starter.body.heading = 0;
    for (let i = 0; i < 30; i++) this.traffic.addTraffic(origin);
    for (let i = 0; i < 2; i++) this.traffic.addPolice(origin, 70, 200);
    this.traffic.addPeds(38, origin);
    this.player = new Player(this, SPAWN.x, SPAWN.z);

    this.traffic.onPedKilled = (ped, body) => {
      if (body.kind === 'player') { this.addHeat(0.8, 'Yayaya çarptın!'); this.audio.punch(); this.money += 10; }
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

    // Görev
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
      if (!locked && this.state === 'play') this.pause();
    };
    this.last = performance.now();
    this.paused = true;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Durum ----------
  begin() {
    this.audio.start();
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
    document.getElementById('play').textContent = 'DEVAM';
    this.audio.setEngine(false, 0, 0);
    this.audio.setSiren(0, 0);
  }

  // ---------- Arananlık ----------
  get stars() { return Math.min(5, Math.floor(this.heat)); }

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
        if (this.heat < 1) {
          this.heat = 0;
          this.hud.toast('Polisten kurtuldun!', '#7dff8a');
        }
      }
      // Yakalanma: polis yakında ve oyuncu neredeyse duruyor
      if (near < 4.5 && p.speed < 4) {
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
    if (kind === 'wasted') {
      this.money = Math.max(0, this.money - 250);
      this.hud.showBanner('ÖLDÜN', 'wasted');
    } else {
      this.money = Math.max(0, this.money - Math.floor(this.money * 0.15) - 100);
      this.hud.showBanner('YAKALANDIN', 'busted');
    }
  }

  _respawn() {
    this.player.respawn(SPAWN.x, SPAWN.z);
    this.heat = 0; this.bustT = 0; this.copSeenT = 99;
    this.hud.hideBanner();
    this.state = 'play';
    this.camYaw = 0;
  }

  // ---------- Görevler ----------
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
    const p = this.player;
    const px = p ? p.px : SPAWN.x, pz = p ? p.pz : SPAWN.z;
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
    this.marker.position.set(best.x, 0.02, best.z);
  }

  _updateMission(dt) {
    const m = this.mission, p = this.player;
    const d = Math.hypot(m.x - p.px, m.z - p.pz);
    this.markerMat.opacity = 0.28 + Math.sin(this.traffic.time * 4) * 0.08;
    this.marker.rotation.y += dt;
    if (d < 5 && p.y < 1.5) {
      this.money += m.reward;
      this.hud.toast(`Varış! +$${m.reward}`, '#7dff8a');
      this.audio.mission();
      this.nextMission();
    }
    this.hud.setObjective(`SARI İŞARETE GİT · ${Math.round(d)} m · $${m.reward}`);
  }

  // ---------- Kamera ----------
  _updateCamera(dt) {
    const inp = this.input, p = this.player, cam = this.camera;
    const moved = inp.mdx !== 0 || inp.mdy !== 0;
    this.camYaw -= inp.mdx * 0.0026;
    this.camPitch = clamp(this.camPitch + inp.mdy * 0.0022, -0.05, 1.15);
    const arrows = inp.axis('ArrowLeft', 'ArrowRight');
    this.camYaw -= arrows * 1.9 * dt;
    if (moved || arrows) this.lookIdle = 0; else this.lookIdle += dt;

    let dist = 4.8, ty = 1.55, tx = p.x, tz = p.z;
    if (p.veh) {
      const b = p.veh.body;
      tx = b.x; tz = b.z; ty = 1.3;
      dist = 8.6 + Math.abs(b.speed) * 0.06;
      if (this.lookIdle > 1.2) {
        const k = 1 - Math.exp(-2.4 * dt);
        this.camYaw += angleDiff(b.heading, this.camYaw) * k;
        this.camPitch += (0.2 - this.camPitch) * k;
      }
    } else ty = p.y + 1.55;

    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const dx = tx - Math.sin(this.camYaw) * cp * dist;
    const dz = tz - Math.cos(this.camYaw) * cp * dist;
    let dy = ty + sp * dist;
    const out = { dx: 0, dz: 0, hit: false };
    let cx = dx, cz = dz;
    this.map.push(cx, cz, 0.9, out);
    if (out.hit && dy < 70) { cx += out.dx; cz += out.dz; }
    dy = Math.max(dy, 0.7);
    const k = 1 - Math.exp(-16 * dt);
    cam.position.x += (cx - cam.position.x) * k;
    cam.position.y += (dy - cam.position.y) * k;
    cam.position.z += (cz - cam.position.z) * k;
    cam.lookAt(tx, ty + 0.2, tz);
    const spd = p.veh ? Math.abs(p.veh.body.speed) : 0;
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
    const inp = this.input, p = this.player, hud = this.hud;
    if (inp.hit('KeyQ')) this.world.setShadows(!this.world.shadowsOn);
    this.world.timeScale = inp.down('KeyT') ? 24 / 15 : 24 / 600;

    if (this.state === 'dead') {
      this.stateT += dt;
      if (this.stateT > 3.2) this._respawn();
    } else if (this.state === 'play') {
      p.actions();
    }

    const steps = Math.max(1, Math.ceil(dt / (1 / 45)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      if (this.state === 'play') p.step(h, this.camYaw);
      this.traffic.update(h, { player: { x: p.px, z: p.pz }, wanted: this.state === 'play' ? this.stars : 0 });
    }
    if (this.state === 'play') {
      if (p.hp <= 0) this.die('wasted');
      this._updateWanted(dt);
      this._updateMission(dt);
    }
    p.updateMesh(dt);
    this._updateCamera(dt);
    this.world.update(dt, { x: p.px, z: p.pz });
    this._updateLights();
    this._updateHud(dt);
  }

  _updateLights() {
    const p = this.player, v = p.veh;
    for (let i = 0; i < 2; i++) {
      const l = this.lights[i];
      if (!v || this.world.nightF < 0.2) { l.intensity = 0; continue; }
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
    hud.setVehicle(p.veh ? p.veh.body : null);
    hud.setClock(this.world.hour);
    let hint = '';
    if (p.veh) { if (Math.abs(p.veh.body.speed) < 9) hint = 'F — Araçtan in'; }
    else {
      const e = this.traffic.nearestVehicle(p.x, p.z, 3.8);
      if (e && !e.body.wrecked) hint = 'F — Araca bin';
    }
    if (this.bustT > 0.2) hint = 'YAKALANIYORSUN! Kaç!';
    hud.setHint(hint);
    hud.tick(dt);
    const cops = this.traffic.copBodies();
    hud.drawMinimap({ x: p.px, z: p.pz }, this.camYaw + Math.PI, cops, this.mission, this.traffic.bodies);

    const sp = p.veh ? Math.abs(p.veh.body.speed) / p.veh.body.def.maxSpeed : 0;
    this.audio.setEngine(!!p.veh, sp, p.veh ? Math.max(0, p.veh.body.input.throttle) : 0);
    this.audio.setSiren(clamp(1 - (this.nearestCop ?? 999) / 110, 0, 1) * (this.stars > 0 ? 1 : 0.4), this.traffic.time);
  }

  run() {
    const loop = (t) => { this.frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
}
