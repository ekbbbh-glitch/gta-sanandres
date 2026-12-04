// Telefon: arama, mesajlar, sağlık, karakter değiştirme, görevler, taksi, ayarlar
import { CONTACTS, CHAPTERS } from './story.js';
import { CHAR_DEFS, CHAR_ORDER } from './characters.js';
import { derived, bodyLabel } from './body.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const clockStr = (h) => `${pad2(Math.floor(h))}:${pad2(Math.floor((h % 1) * 60))}`;

const APPS = [
  ['calls', 'Arama', '📞'], ['messages', 'Mesajlar', '💬'], ['health', 'Sağlık', '💪'], ['chars', 'Karakter', '👥'],
  ['jobs', 'Görevler', '🎯'], ['map', 'Harita', '🗺️'], ['taxi', 'Taksi', '🚕'], ['settings', 'Ayarlar', '⚙️'],
];

// Aramada rastgele sohbet cümleleri (hikâyeden bağımsız)
const CHAT = {
  selim: ['Market hep açık evladım, aç kalma.', 'Şehirde dikkatli ol. Trafik de polis de acımasız.', 'Yumurta, süt, muz... Kemal\'in dediği gibi ye.'],
  kemal: ['Salon seni bekliyor. Düzenli antrenman, düzenli yemek.', 'Abur cuburdan uzak dur, göbek bir günde çıkar.', 'Dinlenmeyi de ihmal etme. Uyku kası büyütür.'],
  mira: ['Şehirdeki kameraların yarısı bende. Bir sorun olursa ara.', 'Atlas Kule\'nin çatısı hep güvenli.', 'Helikopterle trafikten kaçmak en iyisi.'],
};

export class Phone {
  constructor(game) {
    this.g = game;
    this.open = false;
    this.app = null;            // null: ana ekran
    this.sel = 0;
    this.messages = [];         // { from, text, time, read }
    this.ringing = null;        // { from, lines, cb }
    this.box = null;
    this._ringT = 0;
  }

  get unread() { return this.messages.filter((m) => !m.read).length; }

  addMessage(fromKey, text) {
    const g = this.g;
    this.messages.unshift({ from: fromKey, text, time: clockStr(g.world.hour), read: false });
    const n = (CONTACTS[fromKey] || {}).name || fromKey;
    g.hud.toast(`💬 ${n}: yeni mesaj (P)`, '#7cff3a', 3);
    g.audio.tone(880, 0.1, 'sine', 0.1);
    if (this.open && this.app === 'messages') this.render();
  }

  incomingCall(fromKey, lines, cb) {
    this.ringing = { from: fromKey, lines, cb };
    this._ringT = 0;
    const n = (CONTACTS[fromKey] || {}).name || fromKey;
    this.g.hud.toast(`📞 ${n} arıyor — P ile aç`, '#ffd23f', 4);
  }

  // ---------- Aç / kapat ----------
  toggle() { this.open ? this.close() : this.show(); }

  show() {
    if (this.open) return;
    if (this.g.ui.modalOpen() || this.g.state !== 'play') return;
    this.open = true;
    this.app = this.ringing ? 'ring' : null;
    this.sel = 0;
    this.box = document.createElement('div');
    this.box.className = 'phone';
    document.getElementById('overlays').appendChild(this.box);
    this.g.onModalOpen();
    this.render();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.box.remove(); this.box = null;
    this.g.onModalClose();
  }

  back() {
    if (this.app && this.app !== 'ring') { this.app = null; this.sel = 0; this.render(); } else this.close();
  }

