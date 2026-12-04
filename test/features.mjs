// Yeni özelliklerin entegrasyon testi (sahte three.js + sahte DOM)
import { fake } from './stub/three.mjs';
globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, AudioContext: undefined, webkitAudioContext: undefined };
globalThis.document = fake();
globalThis.requestAnimationFrame = () => 0;
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };

const errors = [];
const fail = (m) => { errors.push(m); console.log('✗', m); };
const ok = (m) => console.log('✓', m);
const check = (c, m) => (c ? ok(m) : fail(m));

const { Game } = await import('../src/game.js');
const { derived } = await import('../src/body.js');
const game = new Game(fake());
const inp = game.input;
const press = (c) => { inp.keys.add(c); inp.pressed.add(c); };
const release = (c) => inp.keys.delete(c);
let now = 0;
const tick = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { now += dt * 1000; game.frame(now); } };
const tap = (c) => { press(c); tick(1); release(c); tick(1); };
const settle = () => tick(60);               // geçiş efekti bitsin
const B = game.city.buildings;

game.begin('story'); tick(5);
check(!!game.inside && game.insideKind() === 'home', 'hikâye evde başlar (3B)');
check(game.inside.floor === 3, 'ev 3. katta');
check(game.story.active && game.story.objective().length > 0, 'hikâye hedefi var: ' + game.story.objective());
// Açık diyalogları kapat
for (let i = 0; i < 20 && game.ui.busy(); i++) { tap('Enter'); }
game.ui.queue = []; if (game.ui.dlg) game.ui._closeDialog();
game.story.active = false; game.phone.messages = []; game.phone.ringing = null;   // geri kalan testler hikâyeden bağımsız
const spots = game.inside.plan.spots.map((s) => s.kind);
for (const k of ['bed', 'fridge', 'home']) check(spots.includes(k), `ev: ${k} noktası var`);

// Yatak: uyu
const bed = game.inside.plan.spots.find((s) => s.kind === 'bed');
game.player.x = 6000 + bed.x; game.player.z = bed.z; tick(2);
check(game.contextAction() && /Uyu/.test(game.contextAction().text), 'yatakta F — Uyu');
game.body.fatigue = 0.8; game.world.time = 20;
game.openBed(); game.ui.menu.items[1].onPick(); settle();
check(game.body.fatigue === 0 && Math.abs(game.world.time - 4) < 0.5, 'uyku: yorgunluk sıfır, saat ilerledi');

// Buzdolabı: bedava yemek
const fr = game.inside.plan.spots.find((s) => s.kind === 'fridge');
game.player.x = 6000 + fr.x; game.player.z = fr.z; tick(2);
const m0 = game.stats.meals;
game.openShop('home', 'Ev', true); game.ui.menu.items[0].onPick(); game.ui.closeMenu();
check(game.stats.meals === m0 + 1, 'buzdolabından yemek yenildi');

// Gardırop
game.openWardrobe(); game.ui.menu.items[2].onPick();
check(game.chars.deniz.outfit === 2, 'gardırop: kıyafet değişti');

// Asansörle lobiye in, dışarı çık
game.openElevator(); const n = game.ui.menu.items.length;
check(n >= 4, `asansör menüsünde ${n} kat`);
game.ui.menu.items[n - 1].onPick(); settle();
check(game.inside && game.inside.floor === 0, 'asansör: lobiye inildi');
const ex = game.inside.plan.spots.find((s) => s.kind === 'exit');
game.player.x = 6000 + ex.x; game.player.z = ex.z; tick(2);
check(/Dışarı/.test(game.contextAction().text), 'lobide F — Dışarı çık');
game.contextAction().run(); settle();
check(!game.inside, 'binadan çıkıldı');

// Merdiven: tekrar gir, yukarı çık
const home = B[game.home.bid];
game.player.placeAt(home.door.ix, home.door.iz, 0); tick(2);
check(/gir/.test(game.contextAction()?.text || ''), 'kapı önünde F — gir');
game.contextAction().run(); settle();
check(game.inside && game.inside.floor === 0, 'eve/binaya girildi');
const st = game.inside.plan.spots.find((s) => s.kind === 'stairs');
game.player.x = 6000 + st.x; game.player.z = st.z; tick(2);
game.openStairs(st); game.ui.menu.items[0].onPick(); settle();
check(game.inside.floor === 1, 'merdiven: 1. kata çıkıldı');
tap('KeyG'); tick(2);
const st1 = game.inside.plan.spots.find((s) => s.kind === 'stairs');
game.player.x = 6000 + st1.x; game.player.z = st1.z; tick(2);
tap('KeyG'); settle();
check(game.inside.floor === 0, 'G: merdivenle aşağı inildi');
game.exitBuilding(); settle();

