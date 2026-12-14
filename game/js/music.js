'use strict';
/* ============================================================
   SofiaNights · soundtrack player
   Weather-selected recordings and original rendered arrangements.
   All tracks are stored offline with a common loudness target.
   ============================================================ */
const TRACKS = [
  { id: 'balkan-dance', file: 'music/balkan-dance.ogg', tags: ['balkan', 'beat', 'bright', 'day'],
    title: 'Balkan Dance', artist: 'Bards in Exile', license: 'CC BY 3.0' },
  { id: 'polka', file: 'music/polka.ogg', tags: ['balkan', 'beat', 'bright', 'day', 'brass'],
    title: 'Polka from The Bartered Bride', artist: 'Bedřich Smetana · United States Marine Band',
    license: 'Public domain' },
  { id: 'tambura', file: 'music/tambura.ogg', tags: ['balkan', 'acoustic', 'bright', 'day'],
    title: 'Macedonian tambura improvisation', artist: 'Boris Todorović (Tomlija)', license: 'CC BY 3.0' },
  { id: 'rose-tree', file: 'music/rose-tree.ogg', tags: ['acoustic', 'bright', 'day', 'folk'],
    title: 'The Rose Tree', artist: 'peakfiddler', license: 'CC BY 3.0' },
  { id: 'lofi-fusion', file: 'music/lofi-fusion.ogg', tags: ['beat', 'bright', 'day', 'night', 'lofi'],
    title: 'Lofi Fusion Background Music', artist: 'Seth_Makes_Sounds', license: 'CC0 1.0' },
  { id: 'texture-e', file: 'music/texture-e.ogg', tags: ['calm', 'guitar', 'day', 'night'],
    title: 'Ambient Piano Guitar Texture E', artist: 'deadrobotmusic', license: 'CC0 1.0' },
  { id: 'dust-guitar', file: 'music/dust-guitar.ogg', tags: ['calm', 'guitar', 'night', 'cloud'],
    title: 'Soundscape — Dust — Ambient Guitar', artist: 'Tri-Tachyon', license: 'CC BY 4.0' },
  { id: 'market-horo', file: 'music/market-horo.ogg', tags: ['balkan', 'folk', 'bright', 'beat', 'day'],
    title: 'Market Horo', artist: 'SofiaNights', license: 'CC0 1.0' },
  { id: 'garden-steps', file: 'music/garden-steps.ogg', tags: ['acoustic', 'guitar', 'calm', 'day', 'folk'],
    title: 'Garden Steps', artist: 'SofiaNights', license: 'CC0 1.0' },
  { id: 'last-tram', file: 'music/last-tram.ogg', tags: ['calm', 'beat', 'night', 'lofi', 'guitar'],
    title: 'Last Tram Home', artist: 'SofiaNights', license: 'CC0 1.0' },
  { id: 'apartment-desk', file: 'music/apartment-desk.ogg', tags: ['lofi'], room: 'desk',
    title: 'Window Seat', artist: 'SofiaNights', license: 'CC0 1.0' },
  { id: 'apartment-jazz', file: 'music/apartment-jazz.ogg', tags: ['jazz'], room: 'jazz',
    title: 'Under the Chestnuts', artist: 'SofiaNights', license: 'CC0 1.0' },
  { id: 'apartment-guitar', file: 'music/apartment-guitar.ogg', tags: ['acoustic'], room: 'guitar',
    title: 'Balcony in May', artist: 'SofiaNights', license: 'CC0 1.0' }
];
const CITY_TRACKS = TRACKS.filter(t => !t.room);

/* What each sky asks for. There is no "dark" tag in here on purpose: a city
   builder should sound like a good day out, so even a storm at three in the
   morning gets strings and a beat, not a drone. */
const MOOD_TAGS = {
  clear: { day: ['bright', 'beat', 'day'], night: ['calm', 'beat', 'night'] },
  cloud: { day: ['bright', 'acoustic', 'day'], night: ['calm', 'guitar', 'night'] },
  fog: { day: ['acoustic', 'calm', 'guitar'], night: ['calm', 'guitar', 'night'] },
  rain: { day: ['guitar', 'acoustic', 'calm'], night: ['calm', 'guitar', 'night'] },
  snow: { day: ['acoustic', 'bright', 'folk'], night: ['calm', 'acoustic', 'night'] },
  storm: { day: ['bright', 'beat', 'balkan'], night: ['calm', 'beat', 'night'] }
};

