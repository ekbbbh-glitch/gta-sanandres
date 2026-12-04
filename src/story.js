// Hikâye modu: "Borç". Bölümler, görev adımları ve çalıştırıcı (oyundan bağımsız, test edilebilir)
// Oyun arayüzü (g): player, city, stats, money, stars, ui.say(lines, cb), phone, fx...

const DEBT = 1500;
export const STORY_DEBT = DEBT;

const SELIM = 'Selim Amca', KEMAL = 'Kemal', MIRA = 'Mira', BARON = 'Baron', DENIZ = 'Deniz', FATMA = 'Fatma Teyze';

export const CONTACTS = {
  selim: { name: SELIM, color: '#7cff3a' },
  kemal: { name: KEMAL, color: '#ff2fa0' },
  mira: { name: MIRA, color: '#a56bff' },
  baron: { name: 'Bilinmeyen Numara', color: '#ff5a5a' },
};

// Adım türleri: dialogue | goto | enter | vehicle | deliver | workout | eat | call | sms | wanted | roof | heli | money | switch | wait
export const CHAPTERS = [
  {
    title: 'Bölüm 1 · Yeni Başlangıç',
    steps: [
      { t: 'dialogue', text: 'Eve bak', lines: [
        { who: DENIZ, text: 'Yeni şehir, yeni daire... Ve Baron\'a 1500 dolar borç. Bir hafta süre verdi.' },
        { who: DENIZ, text: 'Telefona bir bakayım, Selim Amca bir şey yazmış mıydı?' } ] },
      { t: 'sms', from: 'selim', text: 'Deniz, aşağıdaki marketten geç. Sana bir iş buldum. Aç karnına iş olmaz, bir şeyler de ye.' },
      { t: 'goto', text: 'Binadan çık ve Selim Market\'e git', at: { poi: 'grocery', n: 0 }, r: 7 },
      { t: 'enter', text: 'Selim Market\'e gir', kind: 'grocery' },
      { t: 'dialogue', text: 'Selim Amca ile konuş', lines: [
        { who: SELIM, text: 'Hoş geldin evladım! Şehir sana göre mi?' },
        { who: DENIZ, text: 'Pek değil. Borcum var, Amca. Baron\'a.' },
        { who: SELIM, text: 'Baron mu... Dikkat et o adamla. Ama dur, önce karnını doyur. Kasadan bir şeyler al.' } ] },
      { t: 'eat', text: 'Kasadan bir şey al ve ye', n: 1 },
      { t: 'dialogue', text: 'Selim Amca ile konuş', lines: [
        { who: SELIM, text: 'Aferin. Şimdi iş: eski sedanımı kapının önüne park ettim. Mavi Market\'e bir koli götür.' },
        { who: SELIM, text: 'Kolide ne var diye sorma. Fatma Teyze sana ödeyecek.' } ],
        fx: { car: { type: 'sedan', near: { poi: 'grocery', n: 0 } }, money: 50, toast: 'Selim Amca +$50 verdi' } },
    ],
  },
  {
    title: 'Bölüm 2 · İlk Teslimat',
    steps: [
      { t: 'vehicle', text: 'Selim Amca\'nın arabasına bin (F)' },
      { t: 'deliver', text: 'Kolit\'i Mavi Market\'e götür (araçla)', at: { poi: 'grocery', n: 1 }, r: 9 },
      { t: 'dialogue', text: 'Fatma Teyze ile konuş', lines: [
        { who: FATMA, text: 'Selim\'in yeğeni sen misin? Koli tamam, al paranı.' },
        { who: FATMA, text: 'Baron\'un adamları bu mahallede dolaşıyor, gözünü aç evladım.' } ],
        fx: { money: 300, toast: '+$300', sms: { from: 'baron', text: 'Şehre yeni gelen biri para topluyormuş. Borcunu unutma Deniz. Süre doluyor.' } } },
    ],
  },
  {
    title: 'Bölüm 3 · Form Tut',
    steps: [
      { t: 'call', from: 'selim', text: 'Selim Amca\'nın aramasını aç (P)', lines: [
        { who: SELIM, text: 'Deniz, Baron\'un adamları ağır işçi gibi adamlar. Sen ise bir çöp adamsın!' },
        { who: SELIM, text: 'Demir Spor\'a git, Kemal\'i tanırım. Bir bak, kas yapmanın yolunu gösterir.' } ] },
      { t: 'goto', text: 'Demir Spor\'a git', at: { poi: 'gym', n: 0 }, r: 7 },
      { t: 'enter', text: 'Spor salonuna gir', kind: 'gym' },
      { t: 'dialogue', text: 'Kemal ile konuş', lines: [
        { who: KEMAL, text: 'Yeni yüz, ha? Selim yolladı demek. Kollarına bakılırsa hiç spor görmemişsin.' },
        { who: KEMAL, text: 'Dört set yap. Hareketlerin ritmini tutturmaya çalış, F ile tekrar say.' } ] },
      { t: 'workout', text: 'Herhangi bir aletle 4 set yap', n: 4 },
      { t: 'dialogue', text: 'Kemal ile konuş', lines: [
        { who: KEMAL, text: 'Fena değil. Ama kas bir günde olmaz; düzenli antrenman ve doğru beslenme şart.' },
        { who: KEMAL, text: 'Abur cubur yersen göbek çıkar, kasların erir. Yumurta, tavuk, süt, böyle ye.' },
        { who: KEMAL, text: 'Sana bir iş var, borcun için. Numaramı kaydet, aramamı bekle.' } ],
        fx: { unlock: 'kemal', toast: 'Kemal artık telefonunda ve oynanabilir!' } },
    ],
  },
  {
    title: 'Bölüm 4 · Zarf Turu',
    steps: [
      { t: 'sms', from: 'kemal', text: 'Eski müşterilerimden alacak var. Üç yere uğra: Kafe Orbit, Neon Burger, Dönerci Zeki. Her biri 200 verecek.' },
      { t: 'goto', text: 'Kafe Orbit\'e git', at: { poi: 'cafe', n: 0 }, r: 7, fx: { money: 200, toast: 'Kafe Orbit: +$200' } },
      { t: 'goto', text: 'Neon Burger\'e git', at: { poi: 'burger', n: 0 }, r: 7, fx: { money: 200, toast: 'Neon Burger: +$200' } },
      { t: 'goto', text: 'Dönerci Zeki\'ye git', at: { poi: 'doner', n: 0 }, r: 7, fx: { money: 200, toast: 'Dönerci Zeki: +$200' } },
      { t: 'dialogue', text: 'Telefona bak', lines: [
        { who: DENIZ, text: 'Üç zarf tamam. Ama arkamda sirenler var... Biri polisi aramış olmalı!' } ],
        fx: { heat: 2.2, toast: 'Polisten kaç!' } },
      { t: 'wanted', text: 'Polisten kurtul (yıldızlar kaybolana kadar)' },
    ],
  },
  {
    title: 'Bölüm 5 · Çatıdan Çatıya',
    steps: [
      { t: 'call', from: 'mira', text: 'Bilinmeyen aramayı aç (P)', lines: [
        { who: MIRA, text: 'Deniz? Ben Mira. Kemal numaranı verdi. Şehirdeki kameraların yarısını ben yönetirim.' },
        { who: MIRA, text: 'Atlas Kule\'nin çatısında helikopterim var. Yukarı çık, seni Zirve Plaza\'ya götürmem gerek.' } ] },
      { t: 'goto', text: 'Atlas Kule\'ye git', at: { tower: 0 }, r: 7 },
      { t: 'enter', text: 'Atlas Kule\'ye gir', kind: 'tower' },
      { t: 'roof', text: 'Asansörle üst kata çık, merdivenle çatıya ulaş' },
      { t: 'dialogue', text: 'Mira ile konuş', lines: [
        { who: MIRA, text: 'Geç kaldın. Neyse, helikopteri kullanmayı biliyor musun? W/S ileri-geri, A/D dön, Boşluk yüksel, Shift alçal.' },
        { who: MIRA, text: 'Zirve Plaza\'nın çatısına in. Orada Baron\'un kasasını açacak şifreyi indireceğim.' } ],
        fx: { unlock: 'mira', toast: 'Mira artık telefonunda ve oynanabilir!' } },
      { t: 'heli', text: 'Helikopterle Zirve Plaza\'nın çatısına in', pad: 1 },
      { t: 'dialogue', text: 'Mira ile konuş', lines: [
        { who: MIRA, text: 'İndik! Şifre bende. Ödül payın: 400.' },
        { who: MIRA, text: 'Ama Baron biliyor. Polisi üstümüze saldı.' } ],
        fx: { money: 400, toast: '+$400' } },
    ],
  },
  {
    title: 'Bölüm 6 · Kaçış',
    steps: [
      { t: 'sms', from: 'baron', text: 'Kasaya el uzattınız. Polisi peşinize taktım. Borcu ödemeden bu şehirden çıkamazsınız.', fx: { heat: 3.3, toast: 'Baron polisi üstüne saldı!' } },
      { t: 'wanted', text: 'Üç yıldızlı kovalamacadan kurtul' },
      { t: 'dialogue', text: 'Telefona bak', lines: [
        { who: KEMAL, text: 'Sağ salimsin demek. Baron seni bekliyor, ödeyeceğin parayı topla.' } ],
        fx: { money: 300, toast: 'Kemal +$300 yolladı' } },
    ],
  },
  {
    title: 'Bölüm 7 · Hesaplaşma',
    steps: [
      { t: 'money', text: `Borç için $${DEBT} topla (yan işler, antrenman ve yemek de serbest)`, amount: DEBT },
      { t: 'sms', from: 'baron', text: 'Paranı topladığını duydum. Depoda buluşalım. Yalnız gel.' },
      { t: 'goto', text: 'Baron\'un deposuna git (haritadaki işaret)', at: { xy: [-250, -250] }, r: 10 },
      { t: 'dialogue', text: 'Baron ile konuş', lines: [
        { who: BARON, text: 'Geldin demek. Parayı getirdin mi?' },
        { who: DENIZ, text: 'Hepsi burada. 1500 dolar. Borcum bitti.' },
        { who: BARON, text: '...Bu şehirde söz verenin sözünü tutması nadirdir. Defol git, kimse sana dokunmaz.' } ],
        fx: { pay: DEBT, toast: 'Borç ödendi!' } },
      { t: 'dialogue', text: 'Telefona bak', lines: [
        { who: SELIM, text: 'Baron\'u yendin mi evladım? Gurur duydum. Market her zaman açık.' },
        { who: DENIZ, text: 'Hikâye burada bitmiyor. Şehir hâlâ benim.' } ],
        fx: { sms: { from: 'selim', text: 'Tebrikler Deniz! Artık serbestsin. Spor yap, güzel ye, şehri keşfet.' }, flag: 'finished' } },
    ],
  },
];

