import { createBody, doRep, finishSet, eat, tick, sleep, derived, bodyLabel, REPS_PER_SET } from '../src/body.js';
import { FOODS } from '../src/items.js';
let fails = 0;
const t = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fails++; };

// 1) Spor salonu: günde 4 set, 30 gün
const b = createBody(0.15, 0.24);
for (let day = 0; day < 30; day++) {
  for (let s = 0; s < 4; s++) { for (let r = 0; r < REPS_PER_SET; r++) doRep(b, 'bench', 0.85); finishSet(b); }
  sleep(b, 8); tick(b, 16, true);
}
console.log('  30 gün gym:', JSON.stringify({ muscle: +b.muscle.toFixed(3), fat: +b.fat.toFixed(3) }), bodyLabel(b));
t(b.muscle > 0.3 && b.muscle < 0.7, 'ayda anlamlı ama aşırı olmayan kas artışı');
t(b.fat < 0.24, 'spor yağı azaltıyor');

// 2) Tek oturumda yorgunluk: 12 set arka arkaya kazanç düşmeli
const c = createBody();
const gains = [];
for (let s = 0; s < 12; s++) { let g = 0; for (let r = 0; r < REPS_PER_SET; r++) g += doRep(c, 'pullup', 0.9).gain; gains.push(g); }
t(gains[11] < gains[0] * 0.6, `yorgunlukla kazanç düşüyor (${gains[0].toFixed(4)} → ${gains[11].toFixed(4)})`);

// 3) Abur cubur: 15 gün, günde 3 burger menü + kola, spor yok
const d = createBody(0.5, 0.25);
const belly0 = derived(d).belly, arm0 = derived(d).arm;
for (let day = 0; day < 15; day++) {
  for (let i = 0; i < 3; i++) { eat(d, FOODS.burger); eat(d, FOODS.kola); }
  tick(d, 24, false);
}
console.log('  15 gün junk:', JSON.stringify({ muscle: +d.muscle.toFixed(3), fat: +d.fat.toFixed(3) }), bodyLabel(d), 'göbek', derived(d).belly.toFixed(2));
t(derived(d).belly > belly0 && derived(d).belly > 0.3, 'göbek çıkıyor');
t(derived(d).arm < arm0, 'kollar küçülüyor (kaslar gidiyor)');
t(d.fat < 1 && d.muscle >= 0, 'değerler sınırlar içinde');

// 4) Sağlıklı beslenme göbek yapmamalı
const e = createBody(0.3, 0.2);
for (let day = 0; day < 15; day++) { for (const f of ['yumurta', 'tavuk', 'salata', 'muz']) eat(e, FOODS[f]); tick(e, 24, true); }
console.log('  15 gün sağlıklı:', JSON.stringify({ muscle: +e.muscle.toFixed(3), fat: +e.fat.toFixed(3) }));
t(derived(e).belly < 0.2, 'sağlıklı yemek göbek yapmıyor');

// 5) Hareketsizlik: 10 oyun günü kas kaybı yavaş
const f = createBody(0.5, 0.25);
for (let i = 0; i < 10; i++) tick(f, 24, false);
console.log('  10 gün hareketsiz:', +f.muscle.toFixed(3));
t(f.muscle < 0.5 && f.muscle > 0.4, 'hareketsizlikte kas yavaş erir');
process.exit(fails ? 1 : 0);
