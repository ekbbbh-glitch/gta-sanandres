// Arayüz: HUD, mini harita, bildirimler
import { C, R, N, LIM } from './config.js';

const $ = (id) => document.getElementById(id);

export class HUD {
  constructor(city) {
    this.city = city;
    this.root = $('hud');
    this.money = $('money');
    this.stars = $('stars');
    this.hint = $('hint');
    this.toastEl = $('toast');
    this.objective = $('objective');
    this.hpfill = $('hpfill');
    this.carfill = $('carfill');
    this.carbar = $('carbar');
    this.carlabel = $('carlabel');
    this.stafill = $('stafill');
    this.place = $('place');
    this.gps = $('gps');
    this.speedo = $('speedo');
    this.kmh = $('kmh');
    this.clock = $('clock');
    this.banner = $('banner');
    this.flashEl = $('flash');
    this.mm = $('minimap');
    this.mctx = this.mm.getContext('2d');
    this._toastT = 0;
    this._lastStars = -1;
    this._lastMoney = -1;
    this._buildMapLayer();
  }

  // Şehrin sabit haritası bir kez çizilir
  _buildMapLayer() {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const scale = S / (2 * LIM + 160);
    this.mapScale = scale;
    const tx = (x) => S / 2 + x * scale;
    g.fillStyle = '#1a2a22'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#3a3c44';
    for (let k = -N; k <= N; k++) {
      g.fillRect(tx(-LIM - R / 2), tx(k * C - R / 2), (2 * LIM + R) * scale, R * scale);
      g.fillRect(tx(k * C - R / 2), tx(-LIM - R / 2), R * scale, (2 * LIM + R) * scale);
    }
    g.fillStyle = '#5a5e69';
    for (const b of this.city.buildings) {
      g.fillRect(tx(b.x0), tx(b.z0), (b.x1 - b.x0) * scale, (b.z1 - b.z0) * scale);
    }
    g.fillStyle = '#2f6b34';
    for (const p of this.city.parks) {
      g.fillRect(tx(p.x0), tx(p.z0), (p.x1 - p.x0) * scale, (p.z1 - p.z0) * scale);
    }
    this.mapCanvas = c;
  }

  setMoney(v) {
    if (v === this._lastMoney) return;
    this._lastMoney = v;
    this.money.textContent = '$' + v.toLocaleString('en-US');
  }

  setStars(n, flashing) {
    const key = n * 10 + (flashing ? 1 : 0);
    if (key === this._lastStars) return;
    this._lastStars = key;
    let h = '';
    for (let i = 0; i < 5; i++) h += `<span class="${i < n ? 'on' : 'off'}">★</span>`;
    this.stars.innerHTML = h;
    this.stars.classList.toggle('flash', !!flashing && n > 0);
  }

  setHealth(p) { this.hpfill.style.width = Math.max(0, Math.min(100, p)) + '%'; }

  setVehicle(v, label = 'ARAÇ', maxSpeed = 0) {
    this.carbar.classList.toggle('hidden', !v);
    this.speedo.classList.toggle('hidden', !v);
    if (v) {
      this.carfill.style.width = Math.max(0, v.health) + '%';
      this.kmh.textContent = Math.round(Math.abs(v.speed) * 3.6);
      if (this.carlabel.textContent !== label) this.carlabel.textContent = label;
    }
    void maxSpeed;
  }

  setStamina(p) { this.stafill.style.width = Math.max(0, Math.min(100, p * 100)) + '%'; }
  setPlace(t) { if (this.place.textContent !== t) this.place.textContent = t; }
  setGps(t) {
    this.gps.classList.toggle('hidden', !t);
    if (t && this.gps.textContent !== t) this.gps.textContent = t;
  }

  setHint(t) { if (this.hint.textContent !== t) this.hint.textContent = t; }
  setObjective(t) { if (this.objective.textContent !== t) this.objective.textContent = t; }

  setClock(hour) {
    const h = Math.floor(hour), m = Math.floor((hour - h) * 60);
    this.clock.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  toast(text, color = '#fff', dur = 2.2) {
    this.toastEl.textContent = text;
    this.toastEl.style.color = color;
    this.toastEl.classList.add('show');
    this._toastT = dur;
  }

  tick(dt) {
    if (this._toastT > 0) {
      this._toastT -= dt;
      if (this._toastT <= 0) this.toastEl.classList.remove('show');
    }
  }

  showBanner(text, cls) {
    this.banner.textContent = text;
    this.banner.className = cls;
  }
  hideBanner() { this.banner.className = 'hidden'; this.banner.textContent = ''; }

  flash(a = 0.45) {
    this.flashEl.style.opacity = a;
    setTimeout(() => (this.flashEl.style.opacity = 0), 90);
  }

  // Mini harita: oyuncu merkezde, harita oyuncunun baktığı yöne göre döner
  drawMinimap(player, heading, cops, target, vehicles, wp) {
    const g = this.mctx, W = this.mm.width, half = W / 2;
    const zoom = 1.7;
    const s = this.mapScale * zoom;
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(half, half, half - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#10151c'; g.fillRect(0, 0, W, W);
    g.translate(half, half);
    g.rotate(heading);
    g.translate(-player.x * s, -player.z * s);
    const S = this.mapCanvas.width;
    const wpx = S * (s / this.mapScale);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.mapCanvas, -wpx / 2, -wpx / 2, wpx, wpx);

    for (const v of vehicles) {
      if (v.kind === 'player') continue;
      g.fillStyle = '#9aa3ad';
      g.fillRect(v.x * s - 2, v.z * s - 2, 4, 4);
    }
    for (const c of cops) {
      const on = Math.floor(performance.now() / 250) % 2 === 0;
      g.fillStyle = on ? '#ff3b3b' : '#3b6bff';
      g.beginPath(); g.arc(c.x * s, c.z * s, 4, 0, Math.PI * 2); g.fill();
    }
    if (target) {
      g.fillStyle = '#ffd23f';
      g.strokeStyle = '#000'; g.lineWidth = 2;
      let tx = target.x * s, tz = target.z * s;
      // Harita dışındaysa kenara sabitle
      const dx = tx - player.x * s, dz = tz - player.z * s;
      const d = Math.hypot(dx, dz), maxR = half - 12;
      if (d > maxR) { tx = player.x * s + (dx / d) * maxR; tz = player.z * s + (dz / d) * maxR; }
      g.beginPath(); g.arc(tx, tz, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    if (wp) {
      g.fillStyle = '#3b8bff'; g.strokeStyle = '#fff'; g.lineWidth = 2;
      let wx = wp.x * s, wz = wp.z * s;
      const dx = wx - player.x * s, dz = wz - player.z * s;
      const d = Math.hypot(dx, dz), maxR = half - 12;
      if (d > maxR) { wx = player.x * s + (dx / d) * maxR; wz = player.z * s + (dz / d) * maxR; }
      g.beginPath(); g.arc(wx, wz, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.restore();

    // Oyuncu oku (sabit, yukarı bakar)
    g.save();
    g.translate(half, half);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  }
}
