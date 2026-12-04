// Basit WebAudio sesleri: motor, siren, korna, çarpma, para (dosya gerektirmez)
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Motor
    this.engOsc = ctx.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 500;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engOsc.connect(this.engFilter).connect(this.engGain).connect(this.master);
    this.engOsc.start();

    // Siren
    this.sirOsc = ctx.createOscillator();
    this.sirOsc.type = 'square';
    this.sirGain = ctx.createGain();
    this.sirGain.gain.value = 0;
    const sf = ctx.createBiquadFilter();
    sf.type = 'lowpass'; sf.frequency.value = 1800;
    this.sirOsc.connect(sf).connect(this.sirGain).connect(this.master);
    this.sirOsc.start();

    // Helikopter rotoru
    this.rotOsc = ctx.createOscillator();
    this.rotOsc.type = 'sawtooth';
    this.rotOsc.frequency.value = 38;
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass'; rf.frequency.value = 260;
    this.rotGain = ctx.createGain();
    this.rotGain.gain.value = 0;
    this.rotOsc.connect(rf).connect(this.rotGain).connect(this.master);
    this.rotOsc.start();

    // Gürültü tamponu (çarpma için)
    const len = ctx.sampleRate * 0.5;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  // inCar: oyuncu araçta mı, speedRatio 0..1, throttle 0..1
  setEngine(inCar, speedRatio, throttle) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = inCar ? 0.05 + 0.11 * (0.35 + throttle * 0.65) : 0;
    this.engGain.gain.setTargetAtTime(g, t, 0.08);
    this.engOsc.frequency.setTargetAtTime(48 + speedRatio * 150 + throttle * 22, t, 0.08);
    this.engFilter.frequency.setTargetAtTime(380 + speedRatio * 900, t, 0.1);
  }

  // spool 0..1 rotor devri
  setRotor(spool) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rotGain.gain.setTargetAtTime(spool * 0.14, t, 0.1);
    this.rotOsc.frequency.setTargetAtTime(24 + spool * 22, t, 0.1);
  }

  // level 0..1: yakındaki polis sirenlerinin gürlüğü
  setSiren(level, time) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sirGain.gain.setTargetAtTime(level * 0.05, t, 0.15);
    const f = Math.floor(time * 1.6) % 2 === 0 ? 720 : 960;
    this.sirOsc.frequency.setTargetAtTime(f, t, 0.03);
  }

  crash(strength) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 600 + strength * 40;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.9, 0.15 + strength * 0.05), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur);
  }

  horn() { this.tone(330, 0.25, 'square', 0.12); this.tone(415, 0.25, 'square', 0.1); }
  coin() { this.tone(880, 0.08, 'square', 0.08); setTimeout(() => this.tone(1320, 0.12, 'square', 0.08), 70); }
  punch() { this.tone(160, 0.1, 'triangle', 0.2, 60); }
  door() { this.tone(220, 0.08, 'square', 0.1, 120); }
  wanted() { this.tone(500, 0.15, 'sawtooth', 0.1); setTimeout(() => this.tone(700, 0.2, 'sawtooth', 0.1), 150); }
  mission() { this.tone(660, 0.1, 'triangle', 0.15); setTimeout(() => this.tone(990, 0.2, 'triangle', 0.15), 110); }
}
