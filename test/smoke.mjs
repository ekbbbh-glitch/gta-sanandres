// Uçtan uca duman testi: sahte three.js + sahte DOM ile Game'i çalıştırır.
// Çalıştırma: node --import ./test/register.mjs test/smoke.mjs
import { fake } from './stub/three.mjs';

globalThis.window = {
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener() {}, AudioContext: undefined, webkitAudioContext: undefined,
};
globalThis.document = fake();
globalThis.requestAnimationFrame = () => 0;

const errors = [];
const fail = (m) => { errors.push(m); console.log('✗', m); };
const ok = (m) => console.log('✓', m);

const { Game } = await import('../src/game.js');
const { groundAt } = await import('../src/player.js');

const game = new Game(fake());
ok('Game oluşturuldu');
game.begin('free');
game.state = 'play';
game.paused = false;

const inp = game.input;
const press = (c) => { inp.keys.add(c); inp.pressed.add(c); };
const release = (c) => inp.keys.delete(c);
let now = 0;
const tick = (n = 1, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) { now += dt * 1000; game.frame(now); }
};

// 1) Yürüme
tick(5);
const x0 = game.player.x, z0 = game.player.z;
press('KeyW'); tick(120); release('KeyW');
const walked = Math.hypot(game.player.x - x0, game.player.z - z0);
walked > 2 ? ok(`yürüme: ${walked.toFixed(1)} m`) : fail('oyuncu yürümedi');

// 2) Sınır dışına çıkmama / binaya girmeme (rastgele yürüyüş)
let bad = 0;
const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
for (let s = 0; s < 60; s++) {
  const k = keys[s % 4];
  press(k); press('ShiftLeft'); tick(30); release(k);
  const out = { dx: 0, dz: 0, hit: false };
  game.map.push(game.player.x, game.player.z, 0.3, out);
  if (out.hit) bad++;
}
release('ShiftLeft');
bad === 0 ? ok('yürürken bina içine girilmedi') : fail(`binaya girildi: ${bad}`);

// 3) Araca binme
game.player.respawn(11, 11);
tick(3);
const near = game.traffic.nearestVehicle(game.player.x, game.player.z, 3.8);
if (!near) {
  // En yakın aracın yanına ışınla
  const e = game.traffic.vehicles.find((v) => v.body.kind === 'parked');
  game.player.x = e.body.x + 2.5; game.player.z = e.body.z;
}
press('KeyF'); tick(2); release('KeyF');
game.player.veh ? ok('araca binildi (' + game.player.veh.body.type + ')') : fail('araca binilemedi');

// 4) Sürüş
if (game.player.veh) {
  const b = game.player.veh.body;
  // Açık bir yolun ortasına koy (park şeridinde sıkışmasın)
  b.x = -200; b.z = 0; b.heading = Math.PI / 2; b.speed = 0; b.vx = b.vz = 0;
  const sx = b.x, sz = b.z;
  press('KeyW'); tick(180);
  const sp = b.speed;
  sp > 8 ? ok(`hızlandı: ${(sp * 3.6).toFixed(0)} km/s`) : fail(`araç hızlanmadı: ${sp}`);
  press('KeyD'); tick(60); release('KeyD');
  tick(60); release('KeyW');
  press('KeyS'); tick(180); release('KeyS');
  Math.hypot(b.x - sx, b.z - sz) > 10 ? ok('araç ilerledi') : fail('araç yerinde kaldı');
  Number.isFinite(b.x) && Number.isFinite(b.z) ? ok('araç konumu sonlu') : fail('araç konumu NaN');
}

// 5) Binalara çarpma: sürekli bir yöne gaz
if (game.player.veh) {
  const b = game.player.veh.body;
  press('KeyW');
  for (let i = 0; i < 60 * 40; i++) {
    tick(1);
    if (game.state === 'dead') break;
    if (i % 300 === 0) { press('KeyD'); tick(40); release('KeyD'); }
  }
  release('KeyW');
  const out = { dx: 0, dz: 0, hit: false };
  game.map.push(b.x, b.z, 0.3, out);
  !out.hit ? ok('araç binanın içinde kalmadı') : fail('araç binanın içinde');
}

// 6) Arananlık / polis
game.state = 'play';
game.addHeat(2.5, 'Test');
game.stars >= 2 ? ok(`arananlık: ${game.stars} yıldız`) : fail('yıldız artmadı');
tick(60 * 6);
const cops = game.traffic.copBodies();
const starsNow = game.stars;
cops.length >= Math.max(2, starsNow * 2) ? ok(`polis sayısı: ${cops.length} (${starsNow} yıldız)`) : fail(`polis az: ${cops.length} (${starsNow} yıldız)`);

// 7) Yakalanma
game.player.veh && (press('KeyF'), tick(2), release('KeyF'));
game.state = 'play';
game.player.respawn(11, 11);
game.heat = 2.2;
const cop = game.traffic.vehicles.find((v) => v.body.kind === 'police');
cop.body.x = game.player.x + 2; cop.body.z = game.player.z + 2; cop.ai = null; cop.body.speed = 0; cop.body.vx = cop.body.vz = 0;
tick(60 * 4);
(game.state === 'dead' && game.deathKind === 'busted') ? ok('yakalanma çalıştı') : fail('yakalanma olmadı, durum: ' + game.state);
tick(60 * 4);
game.state === 'play' ? ok('yakalandıktan sonra yeniden doğdu') : fail('yeniden doğma olmadı');

// 8) Ölüm
game.player.hp = 0; tick(2);
game.state === 'dead' && game.deathKind === 'wasted' ? ok('ölüm çalıştı') : fail('ölüm olmadı');
tick(60 * 4);
game.state === 'play' && game.player.hp === 100 ? ok('ölümden sonra yeniden doğdu') : fail('ölümden sonra canlanma yok');

// 9) Görev
const m = game.mission;
game.player.x = m.x; game.player.z = m.z; game.player.y = groundAt(m.x, m.z);
const money0 = game.money;
tick(3);
game.money > money0 ? ok(`görev ödülü: +$${game.money - money0}`) : fail('görev tamamlanmadı');

// 10) Yumruk
game.player.respawn(11, 11);
const ped = game.traffic.peds[0];
ped.x = game.player.x + 1; ped.z = game.player.z; ped.dead = false;
game.player.heading = Math.PI / 2;
inp.clicked = true; tick(1);
ped.dead ? ok('yumruk yayayı yere serdi') : fail('yumruk işe yaramadı');

// 11) Uzun süre simülasyon: 5 dakika, NaN ve patlama kontrolü
game.player.respawn(11, 11);
game.heat = 0;
let nan = 0;
for (let i = 0; i < 60 * 300; i++) {
  tick(1);
  if (i % 600 === 0) {
    for (const v of game.traffic.vehicles) {
      if (!Number.isFinite(v.body.x) || !Number.isFinite(v.body.z) || !Number.isFinite(v.body.heading)) nan++;
    }
    for (const p of game.traffic.peds) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) nan++;
  }
}
nan === 0 ? ok('5 dk simülasyon: NaN yok') : fail(`NaN değerleri: ${nan}`);

console.log(errors.length ? `\n${errors.length} HATA` : '\nTÜM TESTLER GEÇTİ');
process.exit(errors.length ? 1 : 0);