  // ---------- Çizim ----------
  render() {
    if (!this.box) return;
    const g = this.g;
    let body = '', title = 'Telefon', hint = '↑↓ seç · Enter aç · Backspace geri · P kapat';
    const row = (i, left, right = '', cls = '') => `<div class="pr ${i === this.sel ? 'sel' : ''} ${cls}" data-i="${i}"><span>${left}</span><span class="pright">${right}</span></div>`;

    if (this.app === 'ring') {
      const n = (CONTACTS[this.ringing.from] || {}).name || '?';
      title = 'Gelen arama';
      body = `<div class="pcall"><div class="big">📞</div><div class="pname">${esc(n)}</div><div class="pcs">Arıyor...</div></div>`;
      hint = 'Enter: aç · Backspace: sonra';
    } else if (!this.app) {
      title = clockStr(g.world.hour);
      body = APPS.map((a, i) => row(i, `${a[2]} ${a[1]}`, a[0] === 'messages' && this.unread ? `<b class="badge">${this.unread}</b>` : '')).join('');
    } else if (this.app === 'calls') {
      title = 'Arama';
      body = CHAR_ORDER.filter((id) => id !== g.activeChar).map((id, i) => {
        const un = g.chars[id].unlocked;
        return row(i, `${CHAR_DEFS[id].short}`, un ? 'ara' : 'tanışmadın', un ? '' : 'dis');
      }).join('') + row(CHAR_ORDER.length - 1, 'Selim Amca', 'ara');
    } else if (this.app === 'messages') {
      title = 'Mesajlar';
      body = this.messages.length ? this.messages.slice(0, 20).map((m, i) => row(i, `<b style="color:${(CONTACTS[m.from] || {}).color || '#fff'}">${esc((CONTACTS[m.from] || {}).name || m.from)}</b> <small>${m.time}</small><div class="ptext">${esc(m.text)}</div>`, m.read ? '' : '●')).join('') : '<div class="pempty">Mesaj yok</div>';
      this.messages.forEach((m) => { m.read = true; });
    } else if (this.app === 'health') {
      title = 'Sağlık';
      const b = g.body, d = derived(b);
      const bar = (name, v, col) => `<div class="hb"><span>${name}</span><div><i style="width:${Math.round(v * 100)}%;background:${col}"></i></div></div>`;
      body = `<div class="hlabel">${bodyLabel(b)}</div>` +
        bar(`Kas %${d.musclePct}`, b.muscle, '#ff2fa0') + bar(`Yağ %${d.bodyFatPct}`, b.fat, '#ffb020') +
        bar('Kondisyon', b.stamina, '#22e6ff') + bar('Yorgunluk', b.fatigue, '#ff5a5a') +
        `<div class="hstat">Kilo: <b>${d.weight} kg</b> · Koşu hızı x${d.runMult.toFixed(2)}</div>` +
        `<div class="hstat">Toplam set: <b>${g.stats.sets}</b> · Öğün: <b>${g.stats.meals}</b></div>` +
        `<div class="hstat dim">Spor kası büyütür, abur cubur göbek yapar ve kası eritir. Uyku yorgunluğu atar.</div>`;
      hint = 'Backspace geri';
    } else if (this.app === 'chars') {
      title = 'Karakter değiştir';
      body = CHAR_ORDER.map((id, i) => {
        const c = g.chars[id], dfn = CHAR_DEFS[id];
        return row(i, `${dfn.name}<div class="ptext">${dfn.role} · ${bodyLabel(c.body)}</div>`, id === g.activeChar ? '● aktif' : c.unlocked ? 'geç' : 'kilitli', c.unlocked ? '' : 'dis');
      }).join('');
    } else if (this.app === 'jobs') {
      title = 'Görevler';
      const s = g.story;
      body = s.active ? `<div class="hstat"><b>${s.done ? 'Hikâye tamamlandı' : CHAPTERS[Math.min(s.ch, CHAPTERS.length - 1)].title}</b></div><div class="hstat">${esc(s.done ? 'Şehri keşfet: spor yap, ye, uç!' : (s.objective() || '...'))}</div>` +
        CHAPTERS.map((c, i) => `<div class="pch ${i < s.ch || s.done ? 'okc' : i === s.ch ? 'cur' : ''}">${i < s.ch || s.done ? '✓' : i === s.ch ? '▶' : '·'} ${esc(c.title)}</div>`).join('') :
        `<div class="hstat">Serbest mod: sarı işaretlere ulaşıp para kazan.</div>`;
      hint = 'Backspace geri';
    } else if (this.app === 'taxi') {
      title = 'Taksi';
      const wp = g.waypoint;
      body = wp ? `<div class="hstat">Hedef: <b>${Math.round(wp.x)}, ${Math.round(wp.z)}</b></div><div class="hstat">Ücret: <b>$${g.taxiFare()}</b></div>` + row(0, 'Taksi çağır', `$${g.taxiFare()}`)
        : '<div class="pempty">Önce haritada (M) tıklayarak bir hedef seç.</div>';
    } else if (this.app === 'settings') {
      title = 'Ayarlar';
      body = row(0, 'Gölgeler', g.world.shadowsOn ? 'açık' : 'kapalı') + row(1, 'Ses', g.audio.enabled ? 'açık' : 'kapalı') +
        row(2, 'Oyunu kaydet', '💾') + row(3, 'Ana menüye dön', '');
    }
    this.box.innerHTML = `<div class="ptitle">${esc(title)}</div><div class="pbody">${body}</div><div class="phint">${hint}</div>`;
    this.box.querySelectorAll('.pr').forEach((r) => r.addEventListener('click', () => { this.sel = +r.dataset.i; this._enter(); }));
    const s = this.box.querySelector('.sel');
    if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }

  _count() {
    const g = this.g;
    if (!this.app) return APPS.length;
    if (this.app === 'calls') return CHAR_ORDER.length;
    if (this.app === 'messages') return Math.min(20, this.messages.length) || 1;
    if (this.app === 'chars') return CHAR_ORDER.length;
    if (this.app === 'settings') return 4;
    void g;
    return 1;
  }

  // ---------- Seçim ----------
  _enter() {
    const g = this.g;
    if (this.app === 'ring') {
      const r = this.ringing; this.ringing = null;
      this.close();
      g.ui.say(r.lines, () => { if (r.cb) r.cb(); });
      return;
    }
    if (!this.app) {
      const id = APPS[this.sel][0];
      if (id === 'map') { this.close(); g.openMap(); return; }
      this.app = id; this.sel = 0; this.render();
      return;
    }
    if (this.app === 'calls') {
      const ids = CHAR_ORDER.filter((x) => x !== g.activeChar);
      const id = ids[this.sel] || 'selim';
      const key = id === 'deniz' ? 'selim' : id;
      if (ids[this.sel] && !g.chars[ids[this.sel]].unlocked) { g.hud.toast('Bu kişiyle henüz tanışmadın', '#ff7a5a'); return; }
      const pool = CHAT[key] || CHAT.selim;
      const hint = g.story.active && !g.story.done && g.story.objective() ? `Şu an yapman gereken: ${g.story.objective()}.` : '';
      const nm = (CONTACTS[key] || {}).name || key;
      this.close();
      g.ui.say([{ who: nm, text: pool[Math.floor(Math.random() * pool.length)] }, ...(hint ? [{ who: nm, text: hint }] : [])]);
      return;
    }
    if (this.app === 'chars') {
      const id = CHAR_ORDER[this.sel];
      if (id === g.activeChar) return;
      if (!g.chars[id].unlocked) { g.hud.toast('Bu karakter henüz kilitli', '#ff7a5a'); return; }
      this.close();
      g.switchChar(id);
      return;
    }
    if (this.app === 'taxi') { if (g.waypoint) { this.close(); g.callTaxi(); } return; }
    if (this.app === 'settings') {
      if (this.sel === 0) g.world.setShadows(!g.world.shadowsOn);
      else if (this.sel === 1) { g.audio.enabled = !g.audio.enabled; if (g.audio.master) g.audio.master.gain.value = g.audio.enabled ? 0.5 : 0; }
      else if (this.sel === 2) { g.saveGame(true); }
      else if (this.sel === 3) { this.close(); g.toMenu(); return; }
      this.render();
    }
  }

  update(dt, input) {
    // Çalma sesi
    if (this.ringing) {
      this._ringT += dt;
      if (this._ringT > 1.6 && !this.open) { this._ringT = 0; this.g.audio.tone(1040, 0.12, 'sine', 0.12); setTimeout(() => this.g.audio.tone(1040, 0.12, 'sine', 0.12), 180); }
    }
    if (input.hit('KeyP') && !this.g.ui.dlg && !this.g.ui.menu && !this.g.ui.wo) this.toggle();
    if (!this.open) return;
    const n = this._count();
    if (input.hit('ArrowDown') || input.hit('KeyS')) { this.sel = (this.sel + 1) % n; this.render(); }
    if (input.hit('ArrowUp') || input.hit('KeyW')) { this.sel = (this.sel - 1 + n) % n; this.render(); }
    if (input.hit('Enter')) this._enter();
    if (input.hit('Backspace') || input.hit('Escape')) this.back();
  }
}