// Tüm özel binalara gir ve çık, her biri için planın spotları var
let enterFail = 0;
for (const s of game.city.specials) {
  const b = B[s.bid];
  game.player.placeAt(b.door.ix, b.door.iz, 0); tick(2);
  const a = game.contextAction(); if (!a || !/gir/.test(a.text)) { enterFail++; continue; }
  a.run(); settle();
  if (!game.inside || game.insideKind() !== s.kind) enterFail++;
  game.exitBuilding(); settle();
}
check(enterFail === 0, `${game.city.specials.length} özel bina girilebilir`);

// Spor salonu: set yap, kas artsın
const gym = game.city.specials.find((s) => s.kind === 'gym');
const gb = B[gym.bid];
game.player.placeAt(gb.door.ix, gb.door.iz, 0); tick(2);
game.contextAction().run(); settle();
const eq = game.inside.plan.spots.find((s) => s.kind === 'bench' || s.kind === 'squat' || s.kind === 'dumbbell');
game.player.x = 6000 + eq.x; game.player.z = eq.z; tick(2);
const a = game.contextAction();
check(a && /F — /.test(a.text), 'salonda ekipman: ' + a?.text);
const muscle0 = game.body.muscle, sets0 = game.stats.sets;
for (let set = 0; set < 10; set++) {
  game.body.fatigue = 0;
  game.contextAction().run();
  for (let r = 0; r < 8; r++) { const w = game.ui.wo; if (!w) break; w.pos = (w.z0 + w.z1) / 2; game.ui._woPress(); }
  tick(2);
}
check(game.stats.sets - sets0 === 10, `10 set sayıldı (${game.stats.sets})`);
const gain = game.body.muscle - muscle0;
check(gain > 0 && gain < 0.08, `kas yavaş artıyor: +${(gain * 100).toFixed(2)}%`);
check(!game.player.exercise, 'antrenman sonrası animasyon kapandı');

// Bar: yemek ve göbek
const bar = game.inside.plan.spots.find((s) => s.kind === 'counter');
game.player.x = 6000 + bar.x; game.player.z = bar.z; tick(2);
game.money = 500;
game.openShop('gym', 'Bar'); check(game.ui.menu.items.length === 3, 'bar menüsü');
game.ui.closeMenu();
game.exitBuilding(); settle();

// Junk food: göbek büyür, kas azalır
game.money = 5000;
const f0 = game.body.fat, mu0 = game.body.muscle;
for (let i = 0; i < 40; i++) game.buyFood('burger', false);
check(game.body.fat > f0 + 0.1, `burger: yağ ${(f0 * 100).toFixed(0)}→${(game.body.fat * 100).toFixed(0)}%`);
check(game.body.muscle < mu0, 'burger: kas azaldı');
check(derived(game.body).belly >= 0, 'göbek değeri hesaplandı');

// Park spor
const park = game.city.parks.find((p) => p.kind === 'calisthenics');
const ps = park.spots.find((s) => s.kind === 'pullup');
game.player.placeAt(ps.x, ps.z, 0); tick(2);
game.body.fatigue = 0;
check(/Barfiks/.test(game.contextAction()?.text || ''), 'parkta barfiks');
game.contextAction().run(); tick(2);
check(!!game.ui.wo && !!game.player.exercise, 'barfiks antrenmanı başladı');
game.ui.endWorkout(false); tick(2);
const sw = (game.city.parks.find((p) => p.kind === 'playground')).spots.find((s) => s.kind === 'swing');
game.player.placeAt(sw.x, sw.z, 0); tick(2);
check(/Salıncak/.test(game.contextAction()?.text || ''), 'oyun parkında salıncak');
game.contextAction().run(); tick(2); press('KeyW'); tick(2); release('KeyW'); tick(2);
check(!game.player.exercise, 'salıncaktan kalkıldı');

