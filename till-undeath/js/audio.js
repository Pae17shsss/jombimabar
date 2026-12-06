// ===== Audio prosedural: kotak musik pastel-creepy + SFX kartun =====
const DAY = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const NIGHT = [220, 246.94, 261.63, 293.66, 329.63, 349.23, 440, 523.25];
const PHRASES = [
  [7, -1, 5, -1, 6, 7, -1, 2, -1, 5, 4, -1, 2, -1, -1, -1],
  [2, 4, 5, -1, 4, 2, -1, 0, -1, 1, 2, -1, 4, -1, -1, -1],
  [5, -1, 7, -1, 6, -1, 5, 4, -1, 2, -1, 4, 1, -1, -1, -1],
  [0, -1, 2, 4, -1, 2, 5, -1, 4, -1, 2, -1, 0, -1, -1, -1],
];

export class Sound {
  constructor() {
    this.ctx = null; this.vol = { master: .8, music: .45, sfx: .9 };
    this.lx = 0; this.lz = 0; this.night = 0; this.tension = 0; this.step = 0; this.phrase = 0; this.muted = false;
    try { const v = JSON.parse(localStorage.getItem('tu_vol')); if (v) Object.assign(this.vol, v); } catch (e) {}
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    this.musicG = c.createGain(); this.musicG.connect(this.master);
    this.sfxG = c.createGain(); this.sfxG.connect(this.master);
    // reverb sederhana (feedback delay) untuk nuansa ruang kosong
    const d = c.createDelay(); d.delayTime.value = .27; const fb = c.createGain(); fb.gain.value = .35; const lp = c.createBiquadFilter(); lp.frequency.value = 1800;
    this.musicG.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.master);
    const len = c.sampleRate * 1.5, buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.applyVol();
    this.next = c.currentTime + .2;
    this.timer = setInterval(() => this.schedule(), 90);
  }
  applyVol() {
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : this.vol.master;
    this.musicG.gain.value = this.vol.music * .5; this.sfxG.gain.value = this.vol.sfx;
    try { localStorage.setItem('tu_vol', JSON.stringify(this.vol)); } catch (e) {}
  }
  setListener(x, z) { this.lx = x; this.lz = z; }
  // hujan: noise loop lembut yang volumenya mengikuti intensitas
  setRain(v) {
    const c = this.ctx; if (!c) return;
    if (!this.rainG) {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = .6;
      const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 5000;
      this.rainG = c.createGain(); this.rainG.gain.value = 0;
      src.connect(f); f.connect(f2); f2.connect(this.rainG); this.rainG.connect(this.sfxG); src.start();
    }
    this.rainG.gain.setTargetAtTime(v * .32, c.currentTime, .6);
  }

  // ---------- musik ----------
  schedule() {
    const c = this.ctx; if (!c) return;
    const spb = (this.night > .5 ? .34 : .27);
    while (this.next < c.currentTime + .4) {
      const t = this.next, ph = PHRASES[this.phrase], deg = ph[this.step % 16];
      const sc = this.night > .5 ? NIGHT : DAY;
      if (deg >= 0) {
        let f = sc[deg];
        if (this.night > .5 && Math.random() < .07) f *= 1.0595; // nada "salah" yang creepy
        this.box(f, t, .5, (Math.random() - .5) * (this.night > .5 ? 22 : 8));
      }
      if (this.step % 8 === 0) this.pad(sc[[0, 3, 1, 2][(this.step / 8 | 0) % 4]] / 4, t, spb * 8);
      if (this.tension > .3 && this.step % 2 === 0) this.thump(t, .25 * this.tension);
      this.step++; if (this.step % 16 === 0) this.phrase = (Math.random() * PHRASES.length) | 0;
      this.next += spb;
    }
  }
  box(f, t, v, cents) {
    const c = this.ctx, g = c.createGain(); g.connect(this.musicG);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .35, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + 1.4);
    for (const [m, a] of [[1, 1], [2.005, .35], [4.01, .12]]) {
      const o = c.createOscillator(), og = c.createGain(); o.type = m === 4.01 ? 'triangle' : 'sine';
      o.frequency.value = f * m; o.detune.value = cents; og.gain.value = a; o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.5);
    }
  }
  pad(f, t, dur) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.frequency.value = 500 + (1 - this.night) * 500;
    g.connect(this.musicG); lp.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09 + this.night * .06, t + dur * .3); g.gain.linearRampToValueAtTime(0, t + dur);
    for (const d of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d + (this.night * 15); o.connect(lp); o.start(t); o.stop(t + dur + .1); }
  }
  thump(t, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(40, t + .2);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + .3);
  }

  // ---------- sfx ----------
  out(x, z, vol = 1) {
    const c = this.ctx;
    let v = vol, pan = 0;
    if (x !== undefined) { const dx = x - this.lx, dz = z - this.lz, d = Math.hypot(dx, dz); v *= Math.max(0, 1 - d / 32) ** 1.4; pan = Math.max(-1, Math.min(1, dx / 10)); }
    if (v < .01) return null;
    const g = c.createGain(); g.gain.value = v;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxG); } else g.connect(this.sfxG);
    return g;
  }
  nz(dest, t, dur, type, f0, f1, q = 1, v = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = .5 + Math.random();
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + .05);
  }
  osc(dest, t, dur, type, f0, f1, v = 1, a = .005) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05); return o;
  }
  play(name, x, z, vol = 1) {
    if (!this.ctx || this.muted) return;
    const d = this.out(x, z, vol); if (!d) return;
    const t = this.ctx.currentTime, r = Math.random;
    switch (name) {
      case 'step': this.nz(d, t, .07, 'lowpass', 900, 300, 1, .18); break;
      case 'swing': this.nz(d, t, .2, 'bandpass', 600, 2400, 2, .5); break;
      case 'hit': this.osc(d, t, .18, 'sine', 180, 60, .9); this.nz(d, t, .12, 'lowpass', 1500, 200, 1, .6); this.osc(d, t + .02, .1, 'square', 90 + r() * 40, 50, .15); break;
      case 'bonk': this.osc(d, t, .35, 'triangle', 520, 480, .6); this.osc(d, t, .35, 'sine', 1300, 1250, .25); this.nz(d, t, .08, 'highpass', 2000, 4000, 1, .3); break;
      case 'squish': this.nz(d, t, .25, 'lowpass', 700, 120, 4, .8); this.osc(d, t, .2, 'sine', 300, 90, .4); break;
      case 'shot': this.nz(d, t, .35, 'lowpass', 5000, 300, .7, 1.2); this.osc(d, t, .25, 'sine', 140, 40, 1); break;
      case 'groan': {
        const base = 80 + r() * 60, o = this.osc(d, t, .9 + r() * .5, 'sawtooth', base, base * (.7 + r() * .2), .22, .15);
        const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + r() * 300; f.Q.value = 5;
        o.disconnect(); const g2 = this.ctx.createGain(); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(.4, t + .2); g2.gain.exponentialRampToValueAtTime(.001, t + 1.3);
        o.connect(f); f.connect(g2); g2.connect(d); break;
      }
      case 'scream': for (let k = 0; k < 3; k++) this.osc(d, t + k * .03, 1.2, 'sawtooth', 900 + k * 37, 1400 + k * 50, .18, .05); this.nz(d, t, 1, 'bandpass', 2500, 1800, 3, .4); break;
      case 'pickup': this.osc(d, t, .12, 'sine', 880, 880, .35); this.osc(d, t + .08, .2, 'sine', 1318, 1318, .35); break;
      case 'open': this.nz(d, t, .45, 'bandpass', 300, 900, 9, .6); break;
      case 'door': this.osc(d, t, .2, 'sine', 120, 70, .7); this.nz(d, t, .15, 'lowpass', 800, 200, 1, .4); break;
      case 'bash': this.osc(d, t, .15, 'sine', 100, 50, 1); this.nz(d, t, .2, 'lowpass', 1200, 150, 1, .8); break;
      case 'glass': this.nz(d, t, .5, 'highpass', 3000, 6000, 1, .7); for (let k = 0; k < 6; k++) this.osc(d, t + r() * .3, .15, 'sine', 2500 + r() * 3000, 2000, .15); break;
      case 'hammer': this.osc(d, t, .08, 'square', 700, 300, .25); this.nz(d, t, .06, 'highpass', 1500, 3000, 1, .5); break;
      case 'eat': for (let k = 0; k < 3; k++) this.nz(d, t + k * .13, .08, 'bandpass', 1200 + r() * 800, 600, 3, .5); break;
      case 'drink': for (let k = 0; k < 3; k++) this.osc(d, t + k * .15, .1, 'sine', 300 + r() * 80, 600, .4); break;
      case 'hurt': this.osc(d, t, .25, 'triangle', 620, 300, .5); this.nz(d, t, .1, 'lowpass', 2000, 400, 1, .3); break;
      case 'heart': this.osc(d, t, .12, 'sine', 60, 45, .8); this.osc(d, t + .18, .12, 'sine', 55, 42, .6); break;
      case 'hug': [784, 988, 1175, 1568].forEach((f, k) => this.osc(d, t + k * .09, .6, 'sine', f, f, .25)); break;
      case 'level': [523, 659, 784, 1046].forEach((f, k) => this.osc(d, t + k * .08, .4, 'triangle', f, f, .3)); break;
      case 'ui': this.osc(d, t, .06, 'sine', 1200, 900, .15); break;
      case 'craft': this.nz(d, t, .2, 'bandpass', 1000, 3000, 4, .4); this.osc(d, t + .15, .25, 'sine', 990, 990, .25); break;
      case 'fire': this.nz(d, t, 1.6, 'lowpass', 600, 200, 1, 1); this.osc(d, t, .5, 'sine', 90, 40, .8); break;
      case 'deny': this.osc(d, t, .15, 'square', 220, 180, .12); this.osc(d, t + .12, .18, 'square', 180, 150, .12); break;
      case 'downed': [440, 415, 392, 330].forEach((f, k) => this.box(f, t + k * .25, .8, -20)); break;
      case 'meow': { const b = 600 + r() * 160; this.osc(d, t, .45, 'triangle', b, b * 1.5, .22, .06); this.osc(d, t + .18, .35, 'sine', b * 1.45, b * .8, .18); break; }
      case 'hiss': this.nz(d, t, .6, 'highpass', 3000, 5000, 1, .35); break;
      case 'purr': for (let k = 0; k < 6; k++) this.osc(d, t + k * .11, .1, 'sine', 55, 48, .3); break;
      case 'bang': for (let k = 0; k < 5; k++) { this.nz(d, t + k * .16 + r() * .05, .14, 'lowpass', 4000, 300, .7, .9); this.osc(d, t + k * .16, .1, 'square', 300 + r() * 300, 80, .15); } break;
      case 'snap': this.osc(d, t, .08, 'square', 900, 200, .4); this.nz(d, t, .12, 'highpass', 2000, 4000, 1, .6); this.osc(d, t, .25, 'sine', 160, 60, .7); break;
      case 'plant': this.nz(d, t, .25, 'lowpass', 600, 200, 1, .45); this.osc(d, t + .2, .25, 'sine', 660, 990, .2); break;
      case 'plane': { const o = this.osc(d, t, 3.5, 'sawtooth', 70, 90, .12, .8); this.nz(d, t, 3.5, 'lowpass', 400, 900, 1, .35); break; }
      case 'thud': this.osc(d, t, .3, 'sine', 90, 40, 1); this.nz(d, t, .3, 'lowpass', 900, 100, 1, .7); break;
      case 'carousel': PHRASES[2].forEach((dg, k) => { if (dg >= 0) this.box(NIGHT[dg] * 2, t + k * .22, .9, 30); }); break;
    }
  }
}
