'use strict';
/* ============================================================
   SofiaNights · live trams
   The Sofia Urban Mobility Centre publishes GTFS Realtime at
   gtfs.sofiatraffic.bg (CC-BY-4.0): every tram, bus and trolleybus in the
   city, with its position, its line and where it is going. We read the
   vehicle-positions feed, keep the trams, and put them on the board.

   The payload is protobuf. Rather than ship a protobuf runtime for four
   message types, `pb()` below reads the wire format directly — a varint and
   a length-delimited field is all GTFS-RT ever uses.

   In the APK the request goes through AndroidTrams (a native bridge pinned
   to one host) so the WebView stays in its file:// sandbox; on the web it
   falls back to fetch(). Everything degrades to the simulated network when
   the feed is gone.
   ============================================================ */

/* ---- a very small protobuf reader ---- */
const PB = (() => {
  function varint(b, i) {
    let v = 0, shift = 0, byte;
    do {
      if (i >= b.length) throw new Error('truncated varint');
      byte = b[i++];
      v += (byte & 0x7f) * Math.pow(2, shift);
      shift += 7;
    } while (byte & 0x80);
    return [v, i];
  }
  /* decode one message into { fieldNumber: [values] }, where a value is a
     number (varint), a float (wire type 5) or a Uint8Array (wire type 2) */
  function decode(buf) {
    const out = {};
    let i = 0;
    while (i < buf.length) {
      let key;
      [key, i] = varint(buf, i);
      const field = key >>> 3, wt = key & 7;
      let val;
      if (wt === 0) { [val, i] = varint(buf, i); }
      else if (wt === 1) {
        /* GTFS-RT only uses this for latitude and longitude, which are
           doubles: reading the bits as an integer would put the tram in
           the Atlantic */
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 8);
        val = dv.getFloat64(0, true);
        i += 8;
      } else if (wt === 2) {
        let len;
        [len, i] = varint(buf, i);
        val = buf.subarray(i, i + len);
        i += len;
      } else if (wt === 5) {
        const dv = new DataView(buf.buffer, buf.byteOffset + i, 4);
        val = dv.getFloat32(0, true);
        i += 4;
      } else { break; }   // 3/4 (groups) do not appear in GTFS-RT
      (out[field] || (out[field] = [])).push(val);
    }
    return out;
  }
  const num = (m, f) => (m && m[f] && typeof m[f][0] === 'number' ? m[f][0] : null);
  const str = (m, f) => {
    const v = m && m[f] && m[f][0];
    if (!v || typeof v === 'string') return v || null;
    let s = '';
    for (let i = 0; i < v.length; i++) s += String.fromCharCode(v[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  };
  const msg = (m, f) => (m && m[f] && m[f][0] && m[f][0].length !== undefined ? decode(m[f][0]) : null);
  return { decode, num, str, msg };
})();

const SofiaLive = {
  URL: 'https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions',
  ATTRIB: 'GTFS Realtime © Център за градска мобилност (София), CC-BY-4.0',
  POLL: 20000,

  busy: false,
  pending: null,
  error: null,
  via: null,
  at: 0,
  count: 0,
  timer: 0,
  onChange: null,

  /* FeedMessage -> the trams we know, in board tiles */
  parse(buf) {
    const feed = PB.decode(buf);
    const out = [];
    for (const raw of feed[2] || []) {
      const ent = PB.decode(raw);
      const veh = PB.msg(ent, 4);
      if (!veh) continue;
      const trip = PB.msg(veh, 1);
      const routeId = trip && PB.str(trip, 5);
      if (!routeId || routeId.slice(0, 2) !== 'TM') continue;   // TM = tram, A = bus, TB = trolley
      const num = routeId.slice(2).replace(/[A-Za-z]+$/, '');
      const route = Trams.routeOf(num);
      if (!route) continue;
      const pos = PB.msg(veh, 2);
      if (!pos) continue;
      const lat = PB.num(pos, 1), lon = PB.num(pos, 2);
      if (lat == null || lon == null) continue;
      const t = geoToTile(lat, lon);
      if (t.x < -2 || t.y < -2 || t.x > GRID + 2 || t.y > GRID + 2) continue;
      const bearing = PB.num(pos, 3) || 0;
      const rad = bearing * Math.PI / 180;
      out.push({
        num, name: route.name, color: route.color,
        x: t.x, y: t.y,
        dx: Math.sin(rad), dy: -Math.cos(rad),
        bearing,
        at: PB.str(veh, 7) || null,
        stopped: (PB.num(pos, 5) || 0) < .6
      });
    }
    return out;
  },

  start() {
    if (this.timer) return;
    this.poll(true);
    this.timer = setInterval(() => this.poll(false), this.POLL);
  },

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
  },

  poll(force) {
    if (this.busy && !force) return;
    this.busy = true;
    this.error = null;
    const id = 'l' + Math.random().toString(36).slice(2, 9);
    this.pending = id;
    const bridge = window.AndroidTrams;
    if (bridge && typeof bridge.get === 'function') {
      this.via = 'bridge';
      try { bridge.get(this.URL, id); return; } catch (e) { this.via = null; }
    }
    if (typeof fetch === 'function') {
      this.via = 'fetch';
      fetch(this.URL, { cache: 'no-store' })
        .then(r => (r && r.ok ? r.arrayBuffer() : Promise.reject(new Error('http ' + (r && r.status)))))
        .then(ab => this.deliver(id, new Uint8Array(ab), null))
        .catch(e => this.deliver(id, null, String((e && e.message) || e)));
      return;
    }
    this.busy = false;
    this.pending = null;
    this.error = 'no transport';
    this.emit();
  },

  /* the native bridge hands us base64; our own fetch hands us bytes */
  deliver(id, body, err) {
    if (id !== this.pending) return;
    this.pending = null;
    this.busy = false;
    if (typeof body === 'string') {
      try { body = this.unbase64(body); } catch (e) { body = null; }
    }
    if (!body || !body.length) {
      this.error = err || 'empty response';
      this.emit();
      return;
    }
    let list;
    try { list = this.parse(body); } catch (e) {
      this.error = 'bad payload: ' + ((e && e.message) || e);
      this.emit();
      return;
    }
    this.error = null;
    this.at = Date.now();
    this.count = list.length;
    Trams.setLive(list);
    this.emit();
  },

  unbase64(s) {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },

  emit() { if (typeof this.onChange === 'function') this.onChange(); },

  status() {
    return {
      on: !!this.timer,
      source: Trams.source,
      trams: Trams.source === 'live' ? this.count : Trams.list().length,
      at: this.at,
      via: this.via,
      error: this.error,
      attrib: this.ATTRIB
    };
  }
};
