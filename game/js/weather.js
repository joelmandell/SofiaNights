'use strict';
/* ============================================================
   SofiaNights · live weather for Sofia
   Open-Meteo needs no key. In the APK the request goes through
   AndroidWeather (a native bridge) so the WebView stays locked
   down; on the web it falls back to fetch(). Everything degrades
   to the game's own weather cycle when the network is gone.
   ============================================================ */
const SofiaWeather = {
  KEY: 'sofianights.weather.v1',
  URL: 'https://api.open-meteo.com/v1/forecast?latitude=42.6977&longitude=23.3219' +
       '&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m' +
       '&timezone=Europe%2FSofia',
  POLL: 3 * 3600 * 1000,

  data: null,
  game: null,
  busy: false,
  pending: null,
  lastTry: 0,
  onChange: null,
  error: null,
  via: null,

  init(game) {
    this.game = game;
    this.load();
    this.apply();
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) this.data = JSON.parse(raw);
    } catch (e) { this.data = null; }
    if (this.data && typeof this.data.kind !== 'string') this.data = null;
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { }
  },

  fresh() {
    return !!(this.data && Date.now() - this.data.at < this.POLL);
  },

  /* WMO weather code -> the six states the renderer knows */
  kindOf(c) {
    if (c === 0 || c === 1) return 'clear';
    if (c === 2 || c === 3) return 'cloud';
    if (c === 45 || c === 48) return 'fog';
    if (c >= 51 && c <= 67) return 'rain';
    if (c >= 71 && c <= 77) return 'snow';
    if (c >= 80 && c <= 82) return 'rain';
    if (c === 85 || c === 86) return 'snow';
    if (c >= 95) return 'storm';
    return 'clear';
  },

  /* a stale cache still shows its temperature, but it does not force the sky */
  apply() {
    if (!this.data || !this.game) return false;
    this.game.setLiveWeather(this.data);
    return true;
  },

  /* one poll every three hours; a failure retries sooner */
  due() {
    const t = Date.now();
    if (this.fresh()) return false;
    return t - this.lastTry > (this.error ? 2 * 60 * 1000 : 10 * 60 * 1000);
  },

  refresh(force) {
    if (this.busy) return;
    if (!force && !this.due()) { this.apply(); return; }
    this.busy = true;
    this.lastTry = Date.now();
    const id = 'w' + Math.random().toString(36).slice(2, 9);
    this.pending = id;
    this.error = null;
    const bridge = window.AndroidWeather;
    if (bridge && typeof bridge.get === 'function') {
      this.via = 'bridge';
      try { bridge.get(this.URL, id); return; } catch (e) { this.via = null; }
    }
    if (typeof fetch === 'function') {
      this.via = 'fetch';
      fetch(this.URL, { cache: 'no-store' })
        .then(r => (r && r.ok ? r.text() : Promise.reject(new Error('http ' + (r && r.status)))))
        .then(text => this.deliver(id, text))
        .catch(e => this.deliver(id, null, String((e && e.message) || e)));
      return;
    }
    this.via = null;
    this.busy = false;
    this.pending = null;
    this.error = 'no transport';
    if (typeof this.onChange === 'function') this.onChange();
  },

  /* called by the native bridge, or by our own fetch */
  deliver(id, text, err) {
    if (id !== this.pending) return;
    this.pending = null;
    this.busy = false;
    if (!text) {
      this.error = err || 'empty response';
      if (typeof this.onChange === 'function') this.onChange();
      return;
    }
    let j;
    try { j = JSON.parse(text); } catch (e) {
      this.error = 'bad payload';
      if (typeof this.onChange === 'function') this.onChange();
      return;
    }
    this.ingest(j);
  },

  ingest(j) {
    const cur = j && j.current;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      this.error = 'no current block';
      if (typeof this.onChange === 'function') this.onChange();
      return false;
    }
    this.error = null;
    const code = cur.weather_code | 0;
    this.data = {
      temp: Math.round(cur.temperature_2m),
      feels: Math.round(typeof cur.apparent_temperature === 'number' ? cur.apparent_temperature : cur.temperature_2m),
      code,
      kind: this.kindOf(code),
      isDay: !!cur.is_day,
      wind: Math.round(cur.wind_speed_10m || 0),
      at: Date.now()
    };
    this.save();
    this.apply();
    if (typeof this.onChange === 'function') this.onChange();
    return true;
  },

  label(kind) {
    const k = kind || (this.data && this.data.kind) || 'clear';
    return T('weather_' + k);
  },

  iconName(kind) {
    const k = kind || (this.data && this.data.kind) || 'clear';
    if (k === 'clear') return (this.data && !this.data.isDay) ? 'moon' : 'sun';
    if (k === 'cloud') return 'cloud';
    if (k === 'fog') return 'fog';
    if (k === 'rain') return 'rain';
    if (k === 'snow') return 'snow';
    if (k === 'storm') return 'storm';
    return 'sun';
  },

  statusText() {
    if (this.error) return T('wx_err') + ' · ' + this.error;
    if (this.busy) return T('wx_loading');
    return '';
  },

  tempText() {
    return this.data ? this.data.temp + '°' : '--°';
  },

  ageText() {
    if (!this.data) return '';
    const m = Math.max(0, Math.round((Date.now() - this.data.at) / 60000));
    if (m < 1) return T('wx_now');
    if (m < 60) return T('wx_min_ago').replace('{n}', m);
    return T('wx_hr_ago').replace('{n}', Math.round(m / 60));
  }
};

/* the native bridge calls in by name, so it has to live on window */
window.SofiaWeather = SofiaWeather;
