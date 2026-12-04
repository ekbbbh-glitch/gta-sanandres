// Tam ekran harita (M): yakınlaştır, sürükle, tıklayarak hedef (GPS) seç
import { LIM } from './config.js';

const ICON = {
  grocery: ['M', '#7cff3a', 'Market'], gym: ['G', '#ff2fa0', 'Spor salonu'], burger: ['B', '#ffb020', 'Burger'],
  doner: ['D', '#ff6a3a', 'Döner'], cafe: ['K', '#22e6ff', 'Kafe'], home: ['🏠', '#a56bff', 'Ev'],
  tower: ['H', '#22e6ff', 'Helipad'], calisthenics: ['C', '#ff6a3a', 'Calisthenics'], playground: ['O', '#7cff3a', 'Oyun parkı'],
};

export class BigMap {
  constructor(game) {
    this.g = game;
    this.open = false;
    this.canvas = null;
    this.zoom = 1; this.cx = 0; this.cz = 0;
    this.drag = null;
    this.moved = false;
  }

  show() {
    if (this.open) return;
    const g = this.g;
    this.open = true;
    const c = document.createElement('canvas');
    c.className = 'bigmap';
    c.width = window.innerWidth; c.height = window.innerHeight;
    document.getElementById('overlays').appendChild(c);
    this.canvas = c; this.ctx = c.getContext('2d');
    this.cx = g.pos.x; this.cz = g.pos.z;
    this.zoom = 1.2;
    c.addEventListener('wheel', (e) => { e.preventDefault(); this._zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    c.addEventListener('mousedown', (e) => { this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cz: this.cz }; this.moved = false; });
    window.addEventListener('mouseup', this._up = (e) => this._release(e));
    window.addEventListener('mousemove', this._mv = (e) => this._move(e));
    g.onModalOpen();
    this.draw();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    window.removeEventListener('mouseup', this._up);
    window.removeEventListener('mousemove', this._mv);
    this.canvas.remove(); this.canvas = null;
    this.g.onModalClose();
  }

  _scale() { return (Math.min(this.canvas.width, this.canvas.height) / (2 * LIM + 160)) * this.zoom; }
  _zoom(f) { this.zoom = Math.max(0.6, Math.min(8, this.zoom * f)); this.draw(); }
  _toWorld(px, py) { const s = this._scale(); return { x: this.cx + (px - this.canvas.width / 2) / s, z: this.cz + (py - this.canvas.height / 2) / s }; }

  _move(e) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) this.moved = true;
    const s = this._scale();
    this.cx = this.drag.cx - dx / s; this.cz = this.drag.cz - dy / s;
    this.draw();
  }

  _release(e) {
    if (!this.drag) return;
    const wasClick = !this.moved;
    this.drag = null;
    if (wasClick && this.canvas) {
      const r = this.canvas.getBoundingClientRect();
      const p = this._toWorld(e.clientX - r.left, e.clientY - r.top);
      this.g.setWaypoint(p.x, p.z);
      this.draw();
    }
  }

  draw() {
    if (!this.open) return;
    const g = this.g, c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const s = this._scale();
    const sx = (x) => W / 2 + (x - this.cx) * s, sz = (z) => H / 2 + (z - this.cz) * s;
    c.fillStyle = '#0b0f17'; c.fillRect(0, 0, W, H);
    const m = g.hud.mapCanvas, ms = g.hud.mapScale;
    const left = -(m.width / 2) / ms, size = m.width / ms;
    c.imageSmoothingEnabled = true;
    c.drawImage(m, sx(left), sz(left), size * s, size * s);

    // Yer işaretleri
    const label = this.zoom > 1.7;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const mark = (x, z, kind) => {
      const ic = ICON[kind]; if (!ic) return;
      const px = sx(x), pz = sz(z);
      c.fillStyle = '#05070f'; c.beginPath(); c.arc(px, pz, 13, 0, Math.PI * 2); c.fill();
      c.strokeStyle = ic[1]; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = ic[1]; c.font = 'bold 14px sans-serif'; c.fillText(ic[0], px, pz + 1);
      if (label) { c.font = '12px sans-serif'; c.fillStyle = '#fff'; c.fillText(ic[2], px, pz + 25); }
    };
    for (const sp of g.city.specials) { const d = g.city.buildings[sp.bid].door; mark(d.x, d.z, sp.kind); }
    for (const p of g.city.helipads) mark(p.x, p.z, 'tower');
    for (const pk of g.city.parks) if (pk.kind !== 'plain') mark((pk.x0 + pk.x1) / 2, (pk.z0 + pk.z1) / 2, pk.kind);

    // Hikâye hedefi, sarı iş, hedef (GPS)
    const t = g.currentTarget();
    if (t) { c.fillStyle = '#ffd23f'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(sx(t.x), sz(t.z), 9, 0, Math.PI * 2); c.fill(); c.stroke(); }
    if (g.waypoint) {
      const px = sx(g.waypoint.x), pz = sz(g.waypoint.z);
      c.fillStyle = '#3b8bff'; c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(px, pz); c.lineTo(px - 8, pz - 18); c.lineTo(px + 8, pz - 18); c.closePath(); c.fill(); c.stroke();
    }
    // Oyuncu oku
    const p = g.pos, px = sx(p.x), pz = sz(p.z);
    c.save(); c.translate(px, pz); c.rotate(-g.camYaw + Math.PI);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -12); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // Başlık / açıklama
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 0, W, 38);
    c.fillStyle = '#fff'; c.font = 'bold 15px sans-serif'; c.textAlign = 'left';
    c.fillText('HARİTA  ·  tekerlek: yakınlaş  ·  sürükle: kaydır  ·  tıkla: hedef seç  ·  R: ortala  ·  M / Backspace: kapat', 14, 20);
    if (g.waypoint) {
      c.textAlign = 'right'; c.fillStyle = '#3b8bff';
      c.fillText(`Hedef: ${Math.round(Math.hypot(g.waypoint.x - p.x, g.waypoint.z - p.z))} m`, W - 14, 20);
    }
  }

  update(dt, input) {
    if (input.hit('KeyM') && !this.g.ui.dlg && !this.g.ui.menu && !this.g.ui.wo && !(this.g.phone && this.g.phone.open)) { this.open ? this.close() : this.show(); return; }
    if (!this.open) return;
    if (input.hit('Backspace') || input.hit('Escape')) { this.close(); return; }
    const pan = 220 / this._scale() * dt;
    if (input.down('ArrowLeft') || input.down('KeyA')) { this.cx -= pan; this.draw(); }
    if (input.down('ArrowRight') || input.down('KeyD')) { this.cx += pan; this.draw(); }
    if (input.down('ArrowUp') || input.down('KeyW')) { this.cz -= pan; this.draw(); }
    if (input.down('ArrowDown') || input.down('KeyS')) { this.cz += pan; this.draw(); }
    if (input.hit('Equal') || input.hit('NumpadAdd')) this._zoom(1.25);
    if (input.hit('Minus') || input.hit('NumpadSubtract')) this._zoom(0.8);
    if (input.hit('KeyR')) { this.cx = this.g.pos.x; this.cz = this.g.pos.z; this.draw(); }
    if (this.g.world) this._t = (this._t || 0) + dt;
    if (this._t > 0.5) { this._t = 0; this.draw(); }      // oyuncu oku güncel kalsın
  }
}
