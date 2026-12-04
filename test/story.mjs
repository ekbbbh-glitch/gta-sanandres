// Hikâye testi: sahte oyunla tüm adımları sırayla "oynar"; tıkanan adım olursa bulur
import { generateCity } from '../src/citydata.js';
import { Story, CHAPTERS, resolveAt, STORY_DEBT } from '../src/story.js';
let fails = 0;
const t = (c, m) => { console.log(c ? '✓' : '✗', m); if (!c) fails++; };

const city = generateCity();
const log = [];
const g = {
  city, stats: { sets: 0, meals: 0 }, money: 120, stars: 0, activeChar: 'deniz', flags: {},
  player: { veh: null, roof: null }, pos: { x: 0, z: 0 }, inside: null, _kind: null, _heli: -1, unlocked: [],
  hud: { toast: (m) => log.push('toast: ' + m) },
  ui: { say: (lines, cb) => { log.push(`diyalog(${lines.length})`); g.pending = cb; }, busy: () => false },
  phone: { addMessage: (f, x) => log.push(`sms ${f}`), incomingCall: (f, l, cb) => { log.push(`çağrı ${f}`); g.pending = cb; } },
  insideKind() { return this._kind; },
  addMoney(n) { this.money += n; },
  unlockChar(id) { this.unlocked.push(id); },
  setHeat(h) { this.stars = Math.floor(h); },
  spawnStoryCar(type, at) { log.push(`araç ${type}@${at ? 'ok' : 'YOK'}`); if (!at) fails++; },
  heliLandedAt(i) { return this._heli === i; },
  autosave() {},
};
g.story = new Story(g);
g.story.start();

// Adım başına "oyuncu" ne yapmalı
function act(s) {
  switch (s.t) {
    case 'dialogue': case 'call': if (g.pending) { const f = g.pending; g.pending = null; f(); } break;
    case 'goto': case 'deliver': { const p = resolveAt(g, s.at); if (!p) { fails++; console.log('✗ hedef çözülemedi', JSON.stringify(s.at)); } else g.pos = { x: p.x, z: p.z }; if (s.t === 'deliver') g.player.veh = { body: { wrecked: false } }; g.inside = null; break; }
    case 'enter': g._kind = s.kind; g.inside = {}; break;
    case 'vehicle': g.player.veh = { body: { wrecked: false } }; break;
    case 'workout': g.stats.sets += s.n; break;
    case 'eat': g.stats.meals += s.n; break;
    case 'wanted': g.stars = g.stars || 0; if (g.story.st.seen === undefined) g.stars = 2; if (g.stars > 0) { g.story.update(); g.stars = 0; } break;
    case 'roof': g.player.roof = {}; break;
    case 'heli': g._heli = s.pad; break;
    case 'money': g.money = Math.max(g.money, s.amount); break;
    default: break;
  }
}

let guard = 0, last = '';
while (!g.story.done && guard++ < 400) {
  const s = g.story.step;
  const key = `${g.story.ch}.${g.story.i}`;
  if (key === last) { act(s); }
  else { last = key; act(s); }
  g.story.update();
  // her adımda hedef/hedef metni çözümlenebilmeli
  g.story.objective(); g.story.target();
  // çağrı/diyalog bekleyen adımda callback verildi mi
  if (s.t === 'dialogue' || s.t === 'call') g.story.update();
}
t(g.story.done, `hikâye baştan sona tamamlandı (${guard} döngü)`);
t(g.unlocked.includes('kemal') && g.unlocked.includes('mira'), 'Kemal ve Mira açıldı: ' + g.unlocked.join(','));
t(g.flags === g.flags && g.story.flags.finished === true, "'finished' bayrağı kuruldu");
t(g.money >= 120 + 50 + 300 + 600 + 400 + 300 - STORY_DEBT - 1, `ekonomi tutarlı (son para: $${g.money})`);
const total = 50 + 300 + 3 * 200 + 400 + 300;
t(120 + total >= STORY_DEBT, `görevlerden gelen para borcu karşılıyor (120+${total} ≥ ${STORY_DEBT})`);
t(log.filter((x) => x.startsWith('toast: Bölüm')).length === CHAPTERS.length, `${CHAPTERS.length} bölüm başlığı gösterildi`);
console.log('  adım sayısı:', CHAPTERS.reduce((a, c) => a + c.steps.length, 0), '| günlük:', log.length, 'kayıt');
// Kayıt/geri yükleme
const j = JSON.parse(JSON.stringify(g.story.toJSON()));
const s2 = new Story(g); s2.restore(j);
t(s2.ch === g.story.ch && s2.done === g.story.done, 'kayıt/geri yükleme çalışıyor');
process.exit(fails ? 1 : 0);
