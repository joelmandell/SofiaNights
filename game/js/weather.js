'use strict';
const WEATHER_KINDS = new Set(['clear','cloud','fog','rain','snow','storm']);
const WEATHER_PAYLOAD_LIMIT=128*1024;
async function weatherText(response){
  if(!response?.ok)throw Error('http '+response?.status);
  if(Number(response.headers?.get?.('Content-Length'))>WEATHER_PAYLOAD_LIMIT){
    await response.body?.cancel?.();
    throw Error('weather response too large');
  }
  // Stop reading chunked or compressed responses at the decoded byte limit.
  // Older WebViews still use the text path, checked before JSON parsing.
  if(!response.body?.getReader||typeof TextDecoder==='undefined')return response.text();
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let count=0,text='';
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)return text+decoder.decode();
      count+=value.byteLength;
      if(count>WEATHER_PAYLOAD_LIMIT){
        await reader.cancel();
        throw Error('weather response too large');
      }
      text+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
}
function weatherKind(c) {
    if (c === 0 || c === 1) return 'clear';
    if (c === 2 || c === 3) return 'cloud';
    if (c === 45 || c === 48) return 'fog';
    if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(c)) return 'rain';
    if ([71,73,75,77,85,86].includes(c)) return 'snow';
    if ([95,96,99].includes(c)) return 'storm';
    return null;
  }