// ---------------- Yardımcılar ----------------
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Adımdaki konum tanımını dünya koordinatına çevirir
export function resolveAt(g, at) {
  if (!at) return null;
  const city = g.city;
  if (at.xy) return { x: at.xy[0], z: at.xy[1] };
  if (at.poi) {
    const list = city.specials.filter((s) => s.kind === at.poi);
    const sp = list[at.n || 0];
    if (!sp) return null;
    const d = city.buildings[sp.bid].door;
    return { x: d.ix, z: d.iz };
  }
  if (at.tower !== undefined) {
    const p = city.helipads[at.tower];
    if (!p) return null;
    const d = city.buildings[p.bid].door;
    return { x: d.ix, z: d.iz };
  }
  return null;
}

function applyFx(g, fx) {
  if (!fx) return;
  if (fx.money) g.addMoney(fx.money);
  if (fx.pay) g.addMoney(-fx.pay);
  if (fx.sms) g.phone.addMessage(fx.sms.from, fx.sms.text);
  if (fx.unlock) g.unlockChar(fx.unlock);
  if (fx.heat) g.setHeat(fx.heat);
  if (fx.car) g.spawnStoryCar(fx.car.type, resolveAt(g, fx.car.near));
  if (fx.toast) g.hud.toast(fx.toast, '#7dff8a');
  if (fx.flag) g.story.flags[fx.flag] = true;
}

