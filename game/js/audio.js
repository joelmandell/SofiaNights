'use strict';
/* ============================================================
   SofiaNights · tiny synthesised soundtrack & sfx
   ============================================================ */
const SFX = {
  ctx: null, master: null, pad: null, enabled: true, started: false,
  noiseRandom: rng(0xa6d10),

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = .55;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.setTargetAtTime(v ? .55 : 0, this.ctx.currentTime, .1);
  },
  tone(freq, dur, type, gain, delay, slide) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain == null ? .12 : gain, t0 + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + .03);
  },
  noise(dur, gain, random = this.noiseRandom, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = this.ctx.createGain(); g.gain.value = gain || .06;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(this.ctx.currentTime + delay);
  },
  click() { this.tone(620, .07, 'triangle', .05); },
  coin() { this.tone(1046, .09, 'triangle', .07); this.tone(1568, .12, 'triangle', .05, .05); },
  build() { this.tone(150, .18, 'sine', .12, 0, 80); this.noise(.12, .05); },
  ready() { this.tone(784, .1, 'sine', .05); this.tone(1046, .14, 'sine', .04, .07); },
  upgrade() { [523, 659, 784].forEach((f, i) => this.tone(f, .16, 'triangle', .05, i * .06)); },
  level() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, .3, 'sine', .06, i * .09)); },
  quest() { [659, 880, 1174].forEach((f, i) => this.tone(f, .22, 'triangle', .055, i * .08)); },
  expand() { [262, 392, 523, 659].forEach((f, i) => this.tone(f, .5, 'sine', .05, i * .07)); },
  error() { this.tone(200, .12, 'square', .04, 0, 150); },
  chime() { this.tone(1318, .5, 'sine', .03); this.tone(1760, .6, 'sine', .02, .1); },
  tap() { this.tone(880, .05, 'sine', .03); },
  thunder(delay, random = this.noiseRandom) {
    const d = delay || .4;
    this.noise(1.9, .11, random, d);
    this.tone(58, 1.7, 'sine', .10, d, 34);
    this.tone(92, .9, 'triangle', .05, d + .06, 48);
  },
  tramBell() { this.tone(1180, .5, 'sine', .045); this.tone(1770, .55, 'sine', .02, .02); }
};