function validWeatherRecord(d, now=Date.now()) {
  return !!(d && WEATHER_KINDS.has(d.kind) && weatherKind(d.code) === d.kind && Number.isSafeInteger(d.at) && d.at >= 0 && d.at <= now &&
    (d.receivedAt==null || (Number.isSafeInteger(d.receivedAt)&&d.receivedAt>=d.at&&d.receivedAt<=now)) &&
    (d.windFromDeg==null || (Number.isFinite(d.windFromDeg)&&d.windFromDeg>=0&&d.windFromDeg<360)) &&
    Number.isFinite(d.temp) && d.temp >= -100 && d.temp <= 70 &&
    Number.isFinite(d.feels) && d.feels >= -100 && d.feels <= 70 &&
    Number.isInteger(d.code) && d.code >= 0 && d.code <= 99 &&
    (d.snowDepthM == null || (Number.isFinite(d.snowDepthM) && d.snowDepthM >= 0 && d.snowDepthM <= 10)) &&
    typeof d.isDay === 'boolean' && Number.isFinite(d.wind) && d.wind >= 0 && d.wind <= 250);
}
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
       '&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,snow_depth,wind_direction_10m' +
       '&timezone=Europe%2FSofia&timeformat=unixtime&wind_speed_unit=kmh&temperature_unit=celsius',
  POLL: 3 * 3600 * 1000,
  TIMEOUT: 30000,

  data: null,
  game: null,
  busy: false,
  pending: null,
  requestSerial: 0,
  requestNonce: Date.now().toString(36)+'-'+Math.floor((globalThis.performance?.now?.()||0)*1000),
  requestTimer: null,
  requestController: null,
  retryOnVisible: false,
  nativePaused: false,
  lastTry: 0,
  failures: 0,
  onChange: null,
  error: null,
  via: null,

  init(game) {
    this.game = game;
    this.load();
    this.apply();
  },

  load() {
    let data = null;
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw&&raw.length<=WEATHER_PAYLOAD_LIMIT) data = JSON.parse(raw);
    } catch (e) { data = null; }
    this.data = validWeatherRecord(data) ? data : null;
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { }
  },

  fresh() {
    const now = Date.now();
    return !!(validWeatherRecord(this.data, now) && now - this.data.at < this.POLL);
  },

  /* WMO weather code -> the six states the renderer knows */
  kindOf(c) { return weatherKind(c); },

  /* a stale cache still shows its temperature, but it does not force the sky */
  apply() {
    if (!validWeatherRecord(this.data) || !this.game) return false;
    // The main city and the independent weather cache may have been
    // written at different times. Never replace a newer valid observation.
    if (this.game.liveFresh?.() && this.game.liveWeather.at>this.data.at) return false;
    this.game.setLiveWeather(this.data);
    return true;
  },

  /* one poll every three hours; a failure retries sooner */
  due() {
    const t = Date.now();
    if (this.nativePaused || this.busy || this.game?.followSofiaWeather===false || this.fresh() || this.game?.liveFresh?.()) return false;
    if(!this.lastTry || t<this.lastTry)return true;
    const minutes=this.failures?Math.min(60,2**this.failures):10;
    return t-this.lastTry>=minutes*60*1000;
  },

  refresh(force) {
    // Timers can continue after a browser tab or WebView is backgrounded.
    // The visibility listener requests a refresh when the player returns.
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.nativePaused || this.busy || this.game?.followSofiaWeather===false) return;
    if (!force && !this.due()) { this.apply(); return; }
    this.busy = true;
    this.lastTry = Date.now();
    const id = 'w' + this.requestNonce + '-' + (++this.requestSerial);
    this.pending = id;
    this.requestTimer = setTimeout(() => this.cancelRequest(id, 'timeout'), this.TIMEOUT);
    this.error = null;
    const bridge = window.AndroidWeather;
    if (bridge && typeof bridge.get === 'function') {
      this.via = 'bridge';
      try { bridge.get(this.URL, id); return; } catch (e) { this.via = null; }
    }
    if (typeof fetch === 'function') {
      this.via = 'fetch';
      let controller = null;
      try { if (typeof AbortController === 'function') controller = new AbortController(); } catch (e) { }
      this.requestController = controller;
      const options = { cache: 'no-store', redirect:'error', credentials:'omit' };
      if (controller) options.signal = controller.signal;
      const failed=e=>this.deliver(id,null,String(e?.message||e));
      try{
        fetch(this.URL, options)
          .then(weatherText)
          .then(text => this.deliver(id, text))
          .catch(failed);
      }catch(e){failed(e);}
      return;
    }
    this.via = null;
    this.deliver(id, null, 'no transport');
  },

  // Invalidate before aborting: an abort rejection or native callback may arrive later.
  cancelRequest(id, reason) {
    if (!this.pending || id !== this.pending) return;
    const controller = this.requestController;
    const native=this.via==='bridge';
    this.deliver(id, null, reason);
    if(native){try{window.AndroidWeather?.cancel?.(id);}catch(e){}}
    if (controller) { try { controller.abort(); } catch (e) { } }
  },

  pauseNative() {
    this.nativePaused=true;
    this.visibilityChanged();
  },

  resumeNative() {
    if(!this.nativePaused)return;
    this.nativePaused=false;
    this.visibilityChanged();
  },

  visibilityChanged() {
    if (this.nativePaused || (typeof document !== 'undefined' && document.hidden)) {
      if (this.pending) {
        this.retryOnVisible = true;
        this.cancelRequest(this.pending, 'backgrounded');
      }
      return;
    }
    if (this.retryOnVisible) {
      this.retryOnVisible = false;
      this.refresh(true);
    } else if (this.due()) this.refresh();
  },

  /* called by the native bridge, or by our own fetch */
  deliver(id, text, err) {
    if (!this.pending || id !== this.pending) return;
    if (this.requestTimer !== null) clearTimeout(this.requestTimer);
    this.requestTimer = null;
    this.requestController = null;
    this.pending = null;
    this.busy = false;
    if (!text || typeof text!=='string' || text.length>WEATHER_PAYLOAD_LIMIT) {
      if(err!=='disabled'&&err!=='backgrounded')this.failures=Math.min(6,this.failures+1);
      this.error = err || (text?'bad payload':'empty response');
      if (typeof this.onChange === 'function') this.onChange();
      return;
    }
    let j;
    try { j = JSON.parse(text); } catch (e) {
      this.failures=Math.min(6,this.failures+1);
      this.error = 'bad payload';
      if (typeof this.onChange === 'function') this.onChange();
      return;
    }
    if(!this.ingest(j))this.failures=Math.min(6,this.failures+1);
  },

  ingest(j) {
    const cur = j && j.current;
    const temp = cur && cur.temperature_2m;
    const feels = cur && cur.apparent_temperature;
    const wind = cur && cur.wind_speed_10m;
    const code = cur && cur.weather_code;
    const day = cur && cur.is_day;
    const sourceTime = cur && cur.time;
    const at = Number.isSafeInteger(sourceTime) ? sourceTime * 1000 : NaN;
    const now = Date.now();
    const kind = this.kindOf(code);
    const units=j?.current_units;
    const validUnits=units===undefined||(units&&typeof units==='object'&&!Array.isArray(units)&&
      Object.entries({time:'unixtime',temperature_2m:'°C',apparent_temperature:'°C',wind_speed_10m:'km/h'})
        .every(([key,expected])=>!(key in units)||units[key]===expected));
    if (!validUnits || !Number.isFinite(temp) || temp < -100 || temp > 70 ||
        (feels != null && (!Number.isFinite(feels) || feels < -100 || feels > 70)) ||
        !Number.isFinite(wind) || wind < 0 || wind > 250 ||
        !Number.isInteger(code) || !kind ||
        !Number.isSafeInteger(at) || at < 0 || at > now || now - at >= this.POLL ||
        (validWeatherRecord(this.data, now) && at < this.data.at) ||
        (this.game?.liveFresh?.() && at < this.game.liveWeather.at) ||
        !(day === 0 || day === 1 || typeof day === 'boolean')) {
      this.error = cur ? 'invalid current values' : 'no current block';
      if (typeof this.onChange === 'function') this.onChange();
      return false;
    }
    this.error = null;
    this.failures=0;
    this.data = {
      temp: Math.round(temp),
      feels: Math.round(Number.isFinite(feels) ? feels : temp),
      code,
      kind,
      isDay: day === true || day === 1,
      wind: Math.round(wind),
      at, receivedAt:now
    };
    // Keep source-local metadata separate from absolute Unix timestamps.
    // Use only the zone requested by this adapter and its two valid offsets.
    if(j.timezone==='Europe/Sofia'&&[7200,10800].includes(j.utc_offset_seconds)){
      this.data.timezone=j.timezone;
      this.data.utcOffsetSeconds=j.utc_offset_seconds;
    }
    const bearing=cur.wind_direction_10m;
    if(Number.isFinite(bearing)&&bearing>=0&&bearing<=360&&
       (j.current_units?.wind_direction_10m??'°')==='°')this.data.windFromDeg=bearing%360;
    // Open-Meteo's modelled ground depth is in metres. Zero is a valid
    // estimate even during flurries. Treat unknown or malformed depth separately.
    const depth = cur.snow_depth;
    if (Number.isFinite(depth) && depth >= 0 && depth <= 10 &&
        (j.current_units?.snow_depth ?? 'm') === 'm') this.data.snowDepthM = depth;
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
    if (k === 'clear') {
      const night=this.game?.liveFresh?.()? !this.game.liveWeather.isDay :
        (this.game?.nightFactor?.()??0)>.5;
      return night?'moon':'sun';
    }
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

  setFollowing(on) {
    if(!this.game||typeof on!=='boolean')return;
    this.game.followSofiaWeather=on;
    if(!on){
      this.retryOnVisible=false;
      if(this.pending)this.cancelRequest(this.pending,'disabled');
      this.error=null;
    }else this.refresh();
    this.game.save();
    this.onChange?.();
  },

  ageText(record=this.data) {
    if (!record) return '';
    const m = Math.max(0, Math.round((Date.now() - record.at) / 60000));
    if (m < 1) return T('wx_now');
    if (m < 60) return T('wx_min_ago').replace('{n}', m);
    return T('wx_hr_ago').replace('{n}', Math.round(m / 60));
  }
};

/* the native bridge calls in by name, so it has to live on window */
window.SofiaWeather = SofiaWeather;