const H = {
  dialogue: { enter: (g, s, st) => g.ui.say(s.lines, () => { st.done = true; }), check: (g, s, st) => !!st.done },
  call: {
    enter: (g, s, st) => g.phone.incomingCall(s.from, s.lines, () => { st.done = true; }),
    check: (g, s, st) => !!st.done,
  },
  sms: { enter: (g, s, st) => { g.phone.addMessage(s.from, s.text); st.done = true; }, check: (g, s, st) => !!st.done },
  goto: { check: (g, s) => !g.inside && g.player.alive !== false && dist(g.pos, resolveAt(g, s.at)) < (s.r || 6) },
  enter: { check: (g, s) => g.insideKind() === s.kind },
  vehicle: { check: (g) => !!g.player.veh },
  deliver: { check: (g, s) => !!g.player.veh && !g.player.veh.body.wrecked && !g.inside && dist(g.pos, resolveAt(g, s.at)) < (s.r || 9) },
  workout: { check: (g, s, st) => g.stats.sets - st.base.sets >= s.n },
  eat: { check: (g, s, st) => g.stats.meals - st.base.meals >= s.n },
  wanted: { enter: (g, s, st) => { st.seen = g.stars > 0; }, check: (g, s, st) => { if (g.stars > 0) st.seen = true; return st.seen && g.stars === 0; } },
  roof: { check: (g) => !!g.player.roof },
  heli: { check: (g, s) => g.heliLandedAt(s.pad) },
  money: { check: (g, s) => g.money >= s.amount },
  switch: { check: (g, s) => g.activeChar === s.to },
  wait: { enter: (g, s, st) => { st.t = 0; }, check: (g, s, st) => (st.t += 0.016) > (s.sec || 3) },
};

