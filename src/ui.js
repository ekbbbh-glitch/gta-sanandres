// Oyun içi arayüz katmanı: diyalog, menüler (market, asansör, ev), antrenman çubuğu
import { REPS_PER_SET } from './body.js';

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(game) {
    this.g = game;
    this.root = el('div'); this.root.id = 'overlays';
    document.body.appendChild(this.root);
    this.queue = []; this.cb = null; this.dlg = null; this.curLine = null;
    this.menu = null;            // { box, items, sel, onClose }
    this.wo = null;              // antrenman durumu
  }

  busy() {
    const g = this.g;
    return !!(this.dlg || this.menu || this.wo || (g.phone && g.phone.open) || (g.bigmap && g.bigmap.open) || g.fade > 0.05);
  }
  modalOpen() { return !!(this.dlg || this.menu || this.wo || (this.g.phone && this.g.phone.open) || (this.g.bigmap && this.g.bigmap.open)); }

  // ---------- Diyalog ----------
  say(lines, cb) {
    this.queue = lines.slice();
    this.cb = cb || null;
    if (!this.dlg) {
      this.dlg = el('div', 'dlg');
      this.root.appendChild(this.dlg);
      this.dlg.addEventListener('click', (e) => { if (!e.target.closest('button')) this._advance(); });
      this.g.onModalOpen();
    }
    this._next();
  }

  _next() {
    const l = this.queue.shift();
    if (!l) { this._closeDialog(); return; }
    this.curLine = l;
    let h = `<div class="who">${esc(l.who)}</div><div class="txt">${esc(l.text)}</div>`;
    if (l.choices) {
      h += '<div class="choices">' + l.choices.map((c, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd> ${esc(c.text)}</button>`).join('') + '</div>';
    } else h += `<div class="hint">${this.queue.length ? 'Devam · Enter / Boşluk' : 'Kapat · Enter / Boşluk'}</div>`;
    this.dlg.innerHTML = h;
    this.dlg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this._choose(+b.dataset.i)));
  }

  _choose(i) {
    const c = this.curLine.choices[i];
    if (!c) return;
    if (c.flag) this.g.story.flags[c.flag] = true;
    if (c.reply) this.queue.unshift(...c.reply);
    this._next();
  }

  _advance() { if (this.curLine && !this.curLine.choices) this._next(); }

  _closeDialog() {
    if (this.dlg) { this.dlg.remove(); this.dlg = null; }
    const cb = this.cb; this.cb = null;
    this.g.onModalClose();
    if (cb) cb();
  }

  // ---------- Genel menü ----------
  // items: [{ label, sub, right, onPick }], opts: { title, subtitle, footer, columns }
  openMenu(opts) {
    this.closeMenu(true);
    const box = el('div', 'menu-box');
    box.innerHTML = `<div class="mt">${esc(opts.title)}</div>${opts.subtitle ? `<div class="ms">${esc(opts.subtitle)}</div>` : ''}<div class="mlist"></div><div class="mf"></div><div class="mh">↑↓ seç · Enter onayla · Backspace kapat</div>`;
    this.root.appendChild(box);
    this.menu = { box, items: opts.items, sel: 0, onClose: opts.onClose || null, list: box.querySelector('.mlist'), footer: box.querySelector('.mf') };
    if (opts.columns) this.menu.list.style.columns = opts.columns;
    this._renderMenu();
    this.setFooter(opts.footer || '');
    this.g.onModalOpen();
  }

  _renderMenu() {
    const m = this.menu;
    m.list.innerHTML = '';
    m.items.forEach((it, i) => {
      const row = el('div', 'mi' + (i === m.sel ? ' sel' : '') + (it.disabled ? ' dis' : ''),
        `<span class="ml"><kbd>${i < 9 ? i + 1 : ''}</kbd> ${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span><span class="mr">${esc(it.right || '')}</span>`);
      row.addEventListener('click', () => { m.sel = i; this._pick(); });
      m.list.appendChild(row);
    });
    const s = m.list.children[m.sel];
    if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }

  setFooter(t) { if (this.menu) this.menu.footer.textContent = t; }
  refreshMenu(items) { if (this.menu) { this.menu.items = items; this._renderMenu(); } }

  _pick() {
    const m = this.menu;
    if (!m) return;
    const it = m.items[m.sel];
    if (it && !it.disabled && it.onPick) it.onPick();
  }

  closeMenu(silent) {
    if (!this.menu) return;
    const m = this.menu; this.menu = null;
    m.box.remove();
    if (!silent) { this.g.onModalClose(); if (m.onClose) m.onClose(); }
  }

  // ---------- Antrenman ----------
  startWorkout(kind, def, hooks) {
    if (this.wo) return;
    const box = el('div', 'wo-box');
    box.innerHTML = `<div class="wt">${esc(def.name)}</div><div class="wbar"><div class="zone"></div><div class="mark"></div></div><div class="wr"></div><div class="wh">F / Boşluk: yeşil bölgede bas · Backspace: bırak</div>`;
    this.root.appendChild(box);
    this.wo = { kind, def, box, mark: box.querySelector('.mark'), zone: box.querySelector('.zone'), wr: box.querySelector('.wr'), pos: 0, dir: 1, reps: 0, hooks, speed: 0.9 };
    this._zone(this.wo);
    this.g.onModalOpen();
    this._woText();
  }

  _zone(w) {
    const width = 0.2;
    w.z0 = 0.25 + Math.random() * 0.45; w.z1 = w.z0 + width;
    w.zone.style.left = (w.z0 * 100) + '%'; w.zone.style.width = (width * 100) + '%';
  }

  _woText() { const w = this.wo; w.wr.textContent = `Tekrar ${w.reps}/${REPS_PER_SET} · Set ${this.g.stats.sets + 1}`; }

  _woPress() {
    const w = this.wo;
    const c = (w.z0 + w.z1) / 2, d = Math.abs(w.pos - c);
    let q = 0;
    if (w.pos >= w.z0 && w.pos <= w.z1) q = 1 - d / 0.1 * 0.4;       // merkeze yakın daha iyi (0.6..1)
    else if (d < 0.22) q = 0.25;                                      // ucu kaçırdı
    w.hooks.onRep(q);
    if (q > 0) w.reps++;
    w.box.classList.toggle('good', q >= 0.6);
    setTimeout(() => w.box.classList.remove('good'), 120);
    w.speed = Math.min(1.8, w.speed + 0.03);
    this._zone(w);
    this._woText();
    if (w.reps >= REPS_PER_SET) { w.hooks.onSet(); this.endWorkout(true); }
  }

  endWorkout(done) {
    if (!this.wo) return;
    const w = this.wo; this.wo = null;
    w.box.remove();
    this.g.onModalClose();
    if (w.hooks.onEnd) w.hooks.onEnd(done);
  }

  // ---------- Her kare ----------
  update(dt, input) {
    if (this.dlg) {
      if (input.hit('Enter') || input.hit('Space') || input.hit('KeyE')) this._advance();
      const l = this.curLine;
      if (l && l.choices) for (let i = 0; i < l.choices.length; i++) if (input.hit('Digit' + (i + 1))) this._choose(i);
    } else if (this.menu) {
      const m = this.menu, n = m.items.length;
      if (input.hit('ArrowDown') || input.hit('KeyS')) { m.sel = (m.sel + 1) % n; this._renderMenu(); }
      if (input.hit('ArrowUp') || input.hit('KeyW')) { m.sel = (m.sel - 1 + n) % n; this._renderMenu(); }
      for (let i = 0; i < Math.min(9, n); i++) if (input.hit('Digit' + (i + 1))) { m.sel = i; this._pick(); }
      if (input.hit('Enter')) this._pick();
      if (input.hit('Backspace') || input.hit('Escape')) this.closeMenu();
    } else if (this.wo) {
      const w = this.wo;
      w.pos += w.dir * w.speed * dt;
      if (w.pos > 1) { w.pos = 1; w.dir = -1; } else if (w.pos < 0) { w.pos = 0; w.dir = 1; }
      w.mark.style.left = (w.pos * 100) + '%';
      if (input.hit('KeyF') || input.hit('Space') || input.hit('Enter')) this._woPress();
      if (input.hit('Backspace') || input.hit('Escape')) this.endWorkout(false);
    }
  }
}
