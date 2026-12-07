'use strict';
/* ============================================================
   SofiaNights · generative soundtrack
   Nothing here is a recording that loops. A small composer
   walks a Balkan minor progression, picks its own rhythm and
   melody, and leans the whole thing toward whatever the sky is
   doing. Recorded CC0 city beds sit underneath (audio/).
   ============================================================ */
const Music = {
  on: true,
  started: false,
  mood: 'clear',
  day: true,
  bus: null,
  wet: null,          // rain / wind / snow-hiss layer
  wetKind: null,
  bed: null,          // recorded city loop
  bedName: null,
  timer: null,
  nextBar: 0,
  bar: 0,
  root: 50,           // D3, the drone the city sits on
  chord: [0, 3, 7],
  degree: 0,
  meter: 8,
  bpm: 76,

  /* D minor, the key the whole thing is written in */
  SCALE: [0, 2, 3, 5, 7, 8, 10],
  HIJAZ: [0, 1, 4, 5, 7, 8, 10],
  CHORDS: [
    { at: 0, tones: [0, 3, 7] },      // Dm
    { at: -4, tones: [0, 4, 7] },     // Bb
    { at: 3, tones: [0, 4, 7] },      // F
    { at: 10, tones: [0, 4, 7] },     // C
    { at: 5, tones: [0, 3, 7] },      // Gm
    { at: 7, tones: [0, 4, 7] }       // A
  ],

  mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  /* ---------- lifecycle ---------- */
  start() {
    if (this.started) return;
    SFX.init();
    const ctx = SFX.ctx;
    if (!ctx) return;
    this.started = true;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    tone.Q.value = .4;
    this.tone = tone;
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 5200;
    air.gain.value = -4;
    tone.connect(air); air.connect(this.bus); this.bus.connect(SFX.master);
    this.weatherBeds();
    this.bus.gain.setTargetAtTime(this.on ? .85 : 0, ctx.currentTime, 1.5);
    this.pickBed();
    this.nextBar = ctx.currentTime + .25;
    this.bar = 0;
    this.timer = setInterval(() => this.tick(), 90);
  },

  stop() {
    if (!this.started) return;
    clearInterval(this.timer);
    this.timer = null;
    this.started = false;
    try { this.bus.gain.setTargetAtTime(0, SFX.ctx.currentTime, .4); } catch (e) { }
  },

  setEnabled(v) {
    this.on = v;
    if (this.bus && SFX.ctx) this.bus.gain.setTargetAtTime(v ? .85 : 0, SFX.ctx.currentTime, .25);
    if (this.wet) this.wet.gain.setTargetAtTime(v ? this.wetLevel() : 0, SFX.ctx.currentTime, .6);
    if (this.bed) this.bed.gain.gain.setTargetAtTime(v ? this.bedLevel() : 0, SFX.ctx.currentTime, .8);
  },

  /* ---------- the sky decides the mood ---------- */
  setWeather(kind, day) {
    const changed = kind !== this.mood || day !== this.day;
    this.mood = kind || 'clear';
    this.day = day !== false;
    if (!this.started) return;
    const m = this.moodProfile();
    if (this.tone) this.tone.frequency.setTargetAtTime(m.cut, SFX.ctx.currentTime, 2.5);
    if (this.wet) this.wet.gain.setTargetAtTime(this.on ? this.wetLevel() : 0, SFX.ctx.currentTime, 2);
    if (this.bed) this.bed.gain.gain.setTargetAtTime(this.on ? this.bedLevel() : 0, SFX.ctx.currentTime, 3);
    if (changed) this.pickBed();
  },

  moodProfile() {
    const night = !this.day;
    switch (this.mood) {
      case 'storm': return { cut: 520, bpm: 60, drums: .0, lead: .15, pad: 1.1, bright: .2 };
      case 'rain': return { cut: 900, bpm: 68, drums: .45, lead: .35, pad: 1, bright: .4 };
      case 'snow': return { cut: 1500, bpm: 62, drums: .25, lead: .5, pad: 1, bright: .9 };
      case 'fog': return { cut: 600, bpm: 58, drums: .1, lead: .2, pad: 1.2, bright: .3 };
      case 'cloud': return { cut: 1100, bpm: 72, drums: .6, lead: .5, pad: .9, bright: .6 };
      default: return night
        ? { cut: 1000, bpm: 66, drums: .5, lead: .55, pad: 1, bright: .5 }
        : { cut: 2000, bpm: 80, drums: .85, lead: .8, pad: .85, bright: 1 };
    }
  },

  /* ---------- recorded beds ---------- */
  loadBed(name, vol) {
    if (!SFX.ctx) return;
    const a = new Audio();
    a.src = 'audio/' + name + '.ogg';
    a.loop = true;
    a.crossOrigin = 'anonymous';
    a.preload = 'auto';
    try {
      const src = SFX.ctx.createMediaElementSource(a);
      const g = SFX.ctx.createGain();
      g.gain.value = 0;
      const f = SFX.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 4200;
      src.connect(f); f.connect(g); g.connect(SFX.master);
      a.play().catch(() => { });
      return { el: a, gain: g, vol };
    } catch (e) {
      return null;
    }
  },

  pickBed() {
    const want = this.day ? 'city' : 'tram';
    if (this.bedName === want) return;
    if (this.bed) {
      const old = this.bed;
      old.gain.gain.setTargetAtTime(0, SFX.ctx.currentTime, 1.2);
      setTimeout(() => { try { old.el.pause(); } catch (e) { } }, 4000);
    }
    this.bed = this.loadBed(want, want === 'city' ? .16 : .1);
    this.bedName = this.bed ? want : null;
    if (this.bed) this.bed.gain.gain.setTargetAtTime(this.on ? this.bedLevel() : 0, SFX.ctx.currentTime, 3);
  },

  bedLevel() {
    const m = this.moodProfile();
    const v = this.bed ? this.bed.vol : .12;
    return v * (this.mood === 'storm' ? .35 : this.mood === 'rain' ? .6 : 1) * m.bright;
  },

  /* ---------- weather noise, synthesised ---------- */
  weatherBeds() {
    const ctx = SFX.ctx;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + w * .06) * .995;     // brownish, softer than white
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 240;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(SFX.master);
    src.start();
    this.wet = g;
    this.wetFilter = lp;
  },

  wetLevel() {
    const w = { storm: .3, rain: .17, snow: .05, fog: .04, cloud: .03, clear: .022 }[this.mood];
    return w == null ? .02 : w;
  },

  /* ---------- the composer ---------- */
  tick() {
    if (!this.started || !SFX.ctx) return;
    const ctx = SFX.ctx;
    const m = this.moodProfile();
    if (this.wetFilter) this.wetFilter.frequency.setTargetAtTime(this.mood === 'storm' ? 2200 : this.mood === 'rain' ? 1600 : 900, ctx.currentTime, 3);
    if (ctx.state === 'suspended') return;
    while (this.nextBar < ctx.currentTime + .5) {
      this.playBar(this.nextBar, m);
      const beat = 60 / m.bpm;
      const barLen = beat * (this.meter === 7 ? 3.5 : 4);
      this.nextBar += barLen;
    }
  },

  playBar(t0, m) {
    const ctx = SFX.ctx;
    const beat = 60 / m.bpm;
    this.bar++;
    /* a new phrase every four bars: sometimes 7/8, the odd bar of silence */
    if (this.bar % 4 === 1) {
      this.meter = Math.random() < .22 ? 7 : 8;
      this.degree = (this.degree + (Math.random() < .7 ? 1 : 2 + ((Math.random() * 3) | 0))) % this.CHORDS.length;
    }
    const chord = this.CHORDS[this.degree];
    const steps = this.meter;
    const step = beat * .5;
    const silent = this.bar % 16 === 9;

    this.pad(t0, beat * (steps / 2), chord, m);
    if (!silent) {
      this.bass(t0, chord, beat, m);
      this.drums(t0, beat, step, steps, m);
      this.lead(t0, chord, beat, step, steps, m);
    }
  },

  pad(t0, dur, chord, m) {
    const ctx = SFX.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(.07 * m.pad, t0 + Math.min(2.2, dur * .5));
    g.gain.setTargetAtTime(0, t0 + dur * .55, dur * .35);
    g.connect(this.tone);
    const tones = chord.tones.concat([12 + chord.tones[0]]);
    tones.forEach((t, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = this.mtof(this.root + 12 + chord.at + t);
      o.detune.value = (i - 1.5) * 6;
      const vg = ctx.createGain();
      vg.gain.value = i === 0 ? .5 : .3 / (i + .5);
      o.connect(vg); vg.connect(g);
      o.start(t0); o.stop(t0 + dur + 1.2);
    });
    /* a slow drift so no two bars are identical */
    const drift = ctx.createOscillator();
    drift.frequency.value = .07 + Math.random() * .06;
    const dg = ctx.createGain(); dg.gain.value = .012;
    drift.connect(dg); dg.connect(g.gain);
    drift.start(t0); drift.stop(t0 + dur + 1.2);
  },

  bass(t0, chord, beat, m) {
    const ctx = SFX.ctx;
    const hits = Math.random() < .5 ? [0, 2] : [0, 1.5, 2.5];
    hits.forEach(h => {
      const t = t0 + h * beat;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const f = this.mtof(this.root + chord.at + (Math.random() < .2 ? 7 : 0));
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * .98, t + .5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(.11 * (m.drums > .3 ? 1 : .6), t + .03);
      g.gain.exponentialRampToValueAtTime(.0001, t + .7);
      o.connect(g); g.connect(this.tone);
      o.start(t); o.stop(t + .75);
    });
  },

  drums(t0, beat, step, steps, m) {
    if (m.drums <= .05) return;
    const ctx = SFX.ctx;
    const seven = steps === 7;
    const kicks = seven ? [0, 2, 4] : (Math.random() < .4 ? [0, 3, 5] : [0, 2, 4]);
    const snares = seven ? [6] : [4];
    kicks.forEach(s => this.kick(t0 + s * step, m.drums));
    snares.forEach(s => this.snare(t0 + s * step, m.drums * .8));
    if (Math.random() < .35) this.snare(t0 + (seven ? 3 : 6.5) * step, m.drums * .18);
    for (let s = 0; s < steps; s++) {
      if (Math.random() < (m.drums > .7 ? .85 : .45)) this.hat(t0 + s * step, m.drums * (s % 2 ? .5 : .8));
    }
  },

  kick(t, amt) {
    const ctx = SFX.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(96, t);
    o.frequency.exponentialRampToValueAtTime(42, t + .12);
    g.gain.setValueAtTime(.16 * amt, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + .28);
    o.connect(g); g.connect(this.tone);
    o.start(t); o.stop(t + .3);
  },

  snare(t, amt) {
    const ctx = SFX.ctx;
    const len = Math.floor(ctx.sampleRate * .18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = .8;
    const g = ctx.createGain(); g.gain.value = .09 * amt;
    src.connect(bp); bp.connect(g); g.connect(this.tone);
    src.start(t);
  },

  hat(t, amt) {
    const ctx = SFX.ctx;
    const len = Math.floor(ctx.sampleRate * .05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6200;
    const g = ctx.createGain(); g.gain.value = .05 * amt;
    src.connect(hp); hp.connect(g); g.connect(this.tone);
    src.start(t);
  },

  lead(t0, chord, beat, step, steps, m) {
    if (Math.random() > m.lead) return;
    const ctx = SFX.ctx;
    const scale = this.mood === 'storm' || Math.random() < .35 ? this.HIJAZ : this.SCALE;
    const notes = 1 + ((Math.random() * 3) | 0);
    let at = ((Math.random() * steps) | 0) * step;
    for (let i = 0; i < notes; i++) {
      const deg = (Math.random() * scale.length) | 0;
      const oct = Math.random() < .3 ? 24 : 12;
      const f = this.mtof(this.root + oct + scale[deg]);
      const t = t0 + at;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = this.mood === 'snow' ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f * .995, t);
      o.frequency.linearRampToValueAtTime(f, t + .06);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(.05 * m.lead, t + .02);
      g.gain.exponentialRampToValueAtTime(.0001, t + .9);
      o.connect(g); g.connect(this.tone);
      o.start(t); o.stop(t + .95);
      at += step * (Math.random() < .6 ? 1 : 2);
    }
  }
};
window.Music = Music;