// Çatı ve helikopter
const pad = game.city.helipads[0], tb = B[pad.bid];
game.player.placeAt(tb.door.ix, tb.door.iz, 0); tick(2);
game.contextAction().run(); settle();
check(game.insideKind() === 'tower', 'kuleye girildi');
game.openElevator(); game.ui.menu.items[0].onPick(); settle();
const top = game.inside.floor;
check(top >= 5, `kulenin üst katı: ${top}`);
const ss = game.inside.plan.spots.find((s) => s.kind === 'stairs');
check(ss && ss.data.roof, 'üst katta çatı merdiveni');
game.player.x = 6000 + ss.x; game.player.z = ss.z; tick(2);
game.openStairs(ss); game.ui.menu.items[0].onPick(); settle();
check(!game.inside && !!game.player.roof, 'çatıya çıkıldı');
check(Math.abs(game.player.y - pad.y) < 0.05, 'çatı yüksekliğinde');
// Helikopterin yanına yürü
const heli = game.helis[0];
game.player.x = heli.body.x + 3; game.player.z = heli.body.z; tick(2);
check(/Helikopter/.test(game.contextAction()?.text || ''), 'F — Helikoptere bin');
game.contextAction().run(); tick(2);
check(!!game.player.heli, 'helikoptere binildi');
press('Space'); tick(60 * 6); 
check(heli.body.y > pad.y + 10, `havalandı: ${(heli.body.y - pad.y).toFixed(1)} m`);
release('Space');
press('KeyW'); tick(60 * 3); release('KeyW');
check(Math.hypot(heli.body.x - pad.x, heli.body.z - pad.z) > 20, 'helikopter ileri uçtu');
// İkinci pede in
const p2 = game.city.helipads[1];
heli.body.x = p2.x; heli.body.z = p2.z; heli.body.y = p2.y + 20; heli.body.vx = heli.body.vz = heli.body.fwd = 0;
press('ShiftLeft'); tick(60 * 12); release('ShiftLeft');
check(heli.body.onGround && !heli.body.wrecked, `pede inildi (sağlık ${heli.body.health.toFixed(0)})`);
check(game.heliLandedAt(1), `heliLandedAt(1) d=${Math.hypot(heli.body.x - p2.x, heli.body.z - p2.z).toFixed(1)} og=${heli.body.onGround} same=${game.player.heli === game.helis[1]} idx0=${game.player.heli === game.helis[0]}`);
tick(60 * 3);
const ex2 = game.contextAction();
check(ex2 && /in/.test(ex2.text), 'F — Helikopterden in');
ex2.run(); tick(2);
check(!game.player.heli && !!game.player.roof, 'çatıya inildi');
// Çatıdan kapıya
game.player.placeAt(p2.hatch.x, p2.hatch.z - 2.6, p2.y); game.player.roof = game.roofs[1]; tick(2);
check(/Merdiven/.test(game.contextAction()?.text || ''), 'çatıda kapı: ' + game.contextAction()?.text);
game.contextAction().run(); settle();
check(!!game.inside && !game.player.roof, 'çatıdan içeri girildi');
game.exitBuilding(); settle();

// Karakter değiştirme
check(!game.chars.kemal.unlocked, 'Kemal başta kilitli');
game.unlockChar('kemal');
check(game.chars.kemal.unlocked, 'Kemal açıldı');
game.player.placeAt(11, 11, 0); const before = { x: game.player.x, z: game.player.z };
game.switchChar('kemal'); settle();
check(game.activeChar === 'kemal', 'Kemal aktif');
check(Math.abs(game.body.muscle - game.chars.kemal.body.muscle) < 1e-9, 'Kemal\'in kendi vücudu');
check(game.idle.deniz && game.chars.deniz.pos && Math.hypot(game.chars.deniz.pos.x - before.x, game.chars.deniz.pos.z - before.z) < 1, 'Deniz bıraktığı yerde duruyor');
game.switchChar('deniz'); settle();
check(game.activeChar === 'deniz' && Math.hypot(game.player.x - before.x, game.player.z - before.z) < 3, 'Deniz\'e dönüldü');

// Telefon
game.phone.addMessage('selim', 'test mesajı');
check(game.phone.unread === 1, 'mesaj geldi');
tap('KeyP'); check(game.phone.open, 'telefon açıldı');
game.phone.app = 'health'; game.phone.render(); game.phone.app = 'messages'; game.phone.render();
check(game.phone.unread === 0, 'mesajlar okundu');
for (const a of ['calls', 'chars', 'jobs', 'taxi', 'settings']) { game.phone.app = a; game.phone.render(); }
ok('telefon uygulamaları çizildi');
tap('Backspace'); tap('Backspace'); check(!game.phone.open, 'telefon kapandı');

// Harita ve taksi
tap('KeyM'); check(game.bigmap.open, 'M: büyük harita açıldı');
game.setWaypoint(-160, 160); tap('KeyM'); check(!game.bigmap.open, 'M: harita kapandı');
game.money = 1000; const fare = game.taxiFare(); check(fare >= 10, `taksi ücreti $${fare}`);
game.heat = 0; game.callTaxi(); settle();
check(Math.hypot(game.player.x + 160, game.player.z - 160) < 12 && !game.waypoint, 'taksi hedefe bıraktı');

// Kayıt / yükleme
game.money = 777; game.body.muscle = 0.42; game.saveGame();
check(!!store['neon-sehir-save-v1'], 'kayıt yazıldı');
const g2 = new Game(fake()); g2.begin('story'); 
check(g2.money === 777 && Math.abs(g2.chars.deniz.body.muscle - 0.42) < 1e-6, 'kayıt yüklendi');

// Hikâye ilk bölümü ilerliyor (yeni oyun)
const g3 = new Game(fake()); delete store['neon-sehir-save-v1'];


// Uzun simülasyon: NaN yok, istisna yok
let nan = 0;
for (let i = 0; i < 60 * 120; i++) { tick(1); if (!Number.isFinite(game.player.x) || !Number.isFinite(game.camera.position.x)) nan++; }
check(nan === 0, '2 dk sonra NaN yok');

console.log(errors.length ? `\n${errors.length} HATA` : '\nTÜM ÖZELLİK TESTLERİ GEÇTİ');
process.exit(errors.length ? 1 : 0);