const Music = {
  on: true,
  started: false,
  mood: 'clear',
  day: true,
  volume: .34,
  slots: [],
  active: 0,
  foreground: null,
  playing: null,
  recent: [],
  beds: {},
  bedName: null,
  wet: null,
  fadeTimer: null,
  watchTimer: null,
  nextAt: 0,
  pickRandom: rng(0x71ac5),
  offsetRandom: rng(0x0ff5e7),
  bedRandom: rng(0xbed123),

  /* ---------- lifecycle ---------- */
  start() {
    if (this.started) return;
    this.started = true;
    SFX.init();
    this.slots = [this.makeSlot(), this.makeSlot()];
    this.weatherBeds();
    this.pickBed();
    this.playNext(0);
    this.syncOutput();
    this.watchTimer = setInterval(() => this.watch(), 400);
  },

  stop() {
    this.started = false;
    clearInterval(this.watchTimer);
    clearInterval(this.fadeTimer);
    this.foreground?.pause();
    for (const s of this.slots) { try { s.el.pause(); } catch (e) { } }
    for (const k in this.beds) { try { this.beds[k].pause(); } catch (e) { } }
  },

  makeSlot() {
    const el = new Audio();
    el.preload = 'auto';
    el.loop = false;
    el.volume = 0;
    el.addEventListener('ended', () => { if (this.playing) this.playNext(2000); });
    return { el, track: null, gain: 0 };
  },

  setEnabled(v) {
    this.on = v;
    for (const s of this.slots) s.el.volume = v ? s.gain * this.volume : 0;
    for (const k in this.beds) this.beds[k].volume = v ? this.bedVol() : 0;
    this.syncOutput();
  },

  // Keep the city playback position while the player uses the stereo or desk.
  setForeground(el) {
    if (el === this.foreground) return;
    this.foreground?.pause();
    this.foreground = el;
    this.syncOutput();
  },

  get audible() {
    return this.on && this.started && (typeof document === 'undefined' || !document.hidden);
  },

  syncOutput() {
    const audible = this.audible;
    const street = audible && !this.foreground;
    for (const [i,slot] of this.slots.entries()) {
      if (!street) slot.el.pause();
      else if (i===this.active && slot.el.paused && slot.el.readyState>=1)
        slot.el.play().catch(() => {});
    }
    for (const [name,bed] of Object.entries(this.beds)) {
      if (!street) bed.pause();
      else if (name===this.bedName && bed.paused) bed.play().catch(() => {});
    }
    if (this.wet && SFX.ctx)
      this.wet.gain.setTargetAtTime(street ? this.wetLevel() : 0, SFX.ctx.currentTime, .5);
    if (!this.foreground) return;
    this.foreground.volume = this.volume;
    if (audible) this.foreground.play().catch(() => {});
    else this.foreground.pause();
  },

  /* ---------- weather ---------- */
  setWeather(kind, day) {
    this.mood = kind || 'clear';
    this.day = day !== false;
    if (!this.started) return;
    if (this.wet && SFX.ctx) this.wet.gain.setTargetAtTime(this.audible && !this.foreground ? this.wetLevel() : 0, SFX.ctx.currentTime, 1.5);
    this.pickBed();
    /* if the record no longer suits the sky, change it at the next phrase */
    if (this.playing && this.score(this.playing) < 1) this.nextAt = Math.min(this.nextAt, performance.now() + 6000);
  },

  moodTags() {
    const m = MOOD_TAGS[this.mood] || MOOD_TAGS.clear;
    return this.day ? m.day : m.night;
  },

  score(track) {
    const want = this.moodTags();
    let s = 0;
    for (const t of track.tags) if (want.indexOf(t) >= 0) s += 1;
    return s;
  },

  pick() {
    const pool = CITY_TRACKS.filter(t => this.recent.indexOf(t.id) < 0);
    const list = pool.length ? pool : CITY_TRACKS;
    let total = 0;
    const w = list.map(t => { const s = this.score(t); const v = (s + 1) * (s + 1); total += v; return v; });
    let r = this.pickRandom() * total;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  },

  /* ---------- playback ---------- */
  playNext(fade) {
    if (!this.started) return;
    const track = this.pick();
    const from = this.slots[this.active];
    const to = this.slots[1 - this.active];
    this.active = 1 - this.active;
    this.recent.push(track.id);
    if (this.recent.length > Math.max(3, CITY_TRACKS.length - 3)) this.recent.shift();
    this.playing = track;

    try {
      to.el.src = 'audio/' + track.file;
      to.track = track;
      /* never start at the top: a repeat should not sound like a repeat */
      const begin = () => {
        if (to.track !== track || !this.started) return;
        try {
          if (isFinite(to.el.duration) && to.el.duration > 60) {
            to.el.currentTime = this.offsetRandom() * to.el.duration * .35;
          }
        } catch (e) { }
        if (this.audible && !this.foreground)
          to.el.play().catch(() => { });
      };
      if (to.el.readyState >= 1) begin(); else to.el.addEventListener('loadedmetadata', begin, { once: true });
    } catch (e) { }

    to.gain = 0;
    from.gain = from.gain || 0;
    this.crossfade(fade == null ? 4000 : fade);
    this.nextAt = performance.now() + 120000;
  },

  crossfade(ms) {
    clearInterval(this.fadeTimer);
    const start = performance.now();
    const from = this.slots[1 - this.active], to = this.slots[this.active];
    const from0 = from.gain;
    if (ms === 0) {
      to.gain = 1; from.gain = 0;
      if (this.on) { to.el.volume = this.volume; from.el.volume = 0; }
      return;
    }
    this.fadeTimer = setInterval(() => {
      // Shader compilation or a busy UI can delay timer callbacks. Advance
      // with elapsed time so a fade doesn't outlast its outgoing cue.
      const k = Math.min(1, (performance.now() - start) / ms);
      to.gain = Math.min(1, k);
      from.gain = Math.max(0, from0 * (1 - k));
      if (this.on) {
        to.el.volume = to.gain * this.volume;
        from.el.volume = from.gain * this.volume;
      }
      if (k >= 1) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        try { from.el.pause(); } catch (e) { }
      }
    }, 80);
  },

  /* keep an eye on the end of the record and on the sky */
  watch() {
    if (!this.audible || !this.playing || this.foreground) return;
    const s = this.slots[this.active];
    const el = s.el;
    const left = (isFinite(el.duration) ? el.duration : 0) - el.currentTime;
    if (el.duration && left < 7) { this.playNext(6000); return; }
    if (performance.now() >= this.nextAt && this.score(this.playing) < 1) this.playNext(6000);
  },

  /* ---------- recorded city beds ---------- */
  bedVol() {
    const v = { storm: .04, rain: .07, snow: .05, fog: .04, cloud: .06 }[this.mood];
    return (v == null ? .085 : v) * (this.day ? 1 : 1.2);
  },

  pickBed() {
    const want = this.day ? 'city' : 'tram';
    if (this.bedName === want) return;
    if (this.bedName && this.beds[this.bedName]) {
      const old = this.beds[this.bedName];
      let v = old.volume;
      const id = setInterval(() => {
        v = Math.max(0, v - .01);
        old.volume = this.on ? v : 0;
        if (v <= 0) { clearInterval(id); old.pause(); }
      }, 120);
    }
    let el = this.beds[want];
    if (!el) {
      el = new Audio('audio/' + want + '.ogg');
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.beds[want] = el;
    }
    if (this.audible && !this.foreground) el.play().catch(() => { });
    this.bedName = want;
    const target = this.on ? this.bedVol() : 0;
    let v = el.volume;
    const id = setInterval(() => {
      v = Math.min(target, v + .008);
      el.volume = v;
      if (v >= target) clearInterval(id);
    }, 150);
  },

  /* ---------- weather noise (rain, wind, sleet) ---------- */
  weatherBeds() {
    if (!SFX.ctx) return;
    const ctx = SFX.ctx;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = this.bedRandom() * 2 - 1;
      last = (last + w * .06) * .995;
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
    const w = { storm: .26, rain: .15, snow: .05, fog: .04, cloud: .03, clear: .02 }[this.mood];
    return w == null ? .02 : w;
  },

  credits() {
    return TRACKS.map(t => t.title + ' — ' + t.artist + ' (' + t.license + ')').join('\n');
  }
};
window.Music = Music;