export class Story {
  constructor(g) {
    this.g = g;
    this.ch = 0; this.i = 0;
    this.done = false;
    this.flags = {};
    this.st = {};
    this.active = false;
  }

  get step() { const c = CHAPTERS[this.ch]; return c ? c.steps[this.i] : null; }

  start() { this.active = true; this._enter(); }

  _enter() {
    const g = this.g, s = this.step;
    if (!s) { this.done = true; return; }
    this.st = { base: { sets: g.stats.sets, meals: g.stats.meals } };
    if (this.i === 0) g.hud.toast(CHAPTERS[this.ch].title, '#ffd23f', 3.2);
    const h = H[s.t];
    if (h.enter) h.enter(g, s, this.st);
  }

  update() {
    if (!this.active || this.done) return;
    const g = this.g, s = this.step;
    if (!s) { this.done = true; return; }
    if (g.ui.busy()) return;                 // diyalog / menü açıkken ilerleme olmaz
    if (H[s.t].check(g, s, this.st)) this._complete();
  }

  _complete() {
    const s = this.step;
    applyFx(this.g, s.fx);
    this.i++;
    if (this.i >= CHAPTERS[this.ch].steps.length) { this.ch++; this.i = 0; this.g.autosave && this.g.autosave(); }
    this._enter();
  }

  objective() {
    if (!this.active || this.done) return '';
    const s = this.step;
    return s ? (s.text || '') : '';
  }

  // Haritadaki hedef nokta (yoksa null)
  target() {
    if (!this.active || this.done) return null;
    const s = this.step;
    if (!s) return null;
    if (s.at) return resolveAt(this.g, s.at);
    if (s.t === 'enter' || s.t === 'roof') {
      const g = this.g;
      if (s.kind === 'tower' || s.t === 'roof') return resolveAt(g, { tower: 0 });
      return resolveAt(g, { poi: s.kind, n: 0 });
    }
    if (s.t === 'heli') {
      const p = this.g.city.helipads[s.pad];
      return p ? { x: p.x, z: p.z } : null;
    }
    return null;
  }

  toJSON() { return { ch: this.ch, i: this.i, done: this.done, flags: this.flags, active: this.active }; }
  restore(d) {
    if (!d) return;
    this.ch = d.ch; this.i = d.i; this.done = d.done; this.flags = d.flags || {}; this.active = d.active;
  }
  resume() { if (this.active && !this.done) this._enter(); }
}
